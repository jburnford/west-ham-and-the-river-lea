"""East London Cemetery about 1900: drives, walks, planted rounds, graves, the gate and the lodge.

The layout is read from the OS five-foot plan of 1893-96 (data/maps/east-london-cemetery-1893.txt). The plan prints no graves or
trees, so every stone, mound and tree here is a guess: scenes/east-london-cemetery/SOURCES.md. Laid over the drawn ground.
"""
import argparse
import json

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

from build_north_streets import split
from build_royal_docks import OUT, ROOT, sha
from yard_layer import YARDS, Ground, Inputs, common, points, read

NAME = "east-london-cemetery"
REGISTER = "data/maps/east-london-cemetery-1893.txt"
LIFT = 0.1
# Columns of a grave: x, z, ground, turn, size, kind. Kinds: 0 mound without a stone, 1 round-headed stone, 2 pointed stone, 3 cross,
# 4 kerb and ledger, 5 obelisk or draped urn on a pedestal.
STONES = 6


def build():
    inputs, reg = Inputs(REGISTER), read(REGISTER)
    rng = np.random.default_rng(1872)
    poly = lambda t: Polygon(points(t)).buffer(0)
    land = poly(reg["ground"][0][0])
    ground = Ground(inputs, YARDS, east=True)
    level = ground.level(land.buffer(30))
    at = lambda xz: np.round(level(np.asarray(xz, float).reshape(-1, 2)), 2)
    surfaces = {}

    def lay(stem, area, lift, step=5.0):
        x0, z0, x1, z1 = area.bounds
        cells = [shapely.box(x, z, x + step, z + step) for x in np.arange(x0, x1, step) for z in np.arange(z0, z1, step)]
        t = np.concatenate([split(g) for g in shapely.intersection([c for c in cells if c.intersects(area)], area) if not g.is_empty and g.area > 0.01])
        t = np.dstack([t[..., 0], level(t.reshape(-1, 2)).reshape(-1, 3) + lift, t[..., 1]])
        turn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1]
        t[turn < 0] = t[turn < 0][:, [0, 2, 1]]
        v, i = np.unique(np.round(t.reshape(-1, 3), 3), axis=0, return_inverse=True)
        files = [f"{NAME}.{stem}.f32", f"{NAME}.{stem}.u32.bin"]
        v.astype("<f4").tofile(OUT / files[0])
        i.ravel().astype("<u4").tofile(OUT / files[1])
        surfaces[stem] = {"positionFile": files[0], "indexFile": files[1], "vertices": len(v), "triangles": len(t), "squareMetres": round(area.area)}

    town = inputs.json("docs/data/plaistow.json")["buildings"]
    chapels = [b for b in town if b.get("name", "").startswith("East London Cemetery")]
    assert len(chapels) == 2
    lodge = poly(reg["lodge"][0][0])
    built = shapely.union_all([Polygon(b["footprint"]) for b in town if Polygon(b["footprint"]).intersects(land)] + [lodge])

    walks = {n: LineString(points(l)) for n, _, l in reg["path"]}
    rounds = [(n, *points(c)[0], float(r), float(q)) for n, c, r, q in reg["round"]]
    beds = shapely.union_all([Point(x, z).buffer(q) for _, x, z, _, q in rounds if q] + [poly(o) for o, in reg["plot"]]).difference(built)
    drives = shapely.union_all([walks[n].buffer(float(w) / 2, cap_style="flat") for n, w, _ in reg["path"]] + [Point(x, z).buffer(r) for _, x, z, r, _ in rounds] + [poly(reg["court"][0][0])])
    drives = drives.buffer(1.2).buffer(-1.2).difference(beds).difference(built).intersection(land.buffer(1.5))
    apron = poly(reg["apron"][0][0]).difference(land)
    lay("drives", drives.union(apron), LIFT)
    lay("beds", beds.buffer(-0.35), LIFT * 0.8)

    # ---------- Graves: they lie east and west, heads to the west, in columns beside the walks, as they do today ----------
    side = np.array([146.0, -30.0]) / np.hypot(146, 30)  # along a grave, from its head: the line of the cross avenues
    axis = np.array([-side[1], side[0]])  # down a column, from one grave to the next
    middle = np.array([936.0, 377.0])
    room = land.buffer(-6).difference(drives.buffer(1.7)).difference(beds.buffer(1)).difference(built.buffer(4)).difference(shapely.box(980, 505, 1060, 560))
    main = shapely.union_all([walks[n] for n in ("main drive", "west avenue", "east avenue", "north walk", "cross avenue, west", "cross avenue, east", "west drive", "north drive")])
    graves = []
    for row in np.arange(-260, 260, 2.75):
        for step in np.arange(-260, 260, 1.4):
            q = middle + side * row + axis * step
            p = Point(q)
            if not room.contains(p):
                continue
            d = main.distance(p)
            # The west and the far corners had few graves yet: the plan leaves them without walks.
            far = np.clip((Point(936, 410).distance(p) - 95) / 90, 0, 1)
            block = np.sin(row / 17.0 + 1.3) * np.sin(step / 23.0) * 0.16
            if rng.random() > (0.46 + 0.42 * np.exp(-d / 9) + block) * (1 - 0.86 * far):
                continue
            stone = rng.random() < 0.16 + 0.6 * np.exp(-d / 7)
            kind = 0
            if stone:
                kind = int(rng.choice([1, 2, 3, 4, 5], p=[0.12, 0.1, 0.23, 0.33, 0.22] if d < 6.5 else [0.42, 0.2, 0.17, 0.18, 0.03] if d < 12 else [0.56, 0.23, 0.13, 0.07, 0.01]))
            q = q + rng.normal(0, 0.07, 2)
            graves.append([*q, 0, np.arctan2(-axis[1], -axis[0]) + rng.normal(0, 0.035), rng.uniform(0.8, 1.2), kind])
    graves = np.array(graves)
    graves[:, 2] = at(graves[:, :2])
    graves.astype("<f4").tofile(OUT / f"{NAME}.graves.f32")

    # ---------- Planting, all of it guessed: young trees along the drives, evergreens in the rounds and among the graves ----------
    plants = []
    for n in ("main drive", "west avenue", "east avenue", "cross avenue, west", "cross avenue, east", "north walk"):
        line = walks[n]
        for s in np.arange(9, line.length - 5, 15):
            a, b = np.array(line.interpolate(s - 1).coords[0]), np.array(line.interpolate(s + 1).coords[0])
            u = (b - a) / np.linalg.norm(b - a)
            for k in (-1, 1):
                q = (a + b) / 2 + np.array([-u[1], u[0]]) * k * 4.3
                if room.buffer(1.5).contains(Point(q)) and rng.random() < 0.9:
                    h = rng.uniform(5.5, 8)
                    plants.append([*q, h, h * rng.uniform(0.28, 0.34), 0])
    for g in shapely.get_parts(beds.buffer(-1.1)):
        x0, z0, x1, z1 = g.bounds
        q = rng.uniform((x0, z0), (x1, z1), (900, 2))
        q = q[shapely.contains_xy(g, *q.T)][: max(3, int(g.area / 7))]
        for k, v in enumerate(q):
            fir = k % 5 == 0
            h = rng.uniform(3, 5) if fir else rng.uniform(0.9, 1.6)
            plants.append([*v, h, h * 0.2 if fir else h * 1.1, 1 if fir else 2])
    pick = graves[rng.permutation(len(graves))[:150]]
    for g in pick:
        q = g[:2] - side * 0.45
        if room.contains(Point(q)):
            h = rng.uniform(2.2, 5)
            plants.append([*q, h, h * 0.19 if rng.random() < 0.6 else h * 0.4, 1 if rng.random() < 0.6 else 2])
    plants = np.array(plants)
    plants = np.column_stack([plants[:, :2], at(plants[:, :2]), plants[:, 2:]])
    plants.astype("<f4").tofile(OUT / f"{NAME}.plants.f32")

    line = lambda t: [[*p, float(y)] for p, y in zip(np.round(points(t), 2).tolist(), at(points(t)))]
    dense = lambda t: np.array(shapely.segmentize(LineString(points(t)), 2.4).coords)
    glass = [{"a": points(a)[0], "b": points(b)[0], "width": float(w), "y": float(at(points(a))[0])} for a, b, w in reg["glass"]]
    ring = lambda g: np.round(np.array(g.exterior.coords)[:-1], 2).tolist()
    result = {**common(ground, inputs), "surfaces": surfaces,
              "graves": {"file": f"{NAME}.graves.f32", "count": len(graves), "columns": ["x", "z", "ground", "turn", "size", "kind"]},
              "plants": {"file": f"{NAME}.plants.f32", "count": len(plants), "columns": ["x", "z", "ground", "height", "radius", "kind: 0 broad-leaved, 1 evergreen spire, 2 bush"]},
              "piers": [{"at": points(p)[0], "y": float(at(points(p))[0])} for p, in reg["pier"]],
              "walls": [np.round(np.column_stack([dense(w), at(dense(w))]), 2).tolist() for w, in reg["wall"]],
              "lodge": {"ring": ring(lodge), "y": float(at(ring(lodge)).max())}, "glass": glass,
              "chapels": [{"name": b["name"], "at": [b["x"], b["z"]], "ring": b["footprint"], "bounds": b["localBounds"], "turn": b["rotation"], "y": b["baseHeight"], "height": b["height"], "rise": b["roofRise"]} for b in chapels],
              "acres": round(land.area / 4046.86, 1),
              "views": [{"id": "east-london-cemetery-gate", "name": "East London Cemetery — the gate in Grange Road", "position": [977, 2.6, 572], "target": [969, 2.4, 545], "fov": 60},
                        {"id": "east-london-cemetery", "name": "East London Cemetery from the air", "position": [985, 75, 640], "target": [936, 0, 410], "fov": 60},
                        {"id": "east-london-cemetery-chapels", "name": "East London Cemetery — the two chapels", "position": [952, 3.2, 428], "target": [937, 4, 380], "fov": 60}],
              "limitations": ["The drives, rounds, chapels, lodge and gate follow the plan of 1893-96.",
                              "No record was found of where the graves lay or what stood on them, and the plan prints no trees: all are guesses, and no stone stands for a real person.",
                              "The memorials to the Princess Alice (1878) and Albion (1898) disasters are not drawn, because their places and first appearance were not found."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":"), ensure_ascii=False) + "\n")
    kinds = np.bincount(graves[:, 5].astype(int), minlength=STONES).tolist()
    print(f"east london cemetery: {result['acres']} acres, {len(graves)} graves {kinds}, {len(plants)} plants, ground {graves[:, 2].min():.1f} to {graves[:, 2].max():.1f}")


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(ROOT / path) == digest, f"{path} changed: run build_east_london_cemetery.py"
    print("east london cemetery ok")


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--check", action="store_true")
    check() if a.parse_args().check else build()
