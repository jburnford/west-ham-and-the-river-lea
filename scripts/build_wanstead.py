#!/usr/bin/env python3
"""Wanstead Flats and the ponds of Wanstead Park, for docs/world/wanstead.js.

Outlines, paths, woods and ponds: traced from the Ordnance Survey six-inch map, second edition (1890s; tiles from the
National Library of Scotland, CC BY), warped to the scene's metres. Buildings: the footprints of the 1890s.
The new Heronry Lake: J. G. Morley's plan, printed in the West Ham Distress Committee's second report (1907), fitted to
the same map. The drain: the route described in the reports of 1906 and 1908, drawn along the roads and the boundary
that they name; it is not from a plan. Heights: the Environment Agency's survey of 2003, 10 m cells.
Scene metres: x = easting - 538900, z = 183209 - northing; y = metres above Ordnance Datum - 1.83544.
Needs the baked landscape (scripts/sample_ground.mjs) and the reference folder of the main checkout.
"""
import gzip
import json
import math
import random
import subprocess
from pathlib import Path

import numpy as np
from scipy.interpolate import LinearNDInterpolator, RegularGridInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import Delaunay
from shapely import contains_xy
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
REF = Path.home() / 'book_website/reference'
OUT = ROOT / 'docs/data/wanstead.json'
X0, X1, Z0, Z1 = 860, 3300, -4460, -2815
rnd = random.Random(1906)


def edge(x):  # the southern limit: the houses of Leytonstone and Forest Gate are already in the landscape
    return np.interp(x, [880, 1240, 1620], [-3240, -2890, Z1])


# ---- tracing: a = pixels on the sheet at 1.25 m, p = pixels on the park sheet at 1/1.8 m
def a(*q):
    return [(X * 1.25 + 800, Y * 1.25 - 4600) for X, Y in q]


def p(*q):
    return [(X / 1.8 + 1750, Y / 1.8 - 4450) for X, Y in q]


# The engineer's plan, on the same map
pairs = [((508, 232), (600, 628)), ((1205, 245), (1262, 605)), ((1250, 268), (1310, 620)), ((1630, 545), (1665, 860)), ((378, 475), (478, 860)),
         ((380, 222), (470, 615)), ((232, 230), (318, 632)), ((48, 395), (150, 795)), ((695, 425), (790, 800))]
A = np.array([[u, v, 1] for (u, v), _ in pairs])
B = np.array([p(q)[0] for _, q in pairs])
FIT = np.linalg.lstsq(A, B, rcond=None)[0]
print('plan fit, metres off:', np.hypot(*(A @ FIT - B).T).round(1))


def m(*q):
    return [tuple(v) for v in np.c_[np.array(q, float), np.ones(len(q))] @ FIT]


old = Polygon(p((650, 725), (655, 745), (648, 765), (650, 775), (615, 780), (618, 795), (640, 808), (665, 805), (680, 772), (790, 800), (740, 850),
                (735, 885), (750, 930), (775, 965), (795, 985), (880, 965), (985, 938), (985, 850), (1200, 825), (1240, 828), (1300, 850), (1385, 865), (1440, 895),
                (1500, 940), (1600, 985), (1680, 905), (1660, 890), (1665, 855), (1600, 795), (1500, 740), (1420, 712), (1395, 690), (1350, 635), (1310, 620),
                (1240, 640), (1150, 670), (1050, 705), (940, 722), (870, 728), (810, 708), (720, 702), (680, 712)))
old_isles = [Polygon(p((795, 868), (900, 855), (935, 860), (965, 890), (960, 925), (850, 960), (790, 970), (780, 930))), Point(p((1310, 685))[0]).buffer(17)]
new = Polygon(m((568, 345), (570, 365), (585, 385), (640, 405), (690, 418), (695, 432), (680, 455), (650, 480), (640, 500), (655, 545), (672, 570), (685, 565),
                (695, 520), (705, 495), (720, 488), (840, 487), (860, 500), (880, 530), (892, 533), (898, 505), (910, 488), (1000, 487), (1150, 472), (1205, 462),
                (1250, 470), (1278, 485), (1290, 512), (1310, 520), (1325, 495), (1350, 482), (1385, 500), (1388, 525), (1368, 545), (1375, 565), (1395, 572),
                (1400, 550), (1430, 543), (1455, 560), (1455, 585), (1440, 595), (1445, 615), (1480, 640), (1520, 658), (1555, 655), (1595, 625), (1625, 580),
                (1635, 545), (1615, 510), (1570, 455), (1510, 415), (1440, 385), (1375, 365), (1340, 325), (1290, 275), (1250, 262), (1210, 270), (1130, 300),
                (1040, 328), (940, 342), (800, 355), (765, 345), (740, 328), (650, 320), (610, 325), (572, 338)))
new_isles = [Polygon(m((708, 370), (720, 372), (760, 395), (800, 405), (850, 400), (890, 390), (912, 395), (910, 415), (870, 432), (820, 447), (755, 440), (735, 425), (725, 400))),
             Polygon(m((1168, 345), (1185, 318), (1230, 300), (1270, 295), (1288, 310), (1290, 330), (1265, 350), (1230, 362), (1190, 375)))]
curve = lambda g: Polygon(g.exterior).buffer(3).buffer(-6).buffer(3)
old, new, old_isles, new_isles = curve(old), curve(new), [curve(i) for i in old_isles], [curve(i) for i in new_isles]
print('new lake', round((new.area - sum(i.area for i in new_isles)) / 4046.86, 1), 'acres of water;', round(new.area / 4046.86, 1), 'with its islands. The report says 11')

leyton = curve(Polygon(a((312, 1250), (330, 1235), (352, 1240), (375, 1255), (388, 1275), (383, 1288), (340, 1285), (318, 1268))))
ponds = [curve(Polygon(q)) for q in (
    p((150, 790), (230, 765), (262, 700), (318, 625), (380, 615), (470, 615), (482, 640), (478, 860), (400, 825), (310, 785), (160, 797)),
    p((512, 668), (560, 712), (588, 730), (588, 765), (545, 790), (508, 833), (505, 740)),
    a((1505, 520), (1560, 530), (1600, 520), (1680, 500), (1733, 487), (1745, 510), (1750, 545), (1740, 565), (1690, 562), (1620, 565), (1540, 575), (1495, 570), (1480, 560), (1490, 540)),
    a((518, 1255), (530, 1247), (542, 1258), (540, 1272), (522, 1274)), a((1023, 1358), (1040, 1343), (1057, 1352), (1050, 1373), (1030, 1374)),
    a((215, 1035), (238, 1033), (240, 1045), (228, 1058), (215, 1052)), a((338, 885), (342, 918), (386, 906)))] + [leyton]
moat = LineString(a((570, 450), (500, 448), (495, 428), (470, 420), (440, 435), (425, 455), (400, 520), (380, 580), (345, 600), (340, 640), (340, 890))).buffer(2.4, cap_style='flat')
moat2 = LineString(a((384, 906), (440, 858), (490, 808))).buffer(2.4, cap_style='flat')
ponds += [moat, moat2]

roads = [(10, a((640, 1430), (630, 1300), (628, 1180), (625, 1040), (632, 900), (622, 800), (604, 690), (598, 620), (600, 520), (575, 430), (525, 285), (515, 200))),
         (10, a((602, 650), (680, 720), (765, 788), (850, 778), (960, 762), (1030, 765), (1075, 780), (1180, 860), (1320, 950), (1480, 1070), (1620, 1140), (1720, 1210), (1850, 1310), (1960, 1375))),
         (6, a((1030, 765), (1030, 570), (1025, 480), (1027, 400))), (6, a((485, 800), (560, 735), (604, 690))), (5, a((1320, 950), (1560, 810), (1740, 735)))]
# Each footpath in turn, 2.2 m wide
roads += [(2.2, q) for q in (a((690, 1425), (760, 1370), (850, 1200), (920, 1000), (970, 880), (1020, 780)), a((1075, 1425), (1055, 1300), (1045, 1100), (1030, 960), (1005, 880), (1000, 840), (1025, 770)),
                              a((300, 1200), (330, 950)), a((325, 600), (180, 680), (110, 780), (75, 960)),
                              a((590, 490), (830, 400), (900, 380), (970, 380), (1090, 410), (1130, 425), (1260, 400), (1320, 395), (1390, 430), (1470, 480), (1500, 510)),
                              a((830, 510), (900, 510), (980, 540), (1030, 560), (1080, 560), (1200, 535), (1350, 535), (1440, 555), (1490, 582), (1600, 577), (1730, 572)))]

# ---- the ground
raw = np.memmap(REF / 'topography-research-2026-09-28/early-terrain-2003-10m.f32', dtype='<f4', mode='r').reshape(1270, 1120)
r0, c0 = int((189100 - (183209 - Z0)) / 10), int((538900 + X0 - 534400) / 10)
dtm = np.array(raw[r0 - 6 : r0 + (Z1 - Z0) // 10 + 12, c0 - 6 : c0 + (X1 - X0) // 10 + 12], float) - 1.83544
hole = np.isnan(dtm)
dtm = dtm[tuple(distance_transform_edt(hole, return_indices=True)[1])]
dtm = gaussian_filter(dtm, 1.4)
survey = RegularGridInterpolator((np.arange(dtm.shape[0]) * 10 - 5891 + (r0 - 6) * 10 + 5, np.arange(dtm.shape[1]) * 10 - 4500 + (c0 - 6) * 10 + 5), dtm)
S = 40
nx, nz = round((X1 + 80 - X0 + 40) / S), round((Z1 + 80 - Z0 + 40) / S)
plate = np.frombuffer(subprocess.run(['node', 'scripts/sample_ground.mjs', *map(str, (X0 - 40, X0 - 40 + nx * S, Z0 - 40, Z0 - 40 + nz * S, S, 60))], cwd=ROOT, capture_output=True, check=True).stdout, '<f4').reshape(nz, nx, 2)[..., 0]
around = RegularGridInterpolator((Z0 - 40 + np.arange(nz) * S, X0 - 40 + np.arange(nx) * S), plate.astype(float))


def land(x, z):
    """The surveyed ground, easing into the landscape already drawn at the edges."""
    x, z = np.asarray(x, float), np.asarray(z, float)
    off = np.minimum.reduce([x - X0, X1 - x, z - Z0, edge(x) - z])
    w = np.clip(off / 130, 0, 1)
    w = w * w * (3 - 2 * w)
    return around((z, x)) * (1 - w) + survey((z, x)) * w


def ring(g, step):
    n = max(6, math.ceil(g.length / step))
    return [g.interpolate(i / n, normalized=True).coords[0] for i in range(n)]


class Water:
    def __init__(self, shape, isles=(), low=0, level=None):
        self.shape, self.isles = shape, list(isles)
        rim = np.array(ring(shape.exterior, 8))
        self.level = level if level is not None else float(np.percentile(land(rim[:, 0], rim[:, 1]), 20)) - 0.35
        self.wet = shape.difference(unary_union(self.isles)) if self.isles else shape
        self.low = low  # how far below the brim the water stands


inside = [(x, z) for x, z in (g.representative_point().coords[0] for g in [new])][0]
heron = float(survey((-4015, 2330)))
print('Heronry level in 2003', round(heron, 2), '; ground at the west end', land([2100, 2300, 2600], [-3960, -3930, -3920]).round(1))
others = [Water(g) for g in ponds]
before, after = Water(old, old_isles, low=1.15, level=heron), Water(new, new_isles, level=heron)
FRAME = box(2088, -4132, 2712, -3890)


def height(x, z, waters):
    y = land(x, z)
    for w in waters:
        near = contains_xy(w.shape.buffer(26), x, z)
        if not near.any():
            continue
        d = np.array([w.wet.boundary.distance(Point(q)) for q in zip(x[near], z[near])])
        wet = contains_xy(w.wet, x[near], z[near])
        small = min(1.4, math.sqrt(w.wet.area) / 40)
        bed = w.level - np.minimum(0.12 + d * 0.09, small)
        bank = np.maximum(w.level + np.minimum(0.16 + d * 0.07, 0.75), y[near] - np.clip(1 - d / 24, 0, 1) * np.maximum(0, y[near] - w.level - 0.5) * 0.75)
        y[near] = np.where(wet, bed, np.where(d < 24, bank, y[near]))
    return y


def shore(w):
    out = []
    for g in (w.shape, *w.isles):
        s = 1.7 if w is after else 4 if g.area > 2000 else 3
        for off in (0.9, 0, -0.9, -5, 6):
            q = g.buffer(off)
            for part in getattr(q, 'geoms', [q]):
                if not part.is_empty and part.length > 12:
                    out += ring(part.exterior, s if abs(off) < 2 else s * 2)
    return out


def mesh(area, waters, step, seam=None):
    pts = [(x, z) for x in np.arange(X0, X1 + 1, step) for z in np.arange(Z0, Z1 + 1, step) if area.contains(Point(x, z))]
    lines = [q for w in waters for q in shore(w) if area.contains(Point(q))]
    clear = MultiPoint(lines).buffer(4) if lines else Polygon()
    pts = [q for q in pts if not clear.contains(Point(q))]
    border = ring(area.exterior, 12) + (ring(FRAME.exterior, 6) if seam else [])
    q = np.unique(np.round(np.array(pts + lines + border), 2), axis=0)
    t = Delaunay(q).simplices
    c = q[t].mean(1)
    keep = contains_xy(area, c[:, 0], c[:, 1])
    t = t[keep]
    v = q[t]
    e, f = v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]
    flip = e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0] > 0  # up
    t[flip] = t[flip][:, ::-1]
    y = height(q[:, 0], q[:, 1], waters)
    c = q[t].mean(1)
    wet = np.zeros(len(t), bool)
    for w in waters:
        wet |= contains_xy(w.wet, c[:, 0], c[:, 1])
    return q, y, t, wet


xs = np.r_[X0, 880, 1240, 1620, X1]
AREA = Polygon([(X0, Z0), (X1, Z0), *[(x, float(edge(x))) for x in xs[::-1]]])
outer = AREA.difference(FRAME)
meshes = {}
q, y, t, wet = mesh(Polygon(AREA.exterior), others, 22, seam=True)
c = q[t].mean(1)
keep = ~contains_xy(FRAME, c[:, 0], c[:, 1])
meshes['flats'] = (q, y, t[keep], wet[keep])
for name, w in (('before', before), ('after', after)):
    meshes[name] = mesh(FRAME, [w], 14)
for name in ('flats', 'before', 'after'):  # the seam is the same on every side
    q, y, *_ = meshes[name]
    on = np.array([FRAME.exterior.distance(Point(k)) < 0.05 for k in q])
    y[on] = land(q[on, 0], q[on, 1])
top = {k: LinearNDInterpolator(Delaunay(v[0]), v[1]) for k, v in meshes.items()}


def ground(x, z):
    return float(top['after' if FRAME.contains(Point(x, z)) else 'flats'](x, z))


# A skirt outside the seam with the plain ground, sinking under it, so that no light shows through
def skirted(points, heights, triangles, wet):
    rim = np.array(ring(AREA.exterior, 12))
    along = np.roll(rim, -1, 0) - np.roll(rim, 1, 0)
    out = np.c_[along[:, 1], -along[:, 0]] / np.hypot(*along.T)[:, None]
    half = len(rim) // 2
    if AREA.contains(Point(rim[half] + out[half] * 3)):
        out = -out
    i = np.arange(len(rim))
    j = (i + 1) % len(rim)
    strip = np.r_[np.c_[i, j, i + len(rim)], np.c_[j, j + len(rim), i + len(rim)]]
    both = np.r_[rim, rim + out * 5]
    e, f = both[strip[:, 1]] - both[strip[:, 0]], both[strip[:, 2]] - both[strip[:, 0]]
    flip = e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0] > 0
    strip[flip] = strip[flip][:, ::-1]
    level = land(rim[:, 0], rim[:, 1])
    return np.r_[points, both], np.r_[heights, level, level - 0.5], np.r_[triangles, strip + len(points)], np.r_[wet, np.zeros(len(strip), bool)]


meshes['flats'] = skirted(*meshes['flats'])

num = lambda v, d=2: [round(float(i), d) for i in np.asarray(v).ravel()]


def ribbon(points, width, lift):
    line = LineString(points).intersection(AREA.buffer(-2))
    line = max(getattr(line, 'geoms', [line]), key=lambda g: g.length)
    n = max(2, math.ceil(line.length / 9))
    pos, idx = [], []
    for i in range(n + 1):
        s = line.length * i / n
        (x0, z0), (x1, z1) = line.interpolate(max(0, s - 4)).coords[0], line.interpolate(min(line.length, s + 4)).coords[0]
        k = math.hypot(x1 - x0, z1 - z0)
        x, z = line.interpolate(s).coords[0]
        ox, oz = -(z1 - z0) / k * width / 2, (x1 - x0) / k * width / 2
        h = [ground(x + e * ox, z + e * oz) for e in (1, 0, -1)]
        h = max(v for v in h if not math.isnan(v)) + lift
        pos += [x + ox, h, z + oz, x - ox, h, z - oz]
        if i:
            b = 2 * i
            idx += [b - 2, b - 1, b, b - 1, b + 1, b]
    return pos, idx


def join(parts):
    pos, idx = [], []
    for v, t in parts:
        idx += [i + len(pos) // 3 for i in t]
        pos += v
    return {'position': num(pos), 'index': idx}


# ---- trees: the clumps, woods and rows of the map. Where the map shows wood, trees are set at random inside it.
trees = []


def wood(g, each, h=(7, 12), apart=5.0):
    x0, z0, x1, z1 = g.bounds
    want, tries, mine = int(g.area / each), 0, []
    while len(mine) < want and tries < want * 30:
        tries += 1
        x, z = rnd.uniform(x0, x1), rnd.uniform(z0, z1)
        if g.contains(Point(x, z)) and all((x - i) ** 2 + (z - j) ** 2 > apart**2 for i, j, _ in mine):
            mine.append((x, z, rnd.uniform(*h)))
    trees.extend(mine)


def row(points, gap, side, h=(7, 10)):
    line = LineString(points)
    for s in np.arange(gap / 2, line.length, gap):
        for e in side:
            if rnd.random() < 0.72:
                q0, q1 = line.interpolate(max(0, s - 2)), line.interpolate(s + 2)
                k = math.hypot(q1.x - q0.x, q1.y - q0.y) or 1
                trees.append((q0.x - (q1.y - q0.y) / k * e + rnd.uniform(-1, 1), q0.y + (q1.x - q0.x) / k * e + rnd.uniform(-1, 1), rnd.uniform(*h)))


ell = lambda X, Y, rx, rz: Polygon([(X * 1.25 + 800 + math.cos(k / 4) * rx * 1.25, Y * 1.25 - 4600 + math.sin(k / 4) * rz * 1.25) for k in range(25)])
for e in ((812, 1138, 31, 31), (930, 1243, 28, 38), (1098, 1265, 32, 30), (878, 1382, 40, 34), (1677, 1292, 21, 22), (1747, 1290, 18, 26)):
    wood(ell(*e), 62, (6, 10), 4.5)
farm = ell(1080, 852, 58, 62)
wood(farm.difference(ell(1085, 850, 40, 44)), 80, (6, 10))
wood(Polygon(a((1475, 1095), (1520, 1125), (1550, 1155), (1500, 1175), (1490, 1220), (1430, 1195), (1465, 1150))).difference(LineString(a((1500, 1120), (1470, 1190))).buffer(12)), 75, (6, 10))
wood(Polygon(a((240, 330), (520, 290), (560, 440), (505, 425), (470, 412), (430, 432), (400, 500), (330, 590), (240, 640), (270, 520))), 260, (9, 15), 7)
wood(Polygon(a((610, 480), (760, 400), (845, 385), (870, 410), (820, 470), (760, 515), (760, 575), (608, 580))), 210, (9, 15), 7)
wood(Polygon(a((1360, 265), (1525, 285), (1540, 300), (1400, 345), (1345, 300))), 200, (9, 14), 7)
wood(Polygon(a((1700, 265), (1800, 300), (1880, 372), (1890, 440), (1790, 480), (1785, 400))), 190, (9, 14), 7)
wood(Polygon(a((490, 800), (520, 800), (510, 900), (480, 1040), (410, 1030), (440, 950))), 330, (6, 9), 8)
wood(Polygon(a((475, 610), (535, 600), (555, 690), (510, 760), (470, 740))), 260, (8, 12), 7)
wood(Polygon(a((986, 402), (1040, 402), (1055, 440), (1045, 478), (1000, 470))).difference(ponds[1].buffer(2)), 90, (7, 12), 5)
wood(Polygon(m((700, 500), (835, 498), (870, 540), (800, 560), (700, 575))), 120, (7, 12), 5)
for g in (Polygon(m((1328, 495), (1350, 486), (1383, 502), (1385, 523), (1366, 543), (1335, 525))), Polygon(m((1402, 553), (1430, 547), (1452, 562), (1450, 584), (1420, 592)))):
    wood(g, 70, (6, 10), 4)
for g in new_isles:
    wood(g.buffer(-2.5), 75, (6, 11), 4.5)
row(roads[0][1], 30, (-9, 9))
row(a((95, 1105), (150, 1125), (230, 1190), (285, 1270)), 26, (0,))
row(a((1530, 500), (1720, 478)), 26, (0,))
row(roads[-1][1][8:], 24, (5,))
wetland = unary_union([w.wet for w in others] + [after.wet])
lanes = unary_union([LineString(q).buffer(w / 2 + 1.2) for w, q in roads])
trees = [(x, z, h) for x, z, h in trees if AREA.buffer(-6).contains(Point(x, z)) and not wetland.contains(Point(x, z)) and not lanes.contains(Point(x, z))]

# ---- buildings standing beyond the ones already modelled
data = json.load(gzip.open(REF / 'historic-building-footprints-2026-09-28/west-ham-buffer-buildings-bng.geojson.gz'))['features']
houses = {'wall': ([], []), 'roof': ([], [])}
count = 0


def quad(kind, *v):
    pos, idx = houses[kind]
    b = len(pos) // 3
    for q in v:
        pos.extend(q)
    idx.extend([b, b + 1, b + 2] + ([b, b + 2, b + 3] if len(v) == 4 else []))


for f in data:
    g = shape(f['geometry'])
    for g in getattr(g, 'geoms', [g]):
        x, z = g.centroid.x - 538900 , 183209 - g.centroid.y
        if g.area < 14 or not (X0 < x < X1 and Z0 < z < Z1) or z > edge(x) - 6:
            continue
        g = Polygon([(u - 538900, 183209 - v) for u, v in g.exterior.coords]).buffer(0)
        r = g.minimum_rotated_rectangle
        c = list(r.exterior.coords)[:4]
        if math.dist(c[0], c[1]) < math.dist(c[1], c[2]):
            c = c[1:] + c[:1]
        if Polygon(c).exterior.is_ccw:
            c = [c[1], c[0], c[3], c[2]]
        wide = math.dist(c[1], c[2])
        full = g.area / r.area
        count += 1
        h = 2.8 if g.area < 35 else 5.9 if g.area < 900 else 7
        base = min(ground(*k) if AREA.contains(Point(k)) else 99 for k in c) - 0.3
        eave = base + 0.3 + h
        if full > 0.8 and wide < 16:
            up = min(wide * 0.32, 3.4)
            c3 = lambda k, y: [k[0], y, k[1]]
            mid = [((c[1][0] + c[2][0]) / 2, (c[1][1] + c[2][1]) / 2), ((c[0][0] + c[3][0]) / 2, (c[0][1] + c[3][1]) / 2)]
            for i in range(4):
                j = (i + 1) % 4
                quad('wall', c3(c[i], base), c3(c[j], base), c3(c[j], eave), c3(c[i], eave))
            quad('wall', c3(c[1], eave), c3(c[2], eave), c3(mid[0], eave + up))
            quad('wall', c3(c[3], eave), c3(c[0], eave), c3(mid[1], eave + up))
            quad('roof', c3(c[0], eave), c3(c[1], eave), c3(mid[0], eave + up), c3(mid[1], eave + up))
            quad('roof', c3(c[2], eave), c3(c[3], eave), c3(mid[1], eave + up), c3(mid[0], eave + up))
        else:
            s = Polygon(g.simplify(0.8).exterior)
            k = list(s.exterior.coords)[:-1]
            if s.exterior.is_ccw:
                k = k[::-1]
            for i in range(len(k)):
                u, v = k[i], k[(i + 1) % len(k)]
                quad('wall', [u[0], base, u[1]], [v[0], base, v[1]], [v[0], eave, v[1]], [u[0], eave, u[1]])
            q = np.array(k)
            for tri in Delaunay(q).simplices:
                if s.contains(Point(q[tri].mean(0))):
                    quad('roof', *[[*q[i][:1], eave, *q[i][1:]] for i in tri])

# ---- the drain of 1905 and 1906, along what the reports name
north = LineString([(862, -4440), (905, -4300), (1010, -4090), (1105, -3930), (1040, -3700), (975, -3500), (905, -3320), (935, -3210), (1080, -3130), (1190, -3050)])
south = LineString([(1285, -3010), (1400, -3015), (1585, -3040), (1780, -3075), (1960, -3130), (2040, -3240), (2070, -3400), (2083, -3620), (2084, -3880), (2095, -3985), (2112, -4030)])
print('drain: north', round(north.length), 'm; the 18-inch pipe', round(south.length), 'm (a mile and a quarter is 2,012); together', round((north.length + south.length) / 1609.34, 2), 'miles of 2.5')

result = {
    'source': __doc__.strip().split('\n\n')[1].replace('\n', ' '),
    'bounds': [X0, Z0, X1, Z1],
    'edge': [[880, -3240], [1240, -2890], [1620, Z1]],
    'ground': {k: {'position': num(np.c_[q[:, 0], y, q[:, 1]]), 'land': t[~wet].ravel().tolist(), 'bed': t[wet].ravel().tolist()} for k, (q, y, t, wet) in meshes.items()},
    'water': {},
    'roads': join([ribbon(q, w, 0.10) for w, q in roads if w > 3]),
    'paths': join([ribbon(q, w, 0.07) for w, q in roads if w <= 3]),
    'drain': join([ribbon(north.coords, 5, 0.55), ribbon(south.coords, 7, 0.6)]),
    'mound': join([ribbon(q.coords, 2.6, 0.22) for q in (north, south)]),
    'trees': [[round(x, 1), round(ground(x, z) - 0.1, 2), round(z, 1), round(h, 1)] for x, z, h in trees],
    **{k: {'position': num(v[0]), 'index': v[1]} for k, v in houses.items()},
}


def sheet(w):
    rings = [ring(g.exterior, 5) for g in (w.shape, *w.isles)]
    return {'level': round(w.level - w.low, 2), 'brim': round(w.level, 2), 'rings': [[[round(i, 1) for i in k] for k in r] for r in rings]}


result['water'] = {'ponds': [sheet(w) for w in others], 'before': sheet(before), 'after': sheet(after)}
OUT.write_text(json.dumps(result, separators=(',', ':'), ensure_ascii=False) + '\n')
print(OUT.stat().st_size // 1024, 'KB;', len(gzip.compress(OUT.read_bytes())) // 1024, 'KB zipped;', len(trees), 'trees;', count, 'buildings;', {k: (len(v[0]), len(v[2])) for k, v in meshes.items()})
print('pond levels', [round(w.level, 1) for w in others])
