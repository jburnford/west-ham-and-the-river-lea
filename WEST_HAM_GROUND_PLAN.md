# Plan: ground, rivers, flooding and roads for all of West Ham

23 December 2026. Author's direction: get elevation, rivers and the flood model right across West Ham before adding much. Silvertown's existing factories are being moved into the streamed world separately (branch `silvertown-streamed`); they reseat on whatever ground this plan produces.

## What we have (measured 23 December)

| Layer | Now | Gap |
| --- | --- | --- |
| OS heights | 2,473 marks inside the 1911 borough (20.2 km²); median distance to the nearest mark 49 m | South of scene z 3000 (1.9 km² of the borough, the Silvertown riverside), 81% of the area is over 200 m from a mark. The five-foot sheets are in the local archive but unread |
| Ground | 10 m regional ground to z 3209, x 3100, about 92% of the borough; fine ground only around Stratford and Mill Meads | Nothing south of z 3209; regional marsh interiors are estimates |
| Rivers | Lea, back rivers, Channelsea, Bow Creek to the Thames; the October Thames extension to Barking is separate | No joined Thames, docks or marsh sewers outside the core |
| Flood | 10 m grid over 92% of the borough, 2 m grid over 17% | **No Thames wall east of Bow Creek**: the Thames shore is a closed edge, so a surge cannot overtop at Silvertown |
| Roads | 105 modelled roads, x -1234..638, z -1267..603 | Everything else |

Sample evidence for the wall (five-foot sheet mosaic m18_131093_87176): ground behind the wall 7·3 ft; wall top 18·2, 18·4, 18·6, 19·3, 20·2 ft; bench marks 17·00 and 18·57 (OS figures, Ordnance Datum Liverpool). The marsh stood about 11 to 13 ft below the crest.

## Order of work

1. **Read the southern sheets. DONE 23 December 2026**: 36 sheets, readers opus-sw, opus-sc, opus-se; merged copy `reference/spot-heights/heights-2026-12-23.geojson` (the shared `heights.geojson` is unchanged until the Silvertown branch is in, because checks read it). North-bank crest marks: `data/maps/thames-wall-heights-1893.geojson`, every value read twice. Same method, reading guide and double-reading as October. Output: heights along the river wall, dock quays, North Woolwich Road and the works.
2. **River wall register.** Trace the Thames and lower Bow Creek walls from the five-foot plan, with crest heights from the marks and gaps recorded as estimates. Dock entrance gates are part of the line.
3. **Docks and water. DOCKS DONE 23 December 2026** as a separate layer (`scripts/build_royal_docks.py`, run after `build_thames_barking.py`, before the bake): water, raised quays, 219 buildings, locks open to the Thames, and Millennium Mills as built in 1905. The north Thames shore from Blackwall to Knight's was retraced on the five-foot plan (it had been up to 200 m out); the **Greenwich shore is still up to about 150 m out**, and the bank at the Gallions locks is rough. Not modelled: gates, swing bridges, cranes, dry docks, rails. Original note: Royal Victoria and Royal Albert docks as impounded water at their own level, not tidal. King George V Dock opened in 1921 and must not appear. Join the Thames extension, Bow Creek and the marsh sewers.
4. **One ground for the borough.** Extend the regional ground to the Thames; 10 m base, finer strips along walls, banks, docks and railways. Compare unmade streets and marsh with the 2003 LiDAR; do not copy it, since docks, factories and tipping changed the ground.
5. **Flood model over all of it.** Replace the closed Thames edge with the wall. Test against the recorded events in `historic-flood-events.json`: an ordinary high tide must leave Silvertown dry; see what 1897, 1904 and 1928 levels do before drawing conclusions.
6. **Mills and locks** (October's Phase 2, unfinished): held mill ponds and the Navigation at their own levels.
7. **Roads**, on the finished ground. Main routes first (Barking Road, North Woolwich Road, Victoria Dock Road, Romford Road, Plaistow Road), then the residential grid district by district. Trace from the OS plan. The 295 named 1890s streets (90 km inside the borough) already placed in `oe_sources/london_streets` are a checklist only: their lines come from OpenStreetMap, whose licence would carry over to our data.
8. **Then buildings by region**: Silvertown, Canning Town and the docks, Plaistow and beyond.

## Rules

- Each step ends with a check that fails if it is wrong (for example: ordinary high water behind the wall is dry; no road under the ground; no seam at the old edge) and with pictures for the author.
- Generated ground files have one owner at a time. No factory work rebuilds them.
- Phone memory in the existing area must not rise as the borough grows.
- WSL: check `df -h /mnt/c` and `free -m` first; one heavy job at a time.

## For the author

- Decided 23 December 2026: judge the model against **1904** first. Its absolute level is not in our register (only two feet in Stratford High Street, and its mark below 1928's at Three Mills). Find it from the flood-mark photograph (offset below the 1928 mark) or the archives; 1928 at the Albert Dock (Gallions Pier) is 5.02 m ODN.
- The author knows of no source on the wall's condition in the 1890s: treat it as the OS drew it, and label any breach as a scenario.

## A first estimate of the 1904 level (23 December 2026)

Measured on the 1985 photograph of the Three Mills marks (`Figure7_1Flood level marks`): the 1904 line is 3.7 brick courses below the 1928 line, and the 1897 line 3.1 courses below 1904. With courses of 2.5 to 3 inches, an assumption, 1904 stood about 0.24 to 0.28 m below 1928, and 1897 about 0.20 to 0.24 m below 1904. The photograph is close to square-on; no perspective correction was made.

If the same difference held on the Thames, which is not established, 1904 reached about 4.75 m ODN at the Albert Dock (1928: 5.02 m). The wall marks run from 4.57 to 5.36 m ODN (provisional datum shift): 6 of 33 are below 4.75 m and 19 of 33 below the 1928 level. Streets behind the wall are typically about 1.75 m ODN. So on these figures 1904 only just reaches the lowest quays and 1928 passes over much of the frontage. This is a comparison of still levels with the wall as drawn in the 1890s, not evidence that Silvertown flooded in either year.

To improve it: measure the marks and a brick course on the wall itself.
