"""Shape the London side of the Lea from Hackney Wick to Blackwall: its ground, the North London and Blackwall railways and the docks.

One surface at the heights printed on the plan takes the place of the flat plain. In it lie the railways' cuttings and banks,
the dock estates behind their walls, the basins and locks. On it lie the tracks followed from the five-foot plan, engine
sheds, platforms, and vehicles placed to fill a share of the sidings. Streets and houses come after, from their own builders.
Source: data/maps/lea-west-1893.txt. Run after build_marsh_ditches.py, before build_borough_railways.py.
"""
import argparse
import json

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon

import trace_west_streets  # noqa: F401  (sets the area the mapped buildings are read for)
from build_royal_docks import OUT, level_of, polygons, rings, sha
from build_stratford_works import KINDS, LENGTHS, NORTH_LONDON, drape, place_stock, smoothed, through, tracks_on
from lea_west import HEIGHTS, REGISTER, TRACKS, West, poly
from yard_layer import FOOT, YARDS, Ground, Inputs, buildings, common, points, write

NAME = "lea-west"
GROUPS = ("land", "quay", "yard", "steep")


class Tracked:
    """The west's railway ground, in the form the works at Stratford use for their tracks and vehicles."""

    def __init__(self, west):
        self.west, self.passage = west, Polygon()
        self.beneath = west.low.difference(shapely.union_all([g for _, kind, _, g in west.zones if kind == "rail"])).buffer(0)
        self.subways = []
        self.land = west.tracked.intersection(west.land.union(west.under))
        shapely.prepare(self.land)

    def surface(self, xz):
        rail = self.west.railway(xz)
        xz = np.asarray(xz, float).reshape(-1, 2)
        on = np.isfinite(rail) & (shapely.distance(self.land, shapely.points(xz)) < 1.6) & ~shapely.contains_xy(self.beneath, *xz.T)
        return np.where(on, rail, self.west.surface(xz))

    def track_level(self, line, xz):
        """Along one track: a line that passes under the others keeps its own level there."""
        y = self.surface(xz)
        if line.intersection(self.beneath).length > 8 or line.difference(self.west.low).length < 0.2 * line.length:
            low = self.west.low_level(xz)
            y = np.where(np.isfinite(low), low, y)
            for _ in range(6):  # an even change of slope where it leaves the ground of the others
                y[1:-1] = (y[:-2] + 2 * y[1:-1] + y[2:]) / 4
        return y


def nodes_for(west):
    area = west.land
    x0, z0, x1, z1 = area.bounds
    grid = lambda step, where: (lambda g: g[shapely.contains_xy(where, *g.T)])(np.stack(np.meshgrid(np.arange(x0, x1, step), np.arange(z0, z1, step)), -1).reshape(-1, 2) + 0.37)
    along = lambda g, step: shapely.get_coordinates(shapely.segmentize(shapely.boundary(g), step))
    out = [grid(28, area)]
    for _, kind, slope, g in west.levelled:
        out.append(grid(16, g.intersection(area).buffer(0)))
        for off, step in ((-2.5, 9), (0, 3.2), (0.45, 3.2), (2.2, 5), (4.5, 6), (8, 8), (13, 11)) if slope > 0.3 else ((-1.5, 9), (0, 3.2), (0.7, 3.2), (3, 8)):
            ring = g.buffer(off, join_style="mitre") if off else g
            if not ring.is_empty:
                out.append(along(ring, step))
    for g in shapely.get_parts(west.under):
        out += [along(g, 2.6), along(g.buffer(0.35, join_style="mitre"), 2.6), grid(4, g)]
    for a, b, half, _ in west.ramps:
        u = (b - a) / np.hypot(*(b - a))
        t = np.concatenate([np.arange(-76, 1, 6), np.hypot(*(b - a)) + np.arange(0, 77, 6)])
        out += [a + t[:, None] * u + n * np.array([-u[1], u[0]]) for n in (-half - 4, -half - 0.8, 0, half + 0.8, half + 4)]
    for off in (0.5, 5, 10, 15):
        near = shapely.boundary(shapely.box(x0, z0, x1, 700).intersection(west.wet_edge.buffer(off)))
        out.append(shapely.get_coordinates(shapely.segmentize(near, 9)))
    if len(west.seam):
        for off in (4, 9, 15):
            out.append(shapely.get_coordinates(shapely.segmentize(west.keep.buffer(off).boundary, 9)))
    nodes = np.concatenate(out)
    return nodes[shapely.contains_xy(area, *nodes.T)]


def heading(c, at_end):
    """The way a line points as it runs out at one end, taken over its last dozen metres."""
    line = LineString(c if at_end else c[::-1])
    a, b = (np.array(line.interpolate(d).coords[0]) for d in (max(0, line.length - 12), line.length))
    return b, (b - a) / max(np.hypot(*(b - a)), 1e-9)


def mended(lines, land, reach=170):
    """Without the scraps that lie across longer tracks (platform ends, walls), and with the breaks in a running line closed."""
    lines = sorted((np.asarray(shapely.get_coordinates(p) if hasattr(p, "geom_type") else p, float)[:, :2] for p in lines), key=lambda c: -LineString(c).length)
    kept = []
    long = [LineString(c) for c in lines if LineString(c).length > 70]
    tree = shapely.STRtree(long)
    for c in lines:
        g = LineString(c)
        if g.length < 70:
            u = (c[-1] - c[0]) / max(np.hypot(*(c[-1] - c[0])), 1e-9)
            m = g.interpolate(0.5, normalized=True)
            near = [long[i] for i in tree.query(m, predicate="dwithin", distance=14)]
            turn = []
            for t in near:
                s = t.project(m)
                v = np.array(t.interpolate(min(s + 4, t.length)).coords[0]) - np.array(t.interpolate(max(s - 4, 0)).coords[0])
                turn.append(abs(v @ u) / max(np.hypot(*v), 1e-9))
            if turn and max(turn) < 0.9:
                continue
        kept.append(c)
    ends = [(i, e, *heading(c, e)) for i, c in enumerate(kept) for e in (False, True) if LineString(c).length > 18]
    pairs = []
    for n, (i, _, p, u) in enumerate(ends):
        for m, (j, _, q, v) in enumerate(ends[:n]):
            d = q - p
            far = np.hypot(*d)
            if i == j or not 1 < far < reach:
                continue
            d = d / far
            if min(u @ d, -v @ d) > np.cos(np.radians(4 + 160 / max(far, 12))) and -(u @ v) > 0.93:
                pairs.append((far, n, m))
    used, closed = set(), []
    everything = shapely.STRtree([LineString(c) for c in kept])
    for far, n, m in sorted(pairs):
        if n in used or m in used:
            continue
        (_, _, p, u), (_, _, q, v) = ends[n], ends[m]
        t = np.linspace(0, 1, max(3, int(far / 6)))[:, None]
        c = (2 * t**3 - 3 * t**2 + 1) * p + (t**3 - 2 * t**2 + t) * u * far + (3 * t**2 - 2 * t**3) * q - (t**3 - t**2) * v * far
        g = LineString(c)
        beside = shapely.union_all(everything.geometries[everything.query(g, predicate="dwithin", distance=1.3)]).buffer(1.3)
        if g.difference(land.buffer(1)).length > 1 or (far > 12 and g.intersection(beside).length > 0.4 * far):
            continue
        used |= {n, m}
        closed.append(c)
    print("closed", len(closed), "breaks,", round(sum(LineString(c).length for c in closed)), "m; dropped", len(lines) - len(kept))
    return [LineString(c) for c in kept + closed]


def grouped(west, s):
    """Which triangles are open ground, dock quay, railway ground, or the steep sides between them; reorders the file."""
    v = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
    i = np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)
    n = np.cross(v[i[:, 1]] - v[i[:, 0]], v[i[:, 2]] - v[i[:, 0]])
    middle = v[i].mean(1)[:, [0, 2]].astype(float)
    kind = np.zeros(len(i), int)
    for want, code in (("quay", 1), ("rail", 2), ("low", 2), ("road", 2), ("flat", 2)):
        g = shapely.union_all([z[3] for z in west.zones if z[1] == want]).buffer(0.05)
        shapely.prepare(g)
        kind[shapely.contains_xy(g, *middle.T)] = code
    road = shapely.contains_xy(west.under, *middle.T)
    kind[road] = 0
    kind[n[:, 1] < 0.86 * np.linalg.norm(n, axis=1)] = 3
    order = np.argsort(kind, kind="stable")
    i[order].ravel().astype("<u4").tofile(OUT / s["indexFile"])
    s["groups"] = [[g, int((kind == k).sum())] for k, g in enumerate(GROUPS)]


def spans(west):
    """The railway bridges: a deck over each opening in a bank, with its girders."""
    out = []
    for name, g, depth in west.unders:
        for part in shapely.get_parts(g.intersection(shapely.union_all([z[3] for z in west.zones if z[1] == "rail"]))):
            if part.geom_type != "Polygon" or part.area < 15:
                continue
            ring = shapely.get_coordinates(part.exterior)[:-1]
            y = west.railway(ring)
            edge = shapely.union_all([z[3] for z in west.zones if z[1] == "rail"]).boundary.buffer(0.2)
            side = [bool(edge.contains(LineString([a, b]).centroid)) for a, b in zip(ring, np.roll(ring, -1, 0))]
            out.append({"name": name, "ring": np.round(np.column_stack([ring, y]), 2).tolist(), "side": side, "depth": depth})
    return out


def road_bridges(west, yard, lines):
    """In the form build_borough_railways.py gives them, so that the same code draws them and the same streets meet them."""
    out = []
    tracks = shapely.STRtree([LineString(c) for c in lines])
    for name, a, b, width, deck, kind in west.rows["bridge"]:
        a, b = np.array(points(a)[0]), np.array(points(b)[0])
        centre, half, long = (a + b) / 2, float(width) / 2, np.hypot(*(b - a))
        axis = (b - a) / long
        side = np.array([-axis[1], axis[0]])
        q = np.arange(-long / 2, long / 2, 0.5)
        on = np.where(shapely.contains_xy(yard.land, *(centre + q[:, None] * axis).T))[0]
        flat = (q[on[0]], q[on[-1]])
        way = LineString([a, b])
        cross = sorted({round(float((np.array(shapely.get_coordinates(tracks.geometries[i].intersection(way))[0]) - centre) @ axis), 1) for i in tracks.query(way, predicate="intersects")})
        top = level_of(float(deck))
        run = 8 if kind == "foot" else 20
        t = np.unique(np.concatenate([np.arange(-long / 2 - run, -long / 2, 3), [-long / 2, long / 2], np.arange(long / 2, long / 2 + run, 3)]))
        strip = []
        for u in t:
            p = np.array([centre + u * axis + n * side for n in (-half + 0.3, 0, half - 0.3)])
            y = np.full(3, top) if abs(u) <= long / 2 else west.surface(p) + 0.1
            strip.append(np.round(np.column_stack([p[:, 0], y + 0.02, p[:, 1]]), 3).tolist())
        foot = float(np.nanmedian(west.railway(centre + q[on][:, None] * axis)))
        out.append({"name": name.strip("?").replace("'", "’"), "printed": not name.endswith("?"), "foot": kind == "foot", "line": NAME, "centre": np.round(centre, 2).tolist(), "axis": np.round(axis, 5).tolist(), "half": half, "deck": round(top, 3),
                    "formation": round(foot, 3), "flat": np.round(flat, 2).tolist(), "span": [round(-long / 2, 2), round(long / 2, 2)], "tracks": cross, "road": strip})
        print(f"{name:30s} deck {top:.1f} rail {foot:.1f} clear {top - foot - 1.0:.1f}")
    return out


def main():
    inputs = Inputs(REGISTER, HEIGHTS, *TRACKS)
    west = West(inputs)
    rows = west.rows
    ground = Ground(inputs, YARDS[:YARDS.index(NAME)])
    old = ground.level(west.envelope.buffer(30))
    west.set_old(old)
    yard = Tracked(west)

    surfaces = {"ground": drape(west.land, nodes_for(west), west.surface, "ground", NAME)}
    grouped(west, surfaces["ground"])

    # Quays: masonry down to below low water, wherever a basin, the Thames or a creek touches the ground.
    walls, dock = [], inputs.json("docs/data/royal-docks.json")["waterLevel"]
    pits = {name: (dock if how == "dock" else None if how == "dry" else float(how), bed, g) for name, how, bed, g in west.basins}
    basins = shapely.union_all([g for *_, g in west.basins])
    open_edge = west.wet_edge.buffer(0.5)
    tall = west.envelope.boundary
    for g in shapely.get_parts(west.land):
        for r in [g.exterior, *g.interiors]:
            c = shapely.get_coordinates(shapely.segmentize(r, 10))
            y = west.surface(c)
            for i in range(len(c) - 1):
                m = LineString(c[i:i + 2]).centroid
                bed = next((b for _, b, p in pits.values() if p.distance(m) < 0.05), None)
                if bed is None and tall.distance(m) < 0.05 and (open_edge.contains(m) or west.front.contains(m) and west.water.distance(m) < 25):
                    bed = FOOT
                if bed is not None:
                    walls.append([*np.round(c[i], 2).tolist(), round(float(y[i]), 2), *np.round(c[i + 1], 2).tolist(), round(float(y[i + 1]), 2), bed, 1])
    pools = [{"name": n, "level": lv, "bed": bed, "rings": rings(g)} for n, (lv, bed, g) in pits.items() if not g.is_empty]
    jetties = [[points(a)[0], points(b)[0], float(w), round(dock + 1.55, 2)] for a, b, w in rows["jetty"]]

    # Tracks, with the roads inside the engine sheds.
    register = {"building": [["works", n, 1, h, "brick", bays, "shed", o] for n, h, bays, o in rows.get("shed", [])]}
    ranges = []
    for b, _ in buildings(NAME, register, {"works": yard.land.buffer(25)}, Polygon(), lambda p: yard.surface(p) + 0.02):
        b["style"] = "shed"
        ranges.append(b)
    shapes = [Polygon(b["footprint"]) for b in ranges]
    lines = tracks_on(yard, rows, west.tracks())
    for name, half in rows.get("laid", []):
        centre = next(LineString(points(t)) for n, _, _, t in rows["corridor"] if n == name)
        lines = [g for p in lines for g in shapely.get_parts(p.difference(centre.buffer(4.5, cap_style="flat"))) if g.length > 6] + [centre.offset_curve(o) for o in (-float(half), float(half))]
    lines = mended(lines, yard.land)
    lines += [LineString(points(t)) for (t,) in rows["passing"]]
    drawn = [smoothed(p) for p in lines] + [c for b in ranges for c in through(b, lines)]
    steel, ties, total, grades, places = [], [], 0.0, [], []
    for c in drawn:
        dense = shapely.get_coordinates(shapely.segmentize(LineString(c), 7))
        y = yard.track_level(LineString(c), dense)
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(dense, axis=0).T))]
        total += d[-1]
        grades += (np.abs(np.diff(y)) / np.maximum(np.diff(d), 1)).tolist()
        places += ((dense[1:] + dense[:-1]) / 2).tolist()
        steel += np.column_stack([dense[:-1], y[:-1] + 0.2, dense[1:], y[1:] + 0.2]).tolist()
        s = np.arange(0.4, d[-1], 1.0)
        t = np.clip(np.searchsorted(d, s, "right") - 1, 0, len(d) - 2)
        u = np.diff(dense, axis=0)[t]
        ties += np.column_stack([*[np.interp(s, d, dense[:, k]) for k in (0, 1)], np.interp(s, d, y) + 0.08, np.arctan2(u[:, 1], u[:, 0])]).tolist()
    np.asarray(steel, "<f4").tofile(OUT / f"{NAME}.rails.f32")
    np.asarray(ties, "<f4").tofile(OUT / f"{NAME}.sleepers.f32")
    beside = shapely.union_all([LineString(c).buffer(1.55, cap_style="flat") for c in drawn])
    platforms = []
    for station, kind, t in rows.get("platform", []):
        for g in shapely.get_parts(poly(t).difference(beside).buffer(-0.5).buffer(0.5, join_style="mitre")):
            if g.area > 25:
                g = shapely.simplify(g, 0.15)
                platforms.append({"station": station, "canopy": kind == "canopy", "floor": round(float(np.median(yard.surface(shapely.get_coordinates(shapely.segmentize(g, 9))))), 2), "parts": rings(g)})
    stock = place_stock(rows, drawn, yard, shapes, platforms, {**KINDS, "engines": NORTH_LONDON, "carriages": (["four"], [1.0])})
    here = lambda t: [round(v, 2) for v in points(t)[0]]
    y_at = lambda t: round(float(yard.surface(np.array([here(t)]))[0]), 2)
    bridges = road_bridges(west, yard, drawn)
    view = lambda i, n, position, target: {"id": i, "name": n, "position": position, "target": target, "fov": 60}
    # The scene takes this layer out of the ground after the marsh ditches.
    cuts = ground.cut(NAME, west.envelope.buffer(-0.02), ("background", "thames", "system", "seam", "dockshore"))
    write(NAME, {
        **common(ground, inputs), "surfaces": surfaces, "groundCuts": cuts, "envelope": rings(west.envelope), **ground.planes(west.envelope), "yards": rings(yard.land),
        "walls": walls, "basins": pools, "jetties": jetties, "spans": spans(west), "bridges": bridges,
        "buildings": ranges, "rails": len(steel), "sleepers": len(ties), "trackMetres": round(total), "platforms": platforms, "skirts": [], "chimneys": [],
        "boxes": [{"name": n, "at": here(at), "along": here(d), "size": [float(l), float(w)], "floor": float(f), "ground": y_at(at)} for n, at, d, l, w, f in rows.get("box", [])],
        "tables": [{"at": here(at), "diameter": float(d), "ground": y_at(at)} for at, d in rows.get("table", [])],
        "holders": [{"name": n, "at": here(at), "diameter": float(d), "height": float(h), "ground": y_at(at)} for n, at, d, h in rows.get("holder", [])],
        "footbridges": [], "stock": stock,
        "views": [view("east-india-docks", "East India Docks", [60, 120, 2560], [-150, 0, 2250]),
                  view("blackwall", "Blackwall from the Thames", [-60, 45, 2760], [-110, 0, 2540]),
                  view("bow-works", "Bow Works of the North London Railway", [-1470, 90, 760], [-1390, 0, 560]),
                  view("devons-road-sheds", "The engine sheds at Devons Road", [-1010, 60, 1290], [-1100, 0, 1130]),
                  view("old-ford-goods", "Old Ford goods station", [-1700, 80, -150], [-1770, 0, -390]),
                  view("poplar-docks", "Poplar Dock and its railway depots", [-480, 130, 2860], [-660, 0, 2660])],
        "limitations": ["Tracks were followed by program from the plan of 1893-96 and checked by eye; points, crossings and signals are not drawn.",
                        "The plan prints few heights on the railway itself. Rail levels are worked out from the streets that pass over and under the lines, and are estimates.",
                        "The Hertford Union Canal is drawn at the level of the river below its locks; it stood several feet higher.",
                        "Engines, carriages and wagons stand where they were put to show the use of the yards; no source gives their number or place on a day."]})
    print({k: v["triangles"] for k, v in surfaces.items()}, surfaces["ground"]["groups"], "walls", len(walls), "track km", round(total / 1000, 1), "stock", len(stock), {k: sum(s[0] == k for s in stock) for k in LENGTHS})
    order = np.argsort(grades)[::-1][:40:4]
    print("steepest", [(round(1 / grades[i]), *[round(v) for v in places[i]]) for i in order])
    check()


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild {NAME}"
    s = d["surfaces"]["ground"]
    p = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
    i = np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)
    t = p[i].astype(float)
    assert np.isfinite(p).all() and -3 < p[:, 1].min() and p[:, 1].max() < 14, (p.min(0), p.max(0))
    up = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1]
    assert (up > 0).all() and sum(n for _, n in s["groups"]) == len(i)
    land = polygons(d["envelope"]).area - sum(polygons(b["rings"]).area for b in d["basins"])
    assert abs(up.sum() / 2 - land) < 300, (up.sum() / 2, land)
    assert d["trackMetres"] > 60000 and len(d["bridges"]) > 12
    print("lea west ok")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else main()
