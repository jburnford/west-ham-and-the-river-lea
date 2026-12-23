# Guano wharf shoreline correction

The first May 1900 Goad placement left the unfinished wooden pier entirely outside the existing high-water polygon, 11.72 m from it. The five-foot OS mosaic shows the landward edge of the gravel foreshore substantially inland of the coarse six-inch shortcut.

`data/maps/silvertown-anglo-shoreline.geojson` retains two measured pixel locations, their raw BNG coordinates and all 25 cached tile hashes. The short replacement spans original north-bank indices 19–21, retains both end joins, and replaces intermediate coarse vertex 20. The original native pixels remain in `thames-barking-traces.json`, including the matching original masonry-quay route. The built quay also retains `priorRoute`. This reuses Lyle's refinement machinery, with an optional end index for a replacement span; spans must be ordered from east to west to preserve original indices.

Water and foreshore each increase by 6,325.809 m². The unfinished pier then lies 96.923% inside the high-water polygon; the remainder is its shore connection. Every reconstructed factory remains clear of mapped water. This does not establish bathymetry, construction deck height, tide propagation or flood behaviour. The source OS date predates Goad, and the circa 1893 layer's individual sheet date is conditional.

Generated mesh counts change from 9,838 to 9,851 vertices and 16,152 to 16,182 triangles. Ground cuts change locally at the bank; original landscape, flood and river-system assets are unchanged. Lyle's public JSON changes only its Thames input hash; its geometry is byte-for-byte equal after excluding `inputHashes`.

Rebuild in order:

```sh
python3 scripts/build_thames_barking.py
python3 scripts/build_silvertown_lyle.py
python3 scripts/build_silvertown_anglo.py
python3 scripts/build_scene_manifest.py
```
