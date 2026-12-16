"""No network or real credentials. Use a disposable independent signing key."""

import importlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SCRIPTS = Path(__file__).resolve().parents[3] / "skills/rust-architecture/scripts"
sys.path.insert(0, str(SCRIPTS))
semantic = importlib.import_module("semantic")


class Decisions(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name).resolve()
        self.root = self.home / "project"
        self.root.mkdir()
        self.file = self.root / "main.rs"
        self.file.write_text('fn main() { tracing::info!("synthetic marker"); }')
        self.profile = self.root / "rust-architecture.json"
        self.configure()
        self.enterContext(
            patch.dict(
                os.environ,
                {
                    "HOME": str(self.home),
                    "TYPESAFE_API_KEY": "",
                    "CARGO_HOME": os.environ.get(
                        "CARGO_HOME", str(Path.home() / ".cargo")
                    ),
                    "RUSTUP_HOME": os.environ.get(
                        "RUSTUP_HOME", str(Path.home() / ".rustup")
                    ),
                },
            )
        )
        self.config = self.home / ".config/rust-architecture"
        self.config.mkdir(parents=True)
        self.spec = semantic.definition()
        self.labels = list(self.spec["questions"])
        self.clear = dict.fromkeys(self.labels, False)
        self.send = semantic.post
        self.network = self.enterContext(
            patch.object(
                semantic, "post", side_effect=AssertionError("unexpected transmission")
            )
        )

    def configure(self, **changes):
        data = {
            "project_name": "test",
            "surfaces": ["cli"],
            "first_feature": "orders",
            "code_may_leave_machine": True,
            "regulated_data": False,
        }
        self.profile.write_text(json.dumps(data | changes))

    def decide(self, **kwargs):
        return semantic.decide(self.root, Path("main.rs"), **kwargs)

    def sign(self, result, answers, trusted=True):
        key = self.home / ("reviewer" if trusted else "author")
        if not key.exists():
            subprocess.run(
                ["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(key)],
                check=True,
            )
        if trusted:
            (self.config / "allowed_signers").write_text(
                "rust-reviewer " + key.with_suffix(".pub").read_text()
            )
        path = self.home / "verdict.json"
        path.write_text(json.dumps({"id": result["id"], "answers": answers}))
        path.with_suffix(".json.sig").unlink(missing_ok=True)
        subprocess.run(
            [
                "ssh-keygen",
                "-q",
                "-Y",
                "sign",
                "-f",
                str(key),
                "-n",
                "rust-architecture",
                str(path),
            ],
            check=True,
        )
        return path

    def respond(self, **scores):
        os.environ["TYPESAFE_API_KEY"] = "test-only"
        self.network.side_effect = None
        self.network.return_value = {
            "model": self.spec["model"],
            "answers": {
                key: {"type": "noul", "noul": scores.get(key, 0.01)}
                for key in self.labels
            },
        }

    def calibrate(self):
        report = {
            "definition": semantic.digest(self.spec),
            "model": self.spec["model"],
            "thresholds": dict.fromkeys(self.labels, {"no": 0.05, "yes": 0.9}),
        }
        (self.config / "calibration.json").write_text(json.dumps(report))

    def test_offline_privacy_and_limits(self):
        self.assertEqual(self.decide()["reason"], "offline")
        self.assertEqual(self.decide(jev=True)["reason"], "no_api_key")
        os.environ["TYPESAFE_API_KEY"] = "test-only"
        self.configure(code_may_leave_machine=False)
        self.assertEqual(self.decide(jev=True)["reason"], "local_only")
        self.configure(regulated_data=True)
        self.assertEqual(self.decide(jev=True)["reason"], "local_only")
        self.profile.unlink()
        self.assertEqual(self.decide(jev=True)["reason"], "local_only")
        self.configure()
        self.calibrate()
        for text in [
            'let token = "synthetic";',
            'let api_key = String::from("synthetic");',
            'const AUTH: &str = "Basic dGVzdDpkZW1v";',
            "test@example.invalid",
            "-----BEGIN PRIVATE KEY-----",
            "a" * 50000,
        ]:
            self.file.write_text(text)
            result = self.decide(jev=True)
            self.assertTrue(result["pending"])
            self.assertNotIn(text, json.dumps(result))
        self.network.assert_not_called()

    def test_pending_signature_replay_and_stale_evidence(self):
        pending = self.decide()
        path = self.sign(pending, self.clear)
        self.assertFalse(self.decide(resolve=path)["pending"])
        self.assertEqual(self.decide(jev=True)["source"], "independent")
        self.network.assert_not_called()
        old = self.file.read_bytes()
        self.file.write_bytes(old + b"\n")
        self.assertTrue(self.decide()["pending"])
        with self.assertRaises(ValueError):
            self.decide(resolve=path)
        self.file.write_bytes(old)
        with patch.object(
            semantic, "definition", return_value=self.spec | {"revision": 100}
        ):
            self.assertTrue(self.decide()["pending"])
        trust = self.config / "allowed_signers"
        original = trust.read_bytes()
        trust.unlink()
        self.assertTrue(self.decide()["pending"])
        trust.write_bytes(original)
        self.assertEqual(self.decide()["source"], "independent")

    def test_no_author_clear_or_partial_signed_answer(self):
        pending = self.decide()
        for ans in [
            {},
            self.clear | {"unexpected": True},
            self.clear | {"sensitive_log": 0},
        ]:
            path = self.sign(pending, ans)
            with self.assertRaises(ValueError):
                self.decide(resolve=path)
        path = self.sign(pending, self.clear, trusted=False)
        with self.assertRaises(ValueError):
            self.decide(resolve=path)
        self.assertTrue(self.decide()["pending"])

    def test_mixed_answer_preserves_flags_and_accepts_independent_clearance(self):
        self.calibrate()
        self.respond(domain_effect=0.99, sensitive_log=0.5)
        result = self.decide(jev=True)
        self.assertEqual(result["pending"], ["sensitive_log"])
        self.assertEqual(result["answer"], ["domain_effect"])
        self.assertNotIn("synthetic marker", json.dumps(result))
        self.assertNotIn(str(self.root), str(self.network.call_args))
        with self.assertRaises(ValueError):
            self.decide(resolve=self.sign(result, self.clear))
        path = self.sign(result, self.clear | {"domain_effect": True})
        self.decide(resolve=path)
        replay = self.decide()
        self.assertEqual(replay["answer"], ["domain_effect"])
        self.assertEqual(replay["pending"], [])
        self.network.assert_called_once()

    def test_no_automatic_verdict_until_calibrated(self):
        self.respond(sensitive_log=0.98)
        self.assertEqual(self.decide(jev=True)["reason"], "uncalibrated")
        self.network.assert_not_called()
        self.calibrate()
        result = self.decide(jev=True)
        self.assertEqual(result["answer"], ["sensitive_log"])
        self.assertEqual(result["pending"], [])
        self.assertEqual(result["source"], "jev")

    def test_restricted_inputs_and_stale_calibration(self):
        self.respond()
        self.calibrate()
        path = self.config / "calibration.json"
        report = json.loads(path.read_text())
        report["definition"] = "stale"
        path.write_text(json.dumps(report))
        self.assertEqual(self.decide(jev=True)["reason"], "uncalibrated")
        self.calibrate()
        report = json.loads(path.read_text())
        report["thresholds"]["domain_effect"]["yes"] = 0.05
        path.write_text(json.dumps(report))
        with self.assertRaises(ValueError):
            self.decide(jev=True)
        self.file.unlink()
        self.file.symlink_to(self.profile)
        with self.assertRaises(ValueError):
            self.decide(jev=True)
        self.network.assert_not_called()

    def test_partial_calibration_never_decides_missing_labels(self):
        self.calibrate()
        self.respond(raw_input=1, domain_effect=0, sensitive_log=0.9, unowned_task=0.05)
        path = self.config / "calibration.json"
        report = json.loads(path.read_text())
        for key in ("domain_effect", "raw_input"):
            del report["thresholds"][key]
        path.write_text(json.dumps(report))
        result = self.decide(jev=True)
        self.assertEqual(result["pending"], ["domain_effect", "raw_input"])
        self.assertEqual(result["answer"], ["sensitive_log"])
        report["thresholds"]["unowned_task"]["no"] = 0.21
        path.write_text(json.dumps(report))
        with self.assertRaises(ValueError):
            self.decide(jev=True)
        report["thresholds"] = {}
        path.write_text(json.dumps(report))
        self.assertEqual(self.decide(jev=True)["reason"], "uncalibrated")
        self.network.assert_called_once()

    def test_syntax_evidence_cannot_be_cleared_by_a_model(self):
        self.calibrate()
        self.respond()
        for case, label in [
            ("zoom-nan", "raw_input"),
            ("deadline-detach", "unowned_task"),
            ("drop-handle", "unowned_task"),
        ]:
            self.file.write_text(self.snippet(case))
            local = self.decide()
            self.assertIn(label, local["evidence"])
            result = self.decide(jev=True)
            self.assertEqual(result["pending"], [label])
            self.assertEqual(result["answer"], [])
            self.assertEqual(result["reason"], "syntax_review")
            self.decide(resolve=self.sign(result, self.clear))
            self.assertEqual(self.decide()["source"], "independent")
        for case in ("zoom-range", "deadline-reap", "return-handle", "tracker-drained"):
            self.file.write_text(self.snippet(case))
            self.assertFalse(self.decide(jev=True)["pending"])

    def snippet(self, name):
        cases = json.loads(Path(__file__).with_name("calibration.json").read_text())
        return next(c["rust"] for c in cases if c["id"] == name)

    def test_syntax_ignores_quoted_and_borrowed_handles(self):
        store = self.home / "checks"
        for code in [
            'fn f(){ /* tokio::spawn(a()); */ let _ = r#"tokio::spawn(b());"#; }',
            "async fn f(){ let mut j=tokio::spawn(work()); timeout(d,&mut j).await; j.await; }",
            "fn f(){ let _ = 1; tokio::spawn(work()).abort(); }",
            "fn f(s:&str){ if let Ok(x)=s.parse::<f32>() { if !x.is_finite() || x>1.0 { return; } } }",
        ]:
            self.assertEqual(semantic.syntax_evidence(code, store), {})
        for code, reason in [
            (
                "async fn f(){tokio::time::timeout(d, tokio::spawn(a())).await;}",
                "timeout_owns_task",
            ),
            ("fn f(){ let _ = tokio::task::spawn_blocking(job); }", "discarded_spawn"),
            ("fn f(){ std::mem::drop(tokio::spawn(job())); }", "discarded_spawn"),
        ]:
            self.assertEqual(
                semantic.syntax_evidence(code, store), {"unowned_task": [reason]}
            )

    def test_parser_failure_cannot_clear_or_upload(self):
        self.calibrate()
        self.respond()
        self.file.write_text("fn broken() { tokio::spawn(")
        result = self.decide(jev=True)
        self.assertEqual(result["reason"], "syntax_unavailable")
        self.assertEqual(set(result["pending"]), set(self.labels))
        self.network.assert_not_called()

    def test_transport_fails_closed_and_never_redirects(self):
        transport = semantic.post
        self.network.side_effect = None
        with patch("http.client.HTTPSConnection") as http:
            connection = http.return_value
            response = connection.getresponse.return_value
            response.status = 302
            with self.assertRaises(ValueError):
                self.send({}, "test-only")
            connection.request.assert_called_once()
            connection.close.assert_called_once()
            response.status = 200
            response.read.return_value = b'{"model":"test"}'
            self.assertEqual(self.send({}, "test-only"), {"model": "test"})
        transport.assert_not_called()

    def test_calibration_uses_holdout_and_rejects_inversions(self):
        sys.path.insert(0, str(Path(__file__).parent))
        self.addCleanup(sys.path.pop, 0)
        calibration = importlib.import_module("calibrate")
        cases = calibration.fixtures(self.spec)
        scores = {
            case["id"]: {
                label: 0.95 if label in case["labels"] else 0.05
                for label in self.labels
            }
            for case in cases
        }
        scores["deadline-detach"]["unowned_task"] = 0.01
        scores["zoom-nan"]["raw_input"] = 0.01
        result = calibration.report(self.spec, cases, scores)
        self.assertEqual(set(result["thresholds"]), set(self.labels))
        self.assertIn("unowned_task", result["deferred"]["deadline-detach"])
        self.assertIn("raw_input", result["deferred"]["zoom-nan"])
        (self.config / "calibration.json").write_text(json.dumps(result, indent=2))
        self.assertEqual(
            semantic.thresholds(self.config, self.spec), result["thresholds"]
        )
        # Overlap inside the abstention interval is safe, even at equal scores.
        scores["quote-rule"]["domain_effect"] = 0.87
        scores["trace-length"]["domain_effect"] = 0.87
        result = calibration.report(self.spec, cases, scores)
        self.assertLessEqual(result["thresholds"]["domain_effect"]["no"], 0.05)
        self.assertGreaterEqual(result["thresholds"]["domain_effect"]["yes"], 0.90)
        for split in ("holdout", "validation"):
            example = next(
                c for c in cases if c["split"] == split and "raw_input" in c["labels"]
            )
            scores[example["id"]]["raw_input"] = 0.01
            result = calibration.report(self.spec, cases, scores)
            self.assertEqual(
                set(result["thresholds"]), set(self.labels) - {"raw_input"}
            )
            self.assertIn("raw_input", result["failures"])
            scores[example["id"]]["raw_input"] = 0.95
        for case in cases:
            if case["split"] == "validation":
                scores[case["id"]]["sensitive_log"] = 0.5
        scores["race-detach"]["unowned_task"] = 0.0
        result = calibration.report(self.spec, cases, scores)
        self.assertEqual(set(result["thresholds"]), {"domain_effect", "raw_input"})
        self.assertEqual(set(result["failures"]), {"sensitive_log", "unowned_task"})
        self.assertIn("sensitive_log", result["deferred"][example["id"]])
        (self.config / "calibration.json").write_text(json.dumps(result, indent=2))
        self.assertEqual(
            semantic.thresholds(self.config, self.spec), result["thresholds"]
        )
        self.network.assert_not_called()

    def test_calibration_cli_never_installs_or_reports_partial_results(self):
        sys.path.insert(0, str(Path(__file__).parent))
        self.addCleanup(sys.path.remove, str(Path(__file__).parent))
        calibration = importlib.import_module("calibrate")
        output = io.StringIO()
        with (
            patch.object(sys, "argv", ["calibrate"]),
            patch.object(sys, "stdout", output),
        ):
            self.assertEqual(calibration.main(), 0)
        self.assertIn("0 requests", output.getvalue())
        self.network.assert_not_called()
        with (
            patch.object(sys, "argv", ["calibrate", "--live"]),
            patch.object(sys, "stderr", io.StringIO()),
        ):
            with self.assertRaises(SystemExit):
                calibration.main()
            self.respond()
            with patch.object(sys, "stdout", io.StringIO()) as failed:
                self.network.side_effect = TimeoutError()
                with self.assertRaises(SystemExit):
                    calibration.main()
                self.assertEqual(failed.getvalue(), "")
            self.respond()
            with patch.object(sys, "stdout", io.StringIO()) as report:
                self.assertEqual(calibration.main(), 1)
                self.assertIn("failures", json.loads(report.getvalue()))
        self.assertFalse((self.config / "calibration.json").exists())

    def test_malformed_or_failed_model_stays_pending(self):
        self.calibrate()
        self.respond()
        for bad in [True, 1.01, -1, None, float("nan")]:
            self.network.return_value["answers"]["domain_effect"]["noul"] = bad
            self.assertTrue(self.decide(jev=True)["pending"])
        self.respond()
        self.network.return_value["model"] = "unexpected"
        self.assertTrue(self.decide(jev=True)["pending"])
        self.network.side_effect = TimeoutError("private")
        result = self.decide(jev=True)
        self.assertTrue(result["pending"])
        self.assertNotIn("private", json.dumps(result))

    def test_cli_and_check_do_not_emit_source_or_bypass_structural_checks(self):
        def run(*args, code):
            proc = subprocess.run(args, capture_output=True, text=True, cwd=self.root)
            self.assertNotIn("synthetic marker", proc.stdout + proc.stderr)
            self.assertNotIn("Traceback", proc.stderr)
            self.assertEqual(proc.returncode, code, proc.stdout + proc.stderr)
            return proc.stdout

        (self.root / "Cargo.toml").write_text("""[package]
name="test"
version="0.1.0"
edition="2024"
rust-version="1.85.0"
[[bin]]
name="test"
path="main.rs"
[lints.rust]
unsafe_code="forbid"
[lints.clippy]
unwrap_used="deny"
""")
        (self.root / "rust-toolchain.toml").write_text(
            '[toolchain]\nchannel="1.85.0"\n'
        )
        run("cargo", "+stable", "generate-lockfile", "--offline", code=0)
        command = [SCRIPTS / "decide", self.root, "main.rs"]
        check = [SCRIPTS / "check", self.root, "main.rs", "--semantic"]
        run(*command, "--j", code=2)
        run(*check, "--j", code=2)
        result = json.loads(run(*command, code=3))
        self.assertIn("pending:", run(*check, code=1))
        path = self.sign(result, self.clear)
        run(*command, "--resolve", path, code=0)
        self.assertIn("independent", run(*check, code=0))
        self.file.write_text("fn main() {}")
        pending = json.loads(run(*command, code=3))
        path = self.sign(pending, self.clear | {"domain_effect": True})
        run(*command, "--resolve", path, code=1)
        self.assertIn("violation: domain_effect", run(*check, code=1))
        (self.root / "rust-toolchain.toml").unlink()
        self.assertIn("violation: toolchain", run(*check, code=1))
        run(SCRIPTS / "check", self.root, "--audit", "--jev", code=2)
        run(SCRIPTS / "decide", self.root, "../main.rs", code=2)


if __name__ == "__main__":
    unittest.main()
