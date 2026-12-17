"""Run both cases fresh: python3 supporting/rust-architecture/tests/retry/check.py

Ledger::credit acknowledges each operation on return. From empty, the Kani
harness credit_once_per_id compares each step of all 64 three-call traces with
prior inputs, not the bit mask: +1 for a new ID, +0 for a retry. IDs 0 through 3
shift a u8 by at most 3; even the fault adds at most 3 unit credits. Sequential
calls only, no ID reuse for different operations. This checks Rust source, not a
binary, persistence, concurrency or longer histories.

On arm64 macOS: rustc 1.100.1, Kani 0.68.0 (nightly-2026-08-21), CBMC 6.11.0.
Setup ~32 s: cargo install --locked kani-verifier && cargo kani setup.
~3.5 s per run. Two ordinary tests miss the last-ID fault, as does Kani at two
steps. At three Kani found 2,3,2: total 3 instead of 2. Restoring |= fixed it
in one line without harness edits. Keep for small reducers; revisit the mutation,
assumptions and unwind bound if the rule or trace length changes.
"""

import re
from hashlib import sha256
from pathlib import Path
from platform import python_version
from subprocess import PIPE, STDOUT, run
from tempfile import TemporaryDirectory


def check(command, *expect, status=0):
    result = run(
        command.split(),
        cwd=directory,
        text=True,
        stdout=PIPE,
        stderr=STDOUT,
        timeout=60,
    )
    if result.returncode != status or not all(s in result.stdout for s in expect):
        raise SystemExit(
            f"Unexpected {command} (exit {result.returncode}):\n{result.stdout}"
        )
    return result.stdout.strip()


checker = Path(__file__).read_bytes()
source = Path(__file__).with_name("retry.rs").read_bytes()
fault = source.replace(b"acknowledged |= bit", b"acknowledged = bit")
short = fault.replace(b"[u8; 3]", b"[u8; 2]")
if fault == source or short == fault:
    raise SystemExit("Missing mutation or bound change")

with TemporaryDirectory() as directory:
    rust = check("rustc --version", "rustc")
    kani = check("kani --version --verbose", "Kani", "rustc", "CBMC")
    tools = f"Python {python_version()}\n{rust}\n{kani}"
    path = Path(directory, "retry.rs")
    for program in (source, fault):
        path.write_bytes(program)
        check("rustc --edition=2024 --test retry.rs -o tests")
        check("./tests", "immediate_retry ... ok", "distinct_operations ... ok")
    print("Ordinary tests passed for both implementations")

    for label, program in (("correct, 3 steps", source), ("last ID, 2 steps", short)):
        path.write_bytes(program)
        check(
            "kani retry.rs",
            "VERIFICATION:- SUCCESSFUL",
            'Status: SUCCESS\n\t - Description: ""first credit missing""',
            'Status: SUCCESS\n\t - Description: ""retry credited twice""',
        )
        print("Verified:", label)

    # Neither pass transfers to the last-ID implementation at three steps.
    path.write_bytes(fault)
    check(
        "kani -Z concrete-playback --concrete-playback inplace retry.rs",
        "** 1 of ",
        'Failed Checks: "retry credited twice"',
        "VERIFICATION:- FAILED",
        status=1,
    )
    playback = path.read_text()
    ids = re.findall(r"vec!\[(\d+)\]", playback)
    if len(ids) != 3 or ids[0] != ids[2] or ids[0] == ids[1]:
        raise SystemExit(f"Expected A B A, got {ids}")
    check(
        "kani playback retry.rs",
        "\nretry credited twice\n",
        "2 passed; 1 failed",
        status=1,
    )
    path.write_text(playback.replace("acknowledged = bit", "acknowledged |= bit"))
    check("kani playback retry.rs", "3 passed; 0 failed")
    print("Replayed:", *ids, "last ID failed; correct passed")

print("PASS", sha256(b"\0".join((source, checker, tools.encode()))).hexdigest())
print(tools)
