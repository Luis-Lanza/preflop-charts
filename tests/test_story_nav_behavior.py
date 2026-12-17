"""Behavioral regression probe for the web2 story navigation client (S2, S3, S5)."""

import pathlib
import shutil
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent


class StoryNavBehaviorTest(unittest.TestCase):
    def test_story_nav_behavior(self):
        if shutil.which("node") is None:
            self.skipTest("node not available")
        result = subprocess.run(
            ["node", "tests/story_nav_behavior.mjs"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=60,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("story_nav_behavior: PASS", result.stdout)


if __name__ == "__main__":
    unittest.main()
