# Locks and flood gates: sources and choices

Data: `scripts/build_lea_locks.py`, drawn by `docs/lea-locks.js`. Drawn as about 1895.

## Read from the plan

Ordnance Survey five-foot plan of 1893-96, by eye (`data/maps/lea-locks-1893.txt`): Old Ford Lock with its two chambers, the flood gates beside
it, Bow Tidal Lock with the gates and the stepped overfall next to it, Marshgate Lane Lock, the Waterworks River flood gate, Bromley Lock, and
the bottom lock of the Hertford Union Canal. The plan gives the lines of the gates, chamber walls, islands and footbridges.

## Levels

- Coping of Bow Tidal Lock: bench mark of 14.53 feet on the side of the lock.
- Other copings: a hand above the drawn ground beside each lock. This is an estimate.
- The water above the tide is drawn at one level. The locks do not yet show the difference that they held back.
  `data/maps/lea-control-structures.json` holds the documented and estimated levels for the flood model.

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
