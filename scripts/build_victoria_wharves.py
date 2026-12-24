"""Build the wharves between the Royal Victoria Dock's entrance lock and Walmsley's: Odams, Gibbs, Clyde Wharf and Farmer.

A separate layer after the Thames Ironworks (yard_layer.py holds what they share); build_south_transport.py comes after.
It also opens the entrance lock to the Thames. The borough's flood data do not change.
Source: data/maps/victoria-wharves-1900.txt, read from the plans of 1893-96 and May 1900.
"""
import argparse

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

import south_railways
from build_royal_docks import ROOT, polygons, rings
from yard_layer import Ground, Inputs, between, buildings, check as check_yard, chimneys, common, mesh, pair, points, rails, read, walls, write

NAME = "victoria-wharves"
REGISTER = "data/maps/victoria-wharves-1900.txt"
BLEND = 11.0  # metres over which the made ground falls to the road and railway: estimate


def build():
    inputs, register = Inputs(REGISTER), read(REGISTER)
    ground = Ground(inputs, ["thames-ironworks"])
    thames, docks = ground.thames, ground.docks
    ring = lambda line: Polygon(points(line)).buffer(0)
    held = polygons(docks["envelope"])
    # Clear of the railway along North Woolwich Road.
    inputs.paths.append(south_railways.PATH)
    tracks = [t["line"].buffer(1.7 * (t["tracks"] - 1) + 2.6) for t in south_railways.read(ROOT)[0]]
    land = {site: ring(line).difference(held).difference(shapely.union_all(tracks)) for site, line in register["land"]}
    land = {k: max(shapely.get_parts(g), key=lambda p: p.area) for k, g in land.items()}
    yards = shapely.union_all(list(land.values()))
    approach = ring(register["approach"][0][0])
    drawn = shapely.union_all([polygons(thames["waterPolygons"]), polygons(thames["remainingSystemTidalPolygons"])])
    bed = shapely.union_all([approach, ring(register["shore"][0][0])]).difference(yards).difference(held)
    bed = shapely.union_all([p for p in shapely.get_parts(bed.buffer(-0.2).buffer(0.2, join_style="mitre")) if p.area > 30])
    envelope = yards.union(bed).buffer(0.05).buffer(-0.05)
    envelope = shapely.union_all([Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > 5]) for p in shapely.get_parts(envelope) if p.area > 100])
    bed = envelope.difference(yards)

    old_level, printed = ground.level(envelope), between(register["height"], None)
    blend, quay = LineString(points(register["blend"][0][0])), yards.boundary.intersection(bed.buffer(0.4))
    dock_edge = yards.boundary.intersection(held.buffer(0.3))

    def yard_level(xz):
        """The printed heights, falling to the drawn ground along the road and meeting the dock's own quay."""
        xz = np.asarray(xz, float).reshape(-1, 2)
        p, y = shapely.points(xz), printed(xz)
        near_quay = np.clip(1 - shapely.distance(p, quay) / 6, 0, 1)
        y = np.maximum(y, y + (2.1 - y) * near_quay)
        t = np.clip(shapely.distance(p, blend) / BLEND, 0, 1)
        t = np.maximum(t, near_quay)
        edge = t < 1
        if edge.any():
            y[edge] = y[edge] * t[edge] + old_level(xz[edge]) * (1 - t[edge])
        beside = shapely.distance(p, dock_edge) < 0.2
        if beside.any():
            y[beside] = np.maximum(old_level(xz[beside]), y[beside])
        return y

    wall_line, rim = quay, envelope.boundary.difference(yards.buffer(0.5))
    deep = approach.buffer(-1)

    def bed_level(xz):
        """A dredged way into the lock, and foreshore from the foot of the wharves down to the river."""
        p = shapely.points(xz)
        to_wall, to_edge = shapely.distance(p, wall_line), shapely.distance(p, rim)
        t = to_edge / np.maximum(to_edge + to_wall, 0.01)
        y = -2.1 + 1.3 * np.minimum(t, 1)
        y = np.where(shapely.distance(p, deep) < 0.05, -3.9, y)
        return np.where((to_edge < 0.35) & (shapely.distance(p, approach) > 0.5), np.minimum(old_level(xz), 1.9), y)

    surfaces = {"yard": mesh(NAME, "yard", yards, yard_level, 9), "bed": mesh(NAME, "bed", bed, bed_level, 5)}
    cuts = ground.cut(NAME, envelope, ("background", "thames", "system", "seam", "dockshore"))
    water = bed.difference(drawn).buffer(-0.05).buffer(0.05)
    water = shapely.union_all([p for p in shapely.get_parts(water) if p.geom_type == "Polygon" and p.area > 2])

    ranges = [b for b, _ in buildings(NAME, register, land, Polygon(), yard_level)]
    ground_at = lambda x, z: round(float(yard_level([[x, z]])[0]), 3)
    solid = shapely.union_all([Polygon(b["footprint"]) for b in ranges])
    stacks = []
    for kind, at, heading, size in register["stack"]:
        (x, z), (a, b, h) = points(at)[0], points(size)[0]
        assert Point(x, z).buffer(min(a, b) / 2).disjoint(solid), (kind, at)
        stacks.append({"kind": kind, "x": x, "z": z, "ground": ground_at(x, z), "heading": float(heading), "size": [a, b, h]})
    towers = []
    for name, height, at, side in register["tower"]:
        x, z = points(at)[0]
        host = next((b for b in ranges if Polygon(b["footprint"]).buffer(2).contains(Point(x, z))), None)
        towers.append({"name": name, "x": x, "z": z, "side": float(side), "height": float(height), "ground": ground_at(x, z), "rotation": host["rotation"] if host else -33.0})
    view = lambda i, n, position, target: {"id": i, "name": n, "position": position, "target": target, "fov": 60}
    write(NAME, {
        **common(ground, inputs), "surfaces": surfaces, "groundCuts": cuts, "envelope": rings(envelope), "yards": rings(yards), "waterPolygons": rings(water), "tideLow": thames["tideLow"],
        "walls": walls(yards, bed, Polygon(), drawn, yard_level, old_level), **ground.planes(envelope),
        "sites": [{"id": NAME, "name": "Wharves west of Silvertown"}], "buildings": ranges, "structures": chimneys(NAME, register, ground_at), "holders": [], "leastWall": 0.05,
        "towers": towers, "stacks": stacks, "rails": rails(register, yards, Polygon(), yard_level),
        "gangways": [{"close": kind == "close", "route": [[*p, 3.2] for p in points(line)]} for kind, line in register["gangway"]],
        "trestles": [[[*p, ground_at(*p)] for p in points(line)] for (line,) in register["trestle"]],
        "cranes": [{"id": f"{NAME}-crane-{n}", "x": points(at)[0][0], "z": points(at)[0][1], "ground": ground_at(*points(at)[0]), "headingDegrees": float(heading)} for n, (at, heading) in enumerate(register["crane"])],
        "craneForm": docks["craneForm"],
        "views": [view("victoria-wharves", "Odams, Clyde Wharf and Hall’s Wharf from the Thames", [890, 95, 3180], [1110, 0, 2960]),
                  view("odams-works", "Odams’ chemical manure works", [915, 60, 2960], [1070, 5, 2905]),
                  view("clyde-wharf", "Clyde Wharf — the old sugar refinery", [985, 42, 3130], [1100, 12, 3020]),
                  view("victoria-dock-entrance", "Royal Victoria Dock — entrance lock from the Thames", [850, 45, 2905], [1000, 0, 2805])],
        "limitations": [
            "Outlines are read from the insurance plan of May 1900 over the plan of 1893-96; the two agree to about two metres.",
            "Heights follow the insurance plan's storeys, at 4 m each and 3.3 m in the sugar refinery. Chimneys and acid towers with a figure on the plan have that height; others are estimates.",
            "The ground is drawn between printed heights and falls to the road over an assumed 11 m. The depth of the entrance is an estimate.",
            "Coal, casks and timber, the cranes' form and the works railways are simplified or illustrative.",
            "The flood model does not cover these wharves."]})
    print(f"wharves: {yards.area / 1e4:.1f} ha of works, {water.area / 1e4:.2f} ha new water, {len(ranges)} buildings, envelope in {shapely.get_num_geometries(envelope)}")
    print({k: (v["removedTriangles"], v["edgeVertices"]) for k, v in cuts.items()}, {k: v["triangles"] for k, v in surfaces.items()})
    check()


def check():
    d = check_yard(NAME)
    assert max(p["height"] for p in d["structures"]) == 76.2 and len(d["buildings"]) > 60
    print("wharves: ground, quays and buildings ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
