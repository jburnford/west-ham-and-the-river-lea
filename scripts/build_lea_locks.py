"""Locks and flood gates on the Lea Navigation, the back rivers and the canals: gates, walls, islands and footbridges.

Read from the OS five-foot plan of 1893-96: data/maps/lea-locks-1893.txt. What is known and what is guessed:
scenes/lea-locks/SOURCES.md. Laid over the drawn ground; run after build_borough_railways.py.
"""
import argparse
import json

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon

from build_royal_docks import OUT, ROOT, sha
from yard_layer import YARDS, Ground, Inputs, common, old_channels, points, read

NAME, REGISTER = "lea-locks", "data/maps/lea-locks-1893.txt"


def build():
    inputs, reg = Inputs(REGISTER), read(REGISTER)
    ground = Ground(inputs, YARDS, east=True)
    system = inputs.json("docs/data/river-system-1900.json")
    water = shapely.union_all([old_channels(inputs)] + [Polygon(p[0], p[1:]).buffer(0) for p in system["waterPolygons"]])
    locks = []
    for key, name, shift, coping in reg["lock"]:
        dx, dz = points(shift)[0]
        at = lambda t: [[round(x + dx, 2), round(z + dz, 2)] for x, z in points(t)]
        rows = lambda kind: [r[1:] for r in reg.get(kind, []) if r[0] == key]
        gates = [{"line": at(l), "beam": float(b)} for l, b in rows("gate")]
        walls = [{"width": float(w), "line": at(l)} for w, l in rows("wall")]
        islands = [at(l) for l, in rows("island")]
        bridges = [{"width": float(w), "rise": float(r), "line": at(l)} for w, r, l in rows("bridge")]
        chambers = [{"ring": at(l), "water": float(w), "bed": float(b)} for l, w, b in rows("chamber")]
        aprons = [{"brink": [[*at(q.rsplit(",", 1)[0])[0], float(q.rsplit(",", 1)[1])] for q in b.split()], "toe": at(t)} for b, t in rows("apron")]
        for a in aprons:  # dug wider than the stones, most of all at their foot, so that no earth shows through at the edges
            a["dig"] = np.round(shapely.get_coordinates(Polygon([q[:2] for q in a["brink"]] + a["toe"][::-1]).buffer(2, join_style="mitre").union(LineString(a["toe"]).buffer(7)).simplify(0.1).exterior), 2).tolist()
        assert all(len(a["brink"]) == len(a["toe"]) for a in aprons)
        area = shapely.union_all([LineString(g["line"]) for g in gates]).buffer(20)
        level = ground.level(area)
        # The land beside the lock, a few metres back from the water.
        c = shapely.get_coordinates(shapely.segmentize(shapely.boundary(area.intersection(water.buffer(4))), 2))
        c = c[shapely.distance(water, shapely.points(c)) > 3.5]
        beside = level(c)
        beside = beside[beside > 0.8]
        top = round(float(np.percentile(beside, 60)) + 0.2, 2) if coping == "ground" else float(coping)
        for g in gates:
            f, a, h = np.array(g["line"])
            wide = float(np.hypot(*(h - f)))
            assert 3 < wide < 8.5, f"{name}: a gate {wide:.1f} m wide"
            g["wet"] = round(float(LineString(g["line"]).intersection(water.union(shapely.union_all([Polygon(q["ring"]) for q in chambers]))).length / LineString(g["line"]).length), 2)
        locks.append({"id": key, "name": name, "coping": top, "gates": gates, "walls": walls, "islands": islands, "bridges": bridges, "chambers": chambers, "aprons": aprons})
        print(f"{name}: coping {top}, ground beside {np.percentile(beside, [5, 50, 95]).round(2).tolist()}, gates over water {[g['wet'] for g in gates]}")
    result = {**common(ground, inputs), "locks": locks,
              "views": [{"id": "old-ford-lock", "name": "Old Ford Lock", "position": [-1532, 13, -728], "target": [-1548, 1, -778], "fov": 60},
                        {"id": "bow-lock", "name": "Bow Tidal Lock", "position": [-590, 16, 905], "target": [-618, 1, 862], "fov": 60}],
              "limitations": ["Old Ford Lock is moved 2.25 metres east and the Hertford Union lock about a metre, on to the water as it is drawn.",
                              "The rivers and canals above the tide are drawn at one level, so the gates do not hold back the head of water that they did.",
                              "Gates are drawn shut. Their height, planking and balance beams follow common canal practice, not a survey."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":"), ensure_ascii=False) + "\n")
    print("lea locks:", len(locks), "places,", sum(len(l["gates"]) for l in locks), "pairs of gates")


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(ROOT / path) == digest, f"{path} changed: run build_lea_locks.py"
    print("lea locks inputs ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
