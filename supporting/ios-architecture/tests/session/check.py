"""From repo root: python3 supporting/ios-architecture/tests/session/check.py

Only a current success may grant access. From out, begin starts one request
with a fresh ID. Cancel while pending, sign out while pending/granted, or a
current failure ends that session. Each request may complete once, even late.
Enumerate every nonempty prefix through three sessions (at most nine events).
Begin and completion bracket an imagined await: other events may intervene.
Compare out/pending(ID)/granted after every event against the latest session's
history. This tests no scheduler, ID reuse, duplicate callbacks, OS or storage.

A pending-only guard passes four ordinary tests but accepts session 1's success
while 2 waits. Fix: one guard line. Rerun after edits; update the mutation if
the guard moves, and revisit history and bounds if the protocol changes.
SHA-256 identifies source, checker, traces and tool versions, not a binary proof.
On arm64 macOS with local Swift 6.4.4 and Python 3.15.3: no installs or services;
~0.7 s including two builds. Keep as a small regression check; traces grow fast.
"""

from hashlib import sha256
from pathlib import Path
from platform import python_version
from shutil import which
from subprocess import STDOUT, check_output, run
from tempfile import TemporaryDirectory

LIMIT = 3


def oracle(history):
    # Only the suffix after the last boundary can authorize access.
    for event in reversed(history):
        if event in ("signOut", "cancel"):
            return "out"
        if event.startswith("begin:"):
            session = event.split(":")[1]
            if "success:" + session in history:
                return "granted"
            if "failure:" + session in history:
                return "out"
            return "pending:" + session
    return "out"


def enabled(history, limit):
    started = sum(event.startswith("begin:") for event in history)
    state = oracle(history)
    if state == "out":
        if started < limit:
            yield f"begin:{started + 1}"
    else:
        yield "signOut"
        if state.startswith("pending:"):
            yield "cancel"
    # Ending a session doesn't prevent delivery of its suspended request.
    for session in range(1, started + 1):
        outcomes = (f"success:{session}", f"failure:{session}")
        if not any(event in history for event in outcomes):
            yield from outcomes


def traces(limit):
    layer = [()]
    while layer:
        layer = [t + (e,) for t in layer for e in enabled(t, limit)]
        yield from layer


def mismatch(binary, cases):
    inputs = "".join(" ".join(t) + "\n" for t in cases)
    lines = check_output([binary], input=inputs, text=True).splitlines()
    if not cases or len(lines) != len(cases):
        raise SystemExit("Missing trace evidence")
    for trace, line in zip(cases, lines, strict=True):
        expected = [oracle(trace[:i]) for i in range(1, len(trace) + 1)]
        actual = line.split()
        if actual != expected:
            return trace, expected, actual


def build(directory, program):
    swift = Path(directory) / "main.swift"
    binary = Path(directory) / "session"
    swift.write_bytes(program)
    run(["swiftc", "-swift-version", "6", swift, "-o", binary], check=True)
    return binary


if not which("swiftc"):
    raise SystemExit("Local swiftc 6.4.4 required")
compiler = check_output(["swiftc", "--version"], text=True, stderr=STDOUT).strip()
if "Swift version 6.4.4 " not in compiler:
    raise SystemExit(f"Expected Swift 6.4.4, found {compiler}")
model = Path(__file__).read_bytes()
source = Path(__file__).with_name("Session.swift").read_bytes()
fault = source.replace(b"self == .pending(parts[1])", b"case .pending = self")


def key(program, cases):
    inputs = (
        program,
        model,
        repr(cases).encode(),
        compiler.encode(),
        python_version().encode(),
    )
    return sha256(b"\0".join(inputs)).hexdigest()


cases = list(traces(LIMIT))
ordinary = [("begin:1", end) for end in ("success:1", "failure:1", "cancel", "signOut")]
if not all(t in cases for t in ordinary) or oracle(ordinary[0]) != "granted":
    raise SystemExit("Missing ordinary paths or legal grant")

with TemporaryDirectory() as directory:
    failure = mismatch(build(directory, source), cases)
    if failure:
        raise SystemExit(f"Swift disagrees with model: {failure}")
    evidence = key(source, cases)
    if evidence == key(fault, cases):
        raise SystemExit("Changed guard did not invalidate evidence; check mutation")
    if evidence == key(source, list(traces(LIMIT - 1))):
        raise SystemExit("Changed session bound did not invalidate evidence")

    mutant = build(directory, fault)
    if mismatch(mutant, ordinary):
        raise SystemExit("Fault should survive ordinary tests")
    failure = mismatch(mutant, cases)
    witness = ("begin:1", "signOut", "begin:2", "success:1")
    prefix = ["pending:1", "out", "pending:2"]
    stale_grant = (witness, prefix + ["pending:2"], prefix + ["granted"])
    if (
        failure is None
        or failure != stale_grant
        or mismatch(mutant, [witness]) != stale_grant
    ):
        raise SystemExit(f"Expected stale grant not found and replayed: {failure}")
    print("Replayed:", *witness, "expected", failure[1], "got", failure[2])

print(compiler, "Python", python_version())
print("Rejected stale evidence: changed guard, changed session bound")
print(
    "PASS",
    LIMIT,
    "sessions;",
    len(cases),
    "traces;",
    sum(map(len, cases)),
    "steps;",
    evidence,
)
