# Web2 v4: cascade navigation (like the original web app)

The story navigation of v3 is replaced by the three-step button cascade of the
original `web/` app, adapted to the 85 GTO Wizard spots: **your seat → who is in
the hand (Nobody / one rival, before or after you / Two players) → the situation
chips that pair unlocks → chart**. Visible chips always, nothing hidden behind
chapters.

## Specs

S1. User request, verbatim: "No me gusta!, quiero que sea mas intuitivo!, similar
a como estaba al comienzo en @web"

S2. Model (copied from `web/src/scripts/app.js` + `odd/tasks/web-nav-cascade.md`,
adapted to GTOW data). The 85 spots form exactly:
- 5 solo spots (`open/<HERO>`, every seat except BB).
- 30 rival pairs = 15 rival-before pairs + 15 rival-after pairs, every pair with
  2 situations:
  - rival before you: "Rival opens" → `3bet/<H>/<R>` (or `bb-defend/BB/<R>` for
    BB) and "Rival 4-bets" → `5bet/<H>/<R>`.
  - rival after you: "Rival 3-bets" → `4bet/<H>/<R>` and "Rival 5-bets" →
    `6bet/<H>/<R>`.
- 20 triples (two earlier players): CO 1, BTN 3, SB 6, BB 10; each with the one
  situation "Squeeze" → `squeeze/<H>/<O>/<C>`.
5 + 60 + 20 = 85, every spot appears exactly once (bijection test).

S3. Data: the indexer `scripts/build_gto_web2_data.py` emits a `nav` tree into
`web2/src/data/charts.json` (the client never derives poker structure):
```json
"nav": {
  "HJ": {
    "solo": { "id": "open/HJ", "label": "Open raise", "sub": "Open raise · 2.5bb", "status": "ready" },
    "pairs": [
      { "rival": "UTG", "label": "UTG", "side": "before", "sub": "2 charts",
        "situations": [
          { "id": "3bet/HJ/UTG", "label": "Rival opens", "sub": "3-bet · 7.5bb", "status": "ready" },
          { "id": "5bet/HJ/UTG", "label": "Rival 4-bets", "sub": "5-bet · 40bb", "status": "ready" }
        ] },
      { "rival": "CO", "label": "CO", "side": "after", "sub": "2 charts",
        "situations": [
          { "id": "4bet/HJ/CO", "label": "Rival 3-bets", "sub": "4-bet · 21bb", "status": "ready" },
          { "id": "6bet/HJ/CO", "label": "Rival 5-bets", "sub": "6-bet jam · all-in", "status": "ready" }
        ] }
    ],
    "triples": []
  },
  "CO": {
    "solo": { ... },
    "pairs": [ ... ],
    "triples": [
      { "opener": "UTG", "third": "HJ",
        "situations": [ { "id": "squeeze/CO/UTG/HJ", "label": "Squeeze", "sub": "Squeeze · 10.5bb", "status": "ready" } ] }
    ]
  }
}
```
Rules:
- Keys are the six seat ids UTG, HJ, CO, BTN, SB, BB. All six present; `solo`
  is `null` for BB; `triples` is `[]` for UTG and HJ.
- `pairs` ordered: `side: "before"` first (seat order), then `side: "after"` (seat
  order). `rival` uppercase seat; `label` = uppercase seat.
- Situation `sub` = `<decision.label> · <decision.size>` of its spot. A pending
  spot keeps its chip with `"status": "pending"` and `sub: "Pending screenshot"`.
- Pair `sub`: `"2 charts"` when both situations are ready, else
  `"1 chart · 1 pending"`.
- Solo `sub`: same rule as situations (`"Open raise · 2.5bb"`, SB `"Open raise · 3.5bb"`).
- Triples ordered by opener seat order, then third seat order; every ordered pair
  of earlier seats has exactly one triple with one ready squeeze situation.
- Bijection test in `tests/test_nav_tree.py`: 5 solos + 30 pairs × 2 + 20
  triples × 1 = 85 distinct ids equal to the spots list; counts per hero
  (before: 0 for UTG, 1 HJ, 2 CO, 3 BTN, 4 SB, 5 BB; after: 5,4,3,2,1,0;
  triples: 0,0,1,3,6,10).

S4. Screen (same dark design system, English, mobile-first; the chart panel of
v2/v3 is kept):
- Header: "Preflop charts" (h1) + sub line + `All spots` button; below it the
  seat buttons row `nav.positions` with 6 buttons (`UTG HJ CO BTN SB BB`), each
  showing its number key `1`-`6` (like `web/src/pages/index.astro` `.pos` /
  `.pos-key`), always all enabled, `aria-pressed` on the active one.
- Controls `<nav class="controls" id="cascade">` rendered by the client:
  - Row **Rival**: chip `Nobody` (sub = solo sub, i.e. "Open raise · 2.5bb";
    disabled for BB with sub "the big blind never opens"), then side tags
    `↑ before you` and `↓ after you` (plain labels, not buttons) grouping the
    rival chips (text = seat, sub = pair sub), then chip `Two players` (sub =
    `before you · <n>`) only when the hero has triples (`t` toggles it).
  - When `Two players` is active: rows **Opener** and **Caller** replace the
    single-rival choice (Opener chips = opener seats; Caller chips = seats valid
    after the current opener; chip text = seat uppercase).
  - Row **Situation**: chips per current selection with main label + sub; active
    chip pressed; pending situations rendered disabled with sub "Pending
    screenshot".
  - Hint line: "Keys: 1-6 seat · [ ] situation · t two players before you".
- Main chart panel (unchanged content, minus story chrome): h2 spot title;
  history `<ol>` with "(you)" on hero steps; "Your decision: <label> <size>";
  chart PNG with the existing zoom controls (`−`, `Fit` readout, `+`, `Reset`),
  double-tap Fit↔2×, native pinch, image error state with Retry; legend.
  Removed: story landing screen, chapters screen, story-bar breadcrumb,
  "What happens next" cards/end notes, Prev/Next pager buttons + counter.
  Swipe left/right on the chart (at Fit zoom) and `[`/`]` cycle the situations of
  the current selection; zoom resets to Fit when the spot changes.
- Kept: All spots `<dialog>` (search, 85 rows grouped by family, 76 ready rows
  jump, 9 pending rows disabled with "Pending"), `/` opens it, Escape closes,
  `aria-live` announces the current spot, footer "GTO Wizard charts · 6-max
  100bb" + `v1/` link, 44px targets, focus rings, no hover-only controls.

S5. State and routing:
- State = `{hero, rival, third, twoWay, spot}` exactly like `web/`:
  - `pickHero(seat)`: reset rival/third/twoWay, normalise (default rival null
    when solo exists else first pair), pick first situation.
  - `normalise()` repairs any invalid selection to a ready spot (BB solo
    disabled → first pair; unknown rival → Nobody or first pair; twoWay without
    triples → off; third not valid for opener → first valid; pending situation →
    first ready situation of the list).
  - `selectSpot(id)` restores hero/rival/third/twoWay from a spot id.
- Hash: canonical `#<SEAT>/<spot id>` (e.g. `#BTN/5bet/BTN/CO`) written with
  `history.replaceState`; parser also accepts a bare `#<spot id>` (e.g.
  `#5bet/BTN/CO`) when the spot exists; unknown/empty hash → default selection
  (hero UTG, rival null, `open/UTG`) written to `#UTG/open/UTG`; `hashchange` /
  `popstate` re-sync (unknown hash in the URL falls back to the default).
- Keyboard: `1`-`6` pick seat, `[`/`]` cycle situation, `t` toggles Two players
  (only when the hero has triples), `/` opens All spots, Escape closes dialog.
  Ignore shortcuts while typing in the search input or with modifier keys.
- All spots dialog rows still jump via `selectSpot(id)` and close.

S6. Removed from v3 (delete/replace files and references):
- `web2/src/pages/index.astro`, `app.js`, `app.css`: landing/story/chart screens
  and story-bar/next-cards/pager markup, CSS and JS handlers.
- Tests: `tests/test_story_tree.py`, `tests/story_nav_behavior.mjs`,
  `tests/test_story_nav_behavior.py` are replaced by:
  - `tests/test_nav_tree.py` (S3 bijection + labels/subs/statuses/pending).
  - `tests/nav_cascade_behavior.mjs` + `tests/test_nav_cascade_behavior.py`
    (Node DOM-stub probe adapted from the existing probe: every seat, solo and
    every pair incl. before/after groups, triple selection, situation cycling
    with `[`/`]` and swipe, `t` toggle, 1-6 keys, pending chips disabled and
    never selectable, deep link `#SEAT/spot` and bare `#spot`, unknown hash
    default, dialog search/jump).
  - `tests/test_web2_contract.py` updated for the cascade built DOM/client
    (SSR has 6 seat buttons with key badges and the initial chart, controls nav
    present, no story screens/next cards; dialog 85 rows/9 pending; client
    hooks for pickHero/normalise/selectSpot/twoWay/hash prefix; zoom/retry/keys).
- `README.md` Web app section rewritten for the cascade (rows, keys, hashes,
  tests commands incl. `node tests/nav_cascade_behavior.mjs`).

S7. Unchanged: `web2/public/charts/**` and the chart spots in charts.json;
deploy workflow, `.gitignore`, `web/` (v1 PlusEV) and `/v1/` stay as they are;
unslop-anything detector 0 findings on `web2/src`; `pnpm build` OK; all Python
tests plus the Node probe green.

## Tasks

| ID | Spec | Route | Status |
| --- | --- | --- | --- |
| T1 | S1-S7 | writer: indexer + charts.json nav, web2 pages/styles/scripts, tests, README | done — RED on v3 tree/build → green: 55 tests OK, node probe PASS, detector 0 findings |
| T2 | S1-S7 | verify: tests, build, detector, browser 390/486/768/1440, independent verifier | done — verifier: S1-S7 all pass, no defects; extra durable probes added (56 tests OK) |

## Log

L1. User: "No me gusta!, quiero que sea mas intuitivo!, similar a como estaba al comienzo en @web"

L2. Decision: replace the v3 story navigation with the three-step button
cascade of the original `web/` app (`web/src/scripts/app.js`,
`odd/tasks/web-nav-cascade.md`): seat buttons with number keys → Rival row
(Nobody + ↑ before you / ↓ after you + Two players) → Opener/Caller rows in
two-rival mode → Situation chips → chart. Worked out against charts.json: the
GTOW set maps exactly (5 solo, 30 pairs × 2 situations, 20 triples × 1 = 85), so
the cascade reproduces `web/`'s model without a new concept. Keep the dark design
system, PNG zoom, legend, dialog, deep links, footer v1 link; drop story screens,
breadcrumb bar, continuation cards and pager buttons.

L3. Parent browser check (localhost:4322 preview, 486 px panel + chromium 390 /
1440): default boot lands `#UTG/open/UTG`; seat buttons 1UTG…6BB with keys; HJ →
Nobody + ↑ before (UTG) + ↓ after (CO BTN SB BB); rival UTG → situations "Rival
opens · 3-bet · 7.5bb" and "Rival 4-bets · 5-bet · 40bb"; clicking the second →
`#HJ/5bet/HJ/UTG` with history `UTG opens 2.5bb / HJ 3-bets 7.5bb (you) / UTG
4-bets 21bb`, decision `5-bet 40bb`, legend 4 items; CO → pair subs `1 chart ·
1 pending` for SB/BB and `Two players before you · 1`; Two players on CO →
Opener UTG / Caller HJ / Squeeze → `#CO/squeeze/CO/UTG/HJ`; BB → Nobody disabled
"the big blind never opens", Two players · 10; `t` on BB → Opener UTG,HJ,CO,BTN /
Caller HJ,CO,BTN,SB, opener CO filters Caller to BTN,SB → `#BB/squeeze/BB/CO/BTN`
and `.../CO/SB`; `t` off → back to `#BB/bb-defend/BB/CO` with "Rival 4-bets /
Pending screenshot" disabled; keys `4` → BTN, `1` → UTG, `]`/`[` cycle situations,
`/` opens dialog + focuses search, typing `4` in search does not switch seat, row
jump closes dialog → `#BB/squeeze/BB/CO/SB`; legacy `#5bet/BTN/CO` canonicalised to
`#BTN/5bet/BTN/CO`; deep link shows 5-bet chart; swipe cycles 5bet ↔ 3bet at Fit,
no swipe while zoomed, zoom resets to Fit on change; unknown `#nope` →
`#UTG/open/UTG`; hashchange sync and back restore; `/` dialog focus; 390 px fix:
seat strip was a horizontal scroller hiding `6 BB` → now wraps to a 3×2 grid of
six visible seat buttons below 560 px (verified in chromium at 390), desktop stays
one row; hint line "Keys: 1-6 seat · [ ] situation · t two players before you"
shown; footer "GTO Wizard charts · 6-max 100bb" + v1 link. Suite 55 tests OK, node
probe PASS, detector 0 findings.

L4. Independent verifier: S1-S7 all PASS, no defects (its own SSR 41/41, data
276/276 and JS DOM-stub 53/53 probes passed; pending deep-link repair, seat
mismatch/malformed hashes, lowercase seat fallback, `t` when triples, modifier/
input/dialog ignoring, pending-pair swipe, zoom reset, retry, dialog jump).
Durable probes from it were added: `tests/test_nav_cascade_extra.py` (committed
`charts.json` nav equals the indexer's `build_nav(spots)`) and a section 9 block
in `tests/nav_cascade_behavior.mjs` (hash fallbacks, pending deep-link repairs,
`t`/`T`, swipe on pending-pair). Full suite 56 tests OK; node probe PASS. One
verifier-environment note only (scratch `pnpm build` followed a symlinked
`web2/node_modules/.astro` cache into ignored workspace files; no tracked file
changed).
