"""Navigation tree contract tests for web2 charts.json (specs S2, S3, S7).

The indexer emits a precomputed cascade tree under "nav": seat -> solo,
rival pairs (before/after) and two-rival triples. The client never derives
poker structure. Every expectation here is derived from the spots payload.
"""

import json
import pathlib
import unittest
from itertools import combinations

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "web2" / "src" / "data" / "charts.json"
SEATS = ["UTG", "HJ", "CO", "BTN", "SB", "BB"]
SEAT_INDEX = {seat: index for index, seat in enumerate(SEATS)}
SQUEEZE_HEROES = ["CO", "BTN", "SB", "BB"]
EXPECTED_SITUATION_LABELS = {
    "before": ["Rival opens", "Rival 4-bets"],
    "after": ["Rival 3-bets", "Rival 5-bets"],
}


class NavTreeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        payload = json.loads(DATA.read_text(encoding="utf-8"))
        cls.payload = payload
        cls.nav = payload["nav"]
        cls.spots = payload["spots"]
        cls.by_id = {spot["id"]: spot for spot in cls.spots}
        cls.ready_ids = {spot["id"] for spot in cls.spots if spot["status"] == "ready"}
        cls.pending_ids = {
            spot["id"] for spot in cls.spots if spot["status"] == "pending"
        }

    def all_situation_entries(self):
        for hero in SEATS:
            entry = self.nav[hero]
            if entry["solo"] is not None:
                yield hero, "solo", entry["solo"]
            for pair in entry["pairs"]:
                for situation in pair["situations"]:
                    yield hero, f"pair:{pair['side']}:{pair['rival']}", situation
            for triple in entry["triples"]:
                for situation in triple["situations"]:
                    yield (
                        hero,
                        f"triple:{triple['opener']}:{triple['third']}",
                        situation,
                    )

    def assert_situation(self, hero, situation):
        spot = self.by_id.get(situation["id"])
        self.assertIsNotNone(spot, situation["id"])
        self.assertEqual(spot["hero"], hero)
        self.assertEqual(situation["status"], spot["status"])
        if spot["status"] == "pending":
            self.assertEqual(situation["sub"], "Pending screenshot")
        else:
            decision = spot["decision"]
            self.assertEqual(
                situation["sub"],
                f"{decision['label']} \u00b7 {decision['size']}",
            )

    def test_all_six_seats_present_with_expected_top_level_shape(self):
        self.assertEqual(list(self.nav), SEATS)
        for hero in SEATS:
            with self.subTest(hero=hero):
                entry = self.nav[hero]
                self.assertEqual(set(entry), {"solo", "pairs", "triples"})
                self.assertIsInstance(entry["pairs"], list)
                self.assertIsInstance(entry["triples"], list)
                if hero == "BB":
                    self.assertIsNone(entry["solo"])
                else:
                    self.assertEqual(entry["solo"]["id"], f"open/{hero}")
                    self.assertEqual(entry["solo"]["label"], "Open raise")
                    self.assertEqual(entry["solo"]["status"], "ready")

    def test_solo_subs_follow_decision_and_seat_sizing(self):
        self.assertEqual(
            self.nav["UTG"]["solo"],
            {
                "id": "open/UTG",
                "label": "Open raise",
                "sub": "Open raise \u00b7 2.5bb",
                "status": "ready",
            },
        )
        self.assertEqual(
            self.nav["SB"]["solo"],
            {
                "id": "open/SB",
                "label": "Open raise",
                "sub": "Open raise \u00b7 3.5bb",
                "status": "ready",
            },
        )
        for hero in SEATS:
            solo = self.nav[hero]["solo"]
            if solo is not None:
                with self.subTest(hero=hero):
                    self.assert_situation(hero, solo)

    def test_bijection_five_solos_thirty_pairs_twenty_triples(self):
        solos = []
        pairs = []
        triples = []
        for hero in SEATS:
            entry = self.nav[hero]
            if entry["solo"] is not None:
                solos.append(entry["solo"]["id"])
            pairs.extend(
                (hero, pair)
                for pair in entry["pairs"]
            )
            triples.extend(
                (hero, triple)
                for triple in entry["triples"]
            )

        self.assertEqual(len(solos), 5)
        self.assertEqual(len(pairs), 30)
        self.assertEqual(len(triples), 20)

        before_pairs = [pair for _hero, pair in pairs if pair["side"] == "before"]
        after_pairs = [pair for _hero, pair in pairs if pair["side"] == "after"]
        self.assertEqual(len(before_pairs), 15)
        self.assertEqual(len(after_pairs), 15)

        ids = list(solos)
        for _hero, pair in pairs:
            self.assertEqual(len(pair["situations"]), 2, pair)
            ids.extend(situation["id"] for situation in pair["situations"])
        for _hero, triple in triples:
            self.assertEqual(len(triple["situations"]), 1, triple)
            ids.extend(situation["id"] for situation in triple["situations"])

        self.assertEqual(len(ids), 85)
        self.assertEqual(len(set(ids)), 85)
        self.assertEqual(set(ids), set(self.by_id))
        self.assertEqual(set(ids), set(self.ready_ids) | set(self.pending_ids))
        self.assertNotIn("open/BB", self.by_id)

    def test_counts_per_hero_for_solo_before_after_and_triples(self):
        expected_before = {"UTG": 0, "HJ": 1, "CO": 2, "BTN": 3, "SB": 4, "BB": 5}
        expected_after = {"UTG": 5, "HJ": 4, "CO": 3, "BTN": 2, "SB": 1, "BB": 0}
        expected_triples = {"UTG": 0, "HJ": 0, "CO": 1, "BTN": 3, "SB": 6, "BB": 10}
        for hero in SEATS:
            with self.subTest(hero=hero):
                entry = self.nav[hero]
                before = [pair for pair in entry["pairs"] if pair["side"] == "before"]
                after = [pair for pair in entry["pairs"] if pair["side"] == "after"]
                self.assertEqual(len(before), expected_before[hero])
                self.assertEqual(len(after), expected_after[hero])
                self.assertEqual(len(entry["triples"]), expected_triples[hero])
                self.assertEqual(
                    len(entry["triples"]) > 0, hero in SQUEEZE_HEROES
                )

    def test_pairs_are_ordered_before_then_after_with_seat_labels(self):
        for hero in SEATS:
            with self.subTest(hero=hero):
                pairs = self.nav[hero]["pairs"]
                sides = [pair["side"] for pair in pairs]
                self.assertEqual(sides, sorted(sides, key=lambda s: 0 if s == "before" else 1))
                before = [pair for pair in pairs if pair["side"] == "before"]
                after = [pair for pair in pairs if pair["side"] == "after"]
                expected_before = SEATS[: SEAT_INDEX[hero]]
                expected_after = SEATS[SEAT_INDEX[hero] + 1 :]
                self.assertEqual([pair["rival"] for pair in before], expected_before)
                self.assertEqual([pair["rival"] for pair in after], expected_after)
                for pair in pairs:
                    self.assertEqual(pair["label"], pair["rival"].upper())
                    self.assertEqual(pair["label"], pair["label"].upper())
                    self.assertIn(pair["rival"], SEATS)

    def test_pair_situation_ids_labels_subs_and_statuses(self):
        for hero in SEATS:
            for pair in self.nav[hero]["pairs"]:
                with self.subTest(hero=hero, rival=pair["rival"], side=pair["side"]):
                    rival = pair["rival"]
                    side = pair["side"]
                    if side == "before":
                        first_family = "bb-defend" if hero == "BB" else "3bet"
                        first_id = (
                            f"bb-defend/BB/{rival}"
                            if hero == "BB"
                            else f"3bet/{hero}/{rival}"
                        )
                        second_id = f"5bet/{hero}/{rival}"
                        expected_families = [first_family, "5bet"]
                    else:
                        first_id = f"4bet/{hero}/{rival}"
                        second_id = f"6bet/{hero}/{rival}"
                        expected_families = ["4bet", "6bet"]

                    situations = pair["situations"]
                    self.assertEqual(
                        [situation["id"] for situation in situations],
                        [first_id, second_id],
                    )
                    self.assertEqual(
                        [situation["label"] for situation in situations],
                        EXPECTED_SITUATION_LABELS[side],
                    )
                    for situation, family in zip(situations, expected_families):
                        spot = self.by_id.get(situation["id"])
                        self.assertIsNotNone(spot, situation["id"])
                        self.assertEqual(spot["family"], family)
                        self.assertEqual(spot["hero"], hero)
                        self.assertEqual(spot["rivals"], [rival])
                        self.assert_situation(hero, situation)

                    ready = sum(
                        1 for situation in situations if situation["status"] == "ready"
                    )
                    pending = len(situations) - ready
                    if pending == 0:
                        self.assertEqual(pair["sub"], "2 charts")
                    else:
                        self.assertEqual(
                            pair["sub"],
                            f"{ready} chart \u00b7 {pending} pending",
                        )

    def test_pending_situations_are_marked_pending_never_ready(self):
        pending_seen = []
        for hero, source, situation in self.all_situation_entries():
            with self.subTest(hero=hero, source=source, id=situation["id"]):
                spot = self.by_id[situation["id"]]
                self.assertEqual(situation["status"], spot["status"])
                if situation["status"] == "pending":
                    self.assertEqual(situation["sub"], "Pending screenshot")
                    self.assertNotIn(situation["id"], self.ready_ids)
                    pending_seen.append(situation["id"])
                else:
                    self.assertIn(situation["id"], self.ready_ids)
                    self.assertNotEqual(situation["sub"], "Pending screenshot")
        self.assertEqual(len(pending_seen), len(self.pending_ids))
        self.assertEqual(set(pending_seen), self.pending_ids)
        self.assertEqual(len(pending_seen), 9)

    def test_pending_pair_subs(self):
        pending_pairs = []
        ready_pairs = []
        for hero in SEATS:
            for pair in self.nav[hero]["pairs"]:
                statuses = [situation["status"] for situation in pair["situations"]]
                if "pending" in statuses:
                    pending_pairs.append((hero, pair["side"], pair["rival"]))
                    self.assertEqual(pair["sub"], "1 chart \u00b7 1 pending")
                    self.assertEqual(statuses.count("pending"), 1)
                else:
                    ready_pairs.append((hero, pair["side"], pair["rival"]))
                    self.assertEqual(pair["sub"], "2 charts")
        self.assertEqual(len(pending_pairs), 9)
        self.assertEqual(len(ready_pairs), 21)
        self.assertEqual(len(pending_pairs) + len(ready_pairs), 30)

    def test_triples_are_complete_and_ordered_by_opener_then_third(self):
        for hero in SEATS:
            with self.subTest(hero=hero):
                triples = self.nav[hero]["triples"]
                if hero not in SQUEEZE_HEROES:
                    self.assertEqual(triples, [])
                    continue
                earlier = SEATS[: SEAT_INDEX[hero]]
                expected_pairs = list(combinations(earlier, 2))
                expected_pairs.sort(
                    key=lambda pair: (SEAT_INDEX[pair[0]], SEAT_INDEX[pair[1]])
                )
                self.assertEqual(
                    [(triple["opener"], triple["third"]) for triple in triples],
                    expected_pairs,
                )
                for triple in triples:
                    opener, third = triple["opener"], triple["third"]
                    self.assertLess(SEAT_INDEX[opener], SEAT_INDEX[third])
                    self.assertLess(SEAT_INDEX[third], SEAT_INDEX[hero])
                    self.assertEqual(
                        triple["situations"][0]["id"],
                        f"squeeze/{hero}/{opener}/{third}",
                    )
                    self.assertEqual(
                        triple["situations"][0]["label"], "Squeeze"
                    )
                    spot = self.by_id[triple["situations"][0]["id"]]
                    self.assertEqual(spot["rivals"], [opener, third])
                    self.assertEqual(triple["situations"][0]["status"], "ready")
                    self.assert_situation(hero, triple["situations"][0])

    def test_representative_hj_and_co_nav_entries(self):
        hj = self.nav["HJ"]
        self.assertEqual(hj["solo"]["id"], "open/HJ")
        self.assertEqual(
            (hj["pairs"][0]["rival"], hj["pairs"][0]["side"], hj["pairs"][0]["sub"]),
            ("UTG", "before", "2 charts"),
        )
        self.assertEqual(
            [s["label"] for s in hj["pairs"][0]["situations"]],
            ["Rival opens", "Rival 4-bets"],
        )
        self.assertEqual(
            [s["id"] for s in hj["pairs"][0]["situations"]],
            ["3bet/HJ/UTG", "5bet/HJ/UTG"],
        )
        self.assertEqual(hj["triples"], [])
        co = self.nav["CO"]
        self.assertEqual(
            co["triples"][0]["opener"], "UTG"
        )
        self.assertEqual(co["triples"][0]["third"], "HJ")
        self.assertEqual(
            co["triples"][0]["situations"],
            [
                {
                    "id": "squeeze/CO/UTG/HJ",
                    "label": "Squeeze",
                    "sub": "Squeeze \u00b7 10.5bb",
                    "status": "ready",
                }
            ],
        )

    def test_all_situations_resolve_and_match_their_spot_only_once(self):
        seen = {}
        for hero, source, situation in self.all_situation_entries():
            self.assertIn(situation["id"], self.by_id)
            self.assertNotIn(situation["id"], seen, f"duplicate {situation['id']}")
            seen[situation["id"]] = (hero, source)
            self.assert_situation(hero, situation)
        self.assertEqual(set(seen), set(self.by_id))


if __name__ == "__main__":
    unittest.main()
