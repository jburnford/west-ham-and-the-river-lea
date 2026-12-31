"""The Ordnance Survey plan, squared up to scene metres, for the country north and east of the borough.

Tiles are read from reference/nls-tiles; those beyond its edge (north of latitude 51.567, east of longitude 0.07) from
.world-bake/ne/tiles, the same three layers fetched from mapseries-tilesets.s3.amazonaws.com. Reproduced with the permission of the
National Library of Scotland (CC-BY). No picture of the plan is published.
"""
import warnings
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

import factory_map_sources as source

warnings.filterwarnings("ignore", message="Palette images")
ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / ".world-bake/ne"
FIVE, TWENTY_FIVE, SIX = "os-london-five-foot-1893", "os-25-inch-london", "os-six-inch-2nd"
ZOOM = {FIVE: 18, TWENTY_FIVE: 18, SIX: 17}


def _tile(layer, zoom, x, y):
    for root in (ROOT / "reference/nls-tiles", WORK / "tiles"):
        path = root / f"{layer}/{zoom}/{x}/{y}.png"
        if path.exists():
            a = np.asarray(Image.open(path).convert("RGBA"))
            return np.where(a[:, :, 3:] > 0, a[:, :, :3], 0).astype(np.uint8)
    return np.zeros((256, 256, 3), np.uint8)


def squared(bounds, cell, layer):
    """RGB on a grid of `cell` metres, north-west corner first; black where the layer has no sheet."""
    west, north, east, south = bounds
    source.tile = _tile
    canvas, _, to_pixel = source.mosaic((west - 60, north - 60, east + 60, south + 60), ZOOM[layer], layer)
    x, z = np.arange(west + cell / 2, east, cell), np.arange(north + cell / 2, south, cell)
    # The change of projection is smooth: work it out every 50 m or so and fill in between.
    gx, gz = np.linspace(x[0], x[-1], 40), np.linspace(z[0], z[-1], 40)
    p = to_pixel(np.stack(np.meshgrid(gx, gz), -1).reshape(-1, 2)).reshape(40, 40, 2).astype(np.float32) - 0.5
    fine = np.stack(np.meshgrid(np.linspace(0, 39, len(x)), np.linspace(0, 39, len(z))), -1).astype(np.float32)
    p = cv2.remap(p, fine, None, cv2.INTER_LINEAR)
    return cv2.remap(canvas, p, None, cv2.INTER_AREA if cell > 0.6 else cv2.INTER_LINEAR)
