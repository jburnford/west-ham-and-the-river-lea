#!/usr/bin/env python3
"""The West Ham Union workhouse at Leytonstone about 1893, for docs/world/workhouse.js.

Buildings: the footprints of 1891-96, with those that are missing from them, the yard walls and the roads traced from the
Ordnance Survey five-foot plan of the 1890s (tiles from the National Library of Scotland, CC BY). The front of the main
building follows a later photograph (workhouses.org.uk): three storeys, a canted middle bay with a white doorway, a
pediment and an eight-sided turret, and a pediment at each end. The other heights, windows, roofs and chimneys are ours.
Scene metres: x = easting - 538900, z = 183209 - northing; y = metres above Ordnance Datum - 1.83544.
Needs the baked landscape (scripts/sample_ground.mjs) and the reference folder of the main checkout.
"""
import gzip
import json
import math
import subprocess
from pathlib import Path

import numpy as np
import shapely
from pyproj import Transformer
from scipy.interpolate import RegularGridInterpolator
from shapely.affinity import affine_transform
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import unary_union

from footprint_frame import BNG_TO_SCENE

ROOT = Path(__file__).resolve().parents[1]
REF = Path.home() / "book_website/reference/historic-building-footprints-2026-09-28/west-ham-buffer-buildings-bng.geojson.gz"
CACHE = ROOT / ".world-bake/workhouse-footprints.json"
OUT = ROOT / "docs/data/workhouse.json"
to_bng = Transformer.from_crs(4326, 27700, always_xy=True)


def q(*points):
    """Pixels on the traced sheet: map tiles at zoom 18, twice their size, from (560, 640) in tile 131071, 87109."""
    out = []
    for x, y in points:
        u, v = 131071 + (560 + x / 2) / 256, 87109 + (640 + y / 2) / 256
        e, n = to_bng.transform(u / 2**18 * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * v / 2**18)))))
        out.append((e - 538900, 183209 - n))
    return out


# number in the footprints: storeys (the chapel and the sheds have one)
KNOWN = {
    34202: 3, 4013: 3, 2909: 3, 11623: 3, 11701: 3, 8057: 2, 6953: 2, 27085: 2, 48204: 2, 70194: 2, 44971: 2, 16358: 2, 79764: 2, 13175: 2, 12207: 2, 8194: 2,
    9355: 2, 5882: 2, 52447: 2, 47303: 2, 48820: 2, 53443: 2, 52327: 2, 7743: 2, 39279: 2, 41980: 2, 54658: 1, 53178: 1, 50481: 2, 126727: 1, 116008: 1, 132601: 2,
    231749: 1, 12297: 1, 12422: 1, 8338: 1, 138308: 0, 62413: 0, 248441: 2, 216888: 2, 1800: 3, 36547: 9,
}  # fmt: skip
MISSING = [
    (2, ((262, 1210), (285, 1222), (300, 1220), (462, 1318), (443, 1350), (390, 1322), (385, 1333), (372, 1325), (378, 1312), (330, 1285), (322, 1300), (308, 1292), (315, 1280), (283, 1250), (275, 1262), (243, 1240))),
    (2, ((880, 752), (930, 754), (930, 775), (945, 777), (945, 798), (922, 800), (922, 873), (892, 873), (890, 800), (878, 798))),
    (2, ((352, 728), (380, 748), (362, 772), (368, 778), (345, 806), (338, 802), (325, 818), (300, 795), (312, 780), (305, 772), (328, 745), (335, 750))),
    (3, ((962, 1205), (990, 1205), (990, 1228), (960, 1228))),
    (1, ((605, 1065), (638, 1065), (638, 1079), (605, 1079))),
    (1, ((938, 973), (1055, 978), (1055, 1012), (938, 1006))),
    (1, ((1155, 1108), (1172, 1108), (1166, 1190), (1150, 1190))),
    (1, ((1180, 1216), (1210, 1246), (1180, 1284), (1152, 1254))),
    (1, ((1000, 1380), (1060, 1335), (1080, 1358), (1018, 1404))),
    (0, ((704, 1002), (732, 1002), (732, 1055), (702, 1055))),
    (0, ((657, 205), (704, 204), (710, 228), (664, 242))),
]  # fmt: skip
EAVES = {0: 3.0, 1: 4.2, 2: 7.6, 3: 10.9, 9: 6.4}
SITE = q((95, 708), (880, 2), (1200, 510), (1320, 705), (1316, 1150), (1278, 1240), (1015, 1460), (930, 1520), (650, 1500), (470, 1385), (240, 1262), (0, 1055), (0, 795))
BOUNDARY = [
    ((0, 795), (95, 708), (420, 415), (880, 2), (1200, 510), (1320, 705)),
    ((0, 1055), (110, 1155), (215, 1240)),
    ((470, 1368), (560, 1425), (650, 1478), (760, 1530), (900, 1540), (935, 1520)),
]
YARDS = [
    ((636, 1212), (628, 1297)), ((988, 1228), (984, 1314)), ((787, 1212), (752, 1285), (750, 1302)), ((837, 1210), (868, 1310)),
    ((556, 1115), (578, 1113)), ((634, 1115), (630, 1206)), ((420, 415), (572, 538), (612, 648), (594, 680)), ((573, 455), (573, 540), (670, 543)),
    ((573, 540), (606, 630), (658, 632)), ((330, 578), (590, 805)), ((328, 490), (365, 520)), ((620, 830), (546, 915)), ((740, 712), (622, 828)),
    ((330, 1165), (372, 1145), (398, 1210), (480, 1258), (487, 1205)), ((1062, 456), (1062, 590), (1055, 700), (1140, 705)), ((1062, 395), (1130, 395)),
    ((918, 697), (1055, 702)), ((930, 754), (1010, 758)), ((968, 758), (965, 875)), ((922, 875), (1008, 878)), ((940, 877), (938, 970)),
    ((1167, 690), (1160, 860)), ((988, 1290), (1082, 1356)), ((1117, 1112), (1117, 1143)), ((1125, 1300), (1078, 1360)), ((487, 1270), (487, 1300), (515, 1300)),
    ((628, 1350), (606, 1362)), ((985, 1370), (1004, 1384)), ((412, 1010), (355, 965)), ((262, 650), (380, 748)),
]  # fmt: skip
BEDS = [
    ((856, 500), (866, 480), (880, 480), (888, 500), (886, 572), (876, 584), (862, 584), (853, 570)),
    ((852, 612), (864, 600), (878, 602), (884, 615), (880, 672), (866, 686), (852, 672)),
    ((752, 1452), (766, 1432), (798, 1424), (832, 1430), (846, 1454), (834, 1478), (800, 1488), (766, 1480)),
    ((785, 712), (826, 712), (826, 838), (818, 846), (782, 845)),
    ((848, 720), (880, 720), (880, 780), (848, 776)),
    ((652, 640), (826, 642), (826, 690), (652, 676)),
    ((545, 925), (566, 935), (573, 1000), (566, 1080), (550, 1096), (490, 1105), (478, 1125), (484, 1250), (400, 1205), (375, 1145)),
]
ROADS = [(((-40, 1040), (105, 1170), (232, 1275), (330, 1340), (470, 1420), (640, 1520), (760, 1575)), 9.5)]

shapes = json.loads(CACHE.read_text()) if CACHE.exists() else None
if shapes is None:
    near = Polygon(SITE).buffer(30)
    shapes = {}
    for f in json.load(gzip.open(REF))["features"]:
        g = affine_transform(shape(f["geometry"]), BNG_TO_SCENE)
        if g.intersects(near):
            shapes[str(f["properties"]["sourceFid"])] = shapely.geometry.mapping(g)
    CACHE.parent.mkdir(exist_ok=True)
    CACHE.write_text(json.dumps(shapes))

X0, Z0, S = -90, -3000, 5
wide, deep = 80, 90
ground = np.frombuffer(subprocess.run(["node", "scripts/sample_ground.mjs", *map(str, (X0, X0 + wide * S, Z0, Z0 + deep * S, S, 60))], cwd=ROOT, capture_output=True, check=True).stdout, "<f4").reshape(deep, wide, 2)[..., 0]
assert ground.min() > 5
level = RegularGridInterpolator((Z0 + np.arange(deep) * S, X0 + np.arange(wide) * S), ground)
at = lambda x, z: float(level((z, x)))


def biggest(g):
    return max((p for p in shapely.get_parts(g) if p.geom_type == "Polygon"), key=lambda p: p.area)


# The main building: its front, the wings behind, and the long hall in the middle
blocks = []
for fid, storeys in KNOWN.items():
    g = biggest(shape(shapes[str(fid)]))
    if fid == 1800:
        front, hall = Polygon(q((600, 1168), (1000, 1182), (1000, 1260), (600, 1260))), Polygon(q((745, 900), (900, 900), (900, 1177), (745, 1171)))
        blocks += [(3, biggest(g.intersection(front)), "front"), (2, biggest(g.intersection(hall)), "hall"), (3, biggest(g.difference(front).difference(hall)), "wing")]
    else:
        blocks.append((storeys, g, "chapel" if fid == 36547 else ""))
blocks += [(s, Polygon(q(*p)).buffer(0), "") for s, p in MISSING]
everything = unary_union([b[1].buffer(0.05) for b in blocks])

walls, roofs, windows, chimneys = [], [], [], []


def roof(g, y, slope, d=0.0, step=0.5):
    """A hipped roof over any outline: the outline drawn in by equal steps, each ring as much higher."""
    inner = [p for p in shapely.get_parts(g.buffer(-step, join_style="mitre", mitre_limit=8)) if p.area > 0.05]
    h, k = y + d * slope, y + (d + step) * slope
    rest = g
    for p in inner:
        rest = rest.difference(p)
    edge = unary_union([p.exterior for p in inner]) if inner else None
    for t in shapely.get_parts(shapely.constrained_delaunay_triangles(rest)):
        c = np.array(t.exterior.coords)[:3]
        ys = [k if edge is not None and edge.distance(Point(p)) < 1e-6 else h for p in c]
        a, b = c[1] - c[0], c[2] - c[0]
        for i in (0, 1, 2) if a[0] * b[1] - a[1] * b[0] < 0 else (0, 2, 1):
            roofs.extend((round(c[i][0], 2), round(ys[i], 2), round(c[i][1], 2)))
    for p in inner:
        roof(p, y, slope, d + step, step)


front_edges = []
for storeys, g, name in blocks:
    g = shapely.geometry.polygon.orient(g.simplify(0.35), 1)
    c = shapely.get_coordinates(g.exterior)
    lows = [at(*p) for p in c]
    floor, top = max(lows) + 0.15, max(lows) + 0.15 + EAVES[storeys]
    slope = 1.0 if name == "chapel" else 0.52
    over = g.buffer(0.35, join_style="mitre", mitre_limit=3)
    roof(over, top, slope)
    for (x0, z0), (x1, z1) in zip(c[:-1], c[1:]):
        long = math.hypot(x1 - x0, z1 - z0)
        ux, uz = (x1 - x0) / long, (z1 - z0) / long
        nx, nz = uz, -ux
        if g.contains(Point((x0 + x1) / 2 + nx * 0.1, (z0 + z1) / 2 + nz * 0.1)):
            nx, nz = -nx, -nz
        walls.append([round(v, 2) for v in (x0, z0, x1, z1, min(lows) - 0.6, top, nx, nz)])
        if name == "front":
            front_edges.append((x0, z0, x1, z1, nx, nz, long, floor))
        if storeys == 0 or long < 1.7:
            continue
        n = max(1, round((long - 0.8) / (3.4 if storeys != 9 else 3.0)))
        for i in range(n):
            t = long * (i + 0.5) / n
            x, z = x0 + ux * t, z0 + uz * t
            if everything.contains(Point(x + nx * 0.9, z + nz * 0.9)):
                continue
            turn = round(math.atan2(nx, nz), 3)
            for s in range(1 if storeys == 9 else storeys):
                high = 3.6 if storeys == 9 else (1.9, 1.9, 1.6)[s]
                mid = floor + (1.4 + high / 2 if storeys == 9 else 0.95 + s * 3.35 + high / 2)
                windows.append([round(x + nx * 0.04, 2), round(mid, 2), round(z + nz * 0.04, 2), turn, 1.05, high])
    # chimneys along the middle of the longer buildings
    if storeys in (1, 2, 3) and g.area > 110:
        rect = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
        a, b = rect[1] - rect[0], rect[2] - rect[1]
        way, across = (a, b) if np.hypot(*a) > np.hypot(*b) else (b, a)
        long = np.hypot(*way)
        for i in range(int(long // 14) + 1):
            p = rect[:4].mean(0) + way * ((i + 0.5) / (int(long // 14) + 1) - 0.5) + across * 0.2
            if g.buffer(-1.5).contains(Point(p)):
                chimneys.append([round(float(p[0]), 2), round(top, 2), round(float(p[1]), 2), round(math.atan2(way[0], way[1]), 3), 4.2 if storeys > 1 else 3])

# What the photograph shows of the front: the way it faces, its middle bay and its ends
faces = sorted((e for e in front_edges if e[5] > 0.9), key=lambda e: e[0])
bay = min((e for e in faces if e[6] > 2), key=lambda e: abs((e[0] + e[2]) / 2 - q((812, 1215))[0][0]))
cupola = q((812, 1192))[0]
ends = [q((648, 1207))[0], q((976, 1227))[0]]

lines = lambda rows, high: [[[round(x, 2), round(z, 2), round(at(x, z), 2)] for x, z in shapely.get_coordinates(LineString(q(*r)).segmentize(8))] + [high] for r in rows]
solid = unary_union([b[1] for b in blocks])


def sheet(g, lift):
    """An outline laid over the ground, in cells of 5 m."""
    out = []
    x0, z0, x1, z1 = g.bounds
    for i in range(int(x0 // 5), int(x1 // 5) + 1):
        for j in range(int(z0 // 5), int(z1 // 5) + 1):
            cell = g.intersection(box(i * 5, j * 5, i * 5 + 5, j * 5 + 5))
            for part in shapely.get_parts(cell):
                if part.geom_type != "Polygon" or part.area < 0.05:
                    continue
                for t in shapely.get_parts(shapely.constrained_delaunay_triangles(part)):
                    c = np.array(t.exterior.coords)[:3]
                    a, b = c[1] - c[0], c[2] - c[0]
                    for k in (0, 1, 2) if a[0] * b[1] - a[1] * b[0] < 0 else (0, 2, 1):
                        out.extend((round(c[k][0], 2), round(at(*c[k]) + lift, 2), round(c[k][1], 2)))
    return out


beds = unary_union([Polygon(q(*b)).buffer(0) for b in BEDS]).difference(solid)
road = unary_union([LineString(q(*r)).buffer(w / 2, cap_style="flat") for r, w in ROADS])
yard = Polygon(SITE).buffer(0).difference(solid.buffer(-0.3)).difference(beds).difference(road)
data = {
    "source": " ".join(__doc__.split("\n\n")[1].split()),
    "walls": walls, "roofs": roofs, "windows": windows, "chimneys": chimneys,
    "bay": [round(float(v), 3) for v in bay], "cupola": [round(v, 2) for v in cupola], "ends": [[round(v, 2) for v in e] for e in ends],
    "boundary": lines(BOUNDARY, 2.9), "yards": lines(YARDS, 2.3),
    "gravel": sheet(yard, 0.1), "road": sheet(road, 0.12),
}  # fmt: skip
OUT.write_text(json.dumps(data, separators=(",", ":")))
print(len(blocks), "buildings;", len(walls), "walls;", len(windows), "windows;", len(roofs) // 9, "roof triangles;", len(chimneys), "chimneys;", OUT.stat().st_size // 1000, "kB; bay", data["bay"])
