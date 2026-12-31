"""The country beyond the borough on the north and east, about 1893-96: Leyton, Leytonstone, Cann Hall, Manor Park, East Ham.

Background only: each mapped row of houses is one plain block with a pitched roof, its back additions low blocks behind it; streets are
ribbons laid on the ground already drawn; the two railways a strip and a viaduct. Close by, the main ranges have evenly spaced windows and
chimney stacks, which are a guess; there are no doors, gardens, fences or trees.
What is modelled already is measured from the published tiles (sample_built.mjs) and nothing is laid on it. Sources, order of work
and guesses: scenes/north-east-distance/SOURCES.md.

    python3 scripts/build_north_east_distance.py read      cut the traced outlines and the lettering of the plan out of reference/
    python3 scripts/build_north_east_distance.py build     .world-bake/ne/distance.{json,bin}, for bake_north_east_distance.mjs
"""
import json
import pickle
import sys
import time
from collections import Counter

import cv2
import numpy as np
import shapely
import shapely.ops
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

from north_east_map import ROOT, WORK
from trace_north_east_streets import points, register

WIDE = (-3700, -5891, 5600, 3000)  # everything cut out of the sources
# What is built: the borough's own ground is left out by measurement, not by this line.
REACH = Polygon([(-2750, -5100), (2100, -5100), (2100, -4460), (3300, -4460), (3300, -2900), (5000, -2900), (5000, 1160), (2200, 1160), (2200, -2050), (300, -2050), (-760, -2350), (-760, -3080), (-2750, -3080)])
BUILT = (-3700, -5900)  # north-west corner of the measured grid, 1 m squares, 9300 wide
EAVES = {"houses": 5.7, "shops": 8.2, "villa": 6.4, "public": 8.0, "church": 8.5, "chapel": 6.8, "shed": 2.7}
LONGEST = 36  # a longer row is stepped where the ground falls
# Colours of the west bank's distant rows and roofs, of the streets, the ballast and the grass of the sewer bank: linear, as the palette has them.
WALLS = [(0.296, 0.238, 0.153), (0.242, 0.191, 0.122), (0.352, 0.283, 0.191), (0.296, 0.238, 0.153), (0.242, 0.191, 0.122), (0.275, 0.122, 0.08)]
ROOFS = [(0.150, 0.159, 0.168), (0.127, 0.141, 0.136), (0.150, 0.159, 0.168), (0.144, 0.147, 0.144)]
STONE, ROAD, BALLAST, GRASS, DECK, GLASS = (0.434, 0.418, 0.356), (0.352, 0.332, 0.287), (0.184, 0.175, 0.125), (0.188, 0.22, 0.086), (0.117, 0.112, 0.091), (0.036, 0.054, 0.05)


def read():
    import geopandas as gpd

    import trace_south_streets as source
    from footprint_frame import E0, N0

    source.AREA = WIDE
    outlines = [g for g in source.read_footprints() if g.geom_type == "Polygon" and g.area > 1]
    (WORK / "footprints-wide.pickle").write_bytes(pickle.dumps(outlines))
    t = gpd.read_file(ROOT / "reference/epfl-london-os-text/londonos_texts_postcorrected.gpkg", bbox=(E0 - 2800, N0 - 1500, E0 + 5200, N0 + 5100))
    c = t.geometry.centroid
    t.drop(columns="geometry").assign(x=c.x - E0, z=N0 - c.y).to_pickle(WORK / "text.pickle")
    print(len(outlines), "outlines", len(t), "words")


class Drawn:
    """The published landscape: its ground, and where anything else stands."""

    def __init__(self):
        get = lambda what: np.concatenate([np.fromfile(WORK / f"built{i}.{what}.f32", "<f4").reshape(-1, 9300) for i in range(4)])
        self.ground, top = get("ground"), get("top")
        wet = self.ground < -90  # ponds and rivers: the bank beside them, for a wall that stands at the edge
        self.wet = wet.astype(np.uint8)
        _, lab = cv2.distanceTransformWithLabels(self.wet, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        value = np.zeros(lab.max() + 1, "f4")
        value[lab[~wet]] = self.ground[~wet]
        self.ground = value[lab]
        self.busy = (top > -90).astype(np.uint8)
        self.near = cv2.dilate(self.busy, np.ones((3, 3), np.uint8))
        self.tall = (top - self.ground > 3.5).astype(np.uint8)  # houses, not streets or fences

    def at(self, grid, p):
        ij = np.floor(np.asarray(p, float).reshape(-1, 2) - BUILT).astype(int)
        return grid[np.clip(ij[:, 1], 0, grid.shape[0] - 1), np.clip(ij[:, 0], 0, grid.shape[1] - 1)]

    def height(self, p):
        """Between the middles of the squares, so that a slope is a slope."""
        q = np.asarray(p, float).reshape(-1, 2) - BUILT - 0.5
        i = np.floor(q).astype(int)
        f = q - i
        g = lambda a, b: self.ground[np.clip(i[:, 1] + b, 0, self.ground.shape[0] - 1), np.clip(i[:, 0] + a, 0, self.ground.shape[1] - 1)]
        return (g(0, 0) * (1 - f[:, 0]) + g(1, 0) * f[:, 0]) * (1 - f[:, 1]) + (g(0, 1) * (1 - f[:, 0]) + g(1, 1) * f[:, 0]) * f[:, 1]

    def share(self, shape):
        """How much of a shape is taken by something already drawn."""
        p = grid_in(shape, 1.0)
        return float(self.at(self.busy, p).mean()) if len(p) else float(self.at(self.busy, shape.centroid.coords)[0])

    def outline(self, size=250):
        """Everything drawn already within REACH, a metre wider all round, as shapes square by square."""
        a, b, c, d = REACH.bounds
        out = []
        for x in range(int(a // size) * size, int(c), size):
            for z in range(int(b // size) * size, int(d), size):
                at = np.array([x, z])
                i, j = at - BUILT
                part = np.pad(self.near[j : j + size + 1, i : i + size + 1], 1)
                if not part.any():
                    continue
                shapes, tree = cv2.findContours(part, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
                rings = [q[:, 0] - 0.5 + at for q in shapes]
                for k, q in enumerate(rings):
                    if tree[0][k][3] < 0 and len(q) > 2:
                        holes = [r for h, r in enumerate(rings) if tree[0][h][3] == k and cv2.contourArea(shapes[h]) > 40]
                        out += shapely.get_parts(Polygon(q, holes).buffer(0.5).simplify(0.4)).tolist()
        return out


def grid_in(shape, step):
    a, b, c, d = shape.bounds
    p = np.stack(np.meshgrid(np.arange(a + step / 2, c, step), np.arange(b + step / 2, d, step)), -1).reshape(-1, 2)
    return p[shapely.contains_xy(shape, p[:, 0], p[:, 1])]


def bearing(g):
    """Direction of a building's walls, 0 to 90 degrees, by the length of its sides."""
    d = np.diff(shapely.get_coordinates(g.exterior), axis=0)
    n = np.hypot(*d.T)
    a = np.sum(n**2 * np.exp(4j * np.arctan2(d[:, 1], d[:, 0])))
    return np.degrees(np.angle(a)) / 4 % 90


turned = lambda a, b: abs((a - b + 45) % 90 - 45)


def rows(shapes):
    """Houses that touch and stand square to one another: a curved row comes apart into straight ones."""
    tree, way = STRtree(shapes), [bearing(g) for g in shapes]
    a, b = tree.query(shapes, predicate="dwithin", distance=0.5)
    beside = {}
    for i, j in zip(a.tolist(), b.tolist()):
        if i != j:
            beside.setdefault(i, []).append(j)
    done, out = set(), []
    for i in sorted(range(len(shapes)), key=lambda k: -shapes[k].area):
        if i in done or shapes[i].area < 18:
            continue
        done.add(i)
        row, open_, mean = [i], [i], np.exp(4j * np.radians(way[i])) * shapes[i].area
        while open_:
            for j in beside.get(open_.pop(0), []):
                if j not in done and shapes[i].area < 420 and shapes[j].area < 420 and turned(way[j], np.degrees(np.angle(mean)) / 4) < 5:
                    done.add(j)
                    row.append(j)
                    open_.append(j)
                    mean += np.exp(4j * np.radians(way[j])) * shapes[j].area
        out.append((row, np.degrees(np.angle(mean)) / 4 % 90))
    return out


def fit(shape, u, ridge=None, houses=1, depth=0):
    """Main ranges and back additions of one straight row. u: direction of the ridge, or None to find it."""
    v = np.array([-u[1], u[0]])
    p = shapely.get_coordinates(shape) @ np.column_stack([u, v])
    lo, size = p.min(0), np.ptp(p, axis=0)
    if ridge is None and size[1] > size[0]:
        return fit(shape, v, True, houses, depth)
    n = np.maximum(1, np.round(size / 0.5).astype(int))
    if n.prod() > 4_000_000:
        return [], []
    a, d = (lo[k] + (np.arange(n[k]) + 0.5) * size[k] / n[k] for k in (0, 1))
    A, D = np.meshgrid(a, d, indexing="ij")
    q = A[..., None] * u + D[..., None] * v
    G = shapely.contains_xy(shape, q[..., 0], q[..., 1])
    if not G.any():
        return [], []
    full = G.mean(1) > 0  # squares along it with any building at all
    deep = G[full].mean(0)
    k0 = k1 = int(np.argmax(np.convolve(deep, np.ones(5) / 5, "same")))
    least = 0.72 * deep[k0]
    while k0 > 0 and deep[k0 - 1] >= least:
        k0 -= 1
    while k1 < len(deep) - 1 and deep[k1 + 1] >= least:
        k1 += 1
    band = np.zeros(n[1], bool)
    band[k0 : k1 + 1] = True
    on = G[:, band].mean(1) > 0.5
    main, used = [], np.zeros_like(G)
    for i0, i1 in runs(on):
        if (i1 - i0) * size[0] / n[0] > 2.5 and (k1 - k0 + 1) * size[1] / n[1] > 2.2:
            main.append(rect(lo, size, n, i0, i1, k0, k1 + 1, u, v))
            used[i0:i1, k0 : k1 + 1] = True
    if depth < 5 and houses > 2 and (G & used).sum() < 0.6 * G.sum():  # it steps back: try the halves
        cut = lo[0] + size[0] / 2
        half = LineString([cut * u + (lo[1] - 9) * v, cut * u + (lo[1] + size[1] + 9) * v])
        parts = [g for g in shapely.get_parts(shapely.ops.split(shape, half)) if g.area > 8] if shape.geom_type == "Polygon" else []
        if len(parts) > 1:
            both = [fit(g, u, True, houses // 2, depth + 1) for g in parts]
            return [m for f in both for m in f[0]], [w for f in both for w in f[1]]
    rest = (G & ~used).astype(np.uint8)
    rest = cv2.morphologyEx(rest, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    wings = []
    count, lab, st, _ = cv2.connectedComponentsWithStats(rest, connectivity=4)
    for x0, y0, w, h, m in st[1:]:  # x runs along the depth here, y along the row
        if m * size.prod() / n.prod() > 5:
            wings.append(rect(lo, size, n, y0, y0 + h, x0, x0 + w, u, v, (m / (w * h)) ** 0.5))
    return main, wings


def runs(on):
    e = np.flatnonzero(np.diff(np.concatenate([[0], on.astype(int), [0]])))
    return list(zip(e[::2].tolist(), e[1::2].tolist()))


def rect(lo, size, n, i0, i1, k0, k1, u, v, fill=1.0):
    s = size / n
    a, d = lo[0] + (i0 + i1) / 2 * s[0], lo[1] + (k0 + k1) / 2 * s[1]
    return [*(a * u + d * v), *u, (i1 - i0) * s[0] / 2 * fill, (k1 - k0) * s[1] / 2 * fill]


def corners(b):
    c, u = np.array(b[:2]), np.array(b[2:4])
    v = np.array([-u[1], u[0]])
    return np.array([c + s * b[4] * u + t * b[5] * v for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))])


class Out:
    """Triangles by level, kind of surface and colour; sorted into tiles at the end. `at` holds a whole building to one tile."""

    def __init__(self):
        self.parts = {}

    def add(self, levels, surface, colour, tri, uv, at=None):
        tri = np.asarray(tri, float).reshape(-1, 3, 3)
        uv = np.asarray(uv, float).reshape(-1, 3, 2)
        mid = np.tile(np.asarray(at, float), (len(tri), 1)) if at is not None else tri[:, :, [0, 2]].mean(1)
        for level in levels:
            self.parts.setdefault((level, surface, tuple(colour)), []).append((tri, uv, mid))

    def quad(self, levels, surface, colour, a, b, c, d, uv, at=None):
        self.add(levels, surface, colour, [[a, b, c], [a, c, d]], [[uv[0], uv[1], uv[2]], [uv[0], uv[2], uv[3]]], at)

    def tiles(self):
        """(level, x, z, surface, colour) and its vertices: place, normal, place on the surface."""
        found = []
        for (level, surface, colour), parts in self.parts.items():
            tri, uv, mid = (np.concatenate([p[k] for p in parts]) for k in range(3))
            n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            keep = np.linalg.norm(n, axis=1) > 1e-6
            data = np.concatenate([tri, np.repeat(n[:, None], 3, 1), uv], 2)[keep].astype("<f4")
            tile, which = np.unique(np.floor(mid[keep] / (500 if level == 2 else 250)).astype(int), axis=0, return_inverse=True)
            order = np.argsort(which.ravel(), kind="stable")
            for t, part in zip(tile.tolist(), np.split(data[order], np.cumsum(np.bincount(which.ravel()))[:-1])):
                found.append(((level, *t, surface, colour), part.reshape(-1, 8)))
        return sorted(found, key=lambda f: f[0])


def block(out, levels, b, low, eaves, rise, wall, roof, shift=0.0, across=False):
    """A plain building: four walls, a pitched roof, its ridge along the longer way unless `across`."""
    b = list(b)
    if across:
        b = [b[0], b[1], -b[3], b[2], b[5], b[4]]
    q = corners(b)
    P = lambda k, y: np.array([q[k][0], y, q[k][1]])
    L, W = b[4] * 2, b[5] * 2
    r0, r1 = (P(0, 0) + P(3, 0)) / 2 + [0, eaves + rise, 0], (P(1, 0) + P(2, 0)) / 2 + [0, eaves + rise, 0]
    at = b[:2]
    slope = np.hypot(W / 2, rise)
    for i, j, wide in ((0, 1, L), (2, 3, L), (3, 0, W), (1, 2, W)):
        s = shift if wide == L else 0
        out.quad(levels, "brick", wall, P(j, low), P(i, low), P(i, eaves), P(j, eaves), [(s + wide, low), (s, low), (s, eaves), (s + wide, eaves)], at)
    out.add(levels, "brick", wall, [[P(0, eaves), P(3, eaves), r0]], [[(0, eaves), (W, eaves), (W / 2, eaves + rise)]], at)
    out.add(levels, "brick", wall, [[P(2, eaves), P(1, eaves), r1]], [[(0, eaves), (W, eaves), (W / 2, eaves + rise)]], at)
    out.quad(levels, "roof", roof, P(1, eaves), P(0, eaves), r0, r1, [(L, 0), (0, 0), (0, slope), (L, slope)], at)
    out.quad(levels, "roof", roof, P(3, eaves), P(2, eaves), r1, r0, [(0, 0), (L, 0), (L, slope), (0, slope)], at)


def homely(out, b, ground, eaves, rise, wall, bay=4.9):
    """Windows front and back at even bays, and a chimney stack to every other party wall. Near tiles only."""
    c, u = np.array(b[:2]), np.array(b[2:4])
    v = np.array([-u[1], u[0]])
    n = max(1, round(2 * b[4] / bay))
    a = (np.arange(n) + 0.5) * 2 * b[4] / n - b[4]
    floors = [f for f in (1.1, 3.9, 6.2) if ground + f + 1.4 < eaves]
    P = lambda s, t, y: np.array([c[0] + s * u[0] + t * v[0], y, c[1] + s * u[1] + t * v[1]])
    if floors:
        x, y, side = (k.ravel() for k in np.meshgrid(a, ground + np.array(floors), [-1, 1]))
        t, w = side * (b[5] + 0.04), -side * 0.55
        q = [P(x + w, t, y), P(x - w, t, y), P(x - w, t, y + 1.4), P(x + w, t, y + 1.4)]
        tri = np.stack([q[0], q[1], q[2], q[0], q[2], q[3]], 1).T.reshape(-1, 6, 3)
        out.add([1], "glass", GLASS, tri, np.zeros((len(tri) * 2, 3, 2)), b[:2])
    if 2 * b[4] < 3.5:
        return
    for x in np.arange(0, n + 1, 2) * 2 * b[4] / n - b[4]:
        x = np.clip(x, -b[4] + 0.45, b[4] - 0.45)
        q = [(x - 0.4, -0.7), (x + 0.4, -0.7), (x + 0.4, 0.7), (x - 0.4, 0.7)]
        low, top = eaves + rise - 0.7, eaves + rise + 1.25
        for i in range(4):
            j = (i + 1) % 4
            out.quad([1], "brick", wall, P(*q[j], low), P(*q[i], low), P(*q[i], top), P(*q[j], top), [(0.8, 0), (0, 0), (0, 2), (0.8, 2)], b[:2])
        out.quad([1], "brick", wall, P(*q[3], top), P(*q[2], top), P(*q[1], top), P(*q[0], top), [(0, 0), (0.8, 0), (0.8, 1.4), (0, 1.4)], b[:2])


def named(shapes, tree):
    """Churches, chapels and schools: the building next to their name on the plan."""
    import pandas as pd

    t = pd.read_pickle(WORK / "text.pickle")
    word = t.label_corrected.fillna(t.label_raw).astype(str)
    kind = np.select([word.str.contains(r"Church(?! Farm| Room)"), word.str.contains(r"Chap|Synag"), word.str.contains(r"School|Hall$|Institute")], ["church", "chapel", "public"], "")
    out = {}
    for k, x, z in zip(kind, t.x, t.z):
        if not k or not REACH.contains(Point(x, z)):
            continue
        near = [(shapes[i].distance(Point(x, z)) - shapes[i].area**0.5 * 0.4, i) for i in tree.query(Point(x, z), predicate="dwithin", distance=40) if shapes[i].area > (150 if k != "chapel" else 90) and shapely.minimum_bounding_radius(shapes[i]) < 45]
        if near:
            out.setdefault(min(near)[1], k)
    return out


def build():
    began = time.time()
    tell = lambda what: print(f"{time.time() - began:.0f} s", what, flush=True)
    drawn, out, note = Drawn(), Out(), Counter()
    keep_out = {n: Polygon(points(p)) for n, p in register("without")}
    shut = shapely.union_all(list(keep_out.values()))
    railways = [(n, float(w), points(p)) for n, w, p in register("railway")]
    line = shapely.union_all([LineString(p[:, :2]).buffer(w / 2) for _, w, p in railways])
    for s in (shut, line, REACH):
        shapely.prepare(s)

    tell("which buildings")
    outlines = pickle.loads((WORK / "footprints-wide.pickle").read_bytes())
    missing = [Polygon(r) for r in json.loads((WORK / "missing-outlines.json").read_text())]
    kinds, extra = {}, []
    for k, p in register("missing"):
        g = min(missing, key=lambda g: g.distance(Point(points(p)[0])))
        assert g.distance(Point(points(p)[0])) < 6, p
        kinds[len(outlines) + len(extra)] = k
        extra.append(g)
    every, left = outlines + extra, []
    inside = np.flatnonzero(REACH.contains(shapely.centroid(every)))
    use = []
    for i in inside.tolist():
        g = every[i]
        if shut.intersects(g) and g.intersection(shut).area > 1.5:
            left.append(i)
        elif drawn.share(g) > 0.12:
            note["outlines already modelled"] += 1
        elif line.intersects(g) and g.intersection(line).area > 0.25 * g.area:
            note["outlines that are bridges or on the railway"] += 1
        else:
            use.append(i)
    shapes = [every[i].simplify(0.1) for i in use]
    note["outlines used"], note["found on the plan, not in the outlines"] = len(use), len(extra)
    tree = STRtree(shapes)
    special = named(shapes, tree) | {use.index(i): k for i, k in kinds.items() if i in use}
    streets = json.loads((WORK / "streets.json").read_text())["streets"]
    ways = STRtree([LineString(s["line"]) for s in streets])
    high = shapely.union_all([LineString(s["line"]).buffer(s["width"] / 2 + 7) for s in streets if s.get("name", "").startswith(("High Road, Ley", "High Street North"))])

    blocks = []  # [rect, kind, wing]
    plain = [i for i in range(len(shapes)) if i not in special]
    for row, way in [([plain[k] for k in r], w) for r, w in rows([shapes[i] for i in plain])] + [([i], bearing(shapes[i])) for i in special]:
        g = shapely.union_all([shapes[i].buffer(0.3, join_style="mitre") for i in row]).buffer(-0.25, join_style="mitre")
        g = max(shapely.get_parts(g), key=lambda p: p.area) if g.geom_type != "Polygon" else g
        if g.is_empty:
            continue
        u = np.array([np.cos(np.radians(way)), np.sin(np.radians(way))])
        r = shapely.get_coordinates(g) @ np.column_stack([u, [-u[1], u[0]]])
        ridge = None
        if len(row) <= 3 and g.area < 300 and row[0] not in special:  # a pair or a villa: its ridge runs with the street
            j = ways.query_nearest(g, max_distance=45)
            if len(j):
                s = ways.geometries[j[0]]
                at = s.project(g.centroid)
                d = np.array(s.interpolate(at + 2).coords[0]) - s.interpolate(max(0, at - 2)).coords[0]
                if abs(d @ u) < abs(d @ [-u[1], u[0]]):
                    u = np.array([-u[1], u[0]])
                ridge = True
        kind = special.get(row[0]) or ("shed" if g.area < 40 else "public" if g.area > 420 and len(row) == 1 else "villa" if g.area > 130 and len(row) == 1 else "houses")
        if kind == "houses" and high.contains(g.centroid):
            kind = "shops"
        main, wings = fit(g, u, ridge, len(row))
        if not main:
            note["too small or too odd to draw"] += 1
        tone = int(abs(round(g.centroid.x / 41) * 7 + round(g.centroid.y / 57) * 3))  # one brick and one slate to a row
        blocks += [[b, kind, False, tone] for b in main] + [[b, kind, True, tone] for b in wings if main]
        note[f"{kind} (straight rows or single buildings)"] += bool(main)
    size = {"houses": "houses", "public": "public", "chapel": "chapel"}
    for kind, deep, p in register("row"):
        q = points(p)
        u, n = q[1] - q[0], np.hypot(*(q[1] - q[0]))
        b = [*q.mean(0), *(u / n), n / 2, float(deep) / 2]
        if b[5] > b[4]:
            b = [b[0], b[1], -b[3], b[2], b[5], b[4]]
        g = Polygon(corners(b))
        tone = int(abs(round(b[0] / 41) * 7 + round(b[1] / 57) * 3))
        if not REACH.contains(g.centroid) or drawn.share(g) > 0.12:
            note["rows of the six-inch map already modelled"] += 1
            continue
        clash = tree.query(g, predicate="intersects")
        if len(clash) and shapely.union_all([shapes[i] for i in clash]).intersection(g).area > 0.2 * g.area:
            # partly traced: only the part no outline covers
            free = shapely.get_parts(g.difference(shapely.union_all([shapes[i].buffer(1) for i in clash])))
            free = [f for f in free if f.area > 60]
            note["rows of the six-inch map partly in the outlines"] += 1
            for f in free:
                blocks += [[m, size[kind], False, tone] for m in fit(f, np.array(b[2:4]), True)[0]]
            continue
        note["rows and buildings from the six-inch map"] += 1
        blocks.append([b, size[kind], False, tone])

    tell("buildings")
    outer = []
    for b, kind, wing, tone in blocks:
        q = corners(b)
        poly = Polygon(q)
        if drawn.at(drawn.wet, q).any():
            note["blocks dropped at the edge of water"] += 1
            continue
        if drawn.share(poly) > 0.15:
            note["blocks dropped at the seam"] += 1
            continue
        outer.append(poly)
        wall = STONE if kind == "church" else WALLS[tone % len(WALLS)]
        roof = ROOFS[tone % len(ROOFS)]
        eaves = EAVES[kind] + (tone % 3 - 1) * 0.25
        rise = min(b[5] * 0.62, {"church": 7.0, "chapel": 4.5, "public": 3.6}.get(kind, 3.1))
        y = drawn.height(np.vstack([q, [b[:2]]]))
        if wing:
            if kind == "shed":
                continue
            block(out, [1], b, y.min() - 0.8, np.median(y) + min(eaves - 1.3, 4.5), min(b[5], b[4]) * 0.5, wall, roof, across=b[5] > b[4])
            note["back additions"] += 1
            continue
        note["blocks"] += 1
        pieces = max(1, int(np.ceil(b[4] * 2 / LONGEST))) if np.ptp(y) > 0.5 else 1
        for k in range(pieces):
            c = [*(np.array(b[:2]) + np.array(b[2:4]) * b[4] * ((2 * k + 1) / pieces - 1)), b[2], b[3], b[4] / pieces, b[5]]
            h = drawn.height(np.vstack([corners(c), [c[:2]]]))
            block(out, [1], c, h.min() - 1.2, np.median(h) + eaves, rise, wall, roof, k * 2 * c[4])
            if kind in ("houses", "shops", "villa"):
                homely(out, c, np.median(h), np.median(h) + eaves, rise, wall)
        if b[4] * b[5] * 4 > 45:
            block(out, [2], b, y.min() - 2.0, np.median(y) + eaves, rise, wall, roof)

    tell("streets")
    solid = [shapes[i].buffer(0.3) for i in range(len(shapes))] + [p.buffer(0.2) for p in outer]
    level_ways = [(w, p) for n, w, p in railways if p[:, 2].max() < 1]
    there = drawn.outline()
    tell(f'{len(there)} shapes modelled')
    ground_rail = shapely.union_all([LineString(p[:, :2]).buffer(w / 2) for w, p in level_ways])
    road = shapely.union_all([LineString(s["line"]).buffer(s["width"] / 2, cap_style="flat") for s in streets] + [LineString(s["line"]).buffer(s["width"] / 2 - 0.5) for s in streets])
    road = road.intersection(REACH)
    road = less(road, [*solid, shut, *there, ground_rail]).buffer(-0.6).buffer(0.6).simplify(0.25)
    road = shapely.union_all([g for g in shapely.get_parts(road) if g.area > 60])
    tell('road cut')
    rail_bed = less(shapely.union_all([LineString(p[:, :2]).buffer(w / 2, cap_style="flat") for w, p in level_ways]), [*there, shut]).simplify(0.2)
    note["streets, hectares"] = round(road.area / 1e4, 1)
    tell("sewer, railways and the ground under the streets")
    bank = sewer(out, drawn)
    for shape, surface, colour in ((road, "road", ROAD), (rail_bed, "ballast", DECK)):
        lay(out, drawn, shape, surface, colour, bank)
    for w, p in level_ways:  # two tracks, as two darker strips
        for off in (-1.75, 1.75):
            strip = LineString(p[:, :2]).offset_curve(off).buffer(1.25, cap_style="flat").intersection(rail_bed)
            lay(out, drawn, strip, "track", BALLAST, bank, extra=0.05)
    for name, w, p in railways:
        if p[:, 2].max() > 1:
            viaduct(out, drawn, w, p, road)

    tell("what goes to the tiles")
    head, chunks, offset = [], [], 0
    for (level, tx, tz, surface, colour), data in out.tiles():
        head.append({"level": level, "x": tx, "z": tz, "surface": surface, "colour": colour, "vertices": len(data), "offset": offset})
        chunks.append(data.tobytes())
        offset += len(chunks[-1])
    (WORK / "distance.bin").write_bytes(b"".join(chunks))
    c = shapely.centroid([every[i] for i in left])
    house = [i for i in left if keep_out["West Ham Union Workhouse"].contains(every[i].centroid)]
    summary = {k: v for k, v in sorted(note.items())} | {"left out in " + n: sum(p.contains(q) for q in c) for n, p in keep_out.items()}
    (WORK / "distance.json").write_text(json.dumps({"parts": head, "summary": summary, "workhouse": {"ids": house, "at": [[round(every[i].centroid.x, 1), round(every[i].centroid.y, 1), round(every[i].area)] for i in house]}}))
    pickle.dump({"blocks": outer, "road": road, "rail": rail_bed}, open(WORK / "distance-plan.pickle", "wb"))
    print(json.dumps(summary, indent=1))


def less(shape, others, size=250):
    """A wide shape without a great many small ones, taken square by square."""
    tree = STRtree(others)
    a, b, c, d = shape.bounds
    x, z = (k.ravel() for k in np.meshgrid(np.arange(np.floor(a / size) * size, c, size), np.arange(np.floor(b / size) * size, d, size)))
    shapely.prepare(shape)
    out = []
    for cell in shapely.box(x, z, x + size, z + size):
        g = shape.intersection(cell)
        if not g.is_empty:
            near = tree.query(g, predicate="intersects")
            out.append(g.difference(shapely.union_all(shapely.intersection(tree.geometries[near], cell.buffer(1)))) if len(near) else g)
    return shapely.union_all(out)


def lay(out, drawn, shape, surface, colour, bank, extra=0.0):
    """A flat shape draped on the ground: cut into squares small enough to follow it, then into triangles."""
    for level, size, slack in ((1, 25, 0.0), (2, 100, 0.8)):
        g = shape.simplify(slack) if slack else shape
        if g.is_empty:
            continue
        a, b, c, d = g.bounds
        shapely.prepare(g)
        x, z = (k.ravel() for k in np.meshgrid(np.arange(np.floor(a / size) * size, c, size), np.arange(np.floor(b / size) * size, d, size)))
        cells = shapely.box(x, z, x + size, z + size)
        cells = cells[shapely.intersects(g, cells)]
        tris = []
        for piece in shapely.get_parts(shapely.intersection(g, cells)):
            for part in shapely.get_parts(piece):
                if part.geom_type == "Polygon" and part.area > (0.3 if level == 1 else 4):
                    for t in shapely.get_parts(shapely.constrained_delaunay_triangles(part)):
                        p = shapely.get_coordinates(t.exterior)[:3]
                        e, f = p[1] - p[0], p[2] - p[0]
                        if abs(e[0] * f[1] - e[1] * f[0]) < 0.4:  # a sliver along the edge of a square
                            continue
                        tris.append(p if e[0] * f[1] - e[1] * f[0] < 0 else p[::-1])
        p = np.array(tris)
        y = np.fmax(drawn.height(p.reshape(-1, 2)), bank(p.reshape(-1, 2))).reshape(-1, 3) + extra
        out.add([level], surface, colour, np.stack([p[..., 0], y, p[..., 1]], -1), p)


def sewer(out, drawn):
    """The bank of the Northern Outfall Sewer, on from where the landscape ends it: a plain grassed bank."""
    ((name, crest, foot, level, p),) = register("bank")
    q, crest, foot, level = points(p), float(crest) / 2, float(foot) / 2, float(level)
    q = shapely.get_coordinates(shapely.segmentize(LineString(q), 60))
    line = LineString(q)
    d = np.gradient(q, axis=0)
    d /= np.hypot(*d.T)[:, None]
    v = np.column_stack([-d[:, 1], d[:, 0]])
    ring = []
    for off, high in ((-foot, 0), (-crest, 1), (crest, 1), (foot, 0)):
        at = q + v * off
        ring.append(np.column_stack([at[:, 0], np.full(len(q), level) if high else drawn.height(at) - 0.6, at[:, 1]]))
    along = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])
    for k, colour in ((0, GRASS), (1, GRASS), (2, GRASS)):
        A, B = ring[k], ring[k + 1]
        w = np.linalg.norm(B - A, axis=1).mean()
        for i in range(len(q) - 1):
            uv = [(along[i], 0), (along[i], w), (along[i + 1], w), (along[i + 1], 0)]
            for levels in ([1], [2]):
                out.quad(levels, "grass", colour, A[i], B[i], B[i + 1], A[i + 1], uv, ((A[i] + B[i + 1]) / 2)[[0, 2]])
    a, b, c, e = ring[0][-1], ring[1][-1], ring[2][-1], ring[3][-1]
    for levels in ([1], [2]):
        out.quad(levels, "grass", GRASS, a, e, c, b, [(0, 0), (2 * foot, 0), (foot + crest, level), (foot - crest, level)], a[[0, 2]])

    def height(p):
        far = shapely.distance(line, shapely.points(p))
        ground = drawn.height(p)
        t = np.clip((foot + 6 - far) / (foot + 6 - crest), 0, 1)
        return np.where(far < foot + 6, ground + (level + 0.05 - ground) * t, ground)

    return height


def viaduct(out, drawn, w, p, road):
    """The Tottenham and Forest Gate line: a level deck on brick walls, open where a street passes beneath, whether that street is new or drawn already."""
    line = LineString(p[:, :2])
    s = np.arange(0, line.length, 6.0)
    q = shapely.get_coordinates(line.interpolate(s))
    along = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))])
    ground = drawn.height(q)
    wide = np.ones(41) / 41
    smooth_ = np.convolve(np.pad(ground, 20, mode="edge"), wide, "valid")
    deck = smooth_ + np.interp(s, along, p[:, 2])
    d = np.gradient(q, axis=0)
    d /= np.hypot(*d.T)[:, None]
    v = np.column_stack([-d[:, 1], d[:, 0]]) * w / 2
    across = np.array([shapely.get_coordinates(line.interpolate(s)) + v * k for k in (-1, -0.5, 0, 0.5, 1)])
    free = ~np.any([drawn.at(drawn.tall, a) > 0 for a in across], axis=0)
    ends = np.flatnonzero(np.diff(np.concatenate([[False], free, [False]])))
    for a, b in ends.reshape(-1, 2):  # no stump left between two houses
        free[a:b] &= b - a > 8
    shapely.prepare(road)
    under = shapely.dwithin(road, shapely.points(q), 3.5) | np.any([drawn.at(drawn.near, a) > 0 for a in across], axis=0)
    print(f"viaduct: {free.mean():.0%} of its length clear, {under[free].mean():.0%} open below; stops at {q[~free].round().tolist()}")
    P = lambda i, side, y: np.array([q[i][0] + v[i][0] * side, y, q[i][1] + v[i][1] * side])
    for levels, step in (([1], 1), ([2], 4)):
        for i in range(0, len(q) - step, step):
            j = i + step
            if not (free[i] and free[j]):
                continue
            at = q[i]
            uv = [(s[i], 0), (s[j], 0), (s[j], w), (s[i], w)]
            out.quad(levels, "ballast2", DECK, P(j, -1, deck[j]), P(i, -1, deck[i]), P(i, 1, deck[i]), P(j, 1, deck[j]), uv, at)
            if step == 1:
                for off in (-0.39, 0.39):
                    out.quad(levels, "ballast2", BALLAST, P(j, off - 0.28, deck[j] + 0.06), P(i, off - 0.28, deck[i] + 0.06), P(i, off + 0.28, deck[i] + 0.06), P(j, off + 0.28, deck[j] + 0.06), uv, at)
            open_ = under[i : j + 1].all() if step == 1 else False
            for side in (-1, 1):
                a, b = (i, j) if side < 0 else (j, i)
                low = (deck[a] - 1.3, deck[b] - 1.3) if open_ else (ground[a] - 1, ground[b] - 1)
                face = lambda a, b, la, lb, ha, hb, k: out.quad(levels, "brick", WALLS[1], P(a, k, la), P(b, k, lb), P(b, k, hb), P(a, k, ha), [(s[a], la), (s[b], lb), (s[b], hb), (s[a], ha)], at)
                face(b, a, low[1], low[0], deck[b] + 1.0, deck[a] + 1.0, side)
                face(a, b, deck[a], deck[b], deck[a] + 1.0, deck[b] + 1.0, side * 0.93)
                near, far = sorted((side, side * 0.93))
                out.quad(levels, "brick", WALLS[1], P(j, near, deck[j] + 1), P(i, near, deck[i] + 1), P(i, far, deck[i] + 1), P(j, far, deck[j] + 1), uv, at)
            if open_:
                out.quad(levels, "brick", WALLS[1], P(i, -1, deck[i] - 1.3), P(j, -1, deck[j] - 1.3), P(j, 1, deck[j] - 1.3), P(i, 1, deck[i] - 1.3), uv, at)
            for k, here in ((i, i == 0 or not free[i - 1] or (step == 1 and under[i - 1 : j].all() and not open_)), (j, j + step >= len(q) or not free[min(j + step, len(q) - 1)] or (step == 1 and under[j : j + 2].all() and not open_))):
                if here and not open_:
                    a, b = (1, -1) if k == i else (-1, 1)
                    out.quad(levels, "brick", WALLS[1], P(k, a, ground[k] - 1), P(k, b, ground[k] - 1), P(k, b, deck[k]), P(k, a, deck[k]), [(0, 0), (w, 0), (w, 6), (0, 6)], at)


if __name__ == "__main__":
    {"read": read, "build": build}[sys.argv[1]]()
