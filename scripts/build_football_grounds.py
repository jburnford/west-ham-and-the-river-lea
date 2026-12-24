"""Build West Ham's two football grounds: the Memorial Grounds of 1897 and the Boleyn Ground of 1904, with Boleyn Castle.

The Boleyn's outline is the field between the castle's garden wall and Priory Road on the OS five-foot plan, which the
later 1:12,500 sheet marks "Football Ground"; the castle, its tower, wall and pond are from the five-foot plan. The
Memorial Grounds are on neither: the size follows the recorded lap, set in the open recreation ground of the later sheet. What is known
and what is guessed: scenes/football-grounds/SOURCES.md. Run after scripts/build_north_streets.py.
"""
import argparse
import json

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon

from build_north_streets import sampler, split
from build_royal_docks import OUT, polygons, sha
from trace_south_streets import street_polygon  # noqa: F401  (same frame)
from yard_layer import YARDS, Ground, Inputs, common

NAME = "football-grounds"
LIFT = 0.15
YARD = 0.9144

# The Boleyn Ground: the field's corners, in scene metres, from the five-foot plan.
FIELD = [(2604.5, -268), (2643, -149), (2650.5, -126.5), (2729.5, -150.5), (2694, -269)]
LONG = np.array([33, 101]) / np.hypot(33, 101)  # the pitch runs beside the garden wall
CENTRE = np.array([2672.2, -204.3])
# The two streets beside it lie in East Ham, outside the streets built before: middle lines from the same plan.
STREETS = [([(2662, -385), (2674, -340), (2687, -300), (2702.5, -260), (2736, -148)], 10.5), ([(2549, -90), (2560, -93.5), (2640, -118), (2700, -136.5), (2737, -147.5)], 10.5)]
# Boleyn Castle and its garden: walls and pond as drawn; storeys and heights are estimates.
HOUSE = [(2496.5, -253.5), (2498.0, -246.4), (2513.4, -252.1), (2516.1, -240.3), (2522.6, -242.1), (2523.8, -248.0), (2538.7, -250.5), (2537.7, -254.3), (2528.3, -251.4), (2525.3, -256.9), (2522.1, -265.7), (2511.1, -261.3)]
RANGES = [("school range", [(2484.1, -315.5), (2470.6, -311.4), (2489.4, -256.2), (2503.6, -260.3)], 6.4), ("north range", [(2540.5, -308.1), (2541.8, -303.5), (2565.5, -309.0), (2564.1, -314.0)], 4.2),
          ("east range", [(2536.7, -300.5), (2542.1, -301.9), (2548.0, -281.0), (2542.5, -279.7)], 5.6), ("hall", [(2541.8, -303.5), (2560.4, -307.8), (2562.1, -299.2), (2544.4, -294.2)], 5.0),
          ("chapel", [(2561.2, -307.1), (2569.8, -309.2), (2575.0, -290.4), (2566.1, -287.9)], 6.2), ("kitchen", [(2535.7, -248.8), (2538.0, -254.6), (2548.8, -258.4), (2550.5, -253.1)], 3.4),
          ("stable", [(2544.4, -272.9), (2554.9, -275.9), (2559.1, -261.9), (2548.8, -258.4)], 5.0), ("sheds", [(2565.5, -309.0), (2564.1, -314.0), (2589.6, -319.2), (2590.8, -314.4)], 2.8)]
TOWER = (2514.7, -214.3)
WALL = [(2590.5, -314.5), (2610, -250), (2643, -149), (2562.5, -128.8), (2544, -137), (2532.5, -140), (2516, -190), (2511.5, -211)]
POND = [(2563.5, -146.5), (2589.5, -153.5), (2592.5, -142.8), (2566.5, -135.5)]

# The Memorial Grounds: "3 1/2 laps to the mile and the bankings were 22 degrees" (oldvelodromes.co.uk).
OVAL, RADIUS, TRACK, STEEP = np.array([346.0, 931.0]), 46.0, 7.0, 22
STRAIGHT = (1609.344 / 3.5 - 2 * np.pi * RADIUS) / 2


def build():
    inputs = Inputs("data/maps/north-streets-1893.geojson")
    ground = Ground(inputs, YARDS)
    old = ground.level(shapely.box(240, 780, 460, 1050))
    rail = inputs.json("docs/data/borough-railways.json")["surfaces"]["ground"]
    new = sampler(inputs.indexed(rail["positionFile"], rail["indexFile"]).astype(float))
    streets = shapely.union_all([LineString([p[:2] for p in s["route"]]).buffer(s.get("width", 9) / 2) for s in inputs.json("docs/data/north-streets.json")["streets"]])
    surfaces = {}

    def lay(stem, area, level, step=5.0):
        """An area draped on a level: cut along a grid, so that it bends where the ground bends."""
        x0, z0, x1, z1 = area.bounds
        cells = [shapely.box(x, z, x + step, z + step) for x in np.arange(x0, x1, step) for z in np.arange(z0, z1, step)]
        t = np.concatenate([split(g) for g in shapely.intersection(cells, area) if not g.is_empty and g.area > 0.01])
        put(stem, np.dstack([t[..., 0], level(t.reshape(-1, 2)).reshape(-1, 3), t[..., 1]]))

    def put(stem, t):
        turn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1]
        t[turn < 0] = t[turn < 0][:, [0, 2, 1]]
        v, i = np.unique(np.round(t.reshape(-1, 3), 3), axis=0, return_inverse=True)
        files = [f"{NAME}.{stem}.f32", f"{NAME}.{stem}.u32.bin"]
        v.astype("<f4").tofile(OUT / files[0])
        i.ravel().astype("<u4").tofile(OUT / files[1])
        surfaces[stem] = {"positionFile": files[0], "indexFile": files[1], "vertices": len(v), "triangles": len(t)}

    def marks(at, long, wide):
        """The white lines of 1902 onwards: penalty area, goal area, halfway line and circle."""
        a, b, yd = long / 2, wide / 2, YARD
        lines = [[(-a, -b), (a, -b), (a, b), (-a, b), (-a, -b)], [(0, -b), (0, b)], [(10 * yd * np.cos(t), 10 * yd * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 33)]]
        for s in (-1, 1):
            for deep, half in ((18 * yd, 22 * yd), (6 * yd, 10 * yd)):
                lines.append([(s * a, -half), (s * (a - deep), -half), (s * (a - deep), half), (s * a, half)])
        return shapely.union_all([LineString([at(*p) for p in l]).buffer(0.13, cap_style="square") for l in lines])

    # ---------- The Boleyn Ground ----------
    side = np.array([-LONG[1], LONG[0]])  # towards Green Street
    at = lambda a, d: tuple(CENTRE + LONG * a + side * d)
    field = Polygon(FIELD)
    assert field.intersection(streets).area < 25, f"the ground stands in the street: {field.intersection(streets).area:.0f} m2"
    long, wide = 110 * YARD, 68 * YARD
    pitch = Polygon([at(a, d) for a, d in ((-long / 2 - 2, -wide / 2 - 1), (long / 2 + 2, -wide / 2 - 1), (long / 2 + 2, wide / 2 + 1), (-long / 2 - 2, wide / 2 + 1))])
    assert field.contains(pitch)
    level = lambda xz: new(xz) + LIFT
    beside = shapely.union_all([LineString(l).buffer(w / 2, cap_style="flat", join_style="mitre") for l, w in STREETS]).difference(field.buffer(0.3)).difference(streets)
    lay("streets", beside, level)
    lay("boleynEarth", field.difference(pitch), level)
    lay("boleynGrass", pitch, level)
    lay("boleynLines", marks(at, long, wide), lambda xz: new(xz) + LIFT + 0.05)
    garden = Polygon(WALL)
    assert garden.contains(Polygon(POND)) and not garden.buffer(-1).intersects(field.buffer(-1))
    height = lambda p: round(float(new([p])[0]), 2)

    def run(line, step=6):
        """A fence or wall: points with the ground's height."""
        c = shapely.get_coordinates(shapely.segmentize(LineString(line), step))
        return [[round(float(x), 2), round(float(z), 2), height((x, z))] for x, z in c]

    rail_line = [at(a, d) for a, d in ((-long / 2 - 3, -wide / 2 - 2), (long / 2 + 3, -wide / 2 - 2), (long / 2 + 3, wide / 2 + 2), (-long / 2 - 3, wide / 2 + 2), (-long / 2 - 3, -wide / 2 - 2))]
    spot = lambda a, d: [*np.round(at(a, d), 2).tolist(), height(at(a, d))]
    boleyn = {"long": np.round(LONG, 5).tolist(), "pitch": [round(long, 2), round(wide, 2)], "goals": [spot(-long / 2, 0), spot(long / 2, 0)],
              "outer": run([*FIELD, FIELD[0]]), "inner": run(rail_line, 4),
              "stand": {"at": spot(0, wide / 2 + 3.2), "length": 62, "depth": 7.6}, "terrace": {"at": spot(-9, -wide / 2 - 2.5), "length": 66, "depth": 4.2},
              "pavilion": {"at": spot(-39, wide / 2 + 3.4), "length": 7, "depth": 5}, "shed": {"at": spot(-57.5, wide / 2 - 1), "length": 13, "depth": 5.5}}
    castle = {"house": {"ring": [list(p) for p in HOUSE], "height": 9.6}, "ranges": [{"name": n, "ring": [list(p) for p in r], "height": h} for n, r, h in RANGES], "tower": [*TOWER, height(TOWER)],
              "wall": run(WALL), "pond": [list(p) for p in POND]}
    for b in (castle["house"], *castle["ranges"]):
        ground_at = new(b["ring"])
        b["y"], b["foot"] = round(float(ground_at.max()), 2), round(float(ground_at.min()) - 0.4, 2)
    castle["pondLevel"] = round(float(new(POND).max()) + LIFT, 2)

    # ---------- The Memorial Grounds ----------
    def oval(r, n=24):
        turn = np.linspace(0, np.pi, n + 1)
        north = np.column_stack([r * np.cos(turn), -STRAIGHT / 2 - r * np.sin(turn)])
        south = -north
        straight = lambda p, q: p + (q - p) * np.linspace(0, 1, 10)[1:-1, None]
        return OVAL + np.concatenate([north, straight(north[-1], south[0]), south, straight(south[-1], north[0])])

    edge, rim = oval(RADIUS), oval(RADIUS + TRACK)
    base = round(float(old(np.concatenate([edge, rim])).max()) + 0.2, 2)
    # Full banking round the bends, easing to a third of it along the straights.
    ease = np.clip((np.abs(rim[:, 1] - OVAL[1]) - STRAIGHT / 2 + 14) / 22, 0, 1)
    rise = TRACK * np.tan(np.radians(STEEP)) * (0.3 + 0.7 * ease * ease * (3 - 2 * ease))
    foot = OVAL + (oval(RADIUS + TRACK + 1.5) - OVAL)
    out = (foot - rim) / np.hypot(*(foot - rim).T)[:, None]
    toe = rim + out * (1.2 + (rise + 0.5) * 1.6)[:, None]
    raised = lambda p, y: np.column_stack([p[:, 0], np.broadcast_to(y, len(p)), p[:, 1]])
    rows = [raised(edge, base), raised(rim, base + rise), raised(rim + out * 1.2, base + rise), raised(toe, old(toe) - 0.1)]

    def ribbon(a, b):
        a2, b2 = np.roll(a, -1, 0), np.roll(b, -1, 0)
        return np.concatenate([np.stack([a, b, b2], 1), np.stack([a, b2, a2], 1)])

    put("memorialTrack", ribbon(rows[0], rows[1]))
    put("memorialBank", np.concatenate([ribbon(rows[1], rows[2]), ribbon(rows[2], rows[3])]))
    inside = Polygon(edge).buffer(0.05)
    cinder = inside.difference(Polygon(oval(RADIUS - 5)))
    flat = lambda xz: np.full(len(xz), base - 0.02)
    put("memorialCinder", np.insert(split(cinder), 1, base - 0.02, axis=2))
    put("memorialGrass", np.insert(split(inside.difference(cinder)), 1, base - 0.02, axis=2))
    lay("memorialLines", marks(lambda a, d: (OVAL[0] + d, OVAL[1] + a), 110 * YARD, 66 * YARD), lambda xz: flat(xz) + 0.05, 40)
    works = Polygon(toe)
    roads = shapely.union_all([polygons(inputs.json("docs/data/south-transport.json")["roadPolygons"])])
    assert works.is_valid and works.distance(roads) > 3, works.distance(roads)
    memorial = {"centre": OVAL.tolist(), "level": base, "radius": RADIUS, "straight": round(STRAIGHT, 2), "track": TRACK, "lap": round(2 * np.pi * RADIUS + 2 * STRAIGHT, 1), "pitch": [round(110 * YARD, 2), round(66 * YARD, 2)],
                "rim": np.round(raised(rim, base + rise), 2).tolist(), "edge": np.round(edge, 2).tolist(),
                "stand": {"at": [round(OVAL[0] - RADIUS - TRACK - 0.6, 2), OVAL[1], round(base + float(rise.min()), 2)], "length": 46, "depth": 7, "foot": round(float(old([(OVAL[0] - 60, OVAL[1])])[0]) - 0.3, 2)}}
    result = {**common(ground, inputs), "surfaces": surfaces, "boleyn": boleyn, "castle": castle, "memorial": memorial,
              "views": [{"id": "boleyn-ground", "name": "The Boleyn Ground and Boleyn Castle", "position": [2757, 45, -98], "target": [2640, 6, -222], "fov": 58},
                        {"id": "boleyn-touchline", "name": "The Boleyn Ground — from the south end", "position": [2694, 10.5, -141], "target": [2668, 7, -215], "fov": 62},
                        {"id": "memorial-grounds", "name": "The Memorial Grounds, 1897", "position": [462, 48, 1062], "target": [342, 0, 925], "fov": 58}],
              "limitations": ["The Boleyn Ground opened in September 1904, four years after the date of the rest of the scene. Its stands are placed from written descriptions; their sizes are estimates.",
                              "The Memorial Grounds, open from 1897 to 1904 for West Ham, fall between the dates of the plans used here. The lap and the banking are recorded; its place in the recreation ground, its direction and the stand are estimates, and the swimming pool, tennis courts and offices are left out.",
                              "Boleyn Castle follows the plan of 1893; its heights and roofs are estimates."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print({k: s["triangles"] for k, s in surfaces.items()}, "lap", memorial["lap"], "straight", round(STRAIGHT, 1), "bank", round(float(rise.max()), 2), "road clear", round(works.distance(roads), 1), "pitch falls", boleyn["goals"][0][2], boleyn["goals"][1][2])
    check()


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild the football grounds"
    for k, s in d["surfaces"].items():
        p = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
        assert len(p) == s["vertices"] and np.isfinite(p).all(), k
    assert abs(d["memorial"]["lap"] * 3.5 - 1609.3) < 1
    print("football grounds ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
