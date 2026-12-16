"""Run: python3 -IB supporting/rust-architecture/tests/test_review_policy.py -v

One synthetic target, mocked Jev, no syntax hits. Only sensitive_log has bands;
the other three questions stay pending. Check 3 representative scores x
(16 subsets + null) x 2 source claims, then one same-ID retry. The agent,
not the CLI, verifies reviewer independence and must not reroll disagreements.
"""

import importlib
import io
import json
import os
import subprocess
import sys
import unittest
import warnings
from itertools import combinations, product
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
decisions = importlib.import_module("test_decisions")
review = importlib.import_module("review")

LOG = "sensitive_log"
OTHERS = ["domain_effect", "raw_input", "unowned_task"]
BANDS = [(0.05, False), (0.50, None), (0.90, True)]


def disposition(log_flag, source, answer):
    if source != "fallback":
        return "request independent fallback"
    if answer is None:
        return "report missing evidence or add context"
    if log_flag is not None and (LOG in answer) != log_flag:
        return "report disagreement or add context"
    return "fix flags" if answer else "clear"


def decide(*args):
    stdout, stderr = io.StringIO(), io.StringIO()
    with patch.multiple(
        sys, argv=["review.py", "decide", *args], stdout=stdout, stderr=stderr
    ):
        try:
            code = review.decision_cli()
        except SystemExit as error:
            code = error.code
    return code, stdout.getvalue(), stderr.getvalue()


class ReviewPolicy(unittest.TestCase):
    def setUp(self):
        self.fixture = decisions.Decisions()
        self.addCleanup(self.fixture.doCleanups)
        self.fixture.setUp()
        self.target = [str(self.fixture.root), "main.rs"]

    def pending(self, score, log_flag):
        self.fixture.respond(
            sensitive_log=score, domain_effect=1, raw_input=0, unowned_task=1
        )
        code, out, err = decide(*self.target)
        self.assertEqual(code, 3, err)
        result = json.loads(out)
        self.assertEqual(result["source"], "jev")
        self.assertEqual(result["escalate"], "fallback")
        self.assertEqual(result["request"]["id"], result["id"])
        flags = [LOG] if log_flag else []
        pending = sorted(OTHERS + ([LOG] if log_flag is None else []))
        self.assertEqual(result["answer"], flags)
        self.assertEqual(result["pending"], pending)
        store = self.fixture.home / ".local/state/rust-architecture"
        state = store / (result["id"] + ".json")
        self.assertEqual(
            json.loads(state.read_text()), {"flags": flags, "pending": pending}
        )
        return state

    def resolution(self, state, source, answer):
        args = [*self.target, "--resolve", state.stem, "--source", source]
        return [*args, "--answer", json.dumps(answer)]

    def assert_resolved(self, state, out, answer):
        expected = {
            "id": state.stem,
            "source": "fallback",
            "answer": answer,
            "pending": [],
        }
        self.assertEqual(json.loads(out), expected)
        self.assertEqual(json.loads(state.read_text()), expected)

    def test_review_outcomes(self):
        labels = sorted(OTHERS + [LOG])
        answers = [list(s) for n in range(5) for s in combinations(labels, n)] + [None]
        for (score, log_flag), source, answer in product(
            BANDS, ["fallback", "author"], answers
        ):
            state = self.pending(score, log_flag)
            step = disposition(log_flag, source, answer)
            with self.subTest(score=score, source=source, answer=answer, step=step):
                original = state.read_bytes()
                code, out, err = decide(*self.resolution(state, source, answer))
                if step in ("clear", "fix flags"):
                    self.assertEqual(code, 0 if step == "clear" else 1, err)
                    self.assert_resolved(state, out, answer)
                else:
                    reason = {
                        "request independent fallback": "invalid choice",
                        "report missing evidence or add context": "JSON array",
                        "report disagreement or add context": "cannot drop"
                        if log_flag
                        else "conflicts with Jev",
                    }[step]
                    self.assertEqual(code, 2, out + err)
                    self.assertIn(reason, err)
                    self.assertEqual(state.read_bytes(), original)
            state.unlink()

    def test_disagreement_then_agreement(self):
        state = self.pending(0.90, True)
        original = state.read_bytes()
        for answer in ([], [LOG]):
            args = self.resolution(state, "fallback", answer)
            result = subprocess.run(
                [decisions.SCRIPTS / "decide", *args],
                capture_output=True,
                text=True,
                env=os.environ | {"TYPESAFE_API_KEY": ""},
            )
            if answer and result.returncode == 1:
                self.assert_resolved(state, result.stdout, [LOG])
                warnings.warn(
                    "Policy forbids rerolling; decide accepted the same-ID retry with the flag intact",
                    stacklevel=1,
                )
            else:
                self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
                if not answer:
                    self.assertIn("cannot drop", result.stderr)
                self.assertEqual(state.read_bytes(), original)


if __name__ == "__main__":
    unittest.main()
