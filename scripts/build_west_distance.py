"""Plain rows of houses beyond the North London Railway, so that the streets of the west bank do not end at open ground.

Each mapped building of 1893-96 up to REACH metres outside the ground of lea-west-1893.txt becomes a block with a pitched roof; no
doors, windows or streets. Writes docs/data/west-distance.f32: middle x,z, direction x,z, half length, half width, ground, eaves, ridge.
Run after build_north_streets.py.
"""
import json

import numpy as np
import shapely
from shapely.geometry import shape
from shapely.strtree import STRtree

import trace_west_streets  # noqa: F401  (sets the area the mapped buildings are read for)
from build_canning_town import BOROUGH, WEST
from build_royal_docks import OUT, ROOT
from trace_south_streets import E0, N0, footprints
from yard_layer import YARDS, Ground, Inputs, write

NAME, REACH = "west-distance", 520


def blocks(shapes):
    """A straight row as one block, anything else house by house, its ridge along the row."""
    joined = shapely.get_parts(shapely.union_all(shapely.buffer(shapes, 0.25)))
    tree, out = STRtree(shapes), []
    for row in joined:
        rect = shapely.minimum_rotated_rectangle(row)
        parts = [row] if row.area > 0.74 * rect.area else [shapes[i] for i in tree.query(row, predicate="intersects") if shapes[i].area > 22]
        c = shapely.get_coordinates(rect)
        way = max((c[1] - c[0], c[2] - c[1]), key=lambda d: np.hypot(*d))
        for g in parts:
            u = way / np.hypot(*way)
            if g is not row and g.area > 160:  # a large building lies along its own length
                c = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
                u = max((c[1] - c[0], c[2] - c[1]), key=lambda d: np.hypot(*d))
                u = u / np.hypot(*u)
            p = shapely.get_coordinates(g)
            a, b = p @ u, p @ np.array([-u[1], u[0]])
            half = np.array([np.ptp(a), np.ptp(b)]) / 2
            if half.min() < 1.6:
                continue
            fill = min(1, g.area / (4 * half.prod())) ** 0.5
            mid = u * (a.max() + a.min()) / 2 + np.array([-u[1], u[0]]) * (b.max() + b.min()) / 2
            out.append([*mid, *u, *(half * fill), 7.5 if g is not row and g.area > 400 else 5.8])
    return np.array(out)


def main():
    inputs = Inputs(BOROUGH)
    borough = shapely.transform(shape(json.loads((ROOT / BOROUGH).read_text())["features"][0]["geometry"]), lambda p: np.column_stack([p[:, 0] - E0, N0 - p[:, 1]])).buffer(0)
    near = WEST.buffer(REACH).difference(shapely.union_all([WEST, borough.buffer(5)]))
    shapely.prepare(near)
    raised = [g for d in ("hackney-wick", "bow", "bromley", "poplar") for g in inputs.json(f"docs/data/{d}.json")["buildings"]]
    taken = STRtree(shapely.polygons([b["footprint"] for b in raised if len(b["footprint"]) == 4] or [[(0, 0), (1, 0), (0, 1)]]))
    shapes = [g for g in footprints() if g.area > 14 and near.contains(g.centroid) and not len(taken.query(g, predicate="intersects"))]
    houses = [np.array(h["at"]) for d in ("hackney-wick", "bow", "bromley", "poplar") for h in inputs.json(f"docs/data/{d}.json")["houses"]]
    doors = STRtree(shapely.points(houses))
    shapes = [g for g in shapes if not len(doors.query(g, predicate="intersects"))]
    b = blocks(shapes)
    ground = Ground(inputs, YARDS, east=True).level(near.envelope)
    y = ground(b[:, :2])
    b, y = b[y > -0.6], y[y > -0.6]  # not the pontoons and sheds over the water of the Millwall Docks
    b = np.column_stack([b[:, :6], y, y + b[:, 6], y + b[:, 6] + np.minimum(b[:, 5] * 0.55, 3.2)])
    b.astype("<f4").tofile(OUT / f"{NAME}.f32")
    write(NAME, {"schemaVersion": 1, "inputHashes": inputs.hashes(), "blocks": len(b), "file": f"{NAME}.f32"})
    print("west distance ok", len(shapes), "buildings in", len(b), "blocks; ground", y.min().round(1), y.max().round(1))
    assert len(b) > 800 and y.min() > -1.5


if __name__ == "__main__":
    main()
