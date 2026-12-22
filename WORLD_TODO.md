# Streamed world: to do

The author's list, December 2026. The test page is `docs/world/`; see `docs/README.md`.

## Landscape
- **Coherent paths: Mill Meads done** 22 December (`data/maps/paths.json`, `scripts/prepare_paths.py`, `docs/paths.js`): the Long Wall, the Short Wall, the river path to Three Mills Lane and an interpreted track over the sewer. Still to do: the footpath on the Channelsea east bank (also marked F.P. on the OS), the path beside the Three Mills distillery (tilts 47% at its north end), the rest of the towing paths, and the drawn river at the Short Wall, which stands up to 7 m over the mapped path.
- **Coherent paths, the author's request** (22 December: walking makes this matter). Every path should be continuous, on ground you can walk, and wide enough. Start with the riverside path beside **Mill Meads, on both banks**: the author calls it terrible as it stands. Carry the Wall River photograph model of a towing path down the river (also asked for in October, `TASK_C_REPORT.md`).
  - Method: trace each path once in a register under `data/maps/`, form the bank crest to it, and walk it end to end in a check with `docs/world/walk.js`, so breaks, steps and walls across a path are reported.
  - Author, 22 December: "both sides" means the Channelsea side (Mill Mead riverbank path) and the Three Mills Wall side of the meads. The riverbank path crosses the sewer embankment by a plain worn track, recorded as our interpretation.
  - Before: `node scripts/audit_paths.mjs` on the published tiles. Both paths are continuous but were laid on sloping bank (more than 20% cross fall over about a third of the first and two thirds of the second). Aim: a level path on a formed crest at OS heights, as at Wall River.
  - OpenStreetMap as a check (22 December): local extract `/home/jic823/oe_sources/osm_greater_london/greater-london-latest.osm.pbf`; the core's ways in scene metres are in `reference/osm-paths-2026-12/core-ways.json`. The OS five-foot plan stays the source; OSM shows where a surviving path runs and flags traces that stray. Today's Mill Meads riverside path lies a median 3.4 m from the modelled one, all of it within 15 m. Do not copy OSM lines into the published data without the author's decision: ODbL asks for attribution and share-alike of the derived database.
  - Traces to look at because OSM has the same street elsewhere: Hotham Street, Barnby Street, Abbey Road (southern part).
- The London, Tilbury and Southend embankment runs under five sheds of the Hempleman manure works now that the works stands on the print: narrow the bank or give it a retaining wall, whichever the OS map shows.
- Then the October order: finish the core, then Canning Town, the Royal Docks and Silvertown as further tiles (branch `silvertown-section`).

## Page
- **Home page built** 22 December, for the author's review at `docs/home.html` (`docs/home/`, `docs/about.html`, `docs/world/stories.js`, `scripts/render_home.py`, `scripts/check_home.mjs`). On approval: it becomes `index.html`, the old page moves to another name because `scripts/dump_scene.py` still bakes the world from it, and the `noindex` tags go.
- **Audio tour**: the author is recording twelve narrations (first draft: `Documents/west_ham_3d_map_audio_scripts.md`, 2 to 3 minutes each). `stories.js` has the twelve stops with a passage from each; add a play button and the transcript on each card.
- Bring across the story chapters, the 360-degree opening, the location map and the 1891-96 plan overlay, then replace the old page.
- Handrail on the sewer bridge in the phone version.
- Maps page and about page ("How do we know?") to match the jimclifford.ca design language (low priority). The 3D page needs little change.
- Before sharing widely: National Library of Scotland permission for the map tiles; test on an older iPhone and a mid-range Android.
