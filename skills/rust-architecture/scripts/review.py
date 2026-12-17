"""File selection and offline architecture review. Never build the inspected project."""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
from collections import Counter
from pathlib import Path

# The launchers use isolated Python. Import only from this installed skill.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from generate import PROFILE, read_profile, require
from rules import PROTECTED, RULES, inspect_workspace
from semantic import ReviewDisagreement, child_env, decide

HINTS = {
    "project-setup": r"cargo\.|\.cargo/|rust-toolchain|rust-architecture\.json|build\.rs|proc_macro|deny\.toml|supply-chain/",
    "architecture": r"cargo\.toml|\.rs\b|rust-architecture\.json",
    "ui-framework": r"gpui|ratatui|clap|\bcli\b|desktop|stdout|println!",
    "routing-input": r"route|router|clap|subcommand|args_os|navigation|open_file|\bcli\b|axum",
    "networking": r"axum|server|http|reqwest|rustls|tonic|grpc|middleware|tcp|timeout|retry",
    "authentication": r"auth|jwt|sign.in|login|password|credential|session|token",
    "persistence": r"sql|migration|schema|database|repository|persist|storage|config|store_profile",
    "security-privacy": r'unsafe|extern\s+"|ffi\b|auth|jwt|token|secre|password|credential|log\b|tracing|instrument|personal|regulated|rand|try_from|axum|clap|rust-architecture\.json|build\.rs',
    "ffi": r'\bunsafe\b|unsafe_op_in_unsafe_fn|extern\s+"|ffi\b|bindgen|bindings',
    "concurrency": r"async|await|tokio|spawn|mutex|rwlock|channel|thread|cancel|thiserror|anyhow|gpui",
    "lifecycle": r"main\s*\(|main\.rs|startup|shutdown|health|signal|exitcode|dockerfile|container",
    "accessibility": r"gpui|aria_|accesskit|\bcli\b|desktop|stdout|println!|clap|problem.json|ratatui",
    "localization": r"locale|localiz|i18n|fluent|\.ftl\b|plural|chrono|gpui|println!|clap|format!",
    "testing": r"\.rs\b|cargo\.|\.sql\b|tests?/|nextest|llvm-cov",
    "observability-performance": r"tracing|instrument|bench|criterion|profil|metrics|log::",
    "seams": r"policy|authoriz|telemetry|flags\b|entitlement|notif|diagnostic",
    "release": r"release|signing|sbom|rollout|rollback|installer|changelog|\[profile\.",
    "migration": r"migrat|legacy|porting",
    "deviations": r"docs/adr/|deviation|store_profile|cli_concurrency|rust-architecture\.json",
}


def git(root, *args, optional=False):
    result = subprocess.run(
        ["git", *args], cwd=root, env=child_env(), capture_output=True
    )
    if optional and result.returncode == 1:
        return b""
    require(
        result.returncode == 0,
        f"git {args[0]} failed, check repository and base revision",
    )
    return result.stdout


def changed(root, revision):
    if revision:
        commit = (
            git(
                root,
                "rev-parse",
                "--verify",
                "--end-of-options",
                revision + "^{commit}",
            )
            .strip()
            .decode()
        )
        base = git(root, "merge-base", "HEAD", commit).strip().decode()
        require(
            not git(root, "status", "--porcelain", "--untracked-files=all", "--", "."),
            "PR mode requires a clean project checkout",
        )
    else:
        head = git(root, "rev-parse", "--verify", "--quiet", "HEAD", optional=True)
        base = head.strip().decode() if head else None
    names = git(root, "ls-files", "-z", "--others", "--exclude-standard", "--", ".")
    if base:
        names += git(
            root,
            "diff",
            "--no-ext-diff",
            "--no-renames",
            "--relative",
            "--name-only",
            "-z",
            base,
            "--",
            ".",
        )
    else:
        names += git(root, "ls-files", "-z", "--cached", "--", ".")
    return base, {Path(item.decode()) for item in names.split(b"\0") if item}


def snapshot(root, base, stage):
    if not git(root, "ls-tree", "--name-only", base, "--", "Cargo.toml"):
        return False
    with tempfile.TemporaryFile() as archive:
        subprocess.run(
            ["git", "archive", "--format=tar", base],
            cwd=root,
            env=child_env(),
            stdout=archive,
            stderr=subprocess.DEVNULL,
            check=True,
        )
        archive.seek(0)
        with tarfile.open(fileobj=archive, mode="r:") as files:
            for member in files:
                require(
                    member.isfile() or member.isdir(),
                    "unsupported link in baseline archive",
                )
                if member.isfile():
                    path = inside(stage, Path(member.name))
                    path.parent.mkdir(parents=True, exist_ok=True)
                    source = files.extractfile(member)
                    if source is None:
                        raise ValueError("unreadable baseline file")
                    with source, path.open("xb") as target:
                        shutil.copyfileobj(source, target)
    return True


def inside(root, relative):
    require(
        not relative.is_absolute() and ".." not in relative.parts,
        "expected project-relative file",
    )
    require(str(relative).isprintable(), "unsupported control character in path")
    path = root / relative
    require(path.resolve() == path, "symlink in inspected path")
    return path


def metadata(root, *, declarations=False):
    manifest = inside(root, Path("Cargo.toml"))
    require(manifest.is_file(), "expected Cargo.toml at the workspace root")
    if not declarations:
        require(
            inside(root, Path("Cargo.lock")).is_file(),
            "missing Cargo.lock, generate and review it before checking",
        )
    # Do not pick up project-local Cargo config or install a toolchain selected by the PR.
    with tempfile.TemporaryDirectory() as neutral:
        result = subprocess.run(
            [
                "cargo",
                "+stable",
                "metadata",
                "--format-version",
                "1",
                "--frozen",
                "--no-deps" if declarations else "--all-features",
                "--manifest-path",
                str(manifest),
            ],
            cwd=neutral,
            env=child_env(),
            capture_output=True,
        )
    require(
        result.returncode == 0,
        "cargo metadata --frozen failed, verify manifests, lockfile and local cache",
    )
    try:
        data = json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        raise ValueError("invalid Cargo metadata JSON") from exc
    require(
        Path(data["workspace_root"]).resolve() == root, "pass the Cargo workspace root"
    )
    ids = set(data["workspace_members"])
    members = [pkg for pkg in data["packages"] if pkg["id"] in ids]
    require(members and len(members) == len(ids), "incomplete workspace metadata")
    for pkg in members:
        for source in [
            pkg["manifest_path"],
            *(target["src_path"] for target in pkg["targets"]),
        ]:
            inside(root, Path(source).relative_to(root))
    if not declarations:
        require(
            all(
                Path(target["src_path"]).is_file()
                for pkg in members
                for target in pkg["targets"]
            ),
            "missing Cargo target source file",
        )
    return data, members


def audit_files(root):
    def fail(error):
        raise error

    for directory, dirs, files in os.walk(root, onerror=fail):
        dirs[:] = [
            d for d in dirs if d not in {".git", "target", "node_modules", ".venv"}
        ]
        for name in files:
            path = Path(directory, name)
            if (
                path.suffix in {".rs", ".toml", ".sql", ".ftl", ".yml", ".yaml"}
                or name in {"Cargo.lock", "Dockerfile", "rust-toolchain", PROFILE}
                or "adr" in path.parts
            ):
                yield path.relative_to(root)


def route(root, scope, paths):
    targets = {}
    if (root / "Cargo.toml").exists():
        _, members = metadata(root, declarations=True)
        for pkg in members:
            for target in pkg["targets"]:
                path = Path(target["src_path"]).relative_to(root)
                kinds = target["kind"]
                targets.setdefault(path, set()).update(["architecture", "testing"])
                if "bin" in kinds:
                    targets[path].add("lifecycle")
                if {"custom-build", "proc-macro"}.intersection(kinds):
                    targets.setdefault(path, set()).update(
                        ["project-setup", "security-privacy"]
                    )
    if paths is None:
        paths = set(audit_files(root)) | set(targets)
    refs = set()
    for relative in sorted(paths):
        path = inside(root, relative)
        require(not path.exists() or path.is_file(), "pass file paths, not directories")
        content = ""
        if path.is_file() and (
            path.suffix in {".rs", ".toml", ".sql"} or relative in targets
        ):
            content = path.read_text(encoding="utf-8")
        if relative == Path(PROFILE) and path.is_file():
            profile = read_profile(root)
            content = " ".join([*profile.keys(), *profile["surfaces"]])
        hints = f"{relative}\n{content}"
        matched = {
            ref for ref, pattern in HINTS.items() if re.search(pattern, hints, re.I)
        }
        matched.update(targets.get(relative, ()))
        if re.search(
            r"(?im)^[ \t]*//.*(?:@generated|automatically generated)", content
        ):
            print(f"generated: {relative} (review {', '.join(sorted(matched))})")
        if not matched:
            print(f"manual: {relative}")
        refs.update(matched)
    for ref in sorted(refs):
        print(f"references/{ref}.md")
    count = len(paths)
    print(
        f"route: {scope}, {count} {'file' if count == 1 else 'files'}, {len(refs)} references"
    )


def analyze(root):
    profile = read_profile(root) if inside(root, Path(PROFILE)).exists() else None
    data, members = metadata(root)
    return inspect_workspace(root, data, members, profile)


def check(root, scope, base, semantic_file=None, context=()):
    findings, notes = analyze(root)
    old = Counter()
    if base:
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp).resolve()
            if snapshot(root, base, stage):
                old.update(analyze(stage)[0])
    blocked = 0
    for finding in sorted(findings):
        rule, path, detail = finding
        existing = rule not in PROTECTED and old[finding] > 0
        if existing:
            old[finding] -= 1
        else:
            blocked += 1
        print(f"{'existing' if existing else 'violation'}: {rule} {path}: {detail}")
    for note in sorted(notes):
        print(f"review: {note}")
    existing_count = len(findings) - blocked
    pending = []
    if semantic_file:
        result = decide(root, semantic_file, context=context)
        print(f"semantic: {semantic_file} {result['source']} id={result['id']}")
        for label, patterns in (result.get("evidence") or {}).items():
            print(f"syntax: {label} {semantic_file}: {', '.join(patterns)}")
        for label in result["answer"]:
            print(f"violation: {label} {semantic_file}")
            blocked += 1
        pending = result["pending"]
        if result.get("escalate") == "operator":
            print(f"pending: {', '.join(pending)} ({result['reason']})")
        elif pending:
            print(
                f"pending: {', '.join(pending)} ({result['reason']}). Next: fresh {result['fallback_tier']} fallback subagent, then scripts/decide --resolve"
            )
            print("fallback:", json.dumps(result["request"], sort_keys=True))
    print(
        f"check: {blocked} violations, {existing_count} existing, {len(notes)} review notes, {len(pending)} pending ({scope}, whole workspace)"
    )
    return 1 if blocked or pending else 0


def review_context(parser):
    parser.add_argument(
        "--context",
        action="append",
        type=Path,
        default=[],
        metavar="FILE.rs",
        help="include a caller or test in the fallback review (up to four files)",
    )


class DecisionParser(argparse.ArgumentParser):
    def error(self, message):
        # argparse normally echoes unexpected arguments, including private metadata.
        if any(
            arg.partition("=")[0] in {"--adjudicate", "--rationale", "--evidence"}
            for arg in sys.argv[2:]
        ):
            message = "invalid disposition or input; see decide --help"
        super().error(message)


def decision_cli():
    parser = DecisionParser(
        prog="decide",
        allow_abbrev=False,
        description="Review one Rust file. Automatically sends eligible files to Jev for a paid review when the profile permits and TYPESAFE_API_KEY is set. Exit 0 clear, 1 flagged, 2 error, 3 pending review.",
        epilog="Accepted flags follow the same target path, bytes and definition across contexts. On disagreement stop and report the original ID to the human operator. Only the human may use --adjudicate ID --answer JSON --rationale TEXT --evidence REF. Keep all undisputed flags. Each note: 1-240 printable characters, no secrets, source or absolute paths. Checks scope and format, not identity. Replay and recording never call Jev. Local state: ~/.local/state/rust-architecture/ (one writer).",
    )
    parser.add_argument("project", type=Path)
    parser.add_argument("file", type=Path)
    review_context(parser)
    parser.add_argument(
        "--resolve",
        metavar="ID",
        help="record the fallback subagent's answer for this pending decision ID without calling Jev",
    )
    parser.add_argument("--source", choices=["fallback"], help="who reviewed the file")
    parser.add_argument(
        "--adjudicate",
        metavar="ID",
        help="human only, never agents: close the original open dispute",
    )
    parser.add_argument(
        "--rationale", metavar="TEXT", help="reason for the human decision"
    )
    parser.add_argument(
        "--evidence", metavar="REF", help="non-sensitive evidence reference"
    )
    parser.add_argument(
        "--answer",
        metavar="JSON",
        help="full JSON array of flagged labels, [] if clear",
    )
    args = parser.parse_args(sys.argv[2:])
    options = [
        arg.partition("=")[0]
        for arg in sys.argv[2:]
        if arg.startswith("--")
        and arg != "--context"
        and not arg.startswith("--context=")
    ]
    if options and sorted(options) not in (
        ["--answer", "--resolve", "--source"],
        ["--adjudicate", "--answer", "--evidence", "--rationale"],
    ):
        parser.error("use one complete --resolve or --adjudicate request")
    try:
        result = decide(
            args.project.resolve(strict=True),
            args.file,
            resolve=args.resolve,
            reviewer=args.source,
            answer=json.loads(args.answer) if args.answer is not None else None,
            context=args.context,
            adjudicate=args.adjudicate,
            rationale=args.rationale,
            reference=args.evidence,
        )
    except ReviewDisagreement as error:
        parser.exit(2, f"decide: {error}\n")
    except (
        ValueError,
        OSError,
        RuntimeError,
        subprocess.TimeoutExpired,
        KeyError,
        TypeError,
        AttributeError,
    ) as error:
        parser.error(str(error))
    print(json.dumps(result, sort_keys=True))
    if result["pending"]:
        return 3
    return 1 if result["answer"] else 0


def main():
    command = sys.argv[1]
    if command == "decide":
        return decision_cli()
    parser = argparse.ArgumentParser(
        prog=command,
        allow_abbrev=False,
        formatter_class=argparse.RawDescriptionHelpFormatter,
        description="Cargo architecture review, offline by default. Default: local changes in Git, audit outside Git. File paths are project-relative. Explicit files focus routing but check always examines the entire workspace without baselining.",
    )
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument(
        "--change",
        action="store_true",
        help="working tree against HEAD, including staged and untracked paths",
    )
    modes.add_argument(
        "--pr", metavar="BASE", help="clean checkout against merge-base with BASE"
    )
    modes.add_argument("--audit", action="store_true", help="all files, no baseline")
    if command == "check":
        review_context(parser)
        parser.add_argument(
            "--semantic",
            action="store_true",
            help="review one Rust file, automatically using paid Jev for eligible inputs when the profile permits and TYPESAFE_API_KEY is set",
        )
        parser.add_argument(
            "--rules",
            action="version",
            help="list structural rules and optional semantic review",
            version="\n".join(f"{key}: {text}" for key, text in RULES.items())
            + "\n--semantic (one file only): sensitive_log, raw_input, domain_effect, unowned_task. Discarded Tokio spawns, owned task timeouts and NaN-prone guards require independent review. Pending decisions block.",
        )
    parser.add_argument("project", type=Path)
    parser.add_argument("files", nargs="*", type=Path)
    args = parser.parse_intermixed_args(sys.argv[2:])
    try:
        root = args.project.resolve(strict=True)
        require(root.is_dir(), "expected project directory")
        require(args.pr != "", "PR mode requires a non-empty base")
        base = None
        paths = None
        scope = "audit"
        if args.files:
            require(
                not (args.change or args.pr or args.audit),
                "use either explicit paths or a mode",
            )
            paths = set(args.files)
            for path in paths:
                file = inside(root, path)
                require(
                    command == "route" or file.is_file(),
                    "expected an existing project file",
                )
            scope = "files"
        elif not args.audit and (
            args.change
            or args.pr
            or any((p / ".git").exists() for p in [root, *root.parents])
        ):
            scope = "pr" if args.pr else "change"
            base, paths = changed(root, args.pr)
        if command == "route":
            route(root, scope, paths)
            return 0
        require(
            not args.semantic or len(args.files) == 1,
            "--semantic requires one explicit Rust file",
        )
        require(not args.context or args.semantic, "--context requires --semantic")
        return check(
            root, scope, base, args.files[0] if args.semantic else None, args.context
        )
    except (
        ValueError,
        OSError,
        RuntimeError,
        subprocess.CalledProcessError,
        tarfile.TarError,
    ) as error:
        parser.error(str(error))
    except (KeyError, TypeError, IndexError, AttributeError):
        parser.error("invalid or incomplete Cargo metadata")


if __name__ == "__main__":
    sys.exit(main())
