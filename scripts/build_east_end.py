"""The eastern end about 1893-96: North Woolwich, Cyprus, Gallions, Beckton Gasworks, the Northern Outfall works, Barking Creek mouth.

A set of tiles apart from the published landscape, which stays as it is: raised ground, banks and walls are laid over the plain marsh
already drawn, and what is drawn already is measured (sample_east_end.mjs) and left alone. Sources, order of work and guesses:
scenes/east-end/SOURCES.md.

    python3 scripts/build_east_end.py outlines <london_buildings_1891-96_corr_v1.gpkg>      into .world-bake/east/outlines.pickle
    python3 scripts/build_east_end.py read      buildings, water and outlines from the maps, into .world-bake/east/read.pickle
    python3 scripts/build_east_end.py build     .world-bake/east/east.{json,bin}, for bake_east_end.mjs
"""
import json
import pickle
import sys
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

import build_north_east_distance as ne
import east_end_map as maps
from east_end_map import AREA, ROOT, WORK

X0, Z0, WIDE, DEEP = 2800, 400, 4500, 3600  # the measured grid, 1 m squares
WALLS, ROOFS, STONE, ROAD, BALLAST, GRASS, DECK, GLASS = ne.WALLS, ne.ROOFS, ne.STONE, ne.ROAD, ne.BALLAST, ne.GRASS, ne.DECK, ne.GLASS
IRON, RUST, TIMBER, CINDER, WATER, RAIL = (0.066, 0.068, 0.056), (0.09, 0.07, 0.05), (0.095, 0.075, 0.05), (0.09, 0.08, 0.06), (0.04, 0.05, 0.05), (0.15, 0.155, 0.16)
STREET_BRICK = WALLS[1]
points = lambda t: np.array([[float(v) for v in p.split(",")] for p in t.split()])


def register(kind):
    for line in (ROOT / "data/maps/east-end-1893.txt").read_text().splitlines():
        f = [v.strip() for v in line.split("|")]
        if f[0] == kind:
            yield f[1:]


# ---------------------------------------------------------------- reading the maps


def outlines(file):
    """The building outlines traced by machine from the five-foot plans (EPFL), which reach North Woolwich, Cyprus and Gallions."""
    import geopandas
    from pyproj import Transformer

    from footprint_frame import DX, DZ

    to = Transformer.from_crs(27700, 3857, always_xy=True)
    found = geopandas.read_file(file, bbox=to.transform(541700, 179409) + to.transform(546100, 182809)).to_crs(27700)
    move = lambda a: np.column_stack([a[:, 0] - 538900 + DX, 183209 - a[:, 1] + DZ])
    found = [shapely.transform(p, move) for g in found.geometry for p in shapely.get_parts(g)]
    (WORK / "outlines.pickle").write_bytes(pickle.dumps(found))
    print(len(found), "outlines")


CELL = 0.25


def wet_or_roofed(job):
    """Outlines of the blue and, in the places the register names, of the ruled patches of one sheet of the map."""
    box, inner, roofed = job
    hsv = cv2.cvtColor(maps.best(box, CELL), cv2.COLOR_RGB2HSV)
    wet = ((hsv[:, :, 0] > 95) & (hsv[:, :, 0] < 118) & (hsv[:, :, 1] > 28) & (hsv[:, :, 2] > 120)).astype(np.uint8)
    wet = cv2.morphologyEx(cv2.morphologyEx(wet, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)), cv2.MORPH_OPEN, np.ones((4, 4), np.uint8))
    mask = maps.hatched(box, CELL) & (1 - cv2.dilate(wet, np.ones((5, 5), np.uint8))) if roofed else wet
    found = []
    for q in cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
        if len(q) > 3:
            g = max(shapely.get_parts(Polygon((q[:, 0] + 0.5) * CELL + box[:2]).buffer(0)), key=lambda p: p.area, default=None)
            if g is not None and g.area > 22 and (not roofed or shapely.box(*inner).contains(g.representative_point())):
                found.append(g)
    return found


def read():
    looks = [points(p) for (p,) in register("look")]
    jobs = [((*(q[0] - 40), *(q[1] + 40)), q.ravel(), True) for q in looks]
    a, b, c, d = 3100, 540, 7100, 3300
    jobs += [((x - 30, z - 30, x + 530, z + 490), None, False) for x in range(a, c, 500) for z in range(b, d, 460)]
    with ProcessPoolExecutor(4) as pool:
        parts = list(pool.map(wet_or_roofed, jobs))
    keep = []
    for g in (g for p in parts[: len(looks)] for g in p):
        g = max(shapely.get_parts(g.buffer(-0.9).buffer(0.78, join_style="mitre")), key=lambda p: p.area, default=None)  # rails that run into a wall
        if g is None or g.is_empty or g.area < 20 or g.buffer(-1.3).is_empty:
            continue
        full = g.area / shapely.minimum_rotated_rectangle(g).area
        if full < (0.62 if g.area < 130 else 0.4):
            continue
        keep.append(g.simplify(0.45))
    water = shapely.union_all([g.buffer(0.3) for p in parts[len(looks) :] for g in p]).buffer(-0.3).simplify(0.35)
    water = [g for g in shapely.get_parts(water) if g.area > 25]
    (WORK / "read.pickle").write_bytes(pickle.dumps({"buildings": keep, "water": water}))
    print(len(keep), "buildings", len(water), "stretches of water")


# ---------------------------------------------------------------- the ground


class Drawn(ne.Drawn):
    """What the published model holds: its ground, its water, and where anything else stands."""

    def __init__(self):
        get = lambda what: np.fromfile(WORK / f"built.{what}.f32", "<f4").reshape(DEEP, WIDE)
        self.ground, water, top = get("ground"), get("water"), get("top")
        bare = self.ground < -90
        self.water = np.where(water > np.where(bare, -99, self.ground), water, -99)
        self.wet = (self.water > -90).astype(np.uint8)
        _, lab = cv2.distanceTransformWithLabels(bare.astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        value = np.zeros(lab.max() + 1, "f4")
        value[lab[~bare]] = self.ground[~bare]
        self.ground = value[lab]
        self.busy = (top > -90).astype(np.uint8)
        self.near = cv2.dilate(self.busy, np.ones((3, 3), np.uint8))
        self.tall = (top - self.ground > 3.5).astype(np.uint8)

    def at(self, grid, p):
        ij = np.floor(np.asarray(p, float).reshape(-1, 2) - [X0, Z0]).astype(int)
        return grid[np.clip(ij[:, 1], 0, DEEP - 1), np.clip(ij[:, 0], 0, WIDE - 1)]

    def base(self, p):
        q = np.asarray(p, float).reshape(-1, 2) - [X0, Z0] - 0.5
        i = np.floor(q).astype(int)
        f = q - i
        g = lambda a, b: self.ground[np.clip(i[:, 1] + b, 0, DEEP - 1), np.clip(i[:, 0] + a, 0, WIDE - 1)]
        return (g(0, 0) * (1 - f[:, 0]) + g(1, 0) * f[:, 0]) * (1 - f[:, 1]) + (g(0, 1) * (1 - f[:, 0]) + g(1, 1) * f[:, 0]) * f[:, 1]


class Land(Drawn):
    """The published ground with the raised ground of the register on it."""

    def __init__(self):
        super().__init__()
        self.made = [(n, float(level), float(slope), Polygon(points(p))) for n, level, slope, p in register("made")]
        self.banks = []
        for n, w, slope, surface, p in register("bank"):
            s = [float(v) for v in slope.split(",")]
            self.banks.append((n, float(w) / 2, (s[0], s[-1]), surface, points(p)))
        for _, _, _, g in self.made:
            shapely.prepare(g)

    def height(self, p):
        p = np.asarray(p, float).reshape(-1, 2)
        y = self.base(p)
        q = shapely.points(p)
        for _, level, slope, g in self.made:
            y = np.fmax(y, level - shapely.distance(g, q) / slope)
        for name, half, slope, _, line in self.banks:
            far, level, side = along(line, p, q)
            m = np.where(side > 0, slope[1], slope[0])
            if name in JOINED:
                m = np.interp(shapely.line_locate_point(LineString(line[:, :2]), q), [0, 70], [JOINED[name], slope[0]])
            y = np.fmax(y, level - np.maximum(0, far - half) / m)
        return y


def along(line, p, q):
    """Distance from a line, the level carried on it, and the side a point is on."""
    g = LineString(line[:, :2])
    far = shapely.distance(g, q)
    s = shapely.line_locate_point(g, q)
    d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))])
    level = np.interp(s, d, line[:, 2]) if line.shape[1] > 2 else np.zeros(len(p))
    i = np.clip(np.searchsorted(d, s, "right") - 1, 0, len(d) - 2)
    u = line[i + 1, :2] - line[i, :2]
    r = p - line[i, :2]
    return far, level, u[:, 0] * r[:, 1] - u[:, 1] * r[:, 0]


def frames(line, step=30):
    """A line in short steps, with the direction across it."""
    g = LineString(line[:, :2])
    q = shapely.get_coordinates(shapely.segmentize(g, step))
    d = np.gradient(q, axis=0)
    d /= np.hypot(*d.T)[:, None]
    return q, np.column_stack([-d[:, 1], d[:, 0]]), np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])


class Out(ne.Out):
    """With a few plain solids."""

    def box(self, levels, surface, colour, b, low, high, top=True, bottom=False, at=None):
        q = ne.corners(b)
        P = lambda k, y: np.array([q[k][0], y, q[k][1]])
        at = b[:2] if at is None else at
        size = [2 * b[4], 2 * b[5], 2 * b[4], 2 * b[5]]
        for k in range(4):
            j = (k + 1) % 4
            self.quad(levels, surface, colour, P(j, low), P(k, low), P(k, high), P(j, high), [(size[k], low), (0, low), (0, high), (size[k], high)], at)
        if top:
            self.quad(levels, surface, colour, P(3, high), P(2, high), P(1, high), P(0, high), [(0, size[1]), (size[0], size[1]), (size[0], 0), (0, 0)], at)
        if bottom:
            self.quad(levels, surface, colour, P(0, low), P(1, low), P(2, low), P(3, low), [(0, 0), (size[0], 0), (size[0], size[1]), (0, size[1])], at)

    def ring(self, levels, surface, colour, c, rings, sides, cap=True, at=None):
        """A round thing: (radius, height) from the bottom up."""
        a = np.arange(sides + 1) * 2 * np.pi / sides
        at = c if at is None else at
        P = lambda r, y, k: np.array([c[0] + r * np.cos(a[k]), y, c[1] + r * np.sin(a[k])])
        for (r0, y0), (r1, y1) in zip(rings, rings[1:]):
            for k in range(sides):
                u = [a[k] * max(r0, r1), a[k + 1] * max(r0, r1)]
                v0, v1 = (y0, y1) if abs(y1 - y0) > abs(r1 - r0) else (r0, r1)
                self.quad(levels, surface, colour, P(r0, y0, k + 1), P(r0, y0, k), P(r1, y1, k), P(r1, y1, k + 1), [(u[1], v0), (u[0], v0), (u[0], v1), (u[1], v1)], at)
        if cap:
            r, y = rings[-1]
            for k in range(sides):
                self.add(levels, surface, colour, [[np.array([c[0], y, c[1]]), P(r, y, k + 1), P(r, y, k)]], [[(0, 0), (r, 0), (r, 1)]], at)

    def beam(self, levels, surface, colour, a, b, w, at=None):
        """A square bar from one point in space to another."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        d = b - a
        n = np.linalg.norm(d)
        if n < 1e-6:
            return
        d /= n
        s = np.cross(d, [0, 1, 0]) if abs(d[1]) < 0.95 else np.array([1.0, 0, 0])
        s *= w / 2 / np.linalg.norm(s)
        t = np.cross(s, d)
        c = [s + t, -s + t, -s - t, s - t]
        at = a[[0, 2]] if at is None else at
        for i in range(4):
            j = (i + 1) % 4
            self.quad(levels, surface, colour, a + c[j], a + c[i], b + c[i], b + c[j], [(w, 0), (0, 0), (0, n), (w, n)], at)


def sheet(out, levels, surface, colour, flat, height, size=None, lift=0.0, at=None):
    """A flat shape laid at a height given for each corner."""
    for g in shapely.get_parts(flat):
        if g.geom_type != "Polygon" or g.area < 0.4:
            continue
        cells = [g]
        if size:
            a, b, c, d = g.bounds
            shapely.prepare(g)
            x, z = (k.ravel() for k in np.meshgrid(np.arange(np.floor(a / size) * size, c, size), np.arange(np.floor(b / size) * size, d, size)))
            boxes = shapely.box(x, z, x + size, z + size)
            cells = [p for p in shapely.get_parts(shapely.intersection(g, boxes[shapely.intersects(g, boxes)])) if p.geom_type == "Polygon" and p.area > 0.3]
        tris = []
        for part in cells:
            for t in shapely.get_parts(shapely.constrained_delaunay_triangles(part)):
                p = shapely.get_coordinates(t.exterior)[:3]
                e, f = p[1] - p[0], p[2] - p[0]
                turn = e[0] * f[1] - e[1] * f[0]
                if abs(turn) > 0.2:
                    tris.append(p if turn < 0 else p[::-1])
        if tris:
            p = np.array(tris)
            y = np.asarray(height(p.reshape(-1, 2)), float).reshape(-1, 3) + lift
            q = np.stack([p[..., 0], y, p[..., 1]], -1)
            if surface in ("road", "ballast"):  # no slivers standing on edge where a bank ends
                n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
                flat_ = n[:, 1] > 0.45 * np.linalg.norm(n, axis=1)
                q, p = q[flat_], p[flat_]
            if len(q):
                out.add(levels, surface, colour, q, p, at)


JOINED = {"Northern Outfall Sewer": 1.11}  # the steeper sides of the bank already drawn, eased into the slope on the map
YARDS = "Gasworks yard", "Outfall yard"


def earth(out, land):
    """Raised ground, banks and walls."""
    face = {"land": ("land", GRASS), "quay": ("quay", STREET_BRICK)}
    for name, level, slope, g in land.made:
        reach = slope * (level + 0.6)
        flat = lambda p: np.full(len(p), level)
        if name in YARDS:  # trodden cinders: the whole floor, so that no grass shows round what stands on it
            sheet(out, [1], "ballast", CINDER, g, flat, 25, -0.05)
            sheet(out, [2], "ballast", CINDER, g, flat, 60, -0.05)
            sheet(out, [1], "land", GRASS, g, flat, None, -0.12)  # walk.js lets a reader down only where there is land
        else:
            sheet(out, [1, 2], "land", GRASS, g, flat)
        inner = shapely.segmentize(g, 40)
        skirt = shapely.segmentize(g.buffer(reach, join_style="mitre", mitre_limit=2), 40).difference(inner)
        on = lambda p: np.where(shapely.distance(g, shapely.points(p)) < 0.05, level, np.minimum(level - 0.3, land.base(p) - 0.5))
        sheet(out, [1, 2], "land", GRASS, skirt, on)
    for name, half, slope, surface, line in land.banks:
        q, v, s = frames(line, 25)
        level = np.interp(s, np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))]), line[:, 2])
        rings = {}
        for side, m in ((-1, slope[0]), (1, slope[1])):
            m = np.interp(s, [0, 70], [JOINED[name], m]) if name in JOINED else m
            foot = np.full(len(q), half + 0.5)
            for _ in range(12):  # out to where the slope meets the ground drawn there
                foot = half + m * np.maximum(0.4, level - (land.base(q + v * (side * foot)[:, None]) - 0.35))
            edge = q + v * (side * foot)[:, None]
            rings[side] = np.column_stack([edge[:, 0], np.minimum(level - 0.4, land.base(edge) - 0.35), edge[:, 1]])
        crest = {k: np.column_stack([(q + v * k * half)[:, 0], level, (q + v * k * half)[:, 1]]) for k in (-1, 1)}
        look, colour = face[surface]
        for A, B, m, what in ((rings[-1], crest[-1], slope[0], None), (crest[-1], crest[1], 9, "top"), (crest[1], rings[1], slope[1], None)):
            steep = m < 1 and what is None
            kind, tone = (look, colour) if steep else ("land", GRASS)
            for i in range(len(q) - 1):
                w = np.linalg.norm(B[i] - A[i])
                uv = [(s[i], 0), (s[i], w), (s[i + 1], w), (s[i + 1], 0)]
                out.quad([1, 2], kind, tone, A[i], B[i], B[i + 1], A[i + 1], uv, ((A[i] + B[i + 1]) / 2)[[0, 2]])
        for i, flip in ((0, False), (len(q) - 1, True)):  # its two ends
            c = [rings[-1][i], crest[-1][i], crest[1][i], rings[1][i]]
            if name in JOINED and i == 0:  # this end lies within the bank already drawn
                continue
            if surface == "quay":
                c = c[::-1] if flip else c
                out.quad([1, 2], "land", GRASS, c[0], c[3], c[2], c[1], [(0, 0), (9, 0), (7, 3), (2, 3)], q[i])
                continue
            on = q[i] - q[i + (-1 if flip else 1)]
            on = on / np.hypot(*on)
            toe = []
            for k in (1, 2):  # the end slopes down to the marsh as the sides do
                far = 1.0
                for _ in range(8):
                    far = max(slope) * max(0.4, level[i] - (land.base([c[k][[0, 2]] + on * far])[0] - 0.35))
                m = c[k][[0, 2]] + on * far
                toe.append(np.array([m[0], min(level[i] - 0.4, land.base([m])[0] - 0.35), m[1]]))
            for t in ((c[1], c[2], toe[1]), (c[1], toe[1], toe[0]), (c[0], c[1], toe[0]), (c[2], c[3], toe[1])):
                t = t if np.cross(t[1] - t[0], t[2] - t[0])[1] > 0 else (t[0], t[2], t[1])
                out.add([1, 2], "land", GRASS, [list(t)], [[(m[0], m[2]) for m in t]], q[i])


# ---------------------------------------------------------------- buildings


def strips(shape, u, wide):
    """A large works roof as parallel ranges: rectangles along `u`, one behind another."""
    v = np.array([-u[1], u[0]])
    p = shapely.get_coordinates(shape) @ np.column_stack([u, v])
    lo, size = p.min(0), np.ptp(p, axis=0)
    n = max(1, round(size[1] / wide))
    w = size[1] / n
    found = []
    for k in range(n):
        d = lo[1] + (np.arange(4) + 0.5) / 4 * w + k * w
        a = np.arange(lo[0] + 0.5, lo[0] + size[0], 1.0)
        if not len(a):
            continue
        A, D = np.meshgrid(a, d, indexing="ij")
        q = A[..., None] * u + D[..., None] * v
        on = shapely.contains_xy(shape, q[..., 0], q[..., 1]).mean(1) >= 0.5
        for i, j in ne.runs(on):
            if j - i > 3:
                found.append([*((lo[0] + (i + j) / 2) * u + (lo[1] + (k + 0.5) * w) * v), *u, (j - i) / 2, w / 2])
    return found


def works(out, land, g, eaves, tone, note, wall=None, roof=None):
    way = np.radians(ne.bearing(g))
    u = np.array([np.cos(way), np.sin(way)])
    r = shapely.get_coordinates(g) @ np.column_stack([u, [-u[1], u[0]]])
    if np.ptp(r[:, 1]) > np.ptp(r[:, 0]):
        u = np.array([-u[1], u[0]])
    short = min(np.ptp(r[:, 0]), np.ptp(r[:, 1]))
    wall, roof = wall or WALLS[tone % len(WALLS)], roof or ROOFS[tone % len(ROOFS)]
    found = strips(g, u, short if short < 17 else 12)
    for b in found:
        if b[5] > b[4]:
            b = [b[0], b[1], -b[3], b[2], b[5], b[4]]
        y = land.height(np.vstack([ne.corners(b), [b[:2]]]))
        rise = min(b[5] * 0.5, 4.5)
        ne.block(out, [1, 2] if b[4] * b[5] * 4 > 60 else [1], b, y.min() - 0.8, np.median(y) + eaves, rise, wall, roof)
        if eaves > 3.5 and b[4] > 4:
            windows(out, b, np.median(y), eaves, 4.6)
    note["works buildings"] += 1
    return [Polygon(ne.corners(b)) for b in found]


def windows(out, b, ground, eaves, bay):
    c, u = np.array(b[:2]), np.array(b[2:4])
    v = np.array([-u[1], u[0]])
    n = max(1, round(2 * b[4] / bay))
    P = lambda s, t, y: np.array([c[0] + s * u[0] + t * v[0], y, c[1] + s * u[1] + t * v[1]])
    for a in (np.arange(n) + 0.5) * 2 * b[4] / n - b[4]:
        for side in (-1, 1):
            t, w = side * (b[5] + 0.05), -side * 0.75
            y0, y1 = ground + eaves * 0.35, ground + eaves * 0.35 + min(2.6, eaves * 0.42)
            out.quad([1], "glass", GLASS, P(a + w, t, y0), P(a - w, t, y0), P(a - w, t, y1), P(a + w, t, y1), [(0, 0)] * 4, b[:2])


def chimney(out, c, low, high, r, colour=None):
    colour = colour or WALLS[1]
    out.ring([1], "brick", colour, c, [(r * 1.25, low), (r * 1.2, low + (high - low) * 0.12), (r * 0.8, high - 2), (r * 1.05, high - 1.2), (r * 1.05, high)], 10)
    out.ring([2], "brick", colour, c, [(r * 1.2, low), (r * 0.9, high)], 6)


def retort(out, land, q, note):
    """A retort house: brick piers, arched openings high in the gables for the railway, chimneys and ventilators along the ridge."""
    L, W = np.linalg.norm(q[2] - q[1]), np.linalg.norm(q[1] - q[0])
    u = (q[2] - q[1]) / L
    b = [*q.mean(0), *u, L / 2, W / 2]
    v = np.array([-u[1], u[0]])
    ground = float(np.median(land.height(q)))
    eaves, rise = ground + 14.8, W / 2 * 0.42
    wall, roof = WALLS[0], ROOFS[1]
    ne.block(out, [1, 2], b, ground - 1, eaves, rise, wall, roof)
    c = np.array(b[:2])
    P = lambda s, t, y: np.array([c[0] + s * u[0] + t * v[0], y, c[1] + s * u[1] + t * v[1]])
    n = round(L / 5.6)
    for s in np.linspace(-L / 2 + 0.6, L / 2 - 0.6, n + 1):
        for side in (-1, 1):
            m = c + s * u + side * (W / 2 + 0.2) * v
            out.box([1], "brick", wall, [*m, *u, 0.55, 0.45], ground - 1, eaves + 0.3, at=b[:2])
    for k in range(n):
        s = -L / 2 + 0.6 + (k + 0.5) * (L - 1.2) / n
        for side in (-1, 1):
            t, w = side * (W / 2 + 0.05), -side * 1.0
            for y in (ground + 1.2, ground + 8.6):
                out.quad([1], "glass", GLASS, P(s + w, t, y), P(s - w, t, y), P(s - w, t, y + 3), P(s + w, t, y + 3), [(0, 0)] * 4, b[:2])
    for end in (-1, 1):  # the gables: two arches with pale surrounds on the level of the viaduct, small lights, a round panel
        s = end * L / 2
        out_ = lambda t, y, d: P(s + end * d, t, y)
        arch = lambda r, t0: [(t0 - r, 0)] + [(t0 - r * np.cos(a), 3.0 + r * np.sin(a)) for a in np.linspace(0, np.pi, 9)] + [(t0 + r, 0)]
        for t0 in (-W * 0.24, W * 0.24):
            for r, d, surface, tone, y0 in ((2.7, 0.06, "stone", STONE, 6.0), (2.1, 0.12, "glass", GLASS, 6.0)):
                p = arch(r, t0)
                for i in range(1, len(p) - 1):
                    tri = [out_(p[0][0], ground + y0 + p[0][1], d), out_(p[i][0], ground + y0 + p[i][1], d), out_(p[i + 1][0], ground + y0 + p[i + 1][1], d)]
                    out.add([1], surface, tone, [tri if end > 0 else tri[::-1]], [[(0, 0), (1, 0), (1, 1)]], b[:2])
        a = np.linspace(0, 2 * np.pi, 13)
        for i in range(12):
            tri = [out_(0, eaves + rise * 0.42, 0.08), out_(1.5 * np.cos(a[i]), eaves + rise * 0.42 + 1.5 * np.sin(a[i]), 0.08), out_(1.5 * np.cos(a[i + 1]), eaves + rise * 0.42 + 1.5 * np.sin(a[i + 1]), 0.08)]
            out.add([1], "stone", STONE, [tri if end < 0 else tri[::-1]], [[(0, 0), (1, 0), (1, 1)]], b[:2])
        for t in np.linspace(-W * 0.4, W * 0.4, 8):
            q4 = [out_(t - 0.45, ground + 12, 0.06), out_(t + 0.45, ground + 12, 0.06), out_(t + 0.45, ground + 13.6, 0.06), out_(t - 0.45, ground + 13.6, 0.06)]
            q4 = q4 if end < 0 else q4[::-1]
            out.quad([1], "glass", GLASS, *q4, [(0, 0)] * 4, b[:2])
    m = round(L / 11.5)
    for k in range(m):
        s = -L / 2 + (k + 0.5) * L / m
        at = c + s * u + (1 if k % 4 < 2 else -1) * 2.6 * v
        low = eaves + rise * 0.6
        if k % 2 == 0:
            out.ring([1], "brick", WALLS[1], at, [(1.7, low), (1.35, eaves + rise + 9), (1.75, eaves + rise + 9.6), (1.75, eaves + rise + 10.4)], 10, at=b[:2])
            out.ring([2], "brick", WALLS[1], at, [(1.6, low), (1.6, eaves + rise + 10.4)], 5, at=b[:2])
        else:
            out.ring([1], "brick", WALLS[1], at, [(2.6, low), (2.4, eaves + rise + 3), (2.9, eaves + rise + 3.4), (2.9, eaves + rise + 4)], 10, at=b[:2])
            out.box([2], "brick", WALLS[1], [*at, *u, 2.3, 2.3], low, eaves + rise + 4, at=b[:2])
    note["retort houses"] += 1


def holder(out, land, c, r, note, full):
    """A gasholder: the bell partly raised inside its frame of iron columns."""
    y = float(land.height([c])[0])
    lift = {True: 1.0, False: 0.62}[full > 0.5] * r * 0.62 + 2
    out.ring([1], "metal", IRON, c, [(r + 0.6, y - 0.5), (r + 0.6, y + 1.6), (r - 0.6, y + 1.6)], 32, cap=False)
    for level, sides in ((1, 32), (2, 16)):
        out.ring([level], "metal", RUST, c, [(r - 0.8, y), (r - 0.8, y + lift), (r * 0.5, y + lift + r * 0.07), (0.6, y + lift + r * 0.09)], sides)
    n, top = max(10, round(2 * np.pi * r / 8.6)), y + r * 0.62 + 5
    q = [c + (r + 0.9) * np.array([np.cos(a), np.sin(a)]) for a in np.arange(n) * 2 * np.pi / n]
    for i in range(n):
        a, b = q[i], q[(i + 1) % n]
        A, B = (lambda y, p=a: [p[0], y, p[1]]), (lambda y, p=b: [p[0], y, p[1]])
        out.beam([1, 2], "metal", IRON, A(y - 0.5), A(top), 0.6, c)
        for h in (top - 0.3, y + (top - y) * 0.52):
            out.beam([1], "metal", IRON, A(h), B(h), 0.4, c)
        out.beam([2], "metal", IRON, A(top - 0.3), B(top - 0.3), 0.5, c)
    note["gasholders"] += 1


def terraces(land, shapes, streets):
    """Every house the five-foot plan shows as one, for docs/house-types.js to draw with its door, windows, bays and yard, as in the rest
    of the borough; and the shapes that are not plainly houses."""
    import north_houses as houses
    from build_canning_town import split
    from build_silvertown_town import frames as turned

    tree = STRtree(shapes)
    turns, touching = turned(shapes, tree)
    shapes = [p for g, a in zip(shapes, turns) for p in (g.area > 45 and split(g, a, 4) or [g])]
    tree = STRtree(shapes)
    turns, touching = turned(shapes, tree)
    # The widths of these streets were read by eye, too roughly to say which houses had a garden before them. All stand on the pavement.
    dress = houses.dress
    houses.dress = lambda found, near: ([h.update(room=0.0) for h in found], dress(found, near))
    road = shapely.union_all([LineString(p[:, :2]).buffer(w / 2) for _, w, p in streets])
    floor = lambda g: land.height(shapely.get_coordinates(g))
    found, *rest = houses.raise_houses(shapes, set(), turns, touching, tree, road, floor, [], [], [(n, LineString(p[:, :2]), w) for n, w, p in streets])
    houses.dress = dress
    # A scullery behind a corner house is left out where it would stand in the side street.
    part = lambda h, a, b: Polygon([np.array(h["at"]) + np.array([np.cos(h["turn"]), np.sin(h["turn"])]) * u + np.array([-np.sin(h["turn"]), np.cos(h["turn"])]) * v for u, v in ((a[0], b[0]), (a[1], b[0]), (a[1], b[1]), (a[0], b[1]))])
    for h in found:
        if h["rear"] and part(h, h["rear"][:2], (h["v"][1], h["rear"][2])).intersection(road).area > 1:
            h["rear"] = None
    # Public houses and post offices, the only shops the plan names, have a shop front: the house nearest each name.
    walls = [part(h, h["u"], h["v"]) for h in found]
    for what, p in register("front"):
        at = Point(points(p)[0])
        k = min(range(len(found)), key=lambda k: walls[k].distance(at))
        assert walls[k].distance(at) < 12, (what, p)
        found[k].update(shop=True, kind="shop", bays=[], porch=None, gablet=False)
    return found, walls, [g for part in rest for _, g in part], [shapes[h["index"]] for h in found]


def house_rows(out, land, shapes, note, solid, levels=(1, 2)):
    """Terraces and small buildings, as in the country to the north-east."""
    for row, way in ne.rows(shapes):
        g = shapely.union_all([shapes[i].buffer(0.3, join_style="mitre") for i in row]).buffer(-0.25, join_style="mitre")
        g = max(shapely.get_parts(g), key=lambda p: p.area)
        if g.is_empty:
            continue
        u = np.array([np.cos(np.radians(way)), np.sin(np.radians(way))])
        kind = "shed" if g.area < 40 else "houses"
        main, wings = ne.fit(g, u, None, max(len(row), 3))
        tone = int(abs(round(g.centroid.x / 41) * 7 + round(g.centroid.y / 57) * 3))
        wall, roof = WALLS[tone % len(WALLS)], ROOFS[tone % len(ROOFS)]
        for b, wing in [(b, False) for b in main] + [(b, True) for b in wings if main]:
            q = ne.corners(b)
            if land.at(land.wet, q).any() or land.share(Polygon(q)) > 0.15:
                note["blocks dropped at the seam or the water"] += 1
                continue
            solid.append(Polygon(q))
            y = land.height(np.vstack([q, [b[:2]]]))
            eaves = ne.EAVES[kind] + (tone % 3 - 1) * 0.2
            if wing:
                if kind != "shed":
                    ne.block(out, [lv for lv in levels if lv == 1], b, y.min() - 0.8, np.median(y) + min(eaves - 1.3, 4.4), min(b[4], b[5]) * 0.5, wall, roof, across=b[5] > b[4])
                continue
            rise = min(b[5] * 0.62, 3.1)
            ne.block(out, [lv for lv in levels if lv == 1 or b[4] * b[5] * 4 > 45], b, y.min() - 0.8, np.median(y) + eaves, rise, wall, roof)
            if kind == "houses" and 1 in levels:
                ne.homely(out, b, np.median(y), np.median(y) + eaves, rise, wall)
            note["ranges of outbuildings and plain buildings"] += 1 in levels


def church(out, land, g, name, note, solid):
    way = np.radians(ne.bearing(g))
    u = np.array([np.cos(way), np.sin(way)])
    main, wings = ne.fit(g, u, None, 1)
    main = sorted(main, key=lambda b: -b[4] * b[5])[:1]
    for b in main + wings:
        y = land.height(np.vstack([ne.corners(b), [b[:2]]]))
        big = b in main
        ne.block(out, [1, 2], b, y.min() - 0.8, np.median(y) + (8 if big else 5), min(b[5] * 1.05, 8) if big else 2.4, WALLS[2], ROOFS[0], across=b[5] > b[4])
        solid.append(Polygon(ne.corners(b)))
        if big:
            windows(out, b, np.median(y), 8, 4.2)
            c = np.array(b[:2]) - np.array(b[2:4]) * (b[4] - 1.5)
            out.box([1, 2], "brick", WALLS[2], [*c, *b[2:4], 0.9, 0.7], np.median(y) + 8, np.median(y) + 8 + min(b[5] * 1.05, 8) + 3.5, at=b[:2])
    note["churches"] += 1


# ---------------------------------------------------------------- railways, viaducts, piers


def tracks(out, line, height, n, wide, up=0.0, levels=(1,)):
    """Rails: two bright strips to a track."""
    g = LineString(line[:, :2])
    for k in range(n):
        off = (k - (n - 1) / 2) * min(3.6, wide / n)
        c = g.offset_curve(off) if off else g
        for part in shapely.get_parts(c):
            if part.is_empty:
                continue
            q, v, s = frames(shapely.get_coordinates(part), 12)
            y = height(q) + up
            for side in (-0.75, 0.75):
                a, b = q + v * (side - 0.09), q + v * (side + 0.09)
                for i in range(len(q) - 1):
                    out.quad(levels, "rail", RAIL, [a[i][0], y[i], a[i][1]], [b[i][0], y[i], b[i][1]], [b[i + 1][0], y[i + 1], b[i + 1][1]], [a[i + 1][0], y[i + 1], a[i + 1][1]], [(0, 0)] * 4, (a[i] + b[i + 1]) / 2)


def viaduct(out, land, line, wide, n, note, roads, others):
    """A level deck of iron and timber on columns, railed, as the photograph of the gasworks shows it."""
    q, v, s = frames(line, 6)
    d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))])
    y, half = np.interp(s, d, line[:, 2]), wide / 2
    P = lambda i, t, up: np.array([q[i][0] + v[i][0] * t, y[i] + up, q[i][1] + v[i][1] * t])
    for i in range(len(q) - 1):
        j, at, uv = i + 1, q[i], [(s[i], 0), (s[i + 1], 0), (s[i + 1], wide), (s[i], wide)]
        out.quad([1, 2], "plank", TIMBER, P(j, -half, 0), P(i, -half, 0), P(i, half, 0), P(j, half, 0), uv, at)
        out.quad([1], "plank", TIMBER, P(i, -half, -0.7), P(j, -half, -0.7), P(j, half, -0.7), P(i, half, -0.7), uv, at)
        for t in (-half, half):
            ends = shapely.points([q[k] + v[k] * t * 1.02 for k in (i, j)])
            if shapely.intersects(others, ends).any():  # open where another deck joins
                continue
            a, b = (j, i) if t < 0 else (i, j)
            out.quad([1, 2], "metal", IRON, P(a, t, -0.9), P(b, t, -0.9), P(b, t, 0.12), P(a, t, 0.12), [(0, 0)] * 4, at)
            for h in (0.55, 1.05):
                out.beam([1], "metal", IRON, P(i, t * 0.985, h), P(j, t * 0.985, h), 0.07, at)
            out.beam([1], "metal", IRON, P(i, t * 0.985, 0), P(i, t * 0.985, 1.08), 0.1, at)
        low = land.base(q[i : i + 1])[0] if land.at(land.wet, q[i : i + 1])[0] else land.height(q[i : i + 1])[0]
        if y[i] - low < 1.4:
            continue
        across = [-half * 0.82, half * 0.82] if wide < 9 else [-half * 0.86, 0, half * 0.86] if wide < 14 else [-half * 0.88, -half * 0.3, half * 0.3, half * 0.88]
        clear = not shapely.dwithin(roads, Point(q[i]), 1.0)
        if i % 2 == 0 and clear:
            for t in across:
                out.beam([1], "metal", IRON, P(i, t, low - y[i] - 1), P(i, t, -0.7), 0.45, at)
            out.beam([1], "metal", IRON, P(i, across[0], -1.1), P(i, across[-1], -1.1), 0.5, at)
        if i % 6 == 0 and clear:
            for t in (across[0], across[-1]):
                out.beam([2], "metal", IRON, P(i, t, low - y[i] - 1), P(i, t, -0.7), 0.8, at)
    tracks(out, line, lambda p: np.interp(shapely.line_locate_point(LineString(line[:, :2]), shapely.points(p)), d, line[:, 2]), n, wide, 0.12)
    if n == 4:  # open slots down the middle of the main deck, and lamps along one side, as in the photograph
        run = [i for i in range(len(q) - 1) if y[i] > 7.8 and i % 5 < 3]
        for i in run:
            for t in (-1.8, 1.8):
                out.quad([1], "metal", (0.03, 0.03, 0.03), P(i + 1, t - 0.55, 0.05), P(i, t - 0.55, 0.05), P(i, t + 0.55, 0.05), P(i + 1, t + 0.55, 0.05), [(0, 0)] * 4, q[i])
        for i in run[::7]:
            out.beam([1], "metal", IRON, P(i, half - 0.6, 0), P(i, half - 0.6, 4.2), 0.16, q[i])
            m = q[i] + v[i] * (half - 0.6)
            out.ring([1], "metal", IRON, m, [(0.16, y[i] + 4.2), (0.34, y[i] + 4.75), (0.08, y[i] + 5.0)], 5, at=q[i])
    note["viaduct, metres"] += round(s[-1])


def pier(out, land, name, wide, low, high, cranes, line, note):
    """A pier on columns. The gasworks piers carry the railway on an upper deck, with cranes along it (W. L. Wyllie's picture)."""
    q, v, s = frames(line, 5)
    half = wide / 2
    P = lambda i, t, y: np.array([q[i][0] + v[i][0] * t, y, q[i][1] + v[i][1] * t])
    decks = [low] + ([high] if high else [])
    for i in range(len(q)):
        at = q[min(i, len(q) - 2)] + 0.01
        if i < len(q) - 1:
            for deck in decks:
                uv = [(s[i], 0), (s[i + 1], 0), (s[i + 1], wide), (s[i], wide)]
                out.quad([1, 2], "plank", TIMBER, P(i + 1, -half, deck), P(i, -half, deck), P(i, half, deck), P(i + 1, half, deck), uv, at)
                out.quad([1], "plank", TIMBER, P(i, -half, deck - 0.6), P(i + 1, -half, deck - 0.6), P(i + 1, half, deck - 0.6), P(i, half, deck - 0.6), uv, at)
                for t in (-half, half):
                    a, b = (i, i + 1) if t > 0 else (i + 1, i)
                    out.quad([1, 2], "plank", TIMBER, P(a, t, deck - 0.8), P(b, t, deck - 0.8), P(b, t, deck), P(a, t, deck), [(0, 0), (5, 0), (5, 1), (0, 1)], at)
        if i % 2 == 0:
            bed = max(-7.0, land.base(q[i : i + 1])[0] - 1.5)
            for t in np.linspace(-half * 0.9, half * 0.9, 3 if wide > 9 else 2):
                out.beam([1], "metal" if high else "plank", IRON if high else TIMBER, P(i, t, bed), P(i, t, decks[-1]), 0.9 if high else 0.5, at)
            if i % 4 == 0:
                for t in (-half * 0.9, half * 0.9):
                    out.beam([2], "metal", IRON, P(i, t, bed), P(i, t, decks[-1]), 1.3, at)
            if i + 2 < len(q) and high:  # braces between the decks, on the river's face
                for t in (-half * 0.9, half * 0.9):
                    out.beam([1], "plank", TIMBER, P(i, t, low), P(i + 2, t, high - 0.6), 0.28, at)
                    out.beam([1], "plank", TIMBER, P(i + 2, t, low), P(i, t, high - 0.6), 0.28, at)
    for i in (0, len(q) - 1):  # the ends of the decks
        a, b = (-half, half) if i else (half, -half)
        for deck in decks:
            out.quad([1, 2], "plank", TIMBER, P(i, b, deck - 0.8), P(i, a, deck - 0.8), P(i, a, deck), P(i, b, deck), [(0, 0), (wide, 0), (wide, 1), (0, 1)], q[min(i, len(q) - 2)])
    if cranes:
        deck, length = decks[-1], s[-1]
        g = LineString(line[:, :2])
        for k in range(cranes):
            side = 1 if k % 2 else -1
            m = (k + 0.7) * length / cranes
            c = np.array(g.interpolate(m).coords[0])
            u = np.array(g.interpolate(min(length, m + 1)).coords[0]) - c
            u /= np.hypot(*u)
            w = np.array([-u[1], u[0]]) * side
            c = c + w * (half - 2.2)
            out.box([1], "plank", TIMBER, [*c, *u, 1.3, 1.1], deck, deck + 2.6)
            J = lambda r, y: np.array([c[0] + w[0] * r, deck + y, c[1] + w[1] * r])
            jib = [J(0, 1), J(0.3, 5.0), J(1.3, 7.4), J(3.0, 9.0), J(5.0, 9.4), J(6.4, 8.8)]
            for a, b in zip(jib, jib[1:]):
                out.beam([1, 2], "metal", IRON, a, b, 0.42, c)
            out.beam([1], "metal", IRON, jib[-1], jib[-1] - [0, 6, 0], 0.08, c)
            note["cranes"] += 1
        tracks(out, line, lambda p: np.full(len(p), deck), 2 if wide < 14 else 3, wide - 3, 0.1)
        if high and cranes > 8:  # the square tower at the west end of the pier in Wyllie's picture; what it held is not known
            c = np.array(g.interpolate(9).coords[0])
            out.ring([1, 2], "metal", IRON, c, [(1.4, deck), (1.2, deck + 9), (0.5, deck + 9.5), (0.5, deck + 14)], 8)
    note["piers and jetties"] += 1


def afloat(out, line, wide):
    q = line.mean(0)
    d = line[1] - line[0]
    n = np.hypot(*d)
    b = [*q, *(d / n), n / 2, wide / 2]
    out.box([1, 2], "float", TIMBER, b, -2.6, -0.9)
    out.box([1], "float", TIMBER, [*(q + d * 0.18), *(d / n), 3.2, wide * 0.22], -0.9, 1.6)


# ---------------------------------------------------------------- all together


def tree(out, c, y, h, k):
    """A round-headed tree of three blobs; bare of detail."""
    out.beam([1], "plank", TIMBER, [c[0], y - 0.3, c[1]], [c[0], y + h * 0.45, c[1]], 0.35, c)
    r = h * 0.3
    out.ring([1], "leaf", LEAF[k % len(LEAF)], c, [(r * 0.35, y + h * 0.32), (r, y + h * 0.5), (r * 0.95, y + h * 0.72), (r * 0.45, y + h * 0.95)], 6)
    out.ring([2], "leaf", LEAF[k % len(LEAF)], c, [(r, y + h * 0.35), (r * 0.5, y + h * 0.95)], 4)


LEAF = [(0.078, 0.127, 0.040), (0.058, 0.105, 0.048), (0.1, 0.12, 0.045)]


def build():
    began = time.time()
    tell = lambda what: print(f"{time.time() - began:.0f} s", what, flush=True)
    land, out, note, solid = Land(), Out(), Counter(), []
    found = pickle.loads((WORK / "read.pickle").read_bytes())
    traced = [g for g in pickle.loads((WORK / "outlines.pickle").read_bytes()) if g.area > 9]
    line = lambda p: LineString(p[:, :2])

    tell("ground")
    earth(out, land)

    tell("what each building is")
    retorts = [points(p) for _, p in register("retort")]
    links = [Polygon(points(p)) for (p,) in register("link")]
    hand = [(k, float(h), Polygon(points(p))) for k, h, p in register("work")]
    tanks = [(float(r), float(h), points(p)[0]) for r, h, p in register("tank")]
    decks = shapely.union_all([line(points(p)).buffer(float(w) / 2) for _, w, _, p in register("viaduct")])
    gallery = [(float(w), float(h), points(p)) for w, h, p in register("gallery")]
    rails = [(n, float(w), int(k), points(p)) for n, w, k, p in register("railway")]
    rail_area = shapely.union_all([line(p).buffer(w / 2 - 0.6) for _, w, _, p in rails])
    streets = [(n, float(w), points(p)) for n, w, p in register("street")]
    rows = [points(p) for (p,) in register("purifier")]
    taken = shapely.union_all([Polygon(q) for q in rows] + [Polygon(q) for q in retorts] + links + [g for *_, g in hand] + [Point(c).buffer(r) for r, _, c in tanks] + [line(p).buffer(w / 2) for w, _, p in gallery])
    kinds = [(k, Point(points(p)[0])) for k, p in register("kind")] + [("church:" + n, Point(points(p)[0])) for n, _, p in register("church")]
    water = [g for g in found["water"]]
    shapely.prepare(taken)
    shapely.prepare(rail_area)
    shapes = [(g, False) for g in found["buildings"]] + [(g.simplify(0.1), True) for g in traced]
    named, plain, large, round_ = {}, [], [], []
    drop = shapely.union_all([Point(q) for (p,) in register("drop") for q in points(p)])
    banks = Polygon([(4540, 1095), (4805, 1140), (4805, 1157), (4540, 1118)])  # the hachures of the sewer's bank
    banks = shapely.union_all([banks] + [shapely.box(*points(p).ravel()) for (p,) in register("erase")])
    rings = shapely.union_all([Point(g.centroid).buffer(r + 23).difference(Point(g.centroid).buffer(r - 2)) for g, _ in shapes if g.area > 2000 and g.area > 0.86 * np.pi * (r := shapely.minimum_bounding_radius(g)) ** 2])
    west = Polygon([(3200, 2050), (3695, 2050), (3695, 3700), (3200, 3700)])  # the published Silvertown and the dock's own sheds
    for g, trace in shapes:
        m = g.representative_point()
        if not trace and (g.distance(drop) < 1.5 or banks.contains(m) or g.area < 260 and rings.contains(m)):
            note["not a building: rails, lettering or a bank"] += 1
            continue
        if west.contains(m) or (not trace and m.y > 2040):
            continue
        if land.share(g) > 0.12 or land.at(land.wet, shapely.get_coordinates(g)).mean() > 0.2:
            note["already drawn, or in the river"] += 1
            continue
        if taken.intersects(g) and g.intersection(taken).area > 0.2 * g.area or decks.contains(m):
            continue
        if rail_area.intersects(g) and g.intersection(rail_area).area > 0.3 * g.area:
            note["read as a building, but a railway"] += 1
            continue
        r = shapely.minimum_bounding_radius(g)
        k = next((k for k, p in kinds if g.distance(p) < 3), None)
        if k and g.area > 60:
            named.setdefault(k if k.startswith("church") else (k, len(named)), g)
        elif g.area > 0.86 * np.pi * r * r and r > 3:
            round_.append((g.centroid, (g.area / np.pi) ** 0.5))
        elif trace or in_streets(m):
            (large if g.area > 260 else plain).append(g)
        else:
            large.append(g)
    named |= {"church:hand": g for k, _, g in hand if k == "church"}
    missing = [n for k, p in kinds if k.startswith("church") for n in [k] if n not in named]
    assert not missing, missing

    tell(f"{len(plain)} houses, {len(large)} works, {len(round_)} round")
    for q in retorts:
        retort(out, land, q, note)
        solid.append(Polygon(q))
    for g in links:
        solid += works(out, land, g, 9.5, 0, note)
    plain += [g for k, _, g in hand if k == "houses"]
    for k, h, g in hand:
        if k in ("houses", "church"):
            continue
        solid += works(out, land, g, h, 3 if k == "villa" else int(g.centroid.x) % 5, note)
    for g in large:
        c = g.centroid
        eaves = 2.7 if g.area < 45 else 4.6 if g.area < 160 else 6.5 if g.area < 900 else 8.5
        solid += works(out, land, g, eaves, int(c.x / 23 + c.y / 31), note)
    for c, r in round_:
        at = np.array([c.x, c.y])
        if r > 20:
            holder(out, land, at, r, note, (c.x * 0.137) % 1)
            solid.append(Point(at).buffer(r))
        else:
            y = float(land.height([at])[0])
            h = min(8, 2.5 + r * 0.8)
            out.ring([1, 2], "metal", RUST, at, [(r, y - 0.5), (r, y + h), (0.3, y + h + r * 0.12)], 16)
            solid.append(Point(at).buffer(r))
            note["round tanks"] += 1
    for r in rows:  # iron purifier boxes with flat lids
        u, v = (r[1] - r[0]), (r[3] - r[0])
        size = np.hypot(*u), np.hypot(*v)
        u, v, n = u / size[0], v / size[1], [max(1, round(k / 11.5)) for k in size]
        for i in range(n[0]):
            for j in range(n[1]):
                at = r.mean(0) + u * ((i + 0.5) / n[0] - 0.5) * size[0] + v * ((j + 0.5) / n[1] - 0.5) * size[1]
                y = float(land.height([at])[0])
                out.box([1, 2], "metal", RUST, [*at, *u, size[0] / n[0] / 2 - 0.8, size[1] / n[1] / 2 - 0.8], y - 0.5, y + 2.4)
                note["purifier boxes"] += 1
        solid.append(Polygon(r))
    for w, h, at, to in register("tower"):
        at, to, w, h = points(at)[0], points(to)[0], float(w), float(h)
        u = (to - at) / np.hypot(*(to - at))
        b = [*at, *u, w, w]
        y = float(land.height([at])[0])
        out.box([1, 2], "brick", WALLS[0], b, y - 0.5, y + h, top=False)
        q = ne.corners([*at, *u, w + 0.4, w + 0.4])
        for k in range(4):
            a, c = q[k], q[(k + 1) % 4]
            out.add([1, 2], "roof", ROOFS[1], [[[c[0], y + h, c[1]], [a[0], y + h, a[1]], [at[0], y + h + w * 0.95, at[1]]]], [[(0, 0), (2 * w, 0), (w, w)]], at)
        solid.append(Polygon(ne.corners(b)))
    for r, h, at in tanks:
        y = float(land.height([at])[0])
        out.ring([1, 2], "metal", RUST, at, [(r, y - 0.5), (r, y + h), (0.3, y + h + r * 0.12)], 20)
        solid.append(Point(at).buffer(r))
        note["round tanks"] += 1
    for k, g in named.items():
        if isinstance(k, str):
            church(out, land, g, k, note, solid)
        else:
            solid += works(out, land, g, 9.5 if k[0] == "hotel" else 7.5 if k[0] == "public" else 6.2, 2, note)
    found, walls, others, whole = terraces(land, plain, streets)
    dry = [k for k, g in enumerate(walls) if not land.at(land.wet, shapely.get_coordinates(g)).any() and land.share(g) < 0.15]
    found = [found[k] for k in dry]
    solid += [walls[k] for k in dry]
    note["houses with their doors and windows"] = len(found)
    house_rows(out, land, others, note, solid)
    house_rows(out, land, whole, note, [], [2])
    for h in found:
        h.pop("index")
    for w, h, p in gallery:
        q, v, _ = frames(p, 14)
        for i in range(len(q) - 1):
            d = q[i + 1] - q[i]
            n = np.hypot(*d)
            b = [*((q[i] + q[i + 1]) / 2), *(d / n), n / 2 + 0.4, w / 2]
            y = 5.1  # level all the way, as the platform it stands beside
            ne.block(out, [1, 2], b, y - 3, y + h, 1.9, WALLS[2], ROOFS[1])
            windows(out, b, y, h, 4.6)
            solid.append(Polygon(ne.corners(b)))
    for h, r, p in register("chimney"):
        at = points(p)[0]
        y = float(land.height([at])[0])
        chimney(out, at, y - 1, y + float(h), float(r))
        solid.append(Point(at).buffer(float(r)))

    tell("the outfall works")
    (tank,) = [Polygon(points(p)) for (p,) in register("settling")]
    settling(out, land, tank, solid)
    vents(out, land, solid)
    outfall(out, land)

    tell("water")
    lay_water(out, land, water, solid, rail_area, streets)

    tell("streets and railways")
    there = land.outline_east()
    bricks = [g.buffer(0.3) for g in solid]
    beds = shapely.union_all([line(p).buffer(w / 2, cap_style="flat") for _, w, _, p in rails])
    road = shapely.union_all([line(p).buffer(w / 2) for _, w, p in streets] + [line(points(p)).buffer(float(w) / 2) for w, p in register("path")])
    road_only = ne.less(road, [*bricks, *there]).buffer(-0.6).buffer(0.6)
    # The widths were read by eye, and a strip was left before most houses: the street is paved up to the fronts beside it.
    paved = []
    for h in found:
        c, turn = np.array(h["at"]), h["turn"]
        a, b = np.array([np.cos(turn), np.sin(turn)]), np.array([-np.sin(turn), np.cos(turn)])
        front = LineString([c + a * u + b * h["v"][0] for u in h["u"]])
        gap = max(Point(q).distance(road) for q in front.coords)
        if front.distance(road) < 6 and gap < 9:
            q = np.array(front.coords)
            paved.append(Polygon([*q, *(q[::-1] - b * (gap + 0.5))]).intersection(road.buffer(9)))
    paved = shapely.union_all(paved).buffer(0.8, join_style="mitre").buffer(-0.8, join_style="mitre")
    paved = ne.less(paved, [*there, *[g.buffer(0.02) for g in solid], beds.buffer(0.5)])
    note["square metres paved before the houses"] = round(paved.area)
    road_only = shapely.union_all([road_only, paved]).buffer(0.2).buffer(-0.2).simplify(0.1)
    beds = ne.less(beds, [*there, *[g.buffer(0.1) for g in solid]]).simplify(0.2)
    sheet_on = lambda g, surface, colour, extra=0.0, fine=10: [sheet(out, [lv], surface, colour, g.simplify(0.5) if lv == 2 else g, land.height, fine if lv == 1 else 40, extra) for lv in (1, 2)]
    rough = shapely.union_all([LineString(b[4][:, :2]).buffer(b[1] + 8) for b in land.banks] + [shapely.boundary(m[3]).buffer(9) for m in land.made])
    for flat, surface, colour in ((road_only.difference(beds), "road", ROAD), (beds, "ballast", DECK)):
        sheet_on(flat.difference(rough), surface, colour, 0, 16)
        sheet_on(flat.intersection(rough), surface, colour, 0.04, 4)  # short pieces where the ground bends
    on_ground = lambda q: land.height(q)
    for _, w, k, p in rails:
        tracks(out, p, on_ground, k, w, 0.2)
    crossing = shapely.union_all([road, beds.buffer(0.5)])
    shapely.prepare(crossing)

    tell("viaducts and piers")
    high = [(n, line(points(p)).buffer(float(w) / 2, cap_style="flat")) for n, w, _, p in register("viaduct")]
    for n, w, k, p in register("viaduct"):
        viaduct(out, land, points(p), float(w), int(k), note, crossing, shapely.union_all([d for m, d in high if m != n]))
    for n, w, low, high, cranes, p in register("pier"):
        pier(out, land, n, float(w), float(low), float(high), int(cranes), points(p), note)
    for n, w, p in register("afloat"):
        afloat(out, points(p), float(w))
    for (p,) in register("post"):
        c = points(p)[0]
        out.ring([1, 2], "plank", TIMBER, c, [(1.6, -7), (1.0, 3.4)], 6)

    tell("the gardens")
    rng, placed = np.random.default_rng(1890), []
    for (p,) in register("trees"):
        for at in points(p):
            tree(out, at, float(land.height([at])[0]), rng.uniform(6, 10), len(placed))
            placed.append(at)
    note["trees in the Royal Victoria Gardens"] = len(placed)

    tell("what goes to the tiles")
    head, chunks, offset = [], [], 0
    for (level, tx, tz, surface, colour), data in out.tiles():
        head.append({"level": level, "x": tx, "z": tz, "surface": surface, "colour": colour, "vertices": len(data), "offset": offset})
        chunks.append(data.tobytes())
        offset += len(chunks[-1])
    (WORK / "east.bin").write_bytes(b"".join(chunks))
    summary = {k: v for k, v in sorted(note.items())}
    ships = [{"form": n, "x": p[0], "z": p[1], "heading": float(way), "load": float(load)} for n, way, load, at in register("ship") for p in points(at).tolist()]
    (WORK / "east.json").write_text(json.dumps({"parts": head, "summary": summary, "houses": found, "ships": ships}))
    plan = {"solid": solid, "road": road_only, "beds": beds, "there": there, "holders": [(c.x, c.y, r) for c, r in round_ if r > 20]}
    pickle.dump(plan, open(WORK / "plan.pickle", "wb"))
    print(json.dumps(summary, indent=1))


def in_streets(m):
    """New Beckton, Creekmouth and Gallions Cottages: houses among what was read by the program."""
    return any(shapely.box(*b).contains(m) for b in ((4440, 1515, 4800, 1625), (6800, 1300, 6930, 1480), (6170, 980, 6330, 1025), (6360, 540, 6640, 720)))


def settling(out, land, g, solid):
    """Six open tanks with brick walls, brim full."""
    y = float(np.median(land.height(shapely.get_coordinates(g))))
    r = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))[:4]
    if np.hypot(*(r[1] - r[0])) < np.hypot(*(r[2] - r[1])):
        r = np.roll(r, -1, 0)
    n = np.hypot(*(r[1] - r[0])), np.hypot(*(r[2] - r[1]))
    u, v, c = (r[1] - r[0]) / n[0], (r[2] - r[1]) / n[1], r.mean(0)
    sheet(out, [1, 2], "water", WATER, g, lambda p: np.full(len(p), y + 0.75))
    for t in (-0.5, 0, 0.5):
        out.box([1, 2], "brick", WALLS[2], [*(c + v * t * n[1]), *u, n[0] / 2 + 0.5, 0.5], y - 0.6, y + 1.1)
    for s in (-0.5, -1 / 6, 1 / 6, 0.5):
        out.box([1, 2], "brick", WALLS[2], [*(c + u * s * n[0]), *v, n[1] / 2 + 0.5, 0.5], y - 0.6, y + 1.1)


def vents(out, land, solid):
    """Rows of low brick vents on the turf over the covered works, south-west to north-east as the channels ran."""
    g = next(g for n, _, _, g in land.made if n.startswith("Northern Outfall")).buffer(-9)
    walls = shapely.union_all(solid)
    u = np.array([np.cos(np.radians(-43)), np.sin(np.radians(-43))])
    v = np.array([-u[1], u[0]])
    o = np.array([6330, 1390])
    for i in range(-12, 13):
        for j in range(-12, 13):
            at = o + u * i * 26 + v * j * 15
            if g.contains(Point(at)) and walls.distance(Point(at)) > 6:
                out.box([1], "brick", WALLS[2], [*at, *u, 0.8, 0.5], 4.7, 5.9)


def outfall(out, land):
    """The mouth of the outfall: a stone apron and its wing walls on the foreshore, as the plan rules them."""
    for a, b in (((6320, 1625), (6347, 1627)), ((6347, 1627), (6362, 1656)), ((6365, 1617), (6381, 1650)), ((6365, 1617), (6382, 1602))):
        a, b = np.array(a, float), np.array(b, float)
        n = np.hypot(*(b - a))
        out.box([1, 2], "stone", STONE, [*((a + b) / 2), *((b - a) / n), n / 2, 0.7], -4.5, 1.75)
    floor = Polygon([(6330, 1603), (6382, 1597), (6365, 1617), (6362, 1628), (6347, 1627)])
    sheet(out, [1, 2], "stone", STONE, floor, lambda p: np.fmax(land.base(p) + 0.12, -1.6))
    out.box([1, 2], "stone", STONE, [6356, 1595.2, 0.987, -0.161, 24, 0.9], -3, 2.2)
    for k in range(9):  # the openings under the wall
        c = np.array([6337.8 + k * 4.6, 1600.2 - k * 0.75])
        d = np.array([0.987, -0.161])
        q = [c - d * 1.3, c + d * 1.3]
        out.quad([1], "glass", GLASS, [q[0][0], -1.3, q[0][1] - 0.2], [q[1][0], -1.3, q[1][1] - 0.2], [q[1][0], 1.0, q[1][1] - 0.2], [q[0][0], 1.0, q[0][1] - 0.2], [(0, 0)] * 4, c)


def lay_water(out, land, water, solid, rails, streets):
    """Ditches and ponds. The ground cannot be cut, so the water lies level with it between two low lips of turf."""
    bricks = STRtree(solid)
    crest = cv2.dilate(land.ground, np.ones((5, 5), np.uint8))  # so that no hump of the marsh stands through the water
    top = lambda p: np.maximum(land.base(p), land.at(crest, p))
    dry = (cv2.erode(land.ground, np.ones((5, 5), np.uint8)) > -0.75).astype(np.uint8)  # lower than this is the river's mud
    for level, p in register("water"):
        water = [g for g in water if not g.intersects(Polygon(points(p)))] + [Polygon(points(p))]
    ways = shapely.union_all([LineString(p[:, :2]).buffer(w / 2 + 0.5) for _, w, p in streets] + [rails.buffer(1)] + [LineString(b[4][:, :2]).buffer(b[1] + 2) for b in land.banks] + [m[3].buffer(4) for m in land.made])
    tidal = shapely.union_all([Polygon([(6200, 400), (6560, 400), (6700, 900), (6660, 1200), (6720, 1480), (7300, 1480), (7300, 3900), (5400, 3900), (5480, 2700), (5575, 2390), (5640, 2225), (5740, 2085), (6000, 1690), (6480, 1580), (6480, 1200), (6440, 960), (6250, 700)])])
    metres = 0
    for g in water:
        big = g.area > 1500 and g.buffer(-4).area > 0.3 * g.area
        g = g.difference(tidal).difference(ways if not big else shapely.union_all([]))
        for part in shapely.get_parts(g):
            if part.geom_type != "Polygon" or part.area < 25 or len(bricks.query(part, predicate="intersects")) and not big:
                continue
            grid = ne.grid_in(part, 2.0)
            if not len(grid) or land.at(land.near, grid).mean() > 0.1 or land.at(land.wet, grid).mean() > 0.05:
                continue
            if land.at(dry, grid).mean() < 0.97:
                continue
            sheet(out, [1], "water", WATER, part, lambda p: top(p) + 0.06, 12 if np.ptp(land.at(land.ground, grid)) > 0.25 else 40)
            sheet(out, [2], "water", WATER, part.simplify(1.0), lambda p: land.base(p) + 0.5, 60)
            lip = part.buffer(1.5, join_style="round", quad_segs=2).simplify(0.3).difference(part.buffer(-0.02))
            inner = shapely.boundary(part)
            sheet(out, [1], "land", GRASS, lip, lambda p: land.base(p) + np.where(shapely.distance(inner, shapely.points(p)) < 0.5, 0.3, -0.12), None)
            metres += part.length / 2
    print(f"ditches and ponds: {metres:.0f} m")


def outline_east(self):
    ne.REACH, ne.BUILT = shapely.box(*AREA), (X0, Z0)
    return self.outline()


Drawn.outline_east = outline_east

if __name__ == "__main__":
    {"outlines": outlines, "read": read, "build": build}[sys.argv[1]](*sys.argv[2:])
