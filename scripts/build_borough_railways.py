"""Build the railways the detailed layers do not reach, and the ground they run through.

Plaistow and Upton Park, Stratford to Forest Gate, the Cambridge line, and every main line carried on past the borough
edge until the haze takes it. Read from data/maps/borough-railways-1893.txt. East of Stratford and west of Bow the scene
had only a flat plain: here it is replaced by ground set from the heights printed on the plans, so that the lines run in
their cuttings and the streets cross above them. Run after scripts/build_river_yards.py.
"""
import argparse
import json

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import substring

import stratford_yard
import yard_layer
from build_royal_docks import E0, N0, OUT, level_of, polygons, rings, sha
from lea_west import West
from yard_layer import YARDS, Ground, Inputs, common, points

NAME = "borough-railways"
REGISTER = "data/maps/borough-railways-1893.txt"
HEIGHTS = "data/maps/borough-ground-heights-1893.json"
SURVEY = "docs/maps/data/Rail_1895.geojson"
FLAT = -0.1
SPACING, BED = 3.6, 2.3  # metres between two tracks; half the width of one track's ballast
# The outfall sewer east of the Tilbury line, read from the five-foot plan: easting, metres south of the line first drawn, and how far its sides draw in.
SEWER_LINE = [(1000, 0, 0), (1104, 6.5, 0.2), (1194, 9, 0.7), (1294, 13.5, 1), (1404, 13, 1), (1504, 16, 1), (1574, 8, 1), (1633, 4.5, 1), (1704, 0, 1), (1804, 3, 1), (1950, 0, 0.5), (2100, 0, 0)]
SLOPE = 1.6  # sides of cuttings and banks, metres out for each metre of height
# Lines the ground of Stratford Works takes over (build_stratford_works.py), and over which metres they come down to it.
JOINED = (("Great Eastern Railway — main line", 800, None), ("Great Eastern Railway — Woolwich branch northern connection", None, 466), ("North London / Victoria Park branch connection", None, None))
JOIN = 130  # metres over which the new ground meets the old
BEYOND = {"St Leonard's Street"}  # bridges drawn although the ground there belongs to the first model of the marsh
SPAN = 5.2  # half the length of a bridge beyond the tracks is at least this
# The ground replaced: east and north of the marsh, and west of Bow above the Limehouse Cut.
# Older lines the ground covers in places, and the stretch that may be lifted: clear of the pass under the main line.
RAISED = (("North London / Victoria Park branch connection", 300, 1700), ("Abbey Mills junction curve", 0, 300), ("Great Eastern Railway, Woolwich branch", 150, 440))
REGIONS = [box(-1500, -6500, 7200, 1750), box(-6500, -2700, -700, 2600)]


def register(path):
    rows = {}
    for text in path.read_text().splitlines():
        text = text.split("#")[0].strip()
        if text:
            kind, *rest = [t.strip() for t in text.split("|")]
            rows.setdefault(kind, []).append(rest)
    return rows


def profile(text, convert=float):
    s, v = zip(*[(float(a), convert(b)) for a, b in (q.split(":") for q in text.split())])
    return lambda x: np.interp(x, s, v)


class Line:
    def __init__(self, row, ways, rows):
        self.id, self.name, refs, start, end, levels = row
        parts = []
        for ref in refs.split():
            c = ways[int(ref.strip("-way"))]
            c = c[::-1] if ref[0] == "-" else c
            parts.append(c if not parts else c[1:])
        # Run on from the last: a second way may meet the first part-way along.
        path = LineString(np.concatenate(parts))
        if start[0] == "=":
            at = points(start[1:])[0]
            first = path.project(Point(at))
            c = shapely.get_coordinates(substring(path, first + 60, path.length))
            path = LineString(np.concatenate([[at], c]))
            start = 0
        # Rounded corners: the survey line is a chain of straight chords.
        c = shapely.get_coordinates(shapely.line_interpolate_point(path, np.arange(0, path.length, 10)))
        for _ in range(6):
            c[1:-1] = (c[:-2] + 2 * c[1:-1] + c[2:]) / 4
        self.path, self.xz = LineString(c), c
        self.chain = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
        self.start, self.end = float(start), min(float(end), self.path.length)
        self.level = profile(levels, lambda t: float(t[1:]) if t[0] == "=" else level_of(float(t)) + 0.1)
        own = lambda kind: [r[1:] for r in rows.get(kind, []) if r[0] == self.id]
        self.pairs = [profile(t) for t, in own("pair")]
        self.sidings = []
        for text, in own("siding"):
            s = [float(q.split(":")[0]) for q in text.split()]
            self.sidings.append((profile(text), s[0], s[-1]))
        self.wides = [[float(v) for v in r] for r in own("wide")]
        self.bridges = [{"name": r[0].strip("?"), "printed": not r[0].endswith("?"), "s": float(r[1]), "deck": level_of(float(r[2])), "half": float(r[3]) / 2, "lean": float(r[4]) / 10, "foot": r[5] == "foot"} for r in own("bridge")]
        self.platforms = [(r[0], *map(float, r[1:5]), r[5] == "canopy") for r in own("platform")]
        self.offices = [(r[0], *map(float, r[1:])) for r in own("office")]

    def at(self, s, o=0.0):
        """Scene points at distances along the line and offsets to its right."""
        s = np.asarray(s, float)
        along = lambda q: np.column_stack([np.interp(q, self.chain, self.xz[:, 0]), np.interp(q, self.chain, self.xz[:, 1])])
        p, a, b = along(s), along(np.maximum(s - 4, 0)), along(np.minimum(s + 4, self.chain[-1]))
        t = b - a
        t /= np.hypot(*t.T)[:, None]
        return p + np.column_stack([-t[:, 1], t[:, 0]]) * np.broadcast_to(o, s.shape)[:, None]

    def tracks(self):
        for centre in self.pairs:
            for side in (-SPACING / 2, SPACING / 2):
                yield (lambda s, c=centre, d=side: c(s) + d), self.start, self.end
        for offset, a, b in self.sidings:
            yield offset, a, b

    def edges(self, s):
        """The level ground either side: offsets of its left and right edges."""
        s = np.asarray(s, float)
        o = np.stack([f(s) for f in self.pairs])
        left, right = o.min(0) - SPACING / 2 - BED - 0.4, o.max(0) + SPACING / 2 + BED + 0.4
        for a, b, l, r in self.wides:
            part = np.clip(np.minimum((s - a) / 25 + 1, (b - s) / 25 + 1), 0, 1)
            left, right = left - part * np.maximum(0, left + l), right + part * np.maximum(0, r - right)
        return left, right

    def side(self, xz):
        """Distance along, offset to the right, for points near the line."""
        q = shapely.points(xz)
        s = shapely.line_locate_point(self.path, q)
        p, n = self.at(s), self.at(s, 1.0)
        return s, ((np.asarray(xz) - p) * (n - p)).sum(1), shapely.distance(self.path, q)


def build():
    inputs = Inputs(REGISTER, stratford_yard.REGISTER)
    works = stratford_yard.Yard()
    site = works.site()
    shapely.prepare(site)
    rows = register(yard_layer.ROOT / REGISTER)
    heights = np.array(inputs.json(HEIGHTS)["heights"])
    survey = [f for f in inputs.json(SURVEY)["features"] if f["geometry"]]
    from pyproj import Transformer
    to_grid = Transformer.from_crs(4326, 27700, always_xy=True)
    ways = {}
    for row in rows["line"]:
        for ref in row[2].split():
            i = int(ref.strip("-way"))
            c = shapely.get_coordinates(shape(survey[i]["geometry"]))
            e, n = to_grid.transform(c[:, 0], c[:, 1])
            ways[i] = np.column_stack([np.asarray(e) - E0, N0 - np.asarray(n)])
    lines = [Line(row, ways, rows) for row in rows["line"]]
    ground = Ground(inputs, YARDS)
    infra = inputs.json("docs/data/infrastructure.json")

    # What is replaced: the flat plain, wherever no shaped ground already lies over it.
    planes = shapely.union_all([polygons(ground.last[k]) for k in ("replacementBaseGround", "replacementRegionalGround")]).buffer(0)
    region = shapely.union_all(REGIONS)
    keep = shapely.union_all([Polygon(points(r[0])) for r in rows.get("keep", [])])
    plain = planes.intersection(region)
    drawn = ground.everything()
    lo, hi = drawn[:, :, [0, 2]].min(1), drawn[:, :, [0, 2]].max(1)
    faces = shapely.polygons(drawn[:, :, [0, 2]])
    a, b = drawn[:, 1] - drawn[:, 0], drawn[:, 2] - drawn[:, 0]
    real = np.abs(a[:, 0] * b[:, 2] - a[:, 2] * b[:, 0]) > 1e-3
    shapely.prepare(plain)
    over = faces[real & shapely.intersects(plain, faces)]
    covered = shapely.union_all(over, grid_size=0.001)
    envelope = plain.difference(covered).difference(keep)
    envelope = shapely.simplify(envelope.buffer(-1.5).buffer(1.5, join_style="mitre", mitre_limit=2).intersection(envelope), 0.01).buffer(0)
    # The two broad pieces the lines cross; slivers between the drawn grounds stay as they are.
    envelope = shapely.union_all([g for g in shapely.get_parts(envelope) if g.area > 3e5 and any(l.path.intersects(g) for l in lines)])
    print("envelope", [(round(g.area / 1e4), [round(v) for v in g.bounds]) for g in shapely.get_parts(envelope)], "ha")
    old = ground.level(envelope.buffer(60).intersection(box(-7000, -7000, 7500, 3000)))

    # Natural ground: printed heights nearby, meeting the old ground around its edge and sinking to the plain far off.
    marks = cKDTree(heights[:, :2])
    borough = shapely.transform(shape(inputs.json("data/maps/west-ham-1911.geojson")["features"][0]["geometry"]), lambda p: np.column_stack([p[:, 0] - E0, N0 - p[:, 1]])).buffer(0)

    def smooth(t):
        t = np.clip(t, 0, 1)
        return t * t * (3 - 2 * t)

    def from_marks(xz):
        d, k = marks.query(xz, 12)
        w = 1 / (d**2 + 900)
        y = (w * (level_of(heights[k, 2]))).sum(1) / w.sum(1)
        away = shapely.distance(borough, shapely.points(xz))
        return FLAT + (y - FLAT) * (1 - smooth((away - 2600) / 1500))

    rim = np.concatenate([shapely.get_coordinates(shapely.segmentize(r, 12)) for g in shapely.get_parts(envelope) for r in [g.exterior, *g.interiors]])
    x0, z0, x1, z1 = region.bounds
    rim = np.unique(np.round(rim, 2), axis=0)
    seam = old(rim)
    # A point exactly on the seam can miss both sides and read as the bare plain: the ground just beside it counts.
    beside = np.max([old(rim + d) for d in 0.6 * np.array([[1, 0], [-1, 0], [0, 1], [0, -1]])], 0)
    missed = beside - seam > 0.8
    seam = np.where(missed, beside, seam)
    print("seam missed at", missed.sum(), "of", len(rim))
    edge = cKDTree(rim)
    step = seam - from_marks(rim)

    def natural(xz):
        y = from_marks(xz)
        d, k = edge.query(xz, 6)
        w = 1 / (d**2 + 1e-6)
        return y + (w * step[k]).sum(1) / w.sum(1) * (1 - smooth(d[:, 0] / JOIN))

    # Over ground already drawn a line cannot be cut in, so it keeps just above it.
    inside = lambda xz: shapely.contains_xy(envelope, *np.asarray(xz, float).T)
    shapely.prepare(envelope)
    everywhere = ground.level(shapely.union_all([l.path for l in lines]).buffer(40))
    for line in lines:
        s = np.arange(0, line.path.length, 10)
        xz = line.at(s)
        y = line.level(s)
        out = ~inside(xz)
        left, right = line.edges(s)
        floor = np.where(out, np.max([everywhere(line.at(s + d, left + (right - left) * o)) for o in np.linspace(0, 1, 7) for d in (-4, 0, 4)], 0) + 0.2, -9)
        floor = np.where(floor < y + 2.5, floor, -9)  # not up on to bridges and banks
        lift = np.maximum(0, floor - y)
        spread = np.max(np.maximum(0, lift[None] - np.abs(s[None] - s[:, None]) / 90), 1) if lift.any() else lift
        spread[s < line.start + 60] = np.minimum(spread[s < line.start + 60], np.maximum(0, (s[s < line.start + 60] - line.start) / 90))
        line.formation = lambda x, a=s, b=y + spread: np.interp(x, a, b)

    # Bridges: how far each reaches across, and its frame.
    bridges = []
    for line in lines:
        for br in line.bridges:
            left, right = (float(v[0]) for v in line.edges([br["s"]]))
            c, n = line.at([br["s"]])[0], line.at([br["s"]], 1.0)[0]
            across = n - c
            along = np.array([across[1], -across[0]])  # forward along the line
            axis = across + along * br["lean"]
            stretch = np.hypot(*axis)
            axis = axis / stretch
            depth = br["deck"] - float(line.formation(br["s"]))
            reach = max(SPAN, depth * SLOPE * 0.62) + br["half"] * abs(br["lean"])
            br.update(line=line.id, centre=c, axis=axis, flat=(left * stretch, right * stretch), t0=left * stretch - reach, t1=right * stretch + reach, formation=float(line.formation(br["s"])), stretch=stretch,
                      run=8 if br["foot"] else 75, tracks=[float(f(br["s"])) * stretch for f, a, b in line.tracks() if a <= br["s"] <= b])
            if inside(c[None])[0] or br["name"] in BEYOND:
                bridges.append(br)

    def frame(br, xz):
        d = np.asarray(xz) - br["centre"]
        return d @ br["axis"], d @ np.array([-br["axis"][1], br["axis"][0]])

    # Streets pass under through the bank as well where it is part of this ground.
    opened = shapely.union_all([LineString([points(a)[0], points(b)[0]]).buffer(float(width) / 2, cap_style="flat") for _, _, a, b, width in rows.get("under", [])]).intersection(envelope)
    shapely.prepare(opened)

    def terrain(xz):
        xz = np.asarray(xz, float)
        y = natural(xz)
        tie = smooth(edge.query(xz)[0] / 6)  # the rim itself keeps the old ground
        bed = np.full(len(xz), np.inf)
        for br in bridges:  # the streets climb to their bridges
            t, n = frame(br, xz)
            beyond = np.maximum(0, np.maximum(br["t0"] - t, t - br["t1"]))
            aside = np.maximum(0, np.abs(n) - br["half"] - 0.8)
            y = np.maximum(y, y + (br["deck"] - beyond / 20 - aside / 1.5 - y) * tie)
        for line in lines:
            near = np.flatnonzero(shapely.dwithin(line.path, shapely.points(xz), 60))
            if not len(near):
                continue
            s, o, d = line.side(xz[near])
            left, right = line.edges(s)
            out = np.hypot(np.maximum(0, np.maximum(left - o, o - right)), np.maximum(0, d - np.abs(o)))
            out = np.where((s >= line.start - 1) & (s <= line.end + 1), out, out + np.maximum(line.start - s, s - line.end))
            f = line.formation(s) - 0.05
            cut = np.clip(y[near], f - out / SLOPE, f + out / SLOPE)
            closed = ~shapely.contains_xy(opened, *xz[near].T)
            y[near] += (cut - y[near]) * tie[near] * closed
            level = (out == 0) & closed
            bed[near[level]] = np.minimum(bed[near[level]], f[level])
        # The works and yards at Stratford lie on a surface of their own, just above this one, which falls or climbs to it.
        near = np.flatnonzero(shapely.dwithin(site, shapely.points(xz), 30))
        if len(near):
            out = shapely.distance(site, shapely.points(xz[near]))
            f = works.surface(xz[near]) - 0.1
            cut = np.where(out == 0, np.minimum(y[near], f - 0.6), np.clip(y[near], f - out / SLOPE, f + out / SLOPE))
            y[near] += (cut - y[near]) * np.where(out == 0, 1, tie[near])  # under the works even the rim gives way
        return np.where(np.isfinite(bed), np.minimum(y, y + (bed - y) * tie), y)  # the bank of one line never lies on the next

    # The mesh: fine along the lines and their bridges, coarse away from them.
    nodes = [rim]
    for line in lines:
        s = np.arange(line.start, line.end, 7)
        left, right = line.edges(s)
        f, mid = line.formation(s), line.at(s)
        height = np.abs(natural(mid) - f) * SLOPE
        for o in (left, right, (left + right) / 2, left - 2.5, right + 2.5, left - height * 0.5, right + height * 0.5, left - height - 0.5, right + height + 0.5, left - height - 9, right + height + 9):
            nodes.append(line.at(s, o))
    for br in bridges:
        side = np.array([-br["axis"][1], br["axis"][0]])
        t = np.arange(br["t0"] - br["run"], br["t1"] + br["run"] + 1, 6)
        for n in (-br["half"] - 7, -br["half"] - 0.8, 0, br["half"] + 0.8, br["half"] + 7):
            nodes.append(br["centre"] + t[:, None] * br["axis"] + n * side)
        line = next(l for l in lines if l.id == br["line"])
        s = np.arange(br["s"] - 48, br["s"] + 49, 3.0)
        left, right = line.edges(s)
        for o in (left, right, (left + right) / 2, left - 4, right + 4, left - 8, right + 8):
            nodes.append(line.at(s, o))
    for out, pace in ((-6, 9), (-1.2, 4), (-0.02, 3), (1.2, 4), (3, 6), (6, 8)):  # the edge of the works
        nodes.append(shapely.get_coordinates(shapely.segmentize(site.buffer(out).boundary, pace)))
    for out in (-0.05, 0.05):  # the faces of the openings
        if not opened.is_empty:
            nodes.append(shapely.get_coordinates(shapely.segmentize(opened.buffer(out, join_style="mitre").boundary, 2.5)))
    near = borough.buffer(500)
    fine = shapely.union_all([l.path for l in lines]).buffer(26)
    shapely.prepare(fine), shapely.prepare(near)
    for spacing, where in ((45, near), (120, None)):
        g = np.stack(np.meshgrid(np.arange(x0, x1, spacing), np.arange(z0, z1, spacing)), -1).reshape(-1, 2) + 7.0
        close = shapely.contains_xy(near, *g.T)
        nodes.append(g[(close if where is not None else ~close) & ~shapely.contains_xy(fine, *g.T)])
    nodes = np.concatenate(nodes)
    nodes = nodes[inside(nodes) | (shapely.distance(envelope.boundary, shapely.points(nodes)) < 0.02)]
    surfaces = {"ground": drape(envelope, nodes, terrain, "ground")}

    clear_beds(surfaces["ground"], lines, edge)

    # The steep sides of cuttings and banks are a surface of their own: rougher and darker than the fields.
    s = surfaces["ground"]
    v = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
    i = np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)
    n = np.cross(v[i[:, 1]] - v[i[:, 0]], v[i[:, 2]] - v[i[:, 0]])
    middle = v[i].mean(1)[:, [0, 2]]
    steep = (n[:, 1] < 0.95 * np.linalg.norm(n, axis=1)) & shapely.contains_xy(fine.buffer(20), *middle.T)
    s["steep"] = int(steep.sum())
    np.concatenate([i[~steep], i[steep]]).ravel().astype("<u4").tofile(OUT / s["indexFile"])  # the steep ones last

    # Beyond that ground, the lines stand on banks over what is drawn.
    wet = shapely.union_all([polygons(ground.thames["waterPolygons"]), polygons(infra_water(inputs))])
    beds, banks = [], []
    built = {r[0]: (float(r[1]), float(r[2])) for r in rows.get("viaduct", [])}
    for line in lines:
        s = np.arange(line.start, line.end + 0.1, 8)
        for offset, a, b in line.tracks():
            q = s[(s >= a) & (s <= b)]
            beds.append(LineString(line.at(q, offset(q))).buffer(BED, cap_style="flat"))
        out = s[~inside(line.at(s))]
        left, right = line.edges(s)
        shoulder = np.where((s >= built[line.id][0]) & (s <= built[line.id][1]), 0.3, 14) if line.id in built else 14
        ring = np.concatenate([line.at(s, left - shoulder), line.at(s, right + shoulder)[::-1]])
        banks.append(Polygon(ring).buffer(0))
    bed = shapely.union_all(beds).buffer(0.7).buffer(-0.7)
    bank = shapely.union_all(banks).difference(envelope).difference(wet.buffer(1.5))

    def on_line(xz, pick=None):
        """The line each point belongs to, its formation there and how far outside its level ground it is."""
        f, best = np.zeros(len(xz)), np.full(len(xz), np.inf)
        for line in lines:
            near = np.flatnonzero(shapely.dwithin(line.path, shapely.points(xz), 60))
            s, o, d = line.side(xz[near])
            left, right = line.edges(s)
            out = np.maximum(0, np.maximum(left - o, o - right)) + np.maximum(0, np.maximum(line.start - s, s - line.end)) + 0.001 * d
            closer = near[out < best[near]]
            f[closer], best[closer] = line.formation(s)[out < best[near]], out[out < best[near]]
        return f, best

    def bank_height(xz):
        f, out = on_line(xz)
        return np.maximum(f - 0.05 - out / SLOPE, everywhere(xz) - 0.4)

    spare = [line.at(np.arange(line.start, line.end, 9), o) for line in lines for o in (-14, -8, 8, 14)]
    for line in lines:
        s = np.arange(line.start, line.end, 9)
        spare += [line.at(s, line.edges(s)[0]), line.at(s, line.edges(s)[1])]
    openings, bank = under_the_lines(inputs, lines, rows, bank, built, bank_height, everywhere)
    surfaces["banks"] = drape(bank, np.concatenate(spare), bank_height, "banks")
    middle = np.concatenate([line.at(np.arange(line.start, line.end, 9), f(np.arange(line.start, line.end, 9))) for line in lines for f in line.pairs])
    surfaces["ballast"] = drape(bed, middle, lambda xz: on_line(xz)[0] + 0.12, "ballast")

    # Roads over the bridges, and a short way along their street.
    roads = [shapely.empty(1)[0]]
    for br in bridges:
        side = np.array([-br["axis"][1], br["axis"][0]])
        w = br["half"] - (0.35 if not br["foot"] else 0.15)
        ends = [br["centre"] + t * br["axis"] + n * side for t, n in ((br["t0"] - br["run"], -w), (br["t1"] + br["run"], -w), (br["t1"] + br["run"], w), (br["t0"] - br["run"], w))]
        br["road"] = Polygon(ends)

    strips = []
    for br in bridges:
        side = np.array([-br["axis"][1], br["axis"][0]])
        w = br["half"] - (0.35 if not br["foot"] else 0.15)
        t = np.unique(np.round(np.concatenate([np.arange(br["t0"] - br["run"], br["t0"], 3), [br["t0"], br["t1"]], np.arange(br["t1"], br["t1"] + br["run"], 3)]), 3))
        row = []
        for q in t:
            on = br["t0"] <= q <= br["t1"]
            pts = np.array([br["centre"] + q * br["axis"] + n * side for n in (-w, 0, w)])
            y = np.full(3, br["deck"]) if on else np.maximum(terrain(pts), -9) + 0.1
            row.append(np.round(np.column_stack([pts[:, 0], y + 0.02, pts[:, 1]]), 3).tolist())
        strips.append(row)

    # The sewer's bank opens where the Tilbury line goes under it.
    tilbury = lines[0]
    passage = LineString(tilbury.at(np.arange(2600, 2760, 5), tilbury.pairs[0](np.arange(2600, 2760, 5)))).buffer(5.2, cap_style="flat")
    sewer_banks = np.array(infra["sewerBanks"], float)
    plan = shapely.polygons(sewer_banks[:, :, [0, 2]])
    hit = np.flatnonzero(shapely.intersects(passage, plan))
    assert len(hit), "the line passes under the sewer"
    kept = []
    for i in hit:
        t = sewer_banks[i]
        for p in shapely.get_parts(shapely.difference(plan[i], passage)):
            if p.geom_type == "Polygon" and p.area > 1e-4:
                m = np.linalg.solve(np.column_stack([t[:, 0], t[:, 2], np.ones(3)]), t[:, 1])
                for q in shapely.get_parts(shapely.constrained_delaunay_triangles(p)):
                    c = np.asarray(q.exterior.coords)[:3]
                    if np.cross(c[1] - c[0], c[2] - c[0]) > 0:
                        c = c[::-1]
                    kept.append([[round(float(x), 3), round(float(m @ [x, z, 1]), 3), round(float(z), 3)] for x, z in c])
    opening = passage.intersection(shapely.union_all(plan[hit]))
    s = tilbury.side(shapely.get_coordinates(opening))[0]
    # East of the Tilbury line the bank moves on to its mapped place, and its sides draw in.
    moved = np.flatnonzero(sewer_banks[:, :, 0].max(1) > SEWER_LINE[0][0])
    kept += [t.tolist() for t in np.round(on_the_plan(sewer_banks[moved]), 3)]
    old = json.loads((OUT / "ground-plan.json").read_text())["neighbourhood"]["sewer"]["route"]
    line = LineString(old)
    route = np.array([p for p in old if p[0] < SEWER_LINE[0][0]] + [line.interpolate(s).coords[0] for s in np.arange(line.project(Point(next(p for p in old if p[0] > SEWER_LINE[0][0]))) - 60, line.length, 25)] + [old[-1]])
    flat = lambda pts: [[round(float(x), 2), round(float(z), 2)] for x, _, z in on_the_plan(np.insert(np.asarray(pts, float), 1, 0, 1))]
    sewer = {"drop": sorted({*hit.tolist(), *moved.tolist()}), "add": kept, "walls": [], "route": flat(route), "crest": [flat(t) for t in infra["sewerCrestTriangles"]], "railEdges": [flat(e) for e in infra["sewerRailEdges"]]}
    q = np.arange(s.min(), s.max(), 1.5)
    for o in (-5.2, 5.2):
        p = tilbury.at(q, tilbury.pairs[0](q) + o)
        part = shapely.intersects(shapely.buffer(opening, 0.4), shapely.points(p))
        sewer["walls"].append([[round(float(x), 2), round(float(z), 2), round(float(y), 2)] for (x, z), y in zip(p[part], tilbury.formation(q[part]) - 0.6)])

    # Rails and sleepers; the sleepers are left out where the haze would hide them.
    steel, ties, length = [], [], 0
    clear = borough.buffer(700)
    shapely.prepare(clear)
    decks = [Polygon([br["centre"] + t * br["axis"] + n * np.array([-br["axis"][1], br["axis"][0]]) for t, n in ((br["t0"], -1), (br["t1"], -1), (br["t1"], 1), (br["t0"], 1))]) for br in bridges]
    for line in lines:
        for offset, a, b in line.tracks():
            s = np.append(np.arange(a, b - 3, 9), b)
            p, y = line.at(s, offset(s)), line.formation(s) + 0.36
            length += b - a
            steel += np.column_stack([p[:-1], y[:-1], p[1:], y[1:]]).tolist()
            s = np.arange(a + 0.5, b, 1.0)
            p = line.at(s, offset(s))
            near = shapely.contains_xy(clear, *p.T)
            s, p = s[near], p[near]
            if len(s):
                n = line.at(s + 0.4, offset(s + 0.4)) - p
                ties += np.column_stack([p, line.formation(s) + 0.2, np.arctan2(n[:, 1], n[:, 0])]).tolist()
    np.asarray(steel, "<f4").tofile(OUT / f"{NAME}.rails.f32")
    np.asarray(ties, "<f4").tofile(OUT / f"{NAME}.sleepers.f32")

    ribbon = lambda line, s0, s1, a, b: [np.round(np.column_stack([line.at(s, a), line.at(s, b), line.formation(s) + 0.36]), 2).tolist() for s in [np.append(np.arange(s0, s1 - 2, 8), s1)]][0]
    platforms = [{"station": p[0], "canopy": p[5], "rows": ribbon(line, *p[1:5])} for line in lines for p in line.platforms]
    offices = []
    for line in lines:
        for name, s0, s1, a, b, floor, tall in line.offices:
            c = np.concatenate([line.at([s0, s1], a), line.at([s1, s0], b)])
            offices.append({"station": name, "corners": np.round(c, 2).tolist(), "floor": round(level_of(floor), 2), "foot": round(float(min(line.formation(s0) - 0.5, terrain(c).min() - 0.3)), 2), "height": tall})
    seen = lambda i, name, position, target: {"id": i, "name": name, "position": position, "target": target, "fov": 60}
    result = {
        **common(ground, inputs), "surfaces": surfaces, "envelope": rings(envelope),
        **{k: rings(polygons(ground.last[k]).difference(envelope)) for k in ("replacementBaseGround", "replacementRegionalGround")},
        "lines": [{"id": l.id, "name": l.name, "route": np.round(np.column_stack([l.at(s), l.formation(s)]), 2).tolist()} for l in lines for s in [np.append(np.arange(l.start, l.end, 40), l.end)]],
        "rails": len(steel), "sleepers": len(ties), "trackMetres": round(length),
        "bridges": [{"name": b["name"], "printed": b["printed"], "foot": b["foot"], "line": b["line"], "centre": np.round(b["centre"], 2).tolist(), "axis": np.round(b["axis"], 5).tolist(), "half": b["half"], "deck": round(b["deck"], 3),
                     "formation": round(b["formation"], 3), "flat": np.round(b["flat"], 2).tolist(), "span": [round(b["t0"], 2), round(b["t1"], 2)], "tracks": np.round(b["tracks"], 2).tolist(), "road": strip} for b, strip in zip(bridges, strips)],
        "openings": openings, "platforms": platforms, "offices": offices, "sewer": sewer, **dict(zip(("raised", "replaced"), raised_beds(ground, infra, works))),
        "views": [seen("upton-park-cutting", "Upton Park — the Tilbury line in its cutting", view(lines[0], 4180, -34, 17), view(lines[0], 4420, 0, 4)),
                  seen("plaistow-station", "Plaistow — the station and the sewer", view(lines[0], 3060, 70, 42), view(lines[0], 2860, -5, 2)),
                  seen("maryland-point", "Maryland Point — the main line to Forest Gate", view(lines[1], 3500, 52, 34), view(lines[1], 3790, 0, 4)),
                  seen("forest-gate", "Forest Gate — the main line and Woodgrange Road", view(lines[1], 5250, 55, 36), view(lines[1], 5040, 0, 6))],
        "limitations": ["The ground between the printed heights is a smooth estimate, and it dips to meet the older ground of the marsh edge and the houses at Stratford.",
                        "Rail levels between the printed readings, the bridges' construction, platforms, canopies and booking offices are estimates; the sidings and works at Stratford and Plaistow are mostly left out.",
                        "Beyond the borough the lines are carried on without their stations, bridges and viaducts. The Tottenham and Forest Gate viaduct is not drawn."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print({k: v["triangles"] for k, v in surfaces.items()}, "bridges", len(bridges), "track km", round(length / 1000, 1), "sleepers", len(ties), "ground", round(float(terrain(nodes).min()), 1), round(float(terrain(nodes).max()), 1))
    for br in bridges:
        print(f"{br['name']:32s} deck {br['deck']:.1f} rail {br['formation']:.1f} clear {br['deck'] - br['formation'] - 1.0:.1f} span {br['t1'] - br['t0']:.0f}")
    check()


def under_the_lines(inputs, lines, rows, bank, built, top, ground):
    """Openings in the banks for streets and for the North London Railway: decks, brick sides and columns."""
    west = West(inputs)
    steel = inputs.raw("docs/data/lea-west.rails.f32").reshape(-1, 6)
    below = shapely.union_all(shapely.linestrings(steel[:, [0, 1, 3, 4]].reshape(-1, 2, 2))).buffer(1.9)
    found = []
    for line in lines:
        for _, name, a, b, width in [r for r in rows.get("under", []) if r[0] == line.id]:
            found.append((line, name, LineString([points(a)[0], points(b)[0]]).buffer(float(width) / 2, cap_style="flat")))
        for name, kind, _, g in west.zones:
            for part in shapely.get_parts(line.path.intersection(g)) if kind == "rail" else ():
                middle = shapely.get_coordinates(part.centroid)
                if part.length > 5 and float(line.formation(line.path.project(part.centroid))) - west.railway(middle)[0] > 3.2:
                    found.append((line, "North London Railway", shapely.union_all([q for q in shapely.get_parts(g.buffer(0.8).intersection(line.path.buffer(24, cap_style="flat"))) if q.distance(part) < 1])))
    gaps, spans, walls, columns = shapely.union_all([g for *_, g in found]), [], [], []
    for line, name, g in found:
        s = np.arange(line.start, line.end + 0.1, 2)
        left, right = line.edges(s)
        strip = Polygon(np.concatenate([line.at(s, left - 0.3), line.at(s, right + 0.3)[::-1]])).buffer(0)
        for part in shapely.get_parts(g.intersection(strip)):
            if part.geom_type != "Polygon" or part.area < 15:
                continue
            ring = shapely.get_coordinates(shapely.segmentize(shapely.simplify(part.exterior, 0.05), 8))[:-1]
            q, o, _ = line.side(ring)
            edge = strip.boundary.buffer(0.2)
            side = [bool(edge.contains(LineString([a, b]).centroid)) for a, b in zip(ring, np.roll(ring, -1, 0))]
            y = line.formation(q)
            low = float(np.median(ground(shapely.get_coordinates(shapely.segmentize(part.buffer(-1), 5)))))
            depth = 1.1 if name == "North London Railway" else 0.8
            spans.append({"name": name.strip("?"), "line": line.id, "ring": np.round(np.column_stack([ring, y]), 2).tolist(), "side": side, "depth": depth})
            print(f"under {line.id:20s} {name:22s} rail {y.mean():.1f} ground {low:.1f} clear {y.mean() - depth - low:.1f}")
            for t in np.arange(q.min() + 11, q.max() - 7, 11):
                l, r = (float(v[0]) for v in line.edges([t]))
                for off in np.linspace(l + 0.6, r - 0.6, 3):
                    spots = line.at(t + np.array([0, -1, 1, -2, 2, -3, 3]), np.full(7, off))
                    clear = [p for p in spots if part.contains(Point(p)) and not below.contains(Point(p))]
                    if clear:
                        columns.append([*np.round(clear[0], 2).tolist(), round(float(ground(clear[0][None])[0]) - 0.3, 2), round(float(line.formation(t)) - depth, 2)])
    inner = bank.buffer(-0.05)
    faces = [(g.exterior if g.geom_type == "Polygon" else None) for g in shapely.get_parts(shapely.union_all([gaps]))]
    left = bank.difference(gaps)
    for line in lines:
        if line.id in built:
            s = np.arange(*built[line.id], 6)
            l, r = line.edges(s)
            faces += [LineString(line.at(s, l - 0.3)).intersection(left.buffer(0.05)), LineString(line.at(s, r + 0.3)).intersection(left.buffer(0.05))]
    for face in faces:
        for part in shapely.get_parts(face) if face is not None else ():
            c = shapely.get_coordinates(shapely.segmentize(part, 3))
            middle = shapely.points((c[1:] + c[:-1]) / 2)
            own = part.geom_type != "LinearRing"
            hit = np.ones(len(middle), bool) if own else shapely.contains(inner, middle)
            y0, y1 = top(c) + 0.05, ground(c) - 0.5
            walls += [[*np.round(c[i], 2).tolist(), round(float(y1[i]), 2), round(float(y0[i]), 2), *np.round(c[i + 1], 2).tolist(), round(float(y1[i + 1]), 2), round(float(y0[i + 1]), 2)] for i in np.flatnonzero(hit)]
    return {"spans": spans, "walls": walls, "columns": columns}, left


def on_the_plan(p):
    """Points (x, y, z) of the sewer's bank, first drawn along a chord, set where the five-foot plan has it."""
    p = np.asarray(p, float)
    route = np.array(json.loads((OUT / "ground-plan.json").read_text())["neighbourhood"]["sewer"]["route"])
    xz, out = p.reshape(-1, 3)[:, [0, 2]], p.reshape(-1, 3).copy()
    a, d = route[:-1], np.diff(route, axis=0)
    t = np.clip(((xz[:, None] - a) * d).sum(2) / (d * d).sum(1), 0, 1)
    near = np.linalg.norm(xz[:, None] - a - t[..., None] * d, axis=2).argmin(1)
    foot = a[near] + t[np.arange(len(xz)), near, None] * d[near]
    u = d[near] / np.linalg.norm(d[near], axis=1)[:, None]
    n = np.column_stack([-u[:, 1], u[:, 0]])
    o = ((xz - foot) * n).sum(1)
    x, shift, slim = np.array(SEWER_LINE).T
    crest = np.minimum(np.abs(o), 7.5)
    narrow = np.sign(o) * (0.6 * crest + 0.5 * (np.abs(o) - crest))
    k = np.interp(foot[:, 0], x, slim)
    o2 = o * (1 - k) + narrow * k + np.interp(foot[:, 0], x, shift)
    moves = foot[:, 0] > x[0]
    q = xz + n * (o2 - o)[:, None]
    out[moves, 0], out[moves, 2] = q[moves, 0], q[moves, 1]
    return out.reshape(p.shape)


def view(line, s, o, up):
    p = line.at([float(s)], float(o))[0]
    return [round(float(p[0]), 1), round(float(line.formation(s)) + up, 1), round(float(p[1]), 1)]


def clear_beds(s, lines, edge):
    """Between its points the ground can still cut a corner over a track's bed: lower those points."""
    v = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3).astype(float)
    i = np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)
    tree = shapely.STRtree(shapely.polygons(v[i][:, :, [0, 2]]))
    free = edge.query(v[:, [0, 2]])[0] > 0.05
    probes = []
    for line in lines:
        for offset, a, b in line.tracks():
            q = np.arange(a, b, 2.0)
            probes += [np.column_stack([line.at(q, offset(q) + o), line.formation(q)]) for o in (-BED, 0, BED)]
    probes = np.concatenate(probes)
    n, t = tree.query(shapely.points(probes[:, :2]), predicate="intersects")
    a, b, c = (v[i[t, k]][:, [0, 2]] for k in range(3))
    cross = lambda p, q: p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]
    p, whole = probes[n, :2], cross(b - a, c - a)
    keep = np.abs(whole) > 1e-6
    w = np.column_stack([cross(b - p, c - p), cross(c - p, a - p), cross(a - p, b - p)])[keep] / whole[keep, None]
    corner, top = i[t[keep]], probes[n[keep], 2] + 0.02
    before = v[:, 1].copy()
    for _ in range(40):
        over = (w * v[corner, 1]).sum(1) - top
        bad = over > 0.01
        if not bad.any():
            break
        part = w[bad] * free[corner[bad]]
        drop = np.zeros(len(v))
        np.maximum.at(drop, corner[bad].ravel(), (part * (over[bad] / np.maximum((part**2).sum(1), 0.05))[:, None]).ravel())
        v[:, 1] -= drop
    print("ground lowered at", int((before - v[:, 1] > 0.01).sum()), "points, most", round(float((before - v[:, 1]).max()), 2), "m; still over a bed at", int(bad.sum()))
    v.astype("<f4").tofile(OUT / s["positionFile"])
    s["sha256"] = {**s["sha256"], "positions": sha(OUT / s["positionFile"])} if isinstance(s.get("sha256"), dict) else s.get("sha256")


def raised_beds(ground, infra, works):
    """How far the older lines are lifted where the drawn ground stands over their beds (distance along, lift), and what is left of them beside the works."""
    raised, replaced = {}, {}
    for name, first, last in RAISED:
        r = next(r for r in infra["railways"] if r["name"] == name)
        rows = np.array([q[:3] for q in r.get("levelStations") or r["stations"]], float)
        chain = np.r_[0, np.cumsum(np.hypot(*np.diff(rows[:, :2], axis=0).T))]
        s = np.arange(0, chain[-1], 3.0)
        at = lambda q: np.column_stack([np.interp(q, chain, rows[:, k]) for k in (0, 1)])
        along = at(s + 1) - at(s - 1)
        side = np.column_stack([-along[:, 1], along[:, 0]]) / np.hypot(*along.T)[:, None]
        level = ground.level(LineString(rows[:, :2]).buffer(20))
        over = np.max([level(at(s) + side * o) for o in np.linspace(-4.4, 4.4, 7)], 0) + 0.06 - np.interp(s, chain, rows[:, 2])
        over = np.where((s > first) & (s < last) & (over > 0.1), over, 0)
        lift = np.max(np.maximum(0, over[None] - np.abs(s[None] - s[:, None]) / 70), 1)
        raised[name] = np.round(np.column_stack([s, lift]), 3)[np.convolve(lift, [1, 1, 1], "same") > 0].tolist()
        print(name, "raised by up to", round(float(lift.max()), 2), "m, from", raised[name][0][0], "to", raised[name][-1][0])
    for name, first, last in JOINED:
        r = next(r for r in infra["railways"] if r["name"] == name)
        rows = np.array([q[:3] for q in r["stations"]], float)
        chain = np.array([q[5] for q in r["stations"]])
        s = np.arange(0, chain[-1], 1.0)
        at = np.column_stack([np.interp(s, chain, rows[:, k]) for k in (0, 1)])
        taken = s[shapely.contains_xy(works.land, *at.T)]
        a, b = float(taken[0]), float(taken[-1])
        replaced[name] = [[a, b]] if first is not None or last is not None else [[a, float(chain[-1])]]
        print(name, "gives way to the works from", a, "to", b, "of", round(float(chain[-1])))
        join = a if first is not None else b if last is not None else None
        if join is None:
            continue
        want = float(works.level(at[[int(join)]])[0]) + 0.05 - float(np.interp(join, chain, rows[:, 2]))
        q = np.arange(first if first is not None else 0, (chain[-1] if last is None else last) + 1, 3.0)
        t = np.clip((q - first) / (a - first) if first is not None else (last - q) / (last - b), 0, 1)
        raised[name] = np.round(np.column_stack([q, want * t * t * (3 - 2 * t)]), 3).tolist()
        print("  brought down by", round(-want, 2), "m, 1 in", round(abs((join - (first or last)) / want / 1.5)))
    return raised, replaced


def infra_water(inputs):
    return inputs.json("docs/data/river-system-1900.json").get("waterPolygons", [])


def drape(area, nodes, level, stem):
    """Triangles over an area from given nodes, each corner set at its level."""
    from scipy.spatial import Delaunay

    nodes = np.unique(np.round(np.concatenate([nodes, shapely.get_coordinates(shapely.segmentize(area, 12))]), 2), axis=0)
    # Nodes nearly on top of one another make slivers.
    tree = cKDTree(nodes)
    drop = np.zeros(len(nodes), bool)
    for i, j in tree.query_pairs(0.6):
        if not drop[i]:
            drop[j] = True
    corners = shapely.get_coordinates(shapely.segmentize(area, 12))
    nodes = np.unique(np.concatenate([nodes[~drop], np.round(corners, 2)]), axis=0)
    faces = shapely.polygons(nodes[Delaunay(nodes).simplices])
    shapely.prepare(area)
    whole, touch = shapely.covers(area, faces), shapely.intersects(area, faces)
    xz = [shapely.get_coordinates(faces[whole]).reshape(-1, 4, 2)[:, :3].reshape(-1, 2)]
    for p in shapely.get_parts(shapely.intersection(faces[touch & ~whole], area)):
        for q in shapely.get_parts(p):
            if q.geom_type == "Polygon" and q.area > 0.01:
                xz += [np.asarray(t.exterior.coords)[:3] for t in shapely.get_parts(shapely.constrained_delaunay_triangles(q))]
    vertex, index = np.unique(np.round(np.concatenate(xz), 2), axis=0, return_inverse=True)
    index = index.reshape(-1, 3)
    c = vertex.astype("<f4")[index].astype(float)
    turn = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])
    index[turn > 0] = index[turn > 0][:, [0, 2, 1]]
    index = index[np.abs(turn) > 0.004]
    np.column_stack([vertex[:, 0], level(vertex), vertex[:, 1]]).astype("<f4").tofile(OUT / f"{NAME}.{stem}.f32")
    index.ravel().astype("<u4").tofile(OUT / f"{NAME}.{stem}.u32.bin")
    return {"positionFile": f"{NAME}.{stem}.f32", "indexFile": f"{NAME}.{stem}.u32.bin", "vertices": len(vertex), "triangles": len(index)}


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild the borough railways"
    for k, s in d["surfaces"].items():
        p = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
        t = p[np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)].astype(float)
        assert len(p) == s["vertices"] and np.isfinite(p).all() and p[:, 1].min() > -5 and p[:, 1].max() < 20, (k, p.min(0), p.max(0))
        up = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1]
        assert (up > 0).all(), f"{k} faces up"
        if k == "ground":
            assert abs(up.sum() / 2 - polygons(d["envelope"]).area) < 400, "holes in the ground"
    for b in d["bridges"]:
        assert b["deck"] - b["formation"] - 0.8 > 4, f"{b['name']}: no headroom"
    for l in d["lines"]:
        r = np.array(l["route"])
        grade = np.abs(np.diff(r[:, 2])) / np.hypot(*np.diff(r[:, :2], axis=0).T)
        assert grade.max() < 1 / 45, (l["id"], grade.max())
    print("borough railways ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
