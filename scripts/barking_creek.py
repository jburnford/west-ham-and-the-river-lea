"""Barking Creek (data/maps/barking-creek-1893.txt) and the shore from North Woolwich to its mouth
(data/maps/beckton-shore-1893.txt) on their mapped lines, put into the Thames layer without disturbing the rest.

Later layers name the triangles of the Thames by number. So the triangles that change are replaced in their own places, by just as
many, and nothing else is renumbered or moved: no other layer has to be built again. scripts/build_thames_barking.py uses the same
lines when the whole Thames is built afresh.

    python3 scripts/barking_creek.py            mend the Thames layer in docs/data
    python3 scripts/barking_creek.py --check
"""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Polygon, box

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs/data"
PATH = "data/maps/barking-creek-1893.txt"
SHORE = "data/maps/beckton-shore-1893.txt"
ZONE = box(6200, 355, 6960, 1760)  # the creek: nothing outside is touched
FLAT = -0.1  # the plain ground of the marsh
TOP = LineString([[6303, 371], [6385, 371]])  # the creek comes in here, across the edge of the model

polygons = lambda parts: shapely.union_all([Polygon(p[0], p[1:]) for p in parts])
rings = lambda g: [[list(map(list, r.coords)) for r in [p.exterior, *p.interiors]] for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > 1e-7]
sha = lambda path: hashlib.sha256((ROOT / path).read_bytes()).hexdigest()


def lines(path=PATH):
    rows = [r.split(": ") for r in (ROOT / path).read_text().splitlines() if r and not r.startswith("#")]
    return {k: [[float(v) for v in p.split(",")] for p in t.split()] for k, t in rows}


def redrawn(ring, line, first, last):
    """A shoreline with everything between its corners nearest to `first` and `last` replaced by a line read from the map."""
    c = [list(p) for p in ring[:-1]]
    near = lambda q: int(np.argmin([np.hypot(p[0] - q[0], p[1] - q[1]) for p in c]))
    a, b = near(first), near(last)
    if (b - a) % len(c) > len(c) / 2:
        c = c[::-1]
        a, b = near(first), near(last)
    c = c[a:] + c[:a]
    b = (b - a) % len(c)
    out = Polygon([c[0]] + line + c[b:])
    assert out.is_valid
    return out


# From the east, up the creek and back.
creek = lambda level: lines()[f"{level} east"][::-1] + lines()[f"{level} west"]


high_line = lambda ring: redrawn(ring, creek("high"), (6873.5, 1562.7), (6389.3, 1618.2))
low_line = lambda ring: redrawn(ring, creek("low"), (6943.3, 1608.3), (6510.5, 1689.0))




def shore(ring, level):
    """High or low water on the map's lines, from Silvertown to the dock entrances and from there to the outfall."""
    m, ends = lines(SHORE), {"high": ((5297, 3046), (3727, 3394), (5481, 2595), (6400, 1586)), "low": ((5357, 3045), (3730, 3489), (5555, 2682), (6510.5, 1689))}[level]
    return redrawn(redrawn(ring, m[f"{level} woolwich"], *ends[:2]).exterior.coords[:], m[f"{level} beckton"], *ends[2:])


def between(a, b):
    """Where two outlines differ, without the hair's breadths left by arithmetic."""
    return shapely.union_all([g for g in shapely.get_parts(a.symmetric_difference(b)) if g.area > 0.01])


def surface(p, high, low, env, config):
    """Heights as build_thames_barking.py gives them, where the ground about is plain marsh."""
    q = shapely.points(p)
    dh, dl = shapely.distance(q, high.boundary), shapely.distance(q, low.boundary)
    in_low, in_high = shapely.covers(low, q) | (dl < 0.002), shapely.covers(high, q) | (dh < 0.002)
    bank, foot, belt = config["highWaterBankSceneY"], config["lowWaterBankSceneY"], config["bankBeltMetres"]
    y = np.full(len(p), FLAT)
    y = np.where(in_high, foot + (bank - foot) * dl / np.maximum(dh + dl, 1e-8), y)
    y = np.where(in_low, foot + (config["channelBedSceneY"] - foot) * np.minimum(dl / 8, 1), y)
    k = np.minimum(dh / belt, 1)
    return np.where(in_high, y, config["bankCrestSceneY"] * (1 - k) + y * k), in_high


def mend(path):
    here = path == PATH
    file = OUT / "thames-barking.json"
    data = json.loads(file.read_text())
    if path in data["inputHashes"]:
        return print(path, "is in the Thames already; if it has changed, begin from the Thames as it was before")
    config = data["heightAssumptions"]
    high0, low0, env0 = (polygons(data[k]) for k in ("waterPolygons", "lowWaterPolygons", "bankEnvelope"))
    high = high_line(data["waterPolygons"][0][0]) if here else shore(data["waterPolygons"][0][0], "high")
    low = (low_line(data["lowWaterPolygons"][0][0]) if here else shore(data["lowWaterPolygons"][0][0], "low")).intersection(high)
    zone = ZONE if here else shapely.union_all([between(high, high0), between(low, low0)]).buffer(45)
    belt = config["bankBeltMetres"]
    env = high.buffer(belt, join_style="mitre").difference(TOP.buffer(belt + 2).difference(high))
    env = env0.difference(zone).union(env.intersection(zone))
    env = shapely.union_all([g for g in shapely.get_parts(env) if g.area > 1e-6])
    assert high.symmetric_difference(high0).difference(zone).area < 1e-6 and low.symmetric_difference(low0).difference(zone).area < 1e-6

    p = np.fromfile(OUT / data["positionFile"], "<f4").reshape(-1, 3)
    index = np.fromfile(OUT / data["indexFile"], "<u4").reshape(-1, 3)
    mud = np.fromfile(OUT / data["sedimentFile"], "u1")
    changed = shapely.union_all([between(a, b) for a, b in ((high, high0), (low, low0), (env, env0))]).buffer(0.5)
    faces = shapely.polygons(p[index][:, :, [0, 2]].astype(float))
    local = shapely.contains_xy(zone, p[:, 0], p[:, 2])
    y, in_river = surface(p[local][:, [0, 2]].astype(float), high, low, env, config)
    if not here:  # the ground behind the banks is as it was
        y = np.where(in_river | shapely.dwithin(between(high, high0), shapely.points(p[local][:, [0, 2]]), belt), y, p[local, 1])
    moved = np.zeros(len(p), bool)
    moved[np.flatnonzero(local)[np.abs(y - p[local, 1]) > 0.02]] = True
    old = shapely.intersects(faces, changed) | moved[index].any(1)
    old &= shapely.intersects(faces, zone)
    # Later layers take some of these triangles away by number; none of those may change its place.
    left = np.arange(len(index))
    for name in ("royal-docks", "thames-ironworks", "victoria-wharves", "silvertown-wharves", "thames-refinery", "silvertown-gasworks", "marsh-ditches", "lea-west"):
        cut = json.loads((OUT / f"{name}.json").read_text())["groundCuts"]["thames"]
        assert cut["sourceTriangles"] == len(left), name
        gone = np.concatenate([np.arange(a, a + n) for a, n in cut["dropTriangleRanges"]] or [np.empty(0, int)]).astype(int)
        assert not old[left[gone]].any(), name
        left = np.delete(left, gone)
    want = int(old.sum())
    print("triangles to replace", want, "of", len(index))
    hole = shapely.union_all(faces[old], grid_size=0.0005)
    # Outside the old belt the hole grows into the plain marsh; what the belt no longer covers goes back to the marsh.
    fill = hole.union(env.difference(env0)).intersection(env)
    fill = shapely.union_all([g for g in shapely.get_parts(fill) if g.geom_type == "Polygon" and g.area > 0.01])

    # Bed, slope below low water, foreshore and bank belt are cut up apart, each from its own outline, so no triangle bridges two of them.
    ease = 0.3
    while True:
        deep = shapely.simplify(low.buffer(-8), 2 * ease)
        network = shapely.union_all([g.boundary for g in (fill, deep)] + [g.boundary.intersection(fill) for g in (high, low, env)], grid_size=0.001)
        zones = [g for g in shapely.get_parts(shapely.polygonize(shapely.get_parts(network))) if fill.contains(g.representative_point())]
        flat = [np.asarray(q.exterior.coords)[:3] for g in zones for q in shapely.get_parts(shapely.constrained_delaunay_triangles(g)) if 4 * q.area / q.length > 0.003]
        print("outlines eased by", round(ease, 1), "m:", len(zones), "parts,", len(flat), "triangles", flush=True)
        if len(flat) <= want:
            break
        ease *= 1.6
        assert ease < 9, "no room for the new lines"
    flat = np.array(flat)
    # Bring the number up to the number of places by cutting the largest in three, or one of them in two.
    area = lambda c: abs((c[1, 0] - c[0, 0]) * (c[2, 1] - c[0, 1]) - (c[1, 1] - c[0, 1]) * (c[2, 0] - c[0, 0])) / 2
    flat = sorted(flat, key=area)
    while len(flat) < want:
        c = flat.pop()
        if want - len(flat) == 2:
            k = int(np.argmax([np.hypot(*(c[(i + 1) % 3] - c[i])) for i in range(3)]))
            a, b, d = c[k], c[(k + 1) % 3], c[(k + 2) % 3]
            m = (a + b) / 2
            flat = [np.array([a, m, d]), np.array([m, b, d])] + flat
        else:
            m = c.mean(0)
            flat = [np.array([c[i], c[(i + 1) % 3], m]) for i in range(3)] + flat
            flat.sort(key=area)
    flat = np.array(flat)
    turn = (flat[:, 1, 0] - flat[:, 0, 0]) * (flat[:, 2, 1] - flat[:, 0, 1]) - (flat[:, 1, 1] - flat[:, 0, 1]) * (flat[:, 2, 0] - flat[:, 0, 0])
    flat[turn > 0] = flat[turn > 0][:, [0, 2, 1]]

    xz, inverse = np.unique(np.round(flat.reshape(-1, 2), 4), axis=0, return_inverse=True)
    y, wet = surface(xz, high, low, env, config)
    # Along the edge of the hole the ground goes on from the triangles that stay: the same corners, and straight lines between them.
    stays = np.unique(index[~old])
    stays = stays[shapely.intersects_xy(zone.buffer(300), p[stays, 0], p[stays, 2])]
    d, k = cKDTree(p[stays][:, [0, 2]]).query(xz)
    y = np.where(d < 0.01, p[stays[k], 1], y)
    kept = index[~old]
    sides = np.sort(np.vstack([kept[:, [0, 1]], kept[:, [1, 2]], kept[:, [2, 0]]]), axis=1)
    sides, count = np.unique(sides, axis=0, return_counts=True)
    sides = sides[count == 1]
    segments = shapely.linestrings(p[sides][:, :, [0, 2]].astype(float))
    a, b = shapely.STRtree(segments).query(shapely.points(xz), predicate="dwithin", distance=0.01)
    for i, s in zip(a, b):
        if d[i] > 0.01:
            q, r = p[sides[s]].astype(float)
            h = np.hypot(*(xz[i] - q[[0, 2]])) / np.hypot(*(r - q)[[0, 2]])
            y[i] = q[1] * (1 - h) + r[1] * h
    new = np.column_stack([xz[:, 0], y, xz[:, 1]]).astype("<f4")
    index = index.copy()
    index[old] = inverse.reshape(-1, 3) + len(p)
    p, mud = np.vstack([p, new]), np.concatenate([mud, np.where(wet, 255, 0).astype("u1")])
    c = p[index].astype(float)
    up = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])[:, 1]
    assert (up > 0).all(), f"{(up <= 0).sum()} triangles face down"
    p = spits(p, index, high, low, zone)
    p.astype("<f4").tofile(OUT / data["positionFile"])
    index.astype("<u4").tofile(OUT / data["indexFile"])
    mud.tofile(OUT / data["sedimentFile"])

    sheets, size = [], 250
    for s in data["tidalSheets"]:
        g = Polygon(s[0], s[1:])
        if not g.intersects(changed):
            sheets.append(s)
    x0, z0, x1, z1 = high.bounds
    for x in range(int(x0 // size), int(x1 // size) + 1):
        for z in range(int(z0 // size), int(z1 // size) + 1):
            cell = box(x * size, z * size, (x + 1) * size, (z + 1) * size)
            sheets += [r for r in rings(high.intersection(cell)) if Polygon(r[0], r[1:]).intersects(changed)]
    assert abs(sum(Polygon(s[0], s[1:]).area for s in sheets) - high.area) < 0.01
    data.update(vertices=len(p), waterPolygons=rings(high), lowWaterPolygons=rings(low), tidalSheets=sheets, bankEnvelope=rings(env),
                sourceWaterPolygons=rings(high_line(polygons(data["sourceWaterPolygons"]).exterior.coords[:])) if here else rings(shore(polygons(data["sourceWaterPolygons"]).exterior.coords[:], "high")) if len(data["sourceWaterPolygons"]) == 1 else data["sourceWaterPolygons"],
                waterAreaM2=high.area, foreshoreAreaM2=high.difference(low).area)
    if here:
        data["openCuts"] = [list(map(list, TOP.coords)) if c[0][1] < 400 else c for c in data["openCuts"]]
        data["limitations"].append("Barking Creek follows the 25-inch plan of the 1890s (data/maps/barking-creek-1893.txt); its depth is an estimate.")
    else:
        data["limitations"].append("The shore from North Woolwich to Barking Creek follows the same plan (data/maps/beckton-shore-1893.txt).")
    data["inputHashes"][path] = sha(path)
    file.write_text(json.dumps(data, indent=2) + "\n")

    # The plain ground of the marsh, which every later layer hands on, opens where the creek is wider and closes where it was drawn too far.
    opened, closed = env.difference(env0), env0.difference(env)
    for f in sorted(OUT.glob("*.json")):
        d = json.loads(f.read_text())
        if not isinstance(d, dict) or f.name == "main-landscape-1900.json":  # that one is the ground before the Thames is cut
            continue
        touched = False
        for key in ("replacementBaseGround", "replacementRegionalGround", "regionalWaterGround"):
            parts = d.get(key)
            if not parts:
                continue
            shut, out = closed, []
            for r in parts:
                g = Polygon(r[0], r[1:])
                if not g.intersects(opened.union(shut)):
                    out.append(r)
                    continue
                now = g.difference(opened).union(shut.intersection(box(*g.bounds)))
                shut = shut.difference(box(*g.bounds))
                out += [q for q in rings(now) if Polygon(q[0], q[1:]).area > 0.5]
                touched = True
            d[key] = out
        if touched:
            text = f.read_text()
            f.write_text(json.dumps(d, indent=2) + "\n" if text.startswith("{\n") else json.dumps(d, separators=(",", ":")) + "\n")
            print("ground opened in", f.name)
    country(env0, env)
    print(f"water {high0.area:.0f} to {high.area:.0f} m2; mud of the creek and foreshore {data['foreshoreAreaM2']:.0f} m2")


def spits(p, index, high, low, zone):
    """Where an edge runs across the mud from low water to low water its corners are set just above low tide, or the edge would show as a slit."""
    e = np.unique(np.sort(np.vstack([index[:, [0, 1]], index[:, [1, 2]], index[:, [2, 0]]]), axis=1), axis=0)
    e = e[(p[e][:, :, 1] < -1.99).all(1)]
    middle = shapely.points(p[e][:, :, [0, 2]].astype(float).mean(1))
    e = e[shapely.contains(high, middle) & (shapely.distance(low, middle) > 0.5)]
    k = np.unique(e)
    k = k[shapely.distance(low.boundary, shapely.points(p[k][:, [0, 2]].astype(float))) < 0.05]
    k = k[shapely.contains_xy(zone, p[k, 0], p[k, 2])]
    p[k, 1] = -1.98
    print("corners of narrow spits of mud lifted", len(k), p[k].round(1).tolist()[:12])
    return p


def country(env0, env):
    """The shaped ground of docs/borough-railways.js was cut to the old banks. It gives way where the river is now wider, falling to the
    level of the marsh beside the new bank, and the plain ground closes where the river is narrower."""
    file = OUT / "borough-railways.json"
    data = json.loads(file.read_text())
    s = data["surfaces"]["ground"]
    p = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3).astype(float)
    index = np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)
    steep = np.arange(len(index)) >= len(index) - s["steep"]
    opened = shapely.union_all([g for g in shapely.get_parts(env.difference(env0)) if g.area > 0.01])
    bank = env.boundary.difference(env0.boundary.buffer(0.05))
    shapely.prepare(opened)
    near = shapely.box(*shapely.bounds(opened.union(env0.difference(env)))).buffer(30)
    here = shapely.contains_xy(near, p[:, 0], p[:, 2])
    down = np.ones(len(p))
    down[here] = np.minimum(shapely.distance(shapely.points(p[here][:, [0, 2]]), bank) / 15, 1)
    p[:, 1] = FLAT + (p[:, 1] - FLAT) * down
    faces = shapely.polygons(p[index][:, :, [0, 2]])
    cut = np.flatnonzero(shapely.intersects(opened, faces))
    fresh, kind = [], []
    for k in cut:
        rest, c = faces[k].difference(opened), p[index[k]]
        for g in shapely.get_parts(rest):
            if g.geom_type != "Polygon":
                continue
            for t in shapely.get_parts(shapely.constrained_delaunay_triangles(g)):
                if 4 * t.area / t.length < 0.003:
                    continue
                q = np.asarray(t.exterior.coords)[:3]
                w = np.linalg.solve(np.vstack([c[:, [0, 2]].T, np.ones(3)]), np.vstack([q.T, np.ones(3)]))
                y = w.T @ c[:, 1]
                y = np.where(shapely.distance(shapely.points(q), bank) < 0.01, FLAT, y)
                q = np.column_stack([q[:, 0], y, q[:, 1]])
                fresh.append(q if np.cross(q[1] - q[0], q[2] - q[0])[1] > 0 else q[[0, 2, 1]])
                kind.append(steep[k])
    kept = ~np.isin(np.arange(len(index)), cut)
    fresh, kind = np.array(fresh).reshape(-1, 3, 3), np.array(kind, bool)
    corners, inverse = np.unique(np.round(fresh.reshape(-1, 3), 3), axis=0, return_inverse=True)
    new = inverse.reshape(-1, 3) + len(p)
    index = np.vstack([index[kept & ~steep], new[~kind], index[kept & steep], new[kind]])
    s.update(vertices=len(p) + len(corners), triangles=len(index), steep=int((kept & steep).sum() + kind.sum()))
    print(f"shaped ground: {len(cut)} triangles cut at the new banks, {len(fresh)} in their place")
    p = np.vstack([p, corners])
    p.astype("<f4").tofile(OUT / s["positionFile"])
    index.astype("<u4").tofile(OUT / s["indexFile"])
    data["envelope"] = rings(polygons(data["envelope"]).difference(opened))
    shut = env0.difference(env)
    for r in data["replacementRegionalGround"]:
        shut = shut.difference(Polygon(r[0], r[1:]))
    parts = [r for r in rings(shut) if Polygon(r[0], r[1:]).area > 0.5]
    data["replacementRegionalGround"] += parts
    print(f"plain ground closed over {sum(Polygon(r[0], r[1:]).area for r in parts):.0f} m2 more")
    file.write_text(json.dumps(data, separators=(",", ":")) + "\n")


def check():
    data = json.loads((OUT / "thames-barking.json").read_text())
    assert data["inputHashes"].get(PATH) == sha(PATH), "the creek's lines have changed: mend the Thames again"
    high, low = polygons(data["waterPolygons"]), polygons(data["lowWaterPolygons"])
    m = lines()
    for level, g in (("high", high), ("low", low)):
        for side in ("east", "west"):
            off = shapely.distance(shapely.points(m[f"{level} {side}"]), g.boundary).max()
            assert off < 0.5, f"{level} {side} is {off:.1f} m off"
    assert data["inputHashes"].get(SHORE) == sha(SHORE), "the low-water line has changed: mend the Thames again"
    for name, line in lines(SHORE).items():
        off = shapely.distance(shapely.points(line), (high if name.startswith("high") else low).boundary).max()
        assert off < 0.5, f"{name} is {off:.1f} m off"
    mouth = LineString([[6696, 1534], [6838, 1533]]).intersection(high).length
    assert mouth > 110, mouth
    print(f"Barking Creek: on its mapped lines; {mouth:.0f} m of water across the mouth at high tide")


if __name__ == "__main__":
    if "--check" not in sys.argv:
        mend(PATH)
        mend(SHORE)
    check()
