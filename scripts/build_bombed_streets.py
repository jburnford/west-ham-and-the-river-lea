#!/usr/bin/env python3
"""Which houses and other buildings of 1900 in Canning Town had gone by May 1946, for docs/world/bombed.js.

    python3 scripts/build_bombed_streets.py <folder of National Grid plan tiles>

A building is counted as standing if most of its outline is tinted as a building on the first post-war Ordnance Survey plans
(National Library of Scotland, layer london_1940s, zoom 18; tiles named london_1940s_<x>_<y>.png). The result was compared by
eye with an aerial photograph of 10 May 1946 (Britain from Above, EAW000651): the cleared ground agrees. One thing differs.
The estate south of Vincent Street is on the plans, but in the photograph its ground is still empty, so all is gone there.
Buildings put up after 1900 are in neither state. Some houses were cleared before the war, for Silvertown Way for example.
Output: docs/data/bombed-1946.png, one byte for each square of ground: 0 where nothing is lost, else the height, in
sixteenths of a metre above -8, up to which the ground stays.
"""
import json
import math
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[1]
X0, X1, Z0, Z1 = 250, 1500, 650, 2000
PLAN, SQUARE = 0.5, 0.75  # metres
ESTATE = [(905, 1706), (1075, 1706), (1062, 1886), (808, 1886), (808, 1742), (905, 1742)]


def plan(folder):
    to = Transformer.from_crs(27700, 3857, always_xy=True)
    R, n = 20037508.342789244, 2**18
    def px(x, z):
        e, m = to.transform(538900 + x, 183209 - z)
        return (e + R) / (2 * R) * n * 256, (R - m) / (2 * R) * n * 256
    c = [px(x, z) for x, z in ((X0, Z0), (X1, Z0), (X1, Z1), (X0, Z1))]
    a0, a1, b0, b1 = (int(f(p[i] for p in c) // 256) for i in (0, 1) for f in (min, max))
    sheet = Image.new("RGB", ((a1 - a0 + 1) * 256, (b1 - b0 + 1) * 256))
    for x in range(a0, a1 + 1):
        for y in range(b0, b1 + 1):
            sheet.paste(Image.open(Path(folder) / f"london_1940s_{x}_{y}.png").convert("RGB"), ((x - a0) * 256, (y - b0) * 256))
    w, h = int((X1 - X0) / PLAN), int((Z1 - Z0) / PLAN)
    m = cv2.getPerspectiveTransform(np.float32([[p[0] - a0 * 256, p[1] - b0 * 256] for p in c]), np.float32([[0, 0], [w, 0], [w, h], [0, h]]))
    grey = cv2.medianBlur(cv2.warpPerspective(np.array(sheet), m, (w, h), flags=cv2.INTER_AREA), 7).astype(np.float32).mean(2)
    paper = cv2.blur(cv2.dilate(cv2.resize(grey, None, fx=0.25, fy=0.25), np.ones((25, 25))), (41, 41))
    tint = (grey / cv2.resize(paper, (w, h)) < 0.9).astype(np.uint8)
    return cv2.morphologyEx(tint, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))


def main():
    tint = plan(sys.argv[1])
    town = json.loads((ROOT / "docs/data/canning-town.json").read_text())
    def lot(h, front, back, side=0.0):
        (u0, u1), (v0, v1) = h["u"], h["v"]
        c, s = math.cos(h["turn"]), math.sin(h["turn"])
        return [(h["at"][0] + u * c + v * s, h["at"][1] - u * s + v * c) for u, v in ((u0 - side, v0 - front), (u1 + side, v0 - front), (u1 + side, v1 + back), (u0 - side, v1 + back))]
    def pixels(ring, square):
        return np.round((np.array(ring) - [X0, Z0]) / square).astype(np.int32)
    def standing(ring):
        q = pixels(ring, PLAN)
        x, y, w, h = cv2.boundingRect(q)
        if x < 0 or y < 0 or x + w > tint.shape[1] or y + h > tint.shape[0]:
            return None
        if cv2.pointPolygonTest(np.float32(ESTATE), tuple(np.mean(ring, 0).tolist()), False) >= 0:
            return False
        k = cv2.fillPoly(np.zeros((h, w), np.uint8), [q - [x, y]], 1)
        return (tint[y : y + h, x : x + w] * k).sum() >= k.sum() / 2
    lost, kept, record = [], [], {"houses": [], "buildings": [], "sheds": []}
    grow = lambda ring, d: [tuple(p) for p in np.array(ring) + d * (lambda v: v / np.maximum(1e-6, np.linalg.norm(v, axis=1, keepdims=True)))(np.array(ring) - np.mean(ring, 0))]
    for i, h in enumerate(town["houses"]):
        up = standing(lot(h, 0, 0))
        if up is None: continue
        ring = lot(h, max(1.0, h["forecourt"] + 0.4), max(1.0, h["yard"] + 0.4), 0.12)
        (kept if up else lost).append((ring if not up else lot(h, max(0.5, h["forecourt"] + 0.2), h["yard"]), h["y"]))
        if not up: record["houses"].append(i)
    for i, b in enumerate(town["buildings"]):
        up = standing(b["footprint"])
        if up is None: continue
        (kept if up else lost).append((grow(b["footprint"], 0.3 if up else 1.0), b["landscapeLift"]))
        if not up: record["buildings"].append(b["id"])
    for i, r in enumerate(town["sheds"]):
        up = standing(r["ring"])
        if up is None: continue
        (kept if up else lost).append((grow(r["ring"], 0.2 if up else 0.7), r["y"]))
        if not up: record["sheds"].append(i)
    out = np.zeros((int((Z1 - Z0) / SQUARE), int((X1 - X0) / SQUARE)), np.uint8)
    for ring, y in lost: cv2.fillPoly(out, [pixels(ring, SQUARE)], int(round((y + 0.2 + 8) * 16)))
    for ring, _ in kept: cv2.fillPoly(out, [pixels(ring, SQUARE)], 0)
    Image.fromarray(out).save(ROOT / "docs/data/bombed-1946.png", optimize=True)
    n = sum(1 for h in town["houses"] if standing(lot(h, 0, 0)) is not None)
    print(n, "houses of 1900 within the plan;", {k: len(v) for k, v in record.items()}, "gone;", out.shape)
    return town, record


if __name__ == "__main__":
    main()
