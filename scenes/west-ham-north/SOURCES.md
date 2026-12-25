# West Ham north of the Northern Outfall Sewer: sources and choices

Houses, shops, public houses, churches, chapels, schools and public buildings of Plaistow, Upton, West Ham village, Stratford, Stratford
New Town, Maryland and Forest Gate, about 1893 to 1900. Register: `data/maps/west-ham-north-1893.txt`. Built by
`scripts/build_canning_town.py <district>` with `scripts/north_houses.py`; drawn by `docs/silvertown-town.js` and `docs/house-types.js`.
The findings behind the landmarks, with page links, are in `BUILDINGS_RESEARCH.md`.

## Evidence

- **Outlines and names.** The Ordnance Survey five-foot plan of 1893-96. Landmarks were read by eye from the sheets. The 255 buildings that
  are on the plan but not in the set of mapped outlines were added in `data/maps/north-missing-buildings-1893.json`.
- **Later buildings.** The Court House, Technical Institute and Borough Theatre stand on plots that are empty in 1893. Their outlines come from
  the 1:12,500 sheet.
- **Churches and public buildings.** Dates, materials, towers and spires follow the Victoria County History of Essex, vol. 6, the list entries
  and the borough's conservation area papers.
- **Houses of the north-east.** Villas, verandas, bays and limes follow Newham's papers on
  [Woodgrange](https://www.newham.gov.uk/downloads/file/996/woodgrange-conservation-area-appraisals-and-proposals),
  its [design guide](https://newham.gov.uk/downloads/file/5164/woodgrange-design-guide-october-2022) and
  [Forest Gate](https://www.newham.gov.uk/downloads/file/920/forest-gate-conservation-area-appraisal-proposals).
- **Shops and pubs.** Kelly's Suburban Directory of 1896 (University of Leicester Special Collections) gives the number of tradesmen in each
  street, and names pubs that the plan marks only "P.H.". A pub is named only where street, side and corner agree. The same was done for 19
  pubs of Canning Town and Custom House.

## How a house gets its type

The mapped width, depth, projections, neighbours and distance from the street choose among cottage, plain terrace, bay-fronted terrace, tall
terrace, pair, villa and shop. The plan is therefore the evidence for size and grouping. Brick, bay form, porch, roof and garden edge vary
within a type and are typical of the street's date and class, not recorded for that house.

## Estimates and gaps

- Heights are estimates, apart from a few towers and spires. Which house in a street was a shop is a guess: only the number is from the directory.
- Five pubs in the directory could not be placed: Adam and Eve, Lord Raglan, Golden Fleece, Trossachs and Boleyn Tavern.
- All Saints, Forest Gate, St Mark's and the Friends' Meeting House in North Street are not modelled: their plots were not found.
- The Pawnbrokers' almshouses on Woodgrange Road were replaced in 1897-98. That change has not been checked.
- Rows mapped as one outline are cut into houses at even widths.
- Tree positions in the avenues are typical spacing along the street.

## Changes to earlier layers

- 171 coarse housing rows round Stratford were retired (`gone` in `docs/data/north-streets.json`). The 21 rows west of the Lea stay.
- The outfall sewer bank east of Abbey Mills was moved 6 to 16 m south and narrowed to match the plan: it had buried First Avenue.
- Buildings already present in other layers are listed in `data/maps/north-already-modelled.json` and are not raised twice.
