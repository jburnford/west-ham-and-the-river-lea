# Walmsley Plaistow Malt Factory — 14 October 2026

## What changed and why

Branch `silvertown-walmsley`, worktree `/tmp/book_website-walmsley`, based on
`silvertown-anglo` at `f27de25`. Restored that saved branch before continuing
with H B Walmsley and Sons Limited, Goad G150, the next adjoining malt works.
Preview: `http://127.0.0.1:4203/?quality=lite&view=walmsley-overview`.

The original May 1900 G33 TIFF, BL 152183, was retrieved from Wikimedia Commons
and archived under `reference/silvertown-factories-2026-10-10/goad-g33.tiff`.
Its dimensions, checksum and source URL are retained in the registration and
research inventory. The drawing records admission refused. It provides labelled
compartments and a reported shaft height, without independently validating its
internal survey or supplying measured elevations for the other ranges.

Built the northern and southern malt houses, two interpreted kiln roof hoods,
long malt ranges, warehouses, offices/domestic room, engine range, metal-clad
tank-support range, exterior roof tank and two iron gangways. The tank's contents
remain unspecified. Its supporting first storey remains open. No process
machinery is exposed through roofs. Native pixels and authoritative EPSG:27700
traces precede conversion to the common scene frame.

An inherited bug constructed Anglo twice while overwriting its diagnostics.
Removed the second invocation and added a regression assertion requiring a
single construction of each Silvertown factory. No existing factory register
or Thames geometry changed.

## Numbers before and after

| Feature | Before | After |
| --- | ---: | ---: |
| Walmsley source features / building ranges | 0 / 0 | 22 / 17 |
| Reported-height chimneys | 0 | 1 |
| Interpreted kiln hoods | 0 | 2 |
| Iron gangways | 0 | 2 |
| Roof tank / open support storey | 0 / 0 | 1 / 1 |
| Estimated yard surfaces / saved views | 0 / 0 | 2 / 4 |
| Knight / Lyle / Anglo ranges | 36 / 41 / 39 | 36 / 41 / 39 |
| Total native Silvertown building ranges | 116 | 133 |
| Existing district factory ranges / coal vessels | 1,219 / 12 | 1,219 / 12 |
| Anglo renderer invocations | 2 | 1 |

Walmsley's combined traced building area is 2,562.620 m². The 180-foot shaft is
54.864 m. Building eaves, floor spacing, roof pitch, hood/vent dimensions, shaft
width/taper, gangway sections and surface finishes remain explicit estimates.
The raw `1=2` notation is retained rather than asserted to mean two floors.

## Structural diffs

New source files: `silvertown-walmsley-registration.json`,
`silvertown-walmsley-os-controls.geojson`, `silvertown-walmsley-traces.geojson`.
New generated file: `docs/data/silvertown-walmsley.json`, with CRS, origin,
vertical datum/uncertainty, source hashes, evidence, geometry and four cameras.
The common origin remains E538900 N183209, x east and z south in metres.

The shared builder now accepts plan URLs from the source register; existing
Lyle/Anglo builders still produce identical bytes. The new rendering adapter
reuses shared compartments and gangways, adding data-selected kiln hoods and an
open roof tank. No site-specific positions or dimensions live in JavaScript.
`app.js` changes only import, load, diagnostics, menu and layer registration,
and removes the duplicate Anglo invocation (26 lines added, 13 removed).
The manifest fingerprints 58 modules and 242 assets.

Knight, Lyle, Anglo and Thames public JSON compare byte-identically with the
completed Anglo branch. Core terrain, infrastructure, river-system and flood
assets are untouched. The research inventory now marks all four native models
and records G33 as its twenty-seventh source.

## Checks

- Initial restored baseline: 27/28 checks because an ignored OS mosaic was
  absent from the worktree's reference directory. Restored missing reference
  links; the affected drainage check then passed without changing assertions.
- Continuation: **29/29 automated checks passed**. Final targeted source/mesh
  checks also pass after source-overlay and camera corrections.
- Walmsley builder passes `--check` and produces byte-identical output on repeat.
  Lyle and Anglo builders' `--check` modes still pass.
- New check verifies source and scan hashes, all source-to-scene BNG round trips,
  G33 provenance, the imperial chimney conversion, raw storey notation, actual
  finite mesh positions, kiln hoods, unspecified tank contents, open support
  record and single construction of every Silvertown factory.
- The builder verifies source projection, room/neighbour non-overlap and absence
  of factory ranges over mapped Thames water. No geometry threshold was relaxed.
- Registration uses six corners over two earlier OS envelopes: RMS 0.423717 m.
  Two independent long-range checks cover 91.817% and 97.310% of traced area
  within the earlier OS outlines. These support placement, not survey accuracy.
- Changed JavaScript passes ESLint and Prettier. Python modules compile and
  `git diff --check` is clear.
- Main is already an ancestor of the continuation branch.

## Render verdict per camera

Final lite and full reviews pass at revision `4fa2a6b314bd`, with zero console
or page errors and 13 review categories each. Destination navigation, shared
tide offsets and the 390 px viewport pass. All four final views in both modes
and all four matching baseline views were opened for inspection, together with
the OS/source overlay. Baseline revision is `fa77afe66c06`. Artifacts are ignored
under `scenes/silvertown/review/walmsley/`.

| Camera | Verdict |
| --- | --- |
| `walmsley-overview` | Whole works and complete chimney fit; adjacent Anglo supplies context. |
| `walmsley-malthouses` | Four-storey malt house, two hoods and lower ranges remain distinct; hood louvres visible in full quality. |
| `walmsley-yard` | Long ranges and open yard remain separate; southern gangway is visible. |
| `walmsley-chimney` | Warehouse, open roof tank and shaft base are visible; this close view intentionally crops the shaft top. |

The first overview clipped the shaft and far malt-house end; the widened camera
retains its prior pose in the source. Mathematical frame checks place every
Walmsley range corner and chimney top inside the overview's viewport. Native
source-overlay inspection corrected the western warehouse face and shared
malt-house seam, which had extended into the passage in the initial draft.
Prior pixels and BNG geometry remain recorded. The short north-edge iron gangway
retains uncertainty about its precise linkage.

## Smoke differences

Expected additions: one Walmsley layer, 17 ranges, one reported-height shaft,
two kiln hoods, one open tank/support range, two gangways, two working surfaces
and four menu destinations. Expected removal: the second copy of Anglo geometry.
Existing Knight/Lyle/Anglo diagnostics, district factory count and coal fleet
remain the same. Browser review checks those counts, navigation, shared tide,
390 px viewport and console/page errors in the native scene.

## What was not done

No merge into the live main checkout or deployment. Farmer and Martineau works,
road-side terraces, exact machine interiors and undocumented north-yard details
remain outside this property. No new core terrain, flood domain or Thames bank
changes were needed. No photographic textures were used.

## Uncertainties

Admission refused limits what the insurance plan establishes about interiors.
The earlier OS envelopes and May 1900 compartment seams need not coincide.
Unqualified storey notation is preserved. Roof hood architecture, openings,
material weathering, tank elevation, support clearance and gangway connectivity
are interpretations. Only the annotated chimney height is treated as a reported
vertical dimension. The shared vertical datum remains provisional.

## Decisions for the reviewer

Keep the new G33 registration and separate interpretations; forcing every newer
compartment to match the earlier OS would distort the primary plan. Keep the
roof tank empty of a represented liquid until its contents are evidenced. Keep
only one Anglo construction, with a regression check guarding against a second
copy. Keep the broadened overview to show the entire works.

The branch includes the completed Lyle and Anglo work and the preserved Knight
baseline. Main still contains uncommitted Knight/Thames work: account for that
before integration. Required rebuild order if resolving generated-file conflicts:

```sh
python3 scripts/build_thames_barking.py
python3 scripts/build_silvertown_lyle.py
python3 scripts/build_silvertown_anglo.py
python3 scripts/build_silvertown_walmsley.py
python3 scripts/build_scene_manifest.py
```

Next westward property is Thomas Farmer and Company Limited, Hall's Wharf,
G149 on the newly archived G33 sheet. Martineau's Clyde Wharf works, G148, follow.
Preview servers retained: restored Anglo baseline 4202; Walmsley continuation
4203. Main 4173 was not edited by this continuation.
