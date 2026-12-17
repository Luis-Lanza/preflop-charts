"""Story-tree contract tests derived from web2/src/data/charts.json (S2, S3, S7).

Verifies the navigation tree the v3 client builds: parents, continuation
children, pager groups, entry chapters and breadcrumb targets. Data stays
unchanged; every expected value is derived from the payload itself.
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


class StoryTreeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        payload = json.loads(DATA.read_text(encoding="utf-8"))
        cls.spots = payload["spots"]
        cls.by_id = {spot["id"]: spot for spot in cls.spots}
        cls.ready = [spot for spot in cls.spots if spot["status"] == "ready"]
        cls.pending = [spot for spot in cls.spots if spot["status"] == "pending"]

    def children(self, spot):
        if spot["family"] == "open":
            return [
                child
                for child in self.spots
                if child["family"] == "4bet" and child["hero"] == spot["hero"]
            ]
        if spot["family"] == "4bet":
            return [
                child
                for child in self.spots
                if child["family"] == "6bet"
                and child["hero"] == spot["hero"]
                and child["rivals"] == spot["rivals"]
            ]
        if spot["family"] in ("3bet", "bb-defend"):
            return [
                child
                for child in self.spots
                if child["family"] == "5bet"
                and child["hero"] == spot["hero"]
                and child["rivals"] == spot["rivals"]
            ]
        return []

    def parent_id(self, spot):
        family = spot["family"]
        hero = spot["hero"]
        rival = spot["rivals"][0] if spot["rivals"] else None
        if family in ("open", "squeeze", "3bet", "bb-defend"):
            return None
        if family == "4bet":
            return f"open/{hero}"
        if family == "6bet":
            return f"4bet/{hero}/{rival}"
        if family == "5bet":
            if hero == "BB":
                return f"bb-defend/BB/{rival}"
            return f"3bet/{hero}/{rival}"
        raise AssertionError(f"unhandled family {family}")

    def pager_groups(self):
        groups = {}
        for spot in self.ready:
            key = (spot["family"], spot["hero"])
            groups.setdefault(key, []).append(spot["id"])
        return groups

    def entry_open(self, seat):
        if seat == "BB":
            return []
        target = f"open/{seat}"
        return [target] if target in self.by_id and self.by_id[target]["status"] == "ready" else []

    def entry_openers(self, seat):
        targets = []
        for opener in SEATS[: SEAT_INDEX[seat]]:
            if seat == "BB":
                target = f"bb-defend/BB/{opener}"
            else:
                target = f"3bet/{seat}/{opener}"
            spot = self.by_id.get(target)
            if spot and spot["status"] == "ready":
                targets.append(target)
        return targets

    def entry_squeezes(self, seat):
        if seat not in SQUEEZE_HEROES:
            return []
        earlier = SEATS[: SEAT_INDEX[seat]]
        expected = {
            f"squeeze/{seat}/{opener}/{caller}" for opener, caller in combinations(earlier, 2)
        }
        actual = {
            spot["id"]
            for spot in self.spots
            if spot["family"] == "squeeze"
            and spot["hero"] == seat
            and spot["status"] == "ready"
        }
        self.assertEqual(actual, expected)
        return sorted(actual)

    def breadcrumb(self, spot):
        """Return [(label, target_id_or_None, is_current)] for a spot."""
        crumbs = [(f"You: {spot['hero']}", None, False, f"#story/{spot['hero']}")]
        for step in spot["history"]:
            label = f"{step['seat']} {step['action']} {step['size']}"
            target = None
            if step["hero"]:
                rival = spot["rivals"][0] if spot["rivals"] else None
                if step["action"] == "opens":
                    target = f"open/{spot['hero']}"
                elif step["action"] == "3-bets":
                    if spot["hero"] == "BB":
                        target = f"bb-defend/BB/{rival}"
                    else:
                        target = f"3bet/{spot['hero']}/{rival}"
                elif step["action"] == "4-bets":
                    target = f"4bet/{spot['hero']}/{rival}"
                else:
                    raise AssertionError(f"unexpected hero step {step}")
            crumbs.append((label, target, False, target))
        decision = spot["decision"]
        crumbs.append(
            (
                f"Your decision: {decision['label']} {decision['size']}",
                None,
                True,
                None,
            )
        )
        return crumbs

    def test_spot_count_and_pending_ids(self):
        self.assertEqual(len(self.spots), 85)
        self.assertEqual(len(self.ready), 76)
        self.assertEqual(len(self.pending), 9)

    def test_every_non_root_spot_has_its_parent(self):
        for spot in self.spots:
            with self.subTest(spot=spot["id"]):
                parent_id = self.parent_id(spot)
                if spot["family"] in ("open", "squeeze", "3bet", "bb-defend"):
                    self.assertIsNone(parent_id)
                    continue
                self.assertIn(parent_id, self.by_id)
                self.assertEqual(
                    self.by_id[parent_id]["status"], "ready", "parents must be ready"
                )
                self.assertIn(spot, self.children(self.by_id[parent_id]))

    def test_every_spot_belongs_to_exactly_one_parent_or_root(self):
        roots = [spot for spot in self.spots if self.parent_id(spot) is None]
        entry_families = {"open", "squeeze", "3bet", "bb-defend"}
        self.assertEqual(
            {spot["id"] for spot in roots},
            {spot["id"] for spot in self.spots if spot["family"] in entry_families},
        )
        for spot in self.spots:
            parent_id = self.parent_id(spot)
            if parent_id is None:
                continue
            matches = [
                candidate["id"]
                for candidate in self.spots
                if spot in self.children(candidate)
            ]
            self.assertEqual(matches, [parent_id], spot["id"])

    def test_representative_continuation_children(self):
        self.assertEqual(
            [child["id"] for child in self.children(self.by_id["open/HJ"])],
            ["4bet/HJ/CO", "4bet/HJ/BTN", "4bet/HJ/SB", "4bet/HJ/BB"],
        )
        self.assertEqual(
            [child["id"] for child in self.children(self.by_id["3bet/HJ/UTG"])],
            ["5bet/HJ/UTG"],
        )
        bb_children = self.children(self.by_id["bb-defend/BB/CO"])
        self.assertEqual([child["id"] for child in bb_children], ["5bet/BB/CO"])
        self.assertEqual(bb_children[0]["status"], "pending")
        self.assertEqual(
            [child["id"] for child in self.children(self.by_id["4bet/UTG/HJ"])],
            ["6bet/UTG/HJ"],
        )
        self.assertEqual(self.children(self.by_id["squeeze/BB/UTG/HJ"]), [])
        for family in ("5bet", "6bet", "squeeze"):
            spot = next(
                spot
                for spot in self.spots
                if spot["family"] == family and spot["status"] == "ready"
            )
            with self.subTest(family=family):
                self.assertEqual(self.children(spot), [])

    def test_continuation_card_sizes_come_from_child_history(self):
        open_hj = self.by_id["open/HJ"]
        expected_three_bet_sizes = {
            "CO": "7.5bb",
            "BTN": "7.5bb",
            "SB": "10bb",
            "BB": "11bb",
        }
        for child in self.children(open_hj):
            rival = child["rivals"][0]
            self.assertEqual(rival, child["id"].split("/")[2])
            step = next(
                step
                for step in child["history"]
                if step["action"] == "3-bets" and not step["hero"]
            )
            self.assertEqual(step["size"], expected_three_bet_sizes[rival])

        for parent_id in ("3bet/BTN/CO", "bb-defend/BB/UTG", "4bet/UTG/HJ"):
            parent = self.by_id[parent_id]
            child = self.children(parent)[0]
            with self.subTest(child=child["id"]):
                action = "5-bets" if parent["family"] == "4bet" else "4-bets"
                step = next(
                    step
                    for step in child["history"]
                    if step["action"] == action and not step["hero"]
                )
                self.assertEqual(child["status"], "ready")

    def test_pending_spots_only_hang_as_continuation_cards(self):
        pending_ids = {spot["id"] for spot in self.pending}
        for pending in self.pending:
            with self.subTest(spot=pending["id"]):
                parent_id = self.parent_id(pending)
                self.assertIsNotNone(parent_id)
                self.assertIn(parent_id, self.by_id)
                self.assertEqual(self.by_id[parent_id]["status"], "ready")
                self.assertIn(pending, self.children(self.by_id[parent_id]))
        for group in self.pager_groups().values():
            self.assertEqual(set(group) & pending_ids, set())

    def test_pager_groups_are_ready_spots_by_family_and_hero(self):
        groups = self.pager_groups()
        by_key = {f"{family}|{hero}": ids for (family, hero), ids in groups.items()}
        self.assertEqual(len(by_key["bb-defend|BB"]), 5)
        self.assertEqual(len(by_key["squeeze|BTN"]), 3)
        self.assertEqual(by_key["5bet|BTN"], ["5bet/BTN/UTG", "5bet/BTN/HJ", "5bet/BTN/CO"])
        self.assertEqual(by_key["5bet|BB"], ["5bet/BB/UTG", "5bet/BB/HJ"])
        self.assertEqual(by_key["6bet|CO"], ["6bet/CO/BTN"])
        self.assertEqual(by_key["open|UTG"], ["open/UTG"])
        self.assertEqual(by_key["4bet|SB"], ["4bet/SB/BB"])
        # Data order is preserved inside each group.
        order = {spot["id"]: index for index, spot in enumerate(self.spots)}
        for ids in groups.values():
            self.assertEqual(ids, sorted(ids, key=lambda spot_id: order[spot_id]))

    def test_breadcrumb_targets_for_representative_spots(self):
        self.assertEqual(
            self.breadcrumb(self.by_id["5bet/BTN/CO"]),
            [
                ("You: BTN", None, False, "#story/BTN"),
                ("CO opens 2.5bb", None, False, None),
                ("BTN 3-bets 7.5bb", "3bet/BTN/CO", False, "3bet/BTN/CO"),
                ("CO 4-bets 21bb", None, False, None),
                ("Your decision: 5-bet 46bb", None, True, None),
            ],
        )
        self.assertEqual(
            self.breadcrumb(self.by_id["4bet/UTG/HJ"]),
            [
                ("You: UTG", None, False, "#story/UTG"),
                ("UTG opens 2.5bb", "open/UTG", False, "open/UTG"),
                ("HJ 3-bets 7.5bb", None, False, None),
                ("Your decision: 4-bet 21bb", None, True, None),
            ],
        )
        self.assertEqual(
            self.breadcrumb(self.by_id["6bet/UTG/HJ"]),
            [
                ("You: UTG", None, False, "#story/UTG"),
                ("UTG opens 2.5bb", "open/UTG", False, "open/UTG"),
                ("HJ 3-bets 7.5bb", None, False, None),
                ("UTG 4-bets 21bb", "4bet/UTG/HJ", False, "4bet/UTG/HJ"),
                ("HJ 5-bets 40bb", None, False, None),
                ("Your decision: 6-bet jam all-in", None, True, None),
            ],
        )
        bb_crumbs = self.breadcrumb(self.by_id["5bet/BB/UTG"])
        self.assertEqual(
            bb_crumbs[2][1:], ("bb-defend/BB/UTG", False, "bb-defend/BB/UTG")
        )
        ready_ids = {spot["id"] for spot in self.ready}
        for spot in self.ready:
            with self.subTest(spot=spot["id"]):
                for label, target, current, link in self.breadcrumb(spot):
                    self.assertTrue(label)
                    if current:
                        self.assertIsNone(target)
                    if link and link.startswith("#story/"):
                        seat = link[len("#story/"):]
                        self.assertIn(seat, SEATS)
                    elif link:
                        self.assertIn(link, ready_ids)

    def test_entry_chapters_per_seat(self):
        for seat in SEATS:
            with self.subTest(seat=seat):
                self.assertEqual(
                    self.entry_open(seat),
                    [] if seat == "BB" else [f"open/{seat}"],
                )
                openers = self.entry_openers(seat)
                self.assertEqual(len(openers), SEAT_INDEX[seat])
                for target in openers:
                    spot = self.by_id[target]
                    self.assertEqual(spot["status"], "ready")
                    self.assertEqual(spot["hero"], seat)
                    self.assertEqual(
                        spot["rivals"], [target.rsplit("/", 1)[1]]
                    )
                squeezes = self.entry_squeezes(seat)
                if seat not in SQUEEZE_HEROES:
                    self.assertEqual(squeezes, [])
                else:
                    earlier = SEATS[: SEAT_INDEX[seat]]
                    self.assertEqual(
                        len(squeezes),
                        len(list(combinations(earlier, 2))),
                    )
                for target in self.entry_open(seat) + openers + squeezes:
                    self.assertNotIn(target, {spot["id"] for spot in self.pending})


if __name__ == "__main__":
    unittest.main()
