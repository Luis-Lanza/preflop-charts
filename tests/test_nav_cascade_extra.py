"""Regression probe: committed nav tree matches the indexer builder (S3)."""

import importlib.util
import json
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent


class NavBuilderTest(unittest.TestCase):
    def test_nav_matches_indexer(self):
        spec = importlib.util.spec_from_file_location(
            "build_gto_web2_data",
            ROOT / "scripts" / "build_gto_web2_data.py",
        )
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        payload = json.loads((ROOT / "web2" / "src" / "data" / "charts.json").read_text())
        self.assertEqual(payload["nav"], mod.build_nav(payload["spots"]))


if __name__ == "__main__":
    unittest.main()
