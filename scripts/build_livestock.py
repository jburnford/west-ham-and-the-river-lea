"""Cows on the marsh and in three dairy yards, and the watercress beds at Temple Mills.

Read from the OS five-foot plan and the sources named in scenes/livestock/SOURCES.md: data/maps/livestock-1893.txt.
Laid over the drawn ground, which is not changed; run after build_borough_railways.py.
"""
import argparse
import json

import numpy as np
import shapely
from shapely.geometry import Polygon, box

from build_royal_docks import OUT, ROOT, sha
from yard_layer import YARDS, Ground, Inputs, common, points, read

NAME, REGISTER = "livestock", "data/maps/livestock-1893.txt"
STEP = 7.0


def build():
    inputs, reg, rng = Inputs(REGISTER), read(REGISTER), np.random.default_rng(1896)
    ground = Ground(inputs, YARDS, east=True)

    herds = []
    for key, count, what, outline in reg["herd"]:
        area = Polygon(points(outline))
        level, graze = ground.level(area.buffer(5)), what == "graze"
        x0, z0, x1, z1 = area.bounds
        room = area.buffer(-3 if graze else -0.35)
        apart, cows, heading = (6.0 if graze else 1.9), [], rng.uniform(0, 2 * np.pi)
        # On grass a herd keeps loosely together and mostly faces one way.
        middle = np.array(area.representative_point().coords[0])
        for _ in range(20000):
            if len(cows) == int(count):
                break
            p = rng.normal(middle, (24, 13)) if graze else rng.uniform((x0, z0), (x1, z1))
            if not room.contains(shapely.points(p)) or any(np.hypot(*(p - c[:2])) < apart for c in cows):
                continue
            pose = int(rng.choice(3, p=(0.5, 0.25, 0.25) if graze else (0, 1, 0)))  # 0 grazing, 1 standing, 2 lying
            cows.append([*p.round(2).tolist(), 0, round(float(heading + rng.normal(0, 0.7 if graze else 1.6)), 2), pose, int(rng.choice(4, p=(0.4, 0.3, 0.15, 0.15))), round(float(rng.uniform(0.94, 1.06)), 2)])
        assert len(cows) == int(count), f"{key}: room for only {len(cows)} cows"
        for c, y in zip(cows, level(np.array([c[:2] for c in cows]))):
            c[2] = round(float(y), 3)
        herds.append({"id": key, "cows": cows})
        print(f"{key}: {count} cows, ground {min(c[2] for c in cows)} to {max(c[2] for c in cows)}")

    churns = []
    for count, line in reg["churns"]:
        a, b = points(line)
        at = np.linspace(a, b, int(count))
        churns += [[*p.round(2).tolist(), round(float(y), 3)] for p, y in zip(at, ground.level(box(*at.min(0), *at.max(0)).buffer(4))(at))]

    # Each bed is a strip of shallow water that falls gently with the ground, held in by low banks.
    def strips(rows):
        for north, a, south, b in rows:
            n, s = float(north), float(south)
            a, b = [np.array([float(v) for v in t.split(",")]) for t in (a, b)]
            assert len(a) == len(b)
            t = np.linspace(0, 1, max(2, round((s - n) / STEP) + 1))
            yield n + (s - n) * t, a + np.outer(t, b - a)  # stations, and the lines' x at each of them

    beds, pools = [], []
    level = ground.level(box(-1175, -2030, -1085, -1790))
    for kind, out in (("rank", beds), ("pool", pools)):
        for z, x in strips(reg[kind]):
            wide = np.linspace(0, 1, 40)
            across = np.array([level(np.column_stack([r[0] + (r[-1] - r[0]) * wide, np.full(40, q)])) for q, r in zip(z, x)])
            y = np.median(across, 1)
            assert (np.diff(y) < 0.02).all(), "the water would run uphill"
            print(f"{kind}: water {y[0] + .08:.2f} to {y[-1] + .08:.2f}, ground across it up to {(across.max(1) - y).max():.2f} higher")
            if kind == "pool":
                y[:] = y.max()
            out.append({"z": z.round(2).tolist(), "y": (y + 0.08).round(3).tolist(), "lines": x.T.round(2).tolist()})

    result = {**common(ground, inputs), "herds": herds, "churns": churns, "beds": beds, "pools": pools,
              "views": [{"id": "cress-beds", "name": "Watercress beds, Temple Mills", "position": [-1075, 26, -1775], "target": [-1130, 1, -1890], "fov": 60},
                        {"id": "marsh-cattle", "name": "Cattle on Temple Mills marsh", "position": [-935, 7, -2185], "target": [-975, 2, -2232], "fov": 55}],
              "limitations": ["The number of cows drawn is a guess. Counts of cows at the dairies begin in 1903.",
                              "The Ordnance Survey plan letters neither the cowsheds nor the watercress beds. The beds are named on a plan of 1905.",
                              "A pool south of the beds is not drawn: the river bank as drawn lies partly over it."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":"), ensure_ascii=False) + "\n")
    print("livestock:", sum(len(h["cows"]) for h in herds), "cows,", sum(len(b["lines"]) - 1 for b in beds), "watercress beds")


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(ROOT / path) == digest, f"{path} changed: run build_livestock.py"
    print("livestock inputs ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
