# Thames from Bow Creek to Barking

The main scene now continues east past Silvertown, around Woolwich and Gallions
Reach, to Barking Reach. It includes Barking Creek's mouth and approximately a
kilometre of the creek. Select **Thames** in the destination menu. Knight's works
can also be viewed directly from the river.

## Shoreline evidence

The source is the repository's OS six-inch second-edition layer selected in the
[map viewer](../../docs/maps/index.html#14.0/51.50353/0.02292/on:six-inch-2nd/v:industry-1893,westham-1911).
Both high-water banks and low-water edges were traced in native mosaic pixels.
The [trace file](../../data/maps/thames-barking-traces.json) preserves those
points and modelling assumptions. Projection uses the exact XYZ tile origin,
Web Mercator to British National Grid transformation and the scene's existing
BNG origin, E538900 N183209. It does not use a screenshot affine fit.

The local source archive is `reference/thames-barking-2026-10-10/`. It contains
the 3840 × 2048 mosaic, registration, individual source tile hashes, inspection
crops and a trace overlay. `scripts/prepare_thames_reference.py` assembles the
120 source tiles, reusing the repo cache. The layer spans 1888–1913 with varying
sheet dates; individual sheet dates still need checking. The trace is an
approximate reading of this selected mosaic, not a uniform 1900 survey.
Small crossings of manually read low-water and quay lines are clipped inside
the high-water bank and their reconciled area is recorded in the public data.

## Native scene geometry

`scripts/build_thames_barking.py` produces the public indexed bed and bank mesh,
water polygons and sparse cuts to existing display ground. About 4.89 km² of
mapped high-water surface includes about 0.69 km² between the high- and low-water
lines. The extension overlaps the former Thames mouth by about 51,300 m², so it
connects to Bow Creek. Western and eastern river cuts and the upstream creek
cut remain open, without artificial bank caps across the water.

The adapter in `docs/thames-barking.js` clips only intersecting display-ground
triangles and preserves their outside pieces with the original interpolated
heights. It also cuts the regional flat ground and water-plan overlay. Original
terrain and flood inputs remain intact. Baseline landscape comparison mode
retains its original geometry. Navigation and the expanded plan now reach
Barking; the existing regional building raster keeps its original coverage.

The new water uses the existing reflective tidal material and tide control.
Mapped mud flats emerge at low water. Bed depth, bank crests, foreshore gradients
and the limited masonry quay treatment are estimates. The narrow 10 m bank belt
blends into the prior land surface; it does not raise the wider marsh. One tide
stage applies throughout the display. Tide propagation, surveyed bathymetry,
lock operation and calibrated flooding are outside this extension.

## Verification

Run `python3 scripts/build_thames_barking.py --check` to check source hashes,
valid shoreline polygons, old-mouth connectivity, Barking coverage, upward
triangle normals and complete bed coverage. `scripts/check_thames_ground.mjs`
checks five channel and four foreshore points against the assembled ground,
and verifies that upstream triangles remain unchanged.

`scripts/review_thames_barking.py` captures four low-water views, a matching
high-water view and Abbey Mills. It checks the shared tide, Barking navigation,
the narrow viewport, Knight's 36 ranges, the existing 1,219 factory ranges and
12 coal vessels. Screenshots and review metadata remain in the ignored local
`review/thames-barking/` directory.
