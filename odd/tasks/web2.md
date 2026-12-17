# Web app v2: GTO Wizard charts (web2)

Mobile-first study app for the GTO Wizard 6-max 100bb chart screenshots in
`gtoW-ranges/` (76 charts, 7 families, 9 spots pending). It replaces the PlusEV app as
the published site root while v1 stays published at `/v1/`.

## Specs

S1. User request, verbatim: "perfecto pa.
Ahora quiero armar una version 2.0 de la web que tenemos! pero con estas nuevas tablas y que sea mas UI UX utilizando la skill https://github.com/erkamyaman/unslop-anything.git  y ademas /skill:design-taste-frontend esta que esta instalada.

quiero que sea comodo para ir a cualquier tabla rapidamente, poder encontrar la situiacion rapido para estudiar!.  que me recomiendas? debe verse bien en mobile"

S2. Chart source: the 76 GTO Wizard PNGs in `gtoW-ranges/` — open-raise 5,
defensa-BB-vs-open-raise 5, 3BET 10, 4BET 15, 5BET 11, 6BET 10, SQUEEZE 20
(`SQUEEZE/CO-SQUEEZE.png` is CO squeezing vs UTG open + HJ call). The full tree has
85 spots; the 9 pending ones are 5BET: BB vs CO, SB vs BTN, BB vs BTN, BB vs SB; 6BET:
CO vs SB, CO vs BB, BTN vs SB, BTN vs BB, SB vs BB. Sizings come from
`gtoW-ranges/SIZINGS DE BETS.md`.

S3. Presentation (answer: "Sólo PNG original con zoom"): each chart is the original
PNG shown as-is — no re-rendered data grid, no invented percentages. Zoom and pan are
available (controls, double-tap, pinch).

S4. Location (answer: "Carpeta nueva web2/"): new Astro app under `web2/`. `web/` (v1)
is untouched.

S5. Publishing (answer: "Publicar en GitHub Pages"): the deploy workflow builds web2
as the site root and keeps the PlusEV v1 app at `/v1/`. The chart PNGs and the
generated data ship in the repo under `web2/public/charts/` and
`web2/src/data/charts.json`; `gtoW-ranges/` stays the untracked working folder.

S6. Language (answer: "Inglés"): English interface.

S7. Fast navigation:
- Family tabs in hand order: Open · BB vs open · 3-bet · 4-bet · 5-bet · 6-bet jam ·
  Squeeze.
- Seat controls: "You" plus the rival(s) (squeeze: "Opener" and "Caller"); only ready
  spots are offered; any selection resolves to exactly one chart.
- "All spots" dialog: all 85 spots grouped by family with a search field; ready rows
  open the chart, pending rows read "Pending" and are disabled.
- Prev/Next inside the current family (buttons, `[`/`]`, ArrowLeft/ArrowRight, swipe),
  with a position counter; wraps around.
- URL hash deep link = spot id (`#5bet/BTN/CO`); reload and back/forward restore it.
- `/` opens the all-spots dialog; Escape closes it.
- Chart screen shows title, action-history breadcrumb with sizes, and the family legend.

S8. Mobile-first: clean at 390 px (single column, targets ≥ 44 px, nothing
hover-only, page zoom never disabled, safe-area insets), also clean at 768 and 1440.

S9. Design quality: follow the two skills the user named.
- unslop-anything (`/tmp/poker-skills-unslop/SKILL.md`, web guides in
  `/tmp/poker-skills-unslop/reference/web.md` and `tells.md`; detector
  `node /tmp/poker-skills-unslop/scripts/detect.js web2/src --platform web`): real
  buttons and links, visible focus rings, loading/error/empty states everywhere, no
  div-buttons, no emoji icons, no hover-only controls, no cards-in-cards, no invented
  stats, plain copy. Zero detector findings on `web2/src`.
- design-taste-frontend (`/home/luis/.agents/skills/design-taste-frontend/SKILL.md`):
  take its craft rules for an app (one type/space/colour system, equal content edges,
  no caption under an image, plain copy, hover/press micro-states, verify in a real
  browser). Its landing-page rules (hero sections, photographs, dealt moments) do not
  apply — this is a study tool, not a marketing site.
- Dark-only palette built around the chart colours so chrome and PNGs are one system.

S10. Data integrity: `scripts/build_gto_web2_data.py` writes
`web2/src/data/charts.json` and copies every chart PNG to
`web2/public/charts/<id>.png` byte-identically (sha256-verified in
`tests/test_gto_web2_data.py`).

## Data contract

`web2/src/data/charts.json`:

```json
{
  "meta": { "format": "6-max cash · 100bb", "source": "GTO Wizard", "charts": 76, "spots": 85, "pending": 9 },
  "families": [
    {
      "id": "5bet",
      "label": "5-bet",
      "action": "5-bet",
      "legend": [
        { "key": "raise", "label": "5-bet", "color": "#f03c3c" },
        { "key": "call", "label": "Call", "color": "#5ab966" },
        { "key": "fold", "label": "Fold", "color": "#3d7cb8" },
        { "key": "void", "label": "Never 3-bet", "color": "#1e1e1e" }
      ],
      "rivalLabels": ["vs"]
    }
  ],
  "spots": [
    {
      "id": "5bet/BTN/CO",
      "family": "5bet",
      "hero": "BTN",
      "rivals": ["CO"],
      "title": "BTN 5-bet vs CO 4-bet · 46bb",
      "sizing": "46bb",
      "history": [
        { "seat": "CO", "action": "opens", "size": "2.5bb", "hero": false },
        { "seat": "BTN", "action": "3-bets", "size": "7.5bb", "hero": true },
        { "seat": "CO", "action": "4-bets", "size": "21bb", "hero": false }
      ],
      "decision": { "label": "5-bet", "size": "46bb" },
      "image": "charts/5bet/BTN/CO.png",
      "width": 1577,
      "height": 1087,
      "status": "ready"
    }
  ]
}
```

Rules:
- Spot id = `family/hero/rival...` joined with `/`; pending spots have `"image": null,
  "width": null, "height": null, "status": "pending"`.
- Image path = `charts/<id>.png` (stored at `web2/public/charts/<id>.png`).
- Seats in display order: UTG, HJ, CO, BTN, SB, BB.
- Family definitions (order matters):

| id | label (tab) | legend raise label | legend extras | rivalLabels | sizing rule |
|---|---|---|---|---|---|
| open | Open | Open raise | — (fold only) | [] | 2.5bb, SB 3.5bb |
| bb-defend | BB vs open | 3-bet | Call, Fold | ["vs"] | 3-bet 11bb (hero BB) |
| 3bet | 3-bet | 3-bet | Call, Fold | ["vs"] | hero HJ/CO/BTN 7.5bb, SB 10bb |
| 4bet | 4-bet | 4-bet | Call, Fold, "Never opened" | ["vs"] | rival SB 23bb, BB 25bb, else 21bb |
| 5bet | 5-bet | 5-bet | Call, Fold, "Never 3-bet" | ["vs"] | hero HJ 40bb, CO 43bb, BTN 46bb, SB 48.5bb, BB 53.5bb |
| 6bet | 6-bet jam | 6-bet jam | Call, Fold, "Never 4-bet" | ["vs"] | all-in |
| squeeze | Squeeze | Squeeze | Call, Fold | ["Opener", "Caller"] | hero CO/BTN 10.5bb, SB 13bb, BB 14bb |

- Legend colors: raise `#f03c3c`, call `#5ab966`, fold `#3d7cb8`, void `#1e1e1e`.
  `open` legend has Raise + Fold; all other families have Call + Fold; 4bet/5bet/6bet
  add the void entry; bb-defend/3bet/squeeze have no void entry.
- Decision labels = legend raise label; decision size = sizing (`all-in` for 6bet).
- History (prior actions, oldest first, `hero: true` on the hero's own steps):
  - open: `[]`
  - bb-defend: `<opener> opens <open size>` (2.5bb, SB 3.5bb)
  - 3bet: `<opener> opens <open size>`
  - 4bet: `<hero> opens <open size>`, `<rival> 3-bets <3-bet size by rival>`
    (7.5bb; SB 10bb; BB 11bb)
  - 5bet: `<rival> opens <open size>`, `<hero> 3-bets <3-bet size by hero>`,
    `<rival> 4-bets <4-bet size by hero seat>` (SB 23bb, BB 25bb, else 21bb)
  - 6bet: `<hero> opens <open size>`, `<rival> 3-bets <3-bet size by rival>`,
    `<hero> 4-bets <4-bet size by rival seat>`, `<rival> 5-bets <5-bet size by rival seat>`
  - squeeze: `<opener> opens <open size>`, `<caller> calls <open size>`
  Verb forms: `opens`, `3-bets`, `4-bets`, `5-bets`, `calls`.
- Title formats:
  - open: `UTG open raise · 2.5bb`
  - bb-defend: `BB vs UTG open · 3-bet 11bb`
  - 3bet: `HJ 3-bet vs UTG open · 7.5bb`
  - 4bet: `UTG 4-bet vs HJ 3-bet · 21bb`
  - 5bet: `BTN 5-bet vs CO 4-bet · 46bb`
  - 6bet: `UTG 6-bet jam vs HJ 5-bet · all-in`
  - squeeze: `BB squeeze vs UTG open + HJ call · 14bb`
- Valid spots per family (derive from these rules):
  - open: hero ∈ UTG, HJ, CO, BTN, SB.
  - bb-defend: hero BB; opener ∈ UTG, HJ, CO, BTN, SB.
  - 3bet: (opener, hero) with opener before hero, hero ∈ {HJ, CO, BTN, SB}: 10 spots.
  - 4bet: (hero opener, rival 3-better) with rival after hero: 15 spots (UTG 5, HJ 4, CO 3, BTN 2, SB 1).
  - 5bet: same 15 pairs as 4bet, roles swapped (rival = opener, hero = 3-better).
  - 6bet: same 15 pairs as 4bet (hero = opener, rival = 3-better).
  - squeeze: 2 rivals `[opener, caller]` ordered, both before hero, hero ∈ {CO, BTN, SB, BB}: 20 spots.
- Output ordering: spots grouped by family in the order above, then hero order
  (seat order), then rival order. This is the Prev/Next order.

## web2 app contract

```
web2/
  package.json            name "preflop-charts-v2", scripts: dev / build / preview, dep astro ^7.4.12, type module
  pnpm-lock.yaml          generated by pnpm install, committed
  astro.config.mjs        static output, inlineStylesheets always, server port 4322, no base path (relative asset URLs)
  tsconfig.json
  public/charts/**.png    generated by scripts/build_gto_web2_data.py
  src/data/charts.json    generated by scripts/build_gto_web2_data.py
  src/pages/index.astro   markup + inline payload + inline client script (import ?raw like web/) + css import
  src/styles/app.css
  src/scripts/app.js
```

- All asset references are relative (`charts/...`) so the page works at `/`, at
  `/preflop-charts/` and from `file://`? At minimum under any directory prefix.
- Build output `web2/dist/` = static site (index.html + charts/**).

### Screen (mobile 390 → desktop 1440, dark only)

1. Header: "Preflop charts" (h1), small sub line "6-max cash · 100bb · GTO Wizard
   charts", and an "All spots" button (opens the dialog). No hero section.
2. Family tabs row: 7 chips in hand order (S7); horizontal scroll on narrow screens,
   no visible scrollbar, active chip filled.
3. Seat controls: "You" row (hidden when the family has one hero only), then rival
   rows labelled from `rivalLabels` (squeeze: Opener, Caller); chip rows wrap.
   Options are computed from ready spots only.
4. Chart panel:
   - h2 title = spot title.
   - history breadcrumb (`ol`): e.g. "CO opens 2.5bb · BTN 3-bets 7.5bb · CO 4-bets
     21bb" — hero steps visually marked; plus a final "Your decision: 5-bet 46bb"
     line (or the decision shown clearly in the legend block).
   - chart viewport: the PNG (`<img>` with width/height attrs, alt text
     "… range chart"); background dark surface matching the PNG; `overflow:auto`
     with `max-height` about 70vh; zoom levels Fit (100% width), 2×, 3× via − / +
     buttons and a Fit reset, plus double-tap/double-click toggling Fit ↔ 2×; native
     pinch zoom stays enabled (never disable viewport scaling).
   - image error state: visible message "This chart image didn't load." with a Retry
     button (no dead UI).
   - legend list from the family legend (colored swatch + label; the void swatch gets a
     1px outline so it reads on the dark surface).
   - Prev / Next row: two buttons (≥44px tall) + "3 / 15" counter; buttons wrap around.
5. Footer: "GTO Wizard charts · 6-max 100bb · v2" + link "PlusEV v1" → `../v1/`.
6. "All spots" dialog (`<dialog>`): search input (`type="search"`, placeholder
   `Search spots — try "BTN 5"`), grouped list of all 85 spots by family (family
   heading + rows). Ready row = full-width button with spot title + sizing; pending
   row = disabled button with a "Pending" tag. Clicking a ready row selects the spot
   and closes. Empty search result message "No spots match …". Mobile: full-screen
   sheet; desktop: centered dialog max-height with internal scroll.
7. Side ssr/meta: `<title>Preflop charts — GTO Wizard 6-max 100bb</title>` updated per
   spot? Keep title static; add `aria-live="polite"` sr-only line announcing the
   selected spot title on change.

### Interaction

- State = current spot id. Selection from tabs/chips resolves to the first matching
  ready spot (keep as much of the previous selection as valid: family → hero → rivals).
- Initial: `location.hash` (e.g. `#5bet/BTN/CO`) if it is a ready spot, else the first
  ready spot (`open/UTG`). Selection updates the hash with `history.replaceState`;
  `hashchange`/`popstate` re-syncs. Back/forward must show the previous spot.
- Prev/Next = previous/next ready spot in the family's spot order, wrapping.
- Keyboard (desktop): `[` / ArrowLeft = prev, `]` / ArrowRight = next, `/` = open
  All spots dialog (and focus search), Escape = close dialog (native). Ignore when
  typing inside an input.
- Swipe on the chart viewport (touch/pointer, horizontal ≥ 60px and mostly horizontal)
  = prev/next; disabled while zoomed (drag pans instead).
- Zoom state resets to Fit when the spot changes.
- Tabs/chips are `<button aria-pressed>`; zoom buttons have accessible names and
  disabled states at bounds; the chart `<img>` has real alt text; focus-visible ring
  on every control.

### Design tokens (dark, one system)

```
--bg #101113; --surface #181a1e; --line #262a31; --ink #ecedef; --ink-2 #a2a9b4;
--raise #f03c3c; --call #5ab966; --fold #3d7cb8; --void #1e1e1e; --focus #f5f5f5;
radius 10px; system-ui font stack; spacing scale 4/8/12/16/24/32; content max-width 880px
```

- Text contrast ≥ 4.5:1 for all text on its background; touch targets ≥ 44px.
- One surface per region: no bordered card inside a bordered card; rows separated by
  hairlines. No emoji as icons; chevrons are inline SVG or text characters.
- `prefers-reduced-motion` respected for the few transitions.

## Deploy contract (S5)

`.github/workflows/deploy.yml`:
- Install + build v1 (`web/`, scraping steps unchanged) → `web/dist`.
- Install + build web2 (`web2/pnpm install --frozen-lockfile`, `pnpm build`) → `web2/dist`.
- Assemble `_site/`: root = `web2/dist`, and `_site/v1/` = `web/dist`; upload `_site`.
- Node cache-dependency-path covers both lockfiles; pnpm version stays 12.

README documents the v2 pipeline and layout; `.gitignore` adds `web2/dist/`,
`web2/node_modules/`, `web2/.astro/` (generated data and charts stay tracked).

## Tasks

| ID | Spec | Route | Status |
| --- | --- | --- | --- |
| T1 | S2 S10 | writer: `scripts/build_gto_web2_data.py`, `tests/test_gto_web2_data.py`, generated `web2/src/data/charts.json` + `web2/public/charts/` | done — 76 charts / 85 spots / 9 pending; 8 new tests; sha256 verified |
| T2 | S3 S6 S7 S8 S9 | writer: `web2/` Astro app (page, css, client js, lockfile) | done — build OK, detector 0 findings, browser flows verified at 390/768/1440 |
| T3 | S5 | writer: `.github/workflows/deploy.yml`, `README.md`, `.gitignore` | done — workflow builds v2 root + v1 at `v1/`; simulated assemble served both |
| T4 | S1 S2 S3 S4 S5 S6 S7 S8 S9 S10 | verify: tests + build + browser 390/768/1440 + unslop detector + independent verifier | done — 3 verifier rounds: S1-S10 all PASS, 39 tests OK, detector 0 findings, live site confirmed |

## Log

L1. User: "perfecto pa.
Ahora quiero armar una version 2.0 de la web que tenemos! pero con estas nuevas tablas y que sea mas UI UX utilizando la skill https://github.com/erkamyaman/unslop-anything.git  y ademas /skill:design-taste-frontend esta que esta instalada.

quiero que sea comodo para ir a cualquier tabla rapidamente, poder encontrar la situiacion rapido para estudiar!.  que me recomiendas? debe verse bien en mobile"

L2. Assistant recommendation accepted with answers: "Sólo PNG original con zoom" · "Carpeta nueva web2/ (recomendado)" · "Publicar en GitHub Pages" · "Inglés".

L3. Chart facts measured on the collection: PNGs are 13×13 grids with flat colours —
blue (61,124,184) fold, green (90,185,102) call, red (240,60,60) raise, dark
(30,30,30) "not in previous range" in 4bet/5bet/6bet images only, whose cells also use
grey labels; other families use (18,18,18) only as grout lines (≈2% of pixels).
3BET PNGs contain green (call) too, so their legend is 3-bet / Call / Fold.
76 ready charts, 85 spots, 9 pending.

L4. Source quirk: `gtoW-ranges/SQUEEZE/CO-SQUEEZE.png` sits at the SQUEEZE root
(single CO spot: CO vs UTG open + HJ call); the indexer maps it without moving the
file. `gtoW-ranges/` stays untracked; the indexer copies normalized PNGs into
`web2/public/charts/` (tracked) together with the generated JSON (tracked), so CI
needs no Python for v2.

L5. Deploy decision: web2 becomes the Pages root and the existing PlusEV build moves to
`/v1/` in the same artifact, so nothing published is lost; all links/assets in web2 are
relative so the site works at `/` and under `/preflop-charts/`.

L6. Implementation (branch `feat/web2-gto-charts`): 3 commits — 1580b74 data pipeline +
feature doc; fe19cd6 web2 app; ef481a2 deploy workflow + README + .gitignore. Generated
artifacts (`web2/src/data/charts.json` 3042 lines, 76 PNGs, lockfile) dominate the line
count; the authored logic is ~1500 lines across indexer, tests, CSS and client JS.

L7. Verification round 1 (parent browser at localhost:4322, 486 px panel: families,
seat chips, prev/next wrap, keyboard `/ [ ] ArrowLeft/Right`, dialog search +
9 disabled pending rows, deep link `#5bet/BTN/CO`, hashchange + back, unknown hash
fallback, zoom Fit/2×/3× + double-click, swipe and no swipe while zoomed, image error +
retry; chromium screenshots at 390/768/1440; `python3 -m unittest discover -s tests`
34 OK; unslop detector `findings: []`). Independent verifier verdicts S1-S10: all PASS
except S5 PARTIAL — blocker B1: footer link `../v1/` resolved to `/v1/` (404) under the
Pages prefix `/preflop-charts/`; advisory A1: seat chip options were the family-wide
union (5-bet with You=BB still offered pending rival CO).

L8. Fixes for B1 + A1: footer href now relative `v1/`; hero/rival chip options computed
from ready spots consistent with the other current coordinates (5-bet You=BB offers only
UTG, HJ); focus restored after row rebuild; README wording aligned; durable regression
suite `tests/test_web2_contract.py` (4 tests: workflow/gitignore, built DOM, client
contract, footer URL via urljoin). Re-checked in browser and full suite 38 tests OK,
detector 0 findings.

L9. Verification round 3 (independent verifier): S5 PASS (B1 fixed); S7 PARTIAL — new
blocker B2: rows were hidden by the FILTERED options count, so `You` vanished on
4-bet/6-bet and rival rows vanished on initial 3-bet/5-bet/squeeze (some controls
collapsed to one option after the A1 filter). Fix: `You` row is driven by the family-wide
ready hero union (hidden only when the family has one hero, i.e. bb-defend); every rival
slot renders whenever the family has that `rivalLabels` entry, single-option chips
included; rival chips are constrained by current hero (and caller by opener for squeeze)
while hero chips stay family-wide, and every chip click resolves to a ready spot (static
exhaustive probe: 604 checks, 0 problems; parent browser check at 486 px confirmed
4bet/UTG/HJ → You×5 + vs×5, hero CO → `4bet/CO/BTN`, rival BB → `4bet/CO/BB` 25bb,
5bet You=BB → vs UTG,HJ, 3bet vs single UTG chip rendered, bb-defend You hidden, squeeze
triple rows and opener BTN resetting caller to SB). Added static regression guard in
`tests/test_web2_contract.py` (5 contract tests; full suite 39 tests OK; detector 0
findings).

L10. Publication: merged fast-forward into `main` and pushed (889fa78) → GitHub Pages run
50171169693: build + deploy green (v1 build, web2 build, assemble, deploy). Live check:
`https://luis-lanza.github.io/preflop-charts/` 200 with title "Preflop charts — GTO Wizard
6-max 100bb", footer `href="v1/"`, `/charts/5bet/BTN/CO.png` 200 (239536 bytes);
`/v1/` 200 with the PlusEV v1 page (252180 bytes). Feature closed: S1-S10 verified,
no open defects; 9 pending 5BET/6BET charts remain in `gtoW-ranges/` for a later batch.
