"""Raise the Great Eastern Railway's Stratford Works, its engine sheds, station, junctions and sidings, and Temple Mills.

The railway's ground is one surface at the levels printed on the plan, dipping to the pass under the main line, with banks or
walls where it stands above what is drawn beside it. On it lie the tracks followed from the five-foot plan, the buildings at
their mapped outlines, and engines, carriages and wagons placed to fill a share of the sidings.
Source: data/maps/stratford-yards-1893.txt. Run after build_borough_railways.py.
"""
import argparse
import json
import zlib

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring
from shapely.strtree import STRtree

import stratford_yard
from build_borough_railways import drape as borough_drape
from build_royal_docks import E0, N0, OUT, ROOT, polygons, rings, sha
from trace_south_streets import footprints, street_polygon
from yard_layer import YARDS, Ground, Inputs, chimneys, common, points

NAME = "stratford-works"
SIDE = 1.6  # banks: metres out for each metre down
STREETS = ("data/maps/south-streets-1893.geojson", "data/maps/north-streets-1893.geojson")
# Lengths over buffers, metres: wagons from the 15 ft body of the standard open wagon, carriages from the 27 ft suburban
# four-wheelers and 34 ft six-wheelers, engines from the published dimensions of each class.
LENGTHS = {"open": 5.5, "coal": 5.5, "van": 5.7, "four": 8.9, "six": 11.3, "Y14": 14.4, "T19": 14.7, "M15": 10.6, "R24": 8.4, "N44": 10.4, "N60": 9.0}
NORTH_LONDON = (["N44", "N60"], [0.6, 0.4])
KINDS = {"wagons": (["open", "coal", "van"], [0.42, 0.36, 0.22]), "carriages": (["four", "six"], [0.6, 0.4]), "engines": (["Y14", "T19", "M15", "R24"], [0.36, 0.18, 0.26, 0.2])}


def tracks_on(yard, rows, followed=None):
    """The followed tracks that lie on railway ground, each stretch once."""
    raw = [LineString(t) for t in followed or json.loads((ROOT / stratford_yard.TRACKS).read_text())["tracks"]]
    false = shapely.points(np.array([p for (t,) in rows.get("drop", []) for p in points(t)]).reshape(-1, 2))
    wrong = set(STRtree(raw).query(false, predicate="dwithin", distance=2.5)[1].tolist())
    inner = yard.land.buffer(-1.4)
    pass_lines = shapely.union_all([LineString(points(t)) for k, t in rows.get("track", []) if k == "low"]).buffer(1.1)
    pieces = []
    for i, line in enumerate(raw):
        if i in wrong:
            continue
        beside = line.intersection(pass_lines)
        if beside.length > 6:  # drawn in the register already, under the main line
            line = line.difference(pass_lines)
        for p in shapely.get_parts(line.intersection(inner)):
            if p.geom_type == "LineString" and p.length > 12:
                pieces.append(p)
    pieces.sort(key=lambda p: -p.length)
    kept, tree = [], None
    # A line followed twice, or drawn between two tracks, goes; where two tracks meet at points the last few metres stay.
    grid = {}

    def crowd(p):
        s = np.arange(0, p.length, 2.0)
        xy = shapely.get_coordinates(shapely.line_interpolate_point(p, s))
        near = np.array([any(np.hypot(q[0] - x, q[1] - z) < 1.15 for i in (-1, 0, 1) for j in (-1, 0, 1) for q in grid.get((int(x // 2) + i, int(z // 2) + j), ())) for x, z in xy])
        return s, xy, near

    for p in pieces:
        s, xy, near = crowd(p)
        if near.mean() > 0.75:
            continue
        # Keep the stretch from the first to the last clear metre, and a little into the points.
        clear = np.flatnonzero(~near)
        a, b = max(0, s[clear[0]] - 14), min(p.length, s[clear[-1]] + 16)
        if b - a < 14:
            continue
        p = substring(p, a, b)
        kept.append(p)
        for x, z in shapely.get_coordinates(shapely.line_interpolate_point(p, np.arange(0, p.length, 1.0))):
            grid.setdefault((int(x // 2), int(z // 2)), []).append((x, z))
    # What is left of the spaces followed between two tracks: short, with a track close by on both sides.
    dense = [shapely.get_coordinates(shapely.line_interpolate_point(p, np.arange(0, p.length, 1.0))) for p in kept]
    tree, owner = cKDTree(np.concatenate(dense)), np.repeat(np.arange(len(dense)), [len(d) for d in dense])
    every = tree.data
    good = []
    for i, (p, c) in enumerate(zip(kept, dense)):
        if p.length < 90:
            ahead = np.gradient(c, axis=0)
            both = 0
            for q, a, near in zip(c, ahead, tree.query_ball_point(c, 2.3)):
                d = every[[k for k in near if owner[k] != i]] - q
                side = (a[0] * d[:, 1] - a[1] * d[:, 0]) / np.hypot(*a) if len(d) else np.zeros(0)
                both += (side > 1.1).any() and (side < -1.1).any()
            if both > 0.6 * len(c):
                continue
        good.append(p)
    print("tracks", len(kept), "less", len(kept) - len(good), "false")
    return good


def through(b, lines):
    """The roads inside a shed, which the plan does not draw: straight on from the tracks that end at its doors."""
    t = np.radians(b["rotation"])
    u, v, c = np.array([np.cos(t), np.sin(t)]), np.array([-np.sin(t), np.cos(t)]), np.array([b["x"], b["z"]])
    (u0, v0), (u1, v1) = b["localBounds"]
    ends = np.array([p.coords[i] for p in lines for i in (0, -1)]) - c
    a, d = ends @ u, ends @ v
    within = (d > v0 + 0.8) & (d < v1 - 0.8)
    west, east = (sorted(d[within & (np.abs(a - e) < 5)]) for e in (u0, u1))
    roads, other = (west, east) if len(west) >= len(east) else (east, west)
    out = []
    for r in roads:
        if out and r - out[-1][0] < 2.6:
            continue
        near = min(other, key=lambda q: abs(q - r), default=r)
        out.append((r, near if abs(near - r) < 2 else r))
    start, end = (u0, u1) if roads is west else (u1, u0)
    s = np.sign(end - start)
    return [np.array([c + u * (start - s * 4) + v * r, c + u * (start + s * 6) + v * r, c + u * (end - s * 6) + v * q, c + u * (end + s * 4) + v * q]) for r, q in out]


def smoothed(p, step=6.0):
    n = max(2, int(np.ceil(p.length / step)) + 1)
    c = shapely.get_coordinates(shapely.line_interpolate_point(p, np.linspace(0, p.length, n)))
    # Straight stretches need few points.
    return shapely.get_coordinates(shapely.simplify(LineString(c), 0.05))


def main():
    inputs = Inputs(stratford_yard.REGISTER, stratford_yard.TRACKS)
    yard = stratford_yard.Yard()
    rows = yard.rows
    ground = Ground(inputs, YARDS, east="borough")
    borough = inputs.json("docs/data/borough-railways.json")
    shaped = polygons(borough["envelope"])  # there the ground itself has been brought to the yard
    land = yard.land

    # Buildings first: they set where the ground must be level, and which outlines are the railway's.
    built, options, register = yard.ranges()
    ranges = []
    for (b, _), o in zip(built, options):
        b["style"] = next((k for k in ("shed", "polygon") if k in o), "plain")
        b.update({k: True for k in ("lantern", "front") if k in o})
        ranges.append(b)
    shapes = [Polygon(b["footprint"]) for b in ranges]
    land = yard.site(shapes)
    shapely.prepare(land)

    # --- Ground
    grid = lambda area, step: (lambda g: g[shapely.contains_xy(area, *g.T)])(np.stack(np.meshgrid(np.arange(area.bounds[0], area.bounds[2], step), np.arange(area.bounds[1], area.bounds[3], step)), -1).reshape(-1, 2) + 0.37)
    along = lambda ring, step: shapely.get_coordinates(shapely.segmentize(ring, step))
    lows = shapely.union_all([g for _, g in yard.lows])
    nodes = [grid(land, 13)]
    for out, step in ((0, 2.5), (0.72, 2.5), (1.5, 4)):
        ring = lows.buffer(out, join_style="mitre")
        nodes.append(along(ring.boundary, step))
    nodes.append(grid(lows, 5))
    under = shapely.union_all([Polygon(c) for _, c, _ in yard.subways])
    nodes = [n[shapely.contains_xy(land, *n.T) & ~shapely.contains_xy(yard.passage.union(under), *n.T)] for n in nodes]
    surfaces = {"yard": drape(land.difference(yard.passage).difference(under), np.concatenate(nodes), yard.surface, "yard"),
                "passage": drape(yard.passage, grid(yard.passage, 3), lambda p: np.full(len(p), stratford_yard.BED), "passage")}
    if yard.subways:
        floor = lambda p: np.array([y for _, _, y in yard.subways])[np.argmin([shapely.distance(Polygon(c), shapely.points(p)) for _, c, _ in yard.subways], 0)]
        surfaces["subways"] = drape(under.intersection(land), grid(under.intersection(land), 3), floor, "subways")
    split_steep(surfaces["yard"])

    # Outside it, banks fall to the ground as drawn; walls where a street, a house or water comes too near.
    old = ground.level(land.buffer(40))
    rim = along(land.boundary, 6)
    drop = yard.surface(rim) - old(rim)
    streets = [street_polygon(np.column_stack([np.asarray(f["geometry"]["coordinates"])[:, 0] - E0, N0 - np.asarray(f["geometry"]["coordinates"])[:, 1]]), f["properties"]["widths"]).buffer(0.8) for p in STREETS for f in inputs.json(p)["features"]]
    water = [polygons(ground.thames[k]) for k in ("waterPolygons", "remainingSystemTidalPolygons")] + [polygons(inputs.json("docs/data/river-system-1900.json").get("waterPolygons", []))]
    around = land.buffer(16)
    houses = [g.buffer(1.0) for g in footprints() if g.intersects(around) and g.area > 12]
    held = shapely.union_all([g for g in [*streets, *houses, *[w.buffer(0.5) for w in water]] if g.intersects(around)])
    reach = shapely.union_all([Point(p).buffer(max(0.0, d) * SIDE + 0.8, quad_segs=2) for p, d in zip(rim, drop) if d > 0.3])
    apron = reach.intersection(around).difference(shapely.union_all([land, shaped, held])).buffer(-0.4).buffer(0.4).intersection(reach).difference(land)
    apron = shapely.union_all([g for g in shapely.get_parts(apron) if g.geom_type == "Polygon" and g.area > 15 and g.distance(land) < 0.5])
    edge = cKDTree(rim)

    def bank(p):
        d, k = edge.query(p, 4)
        near = shapely.distance(land, shapely.points(p))
        w = 1 / (d**2 + 0.05)
        top = (yard.surface(rim)[k] * w).sum(1) / w.sum(1)
        return np.maximum(top - near / SIDE, old(p) - 0.25)

    surfaces["banks"] = drape(apron, np.concatenate([along(land.buffer(o).boundary, 6) for o in (2.5, 5.5)]), bank, "banks")
    top = lambda p: np.where(shapely.distance(land, shapely.points(p)) < 0.05, yard.surface(p), bank(p))
    skirts = []
    for g in shapely.get_parts(shapely.union_all([land.buffer(0.02), apron])):
        for r in [g.exterior, *g.interiors]:
            c = along(r, 7)
            y, foot = top(c), old(c)
            for i in range(len(c) - 1):
                if max(y[i] - foot[i], y[i + 1] - foot[i + 1]) > 0.12:
                    skirts.append([*c[i], y[i], *c[i + 1], y[i + 1], min(foot[i], foot[i + 1]) - 0.5])
    probe = grid(land.difference(shaped).buffer(-1), 9)
    over = old(probe) - yard.surface(probe)
    print("drawn ground above the yard at", int((over > -0.02).sum()), "of", len(probe), "places, most", round(float(over.max()), 2), probe[np.argsort(-over)[:6]].round().tolist())

    # The ground drawn before goes from under it.
    cuts = ground.cut(NAME, land.difference(shaped).buffer(-0.03), ("background", "thames", "system", "seam", "dockshore"))

    # --- Tracks
    lines = tracks_on(yard, rows)
    sunken = lows.buffer(0.8)
    drawn = [(smoothed(p), None) for p in lines]
    drawn += [(c, None) for b in ranges if b["style"] == "shed" for c in through(b, lines)]
    drawn += [(smoothed(LineString(points(t))), "low" if k == "low" else None) for k, t in rows["track"]]
    steel, ties, plan, total, grades, places = [], [], [], 0.0, [], []
    for c, kind in drawn:
        dense = shapely.get_coordinates(shapely.segmentize(LineString(c), 7))
        y = yard.sunk(dense) if kind == "low" else yard.surface(dense)
        if kind == "low":
            y = np.minimum(y, yard.level(dense))
            y[shapely.dwithin(yard.passage, shapely.points(dense), 0.5)] = stratford_yard.BED
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(dense, axis=0).T))]
        total += d[-1]
        grades += (np.abs(np.diff(y)) / np.maximum(np.diff(d), 1)).tolist()
        places += ((dense[1:] + dense[:-1]) / 2).tolist()
        steel += np.column_stack([dense[:-1], y[:-1] + 0.2, dense[1:], y[1:] + 0.2]).tolist()
        s = np.arange(0.4, d[-1], 1.0)
        t = np.clip(np.searchsorted(d, s, "right") - 1, 0, len(d) - 2)
        u = np.diff(dense, axis=0)[t]
        p = np.column_stack([np.interp(s, d, dense[:, k]) for k in (0, 1)])
        ties += np.column_stack([p, np.interp(s, d, y) + 0.08, np.arctan2(u[:, 1], u[:, 0])]).tolist()
        plan.append(np.round(c, 2).tolist())
    np.asarray(steel, "<f4").tofile(OUT / f"{NAME}.rails.f32")
    np.asarray(ties, "<f4").tofile(OUT / f"{NAME}.sleepers.f32")

    # --- Platforms keep clear of the tracks beside them
    beside = shapely.union_all([LineString(c).buffer(1.55, cap_style="flat") for c, _ in drawn])
    platforms = []
    for station, kind, t in rows["platform"]:
        for g in shapely.get_parts(Polygon(points(t)).buffer(0).difference(beside).difference(shapely.union_all(shapes)).buffer(-0.5).buffer(0.5, join_style="mitre")):
            if g.area > 25:
                g = shapely.simplify(g, 0.15)
                platforms.append({"station": station, "canopy": kind == "canopy", "floor": round(float(np.median(yard.surface(along(g, 9)))), 2), "parts": rings(g)})

    stock = place_stock(rows, [c for c, k in drawn if k is None], yard, shapes, platforms)
    here = lambda t: [round(v, 2) for v in points(t)[0]]
    y_at = lambda t, r=0.0: round(float(yard.surface(np.array(here(t)) + r * np.array([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]])).max()), 2)
    feet = lambda at, g: float(g[0]) if g else y_at(at)  # a bridge away from the works brings its own ground
    fittings = {
        "boxes": [{"name": n, "at": here(at), "along": here(d), "size": [float(l), float(w)], "floor": float(f), "ground": y_at(at)} for n, at, d, l, w, f in rows["box"]],
        "tables": [{"at": here(at), "diameter": float(d), "ground": y_at(at)} for at, d in rows["table"]],
        "holders": [{"name": n, "at": here(at), "diameter": float(d), "height": float(h), "ground": y_at(at, float(d) / 2)} for n, at, d, h in rows["holder"]],
        "footbridges": [{"name": n, "from": here(a), "to": here(b), "deck": round(max(feet(a, g), feet(b, g)) + float(h), 2), "ground": [feet(a, g), feet(b, g)]} for n, a, b, h, *g in rows["bridge"]]}
    rim_p = shapely.get_coordinates(yard.passage.exterior)[:4]
    view = lambda i, n, position, target: {"id": i, "name": n, "position": position, "target": target, "fov": 60}
    result = {**common(ground, inputs), "surfaces": surfaces, "envelope": rings(land), "yards": rings(land), "shaped": rings(shaped.intersection(land.buffer(20))), "groundCuts": cuts, "walls": [],
              "skirts": np.round(skirts, 2).tolist(), "buildings": ranges, "chimneys": chimneys(NAME, register, lambda x, z: round(float(yard.surface(np.array([[x, z]]))[0]), 3)),
              "plan": plan, "rails": len(steel), "sleepers": len(ties), "trackMetres": round(total), "platforms": platforms, **fittings, "stock": stock,
              "subways": [{"name": n, "corners": np.round(c, 2).tolist(), "top": np.round(yard.level(c), 2).tolist(), "bed": round(y, 2)} for n, c, y in yard.subways],
              "passage": {"corners": np.round(rim_p, 2).tolist(), "top": np.round(yard.level(rim_p), 2).tolist(), "bed": stratford_yard.BED},
              "views": [view("stratford-works-air", "Stratford Works from the south-east", [-40, 150, -1330], [-300, 0, -1590]),
                        view("stratford-engine-sheds", "The engine sheds", [-700, 42, -1440], [-585, 4, -1590]),
                        view("stratford-polygon", "The old round engine house and the works yard", [-372, 24, -1560], [-318, 6, -1640]),
                        view("stratford-works-front", "The works front, beside the Cambridge line", [-352, 9, -1478], [-300, 7, -1512]),
                        view("stratford-station-air", "Stratford Station and Central Junction", [-420, 75, -1130], [-330, 0, -1310]),
                        view("fork-junction", "Fork Junction: the low level lines pass under the main line", [-468, 26, -1210], [-395, 1, -1245]),
                        view("temple-mills", "Temple Mills Sidings", [-640, 70, -2330], [-930, 0, -2640])],
              "limitations": ["Tracks were followed by program from the plan of 1893-96 and checked by eye; points and crossings are drawn as tracks that meet, without their switches or signals.",
                              "Heights of buildings, their roofs and openings, the depth of the pass and the banks are estimates. The names of the shops come from a plan of 1914 and an account of 1892, matched by size and place; those of the smaller ones are guesses.",
                              "Engines, carriages and wagons stand where they were put to show the use of the yard; no source gives their number or place on a day."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print({k: v["triangles"] for k, v in surfaces.items()}, "skirts", len(skirts), "track km", round(total / 1000, 1), "in", len(drawn), "buildings", len(ranges), "stock", {k: sum(s[0] == k for s in stock) for k in LENGTHS}, "steepest 1 in", round(1 / max(np.percentile(grades, 99.8), 1e-6)), "worst 1 in", round(1 / max(grades)))
    print("steep at", np.array(places)[np.argsort(grades)[::-1][:40:4]].round().tolist(), [round(1 / g) for g in sorted(grades)[::-1][:40:4]])
    check()


def drape(area, nodes, level, stem, layer=NAME):
    import build_borough_railways as b
    name, b.NAME = b.NAME, layer
    try:
        return borough_drape(area, nodes, level, stem)
    finally:
        b.NAME = name


def split_steep(s):
    """The walls of the pass, as the last triangles of the ground."""
    v = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
    i = np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)
    n = np.cross(v[i[:, 1]] - v[i[:, 0]], v[i[:, 2]] - v[i[:, 0]])
    steep = n[:, 1] < 0.8 * np.linalg.norm(n, axis=1)
    s["steep"] = int(steep.sum())
    np.concatenate([i[~steep], i[steep]]).ravel().astype("<u4").tofile(OUT / s["indexFile"])


def place_stock(rows, lines, yard, shapes, platforms, kinds=KINDS):
    """Rakes of vehicles on the sidings: a share of the track in each area, clear of points, buildings and one another."""
    tree = STRtree([LineString(c) for c in lines])
    solid = STRtree(shapes)
    cut = shapely.union_all([yard.passage.buffer(6), *[Polygon(c).buffer(2) for _, c, _ in yard.subways], *[polygons(p["parts"]) for p in platforms]])
    out, taken = [], []
    for n, (kind, share, area) in enumerate(rows["stock"]):
        rng = np.random.default_rng(zlib.crc32(f"{kind}{n}".encode()))
        ground, (names, odds) = Polygon(points(area)).buffer(0), kinds[kind]
        for i in sorted(tree.query(ground, predicate="intersects").tolist()):
            line = tree.geometries[i]
            for part in shapely.get_parts(line.intersection(ground)):
                if part.geom_type != "LineString" or part.length < 25:
                    continue
                loose = kind == "engines"
                s = float(rng.uniform(5, 9) if loose else rng.uniform(4, 30))
                while s < part.length - 16:
                    if rng.random() > float(share) * 1.25:  # an empty stretch
                        s += float(rng.uniform(9, 24) if loose else rng.uniform(25, 80))
                        continue
                    first = rng.choice(names, p=odds)
                    for _ in range(int(rng.integers(1, 3)) if kind == "engines" else int(rng.integers(3, 13))):
                        name = first if rng.random() < 0.75 else rng.choice(names, p=odds)
                        size = LENGTHS[name]
                        if s + size > part.length - 5:
                            break
                        a, b = (np.array(part.interpolate(s + d).coords[0]) for d in (0.6, size - 0.6))
                        body = LineString([a, b])
                        fouls = [j for j in tree.query(body, predicate="dwithin", distance=2.75) if j != i]
                        box = body.buffer(1.4)
                        if fouls or solid.query(box, predicate="intersects").size or box.intersects(cut) or any(box.intersects(q) for q in taken[-400:]):
                            s += size
                            continue
                        c, y = (a + b) / 2, yard.surface(np.array([a, b]))
                        turn = np.arctan2(b[1] - a[1], b[0] - a[0]) + (np.pi if kind == "engines" and rng.random() < 0.4 else 0)
                        out.append([str(name), round(float(c[0]), 2), round(float(c[1]), 2), round(float(y.mean()) + 0.2, 2), round(float(turn), 4), int(rng.integers(0, 1000))])
                        taken.append(body.buffer(1.2))
                        s += size + (float(rng.uniform(3, 20)) if kind == "engines" else 0.25)
                    s += float(rng.uniform(8, 40))
    return out


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild {NAME}"
    for k, s in d["surfaces"].items():
        p = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
        t = p[np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)].astype(float)
        assert np.isfinite(p).all() and -3 < p[:, 1].min() and p[:, 1].max() < 9, (k, p.min(0), p.max(0))
        assert (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1] > 0).all(), k
    assert d["trackMetres"] > 60000 and len(d["buildings"]) > 60
    print("stratford works ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else main()
