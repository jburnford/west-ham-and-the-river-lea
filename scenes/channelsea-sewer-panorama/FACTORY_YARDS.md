# Factory working surfaces

Current eastern-strip checkpoint: 91 working surfaces, 34 wear routes and 168
stock groups, with twenty mapped open cells at Victoria Stone Works. The three
wharf additions and the earlier depot/stores/Globe-Victoria yards contain no
stock. See the latest continuation below; earlier totals and browser revisions
are dated checkpoints.

29 September cooperage continuation: a separately recorded OS/Goad envelope
restores the Chippindale cooperage yard omitted from the original industrial
parcels. Yard 96401 belongs to factory site 964 and supplies about 3,946 m² of
working surface after building, road, river and chimney exclusions. Two small
timber groups and the surface finish remain interpretations. The register is
`data/maps/sugar-house-footprint-alignment.json`; the western checkpoint had 83 yard
surfaces. The western continuation regenerates their exclusions for 521 ranges,
the reconciled riverbank and narrower Sugar House Lane: 35 clear wear routes
and 160 stock groups. The western register also restores yard 94701 between
Dane, Winstone, Wildash, the river and lane, with no added equipment or stock.

The Crystal Wharf / Barber continuation restores two further OS/Goad working-ground
envelopes, yards 96402 and 96403, in
`data/maps/crystal-barber-footprint-alignment.json`. These are working surfaces,
not cadastral or single-occupier claims. Building, road, water and chimney
exclusions follow the corrected scene; no stock or equipment is added. Current
totals at that checkpoint were 85 yards, 35 wear routes and 160 stock groups.
The High Street starch/tin-box/confectionery continuation regenerates exclusions
for 533 ranges: 85 yards, 36 clear wear routes and 159 stock groups.
The Bow Bridge continuation regenerates exclusions for 535 ranges, 90 chimneys
and the locally reconciled River Lea bank. Counts remain 85 yards, 36 clear wear
routes and 159 stock groups.
The Hunt soap-works continuation rebuilds exclusions for 538 ranges and the
two-control bank correction: 85 yards, 36 clear wear routes and 160 stock groups.
The count change follows regeneration of existing stock placement; no new yard
envelope or historical equipment claim is introduced.
Lascelles / Ultramarine regenerates those exclusions for six corrected ranges
and the revised southern lane control: 85 yards, 38 clear wear routes and 160
stock groups. No additional yard envelope is introduced.
Williams / French Asphalte regenerates exclusions for 539 ranges, the corrected
chimneys and two lane controls: 85 yards, 36 clear wear routes and 161 stock
groups. These count changes follow deterministic placement against the corrected
obstacles. Broader Williams/Asphalte/Lascelles/Ultramarine working-ground envelopes
still need a separate OS parcel review; this pass adds no yard envelope.
The refinery/printing pass regenerates exclusions for 544 ranges and the local
lane/passage correction: 85 yards, 37 clear wear routes and 160 stock groups.
No new yard envelope is added; counts follow the regenerated obstacle exclusions.

The Kendrick/Usher pass regenerates exclusions for 546 ranges, the mapped Usher
chimney and two local lane controls: 85 yards, 36 clear wear routes and 160 stock
groups. No yard envelope is added; counts follow corrected obstacle exclusions.

Northern Three Mills regenerates exclusions for 547 ranges, the corrected engine
chimney and works passage: 85 yards, 36 clear wear routes and 160 stock
groups. No new yard envelope or stock interpretation is introduced.

Southern Three Mills updates the eight corrected building exclusions. Its tank
review exposed a barrel group inside a vessel: the generator and check now
exclude every modeled tank, extending the previous Oil Wharf-only rule. The
regenerated 85 yards, 36 routes and 160 stock groups clear all tank circles.

The House/Clock Mill and wharf continuation refreshes exclusions for the eight
corrected ranges, the mill-court bend and eastern footpath. Counts remain
85 surfaces, 36 clear routes and 160 stock groups; all factory tanks remain
excluded. No working-yard envelope or additional stock type is introduced.

Ratner/Albion refreshes exclusions around the mapped courts and removes the
unsupported soap-yard building/chimney obstacles. Existing yard envelopes remain.
The regenerated layer has 85 surfaces, 36 clear routes and 161 stock groups;
one additional group fits the corrected open space. Stock remains typological.

The first yard refinement replaces the repeated four-metre mud texture and
grid-based colour noise on industrial parcels. A single district surface map
now gives each yard uneven, non-repeating colour, dirt at building edges,
patches of damp ground and restrained wear across clear access space. Cinder,
earth and stone-dust palettes distinguish groups of works. The texture is applied
directly to the existing land meshes, receives their shadows and follows their
levels. No overlapping yard planes or additional surface triangles are needed.

Exposed yard-to-grass margins now fade inward with an irregular, varying width,
rounding off the squared parcel corners. The old rectangular tint beneath the
yard atlas is removed so it cannot show through the transition. Building and
holder edges, water, roads, stock groups and access wear are protected from this
softening. The eroded surface margin is interpretive; source parcel geometry
remains unchanged.

The geometry comes from the existing industrial GIS parcels, western wharf
context and registered factory/frontage footprints. Yard surfaces are cut away
from buildings, holder rings, mapped roads and water. Some source parcels and
registered ranges do not align completely: this pass does not invent a new
site boundary to hide those registration discrepancies. In particular, the
Sugar House surroundings still need the parcel/building alignment review.

Small timber stacks, barrels, crates, pipes and coal/stone piles stand near
factory ranges in clear yard space. Placement is deterministic, sparse and
checked against buildings, roads, water, holders, mapped chimney bases and the wear routes. These are
**typological interpretations**, as are the surface materials, damp patches and
wear. They are not traced historical stockpiles, surveyed gateways or evidence
that every mapped industrial parcel was entirely hard-surfaced. Precise gates,
boundary walls, loading arrangements and paving need site-specific evidence.

New Imperial Saw Mills (site 797) now has 256 timber stacks across its
restored full yard. The waterside follows the engraving in the Timber Trades
Journal of 23 February 1895, p. 300: logs piled along the water, two travelling
steam cranes on rails, open barges, chained rafts, the name board and the arched
roof of the iron mill. Evidence and estimates are in
`data/maps/sawmill-wharf.json`; `docs/sawmill-yard.js` draws it. Deals and thinner boards have varied
lengths, heights and widths, bearers beneath them, and crosswise spacers between
layers. Rows align with the mapped mill ranges and leave working aisles and
vacant positions. Their exact dimensions, contents and arrangement are modelling
choices, not a transcription of stock shown on a historical plan. The author's
27 September map prompted restoration of the original GIS feature 797, which
had been clipped at scene x=-1050. Its full boundary agrees with the labelled
timber yard on the archived NLS map; it takes precedence over the anonymous
western context polygon without extending into the Oil Wharf south of the road.

The [Goad refinement](GOAD_REFINEMENT.md) updates the sawmill building cuts and
recalculates stock positions; individual stacks remain interpretive.

Six internal line traces follow the parallel yard tracks and curved branches
on the OS map. Ten visible pieces remain after clearing registered buildings,
roads and water. Their paired rails, gauge and sleepers are inferred; the map
has not established motive power or a connection to the Great Eastern Railway.
Stacks leave at least three metres to the track centrelines. The old
`oilwharf-6` rectangular building envelope was a misreading of the western
linear feature: it is removed from rendered buildings, with the former record
preserved under `reclassifiedFeatures` in the authored factory register.

The road separating the sawmill and Oil Wharf is corrected to **Cook’s Road**,
as labelled on the map and corroborated by sections 3.1.6–7 of the
[Wessex Archaeology / Crossrail XPM09 building survey](https://learninglegacy.crossrail.co.uk/wp-content/uploads/2020/01/C262-PML-XPM09-Pudding-Mill-Lane-Non-listed-Built-Heritage-Recording-Report.pdf).
The same survey identifies the oil wharf as Rowatts Wharf in the 1894–5 directory,
but notes its absence from later directory entries; this pass does not assign
that company confidently to the c1900 scene.

28 September Oil Wharf continuation: a separate reviewed working envelope now
occupies the oil yard south of Cook’s Road, with six interpreted barrel groups.
Four mapped petroleum tanks and the northern disused tank exclude yard surfaces,
stock and flat-plan masks. Building blocks previously covering open ground are
removed. See [FOOTPRINT_ALIGNMENT.md](FOOTPRINT_ALIGNMENT.md); the source and
boundary interpretation are in `data/maps/oil-wharf-footprint-alignment.json`.

The timber-yard trace and source ledger is `data/maps/sawmill-yard.json`.
`python3 scripts/review_sawmill_map.py` produces the source-map overlay: restored
parcel in green, track lines in red and interpreted stock in blue. Next reviews
for this sheet are lime/cement wharf apparatus,
roadside houses and the East London Soap Works boundaries. Track-end/gate detail
needs closer source comparison before adding carts or loading equipment.
Use <http://localhost:4175/?view=sawmill-yard> for the new timber-yard view.

Implementation: `scripts/build_factory_yards.py`, `docs/data/factory-yards.json`
and `docs/factory-yards.js`. Rebuild the data after changing site, building or
street geometry, then run `scripts/build_scene_manifest.py` so browser asset
versions remain coherent.

Validation: `python3 scripts/check_factory_yards.py` checks polygon validity,
surface overlap and circulation/stock clearances. The fixed cameras in
`scripts/review_factory_buildings.py` cover City Mills, Sugar House Lane,
Three Mills, both gasworks and the original bridge view. Before/after captures
are kept in the local `review/` folder. Preview Sugar House Lane at
<http://localhost:4175/?view=sugar>.


The Bow Flour/rubber/felt continuation regenerates exclusions for 545 ranges,
two corrected chimney locations, the removed domestic process chimney and local
Bow Road/wharf-bank corrections. Counts remain 85 yard surfaces, 36 wear routes
and 161 stock groups. No additional yard envelope is introduced.

The Cook/Bow/Magnet/lime continuation updates exclusions for 48 corrected
ranges, four Cook chimneys, two fitted lime kilns and the local road/bank
changes. Kiln bodies now exclude loose stock and wear routes. Final counts:
85 yard surfaces, 38 wear routes and 153 stock groups. Housing remains
196 rows, 3,204 houses and 3,191 rear yards.

The mill/brush/brewery/mineral-water continuation updates exclusions for twenty
corrected ranges, three moved chimneys and the separate Marshgate approaches.
The brewery court stays open; the church is no longer covered by mineral-water
factory models. Yards: 85 surfaces, 35 wear routes, 153 stock groups. Housing
remains 196 rows, 3,204 houses and 3,191 rear yards.

Jeffrey/Marshgate/Alderson continuation regenerates exclusions for544 ranges,
three corrected chimney bases and the reviewed northern Marshgate lane:
85 yard surfaces,36 clear wear routes and153 stock groups.

The Ritchie/Crown/western-trades pass rebuilds exclusions for all 544 ranges,
including the complete Crown roof 609 and the corrected local road approaches.
Totals are 85 surfaces, 37 clear wear routes and 151 stock groups.


## Eastern Channelsea strip checkpoint — 30 September 2026

The rebuilt layer has **88 working surfaces, 32 clear wear routes and 168 stock
groups**, with exclusions regenerated for 681 building ranges and the corrected
local road, banks and watercourses. Three additional stock-free working
envelopes restore the Stratford Market goods/coal depot, Abbey Stores Yard and
shared Globe Mill/Victoria Stone riverside compound. These are mapped working
ground interpretations, not roofs, cadastral parcels or exact tenancy claims.
No stock is added to any of the three new yards. Building, road, water,
chimney and siding clearances remain required.

The paired register is `data/maps/east-channelsea-context-alignment.json`.
Eleven siding paths form fourteen rendered segments following the native OS
depot fan, with connected junctions saved in `east-depot-junctions.json`. A
shared 130 m level approach keeps the rails above both existing branch banks
and ballast at 5.5 m formation height and 5.96 m rail-top height; a 240 m grade
then descends outward through the depot. The layer includes 10,259 clipped
formation triangles, and 408 rail-bank clearance checks pass. Their rendered
gauge is an interpreted 1.435 m with 2.4 m sleepers; rail section, elevation,
gradient and paired track spacing remain modelling estimates. The revised
depot join was visually inspected and passed. Three isolated local water polygons
restore the two moat sections and eastern chemical-works drain. Fifteen
controls correct the existing eastern Channelsea bank beside solid mapped
walls, retaining the opposite bank and channel terminals.

The separate northwestern running line is integrated from repository
GIS in `north-london-connection.json`; native OS confirms its passage under the
Great Eastern into the Stratford Low Level/Woolwich corridor. The interpreted
3 m lower formation and existing 8.5 m upper formation yield 4.39 m rail-head-to-
soffit clearance. The bounded GE append and earth opening preserve its earlier
route/station prefix, with abutment faces closing the new cut. These are
running lines, distinct from the fourteen depot siding segments.

Eight streets now have bounded native-map corrections: Bridge Road, Barnby, St Thomas,
Hotham, Randal, Canning, Leywick and Morley. The paired housing review has
18 native roof-body corrections, two exact preserved corner bodies and
four suppressed duplicates over unshaded rear gardens. The
Barnby follow-up is complete and the housing rebuild passes: 192 rows, 3,034
estimated houses, 2,991 rear yards, 2,899 sculleries and 2,787 privies. Yard
exclusions have been regenerated against these final house bodies.

Railway/context integration is complete. Eight eastern building views and the
three final railway views passed and were visually inspected. Final combined
validation and the browser-confirmed revision are recorded below.


Final verification, 30 September 2026: **54 geometry/preservation checks pass,
with no new failures**. The remaining High Street frontage01/roads failure is
pre-existing: its 134.175 m² overlap was reproduced using only pre-integration
commit `3be0a50`. It needs a separate review. All eleven final SwiftShader views
passed without browser or shader errors and were visually inspected, including
the northwest connection, underpass and depot throat. Reports are
`review/east-channelsea-validation.json` and
`review/east-channelsea-alignment-checks.json`.

Final asset revision: **`00f727032dd6`**. All 25 module and 139 asset hashes match;
the browser confirmed that revision. Regional context has 234,354 visible source
features in 115 tiles (4.00 MB). River geometry has 22 source features,
604,191 vertices and 1,188,366 triangles. Yards retain 88 surfaces, 32 wear routes
and 168 stock groups. Housing has 192 rows, 3,034 estimated houses, 2,991 rear
yards, 2,899 sculleries and 2,787 privies. Housing/context preparations are
byte-idempotent. Local preview remains on port 4175; no deployment or commit.

## 30 September continuation: wharf ground and open working cells

`east-wharf-yards.json` adds the visible open working ground at Stratford Wharf
(9007, 1,668.07 m²), Caledonian Wharf (9005, 1,517.18 m²) and Halling Wharf
(9006, 1,081.53 m²). Native OS traces follow the exposed ground around roofs and
rear plots; these are not claims about complete tenure boundaries. All supplied
building outlines are excluded, including roofs not yet represented in 3D.
The final surfaces also clear rendered buildings, roads and water. Existing
yards retain priority: all 88 earlier yard records and their stock remain exact.
The total is 91 surfaces, 34 clear interpreted wear routes and 168 stock groups.
None of the three new wharves receives inferred commodity stock.

`victoria-stone-working-grid.json` registers the twenty unshaded working cells
at Victoria Stone Works as 30 native line intersections and 49 unique boundary
segments. Their union is 892.79 m². The renderer draws the boundaries on the
existing ground atlas. It adds no roof, slab or apparatus elevation; the exact
production equipment and construction material remain unresolved. Line width,
colour, wharf surface material and wear are display interpretations.

Preparation/check scripts are `prepare_east_wharf_yards.py`,
`check_east_wharf_yards.py`, `prepare_victoria_stone_grid.py` and
`check_victoria_stone_grid.py`. Both preparations reproduce their registers
exactly. Checks cover native registration, open-cell topology, all source roofs,
roads, water, tracks and the unchanged earlier yards. Native review images are
`reference/footprint-model-alignment/east-wharf-yards-os.png` and
`victoria-stone-working-grid-{raw,after}.png` in the same directory.

Final validation: all nine targeted checks and six browser views pass at
`6d92fd6dcc67`; no browser or shader errors. Railway station corrections retain
the exact earlier yard and siding records. See the latest continuation in
`FOOTPRINT_ALIGNMENT.md` for station evidence and remaining source gaps.
