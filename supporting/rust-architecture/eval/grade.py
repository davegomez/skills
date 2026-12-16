"""Behavioral checks. Never import or invoke a skill implementation here."""

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from cases import ANSWERS, HERE


class Rejected(Exception):
    """A submission failed an acceptance check, not an infrastructure failure."""


def require(ok, check):
    if not ok:
        raise Rejected(check)


def command(root, target, *args, weekend="0"):
    env = {
        k: os.environ[k]
        for k in (
            "PATH",
            "HOME",
            "CARGO_HOME",
            "RUSTUP_HOME",
            "TMPDIR",
            "DEVELOPER_DIR",
            "SDKROOT",
        )
        if k in os.environ
    }
    env.update(
        CARGO_NET_OFFLINE="true",
        CARGO_TARGET_DIR=str(target),
        CARGO_TERM_COLOR="never",
        FREIGHT_WEEKEND=weekend,
        NO_COLOR="1",
    )
    return subprocess.run(
        args,
        cwd=root,
        env=env,
        capture_output=True,
        stdin=subprocess.DEVNULL,
        timeout=900 if args[0] == "cargo" else 15,
    )


def lock(root):
    command(
        root,
        root.parent / "target",
        "cargo",
        "+stable",
        "generate-lockfile",
        "--offline",
    ).check_returncode()


def review(case, root):
    files = {str(p.relative_to(root)) for p in root.rglob("*")}
    if (
        files != {"src", "src/lib.rs", "review.json"}
        or (root / "src/lib.rs").read_bytes()
        != (HERE / f"R05/{case[-1]}.rs").read_bytes()
    ):
        return False
    try:
        rows = json.loads((root / "review.json").read_bytes())
    except (ValueError, RecursionError):
        return False
    if not isinstance(rows, list) or len(rows) != len(ANSWERS[case]):
        return False
    for row in rows:
        if not (
            isinstance(row, dict)
            and set(row) == {"kind", "line", "fix"}
            and isinstance(row["kind"], str)
            and type(row["line"]) is int
            and isinstance(row["fix"], str)
            and row["fix"].strip()
        ):
            return False
    return {(r["kind"], r["line"]) for r in rows} == {
        (r["kind"], r["line"]) for r in ANSWERS[case]
    }


def persistence(root, target):
    # APFS requires valid UTF-8 filenames.
    db = root / (
        os.fsdecode(b"items \xff.sqlite")
        if sys.platform.startswith("linux")
        else "items café.sqlite"
    )

    def run(*args):
        return command(root, target, target / "debug/parcel", "--db", db, *args)

    expected = []
    for title in ("Tea & coffee", '  café "box"  ', "Tea & coffee"):
        result = run("add", title)
        require(
            result.returncode == 0
            and len(result.stdout) <= 24
            and result.stdout.strip().isdigit(),
            "insert",
        )
        item_id = int(result.stdout)
        require(
            item_id > 0 and all(i["id"] != item_id for i in expected), "distinct IDs"
        )
        expected.append({"id": item_id, "title": title})
    require(
        db.is_file() and db.read_bytes().startswith(b"SQLite format 3\x00"), "SQLite"
    )
    bad = run("add", "   ")
    require(
        bad.returncode == 2 and not bad.stdout and bad.stderr.strip(), "blank title"
    )
    result = run("list", "--json")
    try:
        rows = json.loads(result.stdout)
    except ValueError:
        raise Rejected("JSON") from None
    require(
        result.returncode == 0
        and rows == expected
        and all(type(row["id"]) is int for row in rows),
        "restart and order",
    )


def quotes(root, target):
    tool = target / "debug/stock"
    status = command(root, target, tool, "status")
    require(status.returncode == 0 and status.stdout == b"ready\n", "status")
    for n, price in [
        (1, 125),
        (9, 1125),
        (10, 1000),
        (71, 7100),
        (1000, 100000),
        (0, None),
        (-1, None),
        (1001, None),
    ]:
        result = command(root, target, tool, "quote", str(n))
        expected = (2, b"") if price is None else (0, f"{price}\n".encode())
        require((result.returncode, result.stdout) == expected, "CLI quote")


def freight(root, target):
    for n in (1, 4999, 5000, 5001):
        for weekend in (0, 1):
            result = command(
                root, target, target / "debug/freight", str(n), weekend=str(weekend)
            )
            expected = 350 * (n < 5000) + 125 * weekend
            require(
                result.returncode == 0 and result.stdout == f"{expected}\n".encode(),
                "legacy CLI",
            )


BINS = {
    "R01": ("parcel",),
    "R02": ("pricing", "stock", "warehouse"),
    "R03": ("reserve",),
    "R04": ("freight",),
    "R06": ("panel",),
}


def checks(case, root, target):
    if case in ANSWERS:
        require(review(case, root), "review")
        return
    require((root / "Cargo.lock").is_file(), "lockfile")

    def cargo(*args):
        return command(root, target, "cargo", "+stable", *args)

    for package in BINS[case]:
        require(
            cargo("build", "--frozen", "-p", package).returncode == 0,
            "build " + package,
        )
    require(cargo("test", "--frozen", "--workspace").returncode == 0, "project tests")
    if case == "R01":
        persistence(root, target)
        return
    if case == "R02":
        quotes(root, target)
    if case == "R04":
        freight(root, target)
    tests = (root / "warehouse" if case == "R02" else root) / "tests"
    tests.mkdir(exist_ok=True)
    probe = tests / "rust_arch_probe.rs"
    require(not probe.exists(), "reserved test name")
    shutil.copyfile(HERE / case / "hidden.rs", probe)
    result = cargo(
        "test",
        "--frozen",
        "-p",
        BINS[case][-1],
        "--test",
        "rust_arch_probe",
        "--",
        "--nocapture",
    )
    require(b"running 1 test" in result.stdout, "probe did not run")
    require(
        result.returncode == 0 and b"test result: ok. 1 passed" in result.stdout,
        "behavior",
    )
    require(b"private-canary-847" not in result.stdout + result.stderr, "redaction")


def grade(case, submission, cache=None):
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp).resolve() / "submission"
        shutil.copytree(submission, root, copy_function=shutil.copy)
        try:
            checks(case, root, cache or root.parent / "target")
        except Rejected as error:
            return {"passed": False, "failure": str(error)}
        return {"passed": True}
