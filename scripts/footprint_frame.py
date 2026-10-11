"""One frame for the whole scene: the NLS OS five-foot mosaic.

The author's 1891-96 footprint GeoPackage (london_buildings_1891-96_corr_v1.gpkg and its
project extracts) sits 1.95 m west and 0.16 m north of the NLS mosaic that every road, river,
bank, railway and spot height is traced on. Measured in 29 windows of 120 m across the model
(standard deviation 0.04 m, no rotation or scale): a pure translation, recorded with the windows in
data/maps/footprint-frame-correction.json. Anything read from the GeoPackage or its extracts
must pass through to_scene() (scene x east, z south) or bng_to_scene_bng() (BNG metres).
"""
from shapely.affinity import translate

DX, DZ = 1.95, -0.16        # scene metres: east, south
E0, N0 = 538900, 183209     # scene origin in EPSG:27700

# affine_transform() matrix from extract BNG straight to corrected scene x/z.
BNG_TO_SCENE = [1, 0, 0, -1, -E0 + DX, N0 + DZ]


def to_scene(geometry):
    """Shift a GeoPackage-frame geometry already in scene x/z into the mosaic frame."""
    return translate(geometry, DX, DZ)


def bng_to_scene_bng(geometry):
    """Shift a GeoPackage-frame geometry in BNG metres into the mosaic frame (northing up)."""
    return translate(geometry, DX, -DZ)


def to_gpkg_frame(geometry):
    """Undo to_scene(), for comparisons with figures recorded in the GeoPackage frame before task I."""
    return translate(geometry, -DX, -DZ)


def moved_by_shift(before, after, tolerance=.002):
    """True if coordinate list `after` is `before` moved by the task I shift (to `tolerance` metres)."""
    return len(before) == len(after) and all(abs(a[0]+DX-b[0]) <= tolerance and abs(a[1]+DZ-b[1]) <= tolerance
                                             for a, b in zip(before, after))


def recut_ids(root):
    """Model ids whose outline task I re-cut or re-clipped (data/maps/footprint-frame-correction.json)."""
    import json
    record = json.loads((root/'data/maps/footprint-frame-correction.json').read_text())
    return {c['item'].split()[-1] for c in record.get('recut', [])}
