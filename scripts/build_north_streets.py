"""Build the streets of Stratford, Forest Gate, Upton, West Ham and Plaistow, laid over the ground as drawn.

Sources: data/maps/north-streets-1893.geojson (scripts/trace_north_streets.py) and the printed heights of the streets that
climb, data/maps/north-street-levels-1893.txt. The streets meet the railway bridges of build_borough_railways.py, and take
the place of the straight lines first drawn round Stratford; the High Street and the lanes of the mills, which carry their
river bridges, stay as they were. Run after scripts/build_borough_railways.py.
"""
import argparse
import json
import pickle

import numpy as np
import shapely
from scipy.spatial import Delaunay
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.strtree import STRtree

from build_royal_docks import E0, N0, OUT, level_of, polygons, sha
from fit_house_rows import refit
from trace_south_streets import street_polygon
from yard_layer import ROOT, YARDS, Ground, Inputs, common, sampler, valley

NAME = "north-streets"
STREETS = "data/maps/north-streets-1893.geojson"
WEST = "data/maps/west-streets-1893.geojson"  # the London side of the Lea (scripts/trace_west_streets.py)
LEVELS = "data/maps/north-street-levels-1893.txt"
LIFT = 0.16
GRADE = 1 / 17  # up to a bridge or over the sewer
BANK = 1.7  # sides of a raised road, metres out for each metre of height
# Roads already drawn that stay: their widths, river bridges and paving were studied one by one.
KEPT = {"Abbey Lane", "Three Mills Wall lane", "Mill Mead riverbank path", "Mill Mead riverbank path, north of the sewer", "Stratford High Street",
        "Stratford High Street — Channelsea approach", "Sugar House Lane", "Marshgate Lane", "Cook’s Road", "River Street", "Bridge Street", "Bridge Court",
        "Sugar House Lane works passage", "Three Mills Lane", "Three Mills Lane beside distillery", "Three Mills entrance", "Three Mills distillery passage",
        "Marshgate Lane — northern arm", "Carpenters Road — Stratford Marsh section", "Warton Road — Stratford Marsh section", "Marshgate Lane — north of the sewer",
        "Hancock Road", "Sherman Street", "Otis Street", "Priory Street", "St Leonard Street", "Franklin Street", "Washington Street", "Jefferson Street", "Empson Street",
        "Imperial Street", "Warton Road northern section", "Pumping station approach", "Abbey northern access", "Abbey northwest service access", "Abbey front loop", "Abbey southern access"}
SETTS = {"High Street, Stratford, by the Broadway", "Broadway"}  # the tramway's street goes on in stone, as west of it
PARAPETS = {"Water Lane Bridge": [-13.5, 17.6]}  # the street along the cutting passes over the north end of this bridge
# Climbs between brick walls with a parapet, where the plan draws double lines along both sides and no hachures.
FACED = {"Abbey Road, high road", "Road to the chemical works"}
PARAPET, COPING = 1.1, 0.35
EDGE = 0.6  # the outline is simplified and its corners rounded: points this far outside a climbing street still belong to it
UNDER = {"Manor Road"}  # it goes through the sewer's bank and under the Tilbury line


def faces_up(xz):
    turn = np.cross(xz[:, 1] - xz[:, 0], xz[:, 2] - xz[:, 0])
    xz[turn > 0] = xz[turn > 0][:, [0, 2, 1]]
    return xz[np.abs(turn) > 0.01]


def split(g):
    """Any polygons as triangles in plan."""
    parts = [q for q in shapely.get_parts(shapely.get_parts(g)) if q.geom_type == "Polygon" and q.area > 0.01]
    out = [shapely.get_coordinates(t)[:3] for q in parts for t in shapely.get_parts(shapely.constrained_delaunay_triangles(q))]
    return np.array(out).reshape(-1, 3, 2)


def write(stem, triangles):
    vertex, index = np.unique(np.round(triangles.reshape(-1, 3), 3), axis=0, return_inverse=True)
    vertex.astype("<f4").tofile(OUT / f"{NAME}.{stem}.f32")
    index.ravel().astype("<u4").tofile(OUT / f"{NAME}.{stem}.u32.bin")
    return {"positionFile": f"{NAME}.{stem}.f32", "indexFile": f"{NAME}.{stem}.u32.bin", "vertices": len(vertex), "triangles": len(index.ravel()) // 3}


def retire(detail, housing):
    """The rows first drawn round Stratford and in Bromley give way to houses raised one by one on the plan (build_canning_town.py)."""
    lost = {r["id"] for r in detail["rows"]}
    housing["gone"] = sorted(lost | set(housing["gone"]))
    housing["rows"] = {k: v for k, v in housing["rows"].items() if k not in lost}
    yards = []
    for i, p in enumerate(detail["plots"]):
        if p["rowId"] in lost:
            housing["plots"].pop(str(i), None)
        else:
            yards += [Polygon(rings[0]).buffer(0.4) for rings in housing["plots"].get(str(i), p["polygons"])]
    for i, p in enumerate(detail["forecourts"]):
        if p["rowId"] in lost:
            housing["forecourts"].pop(str(i), None)
    keep = shapely.union_all(yards)
    shapely.prepare(keep)
    for i, w in enumerate(detail["walls"]):
        w = housing["walls"].get(str(i), w)
        if w and not keep.contains(LineString(w).centroid):
            housing["walls"][str(i)] = None


def build():
    inputs = Inputs(LEVELS)
    ground, rails, infra = Ground(inputs, YARDS), inputs.json("docs/data/borough-railways.json"), inputs.json("docs/data/infrastructure.json")
    local = lambda p: np.column_stack([p[:, 0] - E0, N0 - p[:, 1]])
    streets = [({**f["properties"], "key": f["properties"]["name"] + tail, "west": bool(tail)}, local(shapely.get_coordinates(shape(f["geometry"])))) for path, tail in ((STREETS, ""), (WEST, " (west)")) for f in inputs.json(path)["features"]]
    west = inputs.json("docs/data/lea-west.json")
    strips = {}
    for p, q in streets:  # a name found on both sides of the Lea is two streets
        strips.setdefault(p["key"], []).append(street_polygon(q, p["widths"]))
    strips = {k: shapely.union_all(v) for k, v in strips.items()}
    area = shapely.union_all(list(strips.values()))

    # The ground as drawn, with the shaped ground east of Stratford.
    x0, z0, x1, z1 = area.buffer(30).bounds
    near = lambda t: t[(t[:, :, 0].max(1) > x0) & (t[:, :, 0].min(1) < x1) & (t[:, :, 2].max(1) > z0) & (t[:, :, 2].min(1) < z1)]
    new = near(inputs.indexed(rails["surfaces"]["ground"]["positionFile"], rails["surfaces"]["ground"]["indexFile"]).astype(float))
    new = np.concatenate([new, near(inputs.indexed(west["surfaces"]["ground"]["positionFile"], west["surfaces"]["ground"]["indexFile"]).astype(float))])
    old, fresh, valley_level = sampler(near(ground.everything())), sampler(new), valley(x0, z0, x1, z1)
    envelope = polygons(rails["envelope"]).union(polygons(west["envelope"]))
    shapely.prepare(envelope)
    banks = np.array(infra["sewerBanks"], float)
    drop = set(rails["sewer"]["drop"])
    banks = np.concatenate([banks[[i for i in range(len(banks)) if i not in drop]], np.array(rails["sewer"]["add"], float).reshape(-1, 3, 3)])
    sewer_top, sewer = sampler(banks), shapely.union_all(shapely.polygons(banks[:, :, [0, 2]]), grid_size=0.001)

    def ground_level(xz):
        y = fresh(xz)
        y = np.where(np.isfinite(y), y, old(xz))
        y = np.where(np.isfinite(y), y, valley_level(xz))
        return np.where(np.isfinite(y), np.maximum(y, -0.1), -0.1) if not np.isfinite(y).all() else y

    # Bridges: the deck is the railway layer's; the street reaches it squarely at both ends.
    decks, approaches, ramps, openings, joined = [], [], [], [], []
    for b in rails["bridges"] + west["bridges"]:
        c, a = np.array(b["centre"]), np.array(b["axis"])
        side, (t0, t1), w = np.array([-a[1], a[0]]), b["span"], b["half"] - (0.15 if b["foot"] else 0.35)
        plan = lambda u, v, n: Polygon([c + u * a - n * side, c + v * a - n * side, c + v * a + n * side, c + u * a + n * side])
        decks.append(plan(t0, t1, w))
        ends = [plan(t0 - 16, t0, w), plan(t1, t1 + 16, w)]
        ends = ends[1:] if b["name"] in PARAPETS else ends
        if not b["foot"] and all(e.intersection(area).area > 0.1 * e.area for e in ends):
            joined.append(b["name"])
            approaches += ends
            ramps.append((shapely.union_all(ends).buffer(EDGE), c, a, t0, t1, b["deck"]))
        openings.append(plan(t0, t1, w + (1 if b["foot"] or b["line"] == "lea-west" else 24)))
    corridors = []
    for line in rails["lines"]:
        corridors.append(LineString(np.array(line["route"])[:, :2]).buffer(8.5))
    for line in infra["railways"]:
        corridors.append(LineString([p[:2] for p in line["route"]]).buffer(4.6 if line["tracks"] < 4 else 8.4))
    # West of the Lea the railways' own ground is known, and so are the openings through which streets pass under them.
    beneath = shapely.union_all([Polygon([q[:2] for q in s["ring"]]) for s in rails["openings"]["spans"] + west["spans"]]).buffer(1.2)
    corridor = shapely.union_all([*corridors, polygons(west["yards"])]).difference(beneath)

    # Streets that climb, from their printed heights.
    climbs = {}
    for text in (ROOT / LEVELS).read_text().splitlines():
        if text.strip() and not text.startswith("#"):
            name, marks, over = [t.strip() for t in text.split("|")]
            p = np.array([[*map(float, m.split(":")[0].split(",")), level_of(float(m.split(":")[1]))] for m in marks.split()])
            climbs[name] = (p, LineString(p[:, :2]), over)
    raised = shapely.union_all([strips[n] for n in climbs] + approaches)

    def road_level(xz, name=None):
        """Bare of the lift: the ground, or the climb where a street has one."""
        xz = np.asarray(xz, float).reshape(-1, 2)
        y = ground_level(xz)
        for n, (p, path, over) in climbs.items():
            on = shapely.contains_xy(strips[n].buffer(EDGE), *xz.T)
            if on.any():
                s = shapely.line_locate_point(path, shapely.points(xz[on]))
                along = shapely.line_locate_point(path, shapely.points(p[:, :2]))
                climb = np.interp(s, along, p[:, 2])
                if over == "sewer":  # never below the top of its bank
                    crest = shapely.get_coordinates(shapely.line_interpolate_point(path, np.arange(0, path.length, 2)))
                    top = sewer_top(crest)
                    keep = np.isfinite(top) & (top > ground_level(crest) + 1)
                    if keep.any():
                        climb = np.maximum(climb, (top[keep][None] + 0.15 - np.abs(s[:, None] - np.arange(0, path.length, 2)[keep][None]) * GRADE).max(1))
                beyond = shapely.distance(path, shapely.points(xz[on])) - 9
                y[on] = np.maximum(y[on], climb - np.maximum(0, beyond) * GRADE)
        for plan, c, a, t0, t1, deck in ramps:
            on = shapely.contains_xy(plan, *xz.T)
            t = (xz[on] - c) @ a
            y[on] = np.maximum(y[on], deck - 0.12 - np.maximum(0, np.maximum(t0 - t, t - t1)) * GRADE)
        return y

    # Where the roads go.
    kept = shapely.union_all([LineString(r["route"]).buffer(r["width"] / 2 + 1.1, cap_style="flat", join_style="mitre") for r in infra["roads"] if r["name"] in KEPT]).difference(strips["High Street, Stratford, by the Broadway"])
    rivers = shapely.union_all([polygons(inputs.json("docs/data/river-system-1900.json")[k]) for k in ("waterPolygons", "tidalWaterPolygons")])
    road = area.union(shapely.union_all(approaches)).buffer(2.5, quad_segs=3).buffer(-2.5, quad_segs=3)
    south = inputs.json("docs/data/south-transport.json")
    southern = shapely.union_all([Polygon(r[0], r[1:]).buffer(0) for r in south["roadPolygons"]])
    over_rail = shapely.union_all([strips[n] for n, c in climbs.items() if c[2] == "railway"])
    under = shapely.union_all([strips[n] for n in UNDER])
    walled = shapely.union_all([strips[n] for n, c in climbs.items() if c[2] == "wall"])
    shut = shapely.union_all(openings).difference(walled).difference(shapely.union_all(approaches)).union(corridor.difference(over_rail).difference(strips["High Street, Stratford, by the Broadway"]).difference(walled).difference(shapely.union_all(approaches)).difference(under.intersection(shapely.box(255, 235, 290, 268))))
    crossing_sewer = shapely.union_all([strips[n] for n, c in climbs.items() if c[2] == "sewer"] + [under])
    p = shapely.get_coordinates(shapely.segmentize(sewer.intersection(road), 4))
    high = p[sewer_top(p) - ground_level(p) > 1.0]
    steep = shapely.union_all(shapely.buffer(shapely.points(high), 2.4)).difference(crossing_sewer) if len(high) else Polygon()
    # The rows of houses first drawn round Stratford move on to their footprints, out of the streets.
    fixed = [Polygon(b["footprint"]).buffer(0) for b in inputs.json("docs/data/factory-buildings.json")["buildings"] if len(b.get("footprint", [])) > 2]
    fixed += [Polygon(b["footprint"]).buffer(0) for b in inputs.json("docs/data/silvertown-town.json").get("buildings", []) if len(b.get("footprint", [])) > 2]
    footprints = [g for name in ("north", "west") for g in (g.buffer(0) for g in pickle.loads((ROOT / f".world-bake/{name}-footprints.pickle").read_bytes())[1]) if g.area > 0]
    print("bridges joined:", joined)
    detail = inputs.json("docs/data/housing-detail.json")
    bounds = shapely.union_all([kept, rivers, corridor, steep, sewer, *fixed])
    housing, plans = refit(detail, footprints, road, bounds)
    retire(detail, housing)
    for key, move in housing["rows"].items():  # each stands on the ground as drawn under it
        g = Polygon(move["footprint"])
        q = shapely.get_coordinates(shapely.segmentize(g.exterior, 4))
        move["seat"] = round(float(np.median(ground_level(np.vstack([q, g.centroid.coords[0]])))) + 0.1, 3)
    moved = [r["movedM"] for r in housing["rows"].values()]
    left = {k: (round(p.intersection(road).area), *[round(v) for v in p.centroid.coords[0]]) for k, p in plans.items() if p.intersection(road).area > 6}
    print("rows moved:", len(moved), "by", np.percentile(moved or [0], [50, 90, 100]).round(1), "m; not drawn:", housing["gone"], "; still in a street, m2:", left)
    houses = fixed + [p for k, p in plans.items() if k not in housing["gone"]]
    built = shapely.union_all([houses[i] for i in STRtree(houses).query(road, predicate="intersects")])
    road = road.difference(shapely.union_all(decks).union(shut).union(steep).union(kept).union(rivers.buffer(0.4)).union(built.buffer(0.1)).union(southern))
    # Where a climbing street leaves one that stays low, the ground between them is a bank, not a fold in the road.
    forks = []
    for n in climbs:
        ring = shapely.get_coordinates(shapely.segmentize(strips[n].boundary, 1))
        step = np.roll(ring, -1, axis=0) - np.roll(ring, 1, axis=0)
        out = np.column_stack([step[:, 1], -step[:, 0]]) / np.maximum(np.hypot(*step.T), 1e-6)[:, None]
        out = np.where(shapely.contains_xy(strips[n], *(ring + 0.3 * out).T)[:, None], -out, out)
        beside = ring + out * (EDGE + 0.6)
        rise = road_level(ring) - road_level(beside)
        k = (rise > 0.6) & shapely.contains_xy(road, *beside.T)
        forks.append(shapely.union_all(shapely.buffer(shapely.points(ring[k]), 0.8 + (0 if n in FACED else BANK) * rise[k])).difference(strips[n]))
    road = road.difference(shapely.union_all(forks))
    road = shapely.simplify(road, 0.1).buffer(0)
    road = shapely.union_all([g for g in shapely.get_parts(road) if g.area > 60])

    # Exactly on the ground's own triangles, so that nothing shows through; the climbing streets on a fine net.
    stone = shapely.union_all([strips[n] for n in SETTS])
    faces = shapely.polygons(new[:, :, [0, 2]])
    surfaces, total = {}, 0
    tie = raised.union(shapely.difference(road, envelope))
    for stem, part in (("road", road.difference(stone)), ("setts", road.intersection(stone))):
        flat, net = part.difference(tie), part.intersection(tie)
        soup = []
        pieces = STRtree(shapely.get_parts(shapely.get_parts(flat)))
        k, t = pieces.query(faces, predicate="intersects")
        cut = shapely.intersection(faces[k], pieces.geometries[t])
        for i, g in zip(k, cut):
            xz = split(g)
            if len(xz):
                xz = faces_up(xz)
                m = np.linalg.solve(np.column_stack([new[i][:, 0], new[i][:, 2], np.ones(3)]), new[i][:, 1])
                soup.append(np.dstack([xz[:, :, 0], xz @ m[:2] + m[2] + LIFT, xz[:, :, 1]]))
        for g in shapely.get_parts(net):
            if g.geom_type != "Polygon" or g.area < 0.5:
                continue
            nodes = [shapely.get_coordinates(shapely.segmentize(g, 4))]
            a0, b0, a1, b1 = g.bounds
            grid = np.stack(np.meshgrid(np.arange(a0, a1, 4), np.arange(b0, b1, 4)), -1).reshape(-1, 2)
            shapely.prepare(g)
            nodes = np.unique(np.round(np.concatenate(nodes + [grid[shapely.contains_xy(g, *grid.T)]]), 2), axis=0)
            f = shapely.polygons(nodes[Delaunay(nodes).simplices])
            f = f[shapely.intersects(g, f)]
            whole = shapely.covers(g, f)
            xz = np.concatenate([shapely.get_coordinates(f[whole]).reshape(-1, 4, 2)[:, :3], split(shapely.intersection(f[~whole], g))])
            xz = faces_up(xz)
            # The ground bends between the corners: stand on its highest point under each triangle.
            y = road_level(xz.reshape(-1, 2)).reshape(-1, 3)
            soup.append(np.dstack([xz[:, :, 0], y + LIFT, xz[:, :, 1]]))
        surfaces[stem] = write(stem, np.concatenate(soup))
        total += part.area

    # Banks beside the climbing streets, and the iron of the bridge over the railway.
    solids = {"earth": [], "girder": [], "brick": []}
    quad = lambda kind, a, b, c, d: solids[kind].extend([a, b, c, a, c, d])
    solid = road.union(shapely.union_all(decks)).buffer(0.6)
    hill = road.intersection(raised.buffer(EDGE))
    faced = shapely.union_all([strips[n] for n in FACED]).buffer(EDGE + 0.4)
    for g in shapely.get_parts(hill):
        if g.geom_type != "Polygon":
            continue
        g = shapely.geometry.polygon.orient(g)
        for r in [g.exterior, *g.interiors]:
            c = shapely.get_coordinates(shapely.segmentize(r, 5))
            step = np.diff(c, axis=0)
            out = np.column_stack([step[:, 1], -step[:, 0]]) / np.maximum(np.hypot(*step.T), 1e-6)[:, None]
            corner = out + np.roll(out, 1, axis=0)
            corner = np.vstack([corner, corner[:1]])
            corner /= np.maximum(np.hypot(*corner.T), 0.6)[:, None]
            top, base = road_level(c) + LIFT, ground_level(c)
            rise = np.maximum(0, top - base)
            wall = shapely.contains(walled.buffer(1).union(faced), shapely.points(c))
            foot = c + corner * (np.where((rise > 0.3) & ~wall, rise * BANK, 0))[:, None]
            low = np.minimum(ground_level(foot), base) - 0.25
            middle = shapely.points((c[1:] + c[:-1]) / 2)
            bridge = shapely.contains(corridor.buffer(1), middle)
            inner = shapely.contains(solid, shapely.points((c[1:] + c[:-1]) / 2 + out * 0.8))
            for i in np.flatnonzero((rise[1:] + rise[:-1] > 0.7) & ~inner):
                p, q = [c[i][0], top[i], c[i][1]], [c[i + 1][0], top[i + 1], c[i + 1][1]]
                if wall[i] and wall[i + 1] and shapely.contains(faced, middle[i]):
                    side = "girder" if bridge[i] else "brick"
                    lift = lambda v, h: [v[0], v[1] + h, v[2]]
                    back = lambda v, h: [v[0] - out[i][0] * COPING, v[1] + h, v[2] - out[i][1] * COPING]
                    quad(side, p, q, lift(q, PARAPET), lift(p, PARAPET))
                    quad(side, back(q, 0), back(p, 0), back(p, PARAPET), back(q, PARAPET))
                    quad(side, lift(p, PARAPET), lift(q, PARAPET), back(q, PARAPET), back(p, PARAPET))
                if bridge[i]:
                    quad("girder", [p[0], p[1] - 0.9, p[2]], [q[0], q[1] - 0.9, q[2]], q, p)
                else:
                    quad("brick" if wall[i] and wall[i + 1] else "earth", [foot[i][0], low[i], foot[i][1]], [foot[i + 1][0], low[i + 1], foot[i + 1][1]], q, p)
    for t in split(hill.intersection(corridor.buffer(1))):
        y = road_level(t) + LIFT - 0.9
        solids["girder"] += [[x, h, z] for (x, z), h in zip(t, y)]
    np.asarray(sum(solids.values(), []), "<f4").tofile(OUT / f"{NAME}.skirts.f32")

    # The straight lines first drawn round Stratford give way.
    patch = {}
    lists = {"roadTriangles": infra["roadTriangles"], "shoulderTriangles": infra["shoulderTriangles"], "pathTriangles": infra["pathTriangles"], **{f"roadSurfaces.{k}": v for k, v in infra["roadSurfaces"].items()}}
    shapely.prepare(kept)
    for key, triangles in lists.items():
        f = shapely.polygons(np.array(triangles, float))
        inside = shapely.covers(kept.buffer(0.05), f)
        drops = np.flatnonzero(~inside)
        add = split(shapely.intersection(f[drops], kept))
        patch[key] = {"drop": drops.tolist(), "add": np.round(add, 3).tolist()}

    seen = lambda i, n, position, target: {"id": i, "name": n, "position": position, "target": target, "fov": 60}
    result = {**common(ground, inputs), "surfaces": surfaces, "skirts": {k: len(v) for k, v in solids.items()}, "patch": patch, "housing": housing, "bridgesJoined": joined, "parapets": PARAPETS, "roadAreaM2": round(total),
              "streets": [{"name": p["name"], "printed": p["printed"], "width": p["width"], "route": np.round(q, 1).tolist()} for p, q in streets],
              "views": [seen("stratford-broadway", "Stratford — the Broadway", [-150, 60, -930], [20, 0, -1180]),
                        seen("romford-road", "Romford Road — Stratford to Forest Gate", [760, 90, -1330], [1240, 0, -1700]),
                        seen("plaistow-high-street", "Plaistow — High Street and the Broadway", [1230, 80, -190], [1600, 0, 100]),
                        seen("green-street", "Green Street and Upton Park", [2240, 90, -950], [2420, 0, -420])],
              "limitations": ["Streets are read by eye from the plan and fitted between the building footprints of 1891-96. All but the Broadway are drawn as unmade earth, without paved footways.",
                              "Away from the printed heights the streets follow a smooth estimate of the ground.",
                              "The houses along most of these streets are not built yet; those round Stratford were moved on to the footprints of 1891-96."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print({k: v["triangles"] for k, v in surfaces.items()}, "skirts", result["skirts"], "road ha", round(total / 1e4, 1), "patch", {k: (len(v["drop"]), len(v["add"])) for k, v in patch.items()})
    check()


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild the northern streets"
    for k, s in d["surfaces"].items():
        p = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
        t = p[np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)].astype(float)
        assert len(p) == s["vertices"] and np.isfinite(p).all() and p[:, 1].min() > -3 and p[:, 1].max() < 16, (k, p.min(0), p.max(0))
        up = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1]
        assert (up > -1e-3).all(), f"{k} faces up"
    assert len(d["streets"]) > 770 and d["roadAreaM2"] > 1000000, (len(d["streets"]), d["roadAreaM2"])
    print("northern streets ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
