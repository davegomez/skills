"""Blocking checks on Cargo facts only. No source-pattern verdicts."""

import re
from pathlib import Path

import tomllib

RULES = {
    "profile": "Match declared surfaces to Cargo binary packages in the generated layout.",
    "toolchain": "Pin stable x.y.z in rust-toolchain.toml. Match each application package MSRV and use edition 2024.",
    "resolver": "Use resolver 3 at a virtual workspace root.",
    "lint-policy": "Inherit workspace lints and deny clippy::unwrap_used.",
    "unsafe-policy": "Protected: forbid unsafe_code. Only isolated *-ffi libraries can use the documented local deny policy, subject to manual ADR review.",
    "gpui-source": "Protected: use the same stable Zed git tag for gpui and gpui_platform.",
    "boundary": "Normal edges only: isolate surface frameworks, keep domain free of RNG dependencies and random UUID features, keep core/domain/ports free of drivers and use cases, keep adapters out of inward packages and other adapters. Testing is dev-only. Review other roles manually.",
}
PROTECTED = {"unsafe-policy", "gpui-source"}
SURFACES = {"server", "cli", "desktop"}
INWARD = {"domain", "core", "ports", "app"}
FRAMEWORKS = {
    "axum": "server",
    "clap": "cli",
    "gpui": "desktop",
    "gpui_platform": "desktop",
}
DRIVERS = {"tokio", "reqwest", "rusqlite", "sqlx", "tokio-rusqlite", "diesel", "tonic"}
ZED = re.compile(
    r"git\+https://github\.com/zed-industries/zed(?:\.git)?\?tag=(v[0-9]+\.[0-9]+\.[0-9]+)#[a-f0-9]{40}"
)


def role(pkg, path):
    kinds = {kind for target in pkg["targets"] for kind in target["kind"]}
    folder = path.parent
    if folder.parent == Path("apps") and folder.name in SURFACES and "bin" in kinds:
        return folder.name
    if folder.parent == Path("crates") and "lib" in kinds:
        if folder.name in {"core", "core-ports", "testing"}:
            return {"core-ports": "ports"}.get(folder.name, folder.name)
        if folder.name == pkg["name"]:
            if folder.name.startswith("adapter-"):
                return "adapter"
            if folder.name.endswith(("-domain", "-app")):
                return folder.name.rsplit("-", 1)[1]
    return None


def forbidden(owner, dep, name, features):
    if owner == "domain":
        if name in {"rand", "getrandom", "fastrand"}:
            return True
        if name == "uuid" and {
            "v4",
            "v7",
            "rng",
            "fast-rng",
            "rng-getrandom",
            "rng-rand",
        }.intersection(features):
            return True
    if dep == "testing":
        return True
    surface = FRAMEWORKS.get(name)
    if owner in SURFACES:
        return (surface is not None and surface != owner) or dep in SURFACES
    if owner in INWARD:
        if surface or dep in SURFACES or dep == "adapter":
            return True
        if owner != "app" and name in DRIVERS:
            return True
        if owner in {"core", "domain", "ports"} and dep in {"app", "ports", "domain"}:
            return True
    return owner == "adapter" and dep == "adapter"


def lint_level(lints, group, key):
    value = lints.get(group, {}).get(key)
    return value.get("level") if isinstance(value, dict) else value


def lint_checks(pkg, path, local, shared, workspace, notes):
    inherited = local.get("workspace") is True
    effective = shared if inherited else local
    policy = lint_level(effective, "rust", "unsafe_code")
    binding = pkg["name"].endswith("-ffi") and any(
        "lib" in t["kind"] for t in pkg["targets"]
    )
    if binding and policy == "deny":
        notes.add(f"ffi {path}: verify approval ADR, generator and safety contract")
        preserved = all(
            effective.get(group, {}).get(key) == value
            for group, table in shared.items()
            for key, value in table.items()
            if (group, key)
            not in {("rust", "unsafe_code"), ("rust", "unsafe_op_in_unsafe_fn")}
        )
        if (
            inherited
            or not preserved
            or lint_level(effective, "rust", "unsafe_op_in_unsafe_fn") != "deny"
            or any("bin" in t["kind"] for t in pkg["targets"])
        ):
            yield (
                "unsafe-policy",
                path,
                "binding requires local deny for both unsafe lints, no binary, and equivalent workspace lints",
            )
    else:
        if policy != "forbid":
            yield "unsafe-policy", path, 'set rust.unsafe_code = "forbid"'
        if workspace and not inherited:
            yield "lint-policy", path, "set lints.workspace = true"
    unwrap = lint_level(effective, "clippy", "unwrap_used")
    if unwrap not in ("deny", "forbid"):
        yield (
            "lint-policy",
            path,
            f"deny clippy.unwrap_used (found {unwrap or 'unset'})",
        )


def normal_edges(pkg, node, packages):
    # Match both declaration and resolved identity. Dev and build edges can share an alias.
    for dep in pkg["dependencies"]:
        if dep["kind"] is not None:
            continue
        matches = []
        for edge in node["deps"]:
            target = packages[edge["pkg"]]
            if target["name"] != dep["name"]:
                continue
            if dep["rename"] and dep["rename"].replace("-", "_") != edge["name"]:
                continue
            if any(
                k["kind"] is None and k["target"] == dep["target"]
                for k in edge["dep_kinds"]
            ):
                matches.append(target)
        if len(matches) != 1:
            raise ValueError(
                "missing or ambiguous normal dependency in resolved Cargo graph"
            )
        yield dep, matches[0]


def profile_checks(profile, members, roles, notes):
    expected = set(profile["surfaces"])
    if len(expected) == 1 and len(members) == 1:
        pkg = members[0]
        if pkg["name"] == profile["project_name"] and any(
            "bin" in t["kind"] for t in pkg["targets"]
        ):
            roles[pkg["id"]] = profile["surfaces"][0]
            notes.add(
                "boundaries Cargo.toml: review module isolation inside the package"
            )
    actual = {s for s in SURFACES if s in roles.values()}
    if actual != expected:
        yield (
            "profile",
            Path("rust-architecture.json"),
            f"expected {sorted(expected)}, found {sorted(actual)} in Cargo binary packages",
        )


def toolchain_pin(root, manifest, findings):
    resolver = manifest.get("workspace", {}).get("resolver")
    if "package" not in manifest and resolver != "3":
        findings.append(
            (
                "resolver",
                Path("Cargo.toml"),
                f'set workspace.resolver = "3" (found {resolver or "unset"})',
            )
        )
    toolchain = root / "rust-toolchain.toml"
    if toolchain.is_symlink():
        raise ValueError("symlinked toolchain file")
    pin = None
    if toolchain.is_file():
        pin = (
            tomllib.loads(toolchain.read_text(encoding="utf-8"))
            .get("toolchain", {})
            .get("channel")
        )
    if not isinstance(pin, str) or not re.fullmatch(r"1\.[0-9]+\.[0-9]+", pin):
        findings.append(
            ("toolchain", Path(toolchain.name), "pin a stable x.y.z channel")
        )
        pin = None
    return pin


def inspect_workspace(root, data, members, profile):
    if not data["resolve"]:
        raise ValueError("missing resolved Cargo graph")
    packages = {pkg["id"]: pkg for pkg in data["packages"]}
    nodes = {node["id"]: node for node in data["resolve"]["nodes"]}
    paths = {pkg["id"]: Path(pkg["manifest_path"]).relative_to(root) for pkg in members}
    roles = {pkg["id"]: role(pkg, paths[pkg["id"]]) for pkg in members}
    manifest = tomllib.loads((root / "Cargo.toml").read_text(encoding="utf-8"))
    workspace = manifest.get("workspace", {})
    findings = []
    notes = set()
    if profile:
        findings.extend(profile_checks(profile, members, roles, notes))
    pin = toolchain_pin(root, manifest, findings)
    tags = set()
    for pkg in members:
        path = paths[pkg["id"]]
        owner = roles[pkg["id"]]
        local = tomllib.loads((root / path).read_text(encoding="utf-8")).get(
            "lints", {}
        )
        findings.extend(
            lint_checks(
                pkg,
                path,
                local,
                workspace.get("lints", {}),
                "workspace" in manifest,
                notes,
            )
        )
        if pkg["edition"] != "2024":
            findings.append(("toolchain", path, f"edition {pkg['edition']}: use 2024"))
        if (
            pin
            and pkg["rust_version"] != pin
            and (
                pkg["publish"] == []
                or any("bin" in target["kind"] for target in pkg["targets"])
            )
        ):
            findings.append(
                (
                    "toolchain",
                    path,
                    f"rust-version {pkg['rust_version']} must match {pin}",
                )
            )
        if not owner:
            notes.add(
                f"boundaries {path}: review unclassified package or module roles manually"
            )
        for dep, target in normal_edges(pkg, nodes[pkg["id"]], packages):
            name = target["name"]
            if name in ("gpui", "gpui_platform"):
                source = ZED.fullmatch(target["source"] or "")
                if not source:
                    findings.append(
                        (
                            "gpui-source",
                            path,
                            f"pin {name} to the official Zed release tag",
                        )
                    )
                else:
                    tags.add(source[1])
            dest = roles.get(target["id"])
            if forbidden(owner, dest, name, dep["features"]):
                alias = dep["rename"] or name
                platform = dep["target"] or "all targets"
                detail = f"{owner or 'package'} -> {name} as {alias} ({platform}, {'optional' if dep['optional'] else 'required'})"
                features = sorted(dep["features"])
                detail += f" version={target['version']} features={features} default={dep['uses_default_features']}"
                findings.append(("boundary", path, detail))
    if profile and tags and tags != {profile.get("zed_tag")}:
        findings.append(
            (
                "gpui-source",
                Path("rust-architecture.json"),
                "match zed_tag to the resolved Zed release",
            )
        )
    if len(tags) > 1:
        findings.append(
            (
                "gpui-source",
                Path("Cargo.toml"),
                "align Zed tags: " + ", ".join(sorted(tags)),
            )
        )
    return findings, notes
