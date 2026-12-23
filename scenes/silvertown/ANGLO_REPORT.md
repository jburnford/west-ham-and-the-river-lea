# Anglo-Continental Guano Works — completed reconstruction

13 October 2026. Branch `silvertown-anglo`, worktree `/tmp/book_website-anglo`, based on the completed Lyle branch at `5029099`. Main and the Lyle worktree were not edited. Preview: `http://127.0.0.1:4202/?quality=lite&view=anglo-overview`.

## What changed and why

Built the next property west/northwest of Lyle's refinery: Goad G151/G152, Anglo-Continental Guano Works, May 1900. The model adds the manure storage/maturing hall, preparing and raw mills, mixing and superphosphate ranges, bag rooms, engine/workshop ranges, mess rooms, laboratories/offices, pyrites and acid plant, water tanks and aerial trolley routes. Every feature retains native scan pixels and authoritative BNG geometry in `data/maps/silvertown-anglo-traces.geojson`.

The main hall uses its mapped 30-foot eaves height (9.144 m), the pyrites stack its 150-foot height (45.72 m), the wooden drying frame its 6-foot annotation (1.8288 m), and one overhead route the mapped 20-foot clearance (6.096 m). Roof form, windows, unmeasured elevations, process tower construction and support sections remain estimates. The small drying-frame label was inspected in the original archived preview; the initial 6 m estimate and its reason remain in `priorHeight` / `priorHeightEvidence`.

The acid chambers have an open first storey on iron stanchions with stone bases and an iron/glass roof, following the labels. The wooden bag-drying frame is unroofed. The pier is explicitly under construction in May 1900: open piles/bracing, with only an estimated short working deck. The four acid tower numbers (80, 70, 50, 80) have no clear units in the archived preview; their feet interpretation is provisional and never counted as mapped chimney heights.

First renders put the mapped pier on dry ground. A separate shoreline commit refines that short stretch from cached five-foot OS, preserving the coarse source vertices and original quay route. See `ANGLO_SHORELINE.md` for the measurement, uncertainty and rebuild order.

## Numbers before and after

| Feature | Before | After |
|---|---:|---:|
| Anglo source features / building ranges | 0 / 0 | 61 / 39 |
| Anglo chimneys / mapped chimney heights | 0 / 0 | 3 / 1 |
| Provisional acid towers | 0 | 4 |
| Open drying frames / open ground storeys | 0 / 0 | 1 / 1 |
| Labelled exterior water tanks | 0 | 4 |
| Covered trolleyway canopies / overhead routes | 0 / 0 | 2 / 4 |
| Unfinished piers / shore bridges | 0 / 0 | 1 / 1 |
| Anglo yard surfaces / destination cameras | 0 / 0 | 2 / 4 |
| Knight / Lyle ranges | 36 / 41 | 36 / 41 |
| Existing district factory ranges / coal vessels | 1,219 / 12 | 1,219 / 12 |
| Thames vertices / triangles | 9,838 / 16,152 | 9,851 / 16,182 |

Water and foreshore each increase by 6,325.809 m². Pier coverage by the high-water polygon rises from 0% to 96.923%; the remainder is its shore connection. No factory range overlaps mapped water, another Anglo range, Knight or Lyle.

## Structural diffs

`docs/data/silvertown-anglo.json` is new. It carries the common origin (538900, 183209), CRS EPSG:27700, vertical datum/uncertainty, source hashes, process records and cameras. Scene coordinates use x=easting−538900, z=183209−northing. Retained prior camera positions are converted to the same scene frame; authoritative prior values also remain in the source register.

Lyle's public JSON changes only `inputHashes` for the updated Thames file; all remaining keys compare equal to `5029099`. Knight, original landscape/terrain, river-system, core plan and flood assets are unchanged. Thames changes are limited to bank/water polygons, quay route, local terrain cuts, mesh arrays/counts, associated area diagnostics and source hashes; low-water polygons, tide parameters and flood-domain flag are unchanged.

Shared factory construction was extracted into `registered_factory_builder.py` and `industrial-factory.js`; the Lyle entry points remain compatible. `factory-buildings.js` adds an optional, data-selected open ground storey. Ordinary buildings follow their existing geometry path. The shared support commit is `de43e06`; the shoreline commit is `4be99a4`.

`app.js` adds only module import, data loading, diagnostics, one layer invocation and camera menu registration (about 30 added lines). The new layer participates in the existing batching/export mechanism. The manifest adds the two renderer modules and the new data file; it fingerprints 57 modules and 241 assets.

## Checks

- Baseline: 27/27 automated checks. Final: **28/28**, including the new Anglo source/geometry check. No existing assertion was weakened.
- New check validates all 61 source features, hashes, BNG round trips, exact imperial conversions, provisional tower units, incomplete pier state, OS coverage and actual open-storey mesh geometry (no opaque wall below the chamber floor, iron posts present).
- Anglo, Lyle and Thames builders pass `--check`. All nine generated Thames/factory/manifest outputs were byte-identical after rebuilding in dependency order. Final Anglo/manifest checks also pass after the drying-frame and prior-camera corrections.
- G34 TIFF and G35 preview hashes match their registration records. Both registrations are reused unchanged; their control RMS is below 1 m and their original independent registration checks pass.
- Four additional exterior/composite OS checks: main hall 94.585%, preparing mill 87.815%, acid chambers 99.555%, pyrites range 91.293% of traced area within the earlier OS envelope. These are placement checks, not survey accuracy claims. Saved controls and minimum thresholds are in `silvertown-anglo-os-checks.geojson`; the earlier OS preparing-mill boundary differs noticeably.
- Full and lite Playwright reviews each pass **15 review categories**, with zero page/console errors. Both verify Knight, Lyle, district factories and coal traffic, open chamber floor, provisional towers, drying frame, pier state, yard clearance, menu navigation, tide sharing and a 390 px viewport.
- ESLint: zero errors, one pre-existing unused `beam` argument warning in `factory-buildings.js`. All changed JS/MJS pass Prettier. Repository-wide format check still flags the unchanged baseline `docs/infrastructure.js` and `eslint.config.js`; these were left as found.
- `git merge main` reports **Already up to date**.

## Render verdict per camera

Matching lite baseline captures use the completed Lyle server on port 4201. All four baseline images, four final lite images, four final full images, both high-water captures and the OS overlay were opened for visual review. Ignored artifacts are under `scenes/silvertown/review/anglo/`.

| Camera | Verdict |
|---|---|
| `anglo-overview` | Both works groups, main hall, mills and Lyle's adjoining ranges fit in the widened view; no duplicate ranges. |
| `anglo-wharf` | Entire pier reads as open framing with a small partial deck; foreshore at low water and river water at high water. Hall and shore connection remain on land. |
| `anglo-process` | Separate mills, superphosphate roof bays, two covered trolley routes and open drying floor are legible; yards meet the ground. |
| `anglo-acid` | Tall pyrites stack and four provisional towers read separately; chamber roof, open support floor, low 6-foot timber drying racks and water tanks remain distinct. |

The final visual captures use scene revision `08e1b7ccd57f`. Published revision `fa77afe66c06` differs only in retained prior-camera metadata converted to local coordinates; active cameras, drawn geometry and materials are identical. Current-revision source/build checks and the complete automated suite pass.

## Smoke differences

The custom review captures the native scene diagnostics, replacing the older stock smoke timeout path. Expected additions: Anglo layer, 39 ranges, three chimneys, four process towers, drying-frame and pier diagnostics, four destinations, and local Thames area/triangle changes. Knight remains 36 ranges, Lyle 41 with ten mapped-height chimneys, existing district factories 1,219 and coal vessels 12. Browser initialization, navigation and high-water stage remain functional in both quality tiers.

## What was not done

No merge into the live checkout, deployment, unrelated formatting edits, changes to core/flood models, measured machinery interiors or photographic textures. Walmsley's maltings and road-side domestic terraces remain outside this property. Steam-crane labels do not establish a reliable fixed base; no guessed crane placement was added. General storage and drying yards remain open rather than filled with invented factory buildings. Main-line railway track beyond the property was not added as privately owned siding.

## Uncertainties

G35 is a 1920-pixel archived preview, not a map dated 1920. Its fine labels and exact compartment divisions are less reliable than G34's original scan. OS envelopes predate May 1900; their seams and internal divisions differ. Heights/materials/roof bays without numeric annotations remain explicit estimates. Acid tower units and cladding are provisional. N and O office ownership is inferred from adjacency; function is mapped. Pier framing, deck elevation, completion fraction, bed depth and the local high-water shore interpretation are display reconstructions, with their earlier OS date recorded.

## Decisions for the reviewer

Keep the source-labelled construction state of the pier; a completed operational pier would conflict with the May 1900 note. Keep the acid tower heights provisional until a clearer scan or elevation confirms their units. Keep the reused sheet registrations with independent checks; forcing earlier OS compartments to fit would move documented Goad ranges. Keep the local shoreline correction in its separate commit so it can be reviewed or regenerated independently.

The isolated branch includes the completed Lyle work and its preserved Knight baseline. Before merging, account for main's existing uncommitted Knight/Thames work as recorded in the preceding Lyle report. Regenerate the source-derived files in this order if resolving a shared-file conflict:

```sh
python3 scripts/build_thames_barking.py
python3 scripts/build_silvertown_lyle.py
python3 scripts/build_silvertown_anglo.py
python3 scripts/build_scene_manifest.py
```

Servers retained: main 4173, completed Lyle 4201, new Anglo preview 4202. Keep this worktree until its merge is confirmed.
