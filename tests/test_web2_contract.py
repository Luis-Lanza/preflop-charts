"""Independent web2 contract probes (S2 S3 S5 S7)."""

import json
import pathlib
import re
import subprocess
import unittest
from urllib.parse import urljoin

ROOT = pathlib.Path(__file__).resolve().parent.parent


class Web2ContractTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / "web2/dist/index.html").read_text(encoding="utf-8")

    def test_deploy_workflow_and_gitignore(self):
        wf = (ROOT / ".github/workflows/deploy.yml").read_text(encoding="utf-8")
        for s in [
            "version: 12",
            "web/pnpm-lock.yaml",
            "web2/pnpm-lock.yaml",
            "python3 scripts/scrape.py",
            "python3 scripts/build_web_data.py",
            "cp -a web2/dist/. _site/",
            "cp -a web/dist/. _site/v1/",
            "path: _site",
        ]:
            self.assertIn(s, wf)
        ign = (ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()
        for p in ["web2/dist/", "web2/node_modules/", "web2/.astro/"]:
            self.assertIn(p, ign)
        for p in ["web2/src/data/charts.json", "web2/public/charts"]:
            r = subprocess.run(["git", "check-ignore", "-q", p], cwd=ROOT)
            self.assertNotEqual(r.returncode, 0, p)

    def test_built_dom_contract(self):
        payload = json.loads(
            re.search(
                r'<script[^>]*id="payload"[^>]*>(.*?)</script>', self.html, re.S
            ).group(1)
        )
        self.assertEqual(
            payload["meta"],
            {
                "format": "6-max cash · 100bb",
                "source": "GTO Wizard",
                "charts": 76,
                "spots": 85,
                "pending": 9,
            },
        )
        self.assertEqual(self.html.count('class="spot-row"'), 85)
        self.assertEqual(self.html.count('class="pending-tag"'), 9)
        for s in [
            'id="chart-img"',
            'src="charts/open/UTG.png"',
            'alt="UTG open raise · 2.5bb range chart"',
            'width="1428" height="1089"',
            'id="zoom-out"',
            'id="zoom-in"',
            'id="zoom-fit"',
            'id="prev-btn"',
            'id="next-btn"',
            'id="all-spots"',
            'id="spot-search"',
            'type="search"',
            'placeholder="Search spots — try &quot;BTN 5&quot;"',
        ]:
            self.assertIn(s, self.html)
        self.assertNotRegex(self.html, r'<script[^>]+src=')
        self.assertEqual(
            self.html.count('<button type="button" class="chip" data-family='), 7
        )

    def test_client_contract(self):
        js = (ROOT / "web2/src/scripts/app.js").read_text(encoding="utf-8")
        for s in [
            "history.replaceState",
            "popstate",
            "hashchange",
            "event.key === '['",
            "event.key === ']'",
            "ArrowLeft",
            "ArrowRight",
            "event.key === '/'",
            "pointerdown",
            "pointerup",
            "setZoom('fit'",
            "state.retrying",
            "aria-pressed",
            "dialog.showModal",
        ]:
            self.assertIn(s, js)

    def test_footer_v1_link_resolves_under_pages_prefix(self):
        m = re.search(
            r'<a href="([^"]+)">PlusEV v1</a>',
            (ROOT / "web2/src/pages/index.astro").read_text(encoding="utf-8"),
        )
        self.assertIsNotNone(m)
        self.assertEqual(
            urljoin("https://luis-lanza.github.io/preflop-charts/", m.group(1)),
            "https://luis-lanza.github.io/preflop-charts/v1/",
        )


if __name__ == "__main__":
    unittest.main()
