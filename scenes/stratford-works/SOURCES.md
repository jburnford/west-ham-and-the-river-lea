# Stratford Works and Temple Mills: sources and choices

The Great Eastern Railway's engine and carriage works, engine sheds, stations, junctions and sidings at Stratford, with the lines and sidings
north to Temple Mills, about 1893 to 1897. Register: `data/maps/stratford-yards-1893.txt`. Built by `scripts/build_stratford_works.py` (after
`scripts/build_borough_railways.py`); drawn by `docs/stratford-works.js`; checked by `scripts/check_stratford_works.mjs`.

## Evidence

- **Outlines, tracks, turntables, signal boxes, platforms.** The Ordnance Survey five-foot plan of 1893-96. The buildings and the edges of the
  railway land were read by eye. The tracks were followed by program (`scripts/trace_stratford_yards.py`), which keeps a pair of lines only
  where they lie a rail's gauge apart, then compared with the plan by eye.
- **Levels.** Spot heights on the same plan, with slopes estimated between them. Lines continue the levels of `borough-railways`.
- **Names of the shops.** A [plan of January 1914](https://commons.wikimedia.org/wiki/File:Stratford_works_and_depot_1914.jpg), matched by
  size and place, and a visitor's account of July 1892 in the
  [English Illustrated Magazine](https://archive.org/details/english-illustrated-mag-1891-1892). Nothing built after 1900 is shown.
- **The works front.** A [painted photograph of June 1897](https://collection.sciencemuseumgroup.org.uk/objects/co227470/great-eastern-railway-stratford-works)
  gives the arch, pediment and windows. That it stood on the Angel Lane side is our reading of the plan. The picture was looked at only.
- **The Polygon.** Sixteen roads in 1840, with its roof from an
  [engraving of 1851](https://commons.wikimedia.org/wiki/File:ECR(1851)_p19a_-_Stratford_Works.jpg).
- **History in the cards.** Victoria County History of Essex, vol. 6; the Great Eastern Railway Society on wagon building; links in
  `docs/world/cards.json`.
- **Engines and stock.** Simple models of classes that were at work by 1900: Y14 goods engine, T19 express engine, M15 and R24 tank engines, with
  four- and six-wheeled carriages, open and covered wagons.

## Estimates and gaps

- Heights of all buildings, roof shapes apart from the Polygon and the works front, doors, windows and chimneys.
- The depth of the pass under the main line at Fork Junction, and the banks beside it.
- Uses of the smaller shops. The wagon department and the carriage shops are probable, not certain.
- The number and position of engines, carriages and wagons. No source records them for a day.
- Points and crossings are tracks that meet. Switches, signals, water cranes and lamps are not modelled.
- The later of the two engine sheds is dated both 1877 and to the Jubilee of 1887. The card gives no year for it.

## Changes to earlier layers

- The older drawings of the main line, the Woolwich connection and the Victoria Park connection stop where this layer takes them over
  (`replaced` in `docs/data/borough-railways.json`). The main line falls by up to 2.6 m on its way to Stratford, to meet the printed level.
- The Cambridge line had been laid out from the wrong end of its survey line, so its curve and the Temple Mill Lane bridge were wrong or
  missing. Both are corrected.
