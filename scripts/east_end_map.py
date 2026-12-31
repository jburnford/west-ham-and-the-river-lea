"""The Ordnance Survey maps of the eastern end, squared up to scene metres.

Tiles are in reference/east-end/tiles (scripts/fetch_east_end_tiles.py). Reproduced with the permission of the National Library of
Scotland (CC-BY). No picture of a map is published. Scene metres: x = easting - 538900, z = 183209 - northing.
"""
import math
import warnings
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from pyproj import Transformer

warnings.filterwarnings("ignore", message="Palette images")
ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / ".world-bake/east"
TILES = ROOT / "reference/east-end/tiles"
AREA = (2900, 500, 7100, 3800)
E0, N0 = 538900, 183209
# name -> (folder in the bucket, zoom)
LAYERS = {"london25": ("25_inch/london", 18), "essex25": ("25_inch/essex", 18), "five": ("london_1890s", 18), "six": ("os/6inchsecond", 17), "gap25": ("25_inch/holes_england", 18), "kent25": ("25_inch/kent", 18)}
to_lonlat = Transformer.from_crs(27700, 4326, always_xy=True)
to_grid = Transformer.from_crs(4326, 27700, always_xy=True)


def to_tile(p, zoom):
    """Scene metres to tile numbers with fractions."""
    p = np.asarray(p, float).reshape(-1, 2)
    lon, lat = to_lonlat.transform(p[:, 0] + E0, N0 - p[:, 1])
    n = 2**zoom
    lat = np.radians(lat)
    return np.column_stack([(np.asarray(lon) + 180) / 360 * n, (1 - np.arcsinh(np.tan(lat)) / math.pi) / 2 * n])


def tile_range(layer, area=AREA):
    a, b, c, d = area
    t = to_tile([(a, b), (c, b), (c, d), (a, d)], LAYERS[layer][1])
    return int(t[:, 0].min()), int(t[:, 0].max()), int(t[:, 1].min()), int(t[:, 1].max())


def _tile(layer, x, y):
    path = TILES / layer / str(LAYERS[layer][1]) / str(x) / f"{y}.png"
    if path.exists() and path.stat().st_size:
        try:
            a = np.asarray(Image.open(path).convert("RGBA"))
            return np.where(a[:, :, 3:] > 0, a[:, :, :3], 0).astype(np.uint8)
        except OSError:
            pass
    return np.zeros((256, 256, 3), np.uint8)


def squared(bounds, cell, layer):
    """RGB on a grid of `cell` metres, north-west corner first; black where the layer has no sheet."""
    west, north, east, south = bounds
    x0, x1, y0, y1 = tile_range(layer, bounds)
    canvas = np.vstack([np.hstack([_tile(layer, x, y) for x in range(x0, x1 + 1)]) for y in range(y0, y1 + 1)])
    x, z = np.arange(west + cell / 2, east, cell), np.arange(north + cell / 2, south, cell)
    gx, gz = np.linspace(x[0], x[-1], 40), np.linspace(z[0], z[-1], 40)
    p = (to_tile(np.stack(np.meshgrid(gx, gz), -1), LAYERS[layer][1]) - [x0, y0]) * 256 - 0.5
    fine = np.stack(np.meshgrid(np.linspace(0, 39, len(x)), np.linspace(0, 39, len(z))), -1).astype(np.float32)
    p = cv2.remap(p.reshape(40, 40, 2).astype(np.float32), fine, None, cv2.INTER_LINEAR)
    return cv2.remap(canvas, p, None, cv2.INTER_AREA if cell > 0.6 else cv2.INTER_LINEAR)


def best(bounds, cell):
    """The 25-inch sheets of the 1890s, one filling in for another; where they leave a strip (about x 5690 to 6060, south of z 1480)
    the later 25-inch sheet, whose outlines are compared by eye with the six-inch map of the 1890s before anything is drawn from them."""
    image = squared(bounds, cell, "london25")
    for layer in ("essex25", "kent25", "gap25"):
        bare = cv2.dilate((image.max(2) < 30).astype(np.uint8), np.ones((3, 3), np.uint8))
        bare = cv2.morphologyEx(bare, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8)) > 0
        if bare.any():
            other = squared(bounds, cell, layer)
            image[bare] = other[bare]
    return image


def hatched(bounds, cell=0.25):
    """Where the plan is ruled or stippled as roofed: dark marks closer together than about a metre and a half, over a wide enough patch."""
    image = best(bounds, cell)
    grey = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY).astype(np.float32)
    paper = cv2.medianBlur(cv2.resize(grey, None, fx=0.1, fy=0.1, interpolation=cv2.INTER_AREA).astype(np.uint8), 31).astype(np.float32)
    ink = grey - cv2.resize(paper, grey.shape[::-1], interpolation=cv2.INTER_LINEAR) < -28
    k = lambda m: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(m / cell) | 1,) * 2)
    shut = cv2.morphologyEx(np.pad(ink.astype(np.uint8), 20), cv2.MORPH_CLOSE, k(1.6))[20:-20, 20:-20]
    return cv2.morphologyEx(shut, cv2.MORPH_OPEN, k(3.0))
