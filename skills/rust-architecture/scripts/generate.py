"""Render the bundled Rust sources. Never run a project's build scripts."""

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from contextlib import ExitStack
from pathlib import Path

import tomllib

TEMPLATE = Path(__file__).resolve().parents[1] / "template"
PROFILE = "rust-architecture.json"
SURFACES = {"cli", "server", "desktop"}
FACTS = {"writers", "disk", "unit_of_work", "idle_hours", "guarantees", "budget"}
HELP = """Start in a directory containing only rust-architecture.json:
  {"project_name":"stock-room", "surfaces":["cli","server"],
   "first_feature":"orders", "regulated_data":false, "code_may_leave_machine":false}
Use lower-case kebab-case names. Choose cli, server, desktop or a combination.
Desktop requires zed_tag (vMAJOR.MINOR.PATCH). Optional cli_concurrency is the
number of concurrent network calls (default 0). Optional store_profile requires
six sourced facts, see references/persistence.md. Requires Python 3.11+ and
rustup with stable Rust (1.85+).
Cargo resolves dependencies. Set CARGO_NET_OFFLINE=true to use only the cache."""


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique_keys(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), "duplicate JSON field")
    return obj


def check_name(name, field):
    limit = 40 if field == "project_name" else 20
    require(
        isinstance(name, str)
        and len(name) <= limit
        and re.fullmatch(r"[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*", name)
        and not re.fullmatch(r"con|prn|aux|nul|com[0-9]|lpt[0-9]", name)
        and name
        not in (
            {"build", "deps", "examples", "incremental"}
            if field == "project_name"
            else {"help", "health", "dashboard"}
        ),
        f"{field}: use a non-reserved kebab-case name (max {limit}, each word starts with a letter)",
    )


def read_profile(root):
    file = root / PROFILE
    require(file.is_file() and not file.is_symlink(), f"expected a regular {PROFILE}")
    try:
        cfg = json.loads(
            file.read_text(encoding="utf-8"), object_pairs_hook=unique_keys
        )
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise ValueError(f"{PROFILE} must contain valid UTF-8 JSON") from exc
    required = {
        "project_name",
        "first_feature",
        "surfaces",
        "regulated_data",
        "code_may_leave_machine",
    }
    require(
        isinstance(cfg, dict)
        and required
        <= cfg.keys()
        <= required | {"cli_concurrency", "zed_tag", "store_profile"},
        "missing or unknown profile fields, see scaffold --help",
    )
    check_name(cfg["project_name"], "project_name")
    check_name(cfg["first_feature"], "first_feature")
    for key in ("regulated_data", "code_may_leave_machine"):
        require(isinstance(cfg[key], bool), f"{key} must be boolean")
    surfaces = cfg["surfaces"]
    require(
        isinstance(surfaces, list)
        and surfaces
        and all(isinstance(s, str) and s in SURFACES for s in surfaces)
        and len(set(surfaces)) == len(surfaces),
        "choose distinct surfaces from cli, server, desktop",
    )
    if "desktop" in surfaces:
        tag = cfg.get("zed_tag")
        require(
            isinstance(tag, str) and re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag),
            "desktop requires a stable zed_tag",
        )
    else:
        require("zed_tag" not in cfg, "zed_tag requires desktop")
    if "cli_concurrency" in cfg:
        n = cfg["cli_concurrency"]
        require(
            "cli" in surfaces and type(n) is int and n >= 0,
            "cli_concurrency requires cli and a nonnegative integer",
        )
    if "store_profile" in cfg:
        facts = cfg["store_profile"]
        require(
            isinstance(facts, dict) and facts.keys() == FACTS,
            "store_profile needs all six facts",
        )
        for fact in facts.values():
            require(
                isinstance(fact, dict)
                and fact.keys() == {"value", "source"}
                and all(isinstance(v, str) and v.strip() for v in fact.values()),
                "each store fact needs non-empty value and source strings",
            )
    return cfg


def template(path):
    return (TEMPLATE / path).read_text(encoding="utf-8")


def layout(root, cfg):
    if len(cfg["surfaces"]) == 1:
        return root, {cfg["surfaces"][0]: root}
    return root / "crates/core", {s: root / "apps" / s for s in cfg["surfaces"]}


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def render(root, cfg):
    output = subprocess.check_output(
        ["rustc", "+stable", "--version"], cwd=root, text=True
    )
    match = re.match(r"rustc (1\.([0-9]+)\.[0-9]+)\s", output)
    if not match:
        raise ValueError("expected stable rustc version")
    version, minor = match[1], int(match[2])
    require(minor >= 85, "install stable Rust with edition 2024 support")
    write(
        root / "rust-toolchain.toml",
        f'[toolchain]\nchannel = "{version}"\nprofile = "minimal"\ncomponents = ["rustfmt", "clippy", "llvm-tools-preview"]\n',
    )
    write(root / ".gitignore", "/target/\n")
    lints = template("common/lints.toml")
    if minor >= 100:
        write(
            root / ".cargo/config.toml",
            '[registry]\nglobal-min-publish-age = "7 days"\n',
        )
        lints += '\n[lints.cargo]\nunused_dependencies = "deny"\n'
    project = cfg["project_name"]
    core, apps = layout(root, cfg)
    package = f'edition = "2024"\nrust-version = "{version}"\npublish = false\n'
    if core != root:
        workspace = '[workspace]\nmembers = ["crates/core", "apps/*"]\nresolver = "3"\n\n[workspace.package]\n'
        write(
            root / "Cargo.toml",
            workspace + package + "\n" + lints.replace("[lints.", "[workspace.lints."),
        )
        package = "edition.workspace = true\nrust-version.workspace = true\npublish.workspace = true\n"
        lints = "[lints]\nworkspace = true\n"

    def manifest(name):
        return f'[package]\nname = "{name}"\nversion = "0.1.0"\n{package}\n{lints}\n'

    lib = '[lib]\nname = "app_core"\n'
    write(core / "src/lib.rs", template("common/lib.rs"))
    if core != root:
        write(core / "Cargo.toml", manifest(project + "-core") + lib)
    for surface, folder in apps.items():
        deps = template(f"{surface}/dependencies.toml").replace(
            "__TAG__", cfg.get("zed_tag", "")
        )
        source = template(f"{surface}/main.rs").replace("__PROJECT__", project)
        asynchronous = surface == "cli" and cfg.get("cli_concurrency", 0) > 10
        if asynchronous:
            deps += (
                'tokio = { version = "1", features = ["rt-multi-thread", "macros"] }\n'
            )
        source = source.replace(
            "__MAIN__", "#[tokio::main]\nasync " if asynchronous else ""
        )
        if folder == root:
            header = manifest(project) + lib + "\n"
        else:
            header = manifest(f"{project}-{surface}")
            deps = deps.replace(
                "[dependencies]\n",
                f'[dependencies]\napp-core = {{ package = "{project}-core", path = "../../crates/core" }}\n',
            )
        write(folder / "Cargo.toml", header + deps)
        write(folder / "src/main.rs", source)
    add_feature(root, cfg, cfg["first_feature"])
    subprocess.run(["cargo", "+stable", "generate-lockfile"], cwd=root, check=True)


def scaffold(root, cfg):
    def empty():
        require(
            list(root.iterdir()) == [root / PROFILE],
            f"directory must contain only {PROFILE}",
        )

    empty()
    with tempfile.TemporaryDirectory(dir=root.parent) as tmp, ExitStack() as rollback:
        stage = Path(tmp)
        render(stage, cfg)
        empty()
        require(read_profile(root) == cfg, "profile changed during generation")
        for child in stage.iterdir():
            target = root / child.name
            child.rename(target)
            rollback.callback(target.rename, child)
        rollback.pop_all()


def registrations(name):
    module = "feature_" + name.replace("-", "_")
    variant = "Feature" + "".join(part.capitalize() for part in name.split("-"))
    status = f"app::{module}::status"
    return module, {
        "cli": {
            "commands": f'#[command(name = "{name}", subcommand)]\n{variant}(Action),',
            "dispatch": f"Command::{variant}(Action::Status) => {{\n    use {status};\n    status(&Defaults)\n}}",
        },
        "server": {
            "routes": f'let router = router.route(\n    "/{name}/status",\n    get(|| async {{ {status}(&Defaults) }}),\n);',
            "route tests": f'("/{name}/status", "disabled"),',
        },
        "desktop": {
            "rows": f'{{\n    use {status};\n    ("{name}", status(&Defaults))\n}},'
        },
    }


def insert(text, marker, snippet):
    pattern = rf"(?m)^( *)// rust-architecture: {marker}(\r?\n)"
    matches = list(re.finditer(pattern, text))
    require(len(matches) == 1, f"expected one {marker} marker")
    match = matches[0]
    lines = "".join(
        (match[1] + line if line else "") + match[2] for line in snippet.split("\n")
    )
    pos = match.end() if marker in ("commands", "dispatch") else match.start()
    return text[:pos] + lines + text[pos:]


def check_layout(root, cfg, core, apps):
    project = cfg["project_name"]
    if core == root:
        packages = {root: project}
    else:
        found = {
            path.name
            for path in (root / "apps").iterdir()
            if (path / "Cargo.toml").is_file()
        }
        require(found == apps.keys(), "profile surfaces differ from apps/")
        packages = {folder: f"{project}-{surface}" for surface, folder in apps.items()}
        packages[core] = f"{project}-core"
    for folder, expected in packages.items():
        manifest = folder / "Cargo.toml"
        require(
            manifest.resolve() == manifest and manifest.is_file(),
            "expected a regular Cargo.toml",
        )
        package = tomllib.loads(manifest.read_text(encoding="utf-8")).get("package")
        require(
            isinstance(package, dict) and package.get("name") == expected,
            "profile differs from Cargo package names",
        )


def add_feature(root, cfg, name):
    check_name(name, "feature")
    core, apps = layout(root, cfg)
    check_layout(root, cfg, core, apps)
    module, snippets = registrations(name)
    folder = core / "src" / module
    require(
        not folder.exists()
        and not folder.is_symlink()
        and not folder.with_suffix(".rs").exists(),
        "feature already exists",
    )
    targets = {core / "src/lib.rs": {"modules": f"pub mod {module};\n"}}
    targets.update({p / "src/main.rs": snippets[s] for s, p in apps.items()})
    changes = {}
    for file, markers in targets.items():
        require(
            file.resolve() == file and file.is_file(),
            "expected a regular scaffold source file",
        )
        raw = file.read_bytes()
        text = raw.decode()
        require(not re.search(rf"\b{module}\b", text), "feature already registered")
        for marker, snippet in markers.items():
            text = insert(text, marker, snippet)
        changes[file] = raw, text.encode()
    with tempfile.TemporaryDirectory(dir=root) as tmp, ExitStack() as rollback:
        stage = Path(tmp)
        for part in ("mod.rs", "domain.rs"):
            write(
                stage / module / part,
                template(f"feature/{part}").replace("__FEATURE__", name),
            )
        folder.mkdir()
        rollback.callback(folder.rmdir)
        for part in (stage / module).iterdir():
            out = folder / part.name
            part.rename(out)
            rollback.callback(out.unlink)
        for i, (file, (raw, data)) in enumerate(changes.items()):
            require(
                file.resolve() == file and file.read_bytes() == raw,
                "source changed during generation",
            )
            backup = stage / f"{i}.bak"
            replacement = stage / str(i)
            shutil.copy2(file, backup)
            replacement.write_bytes(data)
            shutil.copymode(file, replacement)
            replacement.replace(file)
            rollback.callback(backup.replace, file)
        rollback.pop_all()


def main():
    command = sys.argv[1]
    parser = argparse.ArgumentParser(
        prog=command,
        description=HELP
        if command == "scaffold"
        else "Add a kebab-case feature to every surface of a scaffolded project.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("project", type=Path)
    if command == "new-feature":
        parser.add_argument("feature")
    args = parser.parse_args(sys.argv[2:])
    try:
        root = args.project.resolve(strict=True)
        cfg = read_profile(root)
        if command == "scaffold":
            scaffold(root, cfg)
        else:
            add_feature(root, cfg, args.feature)
    except (ValueError, OSError, subprocess.CalledProcessError, RecursionError) as exc:
        parser.error(str(exc))
    print(f"{command}: {cfg['project_name']} ({', '.join(cfg['surfaces'])})")


if __name__ == "__main__":
    main()
