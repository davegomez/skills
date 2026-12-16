"""Offline harness invariants. The real Rust controls run via suite.py pilot."""

import importlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
suite = importlib.import_module("suite")


class Evaluation(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve() / "pairs"

    def test_two_frozen_skills_identical_inputs_no_answers(self):
        plan = suite.prepare(self.root)
        self.assertEqual(
            plan["baseline_tree"], "1d9f55e8c99f31376d372070690834bf41d1b09f"
        )
        self.assertNotEqual(plan["skills"]["old"], plan["skills"]["new"])
        self.assertEqual(len(plan["cases"]), 7)
        self.assertFalse((self.root / "old/rust-architecture/scripts").exists())
        self.assertTrue(
            (self.root / "new/rust-architecture/scripts/scaffold").stat().st_mode
            & 0o111
        )
        for case in plan["cases"]:
            left, right = [self.root / arm / case for arm in ("old", "new")]
            self.assertEqual(suite.digest(left), suite.digest(right))
            self.assertFalse(list(left.rglob("hidden.rs")))
            self.assertFalse(list(left.rglob("reference.rs")))
        self.assertEqual(
            (self.root / "old/R05a/task.md").read_bytes(),
            (self.root / "new/R05b/task.md").read_bytes(),
        )
        with self.assertRaises(FileExistsError):
            suite.prepare(self.root)
        (self.root / "new/R02/task.md").write_text("new prompt")
        with self.assertRaises(ValueError):
            suite.verify(self.root)

    def test_review_requires_exact_findings_and_read_only_tree(self):
        for case in ("R05a", "R05b"):
            work = self.root / case
            suite.start(case, work)
            self.assertFalse(suite.review(case, work))
            suite.reference(case, work)
            self.assertTrue(suite.review(case, work))
            suite.mutate(case, work)
            self.assertFalse(suite.review(case, work))
            suite.reference(case, work)
            (work / "extra").touch()
            self.assertFalse(suite.review(case, work))

    def test_pairing_does_not_award_missing_or_unreviewed_runs(self):
        self.assertEqual(suite.outcome({"passed": True}), "pending")
        self.assertEqual(suite.outcome({"passed": True, "review": True}), "accepted")
        self.assertEqual(suite.outcome({"passed": False, "review": True}), "rejected")
        self.assertEqual(suite.outcome({"passed": True, "review": False}), "rejected")
        self.assertEqual(suite.outcome(None), "missing")
        self.assertEqual(suite.outcome({"passed": True, "review": "yes"}), "pending")

    def test_only_complete_pairs_count_and_scores_bind_to_submission(self):
        suite.prepare(self.root)
        self.assertEqual(suite.report(self.root)["paired"], 0)
        for arm in suite.ARMS:
            base = self.root / "results" / arm / "R05b"
            project = base / "project"
            suite.start("R05b", project)
            suite.reference("R05b", project)
            if arm == "old":
                suite.mutate("R05b", project)
            row = suite.score("R05b", project)
            path = base / "score.json"
            path.write_text(json.dumps(row))
            self.assertEqual(suite.report(self.root)["paired"], 0)
        project = self.root / "results/new/R05b/project"
        path = project.parent / "score.json"
        row = suite.read_record(path)
        row["review"] = True
        path.write_text(json.dumps(row))
        result = suite.report(self.root)
        self.assertEqual(result["paired"], 1)
        self.assertEqual(result["accepted_in_pairs"], {"old": 0, "new": 1})
        (project / "review.json").write_text("[]")
        with self.assertRaisesRegex(ValueError, "stale"):
            suite.report(self.root)
        path.write_text("{")
        with self.assertRaisesRegex(ValueError, "unreadable"):
            suite.report(self.root)

    def test_refuse_links_and_tampered_results(self):
        self.root.mkdir()
        (self.root / "link").symlink_to(self.root.parent)
        with self.assertRaises(ValueError):
            suite.digest(self.root)
        (self.root / "link").unlink()
        (self.root / "review.json").write_text(json.dumps([]))
        before = suite.digest(self.root)
        (self.root / "review.json").write_text("[]\n")
        self.assertNotEqual(suite.digest(self.root), before)


if __name__ == "__main__":
    unittest.main()
