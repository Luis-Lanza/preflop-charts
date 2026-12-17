# Preflop charts

Two consumers of the same data, from the [PlusEV preflop chart library](https://plusev.poker/charts/):
6-max cash, 100 big blinds, 114 spots across 8 families.

* **Live site** — https://luis-lanza.github.io/preflop-charts/
* **`web2/`** — Preflop charts v2: the GTO Wizard 6-max 100bb chart screenshots
  (76 charts, 7 families) as a mobile-first Astro study app. Published at the site
  root; the PlusEV v1 app stays published under `v1/`.
* **`web/`** — interactive Astro page (v1): pick your seat, pick the spot, see the chart,
  hover a hand for its exact mix. Builds to one self-contained `index.html`.
* **`build/plusev-preflop-charts-6max-100bb.pdf`** — printable A4 PDF, 24 pages.

After deploy the site root serves GTO Wizard charts v2 (`web2/dist`) and `v1/`
serves the PlusEV v1 app (`web/dist`), so v1 is served at `/v1/` under the site
(`/preflop-charts/v1/` on GitHub Pages, `/v1/` at the site root).

## Build

```bash
python3 scripts/scrape.py        # 8 source pages -> data/charts.json  (add --refresh to re-download)
python3 scripts/build_pdf.py     # data/charts.json -> build/*.html -> PDF via headless chromium
python3 scripts/verify_pdf.py    # page count + every chart present on its page

python3 scripts/build_web_data.py   # data/charts.json -> web/src/data/charts.json
cd web && pnpm install && pnpm dev  # http://localhost:4321
cd web && pnpm build                # -> web/dist/index.html (single file, opens from disk)

python3 scripts/build_gto_web2_data.py  # gtoW-ranges/ -> web2 index + PNG copies
cd web2 && pnpm install && pnpm dev     # http://localhost:4322
cd web2 && pnpm build                   # -> web2/dist/
node tests/story_nav_behavior.mjs       # behavioral probe for web2 story navigation (also run by unittest)
```

`python3 -m unittest discover -s tests -v` covers the scraped data, the web payload
and the built page.

Requires `chromium` on `PATH`; `--html-only` stops before rendering.

## Layout

* A4 portrait, 2 columns x 3 rows per page, one family per page run.
* Cells keep the source colours: fold `#255BAB`, call `#25AB32`, raise `#AB2525`,
  all-in `#91210E`, not-in-range `#1F1E1E`.
* A cell split between two colours is a mixed frequency; the left colour covers
  the left share of the cell. No percentages are printed inside cells.
* Each chart carries its own legend and the published stat (share of hands, sizing).

## Data

The datasets (`data/charts.json`, `web/src/data/charts.json`) are generated, not
committed: `scripts/scrape.py` then `scripts/build_web_data.py` rebuild them from
the live site. CI runs both before `pnpm build`, so the published page always comes
from the current source.

`data/charts.json` is parsed from the static HTML: every cell carries its exact
fractions in `data-tip` and its colour, or colour split, in `style`. Cards the
previous player never holds are marked `out_of_range` ("Not in range") instead of
being read as folds. Raw HTML is cached under `data/raw/` for offline rebuilds.

Source pages publish **114** charts; the site's own index page claims 117. The
`facing-a-4-bet-all-in` family has 9 charts on its page, not the 12 the index
lists. The PDF follows the published pages.

## Files

```
scripts/scrape.py         source HTML -> data/charts.json
scripts/build_pdf.py      data/charts.json -> build/preflop-charts.html -> PDF
scripts/verify_pdf.py     PDF vs data: pages, chart titles, A4
scripts/build_web_data.py data/charts.json -> web payload (hero + spot -> one chart)
scripts/build_gto_web2_data.py gtoW-ranges/ -> web2 charts.json + PNG copies
web/                      Astro app v1: index.astro markup, scripts/app.js client
web2/                     Astro app v2: GTO Wizard chart study app (mobile-first)
tests/                    data integrity, web payload, built page
odd/tasks/                feature specs and task logs
```

## Web app

* Three-step cascade: your seat, then who is in the hand (nobody, one rival split
  into "acts before/after you", or two earlier players), then the 2-3 situations
  that selection unlocks. Only the big blind has no "nobody" spot: it never opens.
* Two rivals (cold 4-bet / squeeze) appear as an extra pair of rows: who opened,
  then the third player. Those spots exist only where two seats act before you.
* The breadcrumb spells the action history with the sizes taken from the data.
* Hover or tap a cell for its exact fractions; the copy button emits the range as text.
* Keys: `1`-`6` pick a seat, `[` and `]` cycle situations, `t` toggles the
  two-rival mode. The URL hash mirrors the
  selection (`#btn/facing-a-raise-btn-vs-co-open`), so a spot can be reloaded or shared.
* `web/src/scripts/app.js` is inlined at build time, so `web/dist/index.html` is a
  single file you can open with `file://` — no server needed.

## Web app v2

* Story navigation (v3): the landing screen (`#start`) asks "Where are you sitting?"
  with six seat buttons (UTG HJ CO BTN SB BB). Picking a seat opens its entry
  chapters (`#story/<SEAT>`): "Everyone folded to you" (open), "Someone opened
  before you" (3-bet or BB defend chips), and "Someone opened and someone
  called" (opener + caller chips and a squeeze button).
* Each chart (`#<spot id>`, e.g. `#5bet/BTN/CO`) shows a playable breadcrumb
  (`You: BTN` links back to `#story/BTN`; prior hero decisions link to their
  spots), the spot title, action history, decision, the PNG with zoom and legend.
* "What happens next" cards open the ready child charts for the next branch;
  pending children stay visible as disabled "Pending screenshot" cards. End
  notes close the 5-bet, 6-bet and squeeze branches.
* Prev/Next cycles ready spots in the same family and hero group (buttons,
  `[`/`]`, ArrowLeft/ArrowRight, swipe only at Fit zoom) with a position counter,
  wrapping around; a spot change resets zoom to Fit.
* "All spots" dialog lists all 85 spots grouped by family with a search field;
  ready rows open the chart, pending rows read "Pending" and are disabled. `/`
  opens it and Escape closes it.
* Hashes are `#start` (default and unknown-hash fallback), `#story/BTN` and
  `#5bet/BTN/CO`; selection uses `history.replaceState` and reload/back/forward
  restore the route.
* Charts are the original PNGs shown as-is with Fit / 2x / 3x zoom, double-click
  toggling Fit <-> 2x, and pinch zoom; image errors offer Retry.
* `web2/src/data/charts.json` and `web2/public/charts/` are generated by
  `scripts/build_gto_web2_data.py` and then committed; `gtoW-ranges/` stays untracked.
* `web2/src/scripts/app.js` is inlined at build time and all asset URLs are relative,
  so `web2/dist/` works under any directory prefix; the footer links to the old app
  with the relative `v1/` (served at `/v1/` under the site).
