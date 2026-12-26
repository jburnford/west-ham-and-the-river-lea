"""Cut the marsh ditches of 1893-96 into the ground: from the Lea to the docks and the borough boundary, and north to Temple Mills.

The last of the layers over the drawn ground (yard_layer.py), before the streets and railways. Each ditch is a channel with
sloping banks and still water, stopped in a culvert at every street, railway and building.
Source: data/maps/marsh-ditches-1893.txt. Run after build_river_yards.py and trace_south_streets.py.
"""
import argparse
import json

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Polygon, shape

import south_railways
from build_royal_docks import E0, N0, OUT, ROOT, polygons, rings
from trace_south_streets import footprints, street_polygon
from yard_layer import YARDS, Ground, Inputs, check as check_yard, common, mesh, points, read, write

NAME = "marsh-ditches"
REGISTER = "data/maps/marsh-ditches-1893.txt"
STREETS = ("data/maps/south-streets-1893.geojson", "data/maps/north-streets-1893.geojson")
BANK = 1.0  # metres out from the edge to the foot of the bank: estimate
WATER, BED = 0.6, 0.5  # still water below the ground around, and its depth: estimates


def build():
    inputs, register = Inputs(REGISTER, south_railways.PATH), read(REGISTER)
    ground = Ground(inputs, YARDS[:YARDS.index(NAME)])
    strips = [LineString(points(line)).buffer(float(width) / 2, cap_style="flat", quad_segs=3) for width, line in register["ditch"]] + [Polygon(points(line)).buffer(0) for (line,) in register["cut"]]
    whole = shapely.union_all(strips)
    local = lambda g: np.column_stack([np.asarray(g["coordinates"])[:, 0] - E0, N0 - np.asarray(g["coordinates"])[:, 1]])
    streets = [street_polygon(local(f["geometry"]), f["properties"]["widths"]).buffer(1.2) for p in STREETS for f in inputs.json(p)["features"]]
    tracks = [t["line"].buffer(1.7 * (t["tracks"] - 1) + 3.6) for t in south_railways.read(ROOT)[0]]
    older = [LineString([p[:2] for p in r["route"]]).buffer(8) for r in inputs.json("docs/data/infrastructure.json")["railways"]]
    houses = [g.buffer(0.7) for g in footprints() if g.intersects(whole)]
    made = [polygons(y["envelope"]).buffer(0.5) for y in ground.yards] + [polygons(ground.docks["envelope"]).buffer(0.5)]
    water = [polygons(ground.thames[k]).buffer(1) for k in ("waterPolygons", "remainingSystemTidalPolygons")]
    drain = shapely.union_all([Polygon([(x, z) for x, _, z in t]) for t in inputs.json("docs/data/drainage-1900.json")["waterTriangles"]]).buffer(2.5)
    held = shapely.union_all([g for g in [*streets, *tracks, *older, *houses, *made, *water, drain] if g.intersects(whole)])
    envelope = whole.difference(held).buffer(-0.8).buffer(0.8, join_style="mitre", mitre_limit=2).intersection(whole)
    envelope = shapely.simplify(shapely.union_all([p for p in shapely.get_parts(envelope) if p.area > 14]), 0.05).buffer(0)

    # Water stands level with its neighbourhood: the lowest ground nearby, evened out along the ditches.
    old = ground.level(envelope)
    at = shapely.get_coordinates(shapely.segmentize(envelope, 5))
    y, tree = old(at), cKDTree(at)
    low = np.array([y[k].min() for k in tree.query_ball_point(at, 9)])

    def still(xz):
        d, k = tree.query(np.asarray(xz, float), 40)
        w = np.exp(-((d / 22) ** 2)) + 1e-9
        return (w * low[k]).sum(1) / w.sum(1) - WATER

    foot = envelope.buffer(-BANK, join_style="mitre", mitre_limit=2)
    foot = shapely.union_all([p for p in shapely.get_parts(foot) if p.geom_type == "Polygon" and p.area > 0.5])
    rim, base = envelope.boundary, foot.boundary

    def bank(xz):
        p = shapely.points(xz)
        out, down = shapely.distance(p, rim), shapely.distance(p, foot)
        t = out / np.maximum(out + down, 1e-6)
        deep = np.minimum(still(xz) - BED, old(xz) - 0.3)
        return old(xz) * (1 - t) + deep * t

    surfaces = {"bank": mesh(NAME, "bank", envelope.difference(foot), bank, 6), "bed": mesh(NAME, "bed", foot, bank, 6)}
    pool = envelope.buffer(-0.4)
    pool = shapely.union_all([p for p in shapely.get_parts(pool) if p.area > 2])
    water_mesh = mesh(NAME, "water", pool, still, 6)
    view = lambda i, n, position, target: {"id": i, "name": n, "position": position, "target": target, "fov": 60}
    write(NAME, {
        **common(ground, inputs), "surfaces": surfaces, "water": water_mesh, "groundCuts": ground.cut(NAME, envelope, ("background", "thames", "system", "seam", "dockshore")),
        "envelope": rings(envelope), "yards": [], "buildings": [], **ground.planes(envelope), "metres": round(sum(LineString(points(line)).length for _, line in register["ditch"])),
        "views": [view("mill-meads-lane", "The lane between the ditches, Mill Meads", [-462, 9, 118], [-428, 0, -30]),
                  view("stratford-marsh-ditches", "The ditches of Stratford Marsh", [-1010, 32, -560], [-960, 0, -760]),
                  view("marsh-ditches-east", "The marsh ditches east of Custom House", [2450, 70, 2010], [2680, 0, 1840]),
                  view("hermit-road-ditches", "Ditches east of Hermit Road", [830, 45, 860], [990, 0, 740]),
                  view("docks-cut", "Royal Albert and Victoria Docks Cut", [2260, 30, 2300], [2120, 0, 2276])],
        "limitations": ["Lines and widths are read from the plan of 1893-96 to about one or two metres. Depths, banks and the height of the water are estimates.",
                        "Culverts, sluices and footbridges are not drawn, and the flood model does not use these ditches.",
                        "No sheet is held north of Beckton Road and east of Prince Regent’s Lane, so ditches there are missing."]})
    g = old(at) - still(at)
    print(f"ditches: {envelope.area / 1e4:.2f} ha in {shapely.get_num_geometries(envelope)} pieces of {whole.area / 1e4:.2f} ha read; water below the rim {np.percentile(g, [0, 5, 50, 95, 100]).round(2)}", {k: v["triangles"] for k, v in surfaces.items()}, water_mesh["triangles"])
    check()


def check():
    d = check_yard(NAME)
    p = np.fromfile(OUT / d["water"]["positionFile"], "<f4").reshape(-1, 3)
    assert np.isfinite(p).all() and p[:, 1].max() < 2 and d["metres"] > 17000
    print("ditches ok:", d["metres"], "m read")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
