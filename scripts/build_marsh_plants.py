"""Where reeds, sedge and rough grass stand on the marshes: ditch margins, saltings and rough pasture.

The places are read from the plan of 1893-96 (data/maps/marsh-plants-1893.txt and the two ditch registers). Which plants grew
there, how thickly and how tall is a guess. Heights are found by the page (docs/marsh-plants.js) on the ground it draws.
Run after build_river_network.py and build_marsh_ditches.py.
"""
import json
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[1]
REGISTER = ROOT / "data/maps/marsh-plants-1893.txt"
OUT = ROOT / "docs/data"
REED, SEDGE = 0, 1
STEP = 1.3  # metres between plants along a ditch
PATCH = 14  # metres: reeds come in stands of about this length


def patches(xz, rng, size=PATCH):
    """Smooth noise from 0 to 1, so that plants stand in clumps and open water shows between them."""
    grid = rng.random((512, 512))
    p = np.asarray(xz) / size + 200
    i = np.floor(p).astype(int)
    f = p - i
    f = f * f * (3 - 2 * f)
    at = lambda a, b: grid[(i[:, 0] + a) % 512, (i[:, 1] + b) % 512]
    return (at(0, 0) * (1 - f[:, 0]) + at(1, 0) * f[:, 0]) * (1 - f[:, 1]) + (at(0, 1) * (1 - f[:, 0]) + at(1, 1) * f[:, 0]) * f[:, 1]


def build():
    rng = np.random.default_rng(1893)
    network = json.loads((OUT / "river-network.json").read_text())["marshDitches"]
    south = json.loads((OUT / "marsh-ditches.json").read_text())
    area = lambda polygons: shapely.union_all([Polygon(p[0], p[1:]).buffer(0) for p in polygons])
    ditches = shapely.union_all([area([p for f in network["features"] for p in f["renderPolygons"]]), area(south["envelope"])])
    rows = []

    def add(xz, kind, height, where):
        n = len(xz)
        rows.append(np.column_stack([xz, np.broadcast_to(kind, n), height, rng.random(n) * np.pi, np.full(n, where)]))

    # Along the wet foot of each bank: a third in reeds, the rest in low sedge with gaps.
    line = ditches.buffer(-0.45).boundary
    xz = np.array([(p.x, p.y) for p in shapely.line_interpolate_point(line, np.arange(0, line.length, STEP))])
    xz += rng.normal(0, 0.16, xz.shape)
    thick = patches(xz, rng)
    reed, sedge = thick > 0.6, (thick <= 0.6) & (rng.random(len(xz)) < 0.55)
    add(xz[reed], REED, 1.1 + 0.8 * rng.random(reed.sum()), 0)
    add(xz[sedge], SEDGE, 0.35 + 0.35 * rng.random(sedge.sum()), 0)

    names = []
    for row in REGISTER.read_text().splitlines():
        if not row or row.startswith("#"):
            continue
        what, name, outline = (c.strip() for c in row.split("|"))
        shape = Polygon([tuple(map(float, p.split(","))) for p in outline.split()]).buffer(0)
        gap = 1.7 if what == "salting" else 4.5
        x0, z0, x1, z1 = shape.bounds
        X, Z = np.meshgrid(np.arange(x0, x1, gap), np.arange(z0, z1, gap))
        q = np.column_stack([X.ravel(), Z.ravel()]) + rng.uniform(-gap / 2, gap / 2, (X.size, 2))
        q = q[shapely.contains_xy(shape, *q.T) & ~shapely.contains_xy(ditches, *q.T)]
        thick = patches(q, rng, 18)
        reed = (thick > 0.45) & (what == "salting")
        sedge = ~reed & (rng.random(len(q)) < 0.6)
        add(q[reed], REED, 1.0 + 0.8 * rng.random(reed.sum()), 1 if what == "salting" else 2)
        add(q[sedge], SEDGE, 0.3 + 0.35 * rng.random(sedge.sum()), 1 if what == "salting" else 2)
        names.append({"kind": what, "name": name, "hectares": round(shape.area / 1e4, 2)})
    plants = np.concatenate(rows)
    plants[rng.permutation(len(plants))].astype("<f4").tofile(OUT / "marsh-plants.f32")
    (OUT / "marsh-plants.json").write_text(json.dumps({
        "file": "marsh-plants.f32", "columns": ["x", "z", "kind", "height", "turn", "where"], "count": len(plants),
        "kinds": ["reed", "sedge or rough grass"], "where": ["ditch", "salting", "rough pasture"], "places": names,
        "limitations": ["The plan shows where the ground was marsh or rough pasture. Which plants grew there, how thickly and how tall is a guess.",
                        "No source found so far puts grazing animals on these fields around 1900, so none are drawn."]}, indent=1, ensure_ascii=False) + "\n")
    print(f"marsh plants: {len(plants)} ({int((plants[:, 2] == REED).sum())} reeds), {ditches.area / 1e4:.1f} ha of ditch, {sum(n['hectares'] for n in names):.1f} ha of saltings and rough pasture")


if __name__ == "__main__":
    build()
