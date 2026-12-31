"""Build the Royal Docks: impounded water, raised quays, jetties and warehouses.

A separate layer, like the Thames (build_thames_barking.py), which must be built first. It cuts the drawn ground where
the raised dock estate stands and never changes the borough's ground, river or flood data. Rebuild it after a new
ground. Sources: data/maps/royal-docks-1900.geojson, royal-docks-buildings-1891-96.geojson, royal-docks-quay-heights.json.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import shapely
from scipy.spatial import Delaunay
from shapely.geometry import Point, Polygon, box, mapping, shape
from shapely.strtree import STRtree

import south_railways

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs/data"
E0, N0 = 538900, 183209
LIVERPOOL, FOOT, DATUM = -1.3, 0.3048, 1.83544  # as data/maps/os-ground-levels.json
SLOPE = 8.0  # metres from the edge of the raised estate down to the old ground: estimate
WATER_FT = 12.5  # Trinity High Water, taken as the level held in the docks: estimate
WHARVES = "data/maps/victoria-wharves-1900.txt"
ROOF_LINES = {"os-784": 70}  # the engine works sheds by the dry docks: the way the plan divides them, in degrees
TOWN = "data/maps/silvertown-town-1893.txt"  # its grain silos of 1900 replaced a shed on the plan of 1893-96
FLAT = -0.1  # the plain ground beyond the modelled landscape

level_of = lambda feet: (feet + LIVERPOOL) * FOOT - DATUM
sha = lambda path: hashlib.sha256((ROOT / path).read_bytes()).hexdigest()


def rings(g):
    return [[[list(map(float, c)) for c in r.coords] for r in [p.exterior, *p.interiors]]
            for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > 1e-6]


def polygons(parts):
    return shapely.union_all([Polygon(p[0], p[1:]) for p in parts])


def upward(c):
    c = np.asarray(c)[:3]
    a, b = c[1] - c[0], c[2] - c[0]
    return c[[0, 2, 1]] if a[0] * b[1] - a[1] * b[0] > 0 else c


def segments(ix):
    if not len(ix):
        return []
    return [[int(a[0]), len(a)] for a in np.split(ix, np.flatnonzero(np.diff(ix) > 1) + 1)]


def applied(tris, cut, edges):
    """The triangles left after an earlier layer's cut, in the order docs/thames-barking.js leaves them."""
    keep = np.ones(len(tris), bool)
    for start, count in cut["dropTriangleRanges"]:
        keep[start:start + count] = False
    return np.concatenate([tris[keep], edges])


def cut_mesh(name, tris, envelope, layer="royal-docks"):
    """Which triangles the raised estate replaces, and the pieces of them that stay."""
    x0, z0, x1, z1 = envelope.bounds
    flat = tris[:, :, [0, 2]]
    lo, hi = flat.min(1), flat.max(1)
    near = np.flatnonzero((hi[:, 0] >= x0) & (lo[:, 0] <= x1) & (hi[:, 1] >= z0) & (lo[:, 1] <= z1))
    near = near[shapely.intersects(shapely.polygons(flat[near]), envelope)]
    edge = []
    for i in near:
        t = tris[i].astype(float)
        rest = Polygon(t[:, [0, 2]]).difference(envelope)
        basis = np.column_stack([t[:, 0], t[:, 2], np.ones(3)])
        if rest.is_empty or abs(np.linalg.det(basis)) < 1e-10:
            continue
        plane = np.linalg.solve(basis, t[:, 1])
        for part in shapely.get_parts(rest):
            if part.geom_type != "Polygon" or part.area < 1e-5:
                continue
            for q in shapely.get_parts(shapely.constrained_delaunay_triangles(part)):
                xz = upward(q.exterior.coords)
                edge.extend(np.column_stack([xz[:, 0], np.column_stack([xz, np.ones(3)]) @ plane, xz[:, 1]]))
    file = f"{layer}.{name}-edges.f32"
    np.asarray(edge, "<f4").reshape(-1, 3).tofile(OUT / file)
    return {"sourceTriangles": len(tris), "dropTriangleRanges": segments(near), "removedTriangles": len(near),
            "edgeFile": file, "edgeVertices": len(edge)}


def build():
    inputs = []

    def read(path):
        inputs.append(path)
        return json.loads((ROOT / path).read_text())

    def raw(path, dtype="<f4"):
        inputs.append(path)
        return np.fromfile(ROOT / path, dtype)

    register = read("data/maps/royal-docks-1900.geojson")
    outlines = read("data/maps/royal-docks-buildings-1891-96.geojson")
    marks = read("data/maps/royal-docks-quay-heights.json")["heights"]
    mill = read("data/maps/millennium-mills-1905.json")
    main, thames = read("docs/data/main-landscape-1900.json"), read("docs/data/thames-barking.json")

    local = lambda g: shapely.transform(g, lambda p: np.column_stack([p[:, 0] - E0, N0 - p[:, 1]])).buffer(0)
    parts = {}
    lines = {}
    for f in register["features"]:
        if f["geometry"]["type"] != "Polygon":
            lines.setdefault(f["properties"]["kind"], []).append({**f["properties"], **f["geometry"]})
            continue
        parts.setdefault(f["properties"]["kind"], []).append((f["properties"], local(shape(f["geometry"]))))
    jetties = shapely.union_all([g for _, g in parts["jetty"]] + [Polygon([[e - E0, N0 - n] for e, n in mill["quayBNG"]])])
    named = {p["id"]: g for p, g in parts["water"]}
    river, banks = polygons(thames["waterPolygons"]), polygons(thames["bankEnvelope"])
    # Small gaps between separately drawn outlines are lock gates and caissons, not land.
    water = shapely.union_all([g for _, g in parts["water"]]).buffer(1.2).buffer(-1.2).difference(jetties).difference(river)
    water = water.buffer(-0.2).buffer(0.2)

    # The locks open to the Thames. Beyond the five-foot sheets the bank is only roughly traced, so a channel of the
    # lock's own width runs on to the river: an estimate. It rises and falls with the tide.
    channels = []
    for key in ("victoria-tidal-basin", "gallions-lower-lock", "gallions-upper-lock"):
        lock = named[key]
        near_lock, near_river = shapely.get_coordinates(shapely.shortest_line(lock, river))
        gap = float(np.hypot(*(near_river - near_lock)))
        if gap < 0.5:
            continue
        end = lock.intersection(Point(near_lock).buffer(24))
        way = near_lock - np.array([lock.centroid.x, lock.centroid.y])
        way /= np.hypot(*way)
        far = shapely.transform(end, lambda p: p + way * (gap * 1.8 + 10))
        channels.append(shapely.union_all([end, far]).convex_hull.difference(lock.buffer(1.2)))
    entrance = shapely.union_all(channels).difference(river).difference(water.buffer(0.6)).buffer(-0.3).buffer(0.3)
    entrance = shapely.union_all([p for p in shapely.get_parts(entrance) if p.area > 60])

    locks = shapely.union_all([named[k] for k in ("victoria-tidal-basin", "gallions-lower-lock", "gallions-upper-lock")])
    graving = named["victoria-graving-dock"].buffer(14, join_style="mitre")
    feet = lambda g, default: float(np.median(v)) if (v := [m["value_ft"] for m in marks if g.contains(Point(m["bng_e"] - E0, N0 - m["bng_n"]))]) else default
    basins = shapely.union_all([named[k] for k in ("albert-dock-basin", "gallions-lower-lock", "gallions-upper-lock")])
    estates = [(level_of(p["value_ft"]), g) for p, g in parts["platform"]]
    estates.append((level_of(18.2), shapely.union_all([basins.buffer(45), named["royal-albert-dock"].buffer(20)])))
    estates.append((level_of(18.5), named["victoria-tidal-basin"].buffer(16)))
    estates.append((level_of(feet(graving, 16.5)), graving))
    dry = shapely.union_all([g for _, g in parts["dry"]]).difference(water.buffer(0.3))
    raised = shapely.union_all([g for _, g in estates])
    # Keep clear of the Thames bank, except where a lock opens through it.
    estates.append((level_of(18.2), entrance.buffer(12)))
    raised = raised.union(entrance.buffer(12))
    mouth = locks.union(entrance).buffer(16)
    # Outside its gates the entrance lock is open to the tide, and the works beside it have their own ground.
    inputs.append(WHARVES)
    works = [shapely.Polygon([[float(v) for v in q.split(",")] for q in line.split("|")[-1].split()]).buffer(0)
             for line in (ROOT / WHARVES).read_text().splitlines() if line.startswith(("land |", "approach |"))]
    works = shapely.union_all(works)
    strip = named["victoria-tidal-basin"].buffer(34).intersection(works.buffer(45)).intersection(box(960, 2770, 1122, 2900))
    estates.append((level_of(17.2), strip.difference(works)))
    raised = raised.union(strip)
    envelope = raised.union(water).buffer(SLOPE).difference(banks.difference(mouth)).difference(river).difference(works)
    envelope = max(shapely.get_parts(envelope.buffer(-0.5).buffer(0.5)), key=lambda g: g.area)
    water = water.intersection(envelope)
    entrance = entrance.intersection(envelope)
    land = envelope.difference(water).difference(entrance).difference(dry)

    ground = raw("docs/data/" + main["files"]["groundMesh"]).reshape(-1, 3, 3)
    ground = applied(ground, thames["groundCuts"]["background"], raw("docs/data/" + thames["groundCuts"]["background"]["edgeFile"]).reshape(-1, 3, 3))
    tp = raw("docs/data/" + thames["positionFile"]).reshape(-1, 3)
    shore = tp[raw("docs/data/" + thames["indexFile"], "<u4").reshape(-1, 3)]
    around = np.concatenate([ground, shore])
    x0, z0, x1, z1 = envelope.bounds
    lo, hi = around[:, :, [0, 2]].min(1), around[:, :, [0, 2]].max(1)
    around = around[(hi[:, 0] >= x0) & (lo[:, 0] <= x1) & (hi[:, 1] >= z0) & (lo[:, 1] <= z1)].astype(float)
    tree = STRtree(shapely.polygons(around[:, :, [0, 2]]))

    def old_level(xz):
        y = np.full(len(xz), FLAT)
        for n, t in tree.query(shapely.points(xz), predicate="intersects").T:
            a = around[t]
            try:
                level = np.linalg.solve(np.column_stack([a[:, 0], a[:, 2], np.ones(3)]), a[:, 1]) @ [*xz[n], 1]
            except np.linalg.LinAlgError:
                continue
            # A needle of a triangle gives any height at all (six sheds hung in the air): believe it only within its own corners.
            if a[:, 1].min() - 0.05 <= level <= a[:, 1].max() + 0.05:
                y[n] = level
        return y

    def height(xz):
        points, old = shapely.points(xz), old_level(xz)
        y, best = old.copy(), np.full(len(xz), -np.inf)
        for level, g in estates:
            t = np.clip(shapely.distance(points, g) / SLOPE, 0, 1)
            best = np.where(t < 1, np.maximum(best, level * (1 - t) + old * t), best)
        y = np.where(np.isfinite(best), np.maximum(best, old), old)
        # Quays always stand clear of the water they hold.
        return np.where(shapely.distance(points, water) < 0.05, np.maximum(y, level_of(15.5)), y)

    # Hard standing: its edge is given to the mesh, so that it ends in a clean line.
    sheds = shapely.union_all([local(shape(f["geometry"])).buffer(14) for f in outlines["features"] if shape(f["geometry"]).area > 700] + [g.buffer(14) for _, g in parts["building"]])
    paved = raised.intersection(water.buffer(34).union(sheds)).buffer(6).buffer(-6)
    nodes = []
    for g, step in [(land, 12), (raised.intersection(land), 12), (paved.intersection(land), 6)] + [(g.intersection(land), 12) for _, g in estates]:
        for p in shapely.get_parts(g):
            if p.geom_type == "Polygon":
                for r in [p.exterior, *p.interiors]:
                    nodes.extend(shapely.get_coordinates(shapely.segmentize(r, step)))
    grid = np.stack(np.meshgrid(np.arange(x0, x1, 50), np.arange(z0, z1, 50)), -1).reshape(-1, 2)
    nodes.extend(grid[shapely.contains_xy(land, grid[:, 0], grid[:, 1])])
    nodes = np.unique(np.round(nodes, 3), axis=0)
    faces = shapely.polygons(nodes[Delaunay(nodes).simplices])
    shapely.prepare(land)
    faces = faces[shapely.intersects(faces, land)]
    xz = []
    for p in shapely.get_parts(shapely.intersection(faces, land)):
        for q in shapely.get_parts(p):
            if q.geom_type != "Polygon" or q.area < 1e-4:
                continue
            for t in shapely.get_parts(shapely.constrained_delaunay_triangles(q)):
                xz.extend(upward(t.exterior.coords))
    vertex, index = np.unique(np.round(xz, 3), axis=0, return_inverse=True)
    index = index.reshape(-1, 3)
    c = vertex.astype("<f4")[index].astype(float)
    a, b = c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]
    index = index[a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] < -2e-3]
    y = height(vertex)
    np.column_stack([vertex[:, 0], y, vertex[:, 1]]).astype("<f4").tofile(OUT / "royal-docks.f32")
    index.ravel().astype("<u4").tofile(OUT / "royal-docks.u32.bin")
    # The foot of the bank is river mud, as along the rest of the Thames.
    (shapely.distance(shapely.points(vertex), river) < 0.3).astype("u1").__mul__(255).tofile(OUT / "royal-docks.silt")
    # Setts and hard standing along the water and around the warehouses; the rest of the estate stays grass.
    middle = shapely.points(vertex[index].mean(axis=1))
    paving = shapely.contains(paved, middle)

    cuts = {"background": cut_mesh("background", ground, envelope), "thames": cut_mesh("thames", shore, envelope)}

    surface = level_of(WATER_FT)
    walls = []
    for p in shapely.get_parts(water):
        for r in [p.exterior, *p.interiors]:
            route = shapely.get_coordinates(shapely.segmentize(shapely.simplify(r, 0.05), 25))
            walls.append([[round(x, 3), round(z, 3), round(t, 3)] for (x, z), t in zip(route.tolist(), height(route))])
    for p in shapely.get_parts(entrance):
        route = shapely.get_coordinates(shapely.segmentize(p.exterior, 12))
        open_side = shapely.distance(shapely.points((route[1:] + route[:-1]) / 2), river.union(water)) < 1.5
        for i in np.flatnonzero(~open_side):
            top = np.maximum(height(route[i:i + 2]), level_of(17))
            walls.append([[round(float(x), 3), round(float(z), 3), round(float(t), 3)] for (x, z), t in zip(route[i:i + 2], top)])

    pits = []
    for p in shapely.get_parts(dry):
        route = shapely.get_coordinates(shapely.segmentize(p.exterior, 20))
        walls.append([[round(float(x), 3), round(float(z), 3), round(float(t), 3)] for (x, z), t in zip(route, height(route))])
        pits.append(rings(p)[0])

    # Buildings: mapped outlines, with sizes estimated from their type.
    shapes = [(f"os-{f['properties']['sourceFid']}", "Dock building", local(shape(f["geometry"]))) for f in outlines["features"]]
    inputs.append(TOWN)
    silos = shapely.union_all([Point(*map(float, line.split("|")[1].split(","))).buffer(6) for line in (ROOT / TOWN).read_text().splitlines() if line.startswith("silo |")])
    shapes = [t for t in shapes if not t[2].intersects(silos)]
    shapes += [(p["id"], p["name"], g) for p, g in parts["building"]]
    # Whatever else the fuller set of outlines has on the estate: offices, huts, stores and sheds. South of z 2860 the town builder has them.
    from trace_south_streets import FOOTPRINTS, footprints  # it imports this module
    inputs.append(str(FOOTPRINTS.relative_to(ROOT)))
    known = [g for _, _, g in shapes]
    tree, tracks = STRtree(known), shapely.union_all([t["line"].buffer(1.7 * (t["tracks"] - 1) + 1.6) for t in south_railways.read(ROOT)[0]])
    # Buildings the town's register outlines by hand; the join between two sheets cuts slices off some of them.
    town = shapely.union_all([Polygon([[float(v) for v in q.split(",")] for q in line.split("|")[-1].split()]).buffer(0) for line in (ROOT / TOWN).read_text().splitlines()
                              if line.startswith("building |") and "| os " not in line])
    small = set()
    for n, g in enumerate(footprints()):
        c = g.centroid
        if g.area < 8 or c.y > 2860 or not envelope.contains(c) or works.contains(c) or g.buffer(-0.8).is_empty or town.intersection(g).area > 0.3 * g.area:
            continue
        if 4 * np.pi * g.area / g.length ** 2 > 0.88 and g.area < 60:
            continue  # round: crane beds and turntables
        near = tree.query(g, predicate="intersects")
        if len(near) and shapely.union_all([known[i] for i in near]).intersection(g).area > 0.25 * g.area or tracks.intersection(g).area > 0.1 * g.area:
            continue
        g = g.difference(shapely.union_all([known[i] for i in near]).buffer(0.05)) if len(near) else g
        shapes.append((f"os-small-{n}", "Dock building", g))
        small.add(f"os-small-{n}")
    buildings = []
    split = 2430  # west of this, the Royal Victoria Dock

    def building(key, name, g, turn, eaves, storeys, bays, rise, base, **more):
        ring = shapely.get_coordinates(g.exterior)[:-1]
        centre = np.array([g.centroid.x, g.centroid.y])
        rel = ring - centre
        u, v = rel @ [np.cos(turn), np.sin(turn)], rel @ [-np.sin(turn), np.cos(turn)]
        buildings.append({
            "id": key, "name": name, "siteId": "royal-docks", "footprint": np.round(ring, 3).tolist(),
            "x": round(float(centre[0]), 3), "z": round(float(centre[1]), 3), "rotation": round(float(np.degrees(turn)), 4),
            "localBounds": [[float(u.min()), float(v.min())], [float(u.max()), float(v.max())]],
            "height": eaves, "storeys": storeys, "roof": "gable", "roofBays": bays, "roofAxis": "x", "roofRise": round(rise, 2),
            "roofMaterial": "slate", "material": "brick", "landscapeLift": round(base - 0.1, 3), "baseHeight": 0.12, **more})

    # The mill of 1905, on the plan of 1914; the sheds that stood there in 1893 give way to it.
    scene = lambda points: [[e - E0, N0 - n] for e, n in points]
    parts_of_mill = [(b, Polygon(scene(b["footprintBNG"]))) for b in mill["buildings"]]
    mill_ground = shapely.union_all([g for _, g in parts_of_mill])
    mill_base = level_of(18.5)
    for b, g in parts_of_mill:
        c = shapely.get_coordinates(g.exterior)
        d = c[1] - c[0] if np.hypot(*(c[1] - c[0])) > np.hypot(*(c[2] - c[1])) else c[2] - c[1]
        if b["id"].endswith("main"):
            d = c[1] - c[0]
        building(b["id"], b["name"], g.difference(water.buffer(0.2)), float(np.arctan2(d[1], d[0])), b["height"], b["storeys"],
                 b.get("bays", 1), 0.05 if b.get("flat") else b["rise"], mill_base, **({"finish": b["finish"]} if "finish" in b else {}))
    replaced = 0
    for key, name, g in shapes:
        if g.intersection(mill_ground.buffer(8).buffer(-6)).area > 0.12 * g.area:
            replaced += 1
            continue
        g = shapely.simplify(max(shapely.get_parts(g), key=lambda q: q.area), 0.4)
        g = g.difference(water.buffer(0.3))
        if g.is_empty or not envelope.contains(g.centroid):
            continue
        g = max(shapely.get_parts(g), key=lambda q: q.area)
        frame = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
        sides = [(np.hypot(*(frame[i + 1] - frame[i])), frame[i + 1] - frame[i]) for i in range(2)]
        long, short = sorted(sides, key=lambda s: -s[0])
        large = g.area > 700
        if (g.area < 8 or short[0] < 1.6) if key in small else (g.area < 45 or short[0] < 3):
            continue
        centre = np.array([g.centroid.x, g.centroid.y])
        turn = np.arctan2(long[1][1], long[1][0])
        if key in ROOF_LINES:
            turn = np.radians(ROOF_LINES[key])
            across = shapely.get_coordinates(g) @ [-np.sin(turn), np.cos(turn)]
            short = (float(np.ptp(across)),)
        western = centre[0] < split
        storeys = (2 if western else 1) if large else 1
        eaves = (8.6 if western else 6.8) if large else 3.6 if g.area > 30 else 2.8
        bays = max(1, round(short[0] / 13)) if large else 1
        base = float(height(shapely.get_coordinates(g.exterior)).max())
        building(key, name, g, float(turn), eaves, storeys, bays, min(3.2, short[0] / bays * 0.24), base,
                 **({"roofMaterial": "iron"} if large and not western else {}))
    # Cranes at the printed symbols. The plan gives a place; the form is a type: hydraulic jib cranes on the quays.
    crane_form = {"baseSize": 2.6, "baseHeight": 0.9, "postHeight": 6.2, "postRadius": 0.34,
                  "jibFoot": 1.2, "jibReach": 9.5, "jibTipHeight": 10.5, "jibRadius": 0.2, "tieRadius": 0.06, "winchSize": [1.8, 1.9, 1.7], "hookDrop": 4.5}
    cranes = []
    for c in lines["crane"]:
        x, z = scene([c["coordinates"]])[0]
        if works.contains(Point(x, z)):
            continue  # drawn with the wharf it stands on
        cranes.append({"id": c["id"], "x": round(x, 2), "z": round(z, 2), "ground": round(float(height(np.array([[x, z]]))[0]), 3), "headingDegrees": c["headingDegrees"]})
    # The coal depot. The plan gives the stages, tracks and yard; the heaps, wagons, cranes and moored ships are illustrative.
    stage = {p["id"]: g for p, g in parts["stage"]}
    def berths(name, outward):
        """The middle of a stage, the way it runs (southward) and the side its ships lie on."""
        c = shapely.get_coordinates(shapely.minimum_rotated_rectangle(stage[name]))
        long = max((c[1] - c[0], c[2] - c[1]), key=lambda d: np.hypot(*d))
        long = long / np.hypot(*long) * (1 if long[1] > 0 else -1)
        middle = np.array([stage[name].centroid.x, stage[name].centroid.y])
        return middle, long, np.array([long[1], -long[0]]) * outward

    middle, axis, side = berths("coal-stage-east", 1)
    top = level_of(18.5)
    for n, along in enumerate((-13, 13)):
        q = middle + axis * along
        cranes.append({"id": f"coal-stage-crane-{n}", "x": round(q[0], 2), "z": round(q[1], 2), "ground": round(top, 3), "headingDegrees": round(float(np.degrees(np.arctan2(side[1], side[0]))), 1)})
    vessel = lambda i, form, q, way, seed: {"id": i, "form": form, "label": i.replace("-", " "), "x": round(float(q[0]), 2), "z": round(float(q[1]), 2), "heading": round(float(np.degrees(np.arctan2(way[0], way[1]))), 2), "water": "dock", "laden": True, "seed": seed,
                                            "positionEvidence": "Illustrative berth beside a mapped coal stage."}
    vessels = [vessel("dock-collier", "steam-collier", middle + side * 8.4, axis, 1601)]
    westward, waxis, wside = berths("coal-stage-west", -1)
    vessels += [vessel(f"dock-lighter-{n}", "thames-lighter", westward + waxis * (26 * n - 13) + wside * 6, waxis, 1610 + n) for n in range(2)]
    depot = np.array(scene([[E0 + 1447, N0 - 2690]]))[0]
    heaps, wagons = [], []
    for n in range(6):
        heaps.append([round(float(v), 2) for v in (*(depot + axis * (n * 13 - 14) + side * (1.5 if n % 2 else -4.5)), 4.4 + n % 3 * 0.7, 2.3 + n % 2 * 0.8)])
    inputs.append(south_railways.PATH)
    for t in south_railways.read(ROOT)[0]:
        if t["name"] in ("Coal depot, 0", "Coal depot, 1", "Coal depot, 3"):
            track = t["line"]
            for n in range(9):
                q, r = track.interpolate(8 + n * 7.0), track.interpolate(8.5 + n * 7.0)
                if (n * 5 + len(wagons)) % 7 == 0 or not raised.contains(q):
                    continue
                wagons.append([round(q.x, 2), round(q.y, 2), round(float(np.degrees(np.arctan2(r.y - q.y, r.x - q.x))), 1)])

    total = {k: polygons(thames[k]).difference(envelope) for k in ("replacementBaseGround", "replacementRegionalGround", "regionalWaterGround")}
    seen = lambda i, n, position, target: {"id": i, "name": n, "position": position, "target": target, "fov": 60}
    result = {
        "schemaVersion": 1, "epoch": "1900", "origin": {"easting": E0, "northing": N0}, "crs": "EPSG:27700",
        "axes": "x east; z south; metres relative to origin", "verticalReference": thames["verticalReference"],
        "inputHashes": {p: sha(p) for p in dict.fromkeys(inputs)},
        "positionFile": "royal-docks.f32", "indexFile": "royal-docks.u32.bin", "sedimentFile": "royal-docks.silt", "vertices": len(vertex), "triangles": len(index),
        "bounds": list(envelope.bounds), "envelope": rings(envelope), "waterPolygons": rings(water), "waterLevel": round(surface, 3),
        "waterAreaM2": water.area, "walls": walls, "wallFoot": round(thames["tideLow"] - 0.4, 3), "groundCuts": cuts,
        "replacementBaseGround": rings(total["replacementBaseGround"]), "replacementRegionalGround": rings(total["replacementRegionalGround"]),
        "regionalWaterGround": rings(total["regionalWaterGround"]), "dryDocks": pits, "dryDockFloor": round(level_of(18.2) - 7.6, 3), "estates": [{"level": round(l, 3), "rings": rings(g)} for l, g in estates],
        "stages": [rings(g)[0][0] for _, g in parts["stage"]], "gates": [scene(p["coordinates"]) for p in lines["gate"]],
        "cranes": cranes, "craneForm": crane_form, "coalDepot": {"heaps": heaps, "wagons": wagons, "vessels": vessels},
        "paving": segments(np.flatnonzero(paving)), "entrancePolygons": rings(entrance), "tideLow": thames["tideLow"],
        "sites": [{"id": "royal-docks", "name": "Royal Docks"}], "buildings": buildings, "structures": [], "holders": [], "leastWall": 0.05,
        "mill": {"front": np.round(scene(mill["frontBNG"]), 3).tolist(), "base": round(mill_base, 3), "chimney": np.round(scene([mill["chimneyBNG"]])[0], 3).tolist(),
                 "dateNote": mill["dateNote"], "replacedBuildings": replaced, **mill["details"]},
        "views": [
            seen("royal-victoria-dock", "Royal Victoria Dock", [1180, 190, 3010], [1900, 0, 2580]),
            seen("millennium-mills", "Millennium Mills (built 1905)", [2260, 75, 2560], [2160, 14, 2770]),
            seen("premier-mills", "Premier Mills (built 1904)", [2345, 60, 2600], [2250, 10, 2790]),
            seen("coal-depot", "Coal depot, Royal Victoria Dock", [1545, 48, 2790], [1462, 3, 2700]),
            seen("victoria-graving-dock", "Victoria Graving Dock", [1960, 120, 3160], [2230, 0, 2930]),
            seen("royal-albert-dock", "Royal Albert Dock", [2480, 170, 2830], [3300, 0, 2570]),
            seen("albert-dock-basin", "Royal Albert Dock — Gallions Reach entrance", [5620, 210, 3000], [5080, 0, 2700])],
        "limitations": [
            "Water stands at Trinity High Water, 12.5 ft above Ordnance Datum Liverpool: an estimate of the level held in the docks.",
            "Quay heights are medians of the OS spot heights; the edge of the raised estate is simplified and its slope is an estimate.",
            "Building outlines are mapped; heights, storeys, roofs and materials are explicit estimates by type.",
            "Millennium Mills was built in 1905 and is shown out of time by the author's decision, on the plan of 1914; its heights are scaled from a photograph.",
            "Crane positions come from the printed plan; their form is a type. Coal heaps, wagons and moored ships are illustrative.",
            "The flood model does not cover the docks."]}
    (OUT / "royal-docks.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print(f"docks: {water.area / 1e4:.1f} ha water at {surface:.2f}, {len(index)} triangles, {len(buildings)} buildings")
    print({k: (v["removedTriangles"], v["edgeVertices"]) for k, v in cuts.items()}, "quays", [round(l, 2) for l, _ in estates])
    check()


def check():
    d = json.loads((OUT / "royal-docks.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild the docks"
    p = np.fromfile(OUT / d["positionFile"], "<f4").reshape(-1, 3)
    t = p[np.fromfile(OUT / d["indexFile"], "<u4").reshape(-1, 3)].astype(float)
    assert len(p) == d["vertices"] and len(t) == d["triangles"] and np.isfinite(p).all()
    assert (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1] > 0).all(), "ground must face up"
    water, envelope = polygons(d["waterPolygons"]), polygons(d["envelope"])
    assert abs(shapely.union_all(shapely.polygons(t[:, :, [0, 2]])).area + water.area + polygons(d["entrancePolygons"]).area + polygons(d["dryDocks"]).area - envelope.area) < 80, "holes in the quays"
    assert 60e4 < water.area < 90e4 and shapely.get_num_geometries(water) <= 4
    assert not water.intersects(box(2600, 2700, 4700, 3100)), "King George V Dock was not built until 1921"
    for wall in d["walls"]:
        assert min(q[2] for q in wall) > d["waterLevel"] + 0.5, "a quay lies below its water"
    for b in d["buildings"]:
        assert Polygon(b["footprint"]).intersection(water).area < 1, b["id"]
    print("docks: quays, water and buildings ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
