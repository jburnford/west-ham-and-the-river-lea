# Plaistow Wharf quay correction

The coarse six-inch Thames bank crossed part of Lyle’s raw-sugar warehouse.
A corrected native G34 wall trace reduced that discrepancy; a five-foot OS
review established the remaining local shoreline correction. Two points on
the quay edge replace the straight segment between the original northern-bank
vertices [659,1061] and [688,1082]. Original endpoints and the complete native
trace are retained. The masonry quay face follows the same inserted points.

The new register `data/maps/silvertown-lyle-shoreline.geojson` stores British
National Grid coordinates, reversible mosaic pixels, tile origin, source
layer and all 36 source tile hashes. The builder checks their projection and
source bytes before applying the insertion.

The correction reduces high-water surface and foreshore area by 549.308 m².
The bed mesh changes from 9,839 to 9,838 vertices and from 16,156 to 16,152
triangles. Shared tide levels, channel-depth assumptions, open cuts, upstream
indices and the core terrain/flood inputs remain unchanged.

The sparse background and river-system edge files remain byte-identical.
Only the Thames indexed positions, indices, sediment, geometry metadata and
regional display-ground outlines are regenerated.

Rebuild with `python3 scripts/build_thames_barking.py`, then
`python3 scripts/build_scene_manifest.py`. Check with the builder’s `--check`
mode and `node scripts/check_thames_ground.mjs`. If Lyle is also present, rebuild
`python3 scripts/build_silvertown_lyle.py` before the manifest because it records
the Thames metadata hash. This correction has a separate branch commit.
