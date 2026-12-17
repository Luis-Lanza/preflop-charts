"""Independent web2 v3 contract probes (specs S2-S7)."""

import json
import pathlib
import re
import subprocess
import unittest
from urllib.parse import urljoin

ROOT = pathlib.Path(__file__).resolve().parent.parent
SEATS = ["UTG", "HJ", "CO", "BTN", "SB", "BB"]


class Web2ContractTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / "web2/dist/index.html").read_text(encoding="utf-8")
        cls.js = (ROOT / "web2/src/scripts/app.js").read_text(encoding="utf-8")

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

        # Landing is the server-rendered default screen with six seat buttons.
        self.assertIn("Where are you sitting?", self.html)
        self.assertEqual(
            re.findall(r'data-seat-choice="([A-Z]+)"', self.html), SEATS
        )
        self.assertRegex(self.html, r'<section[^>]*id="start-screen"[^>]*>')
        self.assertRegex(self.html, r'<section[^>]*id="story-screen"[^>]*hidden')
        self.assertRegex(self.html, r'<section[^>]*id="chart-screen"[^>]*hidden')

        # The v2 family tab strip and global seat chip rows are gone.
        self.assertNotIn('id="family-tabs"', self.html)
        self.assertNotIn('class="family-tabs"', self.html)
        self.assertNotIn('id="seat-controls"', self.html)
        self.assertNotRegex(self.html, r"<button[^>]*data-family=")

        for s in [
            "Preflop charts",
            'id="open-all"',
            "All spots",
            'id="story-chapters"',
            'id="breadcrumb"',
            'aria-label="Hand story"',
            'id="next-title"',
            "What happens next",
            "What happened before your turn?",
            'id="next-cards"',
            'id="live"',
            'aria-live="polite"',
            'id="pager"',
            'id="chart-img"',
            'src="charts/open/UTG.png"',
            'alt="UTG open raise · 2.5bb range chart"',
            'width="1428" height="1089"',
            'id="chart-error"',
            'id="retry-btn"',
            "Retry",
            'id="zoom-out"',
            'id="zoom-in"',
            'id="zoom-fit"',
            'id="zoom-level"',
            'id="prev-btn"',
            'id="next-btn"',
            'id="all-spots"',
            'id="spot-search"',
            'type="search"',
            'placeholder="Search spots — try &quot;BTN 5&quot;"',
            'id="close-dialog"',
            'id="legend"',
            '<a href="v1/">PlusEV v1</a>',
        ]:
            self.assertIn(s, self.html)
        self.assertIn("GTO Wizard charts · 6-max 100bb", self.html)
        self.assertNotIn("GTO Wizard charts · 6-max 100bb · v2", self.html)
        self.assertNotRegex(self.html, r"<script[^>]+src=")

    def test_client_contract(self):
        for s in [
            "history.replaceState",
            "popstate",
            "hashchange",
            "'#story/'",
            "'#start'",
            "data-seat-choice",
            "setAttribute('aria-current', 'step')",
            "Everyone folded to you",
            "Someone opened before you",
            "Someone opened and someone called",
            "Pending screenshot",
            "→ your 4-bet range",
            "→ your 6-bet jam",
            "→ your 5-bet range",
            "After your 5-bet",
            "6-bet jam is all-in",
            "After your squeeze",
            "end of the chart set",
            "not in this set",
            "open/",
            "3bet/",
            "bb-defend/BB/",
            "4bet/",
            "event.key === '['",
            "event.key === ']'",
            "ArrowLeft",
            "ArrowRight",
            "event.key === '/'",
            "'Escape'",
            "pointerdown",
            "pointerup",
            "state.zoom !== 'fit'",
            "setZoom('fit'",
            "state.retrying",
            "aria-pressed",
            "dialog.showModal",
        ]:
            self.assertIn(s, self.js)

    def test_end_notes_are_plain_copy(self):
        notes = [
            "After your 5-bet, the next chart is your response to a 6-bet jam. That chart is not in this set yet.",
            "6-bet jam is all-in. This is the end of the chart set.",
            "After your squeeze, the next chart faces the opener's 4-bet. That chart is not in this set yet.",
        ]
        for note in notes:
            with self.subTest(note=note):
                self.assertIn(note, self.js)
        self.assertNotIn("fromCharCode", self.js)
        self.assertNotIn("\u2014", self.js)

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
