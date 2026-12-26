"""West Ham Park about 1900: its walks, trees, planted beds, railings, gates and buildings.

Read from the OS five-foot plan of 1893-96: data/maps/west-ham-park-1893.txt, and the plan's own tree symbols in
data/maps/west-ham-park-trees-1893.txt. What is known and what is guessed: scenes/west-ham-park/SOURCES.md.
Laid over the drawn ground. Run after build_north_streets.py.
"""
import argparse
import json

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

from build_north_streets import split
from build_royal_docks import OUT, ROOT, sha
from yard_layer import YARDS, Ground, Inputs, common, points, read

NAME = "west-ham-park"
REGISTER, TREES = "data/maps/west-ham-park-1893.txt", "data/maps/west-ham-park-trees-1893.txt"
LIFT = 0.1  # walks lie this far above the drawn ground, so that the grass does not show through


def build():
    inputs, reg = Inputs(REGISTER, TREES), read(REGISTER)
    rng = np.random.default_rng(1874)
    park = Polygon(points(reg["park"][0][0]))
    assert park.is_valid and abs(park.area / 4046.86 - 67.24) < 2, "the 25-inch plan gives the park 67.24 acres"
    ground = Ground(inputs, YARDS, east=True)
    level = ground.level(park.buffer(20))
    at = lambda xz: np.round(level(np.asarray(xz, float).reshape(-1, 2)), 2)
    surfaces = {}

    def lay(stem, area, lift, step=4.0):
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

    walks = {n: LineString(points(l)) for n, _, l in reg["path"]}
    paths = shapely.union_all([walks[n].buffer(float(w) / 2) for n, w, _ in reg["path"]] + [Point(float(x), float(z)).buffer(float(r)) for x, z, r, _ in reg["round"]])
    grass = shapely.union_all([Point(float(x), float(z)).buffer(float(h)) for x, z, _, h in reg["round"] if float(h)])
    paths = paths.buffer(1).buffer(-1).difference(grass).intersection(park.buffer(3))
    lay("paths", paths, LIFT)

    # ---------- Trees ----------
    drive, avenues = walks["main drive"], shapely.union_all([l for n, l in walks.items() if "avenue" in n])
    trees, bushes = [], []
    rows = [r.split() for r in (ROOT / TREES).read_text().splitlines() if r and not r.startswith("#")]
    low = np.array([[float(x), float(z)] for k, x, z in rows if k != "tree"])
    for kind, *xz in rows:
        p = Point(*map(float, xz))
        if kind == "fir" and (np.hypot(*(low - p.coords[0]).T) < 6).sum() > 3:  # dark signs close together in a bed are evergreen bushes
            kind = "shrub"
        clear = paths.buffer(0.7)
        if clear.contains(p):  # the walks are read to about a metre: the tree stands on the edge
            q = shapely.shortest_line(p, clear.boundary)
            assert q.length < 4, f"{kind} at {xz} stands in a walk"
            p = Point(q.coords[1])
        if kind == "shrub":
            bushes.append((p.x, p.y))
            continue
        d, a, edge = drive.distance(p), avenues.distance(p), park.exterior.distance(p)
        # Planted with the park or later, except along the old drive and out in the old parkland: ages are guesses.
        tall = 9.5 if kind == "fir" else 13 if d < 9 else 9 if a < 7 else 8 if edge < 26 else 13
        h = tall * rng.uniform(0.86, 1.14)
        trees.append([p.x, p.y, h, h * (0.2 if kind == "fir" else rng.uniform(0.3, 0.37)), 1 if kind == "fir" else 0])
    for n, outline in reg["shrubbery"]:
        g = Polygon(points(outline)).buffer(-1.5)
        x0, z0, x1, z1 = g.bounds
        q = rng.uniform((x0, z0), (x1, z1), (4000, 2))
        bushes += q[shapely.contains_xy(g, *q.T)][:int(n)].tolist()
    trees, bushes = np.array(trees), np.array(bushes)
    trees = np.column_stack([trees[:, :2], at(trees[:, :2]), trees[:, 2:]])
    size = rng.uniform(0.8, 1.35, len(bushes))
    bushes = np.column_stack([bushes, at(bushes), size * rng.uniform(1.2, 1.7, len(bushes)), size, np.full(len(bushes), 2)])
    np.concatenate([trees, bushes]).astype("<f4").tofile(OUT / f"{NAME}.trees.f32")
    # Beds are dug wherever the plan draws bushes close together; their edges are rounded off here.
    beds = shapely.union_all([Point(p[:2]).buffer(3) for p in bushes] + [Polygon(points(o)) for _, o in reg["shrubbery"]]).buffer(1.5).buffer(-2.3).difference(paths.buffer(0.3)).intersection(park.buffer(-0.4))
    lay("beds", shapely.union_all([g for g in shapely.get_parts(beds) if g.area > 12]), LIFT * 0.8)

    # ---------- Railings and gates ----------
    gates = [{"name": n, "at": [float(x), float(z)], "along": (np.array(points(a)[0]) / np.hypot(*points(a)[0])).round(4).tolist(), "carriage": float(c), "side": float(s)} for n, x, z, a, c, s in reg["gate"]]
    for g in gates:
        g["y"] = float(at([g["at"]])[0])
        g["half"] = round(g["carriage"] / 2 + (g["side"] + 0.6 if g["side"] else 0) + 0.3, 2)
        assert park.exterior.distance(Point(g["at"])) < 4, g["name"]
    gaps = shapely.union_all([LineString([np.array(g["at"]) - np.array(g["along"]) * (g["half"] + 0.2), np.array(g["at"]) + np.array(g["along"]) * (g["half"] + 0.2)]).buffer(3.2, cap_style="flat") for g in gates])
    houses = shapely.union_all([Polygon(b["footprint"]).buffer(0.3) for b in inputs.json("docs/data/upton.json")["buildings"] if len(b["footprint"]) > 2])

    def run(line, step=2.4):
        out = []
        for part in shapely.get_parts(line):
            if part.length > 0.8:
                c = shapely.get_coordinates(shapely.segmentize(part, step))
                out.append(np.column_stack([c, at(c)]).round(2).tolist())
        return out

    merged = shapely.line_merge(park.exterior.difference(gaps).difference(houses))
    streets = run(merged)
    inner = [{"height": float(h), "lines": run(LineString(points(l)).difference(houses))} for h, l in reg["railing"]]
    numbers = lambda k: [[float(v) for v in r] for r in reg[k]]
    place = lambda r: {"at": r[:2], "y": float(at([r[:2]])[0]), "size": r[2:]}
    fountains = [{"at": [float(x), float(z)], "y": float(at([[float(x), float(z)]])[0]), "kind": k} for x, z, k in reg["fountain"]]
    bandstand = place(numbers("bandstand")[0])
    ring = Point(bandstand["at"]).buffer(bandstand["size"][1]).exterior.difference(Point(bandstand["at"][0] - bandstand["size"][1], bandstand["at"][1]).buffer(1.6))
    inner.append({"height": 1.1, "lines": run(shapely.line_merge(ring))})
    result = {**common(ground, inputs), "surfaces": surfaces, "trees": {"file": f"{NAME}.trees.f32", "count": len(trees) + len(bushes), "columns": ["x", "z", "ground", "height", "radius", "kind: 0 broad-leaved, 1 fir, 2 bush"]},
              "railings": streets, "inner": inner, "gates": gates, "fountains": fountains, "bandstand": bandstand, "refreshment": place(numbers("refreshment")[0]), "urinals": [place(r) for r in numbers("urinal")],
              "acres": round(park.area / 4046.86, 1),
              "views": [{"id": "west-ham-park-gate", "name": "West Ham Park — the Upton Lane gate", "position": [1480, 9.6, -861], "target": [1440, 9.2, -883], "fov": 60},
                        {"id": "west-ham-park", "name": "West Ham Park from the air", "position": [1500, 110, -640], "target": [1240, 0, -930], "fov": 60},
                        {"id": "west-ham-park-bandstand", "name": "West Ham Park — the bandstand and refreshment house", "position": [1200, 10.5, -862], "target": [1240, 8, -892], "fov": 60}],
              "limitations": ["Every tree stands where the plan of 1893-96 prints a tree. Their kinds, heights and ages are guesses; plane and lime are recorded for the avenues.",
                              "The bandstand of 1882, the refreshment house and the urinals follow their plans; no picture of them was found, so their looks are guesses.",
                              "The main gate follows a postcard of the early 1900s. The other gates are drawn like it."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(f"west ham park: {result['acres']} acres, {len(trees)} trees, {len(bushes)} bushes, {sum(l.length for l in walks.values()):.0f} m of walks, railings {merged.length:.0f} m, ground {trees[:, 2].min():.1f} to {trees[:, 2].max():.1f}")


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(ROOT / path) == digest, f"{path} changed: run build_west_ham_park.py"
    t = np.fromfile(OUT / d["trees"]["file"], "<f4").reshape(-1, 6)
    assert len(t) == d["trees"]["count"] and np.isfinite(t).all() and 1100 < (t[:, 5] == 0).sum() < 1160, "trees"
    assert 4 < t[:, 2].min() and t[:, 2].max() < 10.5, "the park lies 26 to 36 feet up on the plan"
    print("west ham park ok")


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--check", action="store_true")
    build() if not a.parse_args().check else None
    check()
