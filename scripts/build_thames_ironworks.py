"""Build the Thames Ironworks at the mouth of Bow Creek: both yards, their quays, slips, dry docks and buildings.

A separate layer, like the Royal Docks (build_royal_docks.py), which must be built first; build_south_transport.py comes
after. It replaces the drawn ground of the two yards and the mud between their quays and the channel. The borough's
flood data do not change. Source: data/maps/thames-ironworks-1900.txt, read from the plans of 1893-96 and 1900.
"""
import argparse
import json

import numpy as np
import shapely
from scipy.spatial import Delaunay
from shapely.geometry import LineString, Point, Polygon, box
from shapely.strtree import STRtree

from build_royal_docks import E0, N0, OUT, ROOT, applied, cut_mesh, level_of, polygons, rings, segments, sha, upward
from trace_south_streets import footprints

REGISTER = "data/maps/thames-ironworks-1900.txt"
NAME = "thames-ironworks"
HIGH = 1.578  # ordinary high water, as data/maps/os-tide-levels.json
LEAST = 2.1  # quays stand at least half a metre above it
FOOT = -2.6  # foot of the quay walls, below low water
SHIP = {"length": 118.0, "beam": 23.0, "depth": 13.4, "keelAtStern": 0.6, "slope": 1 / 26}


def read():
    """The register, line by line: kind and its fields."""
    rows = {}
    for line in (ROOT / REGISTER).read_text().splitlines():
        line = line.split("#")[0].strip()
        if line:
            kind, *rest = [t.strip() for t in line.split("|")]
            rows.setdefault(kind, []).append(rest)
    return rows


points = lambda t: [[float(v) for v in q.split(",")] for q in t.split()]
largest = lambda g: max((q for q in shapely.get_parts(g) if q.geom_type == "Polygon"), key=lambda q: q.area, default=Polygon())


def build():
    inputs = [REGISTER]

    def load(path):
        inputs.append(path)
        return json.loads((ROOT / path).read_text())

    def raw(path, dtype="<f4"):
        inputs.append(path)
        return np.fromfile(ROOT / path, dtype)

    data = lambda name: "docs/data/" + name
    tri = lambda name: raw(data(name)).reshape(-1, 3, 3)
    register = read()
    main, system = load(data("main-landscape-1900.json")), load(data("river-system-1900.json"))
    thames, docks = load(data("thames-barking.json")), load(data("royal-docks.json"))

    # The ground as drawn up to this layer.
    ground = applied(tri(main["files"]["groundMesh"]), thames["groundCuts"]["background"], tri(thames["groundCuts"]["background"]["edgeFile"]))
    ground = applied(ground, docks["groundCuts"]["background"], tri(docks["groundCuts"]["background"]["edgeFile"]))
    shore = raw(data(thames["positionFile"])).reshape(-1, 3)[raw(data(thames["indexFile"]), "<u4").reshape(-1, 3)]
    keep = lambda tris, cut: applied(tris, cut, np.empty((0, 3, 3), "<f4"))
    shore = keep(shore, docks["groundCuts"]["thames"])
    sp = raw(data(system["positionFile"])).reshape(-1, 3).copy()
    sp[:, 1] = raw(data(main["files"]["system"]))
    river = keep(sp[raw(data(system["indexFile"]), "<u4").reshape(-1, 3)], thames["groundCuts"]["system"])
    seam = tri(thames["groundCuts"]["system"]["edgeFile"])

    land = {name: Polygon(points(ring)).buffer(0) for name, ring in register["land"]}
    beach = shapely.union_all([Polygon(points(ring)).buffer(0) for _, ring in register["beach"]])
    dry = {name: (float(depth), Polygon(points(ring)).buffer(0)) for name, depth, ring in register["drydock"]}
    for g in land.values():
        assert g.is_valid and g.geom_type == "Polygon"
    yards = shapely.union_all(list(land.values()))
    # The water already drawn, and the strip of mud and old bank between it and the mapped quays.
    drawn = shapely.union_all([polygons(thames["waterPolygons"]), polygons(thames["remainingSystemTidalPolygons"])])
    inside = drawn.buffer(-4).buffer(-3).buffer(3)
    strip = shapely.union_all([box(395, 1980, 735, 2694), box(427, 2330, 640, 2600)]).difference(box(300, 2330, 427, 2700))
    strip = strip.difference(inside).difference(yards)
    east_side = land["east"].union(land["west"])
    fence = LineString([(546.5, 1980), (556, 1980), (561, 1944), (598, 1936), (617.5, 1986.5), (664.3, 2103), (724.4, 2229.8), (766.8, 2328), (799.5, 2397), (806, 2470), (803, 2563.3), (741, 2674), (725.9, 2693.8)])
    mud = [p for p in shapely.get_parts(strip) if p.geom_type == "Polygon" and p.area > 20 and p.distance(east_side) < 0.5 and p.distance(inside) < 0.5
           and p.intersection(fence.buffer(6)).area < 0.4 * p.area]
    mud = shapely.union_all(mud)
    # Leave the made ground beyond Orchard Place and the land north of the works alone.
    envelope = shapely.union_all([yards, beach, mud]).buffer(0.3).buffer(-0.3)
    envelope = shapely.union_all([p for p in shapely.get_parts(envelope) if p.area > 500])
    holes = shapely.union_all([Polygon(r) for p in shapely.get_parts(envelope) for r in p.interiors if Polygon(r).area < 60])
    envelope = envelope.union(holes).simplify(0.05).buffer(0)
    pits = shapely.union_all([g for _, g in dry.values()])
    firm = yards.difference(pits).difference(beach)
    bed = envelope.difference(yards).union(beach).difference(pits).intersection(envelope)

    bed = shapely.union_all([p for p in shapely.get_parts(bed.buffer(-0.2).buffer(0.2, join_style="mitre")) if p.area > 30]).intersection(envelope)
    envelope = yards.union(bed).buffer(0)

    old = np.concatenate([ground, shore, river, seam]).astype(float)
    x0, z0, x1, z1 = envelope.buffer(3).bounds
    lo, hi = old[:, :, [0, 2]].min(1), old[:, :, [0, 2]].max(1)
    old = old[(hi[:, 0] >= x0) & (lo[:, 0] <= x1) & (hi[:, 1] >= z0) & (lo[:, 1] <= z1)]
    flat = old[:, :, [0, 2]]
    old = old[np.abs(np.cross(flat[:, 1] - flat[:, 0], flat[:, 2] - flat[:, 0])) > 1e-4]
    tree = STRtree(shapely.polygons(old[:, :, [0, 2]]))

    def old_level(xz):
        y = np.full(len(xz), -np.inf)
        for n, t in tree.query(shapely.points(xz), predicate="intersects").T:
            a = old[t]
            y[n] = max(y[n], np.linalg.solve(np.column_stack([a[:, 0], a[:, 2], np.ones(3)]), a[:, 1]) @ [*xz[n], 1])
        return np.where(np.isfinite(y), y, -0.1)

    marks = np.array([[*points(at)[0], level_of(float(feet))] for at, feet in register["height"]])

    def yard_level(xz):
        """Between the printed heights, each counting by how near it is."""
        xz = np.asarray(xz, float).reshape(-1, 2)
        w = 1 / (np.hypot(xz[:, None, 0] - marks[:, 0], xz[:, None, 1] - marks[:, 1]) ** 2 + 60)
        return np.maximum((w * marks[:, 2]).sum(1) / w.sum(1), LEAST)

    wall_line = firm.boundary
    rim = envelope.boundary.difference(yards.buffer(0.5))

    def bed_level(xz):
        """Mud from the foot of the walls down to the channel, and the shelving heads of the slips."""
        p = shapely.points(xz)
        to_wall, to_channel = shapely.distance(p, wall_line), shapely.distance(p, rim)
        t = to_channel / np.maximum(to_channel + to_wall, 0.01)
        y = -1.9 + 1.4 * np.minimum(t, 1) * np.minimum(1, (to_channel + to_wall) / 18)
        shelf = yard_level(xz) - to_wall / 2.6
        y = np.where(shapely.distance(p, beach) < 0.05, np.maximum(np.minimum(shelf, 9), y), y)
        return np.where(to_channel < 0.35, old_level(xz), y)

    def mesh(area, level, step, stem):
        nodes = [shapely.get_coordinates(shapely.segmentize(shapely.simplify(area, 0.02), step))]
        a0, b0, a1, b1 = area.bounds
        grid = np.stack(np.meshgrid(np.arange(a0, a1, step), np.arange(b0, b1, step)), -1).reshape(-1, 2)
        shapely.prepare(area)
        nodes.append(grid[shapely.contains_xy(area.buffer(-step * 0.3), grid[:, 0], grid[:, 1])])
        nodes = np.unique(np.round(np.concatenate(nodes), 3), axis=0)
        faces = shapely.polygons(nodes[Delaunay(nodes).simplices])
        xz = []
        for p in shapely.get_parts(shapely.intersection(faces[shapely.intersects(faces, area)], area)):
            for q in shapely.get_parts(p):
                if q.geom_type == "Polygon" and q.area > 1e-3:
                    xz += [upward(t.exterior.coords) for t in shapely.get_parts(shapely.constrained_delaunay_triangles(q))]
        vertex, index = np.unique(np.round(np.concatenate(xz), 3), axis=0, return_inverse=True)
        index = index.reshape(-1, 3)
        c = vertex.astype("<f4")[index].astype(float)
        a, b = c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]
        index = index[a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] < -2e-3]
        np.column_stack([vertex[:, 0], level(vertex), vertex[:, 1]]).astype("<f4").tofile(OUT / f"{NAME}.{stem}.f32")
        index.ravel().astype("<u4").tofile(OUT / f"{NAME}.{stem}.u32.bin")
        return {"positionFile": f"{NAME}.{stem}.f32", "indexFile": f"{NAME}.{stem}.u32.bin", "vertices": len(vertex), "triangles": len(index)}

    surfaces = {"yard": mesh(firm, yard_level, 14, "yard"), "bed": mesh(bed, bed_level, 5, "bed")}
    cuts = {name: cut_mesh(name, tris, envelope, NAME) for name, tris in (("background", ground), ("thames", shore), ("system", river), ("seam", seam))}
    first = system["bankSections"]["materialGroups"][0]
    assert all(3 * (s + n) <= first["count"] - 3 * thames["groundCuts"]["system"]["removedTriangles"] for s, n in cuts["system"]["dropTriangleRanges"]), "the cut leaves the ground group"
    # New water: everything in the layer that is not yard and not already under the drawn water.
    water = bed.difference(drawn).buffer(-0.05).buffer(0.05)
    water = shapely.union_all([p for p in shapely.get_parts(water) if p.geom_type == "Polygon" and p.area > 2])

    # Walls: quays down to below low water, and retaining walls down to the marsh on the landward side.
    walls = []
    wet = bed.buffer(0.4)
    for p in shapely.get_parts(yards):
        for r in [p.exterior, *p.interiors]:
            c = shapely.get_coordinates(shapely.segmentize(r, 12))
            middle, top, below = shapely.points((c[1:] + c[:-1]) / 2), yard_level(c), old_level(c)
            quay, shelving = shapely.distance(middle, wet) < 0.3, shapely.distance(middle, beach) < 0.3
            for i in np.flatnonzero(~shelving):
                foot = FOOT if quay[i] or shapely.distance(middle[i], drawn) < 1 else round(float(min(below[i], below[i + 1])) - 0.4, 3)
                walls.append([*np.round(c[i], 3).tolist(), round(float(top[i]), 3), *np.round(c[i + 1], 3).tolist(), round(float(top[i + 1]), 3), foot, int(foot == FOOT)])

    # Dry docks: stepped sides, a stone floor and a caisson across the mouth.
    dock_steps = []
    for name, (depth, g) in dry.items():
        top = float(np.median(yard_level(shapely.get_coordinates(g))))
        inner = [largest(g.buffer(-1.35 * k, join_style="mitre")) for k in range(5)]
        levels = [round(top - depth * k / 4, 3) for k in range(5)]
        c = shapely.get_coordinates(g.exterior)[:-1]
        mouth = min(((i, (i + 1) % len(c)) for i in range(len(c))), key=lambda e: Point((c[e[0]] + c[e[1]]) / 2).distance(drawn) - 0.05 * np.hypot(*(c[e[0]] - c[e[1]])))
        dock_steps.append({"name": name, "rings": [np.round(shapely.get_coordinates(q.exterior), 3).tolist() for q in inner], "levels": levels,
                           "caisson": np.round(c[list(mouth)], 3).tolist()})

    # Buildings, the first in the register keeping its whole outline.
    wanted = {tuple(points(t[-1][3:])[0]) for t in register["building"] if t[-1].startswith("os ")}
    found = {}
    for g in footprints():
        for at in wanted - found.keys():
            if g.buffer(1.5).contains(Point(at)) and g.area > 12:
                found[at] = g
    assert not wanted - found.keys(), f"no mapped building at {wanted - found.keys()}"
    taken, buildings, drawn_apart = Polygon(), [], {}
    for n, (bank, name, storeys, height, material, bays, options, outline) in enumerate(register["building"]):
        g = found[tuple(points(outline[3:])[0])] if outline.startswith("os ") else Polygon(points(outline)).buffer(0)
        whole = g.area
        g = largest(shapely.simplify(g, 0.25).difference(taken.buffer(0.02, join_style="mitre")).difference(pits).buffer(-0.15, join_style="mitre").buffer(0.15, join_style="mitre"))
        assert g.area > 0.7 * whole, (name, n, g.area / whole)
        assert land[bank].buffer(0.6).contains(g), (name, outline, g.difference(land[bank]).area)
        g = largest(g.intersection(land[bank]))
        taken = taken.union(g)
        flags = dict((o.split("=") + [True])[:2] for o in options.split() if o != "-")
        ring = shapely.get_coordinates(g.exterior)[:-1]
        if "ridge" in flags:
            dx, dz = points(flags["ridge"])[0]
        else:
            frame = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
            dx, dz = max((frame[1] - frame[0], frame[2] - frame[1]), key=lambda d: np.hypot(*d))
        turn = float(np.arctan2(dz, dx))
        centre = np.array([g.centroid.x, g.centroid.y])
        rel = ring - centre
        u, v = rel @ [np.cos(turn), np.sin(turn)], rel @ [-np.sin(turn), np.cos(turn)]
        span, levels = float(v.max() - v.min()) / int(bays), yard_level(ring)
        b = {"id": f"{NAME}-{n}", "name": name, "bank": bank, "siteId": NAME, "footprint": np.round(ring, 3).tolist(), "x": round(float(centre[0]), 3), "z": round(float(centre[1]), 3),
             "rotation": round(float(np.degrees(turn)), 4), "localBounds": [[float(u.min()), float(v.min())], [float(u.max()), float(v.max())]],
             "height": float(height), "storeys": int(storeys) if float(height) < 10 or int(storeys) > 1 else 2, "roof": "gable", "roofBays": int(bays), "roofAxis": "x",
             "roofRise": round(min(4.2, span * 0.24), 2), "roofMaterial": "iron" if "iron" in flags else "slate", "material": material,
             "landscapeLift": round(float(levels.min()) - 0.3, 3), "baseHeight": round(float(levels.max() - levels.min()) + 0.42, 3)}
        if g.interiors:
            b["renderPolygons"] = [{"outer": b["footprint"], "holes": [np.round(shapely.get_coordinates(r)[:-1], 3).tolist() for r in g.interiors]}]
        if "glass" in flags:
            b["roofGlazing"] = True
        if "pale" in flags:
            b["finish"] = "pale"
        if "open" in flags:
            b.update(openGroundStoreyHeight=float(flags["open"]), openGroundPostSpacing=6)
        if flags.get("drawn") == "engineering":
            b["landmarkDetails"] = {"facades": [[[721.3, 2493.1], [793.7, 2523.7]]]}
        if flags.get("drawn") == "mast-house":
            drawn_apart["mastHouse"] = b
            continue
        buildings.append(b)
    ground_at = lambda x, z: round(float(yard_level([[x, z]])[0]), 3)
    structures = []
    for n, (name, height, at) in enumerate(register["chimney"]):
        (x, z), h = points(at)[0], float(height)
        structures.append({"id": f"{NAME}-chimney-{n}", "kind": "chimney", "name": name, "siteId": NAME, "x": x, "z": z, "height": h, "radius": round(0.55 + h * 0.03, 2), "section": "square" if h < 20 else "round",
                           "landscapeLift": ground_at(x, z)})

    solid = shapely.union_all([Polygon(b["footprint"]) for b in buildings] + [Polygon(drawn_apart["mastHouse"]["footprint"])])
    rails = []
    for (line,) in register["rail"]:
        track = LineString(points(line)).buffer(3).buffer(0) and LineString(points(line))
        for piece in shapely.get_parts(track.intersection(yards.buffer(-0.8)).difference(pits)):
            if piece.geom_type == "LineString" and piece.length > 3:
                c = shapely.get_coordinates(shapely.segmentize(piece, 5))
                rails.append(np.round(np.column_stack([c, yard_level(c)]), 2).tolist())
    ships = []
    for name, stern, bow in register["ship"]:
        a, b = np.array(points(stern)[0]), np.array(points(bow)[0])
        way = (b - a) / np.hypot(*(b - a))
        ships.append({"name": name, "stern": np.round(a, 2).tolist(), "way": np.round(way, 5).tolist(), "yard": ground_at(*(a + way * 90)), **SHIP})
    hulls = shapely.union_all([LineString([s["stern"], np.array(s["stern"]) + np.array(s["way"]) * SHIP["length"]]).buffer(SHIP["beam"] / 2 - 3, cap_style="flat") for s in ships])
    stacks = []
    for kind, at, heading, size in register["stack"]:
        (x, z), (a, b, h) = points(at)[0], points(size)[0]
        assert Point(x, z).buffer(min(a, b) / 2).disjoint(solid.union(hulls)), (kind, at)
        stacks.append({"kind": kind, "x": x, "z": z, "ground": ground_at(x, z), "heading": float(heading), "size": [a, b, h]})
    view = lambda i, n, position, target: {"id": i, "name": n, "position": position, "target": target, "fov": 60}
    pair = lambda t: [points(p)[0] for p in t]
    result = {
        "schemaVersion": 1, "epoch": "1900", "origin": {"easting": E0, "northing": N0}, "crs": "EPSG:27700", "axes": "x east; z south; metres relative to origin",
        "verticalReference": thames["verticalReference"], "inputHashes": {p: sha(p) for p in dict.fromkeys(inputs)}, "surfaces": surfaces, "groundCuts": cuts,
        "envelope": rings(envelope), "yards": rings(yards), "waterPolygons": rings(water), "tideLow": thames["tideLow"], "walls": walls,
        "replacementBaseGround": rings(polygons(docks["replacementBaseGround"]).difference(envelope)),
        "replacementRegionalGround": rings(polygons(docks["replacementRegionalGround"]).difference(envelope)),
        "regionalWaterGround": rings(polygons(docks["regionalWaterGround"]).difference(envelope)),
        "dryDocks": dock_steps, "sites": [{"id": NAME, "name": "Thames Ironworks"}], "buildings": buildings, "structures": structures, "holders": [], "leastWall": 0.05, **drawn_apart,
        "towers": [{"corners": [[717.3, 2498.7], [723.6, 2501.3], [726.2, 2495.2], [719.9, 2492.6]], "ground": ground_at(720, 2497)},
                   {"corners": [[792, 2528.4], [798.3, 2531], [800.9, 2524.9], [794.6, 2522.3]], "ground": ground_at(796, 2527)}],
        "front": {"west": [721.3, 2493.1], "east": [793.7, 2523.7]}, "frontFrom": 5.3,
        "ships": ships, "slips": [[[*p, ground_at(*p)] for p in pair(t)] for t in register["slip"]],
        "ramps": [[[*p, ground_at(*p)] for p in pair(t)] for t in register["ramp"]],
        "gangways": [{"close": kind == "close", "route": [[*p, ground_at(*p)] for p in points(line)]} for kind, line in register["gangway"]],
        "footbridges": [[[*p, round(max(ground_at(*p), 3.2), 3)] for p in points(t[0])] for t in register["footbridge"]],
        "rails": rails, "stacks": stacks,
        "sheers": [{"feet": [[*p, ground_at(*p)] for p in points(f)], "back": [*points(b)[0], ground_at(*points(b)[0])], "head": points(h)[0]} for f, b, h in register["sheers"]],
        "cranes": [{"id": f"{NAME}-crane-{n}", "x": points(at)[0][0], "z": points(at)[0][1], "ground": ground_at(*points(at)[0]), "headingDegrees": float(heading)} for n, (at, heading) in enumerate(register["crane"])],
        "craneForm": docks["craneForm"], "lighthouse": {"x": 570.8, "z": 2542.8, "ground": ground_at(571, 2543)},
        "ferry": {"from": [540.2, 2322], "to": [543.7, 2386], "level": ground_at(540, 2320)},
        "views": [view("thames-ironworks", "Thames Ironworks from the Thames", [560, 95, 2760], [660, 0, 2430]),
                  view("ironworks-battleships", "Thames Ironworks — battleships on the slips", [722, 34, 2494], [640, 6, 2330]),
                  view("ironworks-engineering", "Thames Ironworks — Engineering Department", [728, 14, 2592], [762, 9, 2508]),
                  view("orchard-yard", "Orchard Place — offices and boat yards", [560, 70, 2310], [520, 2, 2430])],
        "limitations": [
            "Outlines are read from the insurance plan of May 1900 over the plan of 1893-96; the two agree to one or two metres.",
            "Heights follow the insurance plan's storeys; the Engineering Department is scaled from The Engineer of 1895 and its towers from the plan's 100 ft.",
            "The ground is drawn between printed heights. Depths of the slips and dry docks and the height of the tall chimneys are estimates.",
            "The two battleships stand at their mapped slips. Their stage of building follows photographs published in 1902 and 1904, a little later than the plan.",
            "Timber, plates, girders, the cranes' form and the ships' staging are illustrative.",
            "The flood model does not cover the yards."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print(f"ironworks: {firm.area / 1e4:.1f} ha of yard, {water.area / 1e4:.1f} ha new water, {len(buildings) + 1} buildings, envelope {envelope.area / 1e4:.1f} ha in {shapely.get_num_geometries(envelope)}")
    print({k: (v["removedTriangles"], v["edgeVertices"]) for k, v in cuts.items()}, {k: v["triangles"] for k, v in surfaces.items()})
    check()


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild the Thames Ironworks"
    area = 0
    for s in d["surfaces"].values():
        p = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
        t = p[np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)].astype(float)
        assert np.isfinite(p).all() and p[:, 1].min() > -4.5 and p[:, 1].max() < 5
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1]
        assert (n > 0).all(), "ground must face up"
        area += n.sum() / 2
    pits = sum(Polygon(k["rings"][0]).area for k in d["dryDocks"])
    assert abs(area + pits - polygons(d["envelope"]).area) < 150, "holes in the ground"
    yards = polygons(d["yards"])
    shapes = [Polygon(b["footprint"], b.get("renderPolygons", [{"holes": []}])[0]["holes"]) for b in d["buildings"]]
    tree = STRtree(shapes)
    for i, j in tree.query(shapes, predicate="intersects").T:
        assert i >= j or shapes[i].intersection(shapes[j]).area < 0.5, (d["buildings"][i]["name"], d["buildings"][j]["name"])
    assert all(yards.buffer(0.1).contains(g) for g in shapes)
    assert {s["name"] for s in d["ships"]} == {"HMS Cornwallis", "HMS Duncan"}
    print("ironworks: ground, quays and buildings ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
