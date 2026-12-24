"""Move the rows of houses first drawn round Stratford on to the building footprints they stand for.

The rows were placed from an earlier reading of the plan, up to some 25 metres off. Each is slid and turned as one piece,
its houses unchanged, to where it covers the most of the footprints of 1891-96 while keeping out of the streets, with its
fronts to a street. Yards, walls and outhouses go with it. Used by scripts/build_north_streets.py.
"""
import hashlib
import pickle
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon
from shapely.strtree import STRtree

REACH, HALF, STEP = 28, 100, 0.5
CACHE = Path(__file__).resolve().parents[1] / ".world-bake/house-rows.pickle"  # the search takes some minutes


def turned(xz, centre, move):
    """Points slid by (dx, dz) and turned by the angle in degrees, from x towards z, about a centre."""
    dx, dz, angle = move
    c, s = np.cos(np.radians(angle)), np.sin(np.radians(angle))
    return (np.asarray(xz, float) - centre) @ np.array([[c, s], [-s, c]]) + centre + [dx, dz]


def fit(rows, footprints, streets, fixed):
    """{row id: (centre, move, score before, score after)} for the rows that gain by moving, and all the rows' final plans."""
    tree, plans, moves = STRtree(footprints), {}, {}
    taken = []

    def study(r):
        p = Polygon(r["footprint"]).buffer(0)
        c = np.array(p.centroid.coords[0])
        frame = shapely.box(*(c - HALF), *(c + HALF))
        near = shapely.union_all([footprints[i] for i in tree.query(frame)])
        bar = shapely.union_all([streets.intersection(frame), fixed.intersection(frame), *[q for q in taken if q.intersects(frame)]])
        X, Z = np.meshgrid(np.arange(c[0] - HALF, c[0] + HALF, STEP), np.arange(c[1] - HALF, c[1] + HALF, STEP))
        street = streets.intersection(frame)
        for g in (near, bar, street):
            shapely.prepare(g)
        grid = shapely.contains_xy(near, X, Z) - 2.0 * shapely.contains_xy(bar, X, Z)
        front = 0.25 * shapely.contains_xy(street, X, Z)
        x0, z0, x1, z1 = p.bounds
        U, V = np.meshgrid(np.arange(x0, x1), np.arange(z0, z1))
        k = shapely.contains_xy(p, U, V)
        body = np.c_[U[k], V[k]] - c
        a = -np.radians(r["rotation"])
        u, v = np.meshgrid(np.arange(-r["width"] / 2 + 1, r["width"] / 2), r["frontSign"] * (r["depth"] / 2 + np.array([2.5, 5.5])))
        doors = np.c_[(r["x"] + u * np.cos(a) - v * np.sin(a)).ravel(), (r["z"] + u * np.sin(a) + v * np.cos(a)).ravel()] - c

        def score(move, reach=0.003):
            at = lambda q: tuple(np.clip(np.round((turned(q, 0, move) + HALF) / STEP).astype(int), 0, len(grid) - 1).T[::-1])
            return grid[at(body)].mean() + front[at(doors)].mean() - reach * np.hypot(*move[:2])

        first = best = (score((0, 0, 0)), (0, 0, 0))
        if not near.is_empty:
            best = max([best] + [(score(m), m) for t in range(-10, 11, 2) for x in range(-REACH, REACH + 1, 2) for z in range(-REACH, REACH + 1, 2) for m in [(x, z, t)]])
            for step in (1, 0.5):
                x, z, t = best[1]
                best = max([best] + [(score(m), m) for i in range(-2, 3) for j in range(-2, 3) for k in range(-2, 3) for m in [(x + i * step, z + j * step, t + k * step)]])
        return p, c, first[0], best

    # The surest first; each keeps its ground against those that follow.
    order = sorted(rows, key=lambda r: -Polygon(r["footprint"]).area)
    for r in order:
        p, c, before, (after, move) = study(r)
        if after > before + 0.08 and after > 0.5:
            moves[r["id"]] = (c, tuple(float(m) for m in move), before, after)
            p = Polygon(turned(r["footprint"], c, move)).buffer(0)
        plans[r["id"]] = p
        taken.append(p.buffer(-0.3))
    return moves, plans


def refit(detail, footprints, streets, fixed):
    """The changes to housing-detail.json: rows, and what of their yards, walls and outhouses is left clear of the streets."""
    stamp = hashlib.sha256(Path(__file__).read_bytes().split(b"def refit")[0] + repr(detail["rows"]).encode() + repr(shapely.area(footprints).sum()).encode() + shapely.to_wkb(streets) + shapely.to_wkb(fixed)).hexdigest()
    known = pickle.loads(CACHE.read_bytes()) if CACHE.exists() else (None, None)
    if known[0] != stamp:
        known = (stamp, fit(detail["rows"], footprints, streets, fixed))
        CACHE.write_bytes(pickle.dumps(known))
    moves, plans = known[1]
    by_id = {r["id"]: r for r in detail["rows"]}

    def share(r, side):
        """How much of one long side of a row looks on to a street."""
        u, v = np.meshgrid(np.arange(-r["width"] / 2 + 1, r["width"] / 2), side * (r["depth"] / 2 + np.array([2.5, 5.5])))
        a = -np.radians(r["rotation"])
        q = np.c_[(r["x"] + u * np.cos(a) - v * np.sin(a)).ravel(), (r["z"] + u * np.sin(a) + v * np.cos(a)).ravel()]
        return shapely.contains_xy(streets, *(turned(q, *moves[r["id"]][:2]) if r["id"] in moves else q).T).mean()

    # A row that now has the street at its back is turned to face it; its yards were on the wrong side and go.
    shapely.prepare(streets)
    faced = {k for k, r in by_id.items() if k in moves and share(r, -r["frontSign"]) > share(r, r["frontSign"]) + 0.25}
    gone = {k for k, p in plans.items() if p.intersection(streets).area > 0.2 * p.area}
    for k, p in sorted(plans.items(), key=lambda e: e[1].area):  # two rows for one terrace: the longer stays
        if any(j != k and j not in gone and p.intersects(q) and p.intersection(q).area > 0.25 * p.area for j, q in plans.items()):
            gone.add(k)
    shift = lambda key, xz: turned(xz, *moves[key][:2]) if key in moves else np.asarray(xz, float)
    bare = gone | faced
    out = {"rows": {}, "gone": sorted(gone), "plots": {}, "forecourts": {}, "walls": {}, "extensions": [], "privies": []}
    for key, (c, move, before, after) in moves.items():
        r = by_id[key]
        x, z = turned([r["x"], r["z"]], c, move)
        out["rows"][key] = {"x": round(x, 3), "z": round(z, 3), "rotation": round(r["rotation"] - move[2], 3), "footprint": np.round(turned(r["footprint"], c, move), 3).tolist(),
                            "movedM": round(float(np.hypot(*move[:2])), 1), "cover": [round(float(before), 2), round(float(after), 2)]}
        if key in faced:
            out["rows"][key]["frontSign"] = -r["frontSign"]
    houses = STRtree(list(plans.values()))
    keys = list(plans)
    old = {k: [] for k in keys}
    for p in detail["plots"]:
        old[p["rowId"]] += [Polygon(q[0], q[1:]).buffer(0) for q in p["polygons"]]
    final = {}
    for kind in ("plots", "forecourts"):
        laid, corners = [], []
        for i, p in enumerate(detail[kind]):
            key = p["rowId"]
            g = shapely.union_all([Polygon(shift(key, q[0]), [shift(key, h) for h in q[1:]]).buffer(0) for q in p["polygons"]])
            whole = g.area
            near = [plans[keys[j]] for j in houses.query(g, predicate="intersects") if keys[j] not in gone]
            hits = g.intersects(streets) or key in moves or any(keys[j] in moves for j in houses.query(g, predicate="intersects"))
            if key in bare:
                out[kind][i], g = [], Polygon()
            elif hits:
                over = np.flatnonzero((np.array(corners) * [1, 1, -1, -1] < np.array(g.bounds)[[2, 3, 0, 1]] * [1, 1, -1, -1]).all(1)) if corners else []
                g = g.difference(shapely.union_all([laid[j] for j in over])).difference(streets).difference(shapely.union_all(near)).buffer(-0.05).buffer(0.05)
                parts = [q for q in shapely.get_parts(g) if q.area > max(1.5, 0.1 * whole) and q.distance(plans[key]) < 0.6]
                g = shapely.union_all(parts)
                out[kind][i] = [[np.round(q.exterior.coords, 3).tolist(), *[np.round(h.coords, 3).tolist() for h in q.interiors]] for q in parts]
            if not g.is_empty:
                laid.append(g)
                corners.append(g.bounds)
                if kind == "plots":
                    final.setdefault(key, []).append(g)
    yards = {k: shapely.union_all(v).buffer(0.25) for k, v in old.items() if v}
    final = {k: shapely.union_all(v).buffer(0.3) for k, v in final.items()}
    yard_keys = list(yards)
    tree = STRtree(list(yards.values()))
    for i, w in enumerate(detail["walls"]):
        m = LineString(w)
        near = tree.query(m, predicate="intersects")
        key = yard_keys[max(near, key=lambda j: yards[yard_keys[j]].intersection(m).length)] if len(near) else None
        q = shift(key, w)
        line = LineString(q)
        inside = sum(plans[keys[j]].buffer(-0.4).intersection(line).length for j in houses.query(line) if keys[j] not in gone)
        astray = key in moves and final.get(key, Polygon()).intersection(line).length < 0.7 * line.length
        if key in bare or astray or line.intersection(streets).length > 0.3 or inside > 0.5:
            out["walls"][i] = None
        elif key in moves:
            out["walls"][i] = np.round(q, 3).tolist()
    for kind in ("extensions", "privies"):
        for i, s in enumerate(detail[kind]):
            q = Polygon(shift(s["rowId"], s["footprint"])).buffer(0)
            if s["rowId"] in bare or q.intersection(streets).area > 0.1 or any(plans[keys[j]].intersection(q).area > 0.25 * q.area for j in houses.query(q) if keys[j] != s["rowId"]):
                out[kind].append(i)
    return out, plans
