"""Costers' barrows and stalls in Angel Lane and Victoria Dock Road, from data/maps/street-stalls-1907.txt.

What is known and what is guessed: scenes/street-stalls/SOURCES.md. Run after the streets (build_south_transport.py, build_north_streets.py)."""
import argparse
import json

import numpy as np
import shapely
from shapely.geometry import LineString, Point, box

from build_canning_town import surface
from build_royal_docks import OUT, ROOT, sha
from yard_layer import Inputs, points, read

NAME, REGISTER = "street-stalls", "data/maps/street-stalls-1907.txt"


def build():
    inputs, reg = Inputs(REGISTER), read(REGISTER)
    streets = [s for f in ("south-transport", "north-streets") for s in inputs.json(f"docs/data/{f}.json")["streets"] if len(s["route"]) > 1]
    rng, stalls = np.random.default_rng(1907), []
    for name, side, count, a, z in reg["stalls"]:
        a, z = points(a)[0], points(z)[0]
        line = min((LineString([q[:2] for q in s["route"]]) for s in streets if s["name"] == name), key=lambda l: l.distance(Point(a)) + l.distance(Point(z)))
        others = shapely.union_all([LineString([q[:2] for q in s["route"]]) for s in streets if s["name"] != name and LineString([q[:2] for q in s["route"]]).distance(line) < 5])
        t0, t1 = line.project(Point(a)), line.project(Point(z))
        level = surface(inputs, box(*line.bounds).buffer(40), "south-transport", "north-streets")
        for t in np.linspace(t0, t1, int(count)) + rng.uniform(-2.5, 2.5, int(count)):
            p, q = np.array(line.interpolate(t - 1).coords[0]), np.array(line.interpolate(t + 1).coords[0])
            u = (q - p) / np.hypot(*(q - p))
            c = (p + q) / 2 + np.array([-u[1], u[0]]) * float(side)
            if others.distance(Point(c)) < 6:  # not across the mouth of a side street
                continue
            away = np.arctan2(u[1], u[0]) + (0 if float(side) > 0 else np.pi)
            stalls.append({"at": np.round(c, 2).tolist(), "y": round(float(level(c)), 2), "turn": round(float(away + rng.normal(0, 0.05)), 3),
                           "goods": int(rng.integers(0, 5)), "awning": bool(rng.random() < 0.5), "street": name})
    result = {"schemaVersion": 1, "inputHashes": inputs.hashes(), "stalls": stalls,
              "views": [{"id": "angel-lane-market", "name": "Stalls in Angel Lane", "position": [-24, 9.4, -1160], "target": [-50, 6.5, -1230], "fov": 60},
                        {"id": "victoria-dock-road-market", "name": "Barrows in Victoria Dock Road", "position": [560, 2.6, 1862], "target": [600, 0.5, 1935], "fov": 60}],
              "limitations": ["The study names the streets and says the barrows stood along the side of the road. The place of each, its goods and its awning are guesses."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":"), ensure_ascii=False) + "\n")
    print("street stalls:", {n: sum(s["street"] == n for s in stalls) for n in ("Angel Lane", "Victoria Dock Road")}, sorted({s["y"] for s in stalls})[::6])


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(ROOT / path) == digest, f"{path} changed: run build_street_stalls.py"
    assert len(d["stalls"]) > 25 and all(np.isfinite([*s["at"], s["y"]]).all() and -3 < s["y"] < 15 for s in d["stalls"])
    print("street stalls ok:", len(d["stalls"]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
