"""Behavioral regression probe for the web2 cascade navigation client (S2-S5)."""

import pathlib
import shutil
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent


class NavCascadeBehaviorTest(unittest.TestCase):
    def test_nav_cascade_behavior(self):
        if shutil.which("node") is None:
            self.skipTest("node not available")
        result = subprocess.run(
            ["node", "tests/nav_cascade_behavior.mjs"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=60,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("nav_cascade_behavior: PASS", result.stdout)


if __name__ == "__main__":
    unittest.main()
