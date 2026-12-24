"""Build the Thames Ironworks at the mouth of Bow Creek: both yards, their quays, slips, dry docks and buildings.

A separate layer, like the Royal Docks (build_royal_docks.py), which must be built first; build_south_transport.py comes
after. It replaces the drawn ground of the two yards and the mud between their quays and the channel. The borough's
flood data do not change. Source: data/maps/thames-ironworks-1900.txt, read from the plans of 1893-96 and 1900.
"""
import argparse

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box

from build_royal_docks import polygons, rings
from yard_layer import Ground, Inputs, between, buildings, check as check_yard, chimneys, common, largest, mesh, pair, points, rails, read, walls, write

REGISTER = "data/maps/thames-ironworks-1900.txt"
NAME = "thames-ironworks"
SHIP = {"length": 118.0, "beam": 23.0, "depth": 13.4, "keelAtStern": 0.6, "slope": 1 / 26}


def build():
    inputs, register = Inputs(REGISTER), read(REGISTER)
    ground = Ground(inputs, [])
    thames, docks = ground.thames, ground.docks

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

    old_level, yard_level = ground.level(envelope), between(register["height"])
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

    surfaces = {"yard": mesh(NAME, "yard", firm, yard_level, 14), "bed": mesh(NAME, "bed", bed, bed_level, 5)}
    cuts = ground.cut(NAME, envelope, ("background", "thames", "system", "seam"))
    # New water: everything in the layer that is not yard and not already under the drawn water.
    water = bed.difference(drawn).buffer(-0.05).buffer(0.05)
    water = shapely.union_all([p for p in shapely.get_parts(water) if p.geom_type == "Polygon" and p.area > 2])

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

    ranges, drawn_apart = [], {}
    for b, flags in buildings(NAME, register, land, pits, yard_level):
        if flags.get("drawn") == "engineering":
            b["landmarkDetails"] = {"facades": [[[721.3, 2493.1], [793.7, 2523.7]]]}
        if flags.get("drawn") == "mast-house":
            drawn_apart["mastHouse"] = b
        else:
            ranges.append(b)
    ground_at = lambda x, z: round(float(yard_level([[x, z]])[0]), 3)
    solid = shapely.union_all([Polygon(b["footprint"]) for b in ranges] + [Polygon(drawn_apart["mastHouse"]["footprint"])])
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
    result = {
        **common(ground, inputs), "surfaces": surfaces, "groundCuts": cuts,
        "envelope": rings(envelope), "yards": rings(yards), "waterPolygons": rings(water), "tideLow": thames["tideLow"], "walls": walls(yards, bed, beach, drawn, yard_level, old_level),
        **ground.planes(envelope),
        "dryDocks": dock_steps, "sites": [{"id": NAME, "name": "Thames Ironworks"}], "buildings": ranges, "structures": chimneys(NAME, register, ground_at), "holders": [], "leastWall": 0.05, **drawn_apart,
        "towers": [{"corners": [[717.3, 2498.7], [723.6, 2501.3], [726.2, 2495.2], [719.9, 2492.6]], "ground": ground_at(720, 2497)},
                   {"corners": [[792, 2528.4], [798.3, 2531], [800.9, 2524.9], [794.6, 2522.3]], "ground": ground_at(796, 2527)}],
        "front": {"west": [721.3, 2493.1], "east": [793.7, 2523.7]}, "frontFrom": 5.3,
        "ships": ships, "slips": [[[*p, ground_at(*p)] for p in pair(t)] for t in register["slip"]],
        "ramps": [[[*p, ground_at(*p)] for p in pair(t)] for t in register["ramp"]],
        "gangways": [{"close": kind == "close", "route": [[*p, ground_at(*p)] for p in points(line)]} for kind, line in register["gangway"]],
        "footbridges": [[[*p, round(max(ground_at(*p), 3.2), 3)] for p in points(t[0])] for t in register["footbridge"]],
        "rails": rails(register, yards, pits, yard_level), "stacks": stacks,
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
    write(NAME, result)
    print(f"ironworks: {firm.area / 1e4:.1f} ha of yard, {water.area / 1e4:.1f} ha new water, {len(ranges) + 1} buildings, envelope {envelope.area / 1e4:.1f} ha in {shapely.get_num_geometries(envelope)}")
    print({k: (v["removedTriangles"], v["edgeVertices"]) for k, v in cuts.items()}, {k: v["triangles"] for k, v in surfaces.items()})
    check()


def check():
    assert {s["name"] for s in check_yard(NAME)["ships"]} == {"HMS Cornwallis", "HMS Duncan"}
    print("ironworks: ground, quays and buildings ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
