# Task I: the author's footprints moved into the map frame

Branch `task-i-footprint-shift`, from `main` 84be199. The author asked (10 October 2026) to move the footprints, after
task H found that the author's 1891-96 footprint GeoPackage sits about 1.9 m west of the NLS OS five-foot mosaic that
every road, river, bank, railway and spot height is traced on.

## The offset

- Measured in 29 windows of 120 m on a grid over the whole model (x -1250..400, z -1100..1200): the footprints best match
  the printed building tint when moved **1.95 m east and 0.16 m north** (scene dx +1.95, dz -0.16), standard deviation
  0.04 m in each. The same everywhere, so it is a translation: no rotation or scale. Task H's note had the small
  north-south part the wrong way round (whole-pixel search); the sub-pixel refinement settles it.
- Both sources pass through the same EPSG:3857 to EPSG:27700 transform in this project, so the offset is in the
  sources' own georeferencing.
- **Which source is closer to true BNG is not established.** Moving the footprints makes the model consistent with the
  far larger body of mosaic-traced data. A check against the EPFL text positions or the 2003 LiDAR on surviving streets
  would settle it; if the mosaic is the one that is off, the whole scene would move together.
- Recorded with every window in `data/maps/footprint-frame-correction.json`; the value lives in one place,
  `scripts/footprint_frame.py`.

## What moved

- `scripts/shift_footprint_frame.py` (one-off, refuses to run twice; each register gets a `footprintFrame` note):
  49 footprint registers, 3,191 outline, hole and source-polygon fields and 104 structure positions (chimneys, kilns,
  tanks, gasholder centres placed on the footprints).
- Kept where they were, because they were traced on the mosaic: map-traced buildings, map completions and yards (their
  stored outlines equal their recorded mosaic pixels), direct-trace outlines, Goad local transfers that test as sitting
  on the print, and four items checked individually (listed in the record with the evidence).
- Second pass, redoing the local reconciliations made in the old frame:
  - map-traced and transferred outlines were cut back where a supplied outline sat; they are re-cut against the moved
    outlines, giving up only the area those now newly cover and taking back vacated strips only inside their own
    recorded mosaic trace (a strip beside a trace is not evidence);
  - the Kendrick and Williams buildings that join a supplied outline to a traced map completion keep the completion and
    move the supplied part; seam slivers go to the range they border;
  - the Ultramarine sheet-seam joins are built from the supplied edges and move with them;
  - the Brush works range clipped against the drawn moat is clipped again;
  - two original OS envelopes (`factory-building-traces.json`: site873-os-1, site940-firelighter) are re-cut where a
    moved outline now meets them;
  - seven task F infill buildings that now reach 1.9-9.5 m² into a drawn river get the existing render bank trim.
- Scripts that read the footprint extract go through `scripts/footprint_frame.py`: `prepare_berger_starch_alignment.py`
  (`load_outlines`, used by `goad_site_register.py` and `prepare_core_infill_alignment.py`), `footprint_gap_audit.py`,
  `build_regional_footprints.py` (regional tiles regenerated), `build_abbey_station_plan.py` (the Abbey Mills plan
  refits to the same IoU, moved exactly 1.95 m east, 0.16 m north). The audit tool `reference/task-e-tools/unmodelled.py`
  does too. The older one-off `prepare_*_alignment.py` scripts read the GeoPackage directly and would rebuild their
  registers in the old frame; they are not part of any rebuild.
- Rebuilt: factory buildings, High Street frontages, housing detail, infrastructure, OS ground levels, regional
  footprints, the full terrain cascade and the regional landscape.

## Evidence that the move is right

- Share of each moved building on the printed building tint (160-building sample): 73% before, 84% after; better in
  141, worse in 8.
- The Brush works range entered the traced moat by 4.4 m² and had been clipped; moved, it does not touch it.
- St Thomas mill: covered millrace overlap 29.8 to 15.0 m²; the warehouse overhang 10.6 to 0 m².
- The traced map completions add far less beyond the moved outlines (Kendrick 52.9 to 36.3 and 127.8 to 116.3 m²,
  Williams 127.9 to 85.3 m²): they had been traced over ground the moved outlines now cover.

## Not moved, after testing

- **Rivers.** Most reaches come from the author's own river layers (`Lower_River_Lea`, `Water_1895`), not from the
  mosaic. Their banks show scattered local offsets against the printed banks (mostly 0 to -1.2 m in x, -1 to -1.8 m in
  z, weak matches), nothing like the footprints' clean +1.95 m, so they were left. Building-water overlap overall:
  249 to 289 m² (better at Pudding Mill and Bow Creek, worse along the River Lea, City Mill River and Limehouse Cut).
- **The author's Industry 1893-95 polygons.** Share of each moved building inside its own site polygon: 84.3% before,
  84.4% after. Generalised parcels with no preference; left.

## Follow-up for the author

1. **Roads fitted to the old building positions.** Several road traces were nudged to clear the footprints where they
   used to be (records carry `westSugarAlignment`, `buildingClearanceReviews` and similar), including task H's own
   roads. Buildings that now reach into a road are trimmed at render, so nothing draws in the street, but these roads
   should be re-traced on the print: Sugar House Lane and Hodson Street (best fit about 1.2 m further east), Warton Road
   (about 3 m further east), Marshgate Lane northern arm (b258; largely trimmed before too), Carpenters Road and
   Marshgate Lane north of the sewer (task H), the Alderson ropewalk lane, the oil wharf lane, Cook's Road, and the
   Abbey Mills front loop path (now crosses a support building for 7 m).
2. **River banks moved to clear the old buildings**: `bow-magnet-`, `bow-works-`, `city-mills-`, `hunt-works-` and
   `west-sugar-bank-alignment.json` moved bank vertices so the old-frame footprints cleared the water. Worth reviewing
   against the print with the roads.
3. **The 27 buildings held back** in tasks F and H for road overlaps can be re-audited now.
4. **Sol's Silvertown registration** (John Knight) was fitted to the author's OS outlines, so it carries the same
   1.95 m offset from the mosaic; Sol should use `scripts/footprint_frame.py`.

## Final figures

- Factory buildings moved: 1,195 of 1,219. Share on the printed building tint (fresh 160-building sample of the final
  data): 69% on `main`, 80% now; better in 143, worse in 4.
- Street trims at render: 415 m² on 22 buildings on `main`, 794 m² on 46 now (the roads in follow-up 1). No building
  loses area to a neighbour that it did not lose on `main`.
- `TASK_I_before_after.png` (kept outside the repository since 31 December 2026): four close views (Sugar House Lane, Bow works and Williams, Howards, Warton Road), `main`
  against this branch. The shift is about 2 m and reads as small at this scale; no gaps, overlaps or buildings in the
  water in these views.

## Checks

Python checks: 34 pass, 41 fail; 33 of the failures already failed on `main` (stale per-site checks). Node checks
(non-browser): 22 of 24 pass; both failures pass on `main`.

Checks changed, each marked "task I" in the code:
- figures recorded in the GeoPackage frame are compared there (`footprint_frame.to_gpkg_frame`): oil wharf, sawmill,
  sugar house, factory footprint alignment, Hunt works, Lascelles/Ultramarine, Bow works;
- the source-extract audit in the east Channelsea north check reads through `BNG_TO_SCENE`;
- snapshot checks accept an outline that is unchanged or moved exactly by the shift, a recorded re-cut, and render
  differences that lie only where neighbours now are (`factory_alignment_checks.py`, east Channelsea north);
- Kendrick and Williams completion areas updated to the moved figures; Williams lets a completion give way to a
  neighbour that moved onto it; Kendrick compares the main part where the moved engine house cuts off a 0.16 m²
  fragment; Howards allows the flagged bank trim.

Still failing, new against `main`:
- `check_abbey_station_plan.py`, `check_district_streets.py`: the Abbey Mills front loop path (traced on the mosaic)
  now crosses a moved support building for 7 m. Follow-up 1.
- `check_alderson_rope_context.py` (site791-814), `check_refinery_printing_alignment.py` (site947-range-24),
  `check_oil_wharf_alignment.py` (oilwharf-3): buildings now reaching into road corridors fitted to the old positions.
  Follow-up 1.
- `check_howards_alignment.py`: howards-652 (mill west) loses 7 m² to its existing bank trim against the City Mill
  River, which comes from the author's river layer and did not move; source agreement 89% against the 99% required.
- `check_williams_asphalte_alignment.py`: asphalte-west and the OS-traced range site568-range-9 overlap by 2 m² at
  their shared wall, both now on the print.
- `check_railway_embankments.mjs`: the Hempleman manure works (Goad F18 registration on the footprints) now stands
  1.0 m from the London, Tilbury and Southend crest instead of 1.6 m, so the embankment toe meets five of its ranges;
  the landscape records eight formation conflicts against the pinned three. No building touches the crest.
- `check_road_bridges.mjs`: one Bow Bridge road-surface sample changed by just over its 1 mm tolerance
  (4.649 to 4.648) after the terrain rebuild.

Rebuild order that works: factory buildings, High Street frontages, housing detail, infrastructure,
`prepare_os_ground_levels.py`, regional footprints, the cascade through `river_system`, then
`build_regional_landscape.py`, then `main_landscape` onward (the regional landscape pins the river system and the main
landscape pins the regional landscape).

## Follow-up 1 done: roads re-read on the print (11 October)

Committed task I first (`fef5032`), then `scripts/prepare_task_i_road_retrace.py` (one-off, refuses to rerun; every
changed road keeps its earlier controls, pixels and width in a `taskIRetrace` record). Each stretch was fitted laterally
against the printed building tint and the moved outlines, checked with cross-sections for walls and dotted kerbs, and
every candidate was looked at on the print with the street lettering before it was accepted. Comparison sheet:
`TASK_I_roads_before_after.png` (kept outside the repository since 31 December 2026).

- **Sugar House Lane**: controls 2, 4-8 and 11-13 moved 0.9-2.0 m east, centred between the moved Oil and Colour
  Works frontage and the opposite works. The works passage's junction control follows the lane (1.3 m).
- **Warton Road (task H)**: controls 0-10 moved 1.1-3.0 m east, between the Chemical Works and the Hudson Bay Works.
- **Marshgate Lane**: centreline unchanged (it follows the lettering); carriageway 7 m to 4.8 m. The print shows walls
  6.8-7.4 m apart with dotted kerbs 3.4-4.8 m apart, so the 7 m was the wall-to-wall width and its shoulders entered
  the moved houses. The provisional deck keeps 7 m.
- **Marshgate Lane, northern arm**: controls 7-9 had run diagonally through the Brush and Fibre Works ranges (on
  `main` too); re-read 2.3-6.5 m north-east onto the printed lane. Controls 0-5 at the south gate 1.4-2.2 m south-east,
  held 1.1 m clear of the Brush works where the lane narrows; control 10 1.2 m north-east, clear of site791-814.
- **Marshgate Lane north of the sewer (task H)**: lane head re-centred 0.4 m; zero-shoulder clearance review for
  b868-infill-10139 (the print shows the lane wall to wall, 6.0 m, no footway).
- **Cook's Road**: controls 1-8 moved 1.0-1.8 m north into the printed road; the road end and the Hunts Lane deck
  controls are kept.
- **Abbey Mills front loop path**: controls 10-11 moved 1.4-2.0 m north-east along the dotted walk, off the support
  building.

Street intrusion (factory footprints inside a road's carriageway plus 1.1 m shoulders), task I to now: Sugar House Lane
85.9 to 1.6 m², Warton Road 110.6 to 1.3, Cook's Road 25.3 to 2.7, Marshgate Lane 29.7 to 1.3. On the northern arm
every b258 range now loses less than on `main`. The one building losing much more than on `main` is site940-24
(Marshgate Mills warehouse): its supplied outline is about twice the width of the printed building and spans the lane,
so the street trim now cuts it back to roughly the printed building (one 279 m² piece).

Full rebuild in the task I order. Python checks: 40 pass, 35 fail; none newly failing, and six that failed after
task I now pass (`check_abbey_station_plan`, `check_district_streets`, `check_alderson_rope_context`,
`check_oil_wharf_alignment`, `check_refinery_printing_alignment`, `check_regional_landscape`). Two checks that pin
earlier road controls compare against `taskIRetrace.priorPoints` (marked "Task I": `check_kendrick_usher_alignment`,
`check_alderson_rope_context`, which also reads Marshgate Lane's prior width). Still failing, new against `main` and
not road matters: `check_howards_alignment` and `check_williams_asphalte_alignment` (as above), and the two Node checks
(`check_railway_embankments.mjs`, `check_road_bridges.mjs`, unchanged messages). `npm test` 22/24.

Left for the author:
- **"Biggerstaff Road"** in `district-road-traces.json` is not on Biggerstaff Road: it runs along the rear passage
  behind the terrace, about 13 m north-west of the lettered street (the real street is in
  `district-housing-review.json`). On `main` since 28 September; the moved jute store meets its shoulder (15.7 m²).
  Not changed.
- Small shoulder trims kept: Carpenters Road (b510, 7.5 m²), Three Mills Lane beside the distillery (house-tail,
  5.3 m²).
- Follow-ups 2-4 above are still open: the river banks (several of the remaining area losses are bank trims), the 27
  held-back buildings, and Sol's Silvertown offset.
