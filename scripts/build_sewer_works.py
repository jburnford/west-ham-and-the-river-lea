#!/usr/bin/env python3
"""The Northern Outfall Sewer between Stratford High Street and Manor Road, corrected to the OS five-foot plan of 1893.

    python3 scripts/build_sewer_works.py

1. Its bank is whole where the road to the chemical works climbs over it (31.6 ft on the road, 31.4 ft on the bank
   beside it). An earlier reading had cut the bank for a street passing underneath.
2. One long bridge, from about x 205 to x 270, takes it over the Woolwich branch and Manor Road together. The plan has no
   bank slopes there, and small piers along both sides.
3. The walkway on its top. Built between the plan of 1893, which does not show it, and J. J. Terrett's pamphlet of 1902.
   Howarth and Wilson, West Ham (1907): "Part of the top has a pathway and seats". Which part is inferred from Terrett's
   view (gasworks to the right, pumping station to the left, two chemical works behind, a soap factory in front): the
   stretch from the road by the Stirling and Phoenix works west to High Street.

Writes docs/data/sewer-works.json, applied by docs/sewer-works.js after docs/borough-railways.js.
"""
import json
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon

ROOT = Path(__file__).resolve().parents[1]
read = lambda p: json.loads((ROOT / p).read_text())
sewer = read("docs/data/ground-plan.json")["neighbourhood"]["sewer"]
infra, rails = read("docs/data/infrastructure.json"), read("docs/data/borough-railways.json")["sewer"]
gone = set(rails["drop"])
banks = np.array([t for i, t in enumerate(infra["sewerBanks"]) if i not in gone] + rails["add"], float)
plan = shapely.polygons(banks[:, :, [0, 2]])
CREST, HALF = sewer["height"], sewer["crestWidth"] / 2
route = LineString(rails["route"])


def bank_height(points):
    """Height of the bank as first drawn, 0 beyond its foot."""
    tree, out = shapely.STRtree(plan), np.zeros(len(points))
    p, t = tree.query(shapely.points(points), predicate="intersects")
    for i, j in zip(p, t):
        a = banks[j]
        m = np.column_stack([a[:, 0], a[:, 2], np.ones(3)])
        if abs(np.linalg.det(m)) > 1e-6:
            out[i] = max(out[i], np.linalg.solve(m, a[:, 1]) @ [*points[i], 1])
    return out


def up(t):
    a, b, c = np.asarray(t, float)
    return [a, b, c] if (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0 else [a, c, b]


add, drop = [], set()

# 1. The bank made whole: a skin from one side of the old cutting to the other.
near = [e for e in sewer["bankEnds"] if e.get("road") == "Mill Meads works road"]
assert len(near) == 2
runs = [np.array(e["points"], float) for e in sorted(near, key=lambda e: e["chainage"])]
runs = [r if r[0][2] < r[-1][2] else r[::-1] for r in runs]


def by_place(r):
    """The section at equal shares of north slope, crest and south slope."""
    crest = np.flatnonzero(r[:, 1] >= CREST - 0.12)
    parts = []
    for part, n in ((r[: crest[0] + 1], 8), (r[crest[0] : crest[-1] + 1], 6), (r[crest[-1] :], 8)):
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(part[:, [0, 2]], axis=0).T))]
        at = np.linspace(0, d[-1], n + 1)
        parts.append(np.column_stack([np.interp(at, d, part[:, k]) for k in range(3)]))
    return np.vstack([parts[0][:-1], parts[1][:-1], parts[2]])


a, b = (by_place(r) for r in runs)
steps = [a + (b - a) * t for t in np.linspace(0, 1, 5)]
for p, q in zip(steps, steps[1:]):
    for i in range(len(p) - 1):
        add += [up([p[i], q[i], q[i + 1]]), up([p[i], q[i + 1], p[i + 1]])]

# 2. The long bridge. Ends of the bank as the plan has them, north to south: (x, z).
WEST = [(197.5, 28), (199, 38), (202.5, 47), (207, 52), (206, 62), (199, 64), (194, 70), (192.5, 84)]
EAST = [(290, 30), (287, 45), (284, 57), (272, 66.5), (264, 76.5), (269, 82), (270, 92), (270, 101)]
opening = Polygon([(x, z) for x, z in WEST + EAST[::-1]])
for i in np.flatnonzero(shapely.intersects(plan, opening)):
    rest = shapely.difference(plan[i], opening)
    drop.add(int(i))
    t = banks[i]
    m = np.column_stack([t[:, 0], t[:, 2], np.ones(3)])
    if abs(np.linalg.det(m)) < 1e-6:
        continue
    m = np.linalg.solve(m, t[:, 1])
    for p in shapely.get_parts(rest):
        if p.geom_type == "Polygon" and p.area > 1e-3:
            for q in shapely.get_parts(shapely.constrained_delaunay_triangles(p)):
                add.append(up([[x, m @ [x, z, 1], z] for x, z in np.asarray(q.exterior.coords)[:3]]))


def end(line, chainage, flip):
    c = shapely.get_coordinates(shapely.segmentize(LineString(line), 1.5))
    nudge = 0.15 if flip else -0.15  # just inside the bank that remains
    y = bank_height(c + [nudge, 0])
    keep = np.flatnonzero(y > 0.05)
    c, y = c[keep[0] : keep[-1] + 1], y[keep[0] : keep[-1] + 1]
    points = np.column_stack([c[:, 0], y, c[:, 1]])
    # Each run keeps the bank on its left (bankEndWalls in docs/sewer-crossing.js).
    return {"kind": "railway", "chainage": round(chainage, 1), "points": np.round(points[::-1] if flip else points, 3).tolist()}


ends = [end(WEST, route.project(shapely.Point(206.5, 57)), False), end(EAST, route.project(shapely.Point(268, 71.5)), True)]
drop_ends = [i for i, e in enumerate(sewer["bankEnds"]) if e.get("road") == "Mill Meads works road" or e["kind"] == "railway" and 2100 < e["chainage"] < 2300]
assert len(drop_ends) == 4, drop_ends

# Supports under the bridge: brick piers at the small squares on the plan, one of them between railway and road.
at = lambda x, z: round(route.project(shapely.Point(x, z)), 1)
bridge = {"from": at(206.5, 57), "to": at(268, 71.5), "piers": [at(218.5, 58), at(232, 60), at(250.8, 66)], "clearance": 5.0,
          "evidence": "Length, wing walls and pier positions from the OS five-foot plan, 1893. Girders, their depth and the brick are interpretation."}

walk = {"from": round(route.project(shapely.Point(-520, -338)), 1), "to": at(113, 27), "width": 3.0, "seatEvery": 75,
        "evidence": "That there was a walkway: Terrett 1902, and Howarth and Wilson 1907, who add seats. Its stretch is inferred; its width, surface and the number and form of the seats are estimates."}

result = {"schemaVersion": 1, "builtBy": "scripts/build_sewer_works.py", "sources": ["OS London five-foot plan, revised 1893", "J. J. Terrett, Municipal Socialism in West Ham (1902), 5", "Howarth and Wilson, West Ham (1907), 23"],
          "drop": sorted(drop), "add": np.round(np.array(add), 3).tolist(), "dropEnds": drop_ends, "ends": ends, "bridge": bridge, "walk": walk}
(ROOT / "docs/data/sewer-works.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
print("banks dropped", len(drop), "added", len(add), "ends", [len(e["points"]) for e in ends], "bridge", bridge["from"], bridge["to"], bridge["piers"], "walk", walk["from"], walk["to"])
