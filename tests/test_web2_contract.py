"""Independent web2 v4 contract probes (specs S1-S7)."""

import json
import pathlib
import re
import subprocess
import unittest
from urllib.parse import urljoin

ROOT = pathlib.Path(__file__).resolve().parent.parent
SEATS = ["UTG", "HJ", "CO", "BTN", "SB", "BB"]
SEAT_IDS = ["utg", "hj", "co", "btn", "sb", "bb"]
HINT = "Keys: 1-6 seat \u00b7 [ ] situation \u00b7 t two players before you"


class Web2ContractTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / "web2/dist/index.html").read_text(encoding="utf-8")
        cls.js = (ROOT / "web2/src/scripts/app.js").read_text(encoding="utf-8")
        cls.astro = (ROOT / "web2/src/pages/index.astro").read_text(
            encoding="utf-8"
        )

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

    def test_payload_has_nav_tree_and_spot_meta(self):
        payload = json.loads(
            re.search(
                r'<script[^>]*id="payload"[^>]*>(.*?)</script>', self.html, re.S
            ).group(1)
        )
        self.assertEqual(
            payload["meta"],
            {
                "format": "6-max cash \u00b7 100bb",
                "source": "GTO Wizard",
                "charts": 76,
                "spots": 85,
                "pending": 9,
            },
        )
        self.assertEqual(list(payload["nav"]), SEATS)
        self.assertEqual(self.html.count('class="spot-row"'), 85)
        self.assertEqual(self.html.count('class="pending-tag"'), 9)
        self.assertIn("Pending screenshot", self.html)

    def test_built_dom_has_cascade_shell_and_ssr_chart(self):
        # Header: title, subtitle, All spots and six seat buttons with keys.
        self.assertIn("<h1>Preflop charts</h1>", self.html)
        self.assertIn("6-max cash \u00b7 100bb \u00b7 GTO Wizard charts", self.html)
        self.assertIn('id="open-all"', self.html)
        self.assertIn("All spots", self.html)
        self.assertRegex(self.html, r'<nav[^>]*class="positions"')
        self.assertEqual(
            re.findall(r'data-hero="([A-Z]+)"', self.html), SEATS
        )
        self.assertEqual(len(re.findall(r'class="pos"', self.html)), 6)
        pos_buttons = re.findall(
            r'<button[^>]*class="pos"[^>]*>.*?</button>', self.html, re.S
        )
        self.assertEqual(len(pos_buttons), 6)
        for index, (seat, button) in enumerate(zip(SEATS, pos_buttons), start=1):
            with self.subTest(seat=seat):
                self.assertIn(f'data-hero="{seat}"', button)
                self.assertIn(f'class="pos-key">{index}</span>', button)
                self.assertIn(seat, button)
                expected = "true" if seat == "UTG" else "false"
                self.assertIn(f'aria-pressed="{expected}"', button)

        # Controls container and hint live in SSR; rows hydrate client-side.
        self.assertIn('id="nav"', self.html)
        self.assertRegex(self.html, r'<nav[^>]*id="cascade"')
        self.assertIn(HINT, self.html)

        # Initial chart panel renders UTG open raise server side.
        self.assertIn('id="spot-title"', self.html)
        self.assertIn("UTG open raise \u00b7 2.5bb", self.html)
        self.assertIn('id="history"', self.html)
        self.assertIn('id="decision-value"', self.html)
        self.assertIn("Open raise 2.5bb", self.html)
        self.assertIn('id="chart-img"', self.html)
        self.assertIn('src="charts/open/UTG.png"', self.html)
        self.assertIn('alt="UTG open raise \u00b7 2.5bb range chart"', self.html)
        self.assertIn('width="1428" height="1089"', self.html)
        self.assertIn('id="chart-error"', self.html)
        self.assertIn('id="retry-btn"', self.html)
        self.assertIn("Retry", self.html)
        self.assertIn('id="zoom-out"', self.html)
        self.assertIn('id="zoom-in"', self.html)
        self.assertIn('id="zoom-fit"', self.html)
        self.assertIn('id="zoom-level"', self.html)
        self.assertIn('id="legend"', self.html)
        self.assertIn('id="live"', self.html)
        self.assertIn('aria-live="polite"', self.html)
        self.assertIn('id="all-spots"', self.html)
        self.assertIn('id="spot-search"', self.html)
        self.assertIn('type="search"', self.html)
        self.assertIn('placeholder="Search spots \u2014 try &quot;BTN 5&quot;"', self.html)
        self.assertIn('id="close-dialog"', self.html)
        self.assertIn('<a href="v1/">PlusEV v1</a>', self.html)
        self.assertIn("GTO Wizard charts \u00b7 6-max 100bb", self.html)

    def test_story_chrome_is_removed(self):
        for s in [
            'id="start-screen"',
            'id="story-screen"',
            'id="chart-screen"',
            'id="seat-chooser"',
            "Where are you sitting?",
            'id="story-chapters"',
            'id="breadcrumb"',
            "story-bar",
            'aria-label="Hand story"',
            'id="next-title"',
            "What happens next",
            "What happened before your turn?",
            'id="next-cards"',
            'id="pager"',
            'id="prev-btn"',
            'id="next-btn"',
            'id="counter"',
            "Start over",
            "Everyone folded to you",
        ]:
            with self.subTest(story=s):
                self.assertNotIn(s, self.html)

    def test_page_is_english_zoomable_and_self_contained(self):
        self.assertIn('<html lang="en">', self.html)
        self.assertNotRegex(self.html, r"<script[^>]+src=")
        self.assertNotRegex(self.html, r'<link[^>]+rel="stylesheet"')
        viewport = re.search(
            r'<meta\s+name="viewport"\s+content="([^"]+)"', self.html
        )
        self.assertIsNotNone(viewport)
        content = viewport.group(1)
        self.assertIn("width=device-width", content)
        self.assertNotIn("user-scalable=no", content)
        self.assertNotIn("maximum-scale", content)
        self.assertNotIn("http://", self.html)
        self.assertNotIn("https://", self.html)

    def test_client_contract_hooks(self):
        for s in [
            "SEATS",
            "state.hero",
            "state.rival",
            "state.third",
            "state.twoWay",
            "state.spot",
            "pickHero",
            "normalise",
            "selectSpot",
            "situations",
            "twoWay",
            "history.replaceState",
            "hashchange",
            "popstate",
            "#${state.hero}/${state.spot}",
            "selectSpot(id)",
            "aria-pressed",
            "data-hero",
            "event.key === '['",
            "event.key === ']'",
            "event.key === '/'",
            "event.key === 't'",
            "'Escape'",
            "dialog.showModal",
            "pointerdown",
            "pointerup",
            "state.zoom !== 'fit'",
            "setZoom('fit'",
            "state.retrying",
            "zoom-out",
            "zoom-in",
            "zoom-fit",
            "situation.status === 'pending'",
            "Retry",
        ]:
            with self.subTest(hook=s):
                self.assertIn(s, self.js)

    def test_client_drops_story_handlers_and_copy(self):
        for s in [
            "'#story/'",
            "'#start'",
            "start-screen",
            "story-screen",
            "chart-screen",
            "story-chapters",
            "breadcrumb",
            "next-cards",
            "prev-btn",
            "next-btn",
            "What happens next",
            "Everyone folded to you",
            "Someone opened before you",
            "Someone opened and someone called",
            "After your 5-bet",
            "6-bet jam is all-in",
            "After your squeeze",
            "end of the chart set",
            "fromCharCode",
        ]:
            with self.subTest(removed=s):
                self.assertNotIn(s, self.js)

    def test_astro_source_has_no_external_requests_or_story_screens(self):
        for s in [
            "http://",
            "https://",
            'id="start-screen"',
            'id="story-screen"',
            'id="next-cards"',
            'id="pager"',
        ]:
            with self.subTest(source=s):
                self.assertNotIn(s, self.astro)

    def test_footer_v1_link_resolves_under_pages_prefix(self):
        m = re.search(
            r'<a href="([^"]+)">PlusEV v1</a>',
            self.astro,
        )
        self.assertIsNotNone(m)
        self.assertEqual(
            urljoin("https://luis-lanza.github.io/preflop-charts/", m.group(1)),
            "https://luis-lanza.github.io/preflop-charts/v1/",
        )


if __name__ == "__main__":
    unittest.main()
