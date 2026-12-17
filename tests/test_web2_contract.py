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

    def test_seat_rows_visibility_not_filtered_by_option_count(self):
        """Regression guard for B2 (S7): seat rows must stay visible.

        The old client filtered the hero options by the current spot's rivals and
        skipped the "You" row when that filtered list had <= 1 seat; rival rows
        were skipped the same way, hiding seat controls on 4-bet/6-bet and
        3-bet/5-bet/squeeze initial spots. Row visibility must be driven by the
        family's ready data and every rival slot instead of filtered counts.
        """
        js = (ROOT / "web2/src/scripts/app.js").read_text(encoding="utf-8")

        hero = re.search(
            r"const\s+heroOptions\s*=\s*SEAT_ORDER\.filter\(([\s\S]*?)\)\s*;",
            js,
        )
        self.assertIsNotNone(hero, "hero options must come from the ready family")
        hero_expr = hero.group(1)
        self.assertIn("familyReady.some", hero_expr)
        self.assertIn("entry.hero === seat", hero_expr)
        self.assertNotIn("rivals", hero_expr)
        self.assertIn("makeSeatRow('You', 'hero', heroOptions)", js)

        start = js.index("const rivalLabels")
        end = js.index("els.seatControls.querySelectorAll", start)
        rivals = js[start:end]
        self.assertIn("rivalLabels.forEach", rivals)
        self.assertIn("makeSeatRow(", rivals)
        self.assertIn("String(index)", rivals)
        self.assertNotRegex(
            rivals,
            r"\.length\s*(?:>\s*1|<\s*2|<=?\s*1)\b",
        )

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
