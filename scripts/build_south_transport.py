"""Build the streets and railways of Canning Town, Custom House and Silvertown.

Laid over whatever ground is drawn: run after build_thames_barking.py and build_royal_docks.py, and again after any new
ground. Sources: data/maps/south-streets-1893.geojson (scripts/trace_south_streets.py) and south-transport-1893.geojson.
"""
import argparse
import json

import numpy as np
import shapely
from scipy.spatial import Delaunay
from shapely.geometry import LineString, Polygon, box, shape
from shapely.strtree import STRtree

from trace_south_streets import street_polygon
from build_royal_docks import E0, N0, OUT, ROOT, applied, level_of, polygons, sha, upward

SPACING = 3.4  # metres between parallel tracks
GRADE = 1 / 26  # how steeply a railway climbs to a bridge or a quay: estimate
ROAD_GRADE = 1 / 17  # roads: from 20 ft at the station to about 10 ft at Burnham Street on the plan
FOOTWAY = 1.9


def build():
    inputs = []

    def read(path):
        inputs.append(path)
        return json.loads((ROOT / path).read_text())

    def raw(path, dtype="<f4"):
        inputs.append(path)
        return np.fromfile(ROOT / path, dtype)

    data = lambda name: "docs/data/" + name
    streets, lines = read("data/maps/south-streets-1893.geojson"), read("data/maps/south-transport-1893.geojson")
    borough_file = read("data/maps/west-ham-1911.geojson")
    main, system = read(data("main-landscape-1900.json")), read(data("river-system-1900.json"))
    thames, docks = read(data("thames-barking.json")), read(data("royal-docks.json"))
    local = lambda g: shapely.transform(g, lambda p: np.column_stack([p[:, 0] - E0, N0 - p[:, 1]]))
    borough = local(shape(borough_file["features"][0]["geometry"])).buffer(0)

    # The ground as drawn, layer upon layer.
    tri = lambda name: raw(data(name)).reshape(-1, 3, 3)
    indexed = lambda p, i: raw(data(p)).reshape(-1, 3)[raw(data(i), "<u4").reshape(-1, 3)]
    ground = applied(tri(main["files"]["groundMesh"]), thames["groundCuts"]["background"], tri(thames["groundCuts"]["background"]["edgeFile"]))
    ground = applied(ground, docks["groundCuts"]["background"], tri(docks["groundCuts"]["background"]["edgeFile"]))
    shore = applied(indexed(thames["positionFile"], thames["indexFile"]), docks["groundCuts"]["thames"], tri(docks["groundCuts"]["thames"]["edgeFile"]))
    sp = raw(data(system["positionFile"])).reshape(-1, 3).copy()
    sp[:, 1] = raw(data(main["files"]["system"]))
    river = applied(sp[raw(data(system["indexFile"]), "<u4").reshape(-1, 3)], thames["groundCuts"]["system"], tri(thames["groundCuts"]["system"]["edgeFile"]))
    everything = np.concatenate([ground, shore, river, indexed(docks["positionFile"], docks["indexFile"])]).astype(float)
    area = box(-300, 600, 3800, 3560)
    lo, hi = everything[:, :, [0, 2]].min(1), everything[:, :, [0, 2]].max(1)
    everything = everything[(hi[:, 0] > -300) & (lo[:, 0] < 3800) & (hi[:, 1] > 600) & (lo[:, 1] < 3560)]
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
    iron_bridge = local(shape(next(f for f in lines["features"] if f["properties"]["id"] == "iron-bridge")["geometry"])).buffer(75)
    water = shapely.union_all([polygons(docks["waterPolygons"]), polygons(docks["dryDocks"]), polygons(thames["waterPolygons"])])
    crossing = shapely.union_all([g.buffer(3) for _, g in decks])
    # Every street is a strip along its centreline, with rounded kerbs where streets meet.
    way = [(f["properties"], street_polygon(shapely.get_coordinates(local(shape(f["geometry"]))), f["properties"]["widths"])) for f in streets["features"]]
    plain = shapely.union_all([g for p, g in way if not p["climb"]]).difference(estate.difference(crossing))
    road = plain.union(shapely.union_all([g for p, g in way if p["climb"]])).difference(water.difference(crossing))
    road = road.buffer(2.5, quad_segs=3).buffer(-2.5, quad_segs=3)
    road = road.intersection(borough.buffer(4).union(iron_bridge)).intersection(area)
    road = shapely.simplify(road, 0.12).buffer(0)
    road = shapely.union_all([g for g in shapely.get_parts(road) if g.area > 260])

    rails = [(f["properties"], local(shape(f["geometry"]))) for f in lines["features"] if f["properties"]["kind"] == "rail"]
    smooth = lambda l: LineString(np.column_stack([np.convolve(np.pad(c, 6, mode="edge"), np.ones(13) / 13, "valid") if len(c) > 13 else c for c in shapely.get_coordinates(shapely.segmentize(l, 6)).T]))
    tracks = []
    for p, l in rails:
        ends = shapely.get_coordinates(l)[[0, -1]]
        s = smooth(l)
        l = LineString([ends[0], *shapely.get_coordinates(s)[1:-1], ends[1]])
        for n in range(p["tracks"]):
            o = (n - (p["tracks"] - 1) / 2) * SPACING
            tracks.append((p, l if abs(o) < 0.01 else l.offset_curve(o)))
    bed = shapely.union_all([t.buffer(2.1, cap_style="flat", quad_segs=2) for _, t in tracks]).difference(water.difference(crossing))
    bed = shapely.simplify(bed, 0.2).buffer(0)
    climbing = shapely.union_all([t.buffer(3) for p, t in tracks if p.get("ramp")])
    # Only the roads that really go up to a bridge or the quays climb.
    ways = shapely.union_all([g.buffer(3) for p, g in way if p["climb"]])
    uphill = shapely.union_all([g.buffer(125) for _, g in decks]).intersection(ways)

    def road_height(xz):
        y = old_level(xz)
        near = shapely.contains_xy(uphill, *np.asarray(xz).T)
        return np.where(near, np.maximum(y, climb(xz, decks, ROAD_GRADE)), y)

    def rail_height(xz):
        y, points = old_level(xz), np.asarray(xz)
        up = shapely.contains_xy(climbing, *points.T)
        return np.where(up, np.maximum(y, climb(xz, decks[:2] + quays)), y)

    def mesh(g, height, lift, step, name):
        nodes = [shapely.get_coordinates(shapely.segmentize(g, step))]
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

    carriageway = road.buffer(-FOOTWAY, quad_segs=2)
    carriageway = shapely.union_all([g for g in shapely.get_parts(carriageway) if g.area > 40])
    pavement = road.difference(carriageway).difference(bed.buffer(0.5))
    surfaces = {"road": mesh(carriageway.difference(bed.difference(decks[2][1])), road_height, 0.16, 9, "road"),
                "pavement": mesh(shapely.simplify(pavement, 0.1).buffer(0), road_height, 0.25, 9, "pavement"),
                "ballast": mesh(bed, rail_height, 0.15, 9, "ballast")}

    # Banks under whatever stands above the ground.
    skirts = []
    over = shapely.union_all([g for _, g in decks])
    for g, height, lift, clear in [(road, road_height, 0.16, bed.buffer(1)), (bed, rail_height, 0.15, road)]:
        for p in shapely.get_parts(g):
            for r in [p.exterior, *p.interiors]:
                c = shapely.get_coordinates(shapely.segmentize(r, 8))
                top, base = height(c) + lift, old_level(c)
                middle = shapely.points((c[1:] + c[:-1]) / 2)
                bridge = shapely.contains(over, middle)
                for i in np.flatnonzero(((top - base)[1:] + (top - base)[:-1] > 0.7) & ~shapely.contains(clear, middle)):
                    foot = [top[i] - 1.1, top[i + 1] - 1.1] if bridge[i] else [base[i] - 0.3, base[i + 1] - 0.3]
                    skirts.append([*c[i], top[i], foot[0], *c[i + 1], top[i + 1], foot[1], float(bridge[i])])
    np.asarray(skirts, "<f4").tofile(OUT / "south-transport.skirts.f32")

    # Rails and sleepers: along, height, heading.
    dry = water.difference(crossing)
    steel, sleepers, length = [], [], 0
    for p, t in tracks:
        for piece in shapely.get_parts(t.difference(dry)):
            if piece.geom_type != "LineString" or piece.length < 6:
                continue
            length += piece.length
            c = shapely.get_coordinates(shapely.segmentize(piece, 7))
            y = rail_height(c) + 0.33
            for i in range(len(c) - 1):
                steel.append([*c[i], y[i], *c[i + 1], y[i + 1]])
            at = np.arange(0.5, piece.length, 1.0)
            q = shapely.get_coordinates(shapely.line_interpolate_point(piece, at))
            r = shapely.get_coordinates(shapely.line_interpolate_point(piece, np.minimum(at + 0.4, piece.length)))
            sleepers += np.column_stack([q, rail_height(q) + 0.2, np.arctan2(r[:, 1] - q[:, 1], r[:, 0] - q[:, 0])]).tolist()
    np.asarray(steel, "<f4").tofile(OUT / "south-transport.rails.f32")
    np.asarray(sleepers, "<f4").tofile(OUT / "south-transport.sleepers.f32")
    seen = lambda i, n, position, target: {"id": i, "name": n, "position": position, "target": target, "fov": 60}
    (OUT / "south-transport.json").write_text(json.dumps({
        "schemaVersion": 1, "epoch": "1900", "origin": {"easting": E0, "northing": N0}, "crs": "EPSG:27700", "inputHashes": {p: sha(p) for p in dict.fromkeys(inputs)},
        "surfaces": surfaces, "skirts": len(skirts), "rails": len(steel), "sleepers": len(sleepers), "trackMetres": round(length), "roadAreaM2": round(road.area),
        "roadPolygons": [[np.round(shapely.get_coordinates(r), 1).tolist() for r in [g.exterior, *g.interiors]] for g in shapely.get_parts(shapely.simplify(road, 1))],
        "streets": [{"name": p["name"], "printed": p["printed"], "route": np.round(shapely.get_coordinates(local(shape(f["geometry"]))), 1).tolist()} for f in streets["features"] for p in [f["properties"]]],
        "railRoutes": [{"name": p["name"], "route": np.round(shapely.get_coordinates(t), 1).tolist()} for p, t in rails],
        "views": [seen("canning-town", "Canning Town — Barking Road and the station", [330, 130, 1900], [520, 0, 1620]),
                  seen("thames-wharf-sidings", "Thames Wharf — railway sidings", [980, 110, 2760], [880, 0, 2560]),
                  seen("silvertown-streets", "Silvertown — North Woolwich Road", [2560, 120, 3330], [2820, 0, 3060])],
        "limitations": ["Streets are read by eye and fitted between the building footprints of 1891-96; paving, footway width and gradients are estimates.",
                        "The largest sidings are drawn with fewer tracks than the plan shows. The Connaught Road tunnel, stations and signals are not modelled.",
                        "Houses beside these streets are not modelled yet."]}, separators=(",", ":")) + "\n")
    print({k: v["triangles"] for k, v in surfaces.items()}, "skirts", len(skirts), "track km", round(length / 1000, 1), "sleepers", len(sleepers), "road ha", round(road.area / 1e4, 1))
    check()


def check():
    d = json.loads((OUT / "south-transport.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild the streets and railways"
    for s in d["surfaces"].values():
        p = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
        t = p[np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)].astype(float)
        assert len(p) == s["vertices"] and np.isfinite(p).all() and p[:, 1].max() < 6 and p[:, 1].min() > -3
        assert (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1] > 0).all(), "surfaces face up"
    assert d["trackMetres"] > 20000 and d["roadAreaM2"] > 300000
    print("streets and railways ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
