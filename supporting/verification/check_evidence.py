"""Optional historical check: python3 -I supporting/verification/check_evidence.py -v

Compare saved passes to local inputs and tool versions. Never run the pilots
or update the records here. A mismatch calls for a fresh run, not a waiver.
"""

import unittest
from hashlib import sha256
from pathlib import Path
from platform import python_version
from subprocess import STDOUT, check_output
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent


def version(command, cwd=None):
    return check_output(command.split(), cwd=cwd, text=True, stderr=STDOUT).strip()


def matches(saved, inputs, tools):
    digest = sha256(inputs + b"\0" + tools.encode()).hexdigest()
    return saved == f"PASS {digest}\n{tools}\n"


class HistoricalEvidence(unittest.TestCase):
    def check(self, path, versions, *changes):
        source = HERE.parent / path
        checker = source.with_name("check.py")
        inputs = source.read_bytes() + b"\0" + checker.read_bytes()
        tools = f"Python {python_version()}\n{versions}"
        record = HERE / f"{source.parent.name}.pass"
        saved = record.read_text()
        self.assertTrue(matches(saved, inputs, tools), f"Stale or invalid {record}")
        self.assertFalse(matches("", inputs, tools))
        self.assertFalse(matches(saved.replace("PASS", "FAIL"), inputs, tools))
        self.assertFalse(matches(saved, inputs, tools + " changed"))
        for before, after in changes:
            with self.subTest(change=before):
                # A source fragment can also appear in the checker's mutation.
                changed = inputs.replace(before, after, 1)
                self.assertNotEqual(inputs, changed)
                self.assertFalse(matches(saved, changed, tools))

    def test_session(self):
        self.check(
            "ios-architecture/tests/session/Session.swift",
            version("swiftc --version"),
            (b"self == .pending(parts[1])", b"case .pending = self"),
            (b"LIMIT = 3", b"LIMIT = 2"),
        )

    def test_retry(self):
        with TemporaryDirectory() as directory:
            rust = version("rustc --version", directory)
            kani = version("kani --version --verbose", directory)
        self.check(
            "rust-architecture/tests/retry/retry.rs",
            f"{rust}\n{kani}",
            (b"acknowledged |= bit", b"acknowledged = bit"),
            (b"[u8; 3]", b"[u8; 2]"),
            (b"kani::assume(id < 4)", b"kani::assume(id < 3)"),
        )


if __name__ == "__main__":
    unittest.main()
