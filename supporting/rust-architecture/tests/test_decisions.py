"""Offline decision tests. Simulate fallback answers, never start a model."""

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
        self.store = self.home / ".local/state/rust-architecture"
        self.config = self.home / ".config/rust-architecture"
        self.config.mkdir(parents=True)
        self.spec = semantic.definition()
        self.labels = list(self.spec["questions"])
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

    def resolve(self, result, answer, **kwargs):
        return self.decide(
            resolve=result["id"], reviewer="fallback", answer=answer, **kwargs
        )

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

    def use_thresholds(self, bands):
        self.spec["thresholds"] = bands
        self.enterContext(patch.object(semantic, "definition", return_value=self.spec))

    def test_privacy_and_limits(self):
        self.assertEqual(self.decide()["reason"], "no_api_key")
        os.environ["TYPESAFE_API_KEY"] = "test-only"
        self.configure(code_may_leave_machine=False)
        self.assertEqual(self.decide()["reason"], "local_only")
        self.configure(regulated_data=True)
        self.assertEqual(self.decide()["reason"], "local_only")
        self.profile.unlink()
        self.assertEqual(self.decide()["reason"], "local_only")
        self.configure()
        for text in [
            'let token = "synthetic";',
            'let api_key = String::from("synthetic");',
            'const AUTH: &str = "Basic dGVzdDpkZW1v";',
            "test@example.invalid",
            "-----BEGIN PRIVATE KEY-----",
            "a" * 50000,
        ]:
            self.file.write_text(text)
            result = self.decide()
            self.assertTrue(result["pending"])
            self.assertNotIn(text, json.dumps(result))
        self.network.assert_not_called()

    def test_pending_fallback_replay_and_stale_evidence(self):
        pending = self.decide()
        self.assertEqual(pending["escalate"], "fallback")
        self.assertEqual(pending["fallback_tier"], "medium")
        request = pending["request"]
        self.assertEqual(request["questions"], self.spec["questions"])
        self.assertEqual(request["target"], "main.rs")
        self.assertNotIn("synthetic marker", json.dumps(request))
        self.assertNotIn("probabilities", request)
        with patch.dict(os.environ, TYPESAFE_API_KEY="test-only"):
            self.assertFalse(self.resolve(pending, [])["pending"])
            self.assertEqual(self.decide()["source"], "fallback")
        with self.assertRaises(ValueError):
            self.resolve(pending, ["domain_effect"])
        self.network.assert_not_called()
        old = self.file.read_bytes()
        self.file.write_bytes(old + b"\n")
        self.assertTrue(self.decide()["pending"])
        with self.assertRaises(ValueError):
            self.resolve(pending, [])
        self.file.write_bytes(old)
        with patch.object(
            semantic, "definition", return_value=self.spec | {"revision": 100}
        ):
            self.assertTrue(self.decide()["pending"])
        self.configure(code_may_leave_machine=False)
        self.assertTrue(self.decide()["request"]["local_only"])

    def test_pending_scores_replay_without_changing_fallback_authority(self):
        self.respond(sensitive_log=0.5)
        pending = self.decide()
        self.assertIn("sensitive_log", pending["pending"])
        self.respond(sensitive_log=0.01)
        self.assertEqual(self.decide(), pending)
        os.environ.pop("TYPESAFE_API_KEY")
        self.assertEqual(self.decide(), pending)
        accepted = self.resolve(pending, ["sensitive_log"])
        self.assertEqual(accepted["answer"], ["sensitive_log"])
        self.assertEqual(self.decide(), accepted)
        self.network.assert_called_once()

    def test_unscored_review_retries_only_when_eligible(self):
        pending = self.decide()
        self.assertEqual(pending["reason"], "no_api_key")
        self.respond()
        self.network.side_effect = TimeoutError()
        self.assertEqual(self.decide()["reason"], "jev_unavailable")
        self.configure(code_may_leave_machine=False)
        self.respond(sensitive_log=0.99)
        self.assertEqual(self.decide()["reason"], "local_only")
        self.network.assert_called_once()
        self.configure()
        scored = self.decide()
        self.assertEqual(scored["id"], pending["id"])
        self.assertEqual(scored["answer"], ["sensitive_log"])
        self.assertEqual(self.decide(), scored)
        self.assertEqual(self.network.call_count, 2)

    def test_invalid_cached_scores_cannot_clear_a_flag_or_trigger_a_retry(self):
        self.respond(sensitive_log=0.99)
        result = self.decide()
        store = self.home / ".local/state/rust-architecture"
        state = store / (result["id"] + ".json")
        scores = result["probabilities"]
        record = json.loads(state.read_text())
        for invalid in [
            None,
            {},
            {"sensitive_log": 0.99},
            scores | {"unexpected": 0},
            *(scores | {"raw_input": p} for p in [True, "0", -1, 1.1, float("nan")]),
        ]:
            state.write_text(json.dumps(record | {"probabilities": invalid}))
            with self.assertRaises(ValueError):
                self.decide()
            with self.assertRaises(ValueError):
                self.resolve(result, ["sensitive_log"])
        for change in [{"flags": []}, {"pending": []}]:
            state.write_text(json.dumps(record | change))
            with self.assertRaises(ValueError):
                self.decide()
            with self.assertRaises(ValueError):
                self.resolve(result, [])
        self.network.assert_called_once()

    def test_legacy_flags_survive_first_cached_score(self):
        result = self.decide()
        store = self.home / ".local/state/rust-architecture"
        state = store / (result["id"] + ".json")
        pending = sorted(set(self.labels) - {"sensitive_log"})
        state.write_text(json.dumps({"flags": ["sensitive_log"], "pending": pending}))
        self.respond(sensitive_log=0.01)
        with (
            patch.object(semantic, "save", side_effect=OSError("private detail")),
            self.assertRaisesRegex(OSError, "sensitive_log"),
        ):
            self.decide()
        self.network.assert_not_called()
        self.assertEqual(json.loads(state.read_text())["flags"], ["sensitive_log"])
        scored = self.decide()
        self.assertEqual(scored["answer"], ["sensitive_log"])
        self.assertEqual(self.decide(), scored)
        with self.assertRaises(semantic.ReviewDisagreement):
            self.resolve(result, [])
        self.network.assert_called_once()

    def test_partial_score_write_protects_new_and_legacy_flags(self):
        self.use_thresholds(dict.fromkeys(self.labels, {"no": 0.05, "yes": 0.9}))
        result = self.decide()
        path = self.store / (result["id"] + ".json")
        semantic.save(path, {"flags": ["raw_input"], "pending": ["sensitive_log"]})
        self.respond(sensitive_log=0.99)
        save = semantic.save

        def fail_id_write(dest, record):
            if dest == path:
                raise OSError("disk full")
            save(dest, record)

        with (
            patch.object(semantic, "save", side_effect=fail_id_write),
            self.assertRaisesRegex(OSError, "sensitive_log"),
        ):
            self.decide()
        with self.assertRaisesRegex(ValueError, "no matching pending review"):
            self.resolve(result, [])
        self.configure(regulated_data=True)
        other = self.decide()
        self.assertEqual(other["answer"], ["raw_input", "sensitive_log"])
        with self.assertRaises(semantic.ReviewDisagreement):
            self.resolve(other, [])
        self.network.assert_called_once()

    def test_no_author_clear_or_invalid_answer(self):
        self.respond(sensitive_log=0.99)
        pending = self.decide()
        for ans in [{}, [True], ["unexpected"], ["raw_input", "raw_input"], None]:
            with self.assertRaises(ValueError):
                self.resolve(pending, ans)
        with self.assertRaises(ValueError):
            self.decide(resolve=pending["id"], reviewer="orchestrator", answer=[])
        with self.assertRaises(ValueError):
            self.decide(resolve="wrong", reviewer="fallback", answer=[])
        self.assertEqual(self.resolve(pending, ["sensitive_log"])["source"], "fallback")
        self.network.assert_called_once()

    def test_fallback_context_is_bound_to_the_request(self):
        caller = self.root / "caller.rs"
        caller.write_text("fn caller() {}")
        context = [Path("caller.rs")]
        pending = self.decide(context=context)
        self.assertEqual(pending["request"]["context"], ["caller.rs"])
        self.assertNotIn("fn caller", json.dumps(pending))
        with self.assertRaises(ValueError):
            self.resolve(pending, [])
        self.resolve(pending, ["raw_input"], context=context)
        self.assertEqual(self.decide(context=context)["answer"], ["raw_input"])
        caller.write_text("fn changed() {}")
        self.assertTrue(self.decide(context=context)["pending"])
        self.respond()
        caller.write_text('let token = "synthetic";')
        self.assertTrue(self.decide(context=context)["request"]["local_only"])
        self.network.assert_not_called()
        caller.unlink()
        caller.symlink_to(self.file)
        for bad in ("caller.rs", "../file.rs", "main.rs", "rust-architecture.json"):
            with self.assertRaises(ValueError):
                self.decide(context=[Path(bad)])

    def test_mixed_answer_preserves_flags_and_accepts_independent_clearance(self):
        self.use_thresholds(dict.fromkeys(self.labels, {"no": 0.05, "yes": 0.9}))
        self.respond(domain_effect=0.99, sensitive_log=0.5)
        result = self.decide()
        self.assertEqual(result["pending"], ["sensitive_log"])
        self.assertEqual(result["answer"], ["domain_effect"])
        self.assertNotIn("synthetic marker", json.dumps(result))
        self.assertNotIn(str(self.root), str(self.network.call_args))
        self.resolve(result, ["domain_effect"])
        replay = self.decide()
        self.assertEqual(replay["answer"], ["domain_effect"])
        self.assertEqual(replay["pending"], [])
        self.network.assert_called_once()

    def test_disagreement_survives_context_profile_and_syntax_changes(self):
        self.use_thresholds(dict.fromkeys(self.labels, {"no": 0.05, "yes": 0.9}))
        self.respond(domain_effect=0.99, sensitive_log=0.5)
        caller = self.root / "caller.rs"
        caller.write_text("fn caller() {}")
        context = [Path("caller.rs")]
        result = self.decide(context=context)
        with self.assertRaisesRegex(ValueError, "human operator"):
            self.resolve(result, ["raw_input", "sensitive_log"], context=context)
        blocked = self.decide(context=context)
        self.assertEqual(blocked["answer"], ["domain_effect"])
        self.assertEqual(blocked["pending"], ["sensitive_log"])
        self.assertEqual(blocked["disputed"], ["domain_effect", "raw_input"])
        caller.write_text("fn changed() {}")
        self.assertEqual(self.decide(context=context), blocked)
        caller.unlink()
        self.assertEqual(self.decide(), blocked)
        self.configure(code_may_leave_machine=False)
        self.assertEqual(self.decide(), blocked)
        with patch.object(semantic, "syntax_evidence", return_value=None):
            self.assertEqual(self.decide()["id"], result["id"])
        self.network.assert_called_once()

        self.configure()
        with patch.object(
            semantic, "definition", return_value=self.spec | {"revision": 100}
        ):
            self.assertEqual(self.decide()["escalate"], "fallback")
        self.file.write_text("fn main() {}")
        fresh = self.decide()
        self.assertNotEqual(fresh["id"], result["id"])
        self.assertEqual(fresh["escalate"], "fallback")
        self.assertEqual(self.network.call_count, 2)

    def test_disagreement_overrides_other_pending_and_accepted_ids(self):
        self.respond()
        other = Path("other.rs")
        (self.root / other).write_text("fn caller() {}")
        accepted = self.decide(context=[other])
        self.resolve(accepted, [], context=[other])
        (self.root / other).write_text("fn changed() {}")
        pending = self.decide(context=[other])
        result = self.decide()
        with self.assertRaisesRegex(ValueError, "no matching pending review"):
            self.resolve(result, ["sensitive_log"], context=[other])
        with self.assertRaises(semantic.ReviewDisagreement):
            self.resolve(result, ["sensitive_log"])
        with self.assertRaisesRegex(semantic.ReviewDisagreement, result["id"]):
            self.resolve(pending, [], context=[other])
        for code in ["fn changed() {}", "fn caller() {}", "fn unrelated() {}"]:
            (self.root / other).write_text(code)
            blocked = self.decide(context=[other])
            self.assertEqual(blocked["id"], result["id"])
            self.assertEqual(blocked["escalate"], "operator")
            self.assertEqual(blocked["disputed"], ["sensitive_log"])
            self.assertNotIn("request", blocked)
        self.assertEqual(self.network.call_count, 3)

    def test_existing_per_id_disagreement_still_blocks_exact_replay(self):
        self.respond()
        pending = self.decide()
        store = self.home / ".local/state/rust-architecture"
        state = store / (pending["id"] + ".json")
        record = {
            "flags": pending["answer"],
            "pending": pending["pending"],
            "disputed": ["sensitive_log"],
        }
        state.write_text(json.dumps(record))
        self.assertEqual(self.decide()["escalate"], "operator")
        with self.assertRaises(semantic.ReviewDisagreement):
            self.resolve(pending, [])
        self.network.assert_called_once()

    def adjudicate(self, result, answer, **changes):
        options = {
            "adjudicate": result["id"],
            "answer": answer,
            "rationale": "Confirmed with regression test",
            "reference": "tests/caller.rs:12",
        }
        return self.decide(**(options | changes))

    def test_retained_flags_cover_pending_clear_and_new_contexts(self):
        caller = Path("caller.rs")
        (self.root / caller).write_text("fn caller() {}")
        clear = self.decide()
        self.resolve(clear, [])
        pending = self.decide(context=[caller])
        self.configure(regulated_data=True)
        self.resolve(self.decide(), self.labels)
        self.configure()
        flags = sorted(self.labels)
        self.assertEqual(self.decide()["answer"], flags)
        with self.assertRaises(ValueError):
            self.resolve(clear, [])
        self.assertEqual(self.decide(context=[caller])["answer"], flags)
        (self.root / caller).write_text("fn changed() {}")
        self.assertEqual(self.decide(context=[caller])["answer"], flags)
        with patch.object(semantic, "syntax_evidence", return_value=None):
            review = self.decide()
            self.assertTrue(review["request"]["local_only"])
            self.assertEqual(review["answer"], flags)
        with patch.object(
            semantic, "definition", return_value=self.spec | {"revision": 100}
        ):
            self.assertEqual(self.decide()["answer"], [])
        old = self.file.read_bytes()
        self.file.write_bytes(old + b"\n")
        self.assertEqual(self.decide()["answer"], [])
        self.file.write_bytes(old)
        (self.root / caller).write_text("fn caller() {}")
        with self.assertRaises(semantic.ReviewDisagreement):
            self.resolve(pending, ["raw_input"], context=[caller])
        blocked = self.decide()
        self.assertEqual(blocked["answer"], flags)
        self.assertEqual(blocked["disputed"], sorted(set(flags) - {"raw_input"}))
        with self.assertRaises(ValueError):
            self.adjudicate(pending, [])
        self.network.assert_not_called()

    def test_scored_flag_follows_target_until_human_clearance(self):
        caller = Path("caller.rs")
        context = [caller]
        (self.root / caller).write_text("fn caller() {}")
        self.resolve(self.decide(context=context), [], context=context)
        (self.root / caller).write_text("fn pending() {}")
        older = self.decide(context=context)
        self.respond(sensitive_log=0.99)
        scored = self.decide()
        flags = ["sensitive_log"]
        self.assertNotIn("sensitive_log", scored["pending"])
        self.assertEqual(self.decide(), scored)
        os.environ.pop("TYPESAFE_API_KEY")
        self.assertEqual(self.decide(context=context)["answer"], flags)
        self.resolve(older, flags, context=context)
        (self.root / caller).write_text("fn caller() {}")
        self.assertEqual(self.decide(context=context)["answer"], flags)
        (self.root / caller).write_text("fn changed() {}")
        other = self.decide(context=context)
        self.assertEqual(other["answer"], flags)
        self.assertEqual(other["probabilities"], {})
        with self.assertRaises(semantic.ReviewDisagreement):
            self.resolve(other, [], context=context)
        self.assertEqual(self.decide()["disputed"], flags)
        self.adjudicate(other, [])
        (self.root / caller).write_text("fn pending() {}")
        self.respond(sensitive_log=0.99)
        self.assertEqual(self.decide(context=context)["answer"], [])
        self.assertEqual(self.decide()["answer"], [])
        self.assertEqual(self.decide()["probabilities"], scored["probabilities"])
        self.resolve(scored, [])
        self.network.assert_called_once()
        (self.root / caller).write_text("fn fresh() {}")
        fresh = self.decide(context=context)
        self.assertEqual(fresh["answer"], flags)
        self.assertEqual(self.decide(context=context), fresh)
        self.assertEqual(self.decide()["answer"], flags)
        self.assertEqual(self.network.call_count, 2)

    def test_settled_score_cannot_authorize_fallback(self):
        self.use_thresholds(dict.fromkeys(self.labels, {"no": 0.05, "yes": 0.9}))
        self.respond(sensitive_log=0.99)
        scored = self.decide()
        self.assertEqual(scored["pending"], [])
        self.assertEqual(self.decide(), scored)
        with self.assertRaisesRegex(ValueError, "no matching pending review"):
            self.resolve(scored, [])
        self.configure(regulated_data=True)
        self.assertEqual(self.decide()["answer"], ["sensitive_log"])
        self.network.assert_called_once()

    def test_carried_flag_can_be_disputed_even_if_all_scores_clear(self):
        self.use_thresholds(dict.fromkeys(self.labels, {"no": 0.05, "yes": 0.9}))
        first = self.decide()
        self.resolve(first, ["raw_input"])
        self.respond()
        caller = Path("caller.rs")
        (self.root / caller).write_text("fn caller() {}")
        pending = self.decide(context=[caller])
        self.assertEqual(pending["answer"], ["raw_input"])
        self.assertEqual(pending["escalate"], "fallback")
        self.assertEqual(self.decide(context=[caller]), pending)
        with self.assertRaises(semantic.ReviewDisagreement):
            self.resolve(pending, [], context=[caller])
        self.assertEqual(self.decide()["disputed"], ["raw_input"])
        with self.assertRaises(ValueError):
            self.adjudicate(first, [])
        self.configure(regulated_data=True)
        final = self.adjudicate(pending, [])
        self.assertEqual(
            final,
            {"id": pending["id"], "source": "operator", "answer": [], "pending": []},
        )
        self.configure()
        self.assertEqual(self.decide(context=[caller]), final)
        self.assertEqual(self.decide()["answer"], [])
        with self.assertRaises(ValueError):
            self.resolve(pending, [], context=[caller])
        with self.assertRaises(ValueError):
            self.adjudicate(pending, ["raw_input"])
        self.configure(regulated_data=True)
        later = self.decide()
        self.assertEqual(later["escalate"], "fallback")
        self.resolve(later, ["raw_input"])
        self.configure()
        self.assertEqual(self.decide(context=[caller])["answer"], ["raw_input"])
        self.assertEqual(self.decide()["answer"], ["raw_input"])
        self.network.assert_called_once()

    def test_operator_preserves_undisputed_flags_and_records_both_answers(self):
        self.respond(sensitive_log=0.99)
        result = self.decide()
        with self.assertRaises(ValueError):
            self.adjudicate(result, [])
        with self.assertRaises(semantic.ReviewDisagreement):
            self.resolve(result, ["domain_effect"])
        for changes in [
            {"answer": []},
            {"answer": None},
            {"answer": ["unknown"]},
            {"answer": ["domain_effect"] * 2},
            {"adjudicate": "0" * 64},
            {"resolve": result["id"]},
            {"reviewer": "operator"},
        ]:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.adjudicate(result, **({"answer": ["domain_effect"]} | changes))
        for field in ("reference", "rationale"):
            for value in [
                None,
                "  ",
                "x\n",
                "\u202eprivate",
                "x" * 241,
                "/private/file",
                "see /tmp/file",
                r"C:\private",
                "a@example.org",
                "test-only",
                "token=private",
                "sk_live_01234567890123",
            ]:
                with (
                    self.subTest(field=field, value=value),
                    self.assertRaises(ValueError),
                ):
                    self.adjudicate(result, ["domain_effect"], **{field: value})
        with (
            patch.object(
                semantic, "definition", return_value=self.spec | {"revision": 100}
            ),
            self.assertRaises(ValueError),
        ):
            self.adjudicate(result, ["domain_effect"])
        old = self.file.read_bytes()
        self.file.write_bytes(old + b"\n")
        with self.assertRaises(ValueError):
            self.adjudicate(result, ["domain_effect"])
        self.file.write_bytes(old)
        flags = ["domain_effect", "raw_input", "sensitive_log"]
        final = self.adjudicate(result, flags)
        self.assertEqual(self.decide(), final)
        self.assertEqual(final["answer"], flags)
        record = json.loads((self.store / (result["id"] + ".json")).read_text())
        self.assertEqual(record["rationale"], "Confirmed with regression test")
        self.assertEqual(record["evidence"], "tests/caller.rs:12")
        self.assertEqual(record["dispute"]["flags"], ["sensitive_log"])
        self.assertEqual(record["dispute"]["fallback_answer"], ["domain_effect"])
        self.assertNotIn("regression test", json.dumps(final))
        self.configure(regulated_data=True)
        self.assertEqual(self.decide()["answer"], flags)
        self.network.assert_called_once()

    def test_invalid_dispute_and_disposition_fail_closed(self):
        self.respond(sensitive_log=0.99)
        result = self.decide()
        with self.assertRaises(semantic.ReviewDisagreement):
            self.resolve(result, ["raw_input"])
        (scope,) = self.store.glob("dispute-*.json")
        original = json.loads(scope.read_text())
        for change in [
            {"dispute": None},
            {"dispute": original["dispute"] | {"disputed": ["raw_input"]}},
            {"retained": ["unowned_task"]},
        ]:
            semantic.save(scope, original | change)
            with self.assertRaises(ValueError):
                self.decide()
            with self.assertRaises(ValueError):
                self.adjudicate(result, ["raw_input"])
        semantic.save(scope, original)
        self.adjudicate(result, ["raw_input"])
        path = self.store / (result["id"] + ".json")
        record = json.loads(path.read_text())
        for change in [{"answer": []}, {"evidence": ""}, {"dispute": None}]:
            semantic.save(path, record | change)
            with self.assertRaises(ValueError):
                self.decide()
        self.network.assert_called_once()

    def test_partial_writes_and_legacy_answers(self):
        result = self.decide()
        path = self.store / (result["id"] + ".json")
        accepted = {
            "id": result["id"],
            "source": "fallback",
            "pending": [],
            "answer": ["raw_input"],
        }
        semantic.save(path, accepted)
        self.assertEqual(self.decide(), accepted)
        self.configure(regulated_data=True)
        other = self.decide()
        self.assertEqual(other["answer"], ["raw_input"])
        save = semantic.save

        def fail_id_write(dest, record):
            if dest.name == other["id"] + ".json":
                raise OSError("disk full")
            save(dest, record)

        with (
            patch.object(semantic, "save", side_effect=fail_id_write),
            self.assertRaises(OSError),
        ):
            self.resolve(other, ["domain_effect", "raw_input"])
        self.configure()
        self.assertEqual(self.decide()["answer"], ["domain_effect", "raw_input"])
        self.configure(regulated_data=True)
        with self.assertRaises(semantic.ReviewDisagreement):
            self.resolve(other, [])
        with (
            patch.object(semantic, "save", side_effect=fail_id_write),
            self.assertRaises(OSError),
        ):
            self.adjudicate(other, [])
        self.assertEqual(self.decide()["escalate"], "operator")

        def fail_target_write(dest, record):
            if dest.name.startswith("dispute-"):
                raise OSError("disk full")
            save(dest, record)

        with (
            patch.object(semantic, "save", side_effect=fail_target_write),
            self.assertRaises(OSError),
        ):
            self.adjudicate(other, [])
        self.assertEqual(self.decide()["source"], "operator")
        self.configure()
        self.assertEqual(self.decide()["answer"], [])
        self.network.assert_not_called()

    def test_legacy_target_dispute_cannot_be_adjudicated_without_opposing_answer(self):
        self.respond()
        result = self.decide()
        scope = semantic.digest([str(self.file), self.file.read_text(), self.spec])
        semantic.save(
            self.store / f"dispute-{scope}.json",
            {
                "id": result["id"],
                "flags": [],
                "pending": result["pending"],
                "disputed": ["sensitive_log"],
            },
        )
        with self.assertRaises(ValueError):
            self.adjudicate(result, [])
        self.configure(regulated_data=True)
        self.assertEqual(self.decide()["escalate"], "operator")
        self.network.assert_called_once()

    def test_automatic_jev_uses_only_shipped_logging_thresholds(self):
        self.assertEqual(
            self.spec["thresholds"], {"sensitive_log": {"no": 0.05, "yes": 0.9}}
        )
        others = ["domain_effect", "raw_input", "unowned_task"]
        for score in (0.05, 0.051, 0.899, 0.90):
            self.file.write_text(f"fn main() {{}} // threshold case {score}")
            self.respond(
                raw_input=1, domain_effect=0, sensitive_log=score, unowned_task=1
            )
            result = self.decide()
            self.assertEqual(result["source"], "jev")
            self.assertEqual(
                result["answer"], ["sensitive_log"] if score >= 0.9 else []
            )
            self.assertEqual(
                result["pending"], sorted(self.labels) if 0.05 < score < 0.9 else others
            )
        self.assertEqual(self.network.call_count, 4)
        self.assertEqual(
            set(self.network.call_args.args[0]), {"state", "model", "questions"}
        )

    def test_stale_or_missing_bands_and_restricted_files_never_upload(self):
        self.respond()
        (self.config / "calibration.json").write_text("not a valid report")
        for change in ({"revision": 100}, {"thresholds": {}}):
            with patch.object(semantic, "definition", return_value=self.spec | change):
                self.assertEqual(self.decide()["reason"], "uncalibrated")
        self.file.unlink()
        self.file.symlink_to(self.profile)
        with self.assertRaises(ValueError):
            self.decide()
        self.network.assert_not_called()

    def test_invalid_bundled_thresholds_cannot_enable_upload(self):
        self.respond()
        for bands in [
            {"unknown": {"no": 0, "yes": 1}},
            {"sensitive_log": {"no": 0.21, "yes": 0.9}},
            {"sensitive_log": {"no": 0.05, "yes": 0.05}},
        ]:
            spec = self.spec | {"thresholds": bands}
            with (
                patch.object(semantic, "definition", return_value=spec),
                self.assertRaises(ValueError),
            ):
                self.decide()
        self.network.assert_not_called()

    def test_syntax_evidence_cannot_be_cleared_by_a_model(self):
        self.use_thresholds(dict.fromkeys(self.labels, {"no": 0.05, "yes": 0.9}))
        self.respond()
        for case, label in [
            ("zoom-nan", "raw_input"),
            ("deadline-detach", "unowned_task"),
            ("drop-handle", "unowned_task"),
        ]:
            self.file.write_text(self.snippet(case))
            result = self.decide()
            self.assertIn(label, result["evidence"])
            self.assertEqual(result["pending"], [label])
            self.assertEqual(result["answer"], [])
            self.assertEqual(result["reason"], "syntax_review")
            self.assertEqual(self.decide(), result)
            self.resolve(result, [])
            self.assertEqual(self.decide()["source"], "fallback")
        for case in ("zoom-range", "deadline-reap", "return-handle", "tracker-drained"):
            self.file.write_text(self.snippet(case))
            self.assertFalse(self.decide()["pending"])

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
        self.respond()
        self.file.write_text("fn broken() { tokio::spawn(")
        result = self.decide()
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
        self.assertEqual(result["definition"], self.spec["calibrated_definition"])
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
        self.assertEqual(
            semantic.thresholds(self.spec | {"thresholds": result["thresholds"]}),
            result["thresholds"],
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
        self.respond()
        for bad in [True, 1.01, -1, None, float("nan")]:
            self.network.return_value["answers"]["domain_effect"]["noul"] = bad
            self.assertEqual(self.decide()["reason"], "jev_unavailable")
        self.respond()
        self.network.return_value["model"] = "unexpected"
        self.assertEqual(self.decide()["reason"], "jev_unavailable")
        self.network.side_effect = TimeoutError("private")
        result = self.decide()
        self.assertTrue(result["pending"])
        self.assertNotIn("private", json.dumps(result))

    def prepare_workspace(self):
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
        subprocess.run(
            ["cargo", "+stable", "generate-lockfile", "--offline"],
            cwd=self.root,
            check=True,
            capture_output=True,
        )

    def test_cli_and_check_do_not_emit_source_or_bypass_structural_checks(self):
        def run(*args, code):
            proc = subprocess.run(args, capture_output=True, text=True, cwd=self.root)
            self.assertNotIn("synthetic marker", proc.stdout + proc.stderr)
            self.assertNotIn("Traceback", proc.stderr)
            self.assertEqual(proc.returncode, code, proc.stdout + proc.stderr)
            return proc.stdout

        self.prepare_workspace()
        command = [SCRIPTS / "decide", self.root, "main.rs"]
        check = [SCRIPTS / "check", self.root, "main.rs", "--semantic"]
        run(*command, "--jev", code=2)
        run(*check, "--jev", code=2)
        result = json.loads(run(*command, code=3))
        output = run(*check, code=1)
        self.assertIn("pending:", output)
        self.assertIn("fallback:", output)
        args = [*command, "--resolve", result["id"], "--answer"]
        run(*args, "[]", code=2)
        run(*args, "[]", "--source", "orchestrator", code=2)
        run(*command, "--answer", "[]", code=2)
        run(*args, "[", "--source", "fallback", code=2)
        run(*args, "[]", "--source", "fallback", code=0)
        self.assertIn("fallback", run(*check, code=0))
        self.file.write_text("fn main() {}")
        pending = json.loads(run(*command, code=3))
        run(
            *command,
            "--resolve",
            pending["id"],
            "--source",
            "fallback",
            "--answer",
            '["domain_effect"]',
            code=1,
        )
        self.assertIn("violation: domain_effect", run(*check, code=1))
        (self.root / "rust-toolchain.toml").unlink()
        self.assertIn("violation: toolchain", run(*check, code=1))
        run(SCRIPTS / "check", self.root, "--audit", "--jev", code=2)
        run(SCRIPTS / "decide", self.root, "../main.rs", code=2)


if __name__ == "__main__":
    unittest.main()
