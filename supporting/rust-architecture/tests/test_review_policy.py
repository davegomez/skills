"""Run: python3 -IB supporting/rust-architecture/tests/test_review_policy.py -v

One synthetic target, mocked Jev, no syntax hits. Only sensitive_log has bands;
the other three questions stay pending. Check 3 representative scores x
(16 subsets + null) x 2 source claims, then same-ID and changed-context retries.
The agent verifies reviewer independence; the CLI blocks disagreements.
"""

import importlib
import io
import json
import os
import subprocess
import sys
import unittest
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
        return "report disagreement"
    return "fix flags" if answer else "clear"


def decide(*args):
    return cli("decide", *args)


def cli(command, *args):
    stdout, stderr = io.StringIO(), io.StringIO()
    with patch.multiple(
        sys, argv=["review.py", command, *args], stdout=stdout, stderr=stderr
    ):
        try:
            code = review.main()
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
            json.loads(state.read_text()),
            {
                "flags": flags,
                "pending": pending,
                "probabilities": {
                    LOG: score,
                    "domain_effect": 1,
                    "raw_input": 0,
                    "unowned_task": 1,
                },
            },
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
                elif step == "report disagreement":
                    self.assertEqual(code, 2, out + err)
                    self.assertIn("human operator", err)
                    self.assertIn(LOG, err)
                    (dispute,) = state.parent.glob("dispute-*.json")
                    expected = json.loads(original)
                    del expected["probabilities"]
                    self.assertEqual(
                        json.loads(dispute.read_text()),
                        {
                            "retained": expected["flags"],
                            "cleared": [],
                            "dispute": expected
                            | {
                                "id": state.stem,
                                "disputed": [LOG],
                                "fallback_answer": answer,
                            },
                        },
                    )
                    dispute.unlink()
                else:
                    reason = {
                        "request independent fallback": "invalid choice",
                        "report missing evidence or add context": "JSON array",
                    }[step]
                    self.assertEqual(code, 2, out + err)
                    self.assertIn(reason, err)
                    self.assertEqual(state.read_bytes(), original)
            if step == "fix flags" or (log_flag and step != "report disagreement"):
                (scope,) = state.parent.glob("dispute-*.json")
                retained = answer if step == "fix flags" else [LOG]
                self.assertEqual(
                    json.loads(scope.read_text()), {"retained": retained, "cleared": []}
                )
                scope.unlink()
            state.unlink()

    def test_unsaved_positive_retires_offline_resolution_before_retry(self):
        self.fixture.prepare_workspace()
        for command, args in [("decide", []), ("check", ["--semantic"])]:
            with self.subTest(command=command):
                os.environ["TYPESAFE_API_KEY"] = ""
                self.fixture.file.write_text(f"fn main() {{}} // synthetic {command}")
                code, out, err = decide(*self.target)
                self.assertEqual(code, 3, err)
                state = self.fixture.store / (json.loads(out)["id"] + ".json")
                self.fixture.respond(sensitive_log=0.99)
                with patch.object(
                    decisions.semantic, "save", side_effect=OSError("private detail")
                ):
                    code, out, err = cli(command, *self.target, *args)
                self.assertEqual(code, 2, out + err)
                self.assertIn(LOG, err)
                self.assertIn("not saved", err)
                for secret in ["private detail", "test-only", "synthetic", "0.99"]:
                    self.assertNotIn(secret, out + err)
                code, out, err = decide(*self.resolution(state, "fallback", []))
                self.assertEqual(code, 2, out + err)
                self.assertIn("no matching pending review", err)
                self.assertEqual(json.loads(decide(*self.target)[1])["answer"], [LOG])
                self.assertEqual(json.loads(decide(*self.target)[1])["answer"], [LOG])
        self.assertEqual(self.fixture.network.call_count, 4)

    def test_cli_clear_after_context_removal(self):
        context = self.fixture.root / "other.rs"
        context.write_text("fn caller() {}")
        self.fixture.respond(sensitive_log=0.9)
        code, out, err = decide(*self.target, "--context", "other.rs")
        self.assertEqual(code, 3, err)
        original = json.loads(out)["id"]
        code, _, err = decide(
            *self.target,
            "--context",
            "other.rs",
            "--resolve",
            original,
            "--source",
            "fallback",
            "--answer",
            "[]",
        )
        self.assertEqual(code, 2, err)
        context.unlink()
        code, out, err = decide(
            *self.target,
            "--adjudicate",
            original,
            "--answer",
            "[]",
            "--rationale",
            "Redaction confirmed",
            "--evidence",
            "tests/redaction.rs:8",
        )
        self.assertEqual(code, 0, err)
        context.write_text("fn caller() {}")
        self.assertEqual(
            decide(*self.target, "--context", "other.rs"), (code, out, err)
        )
        self.fixture.network.assert_called_once()
        # A different context is still eligible, not automatically clear.
        self.assertEqual(decide(*self.target)[0], 3)
        self.assertEqual(self.fixture.network.call_count, 2)

    def test_human_only_disposition_cli(self):
        self.fixture.prepare_workspace()
        state = self.pending(0.05, False)
        verdict = self.resolution(state, "fallback", [LOG])
        self.assertEqual(decide(*verdict)[0], 2)
        args = ["--adjudicate", state.stem, "--answer", json.dumps([LOG])]
        note = [
            "--rationale",
            "Synthetic rationale",
            "--evidence",
            "tests/redaction.rs:8",
        ]
        for invalid in [
            args,
            note,
            args + note[:2],
            args + note[2:],
            args + note + ["--source", "fallback"],
            args + note + ["--resolve", state.stem],
            args + note + ["--answer", "[]"],
            args + note + ["--adjudicate", state.stem],
            args + note + ["--rationale", "other"],
            args + note + ["--context", "../bad.rs"],
            args + note[:2] + ["--evidence", "--private-token"],
            args + note[:2] + ["--evidence", "token=private-token"],
            ["--resolve", state.stem, "--answer", "[]", "--source", "operator"],
        ]:
            with self.subTest(invalid=invalid):
                code, out, err = decide(*self.target, *invalid)
                self.assertEqual(code, 2, out + err)
                self.assertNotIn("private-token", out + err)
                self.assertNotIn("Synthetic rationale", out + err)
        code, out, err = decide(*self.target, *args, *note)
        self.assertEqual(code, 1, err)
        self.assertNotIn("Synthetic rationale", out + err)
        self.assertEqual(
            json.loads(out),
            {"source": "operator", "id": state.stem, "answer": [LOG], "pending": []},
        )
        self.assertEqual(decide(*self.target), (code, out, err))
        self.assertEqual(decide(*self.target, *args, *note)[0], 2)
        self.assertEqual(decide(*verdict)[0], 2)
        check = subprocess.run(
            [decisions.SCRIPTS / "check", *self.target, "--semantic"],
            capture_output=True,
            text=True,
            env=os.environ | {"TYPESAFE_API_KEY": ""},
        )
        self.assertEqual(check.returncode, 1, check.stderr)
        self.assertIn("violation: sensitive_log", check.stdout)
        self.assertNotIn("Synthetic rationale", check.stdout + check.stderr)
        self.fixture.network.assert_called_once()

    def test_disagreement_then_agreement(self):
        def run(command, *args, code):
            result = subprocess.run(
                [decisions.SCRIPTS / command, *args],
                capture_output=True,
                text=True,
                env=os.environ | {"TYPESAFE_API_KEY": ""},
            )
            self.assertEqual(result.returncode, code, result.stdout + result.stderr)
            message = result.stderr if code == 2 else result.stdout
            self.assertIn("disagreement", message)
            self.assertIn(state.stem, message)
            self.assertIn("human operator", message)
            self.assertIn(LOG, message)
            self.assertNotIn("--resolve", message)
            return message

        self.fixture.prepare_workspace()
        (self.fixture.root / "other.rs").write_text("fn other() {}")
        context = ["--context", "other.rs"]
        for score, flagged in [(0.90, True), (0.05, False)]:
            state = self.pending(score, flagged)
            with self.subTest(score=score):
                flags = [LOG] if flagged else []
                conflict = [] if flagged else [LOG]
                run("decide", *self.resolution(state, "fallback", conflict), code=2)
                (dispute,) = state.parent.glob("dispute-*.json")
                blocked = dispute.read_bytes()
                retry = self.resolution(state, "fallback", flags)
                run("decide", *retry, code=2)
                run("decide", *retry, *context, code=2)
                result = json.loads(run("decide", *self.target, code=3))
                self.assertEqual(result["id"], state.stem)
                self.assertEqual(result["escalate"], "operator")
                self.assertEqual(result["answer"], flags)
                self.assertEqual(result["pending"], OTHERS)
                self.assertEqual(result["disputed"], [LOG])
                self.assertNotIn("request", result)
                self.assertNotIn("fallback_tier", result)
                changed = run("decide", *self.target, *context, code=3)
                self.assertEqual(json.loads(changed), result)
                output = run("check", *self.target, "--semantic", code=1)
                self.assertEqual(
                    run("check", *self.target, "--semantic", *context, code=1), output
                )
                self.assertEqual(f"violation: {LOG}" in output, flagged)
                self.assertIn("pending: " + ", ".join(OTHERS), output)
                self.assertNotIn("fallback:", output)
                self.assertEqual(dispute.read_bytes(), blocked)
                dispute.unlink()
            state.unlink()


if __name__ == "__main__":
    unittest.main()
