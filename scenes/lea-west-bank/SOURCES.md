# The London bank of the Lea: sources and choices

The west side of the river from Hackney Wick to Blackwall, as far as the North London Railway, about 1893 to 1897. Three layers:

- Ground, railways, docks and bridges: `data/maps/lea-west-1893.txt`, built by `scripts/build_lea_west.py`, drawn by `docs/lea-west.js`.
- Streets: `data/maps/west-streets-1893.txt`, fitted by `scripts/trace_west_streets.py`, drawn with the northern streets.
- Buildings: `data/maps/lea-west-town-1893.txt`, built by `scripts/build_canning_town.py` as four districts (Hackney Wick and Old Ford; Bow;
  Bromley; Poplar and Blackwall). The dock gate, dock walls, gasholders and oil tanks are drawn by `docs/blackwall-landmarks.js`.

## Evidence

- **Outlines, streets, tracks, docks, names of works and chapels.** The Ordnance Survey five-foot plan of 1893-96, read by eye. Tracks were
  followed by program and compared with the plan by eye.
- **Building footprints.** The mapped outlines used elsewhere in the model, and 124 buildings that they leave out
  (`data/maps/west-missing-buildings-1893.json`), found by comparing the tint of the plan and then checked by eye. The Sick Asylum, St Michael's,
  the United Methodist church, the Leven Road school and the Eastern Empire were traced by hand.
- **Landmarks.** The Survey of London, volumes 43-44 and 1, and the other pages listed with links in `BUILDINGS_RESEARCH.md`. They give the
  height of the dock gate (nearly 70 ft), the dock wall (nearly 20 ft), All Saints' spire (about 190 ft), the two gasholders and the chimneys
  of Orchard Place.
- Pictures were looked at only. None is shown or used as a texture.

## Estimates and gaps

- Railway levels, and most building heights. The plan prints few heights on the railway.
- The exact spots of the four Orchard Place chimneys inside their works.
- No directory of the London side has been read. Public houses are unnamed, and the number of shops in each street is a guess.
- The Blackwall Tunnel (opened 1897), its gatehouse and its shafts are not drawn; the plan was surveyed while it was being dug.
- The details of the dock gate (pilasters, turret) follow a description, not a measured drawing.
- Beyond the North London Railway the mapped rows are plain blocks without streets (`scripts/build_west_distance.py`).
- The older Great Eastern line over Old Ford Road and the Bow goods line's bridge over the Lea are not drawn.
- The Hertford Union Canal is drawn at the level of the river; above its locks it stood several feet higher.
- Buildings of 1893-96 and features of 1897-1900 stand side by side, for example the cut from the Export Dock to the Basin.
