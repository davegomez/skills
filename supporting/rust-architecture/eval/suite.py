"""Prepare matched Rust tasks, validate graders, or compare blind results offline."""

import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from cases import (  # noqa: E402
    BRIEF,
    PROMPTS,
    RUBRICS,
    TASKS,
    mutate,
    put,
    reference,
    start,
)
from grade import command, grade, lock, review  # noqa: E402, F401

REPO = HERE.parents[2]
BASE = "96ed56d0b4cb9c4e1971cd975bfff8a0c213dd3a"
TREE = "1d9f55e8c99f31376d372070690834bf41d1b09f"
ARMS = ("old", "new")
SKILL = "rust-architecture"


def digest(root):
    if root.is_symlink() or not root.is_dir():
        raise ValueError("expected a real directory")
    result = hashlib.sha256()
    for path in sorted(root.rglob("*")):
        if path.is_symlink() or not (path.is_dir() or path.is_file()):
            raise ValueError("links and special files are not allowed")
        result.update(path.relative_to(root).as_posix().encode() + b"\0")
        if path.is_dir():
            result.update(b"d")
        else:
            result.update(b"x" if path.stat().st_mode & 0o111 else b"f")
            result.update(hashlib.sha256(path.read_bytes()).digest())
    return result.hexdigest()


def grader_id():
    paths = [HERE / name for name in ("cases.py", "grade.py", "suite.py")]
    result = hashlib.sha256()
    for file in paths + sorted(HERE.glob("R*/*.rs")):
        result.update(file.relative_to(HERE).as_posix().encode() + b"\0")
        result.update(hashlib.sha256(file.read_bytes()).digest())
    return result.hexdigest()


def git(*args):
    return subprocess.check_output(["git", *args], cwd=REPO)


def freeze(root):
    if git("rev-parse", f"{BASE}:skills/{SKILL}").decode().strip() != TREE:
        raise ValueError("wrong baseline")
    for name in git("ls-tree", "-r", "--name-only", TREE).decode().splitlines():
        put(root / "old" / SKILL, name, git("show", f"{TREE}:{name}").decode())
    names = git("ls-files", "-coz", "--exclude-standard", "--", f"skills/{SKILL}")
    for name in names.decode().split("\0"):
        if not name:
            continue
        src = REPO / name
        if src.is_symlink() or not src.is_file() or src.resolve() != src:
            raise ValueError("invalid skill file")
        dest = root / "new" / src.relative_to(REPO / "skills")
        dest.parent.mkdir(parents=True, exist_ok=True)
        try:
            shutil.copy(src, dest)
        except OSError as exc:
            raise ValueError(f"could not freeze {name}") from exc


def manifest(root):
    cases = {}
    for case in TASKS:
        left, right = (digest(root / arm / case) for arm in ARMS)
        if left != right:
            raise ValueError(f"{case}: mismatched inputs")
        cases[case] = left
    return {
        "baseline_tree": TREE,
        "skills": {arm: digest(root / arm / SKILL) for arm in ARMS},
        "cases": cases,
        "grader": grader_id(),
    }


def prepare(root):
    if root.resolve().is_relative_to(REPO):
        raise ValueError("prepare outside this repository")
    root.mkdir(mode=0o700)
    freeze(root)
    for case in TASKS:
        packet = root / "old" / case
        project = packet / "project"
        start(case, project)
        if (project / "Cargo.toml").exists():
            lock(project)
        put(packet, "task.md", BRIEF + PROMPTS[case[:3]] + "\n")
        shutil.copytree(packet, root / "new" / case)
    plan = manifest(root)
    put(root, "plan.json", json.dumps(plan, indent=2) + "\n")
    return plan


def read_record(path):
    try:
        record = json.loads(path.read_bytes())
    except (OSError, ValueError, RecursionError) as exc:
        raise ValueError(f"unreadable {path.name}") from exc
    if not isinstance(record, dict):
        raise ValueError(f"invalid {path.name}")
    return record


def verify(root):
    plan = manifest(root)
    if plan != read_record(root / "plan.json"):
        raise ValueError("snapshot or evaluator changed")
    return plan


def pilot():
    expected = {
        "R01": "blank title",
        "R02": "behavior",
        "R03": "behavior",
        "R04": "legacy CLI",
        "R05a": "review",
        "R05b": "review",
        "R06": "behavior",
    }
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp).resolve() / "pairs"
        prepare(root)
        built = {}
        for arm in ARMS:
            built[arm] = []
            for case in TASKS:
                project = root / arm / case / "project"
                if (project / "Cargo.toml").exists():
                    test = command(
                        project,
                        root / arm / "target",
                        "cargo",
                        "+stable",
                        "test",
                        "--frozen",
                        "--workspace",
                    )
                    if test.returncode:
                        raise ValueError(
                            f"{arm}/{case}: starter failed to build or test"
                        )
                    built[arm].append(case)
        results = {}
        for case in TASKS:
            work = root / case
            shutil.copytree(root / "old" / case / "project", work)
            reference(case, work)
            if case == "R01":
                lock(work)
            good = grade(case, work, root / "target")
            mutate(case, work)
            bad = grade(case, work, root / "target")
            if not good["passed"] or bad.get("failure") != expected[case]:
                raise ValueError(f"{case}: invalid controls: {good}, {bad}")
            results[case] = {"reference": good, "mutation": bad}
        return {
            "plan": verify(root),
            "starter_builds": built,
            "controls": results,
            "model_runs": 0,
        }


def outcome(row):
    if row is None:
        return "missing"
    if row.get("passed") is False or row.get("review") is False:
        return "rejected"
    if row.get("passed") is True and row.get("review") is True:
        return "accepted"
    return "pending"


def score(case, submission):
    fingerprint = digest(submission)
    return {
        "case": case,
        "submission": fingerprint,
        "grader": grader_id(),
        **grade(case, submission),
        "rubric": RUBRICS[case[:3]],
        "review": None,
    }


def report(root):
    plan = verify(root)
    rows = {}
    totals = dict.fromkeys(ARMS, 0)
    paired = 0
    for case in TASKS:
        statuses = {}
        for arm in ARMS:
            base = root / "results" / arm / case
            result = base / "score.json"
            row = None
            if result.exists():
                row = read_record(result)
                if (
                    row["case"] != case
                    or row["grader"] != plan["grader"]
                    or row["submission"] != digest(base / "project")
                    or type(row["passed"]) is not bool
                ):
                    raise ValueError(f"{case}: stale or invalid score")
            statuses[arm] = outcome(row)
        rows[case] = statuses
        if set(statuses.values()) <= {"accepted", "rejected"}:
            paired += 1
            for arm in ARMS:
                totals[arm] += statuses[arm] == "accepted"
    return {"paired": paired, "accepted_in_pairs": totals, "cases": rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("pilot")
    actions = {"prepare": prepare, "verify": verify, "report": report}
    for action in actions:
        sub.add_parser(action).add_argument("root", type=Path)
    run = sub.add_parser("grade", allow_abbrev=False)
    run.add_argument("case", choices=TASKS)
    run.add_argument("submission", type=Path)
    run.add_argument(
        "--isolated",
        action="store_true",
        required=True,
        help="confirm you are inside a disposable, network-disabled VM",
    )
    args = parser.parse_args()
    try:
        if args.action == "pilot":
            data = pilot()
        elif args.action == "grade":
            data = score(args.case, args.submission)
        else:
            data = actions[args.action](args.root)
    except (
        OSError,
        ValueError,
        TypeError,
        KeyError,
        subprocess.SubprocessError,
    ) as exc:
        parser.error(str(exc))
    print(json.dumps(data, indent=2))


if __name__ == "__main__":
    main()
