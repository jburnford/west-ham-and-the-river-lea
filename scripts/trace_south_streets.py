"""Trace the streets of Canning Town, Custom House and Silvertown from the OS five-foot plan (1893-96).

Every kerb and frontage is a line on the plan, so the street surface is the white space reached from inside a street
name without crossing one. Space wider than any street (yards, fields, foreshore) is taken out again. No modern map is
used. Writes data/maps/south-streets-1893.geojson (EPSG:27700). Reads the tile cache and the text layer in reference/.
"""
import json
import re
import sqlite3
import struct
from pathlib import Path

import cv2
import numpy as np
import shapely
from scipy import ndimage as ni
from shapely.geometry import Polygon, box, shape

from factory_map_sources import mosaic

ROOT = Path(__file__).resolve().parents[1]
E0, N0 = 538900, 183209
AREA = (-250, 590, 3750, 3500)
BLOCK, LAP = 500, 60
METRE = 0.3717  # ground size of a pixel at zoom 18, near enough for widths
HALF = 10.5  # metres: half the width of the widest street


def words():
    db = ROOT / "reference/epfl-london-os-text/londonos_texts_postcorrected.gpkg"
    c = sqlite3.connect(f"file:{db}?mode=ro&immutable=1", uri=True)
    x0, z0, x1, z1 = AREA
    for blob, text in c.execute(
            "select t.geom, t.label_corrected from londonos_claude_corrected t join rtree_londonos_claude_corrected_geom r "
            "on r.id = t.fid where r.maxx >= ? and r.minx <= ? and r.maxy >= ? and r.miny <= ?", (E0 + x0, E0 + x1, N0 - z1, N0 - z0)):
        g = shapely.from_wkb(blob[8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(blob[3] >> 1) & 7]:])
        text = (text or "").strip()
        r = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
        if len(r) < 4 or not re.fullmatch(r"[A-Z'. &]{4,}", text):
            continue
        a, b = sorted([np.hypot(*(r[1] - r[0])), np.hypot(*(r[2] - r[1]))])
        if 1.5 < a < 9 and b > 2.2 * a:
            yield g.centroid.x - E0, N0 - g.centroid.y


def block(bounds, seeds):
    image, to_world, to_pixel = mosaic(bounds)
    grey = image.astype(np.float32).mean(2)
    del image
    paper = ni.zoom(ni.percentile_filter(grey[::8, ::8], 75, size=15), 8, order=1)
    paper = np.pad(paper, [(0, max(0, grey.shape[i] - paper.shape[i])) for i in (0, 1)], mode="edge")[:grey.shape[0], :grey.shape[1]]
    free = ~ni.binary_dilation(paper - grey > 24)
    label, _ = ni.label(free)
    size = np.bincount(label.ravel()) * METRE ** 2
    p = to_pixel(seeds).round().astype(int)
    p = p[((p > 4) & (p < np.array(grey.shape[::-1]) - 5)).all(1)]
    hit = set()
    for x, y in p:
        hit.update(np.unique(label[y - 3:y + 4, x - 3:x + 4]).tolist())
    hit = [v for v in hit if v and size[v] > 40]
    street = np.isin(label, hit)
    # Letters, levels and tram rails leave holes and cuts; close them, then take out whatever is too wide to be a street.
    k = lambda m: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * round(m / METRE) + 1,) * 2)
    street = cv2.morphologyEx(street.astype(np.uint8), cv2.MORPH_CLOSE, k(1.3))
    wide = cv2.distanceTransform(street, cv2.DIST_L2, 5) * METRE > HALF
    street[cv2.dilate(wide.astype(np.uint8), k(HALF + 1.5)) > 0] = 0
    street = cv2.morphologyEx(street, cv2.MORPH_OPEN, k(1.4))
    contours, tree = cv2.findContours(street, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for i, c in enumerate(contours):
        if tree[0][i][3] >= 0 or len(c) < 8:
            continue
        holes, j = [], tree[0][i][2]
        while j >= 0:
            if len(contours[j]) > 40:
                holes.append(to_world(contours[j][:, 0].astype(float)))
            j = tree[0][j][0]
        g = Polygon(to_world(c[:, 0].astype(float)), holes).buffer(0.2)
        out += [q for q in shapely.get_parts(shapely.simplify(g, 0.3).buffer(0)) if q.geom_type == "Polygon" and q.area > 60]
    x0, z0, x1, z1 = bounds
    return shapely.intersection(np.array(out, object), box(x0 + LAP / 2, z0 + LAP / 2, x1 - LAP / 2, z1 - LAP / 2)) if out else np.array([])


def main():
    seeds = np.array(list(words()))
    parts = []
    x0, z0, x1, z1 = AREA
    for x in range(x0, x1, BLOCK):
        for z in range(z0, z1, BLOCK):
            b = (x - LAP / 2, z - LAP / 2, min(x + BLOCK, x1) + LAP / 2, min(z + BLOCK, z1) + LAP / 2)
            try:
                parts += [g for g in block(b, seeds) if not g.is_empty]
            except FileNotFoundError as error:
                print("no tiles:", b, error)
    street = shapely.simplify(shapely.union_all([g.buffer(0.9, quad_segs=2) for g in parts]), 0.2).buffer(0.9, quad_segs=2).buffer(-1.8, quad_segs=2)
    street = shapely.simplify(street, 0.45).buffer(0)
    street = [g for g in shapely.get_parts(street) if g.area > 250 and g.length / 2 > 4 * np.sqrt(g.area) * 0.35]
    print(len(seeds), "names;", len(street), "pieces;", round(sum(g.area for g in street) / 1e4, 1), "ha")
    ring = lambda r: [[round(E0 + x, 2), round(N0 - z, 2)] for x, z in shapely.get_coordinates(r)]
    features = [{"type": "Feature", "properties": {}, "geometry": {"type": "Polygon", "coordinates": [ring(g.exterior), *[ring(h) for h in g.interiors if Polygon(h).area > 25]]}} for g in street]
    (ROOT / "data/maps/south-streets-1893.geojson").write_text(json.dumps({
        "type": "FeatureCollection", "name": "south-streets-1893", "crs": {"type": "name", "properties": {"name": "EPSG:27700"}},
        "evidence": "Street surfaces between the lines of the OS five-foot plan, 1893-96, found from the printed street names; about 1 m. "
                    "Tiles: National Library of Scotland. Text positions: EPFL reading of the same plan.",
        "features": features}, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
