"""Edit the iOS policy, then from the repo root:
cp skills/ios-architecture/references/verification/policy.md skills/rust-architecture/references/verification/
python3 -I supporting/verification/test_packaging.py
"""

import re
import shutil
import tempfile
import unittest
from pathlib import Path

SKILLS = Path(__file__).resolve().parents[2] / "skills"
POLICY = "references/verification/policy.md"


class Packaging(unittest.TestCase):
    def standalone(self, skill):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve() / skill
            shutil.copytree(SKILLS / skill, root, symlinks=True)
            table = (root / "SKILL.md").read_text().partition("## Route table\n")[2]
            rows = re.findall(rf"^\|.*\]\({re.escape(POLICY)}\).*\|$", table, re.M)
            self.assertEqual(len(rows), 1, skill)
            policy = root / POLICY
            example = policy.with_name("example.md")
            self.assertIn("](example.md)", policy.read_text())
            for doc in (policy, example):
                self.assertEqual(doc.resolve(strict=True), doc)
                for link in re.findall(r"\]\(([^)]+)\)", doc.read_text()):
                    if not link.startswith("https://"):
                        target = (doc.parent / link).resolve(strict=True)
                        self.assertTrue(target.is_relative_to(root), link)
            return rows[0], policy.read_bytes()

    def test_shared_route_and_policy(self):
        ios = self.standalone("ios-architecture")
        self.assertEqual(ios, self.standalone("rust-architecture"))


if __name__ == "__main__":
    unittest.main()
