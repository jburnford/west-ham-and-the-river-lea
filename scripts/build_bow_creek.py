"""The banks of Bow Creek about 1895: the gas works dock at Bromley, the saltings and mud inside the bends, and West Ham's sewage works.

Read from the OS five-foot plan of 1893-96: data/maps/bow-creek-1893.txt. What is known and what is guessed:
scenes/bow-creek/SOURCES.md. Laid over the drawn ground, which stood about four metres too low there; run after build_borough_railways.py.
"""
import argparse
import json

import numpy as np
import shapely
from shapely.geometry import box, LineString, Point, Polygon

from build_royal_docks import OUT, ROOT, level_of, sha
from yard_layer import YARDS, Ground, Inputs, common, mesh, points, read

NAME, REGISTER = "bow-creek", "data/maps/bow-creek-1893.txt"
HIGH, LOW = 1.578, -2.0  # ordinary tides, as the river is drawn
CREST, EDGE, TOE = 3.1, 1.5, 1.8  # top of the works' bank; the saltings at the high water line and at the foot of the bank
CAP = -2.7  # the old bank is lowered to this under the new shore


def build():
    inputs, reg = Inputs(REGISTER), read(REGISTER)
    ground = Ground(inputs, YARDS, east=True)
    poly = lambda t: Polygon(points(t)).buffer(0)
    works = [(name, poly(o)) for name, o in reg["made"]]
    made, salting, mud = shapely.union_all([g for _, g in works]), shapely.union_all([poly(o) for o, in reg["salting"]]), shapely.union_all([poly(o) for o, in reg["mud"]])
    salting = salting.difference(made)
    dock, entrance = poly(reg["dock"][0][0]), poly(reg["entrance"][0][0])
    mud = mud.difference(made.union(salting)).difference(entrance)
    # Slips between the outlines, as read, are filled as salting.
    closed = made.union(salting).buffer(4).buffer(-4)
    salting = salting.union(closed.intersection(salting.buffer(6)).difference(shapely.union_all([made, mud, entrance, dock]))).buffer(0)
    area = shapely.union_all([made, salting, mud, dock]).buffer(30)
    old = ground.level(area)
    marks = np.array([[*points(at)[0], level_of(float(feet))] for feet, at in reg["level"]])
    north = lambda xz: xz[:, 1] < 1700

    # The quay on the works' side of the dock, carried over the slope at the edge of the drawn yard.
    quay = LineString(points(reg["quay"][0][0]))
    east = LineString(points(reg["quay"][0][0])[7:])
    strip = shapely.make_valid(Polygon([*east.coords, *east.offset_curve(-13).coords[::-1]])).buffer(0)
    assert strip.area > 2000 and not strip.buffer(-1).intersects(dock), strip.area
    strip = strip.difference(dock).difference(entrance).difference(made).difference(box(-187, 1340, -140, 1420))

    def works_level(xz):
        xz = np.asarray(xz, float).reshape(-1, 2)
        e, p = old(xz), shapely.points(xz)
        w = 1 / (np.hypot(xz[:, None, 0] - marks[:, 0], xz[:, None, 1] - marks[:, 1]) ** 2 + 60)
        t = (w * marks[:, 2]).sum(1) / w.sum(1)
        inland = np.clip(shapely.distance(salting.union(mud), p) / 25, 0, 1)
        t = CREST + (t - CREST) * inland
        pad = (e > 2) & north(xz) & (shapely.distance(salting, p) > 6)
        return np.where(pad, np.maximum(e + 0.06, 2.9), t)

    def strip_level(xz):
        xz = np.asarray(xz, float).reshape(-1, 2)
        d = shapely.distance(east, shapely.points(xz))
        inner = np.maximum(old(xz + [9.0, -9.0]) + 0.03, old(xz) + 0.03)
        return np.where(d < 5, np.maximum(3.02, old(xz) + 0.03), 3.02 + (inner - 3.02) * np.clip((d - 5) / 7, 0, 1))

    crest, line = made.boundary, shapely.boundary(mud).intersection(salting.buffer(0.05))

    def salting_level(xz):
        p = shapely.points(np.asarray(xz, float).reshape(-1, 2))
        a, b = shapely.distance(made, p), shapely.distance(line, p)
        foot = 5.0
        flat = EDGE + (TOE - EDGE) * b / np.maximum(a + b, 1e-6)
        return np.where(a < foot, CREST + (flat - CREST) * a / foot, flat)

    shore = shapely.union_all([salting, made])

    def mud_level(xz):
        p = shapely.points(np.asarray(xz, float).reshape(-1, 2))
        a, b = shapely.distance(shore, p), shapely.distance(low, p)
        t = a / np.maximum(a + b, 1e-6)
        # A short step at the edge of the grass, then a long shallow slope.
        return np.where(a < 0.02, EDGE, 1.0 + (LOW - 0.12 - 1.0) * t)

    low = shapely.boundary(mud).difference(shore.buffer(1.5)).difference(entrance.buffer(1.5))
    surfaces = {
        "made": mesh(NAME, "made", made, works_level, 7),
        "strip": mesh(NAME, "strip", strip, strip_level, 4),
        "bank": mesh(NAME, "bank", salting.intersection(made.buffer(5)), salting_level, 2),
        "salting": mesh(NAME, "salting", salting.difference(made.buffer(5)), salting_level, 3),
        "mud": mesh(NAME, "mud", mud, mud_level, 3)}

    # Where the drawn river's own bank stood: lowered out of sight under the new shore, and the water carried up to it.
    lowered = shapely.union_all([salting, mud, entrance]).buffer(13).difference(strip.buffer(9)).union(entrance.buffer(3)).union(strip.buffer(-3)).difference(made.buffer(-9)).difference(Polygon([(-187, 1360), (-187, 1398), (-175, 1420), (-140, 1420), (-140, 1360)]))
    # The drawn banks carry on past the ends of the new shore: at the Iron Bridge, and above the works.
    lowered = lowered.difference(box(200, 1880, 320, 1909)).difference(box(-700, 1100, -600, 1132))
    network, system = inputs.json("docs/data/river-network.json"), inputs.json("docs/data/river-system-1900.json")
    wet = shapely.union_all([Polygon(p[0], p[1:]).buffer(0) for p in [*network["tide"]["polygons"], *system["waterPolygons"], *system["tidalWaterPolygons"]]])
    digs = [{"bed": float(b), "ring": points(o)} for b, o in reg["dig"]]
    # Between the old water's edge and the new mud the lowered bank is bed, so the water covers it too.
    gap = lowered.difference(shapely.union_all([salting, made, strip]))
    more = mud.union(entrance).union(gap).union(shapely.union_all([Polygon(d["ring"]) for d in digs]).intersection(wet.buffer(0))).buffer(0.2).difference(wet)
    ring = lambda g: [np.round(shapely.get_coordinates(r)[:-1], 2).tolist() for r in (g.exterior, *g.interiors)]
    parts = lambda g, least: [ring(p) for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > least]

    at = lambda x, z: round(float(old(np.array([[x, z]]))[0]), 2)

    def tops(t):
        c = np.array(points(t))
        return [[*q, y] for q, y in zip(c.tolist(), np.round(old(c), 2).tolist())]

    def moored(rows, level):
        out = []
        for laden, t in rows:
            where, turn = t.split()
            x, z = points(where)[0]
            out.append({"at": [x, z], "turn": float(turn), "laden": laden == "1", "y": level(x, z)})
        return out

    floor = at(-60, 1360)
    reservoir = reg["bank"][0]
    on_mud = lambda x, z: round(float(mud_level([[x, z]])[0]), 2)
    for _, t in reg["aground"]:
        assert mud.buffer(-2).contains(Point(points(t.split()[0])[0])), t
    for _, t in reg["barge"]:
        assert dock.buffer(-2).contains(Point(points(t.split()[0])[0])), t
    q = np.array(quay.coords)
    side = lambda c: np.where(shapely.distance(made, shapely.points(c)) < 0.6, works_level(c), strip_level(c))
    result = {**common(ground, inputs), "surfaces": surfaces,
              "lowered": {"level": CAP, "rings": [{"ring": r[0], "holes": r[1:]} for r in parts(lowered, 50)]},
              "digs": digs + [{"bed": -2.9, "ring": ring(entrance.buffer(0.6))[0]}], "water": parts(more, 1),
              "dock": {"ring": ring(dock)[0], "water": 1.45},
              "quay": [[*c, y] for c, y in zip(np.round(shapely.get_coordinates(shapely.segmentize(quay, 12)), 2).tolist(), np.round(side(shapely.get_coordinates(shapely.segmentize(quay, 12))) + 0.12, 2).tolist())],
              "gates": points(reg["gates"][0][0]), "swing": points(reg["swing"][0][0]),
              "barges": moored(reg["barge"], lambda x, z: 1.45), "aground": moored(reg["aground"], on_mud),
              "pipeBridge": dict(zip(("width", "deck", "rise", "foot"), map(float, reg["pipebridge"][0][:4])), ends=points(reg["pipebridge"][0][4])),
              "hoists": [points(t) for t, in reg["hoist"]],
              "sewage": {"floor": floor, "walls": [{"height": float(h), "width": float(w), "line": points(l)} for h, w, l in reg["wall"]],
                         "tanks": [points(t) for t, in reg["tank"]], "sumps": [{"at": points(t.split()[0])[0], "radius": float(t.split()[1])} for t, in reg["sump"]],
                         "reservoir": {"height": float(reservoir[0]), "drop": float(reservoir[1]), "ring": points(reservoir[2])},
                         "shaft": {"height": float(reg["shaft"][0][0]), "width": float(reg["shaft"][0][1]), "at": points(reg["shaft"][0][2])[0]}},
              "fences": [tops(t) for t, in reg["fence"]],
              "views": [{"id": "gasworks-dock", "name": "The gas works dock", "position": [-196, 34, 1428], "target": [-330, 0, 1270], "fov": 55},
                        {"id": "bow-creek-saltings", "name": "Saltings and mud, Bow Creek", "position": [-352, 7, 1600], "target": [-400, 0.5, 1500], "fov": 60},
                        {"id": "west-ham-sewage-works", "name": "West Ham sewage works", "position": [40, 34, 1470], "target": [-45, -1, 1390], "fov": 55}],
              "limitations": ["The plan prints the height of the quays, 17.8 to 17.9 feet, and marsh symbols on the saltings. The levels of the saltings, the mud and the lower spit are worked out from the tide lines.",
                              "The barges, the lighters on the mud, the form of the gates and the swing bridge are drawn from later photographs and common practice.",
                              "The plan gives the outline of every sewage tank but no heights; how far the walls stood above the ground is a guess, and so is the use of the round shaft."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(f"bow creek: works {made.area / 1e4:.1f} ha, saltings {salting.area / 1e4:.2f} ha, mud {mud.area / 1e4:.2f} ha, new water {more.area:.0f} m2, floor of the sewage works {floor}")


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(ROOT / path) == digest, f"{path} changed: run build_bow_creek.py"
    print("bow creek inputs ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
