# The eastern end: sources and choices

North Woolwich and the East Ham side of Silvertown, Beckton Gasworks, the Northern Outfall works, Gallions, Cyprus and the mouth of
Barking Creek, about 1893 to 1896. The gasworks and the outfall works are drawn as landmarks. The rest is background: plain houses and
sheds on mapped ground. Only the north bank of the Thames is drawn.

- What is mapped by eye: `data/maps/east-end-1893.txt`. Points for checking it: `data/maps/east-end-control.txt`.
- What is built from it: `docs/world/east/`, a set of tiles of its own. `docs/world/stream.js` asks for it only after the opening view is complete, and only when the reader is near or looking towards it from a middling distance.
- Names ready for the map, not yet used: `scenes/east-end/LABELS.json`.

## Making it again

Needs the maps and outlines in `reference/`, which are not in the repository. The order matters.

1. `python3 scripts/fetch_east_end_tiles.py`: the map tiles, from the public store of the National Library of Scotland
2. `node scripts/sample_east_end.mjs 2800 7300 400 4000 1 .world-bake/east/built`: what the published landscape holds
3. `python3 scripts/build_east_end.py outlines <london_buildings_1891-96_corr_v1.gpkg>`, then `read`, then `build`
4. `node scripts/bake_east_end.mjs`, then `node scripts/check_east_end.mjs`

Tiles that a new baking replaces are moved to `.world-bake/east/stale/`. If the borough's own landscape is baked again, begin at step 2.

## Evidence

- **Maps.** Ordnance Survey maps reproduced with the permission of the National Library of Scotland (CC-BY). No picture of a map is published. The dates of survey printed on the separate sheets were not confirmed.
  - The five-foot plan of the 1890s covers North Woolwich, Cyprus and Gallions. The outlines of its buildings were traced by machine (EPFL, 2021).
  - The 25-inch map of the 1890s covers the gasworks west of about x = 5690, everything north of about z = 1480, and the land east of about x = 6060.
  - Between those lines, south of z = 1480, only a later 25-inch revision of about 1914 was found. It was compared by eye with the six-inch map of the 1890s, and the older map was followed where they differ: the row of five tanks, and the shorter eastern jetty.
- **Position.** Nineteen points read from the bare maps all lie within 2.5 m of the model, and those at the outfall works within 1.8 m.
- **Levels.** From the bench marks and spot heights on the maps. The gasworks yard is 12.8 to 13.9 ft above datum, its wharf 17 to 18 ft, the root of Pier No. 1 20.5 ft, and the river walls 16 to 17 ft.
- **Two pictures of Beckton, both in the public domain.** They were used for form and never for plan. Neither is copied into this repository.
  - A photograph of the viaduct and retort houses of the Gas Light and Coke Company. It carries no date, and none is given to it here. It shows the parallel tracks, open slots, railings and lamps of the viaduct, the branches that curve into round arches in the gable ends, the brick piers and low roofs, the tall flared chimneys standing between short wide stacks, and a small square building with a pyramid roof.
  - "Jetty, Becton Gasworks", a watercolour by W. L. Wyllie, Royal Museums Greenwich, PW0948. It shows the piers, their cranes and a tower.
- **Beckton Gasworks.** It opened in 1870 (Grace's Guide). Grace's Guide counts 14 retort houses by 1897. The maps show 12, and the London Museum also mentions 12, so 12 are drawn, with the nine gasholders of the map. The date of 1895 for Pier No. 2 rests on one source (Edith's Streets).
- **North Woolwich.** The Royal Victoria Gardens were opened to the public in 1890 and the free ferry in 1889. The trees of the gardens stand where the plan prints them.
- **Gallions.** The station stands where it was moved on 12 December 1886 (Wikipedia, a single source).

## The outfall works

The main written source is a report by Oxford Archaeology of 2004 (https://eprints.oxfordarchaeology.com/1504/). The plan is from the 25-inch maps.

- **The bank of the sewer** arrives without a gap from the published bank. The published end stands 8 to 15 m north of the mapped line, so the new part starts from it and eases on to the map. Its fall of about 2 ft in a mile is an estimate.
- **The covered reservoirs** date from about 1864, when the main drainage was built. They had four compartments on about 9.5 acres, with a roof of brick arches under about 0.6 m of earth, and stood almost wholly above the marsh. Sewage was held there and let go on the ebb tide. They are drawn as a grass platform. The edge follows the hachures of the map. The height of 5.0 m in the model is an estimate.
- **The precipitation channels** were 13 brick lanes under arches, begun in January 1887. The works were finished by 1889. Lime and sulphate of iron were added to the sewage and the sludge was drawn off. The channels lay beneath the earth, so only small vents show. The report gives about 26 m between vents, and the spacing of their rows is guessed.
- **Buildings.** The engine house, the long building over the end of the sewer, the six open tanks and the smaller buildings stand where the map prints them. The use of some of them is not stated on the map.
- **The chimney** at (6243, 1464) rests on a small square on the plan beside the engine house. Its height is guessed.
- **The wall at the river** has nine openings. The wall and the arms on the mud are mapped, and the number and shape of the openings are partly guessed.
- **The jetty** and its tramway are mapped. Ships took the sludge to sea from here. Six were ordered in June 1887 and the first was the Bazalgette. No ship is drawn.
- Later treatment works on this site are left out on purpose.
- No old view of the outfall works in the public domain was found. The search of Wikimedia Commons failed because the site was too busy, so it is worth trying again. M. N. Baker, "British Sewage Works", on the Internet Archive, is a possible lead that was not followed.

## Guesses

- All heights of buildings, all roofs and windows, and most chimneys. The retort houses are 14.8 m to the eaves and the deck of the viaduct is 6 m above the yard, both judged from the photograph.
- Which buildings on the plan had pyramid roofs. Two are placed at the ends of retort houses 3 and 6.
- The gasworks chimney at (5892, 1515), which stands near the printed word "Chy."
- The heights of tanks, scrubbers and purifiers, how full the gasholders are, the spacing of lamps and slots on the viaduct, the positions of the cranes along the piers and the height of the trees.
- Bricks and slates vary from row to row by rule and copy no particular house.

## Left out, or not known

- The platforms' roofs at North Woolwich station, doors of houses, fences, allotments, signals, footbridges and many sidings in the gasworks yard.
- Colliers, tugs, sludge ships and ferry boats.
- Some small sheds, and 683 traced outlines that were already drawn or lay in the river.
- Ditches cannot be cut into the published ground, so their water lies between low lips upon it.

## Faults in the published landscape that this work cannot mend

These need the published tiles to be baked again.

- Five dock sheds at the eastern end of the Royal Albert Dock hang in the air, about x 4858 to 5000 and z 2559 to 2793, in the tiles `19_10` and `20_10` at both the near and middle grades. Their tops are 24 to 43 m high.
- The Beckton railway leaves the mapped line east of about x = 3900 and is up to 300 m out, and the Gallions railway is wrong east of about x = 4500. Both wrong ends are covered with turf here, and the mapped lines are drawn.
- Barking Creek is narrower at its mouth than on the map.
- The marsh is drawn flat.
