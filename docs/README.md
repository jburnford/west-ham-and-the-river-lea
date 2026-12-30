# docs — published front end

The redesigned front end for the Channelsea panorama, published by GitHub Pages. The 3D scene, materials, terrain, infrastructure and bridge-movement modules are unchanged from the previous front end, which is preserved at the git tag `docs0-original-frontend`; only the page, styling and interaction layer are new.

## What changed

- The scene fills the first viewport. Title and controls sit over it; page content begins on scroll.
- Six chapters plus a free-exploration step scroll over the pinned scene. Entering a chapter eases the camera to its view instead of cutting.
- A static poster frame (`poster.jpg`) shows immediately, with a progress bar tied to the data downloads, then the live renderer fades in and eases from the poster pose to the opening view.
- A persistent minimap inset (desktop) opens the full location plan. The source notes are an inline section rather than a dialog.
- Self-hosted type: Libre Caslon Text (display and reading) and Archivo (interface labels). Both are under the SIL Open Font Licence; see `fonts/OFL-*.txt`.
- Keyboard walking, WASD, drag-to-look, native dialog, WebGL fallback and the `window.panoramaReview` diagnostic all carry over. When WebGL fails the poster remains as a still.

## Historic maps page

`maps/` is the site's map route: fourteen dated editions (1777–1963) as stacked tile layers with per-layer opacity, a timeline, a swipe comparison of any two editions, the book's GIS (industrial sites, water, docks, railways, boundaries) as overlays, six curated places, and a shareable URL hash. Two sheets are served from `maps/tiles/` and were georeferenced for the site: Chapman and André's 1777 Essex survey (`scripts/georef_sheet.py data/maps/chapman-andre-1777-gcps.json`) and the 1805 Old Series sheet (`scripts/georef_sheet1_1805.py`, control points in `data/maps/os-old-series-sheet1-1805-gcps.json`). `georef_sheet.py` is the general tool: a control-point JSON in, WebP tiles out. The NLS editions stream from the National Library of Scotland's tileset bucket; switch `source` to `local` in `maps/layers.json` and copy chosen layers from `reference/nls-tiles/` into `maps/tiles/` to self-host. The two post-war National Grid layers (`london_1940s` and `os/london_2500` in the bucket, 1947–63) are not in the local archive; they are out of Crown copyright because OS maps are protected for 50 years from the end of the year of publication. The NLS credit line is required wherever the tiles appear. Leaflet 1.9.4 is vendored under `vendor/leaflet/` (BSD-2). Vector provenance: `maps/data/README.md`.

## The landscape about 1810

`1810/` is a separate, lighter world of the same ground, in the same coordinates, built outside this repository from the 1805 Ordnance Survey sheet, Chapman and André (1777), the 1890s river survey, the Victoria County History and the Survey of London. It is copied here as built; do not edit it by hand. Views marked `shared` in `1810/views.json` open the same place as `world/?view=<id>`.

## Quality tiers

Phones and small tablets (coarse pointer and a short screen side under 900 px, or a reported device memory of 4 GB or less) get a lighter build: terrain sampled at half resolution, about a third of the scattered clods and grass, a 1024 px shadow map, a 256 × 192 reflection, no multisampling and a device pixel ratio of 1. Backdrop blur is also dropped on touch devices. Everything else, including every mapped building, is unchanged. Force a tier with `?quality=lite` or `?quality=full`.

In both tiers the static geometry is batched through preallocated typed arrays and the CPU copies are released after upload, which roughly halves the memory held by the page compared with the previous front end.

## Run locally

From the repository root:

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory docs
```

Open http://localhost:4173/.

`docs/data`, `docs/vendor` and `docs/assets` are real copies, as GitHub Pages requires; the generators under `scripts/` continue to write into `docs/data/`.

## Regenerating the poster

`poster.jpg` is a 1920 × 1080 render of the scene at the arrival pose (yaw 194°, pitch −3°, field of view 71°), which is where `app.js` starts before easing to the opening view. Re-render it whenever the scene changes materially.

## Streamed world (`world/`, test page)

`world/` shows the same landscape from pre-built tiles instead of assembling it in the visitor's browser. `scripts/bake_world.sh` opens the scene once with `?export=1`, then `scripts/bake_tiles.mjs` cuts it into 250 m tiles at two levels of detail and 500 m tiles for the distance. `world/stream.js` keeps only the tiles near the reader in memory. Tide and flood drive one water level, and the flood data loads when it is first switched on.

- Rebuild after any change to the scene, its data or its materials: `scripts/bake_world.sh` (about three minutes; run nothing heavy beside it).
- Checks: `scripts/check_world.mjs` (in `npm test`), and `scripts/check_world_recovery.py`, which drops downloads, takes the graphics context away and imitates a crash.
- `?stats` shows memory and drawing cost; `?quality=full|phone|light` forces a tier; `?view=three-mills` opens at a place.

## Where the stories start (`world/starts.js`)

Round markers stand over the 1900 landscape wherever a story begins, at any distance. They keep to their places, so one that is out of view is found by turning. Pressing one opens a card: start the story, carry on from the stop last reached, or go there. The same stories are listed under Explore, and at the top of the home page.

- To add a story, add an entry to `STARTS` in `starts.js` and an `<article class="start" id="start-…">` with the same words to `index.html`; `scripts/check_starts.mjs` compares them. A start whose link is `world/?goods=<id>` opens `goods/<id>.json` at its first stop, whatever its `kind` (`goods` for a factory, `people` for a history). A new `kind` needs an icon in `starts.js` and a tint in `world/world.css` and `home/site.css`.
- How far a reader has got is kept in their own browser (`localStorage`, `story-<id>`). "Show names" turns the markers off as well.

## Following a factory's goods (`goods/`)

A visitor can press "Where did the soap come from?" on a factory's card, or open `world/?goods=knight&stop=century`, and follow what is in its yard: stops in the 1900 world, a chart of where Britain's supply came from year by year, one place at the other end, and the way back.

- `world/goods.js` and `world/goods.css` are fetched only when asked for. They name no factory and no commodity: everything is in `goods/<factory>.json` (stops, places, trails, sources, marked years), with its pictures in `goods/<factory>/`. A new factory needs a data file, pictures and a `goods` entry on its card in `world/cards.json`.
- A stop belongs to a `chapter` and may carry a `picture` (in the panel), a `plate` (one photograph in place of the view), a `map` (one `place`) or a `chart` (yearly figures), never more than one of those three, and `compare` (a few quantities as bars; `to` gives a range). `out: true` on a trail means that the goods left the works. A `plate` may carry a `video` (a YouTube `id`, a `title` and the words of the `button`); nothing is fetched from YouTube until the reader presses it. A story's `scenery` names a module beside `goods.js` whose default export takes the running world and returns something with `dispose()`: `timber-lots.js` stands the sawmill's numbered lots in its yard while that story is open.
- `goods/<factory>/stock.json` is what stood in the yard: stacks of barrels, heaps, lighters and railway trucks, drawn by `world/stock.js` when a visitor comes near. Edit `scripts/build_knight_stock.py`, not the file; `scripts/measure_stock_ground.mjs` finds the height of the ground under each stack. Positions follow the insurance plan; numbers are estimates.
- Every stop says what its evidence covers: `at-works` (a source names the firm), `the-trade` (true of the trade in general), `into-britain` (national figures) or `place-like-this` (one well-recorded place standing for many). Trail links also record `standing` (printed, inferred, unknown) and `applies_to` (this-lot, this-firm, the-trade). A trail that applies to the lot or the firm is drawn as a solid line.
- A history can use the same reader without following any goods. `goods/labour.json` ("How did working people win a council?") has no `trails`, `map` or `chart`. `places_named: true` keeps the ordinary place names up and marks only the place the present stop is about. `table` puts a few names or figures in columns. Its `scopes` are its own: `in-west-ham`, `nearby` and `home`. It is written by `storyboard/site.py` in the author's `west-ham-deep-dives/labour-tour` folder: edit the words in `story.py` there, not in the JSON.
- `reading` makes a stop a list of books and articles, in groups; it comes last and needs no sources. `free` marks what anyone can read online.
- `gaps` in a stop lists what is still to be written. It is not shown to visitors.
- `goods/tallow.json` and `goods/land.json` come from `scripts/build_goods_series.py`, which records the two corrections to the trade figures. A stop's `chart` draws the yearly figures from one to the other of two years; its `map` only shows where a place is.
- Checks: `scripts/check_goods.mjs` (in `npm test`). To preview a small checkout over a full one: `python3 scripts/serve_overlay.py FULL_DOCS`.
