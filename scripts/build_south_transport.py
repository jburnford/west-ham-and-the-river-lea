"""Build the streets and railways of Canning Town, Custom House and Silvertown.

Laid over whatever ground is drawn: run after build_thames_barking.py, build_royal_docks.py,
build_thames_ironworks.py and build_victoria_wharves.py, and again after any new ground. Sources: data/maps/south-streets-1893.geojson (scripts/trace_south_streets.py), south-railways-1893.txt, the
bridge decks in south-transport-1893.geojson and the building footprints of 1891-96, laid out as plots for later houses.
"""
import argparse
import json

import numpy as np
import shapely
from scipy.spatial import Delaunay
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import substring
from shapely.strtree import STRtree

import south_railways
from trace_south_streets import FOOTPRINTS, footprints, street_polygon
from build_royal_docks import E0, N0, OUT, ROOT, level_of, polygons, sha
from build_canning_town import DISTRICTS, outlines
from build_silvertown_town import DISTRICT
from yard_layer import YARDS, Ground, Inputs, sampler

SPACING = 3.4  # metres between parallel tracks
GRADE = 1 / 26  # how steeply a railway climbs to a bridge or a quay: estimate
ROAD_GRADE = 1 / 17  # roads: from 20 ft at the station to about 10 ft at Burnham Street on the plan
BED = 2.1  # half the width of one track's ballast
BANK = 1.7  # sides of road and railway banks, metres out for each metre of height
UNDER = ("barking-road-railway", "manor-road-railway")  # road bridges with a railway below
CROSSINGS = "data/maps/level-crossings-1893.txt"


def build():
    inputs = Inputs()
    read = inputs.json
    data = lambda name: "docs/data/" + name
    streets, lines = read("data/maps/south-streets-1893.geojson"), read("data/maps/south-transport-1893.geojson")
    borough_file = read("data/maps/west-ham-1911.geojson")
    ground = Ground(inputs, YARDS, east=True)
    thames, docks = ground.thames, ground.docks
    local = lambda g: shapely.transform(g, lambda p: np.column_stack([p[:, 0] - E0, N0 - p[:, 1]]))
    borough = local(shape(borough_file["features"][0]["geometry"])).buffer(0)

    # The ground as drawn, layer upon layer.
    everything = ground.everything()
    area = box(-300, 580, 5400, 3560)
    lo, hi = everything[:, :, [0, 2]].min(1), everything[:, :, [0, 2]].max(1)
    everything = everything[(hi[:, 0] > -300) & (lo[:, 0] < 5400) & (hi[:, 1] > 560) & (lo[:, 1] < 3560)]
    flat = everything[:, :, [0, 2]]
    size = np.abs(np.cross(flat[:, 1] - flat[:, 0], flat[:, 2] - flat[:, 0]))
    everything = everything[size > 1e-4]
    tree = STRtree(shapely.polygons(everything[:, :, [0, 2]]))
    a = everything
    e1, e2 = a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]
    det = e1[:, 0] * e2[:, 2] - e1[:, 2] * e2[:, 0]

    def old_level(xz):
        xz = np.asarray(xz, float)
        y = np.full(len(xz), -np.inf)
        n, t = tree.query(shapely.points(xz), predicate="intersects")
        d = xz[n] - a[t][:, 0][:, [0, 2]]
        u = (d[:, 0] * e2[t, 2] - d[:, 1] * e2[t, 0]) / det[t]
        v = (e1[t, 0] * d[:, 1] - e1[t, 2] * d[:, 0]) / det[t]
        np.maximum.at(y, n, a[t, 0, 1] + u * e1[t, 1] + v * e2[t, 1])
        return np.where(np.isfinite(y), y, -0.1)  # the plain ground beyond the modelled landscape

    decks = [(level_of(f["properties"]["value_ft"]), local(shape(f["geometry"]))) for f in lines["features"] if f["properties"]["kind"] == "deck"]
    quays = [(e["level"], polygons(e["rings"])) for e in docks["estates"]]

    def climb(xz, places, grade=GRADE):
        points, y = shapely.points(np.asarray(xz, float)), np.full(len(xz), -np.inf)
        for level, g in places:
            y = np.maximum(y, level + 0.02 - shapely.distance(points, g) * grade)
        return y

    estate = shapely.union_all([q for _, q in quays])
    iron_bridge = local(shape(next(f for f in lines["features"] if f["properties"]["id"] == "iron-bridge")["geometry"])).buffer(110)
    made = shapely.union_all([polygons(yard["envelope"]) for yard in ground.yards])
    water = shapely.union_all([polygons(docks["waterPolygons"]), polygons(docks["dryDocks"]), polygons(thames["waterPolygons"]), made])
    crossing = shapely.union_all([g.buffer(3) for _, g in decks])
    # The road down from the Iron Bridge to Poplar lies on the London bank's ground, but climbs with the bridge.
    crossing = crossing.union(shapely.union_all([local(shape(f["geometry"])).buffer(12) for f in streets["features"] if f["properties"]["name"] == "Barking Road, bridge"]))
    # Each track on its own line, then its ballast.
    inputs.paths.append(south_railways.PATH)
    routes, fences = south_railways.read(ROOT)
    tracks = []
    for t in routes:
        for n in range(t["tracks"]):
            o = (n - (t["tracks"] - 1) / 2) * SPACING
            tracks.append((t, t["line"] if abs(o) < 0.01 else t["line"].offset_curve(o)))
    whole = shapely.union_all([t.buffer(BED, cap_style="flat", quad_segs=2) for _, t in tracks]).buffer(0.4).buffer(-0.4)

    # Every street is a strip along its centreline, with rounded kerbs where streets meet.
    way = [(f["properties"], street_polygon(shapely.get_coordinates(local(shape(f["geometry"]))), f["properties"]["widths"])) for f in streets["features"]]
    plain = shapely.union_all([g for p, g in way if not p["climb"]]).difference(estate.difference(crossing))
    road = plain.union(shapely.union_all([g for p, g in way if p["climb"]])).difference(water.difference(crossing))
    road = road.buffer(2.5, quad_segs=3).buffer(-2.5, quad_segs=3)
    # A street stops at the railway fence.
    for name, fence in fences:
        sides = [fence.buffer(w, single_sided=True, join_style="mitre") for w in (9, -9)]
        road = road.difference(max(sides, key=lambda g: g.intersection(whole).area))
    road = road.union(shapely.union_all([g for p, g in way if p["crosses"]]).difference(estate.union(water)))
    road = road.intersection(borough.buffer(4).union(iron_bridge)).intersection(area)
    road = shapely.simplify(road, 0.12).buffer(0)
    road = shapely.union_all([g for g in shapely.get_parts(road) if g.area > 90])

    climbing = shapely.union_all([t.buffer(3) for p, t in tracks if p["climb"]])
    # Only the roads that really go up to a bridge or the quays climb.
    ways = shapely.union_all([g.buffer(3) for p, g in way if p["climb"]])
    uphill = shapely.union_all([g.buffer(125) for _, g in decks]).intersection(ways)

    # Barking Road and Prince Regent's Lane pass over the Northern Outfall Sewer.
    infra, rails = read(data("infrastructure.json")), read(data("borough-railways.json"))
    dropped = set(rails["sewer"]["drop"])
    bank = np.concatenate([np.array([t for i, t in enumerate(infra["sewerBanks"]) if i not in dropped], float), np.array(rails["sewer"]["add"], float).reshape(-1, 3, 3)])
    bank = bank[bank[:, :, 2].max(1) > 560]
    sewer_top, sewer = sampler(bank), shapely.union_all(shapely.polygons(bank[:, :, [0, 2]]), grid_size=0.001)
    over_sewer = shapely.union_all([g for p, g in way if g.intersection(sewer).area > 60]).buffer(3)
    crest = shapely.get_coordinates(shapely.segmentize(over_sewer.buffer(-3).intersection(sewer), 3))
    crest = np.column_stack([crest, sewer_top(crest)])
    crest = crest[np.isfinite(crest[:, 2]) & (crest[:, 2] > old_level(crest[:, :2]) + 0.5)]
    shapely.prepare(over_sewer)
    print("over the sewer", [p["name"] for p, g in way if g.intersection(sewer).area > 60], len(crest), round(float(crest[:, 2].max()), 2))

    names = [f["properties"]["id"] for f in lines["features"] if f["properties"]["kind"] == "deck"]
    by_rail = [d for d, n in zip(decks, names) if n in ("lock-swing-bridge", "connaught-swing-bridge")]
    under = shapely.union_all([decks[names.index(n)][1] for n in UNDER])
    # Rails cross a street, or run along it, level with its surface; under the Barking Road they keep their own bed.
    level = road.difference(under)
    bed = whole.difference(water.difference(crossing)).difference(level).buffer(-0.02).buffer(0.02)
    bed = shapely.union_all([g for g in shapely.get_parts(shapely.simplify(bed, 0.1).buffer(0)) if g.area > 3])

    def meet(xz, y, side, grade):
        """At a level crossing road and railway stand at one level, and each runs to it at its own gradient."""
        xz = np.asarray(xz, float)
        low = None
        for c in crossings:
            on = shapely.contains_xy(c[side], *xz.T)
            if on.any():
                low = old_level(xz) if low is None else low
                reach = np.maximum(0, shapely.distance(c["place"], shapely.points(xz[on])) - 1) * grade
                y[on] = np.maximum(low[on], np.clip(y[on], c["level"] - reach, c["level"] + reach))
        return y

    def road_height(xz):
        y = old_level(xz)
        near = shapely.contains_xy(uphill, *np.asarray(xz).T)
        y = np.where(near, np.maximum(y, climb(xz, decks, ROAD_GRADE)), y)
        near = shapely.contains_xy(over_sewer, *np.asarray(xz).T)
        if near.any():
            d = np.hypot(*(np.asarray(xz, float)[near][:, None] - crest[None, :, :2]).transpose(2, 0, 1))
            y[near] = np.maximum(y[near], (crest[None, :, 2] + 0.15 - np.maximum(0, d - 3) / 14).max(1))
        return meet(xz, y, "ways", ROAD_GRADE)

    def rail_height(xz):
        y, points = old_level(xz), np.asarray(xz)
        up = shapely.contains_xy(climbing, *points.T)
        y = np.where(up, np.maximum(y, climb(xz, by_rail + quays)), y)
        y = meet(xz, y, "rails", GRADE)
        on = shapely.contains_xy(level, *points.T)
        return np.where(on, np.where(shapely.contains_xy(flush, *points.T), road_height(points), np.maximum(y, road_height(points))), y)

    # Where a street crosses the rails on the level: the place, and the lines and streets that meet there.
    inputs.paths.append(CROSSINGS)
    crossings, flush, wanted, abbey = [], shapely.Polygon(), [], None
    for line in (ROOT / CROSSINGS).read_text().splitlines():
        if line.strip() and not line.startswith("#"):
            name, at, feet, gates = [v.strip() for v in line.split("|")]
            wanted.append((name, shapely.Point([float(v) for v in at.split(",")]), None if feet == "-" else level_of(float(feet)), gates == "gates"))
    for name, at, height, gates in wanted:
        street = [(shapely.distance(LineString(shapely.get_coordinates(local(shape(f["geometry"])))), at), g, local(shape(f["geometry"]))) for f, (_, g) in zip(streets["features"], way)]
        near, strip, centre = min(street, key=lambda t: t[0])
        if near > 25:  # north of these streets: the railway and the road are already drawn at one level
            abbey = (name, at, height, gates)
            continue
        here = [t for _, t in tracks if t.distance(at) < 16 and t.crosses(strip)]
        assert here, f"no track crosses at {name}"
        place = shapely.union_all([t.buffer(BED + 0.4) for t in here]).intersection(strip.buffer(1.5)).intersection(at.buffer(26))
        if height is None:
            p = shapely.get_coordinates(shapely.segmentize(place, 3))
            height = float(np.median(np.maximum(old_level(p), np.maximum(climb(p, decks, ROAD_GRADE), -9))))
        touching = shapely.union_all([g for _, g, _ in street if g.distance(at) < 14])
        crossings.append({"name": name, "level": height, "place": place, "gates": gates, "rails": shapely.union_all([t.buffer(3) for t in here]).intersection(at.buffer(150)), "ways": touching.buffer(3).intersection(at.buffer(150)),
                          "tracks": here, "strip": strip, "centre": centre, "at": at})
    flush = shapely.union_all([c["place"] for c in crossings])
    print("level crossings", [(c["name"], round(c["level"], 2), len(c["tracks"])) for c in crossings])

    def mesh(g, height, lift, step, name):
        """The surface draped over the ground; where a bank or a step in the ground would show through, it takes more points."""
        x0, z0, x1, z1 = g.bounds
        probes = np.stack(np.meshgrid(np.arange(x0, x1, 2.5), np.arange(z0, z1, 2.5)), -1).reshape(-1, 2)
        shapely.prepare(g)
        probes = probes[shapely.contains_xy(g, *probes.T)]
        want, extra = height(probes) + lift, np.empty((0, 2))
        for turn in range(4):
            out = drape(g, height, lift, step, name, extra)
            v = np.fromfile(OUT / out["positionFile"], "<f4").reshape(-1, 3)
            drawn = sampler(v[np.fromfile(OUT / out["indexFile"], "<u4").reshape(-1, 3)].astype(float))(probes)
            poor = np.isfinite(drawn) & ((want - drawn > lift - 0.06) | (drawn - want > 0.35))
            print(name, "mesh", out["triangles"], "triangles;", int(poor.sum()), "of", len(probes), "places off the ground, most", round(float(np.max(np.where(np.isfinite(drawn), want - drawn, 0))), 2))
            if turn == 3 or not poor.any():
                return out
            extra = np.concatenate([extra, *[probes[poor] + d for d in ((0, 0), (1.2, 0), (-1.2, 0), (0, 1.2), (0, -1.2))]])
            extra = extra[shapely.contains_xy(g, *extra.T)]

    def drape(g, height, lift, step, name, extra):
        nodes = [shapely.get_coordinates(shapely.segmentize(g, step)), extra]
        x0, z0, x1, z1 = g.bounds
        grid = np.stack(np.meshgrid(np.arange(x0, x1, step), np.arange(z0, z1, step)), -1).reshape(-1, 2)
        shapely.prepare(g)
        nodes.append(grid[shapely.contains_xy(g, grid[:, 0], grid[:, 1])])
        nodes = np.unique(np.round(np.concatenate(nodes), 2), axis=0)
        t = nodes[Delaunay(nodes).simplices]
        faces = shapely.polygons(t)
        whole = shapely.contains_properly(g, faces) | shapely.covers(g.buffer(0.02), faces)
        part = ~whole & shapely.intersects(g, faces)
        xz = [t[whole].reshape(-1, 2)]
        for p in shapely.get_parts(shapely.intersection(faces[part], g)):
            for q in shapely.get_parts(p):
                if q.geom_type == "Polygon" and q.area > 0.05:
                    xz += [np.asarray(c.exterior.coords)[:3] for c in shapely.get_parts(shapely.constrained_delaunay_triangles(q))]
        xz = np.round(np.concatenate(xz), 2)
        vertex, index = np.unique(xz, axis=0, return_inverse=True)
        index = index.reshape(-1, 3)
        c = vertex[index]
        turn = (c[:, 1, 0] - c[:, 0, 0]) * (c[:, 2, 1] - c[:, 0, 1]) - (c[:, 1, 1] - c[:, 0, 1]) * (c[:, 2, 0] - c[:, 0, 0])
        index[turn > 0] = index[turn > 0][:, [0, 2, 1]]
        index = index[np.abs(turn) > 0.01]
        y = height(vertex) + lift
        np.column_stack([vertex[:, 0], y, vertex[:, 1]]).astype("<f4").tofile(OUT / f"south-transport.{name}.f32")
        index.ravel().astype("<u4").tofile(OUT / f"south-transport.{name}.u32.bin")
        return {"positionFile": f"south-transport.{name}.f32", "indexFile": f"south-transport.{name}.u32.bin", "vertices": len(vertex), "triangles": len(index)}

    # Unmade earth from front to front: one surface, with no paved footway.
    roadway = road.union(level.intersection(whole.buffer(0.6)))
    surfaces = {"road": mesh(shapely.simplify(roadway, 0.05).buffer(0), road_height, 0.16, 9, "road"),
                "ballast": mesh(bed, rail_height, 0.15, 9, "ballast")}

    # Plots: every building footprint not already modelled or inside a finished yard, cleared of streets, tracks and water, ready for houses.
    inputs.paths.append(str(FOOTPRINTS.relative_to(ROOT)))
    modelled = [shapely.Polygon(b["footprint"]).buffer(0) for name in ("royal-docks", "silvertown-factories", "silvertown-lyle", "silvertown-anglo", "silvertown-walmsley", "factory-buildings")
                for b in read(data(name + ".json"))["buildings"] if len(b.get("footprint", [])) > 2]
    taken = STRtree(modelled)
    clear = level.buffer(0.05).union(whole.buffer(0.3)).union(water)
    shapely.prepare(clear)
    plot, moved, inside = [], [], borough.intersection(box(-300, 1180, 3800, 3560).union(box(500, 600, 3800, 1200)))
    shapely.prepare(inside)
    estate = polygons(docks["envelope"])
    housed = {g.wkb for name, d in DISTRICTS.items() if not d.north for g in outlines(name)}  # Canning Town and Custom House, whose houses stand (build_canning_town.py)
    for g in footprints():
        if g.area < 4 or g.wkb in housed or g.buffer(-0.6).is_empty or not inside.contains(g.centroid) or made.contains(g.centroid) or DISTRICT.contains(g.centroid) or estate.contains(g.centroid):
            continue  # finished yards, the dock estate, and Silvertown, whose houses stand (build_silvertown_town.py)
        near = taken.query(g, predicate="intersects")
        if len(near) and shapely.union_all(np.array(modelled, object)[near]).intersection(g).area > 0.25 * g.area:
            continue
        if clear.intersects(g):
            lost = clear.intersection(g).area
            if lost > max(4, 0.08 * g.area):
                c = g.centroid
                moved.append([round(lost), round(g.area), round(c.x), round(c.y)])
            g = g.difference(clear)
        plot += [q for q in shapely.get_parts(g) if q.geom_type == "Polygon" and q.area > 4]
    blocks = shapely.simplify(shapely.union_all([g.buffer(0.12, join_style="mitre") for g in plot]), 0.3).buffer(0)
    xz = []
    for g in shapely.get_parts(blocks):
        g = shapely.segmentize(g, 14)
        xz += [shapely.get_coordinates(t)[:3] for t in shapely.get_parts(shapely.constrained_delaunay_triangles(g)) if t.area > 0.02]
    vertex, index = np.unique(np.round(np.concatenate(xz), 2), axis=0, return_inverse=True)
    index = index.reshape(-1, 3)
    c = vertex[index]
    turn = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])
    index[turn > 0] = index[turn > 0][:, [0, 2, 1]]
    index = index[np.abs(turn) > 0.02]
    np.column_stack([vertex[:, 0], old_level(vertex) + 0.2, vertex[:, 1]]).astype("<f4").tofile(OUT / "south-transport.plots.f32")
    index.ravel().astype("<u4").tofile(OUT / "south-transport.plots.u32.bin")
    surfaces["plots"] = {"positionFile": "south-transport.plots.f32", "indexFile": "south-transport.plots.u32.bin", "vertices": len(vertex), "triangles": len(index)}
    plots = {"buildings": len(plot), "areaM2": round(sum(g.area for g in plot)), "conflicts": sorted(moved, reverse=True)}
    print("plots", plots["buildings"], "conflicts", len(moved), plots["conflicts"][:60])

    # Banks under whatever stands above the ground: earth sloping to the old surface, a wall where there is no room, a girder on a bridge.
    over = shapely.union_all([g for _, g in decks])
    stand = shapely.STRtree([g for g in footprints() if g.area > 4] + [g for g in shapely.get_parts(shapely.union_all([road, bed, water])) if g.area > 1])
    solids = {"earth": [], "girder": [], "brick": []}

    def quad(kind, a, b, c, d):
        solids[kind] += [a, b, c, a, c, d]

    for g, height, lift, clear in [(road, road_height, 0.16, bed.buffer(1)), (bed, rail_height, 0.15, level)]:
        for p in shapely.get_parts(g):
            for r in [shapely.geometry.polygon.orient(p).exterior, *shapely.geometry.polygon.orient(p).interiors]:
                c = shapely.get_coordinates(shapely.segmentize(r, 8))
                step = np.diff(c, axis=0)
                out = np.column_stack([step[:, 1], -step[:, 0]]) / np.maximum(np.hypot(*step.T), 1e-6)[:, None]  # to the right of an anticlockwise ring: outward
                corner = out + np.roll(out, 1, axis=0)
                corner = np.vstack([corner, corner[:1]]) / np.maximum(np.hypot(*np.vstack([corner, corner[:1]]).T), 0.6)[:, None]
                top, base = height(c) + lift, old_level(c)
                high = np.maximum(0, top - base)
                if high.max() < 0.35:
                    continue
                want = np.where(high > 0.3, high * BANK, 0)
                rays = shapely.linestrings(np.stack([c + corner * 0.4, c + corner * np.maximum(want, 0.5)[:, None]], 1))
                free = want.copy()
                n, k = stand.query(rays, predicate="intersects")
                if len(n):
                    np.minimum.at(free, n, shapely.distance(shapely.points(c[n]), shapely.intersection(rays[n], stand.geometries[k])) - 0.2)
                free = np.clip(np.minimum(free, np.minimum(np.roll(free, 1), np.roll(free, -1)) + 6), 0, want)
                foot = c + corner * free[:, None]
                low = np.minimum(old_level(foot), base) - 0.25
                middle = shapely.points((c[1:] + c[:-1]) / 2)
                bridge = shapely.contains(over, middle)
                skip = shapely.contains(clear, middle) & ~shapely.contains(under, middle)
                for i in np.flatnonzero((high[1:] + high[:-1] > 0.7) & ~skip):
                    near, far = [c[i][0], top[i], c[i][1]], [c[i + 1][0], top[i + 1], c[i + 1][1]]
                    if bridge[i]:
                        quad("girder", [near[0], near[1] - 1.1, near[2]], [far[0], far[1] - 1.1, far[2]], far, near)
                    else:
                        quad("earth", [foot[i][0], low[i], foot[i][1]], [foot[i + 1][0], low[i + 1], foot[i + 1][1]], far, near)
    # A road bridge over the railway: brick where the road meets it, and the underside of its deck.
    for n in UNDER:
        value, g = decks[names.index(n)]
        c = shapely.get_coordinates(shapely.segmentize(g.exterior, 3))
        base = old_level(c) - 0.4
        within = shapely.contains(road.buffer(-1), shapely.points((c[1:] + c[:-1]) / 2))
        for i in np.flatnonzero(within):
            quad("brick", [c[i][0], base[i], c[i][1]], [c[i + 1][0], base[i + 1], c[i + 1][1]], [c[i + 1][0], value - 0.1, c[i + 1][1]], [c[i][0], value - 0.1, c[i][1]])
        for t in shapely.get_parts(shapely.constrained_delaunay_triangles(g.intersection(road))):
            solids["girder"] += [[x, value - 0.9, z] for x, z in np.asarray(t.exterior.coords)[:3]]
    skirts = {k: len(v) for k, v in solids.items()}
    np.asarray(sum(solids.values(), []), "<f4").tofile(OUT / "south-transport.skirts.f32")

    # Each level crossing: boards between and beside the rails, and gates standing across the railway.
    boards = []
    for c in crossings:
        run = [shapely.get_coordinates(q) for t in c["tracks"] for q in shapely.get_parts(t.intersection(c["strip"].buffer(0.8).intersection(c["at"].buffer(24)))) if q.length > 3]
        ends = np.array([[q[0], q[-1]] for q in run])
        along = ends[:, 1] - ends[:, 0]
        along[along @ along[0] < 0] *= -1
        u = along.sum(0) / np.hypot(*along.sum(0))
        v = np.array([-u[1], u[0]])
        s, w = ends.reshape(-1, 2) @ u, ends.reshape(-1, 2) @ v
        corners = [(a * u + b * v).round(2).tolist() for a, b in ((s.min() - 0.6, w.min() - 2.4), (s.max() + 0.6, w.min() - 2.4), (s.max() + 0.6, w.max() + 2.4), (s.min() - 0.6, w.max() + 2.4))]
        boards.append({"name": c["name"], "level": round(c["level"] + 0.16, 3), "gates": corners if c["gates"] else None, "tracks": [np.round(q, 2).tolist() for q in run]})
    if abbey:
        name, at, height, gates = abbey
        rail = next(r for r in infra["railways"] if r["name"].endswith("Woolwich branch"))
        line = LineString([q[:2] for q in rail["route"]])
        m = line.project(at)
        run = [shapely.get_coordinates(substring(line.offset_curve(o), m - 5.4, m + 5.4)) for o in (-1.8, 1.8)]
        u = run[0][-1] - run[0][0]
        u /= np.hypot(*u)
        v, middle = np.array([-u[1], u[0]]), shapely.get_coordinates(line.interpolate(m))[0]
        boards.append({"name": name, "level": round(height, 3), "gates": [(middle + a * u + b * v).round(2).tolist() for a, b in ((-6, -4.6), (6, -4.6), (6, 4.6), (-6, 4.6))] if gates else None, "tracks": [np.round(q, 2).tolist() for q in run]})

    # Rails and sleepers: along, height, heading.
    dry = water.difference(crossing)
    steel, sleepers, length = [], [], 0
    for _, t in tracks:
        for piece in shapely.get_parts(t.difference(dry)):
            if piece.geom_type != "LineString" or piece.length < 6:
                continue
            length += piece.length
            c = shapely.get_coordinates(shapely.segmentize(piece, 7))
            y = rail_height(c) + np.where(shapely.contains_xy(level, *c.T), 0.24, 0.33)
            for i in range(len(c) - 1):
                steel.append([*c[i], y[i], *c[i + 1], y[i + 1]])
            at = np.arange(0.5, piece.length, 1.0)
            q = shapely.get_coordinates(shapely.line_interpolate_point(piece, at))
            q = q[~shapely.contains_xy(level, *q.T)]
            r = shapely.get_coordinates(shapely.line_interpolate_point(piece, np.minimum(shapely.line_locate_point(piece, shapely.points(q)) + 0.4, piece.length)))
            sleepers += np.column_stack([q, rail_height(q) + 0.2, np.arctan2(r[:, 1] - q[:, 1], r[:, 0] - q[:, 0])]).tolist()
    np.asarray(steel, "<f4").tofile(OUT / "south-transport.rails.f32")
    np.asarray(sleepers, "<f4").tofile(OUT / "south-transport.sleepers.f32")
    seen = lambda i, n, position, target: {"id": i, "name": n, "position": position, "target": target, "fov": 60}
    (OUT / "south-transport.json").write_text(json.dumps({
        "schemaVersion": 1, "epoch": "1900", "origin": {"easting": E0, "northing": N0}, "crs": "EPSG:27700", "inputHashes": inputs.hashes(),
        "surfaces": surfaces, "skirts": skirts, "crossings": boards, "plots": plots, "rails": len(steel), "sleepers": len(sleepers), "trackMetres": round(length), "roadAreaM2": round(road.area),
        "roadPolygons": [[np.round(shapely.get_coordinates(r), 1).tolist() for r in [g.exterior, *g.interiors]] for g in shapely.get_parts(shapely.simplify(road, 1))],
        "streets": [{"name": p["name"], "printed": p["printed"], "route": np.round(shapely.get_coordinates(local(shape(f["geometry"]))), 1).tolist()} for f in streets["features"] for p in [f["properties"]]],
        "railRoutes": [{"name": p["name"], "route": np.round(shapely.get_coordinates(t), 1).tolist()} for p, t in ((q, q["line"]) for q in routes)],
        "views": [seen("canning-town", "Canning Town — Barking Road and the station", [330, 130, 1900], [520, 0, 1620]),
                  seen("thames-wharf-sidings", "Thames Wharf — railway sidings", [980, 110, 2760], [880, 0, 2560]),
                  seen("silvertown-streets", "Silvertown — North Woolwich Road", [2560, 120, 3330], [2820, 0, 3060])],
        "limitations": ["Streets are read by eye and fitted between the building footprints of 1891-96; all are drawn as unmade earth, without paved footways, and their gradients are estimates.",
                        "The largest sidings are drawn with fewer tracks than the plan shows. The Connaught Road tunnel, and signals are not modelled.",
                        "Outside Canning Town, Custom House and Silvertown, buildings not modelled yet are marked on the ground by their footprints of 1891-96."]}, separators=(",", ":")) + "\n")
    print({k: v["triangles"] for k, v in surfaces.items()}, "skirts", skirts, "track km", round(length / 1000, 1), "sleepers", len(sleepers), "road ha", round(road.area / 1e4, 1))
    check()


def check():
    d = json.loads((OUT / "south-transport.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild the streets and railways"
    for s in d["surfaces"].values():
        p = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
        t = p[np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)].astype(float)
        assert len(p) == s["vertices"] and np.isfinite(p).all() and p[:, 1].max() < 9 and p[:, 1].min() > -3
        assert (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1] > 0).all(), "surfaces face up"
    assert d["trackMetres"] > 20000 and d["roadAreaM2"] > 300000
    print("streets and railways ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
