# Locks and flood gates: sources and choices

Data: `scripts/build_lea_locks.py`, drawn by `docs/lea-locks.js`. Drawn as about 1895.

## Read from the plan

Ordnance Survey five-foot plan of 1893-96, by eye (`data/maps/lea-locks-1893.txt`): Old Ford Lock with its two chambers, the flood gates beside
it, Bow Tidal Lock with the gates and the stepped overfall next to it, Marshgate Lane Lock, the Waterworks River flood gate, Bromley Lock, and
the bottom lock of the Hertford Union Canal. The plan gives the lines of the gates, chamber walls, islands and footbridges.

## Levels

- Coping of Bow Tidal Lock: bench mark of 14.53 feet on the side of the lock. Old Ford Lock: spot height of 21.2 feet on its east wall.
- Bottom Lock: a hand above the towing path at its head, 22.3 feet. Other copings: a hand above the drawn ground. These are estimates.
- Every water level is an estimate (`data/maps/water-levels-1893.txt`, `scripts/build_water_levels.py`, `docs/water-levels.js`):
  - Lea Navigation from Old Ford to Bow, the Bow Back River above its lock, and the Limehouse Cut: from the flood reports of 1928, which give the
    rise above the usual level (`data/maps/lea-control-structures.json`).
  - Hackney Cut: the falls listed today for the locks are 9 ft 5 in at Old Ford and 3 ft 9 in at Bottom Lock (Wikipedia, "Old Ford Lock" and
    "Hertford Union Canal"). The first would bring the water too near the lock wall (21.2 feet) and the towing paths (21.4 to 22.6 feet), so it is
    drawn about 0.2 metres lower. The same was done above Bottom Lock.
  - Channelsea above Abbey Mill: under the towing path (11.5 feet) and Channel Sea Road (10.9 to 11.3 feet).
- Canal walls and banks are added where the drawn ground is lower than the water needs, mostly on the London side of the Hackney Cut, where
  the plan prints 21.5 feet on the towing path. The width and slope of these banks are guesses.
- The old River Lea and the upper Waterworks River took the tide but are drawn at one still level.
- The tide flood of 1897 (`scripts/build_tide_flood.py`) starts with the canals at these levels.

## Guesses

- Height, planking and posts of the gates, balance beams, handrails and steps: common canal practice.
- All gates are drawn shut.
- The number and depth of the courses of the overfall. The plan shows only that it was stepped.

## Changed to fit the drawn water

- Old Ford Lock is moved 2.25 metres east and the bottom lock about a metre.
- The chambers at Bow, Bromley and Marshgate Lane are dug out of the drawn ground. The flood model keeps its own ground.

## Not drawn yet

- The middle and top locks of the Hertford Union Canal: the canal itself is not drawn there.
- Locks of the Regent's Canal and the entrance to the East India Dock.
