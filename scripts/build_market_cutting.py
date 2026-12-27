#!/usr/bin/env python3
"""The Woolwich branch in its cutting at Stratford Market, with High Street over it.

    python3 scripts/build_market_cutting.py      (after build_infrastructure.py, build_borough_railways.py and build_stratford_works.py)

OS five-foot plan, 1893-96: from Southern Junction the line falls between walls, with no slopes drawn beside it, to pass
under Stratford Bridge (High Street, 21.7 ft on the tramway) and the booking office; stairs go down from there to the
platforms. In the flood of 29 November 1897 "the engine beneath the bridge was kept hard at work for hours before the
permanent way was dry" (newspaper cutting, December 1897), so the line lay low enough to need a pump. South of the station it comes up to the level of Bridge Road. The level of the rails comes from
data/maps/woolwich-northern-connection.json. Estimated: how far the walls stand from the rails south of the bridge,
the platforms' length and width, the girders and the parapets.

Writes docs/data/market-cutting.json and the ground cut out for it, applied by docs/market-cutting.js.
"""
import json

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring

from build_royal_docks import OUT, ROOT, polygons
from yard_layer import YARDS, Ground, Inputs, common, level_of

NAME = "market-cutting"
# The walls north of the bridge, read from the plan; x, z.
WEST = [(-251, -979), (-243, -930), (-234, -902), (-222, -884), (-200, -861.5)]
EAST = [(-240, -984), (-229, -966), (-214, -919), (-203, -905), (-190, -875)]
HALF = 6.8  # from the middle of the line to each wall at the station
ROOF = (463, 513)  # chainage under the street and the booking office
PLATFORMS = (520, 655)
SIDE, EDGE, RISE = HALF - 0.1, 1.8 + 1.45, 0.46 + 0.8  # platform: wall, edge beside the rails, height over the formation
UNDERSIDE = 0.62  # the girders and the roadway they carry


def main():
    inputs = Inputs("data/maps/woolwich-northern-connection.json")
    ground = Ground(inputs, YARDS, east=True)
    infra = inputs.json("docs/data/infrastructure.json")
    row = next(r for r in infra["railways"] if r["name"].endswith("northern connection"))
    line = LineString([p[:2] for p in row["route"]])
    st = np.array(row["stations"], float)
    lift = np.array(inputs.json("docs/data/borough-railways.json")["raised"].get(row["name"], [[0, 0]]), float)
    bed = lambda s: np.interp(s, st[:, 5], st[:, 2]) + np.interp(s, lift[:, 0], lift[:, 1], left=0, right=0)
    along = lambda p: shapely.line_locate_point(line, shapely.points(np.asarray(p, float)))
    level = ground.level(line.buffer(60))

    def at(s, o):
        a, b = (np.array(line.interpolate(v).coords[0]) for v in (max(s - 0.5, 0), s + 0.5))
        u = (b - a) / np.hypot(*(b - a))
        return np.array(line.interpolate(s).coords[0]) + o * np.array([-u[1], u[0]])

    # Where the line comes up to the ground again.
    s = np.arange(560.0, 760, 2)
    middle = level(np.array([at(v, 0) for v in s]))
    end = float(s[np.flatnonzero(middle - bed(s) < 0.12)[0]])
    south = np.arange(ROOF[0], end + 0.1, 3)
    sides = [LineString(np.vstack([WEST if k < 0 else EAST, [at(v, k * w) for v, w in zip(south[2:], np.minimum(HALF, 4.6 + (south[2:] - ROOF[0]) * 0.1))]])) for k in (-1, 1)]
    if Point(at(500, 1)).distance(LineString(EAST)) > Point(at(500, -1)).distance(LineString(EAST)):
        sides = [LineString(np.vstack([way, [at(v, k * w) for v, w in zip(south[2:], np.minimum(HALF, 4.6 + (south[2:] - ROOF[0]) * 0.1))]])) for k, way in ((1, WEST), (-1, EAST))]
    cut = Polygon(np.vstack([sides[0].coords, np.array(sides[1].coords)[::-1]]))
    assert cut.is_valid, shapely.is_valid_reason(cut)
    works = polygons(inputs.json("docs/data/stratford-works.json")["envelope"])
    cut = max(shapely.get_parts(cut.difference(works)), key=lambda g: g.area)
    roof = substring(line, *ROOF).buffer(30, cap_style="flat").intersection(cut)

    # The hollow left under the old bank north of High Street is made good, level between the ground on its sides.
    area = substring(line, 345, ROOF[0] + 7).buffer(30, cap_style="flat")
    soups = [np.asarray(q, float) for q in (*ground.parts.values(), *ground.surfaces) if len(q)]
    faces = [shapely.polygons(q[:, :, [0, 2]]) for q in soups]
    keep = [shapely.intersects(f, area) for f in faces]
    near = np.concatenate([q[k] for q, k in zip(soups, keep)])
    plan = np.concatenate([f[k] for f, k in zip(faces, keep)])
    low = near[:, :, 1].max(1) < 1.2  # the floor of the first model
    covered = shapely.union_all(plan[~low]).buffer(0.02)
    river = inputs.json("docs/data/river-system-1900.json")
    water = shapely.union_all([polygons(river[k]) for k in ("waterPolygons", "tidalWaterPolygons")])
    hollow = shapely.union_all([g for g in shapely.get_parts(area.difference(covered).difference(water.buffer(0.5))) if g.geom_type == "Polygon" and g.area > 3])
    rim = shapely.get_coordinates(shapely.segmentize(hollow.boundary, 4))
    rim = rim[shapely.contains_xy(area.buffer(-1), *rim.T)]
    out = np.array([rim + 0.35 * np.array([np.cos(a), np.sin(a)]) for a in np.arange(8) * np.pi / 4])
    y = np.array([np.where(shapely.contains_xy(covered, *o.T), level(o), np.nan) for o in out])
    ok = np.isfinite(y).any(0)
    rim, rim_y = rim[ok], np.nanmax(y[:, ok], 0)

    def made(p):
        w = 1 / (((np.asarray(p, float)[:, None] - rim) ** 2).sum(2) + 0.3) ** 1.25
        return (w * rim_y).sum(1) / w.sum(1)

    def triangles(g, step, height):
        g = shapely.segmentize(g, step)
        inner = np.stack(np.meshgrid(np.arange(g.bounds[0], g.bounds[2], step), np.arange(g.bounds[1], g.bounds[3], step)), -1).reshape(-1, 2)
        inner = inner[shapely.contains_xy(g.buffer(-step * 0.4), *inner.T)]
        soup = []
        cells = shapely.get_parts(shapely.delaunay_triangles(shapely.MultiPoint(np.vstack([shapely.get_coordinates(g), inner]))))
        for t in shapely.get_parts(shapely.intersection(cells, g)):
            for q in shapely.get_parts(t):
                if q.geom_type == "Polygon" and q.area > 1e-3:
                    for v in shapely.get_parts(shapely.constrained_delaunay_triangles(q)):
                        c = shapely.get_coordinates(v)[:3]
                        if np.cross(c[1] - c[0], c[2] - c[0]) > 0:
                            c = c[::-1]
                        soup.append(np.column_stack([c[:, 0], height(c), c[:, 1]]))
        return np.concatenate(soup)

    top = lambda p: np.where(shapely.contains_xy(hollow.buffer(0.6), *np.asarray(p, float).T), made(p), level(p))
    floor = triangles(cut, 4, lambda p: np.minimum(bed(along(p)) - 0.04, top(p) - 0.02))
    fill = triangles(hollow.difference(cut), 4, made) if hollow.difference(cut).area > 1 else np.zeros((0, 3))
    walls = []
    for side in (LineString(cut.exterior.coords).difference(works.buffer(0.4)),):
        for part in shapely.get_parts(side):
            c = shapely.get_coordinates(shapely.segmentize(part, 3))
            up, down = top(c), bed(along(c)) - 0.3
            for i in range(len(c) - 1):
                if max(up[i] - down[i], up[i + 1] - down[i + 1]) > 0.4:
                    walls.append([*c[i], down[i], up[i], *c[i + 1], down[i + 1], up[i + 1]])
    # The roof over the line carries the street and the booking office: a slab, with a girder and parapet at each mouth.
    roof_y = level_of(21.7)
    mouths = []
    for v in ROOF:
        chord = LineString([at(v, -40), at(v, 40)]).intersection(cut)
        chord = max(shapely.get_parts(chord), key=lambda g: g.length)
        mouths.append(np.round(chord.coords, 2).tolist())
    cuts = ground.cut(NAME, cut, ("background", "thames", "system", "seam", "dockshore"))
    # The flat ground under the whole model lies above the floor of the cutting.
    base = []
    for i, rings in enumerate(inputs.json("docs/data/borough-railways.json")["replacementBaseGround"]):
        g = Polygon(rings[0], rings[1:])
        if g.intersects(cut):
            base.append([i, [[np.round(q.coords, 3).tolist() for q in (v.exterior, *v.interiors)] for v in shapely.get_parts(shapely.make_valid(g).difference(cut)) if v.geom_type == "Polygon" and v.area > 0.01]])
    np.asarray(floor, "<f4").tofile(OUT / f"{NAME}.floor.f32")
    deck = triangles(roof, 4, lambda p: np.full(len(p), roof_y - 0.06))
    np.asarray(deck, "<f4").tofile(OUT / f"{NAME}.deck.f32")
    np.asarray(fill, "<f4").tofile(OUT / f"{NAME}.fill.f32")
    platforms = []
    for k in (-1, 1):
        s = np.arange(PLATFORMS[0], PLATFORMS[1] + 0.1, 3)
        platforms.append([[*at(v, k * EDGE), *at(v, k * SIDE), float(bed(v) + RISE)] for v in s])
    result = {**common(ground, inputs), "groundCuts": cuts, "baseGround": base, "cut": np.round(cut.exterior.coords, 2).tolist(), "chainage": [345, round(end, 1)], "walls": np.round(walls, 2).tolist(),
              "roof": {"ring": np.round(roof.exterior.coords, 2).tolist(), "mouths": mouths, "underside": round(roof_y - UNDERSIDE, 3), "road": round(roof_y, 3)},
              "platforms": [np.round(p, 3).tolist() for p in platforms],
              "limitations": ["The depth of the cutting is set by the road above it, 21.7 ft, and an assumed 13 ft 4 in under the girders.", "Platforms, walls and girders are estimates; the waiting rooms and stairs are not drawn."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print("cut", round(cut.area), "m2 to", end, "hollow", round(hollow.area), "walls", len(walls), "deepest", round(max(w[3] - w[2] for w in walls), 2), "bed", [round(float(bed(v)), 2) for v in (351, 400, 450, 500, 600, end)],
          "clear", round(roof_y - UNDERSIDE - float(bed(480)) - 0.46, 2), "roof ground", level(np.array([at(v, 0) for v in (463, 475, 490, 513)])).round(2))


if __name__ == "__main__":
    main()
