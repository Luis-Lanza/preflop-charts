#!/usr/bin/env python3
"""Build the web2 chart payload and copy the PNGs into web2/public/charts/.

Scans the GTO Wizard screenshots in gtoW-ranges/, maps every file to its spot
using the folder/filename conventions, builds the complete 85-spot tree (ready
spots plus the pending spots without a screenshot), copies each ready PNG
byte-identically into web2/public/charts/<id>.png and writes
web2/src/data/charts.json.

Usage:
    python3 scripts/build_gto_web2_data.py
"""

from __future__ import annotations

import json
import pathlib
import re
import shutil
import sys

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT / "gtoW-ranges"
CHARTS_DIR = ROOT / "web2" / "public" / "charts"
DATA_OUT = ROOT / "web2" / "src" / "data" / "charts.json"

SEATS = ["UTG", "HJ", "CO", "BTN", "SB", "BB"]
SEAT_INDEX = {seat: index for index, seat in enumerate(SEATS)}

COLORS = {
    "raise": "#f03c3c",
    "call": "#5ab966",
    "fold": "#3d7cb8",
    "void": "#1e1e1e",
}

FAMILIES = [
    {
        "id": "open",
        "label": "Open",
        "action": "Open raise",
        "legend": [
            {"key": "raise", "label": "Open raise", "color": COLORS["raise"]},
            {"key": "fold", "label": "Fold", "color": COLORS["fold"]},
        ],
        "rivalLabels": [],
    },
    {
        "id": "bb-defend",
        "label": "BB vs open",
        "action": "3-bet",
        "legend": [
            {"key": "raise", "label": "3-bet", "color": COLORS["raise"]},
            {"key": "call", "label": "Call", "color": COLORS["call"]},
            {"key": "fold", "label": "Fold", "color": COLORS["fold"]},
        ],
        "rivalLabels": ["vs"],
    },
    {
        "id": "3bet",
        "label": "3-bet",
        "action": "3-bet",
        "legend": [
            {"key": "raise", "label": "3-bet", "color": COLORS["raise"]},
            {"key": "call", "label": "Call", "color": COLORS["call"]},
            {"key": "fold", "label": "Fold", "color": COLORS["fold"]},
        ],
        "rivalLabels": ["vs"],
    },
    {
        "id": "4bet",
        "label": "4-bet",
        "action": "4-bet",
        "legend": [
            {"key": "raise", "label": "4-bet", "color": COLORS["raise"]},
            {"key": "call", "label": "Call", "color": COLORS["call"]},
            {"key": "fold", "label": "Fold", "color": COLORS["fold"]},
            {"key": "void", "label": "Never opened", "color": COLORS["void"]},
        ],
        "rivalLabels": ["vs"],
    },
    {
        "id": "5bet",
        "label": "5-bet",
        "action": "5-bet",
        "legend": [
            {"key": "raise", "label": "5-bet", "color": COLORS["raise"]},
            {"key": "call", "label": "Call", "color": COLORS["call"]},
            {"key": "fold", "label": "Fold", "color": COLORS["fold"]},
            {"key": "void", "label": "Never 3-bet", "color": COLORS["void"]},
        ],
        "rivalLabels": ["vs"],
    },
    {
        "id": "6bet",
        "label": "6-bet jam",
        "action": "6-bet jam",
        "legend": [
            {"key": "raise", "label": "6-bet jam", "color": COLORS["raise"]},
            {"key": "call", "label": "Call", "color": COLORS["call"]},
            {"key": "fold", "label": "Fold", "color": COLORS["fold"]},
            {"key": "void", "label": "Never 4-bet", "color": COLORS["void"]},
        ],
        "rivalLabels": ["vs"],
    },
    {
        "id": "squeeze",
        "label": "Squeeze",
        "action": "Squeeze",
        "legend": [
            {"key": "raise", "label": "Squeeze", "color": COLORS["raise"]},
            {"key": "call", "label": "Call", "color": COLORS["call"]},
            {"key": "fold", "label": "Fold", "color": COLORS["fold"]},
        ],
        "rivalLabels": ["Opener", "Caller"],
    },
]


def open_size(seat: str) -> str:
    return "3.5bb" if seat == "SB" else "2.5bb"


def three_bet_size(seat: str) -> str:
    if seat == "SB":
        return "10bb"
    if seat == "BB":
        return "11bb"
    return "7.5bb"


def four_bet_size(seat: str) -> str:
    if seat == "SB":
        return "23bb"
    if seat == "BB":
        return "25bb"
    return "21bb"


FIVE_BET_SIZES = {
    "HJ": "40bb",
    "CO": "43bb",
    "BTN": "46bb",
    "SB": "48.5bb",
    "BB": "53.5bb",
}


def five_bet_size(seat: str) -> str:
    return FIVE_BET_SIZES[seat]


def squeeze_size(seat: str) -> str:
    if seat in ("CO", "BTN"):
        return "10.5bb"
    if seat == "SB":
        return "13bb"
    if seat == "BB":
        return "14bb"
    raise ValueError(f"no squeeze sizing for {seat}")


def step(seat: str, action: str, size: str, hero: bool) -> dict:
    return {"seat": seat, "action": action, "size": size, "hero": hero}


def build_definitions() -> list[dict]:
    """Every valid spot, in output order: family, hero seat, rivals seat order."""

    defs: list[dict] = []

    def add(family: str, hero: str, rivals: tuple, sizing: str, history: list, title: str, label: str):
        defs.append(
            {
                "id": "/".join([family, hero, *rivals]),
                "family": family,
                "hero": hero,
                "rivals": list(rivals),
                "title": title,
                "sizing": sizing,
                "history": history,
                "decision": {"label": label, "size": sizing},
            }
        )

    # open: hero UTG, HJ, CO, BTN, SB
    for hero in SEATS[:-1]:
        sizing = open_size(hero)
        add("open", hero, (), sizing, [], f"{hero} open raise · {sizing}", "Open raise")

    # bb-defend: hero BB vs every opener
    for opener in SEATS[:-1]:
        sizing = three_bet_size("BB")
        history = [step(opener, "opens", open_size(opener), False)]
        add(
            "bb-defend",
            "BB",
            (opener,),
            sizing,
            history,
            f"BB vs {opener} open · 3-bet {sizing}",
            "3-bet",
        )

    # 3bet: opener before hero, hero HJ, CO, BTN, SB
    for hero in ["HJ", "CO", "BTN", "SB"]:
        for opener in SEATS[: SEAT_INDEX[hero]]:
            sizing = three_bet_size(hero)
            history = [step(opener, "opens", open_size(opener), False)]
            add(
                "3bet",
                hero,
                (opener,),
                sizing,
                history,
                f"{hero} 3-bet vs {opener} open · {sizing}",
                "3-bet",
            )

    # 4bet: hero opener, rival 3-better after hero
    for hero in SEATS:
        for rival in SEATS[SEAT_INDEX[hero] + 1 :]:
            sizing = four_bet_size(rival)
            history = [
                step(hero, "opens", open_size(hero), True),
                step(rival, "3-bets", three_bet_size(rival), False),
            ]
            add(
                "4bet",
                hero,
                (rival,),
                sizing,
                history,
                f"{hero} 4-bet vs {rival} 3-bet · {sizing}",
                "4-bet",
            )

    # 5bet: rival opener before hero (the 3-better)
    for hero in SEATS:
        for rival in SEATS[: SEAT_INDEX[hero]]:
            sizing = five_bet_size(hero)
            history = [
                step(rival, "opens", open_size(rival), False),
                step(hero, "3-bets", three_bet_size(hero), True),
                step(rival, "4-bets", four_bet_size(hero), False),
            ]
            add(
                "5bet",
                hero,
                (rival,),
                sizing,
                history,
                f"{hero} 5-bet vs {rival} 4-bet · {sizing}",
                "5-bet",
            )

    # 6bet: same pairs as 4bet, hero opener and rival 3-better
    for hero in SEATS:
        for rival in SEATS[SEAT_INDEX[hero] + 1 :]:
            history = [
                step(hero, "opens", open_size(hero), True),
                step(rival, "3-bets", three_bet_size(rival), False),
                step(hero, "4-bets", four_bet_size(rival), True),
                step(rival, "5-bets", five_bet_size(rival), False),
            ]
            add(
                "6bet",
                hero,
                (rival,),
                "all-in",
                history,
                f"{hero} 6-bet jam vs {rival} 5-bet · all-in",
                "6-bet jam",
            )

    # squeeze: two ordered rivals [opener, caller] before hero
    for hero in ["CO", "BTN", "SB", "BB"]:
        earlier = SEATS[: SEAT_INDEX[hero]]
        for i, opener in enumerate(earlier):
            for caller in earlier[i + 1 :]:
                sizing = squeeze_size(hero)
                history = [
                    step(opener, "opens", open_size(opener), False),
                    step(caller, "calls", open_size(opener), False),
                ]
                add(
                    "squeeze",
                    hero,
                    (opener, caller),
                    sizing,
                    history,
                    f"{hero} squeeze vs {opener} open + {caller} call · {sizing}",
                    "Squeeze",
                )

    return defs


SEAT = "(?:UTG|HJ|CO|BTN|SB|BB)"


def parse_source(rel: pathlib.Path) -> tuple[str, str, tuple[str, ...]]:
    """Map a path relative to gtoW-ranges/ to (family, hero, rivals)."""
    parts = rel.parts
    stem = rel.stem
    top = parts[0]

    if top == "open-raise" and len(parts) == 2:
        match = re.fullmatch(rf"({SEAT})-OR", stem)
        if match:
            return ("open", match.group(1), ())
        raise ValueError("unrecognized open-raise filename")

    if top == "defensa-BB-vs-open-raise" and len(parts) == 2:
        match = re.fullmatch(rf"BB-vs-({SEAT})", stem)
        if match:
            return ("bb-defend", "BB", (match.group(1),))
        raise ValueError("unrecognized bb-defend filename")

    if top == "3BET" and len(parts) == 3:
        match = re.fullmatch(rf"({SEAT})-3B-vs-({SEAT})", stem)
        if match:
            hero, opener = match.groups()
            if parts[1] != f"3B-vs-{opener}":
                raise ValueError("3BET folder does not match filename opener")
            return ("3bet", hero, (opener,))
        raise ValueError("unrecognized 3BET filename")

    if top == "4BET" and len(parts) == 3:
        match = re.fullmatch(rf"({SEAT})-4B-vs-({SEAT})", stem)
        if match:
            hero, rival = match.groups()
            if parts[1] != f"{hero} 4BET":
                raise ValueError("4BET folder does not match filename hero")
            return ("4bet", hero, (rival,))
        raise ValueError("unrecognized 4BET filename")

    if top == "5BET" and len(parts) == 3:
        match = re.fullmatch(rf"({SEAT})-5B-vs-({SEAT})", stem)
        if match:
            hero, rival = match.groups()
            if parts[1] != f"{hero} 5BET":
                raise ValueError("5BET folder does not match filename hero")
            return ("5bet", hero, (rival,))
        raise ValueError("unrecognized 5BET filename")

    if top == "6BET" and len(parts) == 3:
        match = re.fullmatch(rf"({SEAT})-6B-vs-({SEAT})", stem)
        if match:
            hero, rival = match.groups()
            if parts[1] != f"{hero} 6BET":
                raise ValueError("6BET folder does not match filename hero")
            return ("6bet", hero, (rival,))
        raise ValueError("unrecognized 6BET filename")

    if top == "SQUEEZE":
        if len(parts) == 2 and stem == "CO-SQUEEZE":
            # Root quirk: single CO spot vs UTG open + HJ call (task L4).
            return ("squeeze", "CO", ("UTG", "HJ"))
        if len(parts) == 3:
            match = re.fullmatch(rf"({SEAT})-SQUEEZE-vs-({SEAT})-({SEAT})", stem)
            if match:
                hero, opener, caller = match.groups()
                if parts[1] != f"{hero}-SQUEEZE":
                    raise ValueError("SQUEEZE folder does not match filename hero")
                return ("squeeze", hero, (opener, caller))
        raise ValueError("unrecognized SQUEEZE filename")

    raise ValueError("unrecognized path")


def discover_sources(expected_keys: set) -> dict[tuple, pathlib.Path]:
    sources: dict[tuple, pathlib.Path] = {}
    problems: list[str] = []

    for path in sorted(SOURCE_DIR.rglob("*.png")):
        rel = path.relative_to(SOURCE_DIR)
        try:
            key = parse_source(rel)
        except ValueError as exc:
            problems.append(f"{rel}: {exc}")
            continue
        if key not in expected_keys:
            problems.append(f"{rel}: maps to unknown/invalid spot {'/'.join(key[0:1] + (key[1],) + key[2])}")
            continue
        if key in sources:
            problems.append(
                f"{rel}: duplicate for spot {'/'.join(key[0:1] + (key[1],) + key[2])} "
                f"(already {sources[key].relative_to(SOURCE_DIR)})"
            )
            continue
        sources[key] = path

    if problems:
        print("Unmapped or invalid PNG files in gtoW-ranges/:", file=sys.stderr)
        for problem in problems:
            print(f"  - {problem}", file=sys.stderr)
        raise SystemExit(1)

    return sources


def build_nav(spots: list[dict]) -> dict:
    """Precompute the cascade tree the web2 client renders (S3)."""
    by_id = {spot["id"]: spot for spot in spots}

    def situation(spot_id: str, label: str) -> dict:
        spot = by_id[spot_id]
        status = spot["status"]
        if status == "pending":
            sub = "Pending screenshot"
        else:
            decision = spot["decision"]
            sub = f"{decision['label']} \u00b7 {decision['size']}"
        return {"id": spot_id, "label": label, "sub": sub, "status": status}

    def pair_sub(situations: list[dict]) -> str:
        ready = sum(1 for item in situations if item["status"] == "ready")
        pending = len(situations) - ready
        if pending == 0:
            return f"{ready} charts"
        chart_word = "chart" if ready == 1 else "charts"
        return f"{ready} {chart_word} \u00b7 {pending} pending"

    nav: dict = {}
    for hero in SEATS:
        solo_spot = by_id.get(f"open/{hero}")
        solo = None
        if solo_spot is not None:
            status = solo_spot["status"]
            decision = solo_spot["decision"]
            sub = (
                "Pending screenshot"
                if status == "pending"
                else f"{decision['label']} \u00b7 {decision['size']}"
            )
            solo = {
                "id": solo_spot["id"],
                "label": decision["label"],
                "sub": sub,
                "status": status,
            }

        pairs: list[dict] = []
        for rival in SEATS[: SEAT_INDEX[hero]]:
            first_id = (
                f"bb-defend/BB/{rival}"
                if hero == "BB"
                else f"3bet/{hero}/{rival}"
            )
            situations = [
                situation(first_id, "Rival opens"),
                situation(f"5bet/{hero}/{rival}", "Rival 4-bets"),
            ]
            pairs.append(
                {
                    "rival": rival,
                    "label": rival.upper(),
                    "side": "before",
                    "sub": pair_sub(situations),
                    "situations": situations,
                }
            )
        for rival in SEATS[SEAT_INDEX[hero] + 1 :]:
            situations = [
                situation(f"4bet/{hero}/{rival}", "Rival 3-bets"),
                situation(f"6bet/{hero}/{rival}", "Rival 5-bets"),
            ]
            pairs.append(
                {
                    "rival": rival,
                    "label": rival.upper(),
                    "side": "after",
                    "sub": pair_sub(situations),
                    "situations": situations,
                }
            )

        triples: list[dict] = []
        earlier = SEATS[: SEAT_INDEX[hero]]
        for index, opener in enumerate(earlier):
            for third in earlier[index + 1 :]:
                triples.append(
                    {
                        "opener": opener,
                        "third": third,
                        "situations": [
                            situation(f"squeeze/{hero}/{opener}/{third}", "Squeeze")
                        ],
                    }
                )

        nav[hero] = {"solo": solo, "pairs": pairs, "triples": triples}

    return nav


def main() -> int:
    definitions = build_definitions()
    expected_keys = {(d["family"], d["hero"], tuple(d["rivals"])) for d in definitions}
    if len(expected_keys) != len(definitions):
        raise SystemExit("duplicate spot definition in build_definitions()")

    sources = discover_sources(expected_keys)

    spots: list[dict] = []
    ready = 0
    pending = 0
    for definition in definitions:
        key = (definition["family"], definition["hero"], tuple(definition["rivals"]))
        source = sources.get(key)
        spot = {
            "id": definition["id"],
            "family": definition["family"],
            "hero": definition["hero"],
            "rivals": definition["rivals"],
            "title": definition["title"],
            "sizing": definition["sizing"],
            "history": definition["history"],
            "decision": definition["decision"],
            "image": None,
            "width": None,
            "height": None,
            "status": "pending",
        }
        if source is not None:
            target = CHARTS_DIR / f"{definition['id']}.png"
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
            with Image.open(target) as image:
                width, height = image.size
            spot["image"] = f"charts/{definition['id']}.png"
            spot["width"] = width
            spot["height"] = height
            spot["status"] = "ready"
            ready += 1
        else:
            pending += 1
        spots.append(spot)

    payload = {
        "meta": {
            "format": "6-max cash · 100bb",
            "source": "GTO Wizard",
            "charts": ready,
            "spots": len(spots),
            "pending": pending,
        },
        "families": FAMILIES,
        "spots": spots,
        "nav": build_nav(spots),
    }

    DATA_OUT.parent.mkdir(parents=True, exist_ok=True)
    DATA_OUT.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(
        f"Built {ready} charts, {len(spots)} spots, {pending} pending -> "
        f"{DATA_OUT.relative_to(ROOT)} + {CHARTS_DIR.relative_to(ROOT)}/"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
