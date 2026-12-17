# Web2 v3: story navigation ("la mano contada paso a paso")

The web2 app stops being a filter UI (family tabs + seat chips) and becomes a
story: pick your seat, pick what happened before your turn, see the chart for
your decision, and open the next chapters from the "What happens next" cards
under the chart. Same PNG-only charts, data, deploy and v1 at `/v1/`.

## Specs

S1. User request, verbatim: "mmmmm, masomenos, me gustaria mas que vaya contando una historia, y que se vayan abriendo los arboles.

por ejemplo selecciono mi posicion, 

Contra quien estoy jugando, luego me hace 3bet, que rangos hago call,etc. 

me entiendes? como podemos plantear esto? aun no lo hagas solo dime si vas entendiendo y hazme una propuesta"

Approval of the proposed design (story as primary navigation, pending branches
shown as Pending cards, implemented directly on `web2/`): "okey lo metamos asi."

S2. Story model (data unchanged; `web2/src/data/charts.json` already has
`family`, `hero`, `rivals`, `history`, `decision`, `title`, `sizing`, `image`,
`status` for the 85 spots / 76 ready / 9 pending). Navigation is a tree:
- Landing `#start` (also default and fallback for unknown hashes): "Where are you
  sitting?" — 6 seat buttons (UTG HJ CO BTN SB BB) leading to `#story/<SEAT>`.
- Entry `#story/<SEAT>`: "You are in the <SEAT>." + "What happened before your
  turn?" chapter cards:
  (a) "Everyone folded to you" → `open/<SEAT>` (every seat except BB).
  (b) "Someone opened before you" → pick the opener (seats before the hero) →
      `3bet/<HERO>/<OPENER>` for HERO ∈ HJ/CO/BTN/SB, `bb-defend/BB/<OPENER>` for
      HERO = BB. One tap on the opener chip opens that chart.
  (c) "Someone opened and someone called" → squeeze (HERO ∈ CO, BTN, SB, BB):
      Opener chips then Caller chips (caller options filtered by hero + opener),
      plus one button "Squeeze <O> open + <C> call · <size>" that opens
      `squeeze/<HERO>/<O>/<C>`.
- Chart `#<spot id>`: the story becomes the chart screen (S3).
Every one of the 85 spots is reachable exactly once in this tree; pending spots
only appear as continuation cards (S3), never in the entry screen.

S3. Chart screen (story inside the hand):
- Breadcrumb `<nav aria-label="Hand story">`, e.g. for `5bet/BTN/CO`:
  `You: BTN` (button → `#story/BTN`) · `CO opens 2.5bb` (plain) ·
  `BTN 3-bets 7.5bb` (button → `3bet/BTN/CO`) · `CO 4-bets 21bb` (plain) ·
  current step `Your decision: 5-bet 46bb` with `aria-current="step"`.
  Prior hero decisions link to their spots: `Your open …` → `open/<HERO>`;
  `Your 3-bet …` → `3bet/<HERO>/<O>` or `bb-defend/BB/<O>`; `Your 4-bet …` →
  `4bet/<HERO>/<X>`. A "Start over" link goes to `#start`.
- Narrative title = spot title (h2), then the existing history line + decision
  line, the chart PNG with zoom controls (unchanged from v2), and legend.
- "What happens next" (`<h3>`) continuation cards (buttons; pending children are
  disabled cards with a "Pending screenshot" tag):
  - family `open`: one card per ready/pending `4bet/<HERO>/<X>` child:
    "If <X> 3-bets <size> → your 4-bet range"; `<size>` is the 3-bets step in
    the child's `history`.
  - family `4bet`: one card per ready/pending `6bet/<HERO>/<X>` child:
    "If <X> 5-bets <size> → your 6-bet jam" (size from the child's history).
  - family `3bet` or `bb-defend`: the `5bet/<HERO>/<O>` child (same rival O):
    "If <O> 4-bets <size> → your 5-bet range" (size from the child's history).
  - family `5bet`: no children; end note "After your 5-bet, the next chart is your
    response to a 6-bet jam. That chart is not in this set yet."
  - family `6bet`: end note "6-bet jam is all-in. This is the end of the chart set."
  - family `squeeze`: end note "After your squeeze, the next chart faces the
    opener's 4-bet. That chart is not in this set yet."
  (End notes are plain sentences with no em dash; do not hide punctuation from the
  detector with char-code tricks — write the copy the reader sees.)
- Pager: previous/next among ready spots of the same family AND same hero group
  (data order), wrapping; counter "n / m"; hidden/disabled when the group has
  one spot. Swipe (only at Fit zoom), `[`/`]`, ArrowLeft/ArrowRight do the same.
  A spot change resets zoom to Fit.

S4. Landing and entry screens use the same design system (dark tokens, chips,
buttons, hairlines, focus rings, 44px targets); headings: site h1 in header,
screen h2, section h3 ("What happened before your turn?", "What happens next").
`aria-live` announces the current screen/spot on change. At 390 px the story bar
wraps cleanly (no orphaned separator mark at the start of a line; spacing-based
separators) and "Start over" sits at the end of the story bar, right-aligned when
it fits and right-aligned on its own row when it wraps.

S5. Unchanged from v2 (must keep working):
- Original PNGs only with zoom Fit / 2× / 3× (+/−/Reset buttons, double-tap
  toggling Fit↔2×, native pinch allowed), image error state with Retry.
- All spots `<dialog>` with search over the 85 spots grouped by family; ready
  rows open the chart; pending rows disabled with "Pending".
- Header ("Preflop charts", sub line, All spots button), footer
  "GTO Wizard charts · 6-max 100bb" with the `v1/` link (no version tag).
- Hash routing with `history.replaceState` + `hashchange`/`popstate`; `#start`,
  `#story/<SEAT>` and `#<spot id>` are valid deep links; unknown hash → `#start`.
- Keyboard `/` opens All spots, Escape closes it; English copy; dark-only;
  mobile-first at 390/768/1440; unslop-anything detector 0 findings.

S6. Removed: the family tab strip and the global You/rival chip rows on the
chart screen (replaced by the story: breadcrumb + entry chapters + continuation
cards). `web2/src/data/charts.json` and `web2/public/charts/**` are unchanged;
no Python data rebuild needed.

S7. Tests and docs:
- `tests/test_web2_contract.py` updated for the v3 built DOM / client contract
  (landing with 6 seat buttons, no family-tab chips, dialog 85 rows + 9 pending,
  client hook keys for `#story/`, breadcrumb, continuation cards, pager,
  zoom, etc.).
- New `tests/test_story_tree.py` (unittest, Python) asserting from
  `web2/src/data/charts.json`: 85 spots; every non-root spot has the parent
  required by S2/S3 (open→4bet, 4bet→6bet, 3bet/bb-defend→5bet, squeeze root,
  pending spots included); the continuation children of representative spots
  (`open/HJ` → 4 children, `3bet/HJ/UTG` → `5bet/HJ/UTG`, `bb-defend/BB/CO` →
  pending `5bet/BB/CO`, `4bet/UTG/HJ` → `6bet/UTG/HJ`, `squeeze/BB/UTG/HJ` →
  none); pager groups = (family, hero) ready spots; breadcrumb link targets for
  representative spots (`5bet/BTN/CO`, `6bet/UTG/HJ`, `4bet/UTG/HJ`);
  entry-screen chapters per seat (open heroes, opener seats, squeeze pair sets).
- All tests green with `python3 -m unittest discover -s tests -v`;
  `cd web2 && pnpm build` exit 0; detector 0 findings.
- `README.md` v2 section updated to describe the story navigation and the three
  hashes; build/publish flow untouched.

## Tasks

| ID | Spec | Route | Status |
| --- | --- | --- | --- |
| T1 | S1 S2 S3 S4 S5 S6 S7 | writer: `web2/src/pages/`, `web2/src/styles/`, `web2/src/scripts/`, `tests/test_web2_contract.py`, `tests/test_story_tree.py`, `README.md` | done — RED on v2 build then green: 48 tests OK, build OK, detector 0 findings |
| T2 | S1-S7 | verify: tests, build, detector, browser 390/486/768/1440, independent verifier | done — verifier round 1: S1-S7 all pass; behavioral probe added as `tests/story_nav_behavior.mjs` |

## Log

L1. User: "mmmmm, masomenos, me gustaria mas que vaya contando una historia, y que se vayan abriendo los arboles.

por ejemplo selecciono mi posicion, 

Contra quien estoy jugando, luego me hace 3bet, que rangos hago call,etc. 

me entiendes? como podemos plantear esto? aun no lo hagas solo dime si vas entendiendo y hazme una propuesta"

L2. Proposal shown (gentle-ui diagram `story-v3-propuesta`): the hand as chapters;
seat → what happened before you → chart of your decision → "What happens next"
cards opening the next branch; breadcrumb playable; 85 spots map once to the tree;
9 pending charts appear as Pending cards. User accepted: "okey lo metamos asi."
→ decisions: story is the primary navigation (no "Explore" toggle); pending
branches shown as Pending cards; implemented directly on `web2/` (no separate
mockup round).

L3. Data check: charts.json already carries everything the story needs (history
steps with sizes, hero, rivals, family, title, decision, status). Tree parents
exist for every non-root spot: 4bet→open (5 ready), 6bet→4bet (15 ready),
5bet→3bet (H≠BB) or bb-defend (H=BB) (all parents ready), squeeze→root.
Pending spots always hang from a ready parent, so they surface as Pending
continuation cards.

L4. Parent browser check (localhost:4322, 486 px panel + chromium 390/768/1440):
landing (#start, 6 seats) → #story/HJ (chapters) → open/HJ (4 continuation cards
with 3-bet sizes 7.5/7.5/10/11, pager hidden) → 4bet/HJ/CO (breadcrumb with
linked "HJ opens 2.5bb", one card "If CO 5-bets 43bb → your 6-bet jam", pager
2/4 via ]/ArrowRight/[) → 6bet/HJ/BTN (4-step breadcrumb, end note, no cards);
breadcrumb links back; #story/BB → bb-defend/BB/CO pending card "If CO 4-bets 25bb
→ your 5-bet range · Pending screenshot"; BB squeeze selector (opener HJ filters
caller chips) → squeeze/BB/HJ/CO + end note; #story/BTN 3 chapters; deep links
#bb-defend/BB/CO and #5bet/BTN/CO load with history breadcrumb; unknown hash →
#start; All spots dialog (search jump, 85 rows) works; zoom resets on spot
change; swipe at fit works; hashchange sync works. Polish notes for T1: end notes
were rendered via String.fromCharCode(0x2014) to dodge the detector (not
accepted — use plain copy), story-bar separator dot can wrap alone at 486 px and
"Start over" wraps as an orphan row at 390 px, footer still shows "· v2".

L5. Polish round (T1 continuation): end notes now plain literal sentences (no
char-code punctuation; contract asserts the exact strings), breadcrumb uses
spacing without dot separators (no orphan marks), "Start over" is right-aligned at
the end of the story bar at 390 and 486, footer reads "GTO Wizard charts · 6-max
100bb" + v1 link. Parent re-checked in browser: footer text, 5-bet end note
literal, story bar items wrap without orphan dots, Start over right-aligned,
pager next → #5bet/BTN/UTG; chromium 390 chart screenshot shows story bar, chart
with legend (4 items) and pager 1/4, "What happens next" card "If CO 5-bets 43bb →
your 6-bet jam", footer without version tag. Suite: 48 tests OK; detector 0
findings; node --check OK.

L6. Independent verifier (round 1): S1-S7 all PASS, 0 blocking defects, one
non-blocking advisory (setting `location.hash = ''` at runtime renders the landing
without rewriting the URL; initial empty load, `#start`, unknown and pending
hashes normalize to `#start`). Its independent DOM harness ran 23 checks across
all 76 ready spots, 6 seats, pending cards, dialog, zoom, swipe and hash sync
(PASS). Its behavioral probe was added to the repo as `tests/story_nav_behavior.mjs`
plus `tests/test_story_nav_behavior.py` wrapper (node probe from repo root;
skipped when node is missing) and documented in README; full suite now 49 tests
OK. Commit slices for v3: b636efb (nav rewrite + contract/story-tree tests +
README, ~1100 authored lines — one coherent behavior unit) and the tests/docs
follow-up commit.
