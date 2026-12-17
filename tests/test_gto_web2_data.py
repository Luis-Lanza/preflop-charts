"""Data integrity tests for the web2 payload (specs S2, S10).

Verifies web2/src/data/charts.json and the generated PNGs in
web2/public/charts/ against the data contract and the source files in
gtoW-ranges/.

Run: python3 -m unittest discover -s tests -v
"""

import hashlib
import json
import pathlib
import re
import unittest

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "web2" / "src" / "data" / "charts.json"
CHARTS = ROOT / "web2" / "public" / "charts"
SOURCE_DIR = ROOT / "gtoW-ranges"
SIZINGS_MD = SOURCE_DIR / "SIZINGS DE BETS.md"

SEATS = ["UTG", "HJ", "CO", "BTN", "SB", "BB"]
SEAT_INDEX = {seat: index for index, seat in enumerate(SEATS)}

EXPECTED_FAMILIES = [
    {
        "id": "open",
        "label": "Open",
        "action": "Open raise",
        "legend": [
            {"key": "raise", "label": "Open raise", "color": "#f03c3c"},
            {"key": "fold", "label": "Fold", "color": "#3d7cb8"},
        ],
        "rivalLabels": [],
    },
    {
        "id": "bb-defend",
        "label": "BB vs open",
        "action": "3-bet",
        "legend": [
            {"key": "raise", "label": "3-bet", "color": "#f03c3c"},
            {"key": "call", "label": "Call", "color": "#5ab966"},
            {"key": "fold", "label": "Fold", "color": "#3d7cb8"},
        ],
        "rivalLabels": ["vs"],
    },
    {
        "id": "3bet",
        "label": "3-bet",
        "action": "3-bet",
        "legend": [
            {"key": "raise", "label": "3-bet", "color": "#f03c3c"},
            {"key": "call", "label": "Call", "color": "#5ab966"},
            {"key": "fold", "label": "Fold", "color": "#3d7cb8"},
        ],
        "rivalLabels": ["vs"],
    },
    {
        "id": "4bet",
        "label": "4-bet",
        "action": "4-bet",
        "legend": [
            {"key": "raise", "label": "4-bet", "color": "#f03c3c"},
            {"key": "call", "label": "Call", "color": "#5ab966"},
            {"key": "fold", "label": "Fold", "color": "#3d7cb8"},
            {"key": "void", "label": "Never opened", "color": "#1e1e1e"},
        ],
        "rivalLabels": ["vs"],
    },
    {
        "id": "5bet",
        "label": "5-bet",
        "action": "5-bet",
        "legend": [
            {"key": "raise", "label": "5-bet", "color": "#f03c3c"},
            {"key": "call", "label": "Call", "color": "#5ab966"},
            {"key": "fold", "label": "Fold", "color": "#3d7cb8"},
            {"key": "void", "label": "Never 3-bet", "color": "#1e1e1e"},
        ],
        "rivalLabels": ["vs"],
    },
    {
        "id": "6bet",
        "label": "6-bet jam",
        "action": "6-bet jam",
        "legend": [
            {"key": "raise", "label": "6-bet jam", "color": "#f03c3c"},
            {"key": "call", "label": "Call", "color": "#5ab966"},
            {"key": "fold", "label": "Fold", "color": "#3d7cb8"},
            {"key": "void", "label": "Never 4-bet", "color": "#1e1e1e"},
        ],
        "rivalLabels": ["vs"],
    },
    {
        "id": "squeeze",
        "label": "Squeeze",
        "action": "Squeeze",
        "legend": [
            {"key": "raise", "label": "Squeeze", "color": "#f03c3c"},
            {"key": "call", "label": "Call", "color": "#5ab966"},
            {"key": "fold", "label": "Fold", "color": "#3d7cb8"},
        ],
        "rivalLabels": ["Opener", "Caller"],
    },
]

PENDING_IDS = {
    "5bet/BB/CO",
    "5bet/SB/BTN",
    "5bet/BB/BTN",
    "5bet/BB/SB",
    "6bet/CO/SB",
    "6bet/CO/BB",
    "6bet/BTN/SB",
    "6bet/BTN/BB",
    "6bet/SB/BB",
}


def load_payload():
    if not DATA.exists():
        raise AssertionError(f"missing {DATA}; run scripts/build_gto_web2_data.py first")
    return json.loads(DATA.read_text(encoding="utf-8"))


def expected_spot_keys():
    """Build every valid (family, hero, rivals) key from the contract rules."""
    keys = []

    for hero in SEATS[:-1]:
        keys.append(("open", hero, ()))

    for opener in SEATS[:-1]:
        keys.append(("bb-defend", "BB", (opener,)))

    for hero in ["HJ", "CO", "BTN", "SB"]:
        for opener in SEATS[: SEAT_INDEX[hero]]:
            keys.append(("3bet", hero, (opener,)))

    for hero in SEATS:
        for rival in SEATS[SEAT_INDEX[hero] + 1 :]:
            keys.append(("4bet", hero, (rival,)))
            keys.append(("6bet", hero, (rival,)))

    for hero in SEATS:
        for rival in SEATS[: SEAT_INDEX[hero]]:
            keys.append(("5bet", hero, (rival,)))

    for hero in ["CO", "BTN", "SB", "BB"]:
        earlier = SEATS[: SEAT_INDEX[hero]]
        for i, opener in enumerate(earlier):
            for caller in earlier[i + 1 :]:
                keys.append(("squeeze", hero, (opener, caller)))

    family_order = {family["id"]: index for index, family in enumerate(EXPECTED_FAMILIES)}
    keys.sort(
        key=lambda key: (
            family_order[key[0]],
            SEAT_INDEX[key[1]],
            tuple(SEAT_INDEX[rival] for rival in key[2]),
        )
    )
    return keys


def source_lookup():
    """Map spot id -> source PNG path using only the gtoW-ranges filenames."""
    seat = r"(UTG|HJ|CO|BTN|SB|BB)"
    lookup = {}
    for path in sorted(SOURCE_DIR.rglob("*.png")):
        rel = path.relative_to(SOURCE_DIR)
        parts = rel.parts
        stem = rel.stem
        top = parts[0]
        spot_id = None

        if top == "open-raise":
            match = re.fullmatch(rf"{seat}-OR", stem)
            if match:
                spot_id = f"open/{match.group(1)}"
        elif top == "defensa-BB-vs-open-raise":
            match = re.fullmatch(rf"BB-vs-{seat}", stem)
            if match:
                spot_id = f"bb-defend/BB/{match.group(1)}"
        elif top == "3BET":
            match = re.fullmatch(rf"{seat}-3B-vs-{seat}", stem)
            if match:
                spot_id = f"3bet/{match.group(1)}/{match.group(2)}"
        elif top == "4BET":
            match = re.fullmatch(rf"{seat}-4B-vs-{seat}", stem)
            if match:
                spot_id = f"4bet/{match.group(1)}/{match.group(2)}"
        elif top == "5BET":
            match = re.fullmatch(rf"{seat}-5B-vs-{seat}", stem)
            if match:
                spot_id = f"5bet/{match.group(1)}/{match.group(2)}"
        elif top == "6BET":
            match = re.fullmatch(rf"{seat}-6B-vs-{seat}", stem)
            if match:
                spot_id = f"6bet/{match.group(1)}/{match.group(2)}"
        elif top == "SQUEEZE":
            if len(parts) == 2 and stem == "CO-SQUEEZE":
                spot_id = "squeeze/CO/UTG/HJ"
            else:
                match = re.fullmatch(
                    rf"{seat}-SQUEEZE-vs-{seat}-{seat}", stem
                )
                if match:
                    hero, opener, caller = match.groups()
                    spot_id = f"squeeze/{hero}/{opener}/{caller}"

        if spot_id is None:
            raise AssertionError(f"unrecognized source PNG: {rel}")
        if spot_id in lookup:
            raise AssertionError(f"duplicate source PNG for {spot_id}")
        lookup[spot_id] = path
    return lookup


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class GtoWeb2DataTest(unittest.TestCase):
    def setUp(self):
        self.payload = load_payload()
        self.families = self.payload["families"]
        self.spots = self.payload["spots"]
        self.by_id = {spot["id"]: spot for spot in self.spots}
        self.sources = source_lookup()

    def test_meta_counts_and_pending_ids(self):
        meta = self.payload["meta"]
        self.assertEqual(meta["format"], "6-max cash · 100bb")
        self.assertEqual(meta["source"], "GTO Wizard")
        self.assertEqual(meta["charts"], 76)
        self.assertEqual(meta["spots"], 85)
        self.assertEqual(meta["pending"], 9)

        ready = [spot for spot in self.spots if spot["status"] == "ready"]
        pending = [spot for spot in self.spots if spot["status"] == "pending"]
        self.assertEqual(len(ready), meta["charts"])
        self.assertEqual(len(self.spots), meta["spots"])
        self.assertEqual(len(pending), meta["pending"])
        self.assertEqual({spot["id"] for spot in pending}, PENDING_IDS)

    def test_families_match_contract(self):
        self.assertEqual(self.families, EXPECTED_FAMILIES)

    def test_spot_tree_is_complete_unique_and_ordered(self):
        ids = [spot["id"] for spot in self.spots]
        self.assertEqual(len(ids), len(set(ids)), "duplicate spot ids")
        self.assertEqual(len(ids), 85)

        expected = [
            "/".join((family, hero, *rivals))
            for family, hero, rivals in expected_spot_keys()
        ]
        self.assertEqual(ids, expected)
        self.assertEqual(set(ids), set(self.by_id))

    def test_spot_shape_ready_and_pending(self):
        for spot in self.spots:
            with self.subTest(spot=spot["id"]):
                self.assertEqual(spot["id"].split("/")[0], spot["family"])
                self.assertIn(spot["status"], ("ready", "pending"))
                self.assertTrue(spot["title"])
                self.assertTrue(spot["sizing"])
                self.assertTrue(spot["decision"]["label"])
                self.assertEqual(spot["decision"]["size"], spot["sizing"])

                if spot["status"] == "pending":
                    self.assertIsNone(spot["image"])
                    self.assertIsNone(spot["width"])
                    self.assertIsNone(spot["height"])
                    self.assertNotIn(spot["id"], self.sources)
                else:
                    self.assertEqual(spot["image"], f"charts/{spot['id']}.png")
                    self.assertIsInstance(spot["width"], int)
                    self.assertIsInstance(spot["height"], int)
                    self.assertGreater(spot["width"], 0)
                    self.assertGreater(spot["height"], 0)
                    self.assertIn(spot["id"], self.sources)

    def test_ready_pngs_are_byte_identical_to_sources(self):
        ready_ids = {spot["id"] for spot in self.spots if spot["status"] == "ready"}
        self.assertEqual(ready_ids, set(self.sources))
        self.assertEqual(len(ready_ids), 76)

        for spot in self.spots:
            if spot["status"] != "ready":
                continue
            with self.subTest(spot=spot["id"]):
                target = CHARTS / f"{spot['id']}.png"
                self.assertTrue(target.is_file(), f"missing generated PNG {target}")
                source = self.sources[spot["id"]]
                self.assertEqual(sha256(target), sha256(source))

                with Image.open(target) as image:
                    image.verify()
                with Image.open(target) as image:
                    self.assertEqual(image.format, "PNG")
                    self.assertEqual(
                        image.size, (spot["width"], spot["height"])
                    )

    def test_representative_titles_and_histories(self):
        expected = {
            "open/UTG": {
                "title": "UTG open raise · 2.5bb",
                "sizing": "2.5bb",
                "history": [],
                "decision": {"label": "Open raise", "size": "2.5bb"},
            },
            "bb-defend/BB/UTG": {
                "title": "BB vs UTG open · 3-bet 11bb",
                "sizing": "11bb",
                "history": [
                    {"seat": "UTG", "action": "opens", "size": "2.5bb", "hero": False}
                ],
                "decision": {"label": "3-bet", "size": "11bb"},
            },
            "3bet/HJ/UTG": {
                "title": "HJ 3-bet vs UTG open · 7.5bb",
                "sizing": "7.5bb",
                "history": [
                    {"seat": "UTG", "action": "opens", "size": "2.5bb", "hero": False}
                ],
                "decision": {"label": "3-bet", "size": "7.5bb"},
            },
            "4bet/UTG/HJ": {
                "title": "UTG 4-bet vs HJ 3-bet · 21bb",
                "sizing": "21bb",
                "history": [
                    {"seat": "UTG", "action": "opens", "size": "2.5bb", "hero": True},
                    {"seat": "HJ", "action": "3-bets", "size": "7.5bb", "hero": False},
                ],
                "decision": {"label": "4-bet", "size": "21bb"},
            },
            "5bet/BTN/CO": {
                "title": "BTN 5-bet vs CO 4-bet · 46bb",
                "sizing": "46bb",
                "history": [
                    {"seat": "CO", "action": "opens", "size": "2.5bb", "hero": False},
                    {"seat": "BTN", "action": "3-bets", "size": "7.5bb", "hero": True},
                    {"seat": "CO", "action": "4-bets", "size": "21bb", "hero": False},
                ],
                "decision": {"label": "5-bet", "size": "46bb"},
            },
            "6bet/UTG/HJ": {
                "title": "UTG 6-bet jam vs HJ 5-bet · all-in",
                "sizing": "all-in",
                "history": [
                    {"seat": "UTG", "action": "opens", "size": "2.5bb", "hero": True},
                    {"seat": "HJ", "action": "3-bets", "size": "7.5bb", "hero": False},
                    {"seat": "UTG", "action": "4-bets", "size": "21bb", "hero": True},
                    {"seat": "HJ", "action": "5-bets", "size": "40bb", "hero": False},
                ],
                "decision": {"label": "6-bet jam", "size": "all-in"},
            },
            "squeeze/BB/UTG/HJ": {
                "title": "BB squeeze vs UTG open + HJ call · 14bb",
                "sizing": "14bb",
                "history": [
                    {"seat": "UTG", "action": "opens", "size": "2.5bb", "hero": False},
                    {"seat": "HJ", "action": "calls", "size": "2.5bb", "hero": False},
                ],
                "decision": {"label": "Squeeze", "size": "14bb"},
            },
        }
        for spot_id, fields in expected.items():
            with self.subTest(spot=spot_id):
                spot = self.by_id[spot_id]
                for field, value in fields.items():
                    self.assertEqual(spot[field], value, f"{spot_id}.{field}")

    def test_position_specific_sizings(self):
        cases = {
            "open/SB": ("SB open raise · 3.5bb", "3.5bb"),
            "bb-defend/BB/SB": ("BB vs SB open · 3-bet 11bb", "11bb"),
            "3bet/SB/UTG": ("SB 3-bet vs UTG open · 10bb", "10bb"),
            "4bet/UTG/SB": ("UTG 4-bet vs SB 3-bet · 23bb", "23bb"),
            "4bet/UTG/BB": ("UTG 4-bet vs BB 3-bet · 25bb", "25bb"),
            "5bet/HJ/UTG": ("HJ 5-bet vs UTG 4-bet · 40bb", "40bb"),
            "5bet/CO/UTG": ("CO 5-bet vs UTG 4-bet · 43bb", "43bb"),
            "5bet/SB/UTG": ("SB 5-bet vs UTG 4-bet · 48.5bb", "48.5bb"),
            "5bet/BB/UTG": ("BB 5-bet vs UTG 4-bet · 53.5bb", "53.5bb"),
            "squeeze/CO/UTG/HJ": (
                "CO squeeze vs UTG open + HJ call · 10.5bb",
                "10.5bb",
            ),
            "squeeze/BTN/UTG/HJ": (
                "BTN squeeze vs UTG open + HJ call · 10.5bb",
                "10.5bb",
            ),
            "squeeze/SB/UTG/HJ": (
                "SB squeeze vs UTG open + HJ call · 13bb",
                "13bb",
            ),
        }
        for spot_id, (title, sizing) in cases.items():
            with self.subTest(spot=spot_id):
                spot = self.by_id[spot_id]
                self.assertEqual(spot["title"], title)
                self.assertEqual(spot["sizing"], sizing)
                self.assertEqual(spot["decision"]["size"], sizing)

        # SB open and 4bet-vs-SB history steps carry the reduced/raised sizes.
        self.assertEqual(
            self.by_id["bb-defend/BB/SB"]["history"][0]["size"], "3.5bb"
        )
        self.assertEqual(self.by_id["4bet/UTG/SB"]["history"][1]["size"], "10bb")
        self.assertEqual(self.by_id["4bet/UTG/BB"]["history"][1]["size"], "11bb")
        self.assertEqual(self.by_id["5bet/SB/UTG"]["history"][2]["size"], "23bb")
        self.assertEqual(self.by_id["5bet/BB/UTG"]["history"][2]["size"], "25bb")
        self.assertEqual(self.by_id["6bet/UTG/SB"]["history"][2]["size"], "23bb")
        self.assertEqual(self.by_id["6bet/UTG/BB"]["history"][2]["size"], "25bb")

    def test_every_numeric_sizing_appears_in_sizings_reference(self):
        text = SIZINGS_MD.read_text(encoding="utf-8")
        reference = set(re.findall(r"\d+(?:\.\d+)?bb", text))
        self.assertTrue(reference, "no sizings parsed from SIZINGS DE BETS.md")

        used = set()

        def collect(value):
            if isinstance(value, str):
                used.update(re.findall(r"\d+(?:\.\d+)?bb", value))
            elif isinstance(value, list):
                for item in value:
                    collect(item)
            elif isinstance(value, dict):
                for item in value.values():
                    collect(item)

        collect(self.payload["families"])
        collect(self.spots)
        self.assertTrue(used)
        self.assertEqual(used - reference, set())


if __name__ == "__main__":
    unittest.main()
