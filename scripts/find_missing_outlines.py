"""Buildings tinted on the five-foot plan that the traced outlines (EPFL) leave out, north of the borough.

The plan tints a building grey. The tint is measured against the paper about it, patches of 60 square metres and more that no outline
touches are kept, and each is squared up to its simplest outline. Glasshouses are cross-hatched, not tinted, and stay out.

    python3 scripts/find_missing_outlines.py       .world-bake/ne/missing-outlines.json, and one picture a window
"""
import json
import pickle

import cv2
import numpy as np
import shapely
from shapely.geometry import Polygon, box
from shapely.strtree import STRtree

from north_east_map import FIVE, WORK, squared

WINDOWS = [(x, z, x + 1000, z + 1000) for z in (-5100, -4100, -3100) for x in (-2700, -1700, -700, 300, 1300)]
CELL = 0.4


def main():
    outlines = pickle.loads((WORK / "footprints-wide.pickle").read_bytes())
    tree = STRtree(outlines)
    kept = []
    for i, b in enumerate(WINDOWS):
        rgb = squared(b, CELL, FIVE)
        grey = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        sheet = cv2.erode((grey > 3).astype(np.uint8), np.ones((41, 41), np.uint8))
        flat = cv2.medianBlur(grey, 9)
        small = cv2.resize(flat, None, fx=0.1, fy=0.1, interpolation=cv2.INTER_AREA)
        paper = cv2.resize(cv2.GaussianBlur(cv2.morphologyEx(small, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8)), (0, 0), 6), flat.shape[::-1])
        tint = ((paper.astype(int) - flat > 14) & (sheet > 0)).astype(np.uint8)
        tint = cv2.morphologyEx(cv2.morphologyEx(tint, cv2.MORPH_OPEN, np.ones((11, 11), np.uint8)), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
        have = np.zeros_like(tint)
        for k in tree.query(box(*b)):
            cv2.fillPoly(have, [np.int32((shapely.get_coordinates(outlines[k].exterior) - b[:2]) / CELL)], 1)
        left = tint & (1 - cv2.dilate(have, np.ones((9, 9), np.uint8)))
        left = cv2.morphologyEx(left, cv2.MORPH_OPEN, np.ones((13, 13), np.uint8))
        mine = []
        for c in cv2.findContours(left, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]:
            q = c[:, 0] * CELL + np.array(b[:2]) + CELL / 2
            if len(q) > 8 and (p := Polygon(q).buffer(0).simplify(1.0)).geom_type == "Polygon" and p.area > 60:
                mine.append(p)
        kept += mine
        for p in mine:
            cv2.polylines(rgb, [np.int32((shapely.get_coordinates(p.exterior) - b[:2]) / CELL)], True, (230, 0, 0), 3, cv2.LINE_AA)
        if mine:
            cv2.imwrite(str(WORK / f"missing{i}.jpg"), cv2.resize(rgb, (1400, 1400), interpolation=cv2.INTER_AREA)[:, :, ::-1])
        print(b, len(mine), [(round(p.centroid.x), round(p.centroid.y), round(p.area)) for p in sorted(mine, key=lambda p: -p.area)[:6]])
    (WORK / "missing-outlines.json").write_text(json.dumps([np.round(shapely.get_coordinates(p.exterior), 2).tolist() for p in kept]))


if __name__ == "__main__":
    main()
