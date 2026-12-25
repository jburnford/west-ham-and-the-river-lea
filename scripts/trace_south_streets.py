"""Fit the hand-read streets of Canning Town, Custom House and Silvertown between the building footprints of 1891-96.

data/maps/south-streets-1893.txt holds each street's name, width and centreline as read by eye from the OS five-foot plan.
Every 12 m the line moves, by up to 6 m, to midway between the buildings on its two sides, and the street narrows where
they stand closer than its width. Without buildings on both sides it keeps the line as read, clear of any house. An end
that comes close to another street is carried on to meet it. No modern map is used.
Writes data/maps/south-streets-1893.geojson (EPSG:27700 centrelines, with the width at every point).
"""
import gzip
import json
import pickle
from pathlib import Path

import cv2
import numpy as np
import shapely
from shapely.geometry import LineString, Point, shape

import south_railways
from footprint_frame import BNG_TO_SCENE

ROOT = Path(__file__).resolve().parents[1]
FOOTPRINTS = ROOT / "reference/historic-building-footprints-2026-09-28/west-ham-buffer-buildings-bng.geojson.gz"
E0, N0 = 538900, 183209
AREA = (-300, 560, 3800, 3540)
STREETS = "south-streets-1893"
CELL = 0.25
SIDE = np.arange(-18, 18.01, CELL)  # metres across the street
REACH = 6
LEAST = 4.5
GAP = 0.3  # clear of the house fronts
ALLOWED = 4 / 3  # square metres of street over the mapped buildings, for each street
LINK = 0  # metres of open ground an end is carried across to the street it points at


def register():
    for line in (ROOT / f"data/maps/{STREETS}.txt").read_text().splitlines():
        if line.strip() and not line.startswith("#"):
            name, width, route = [v.strip() for v in line.split("|")]
            yield {"name": name.strip("^%?"), "crosses": name.startswith("%"), "printed": not name.endswith("?"), "climb": name.startswith("^"), "fixed": width.startswith("="),
                   "width": float(width.strip("=")), "line": np.array([[float(v) for v in p.split(",")] for p in route.split()])}


CACHE = ROOT / ".world-bake/south-footprints.pickle"


def footprints():
    """The buildings of the area. Reading the source takes a minute, so the result is kept until the source changes."""
    stamp = (FOOTPRINTS.stat().st_mtime_ns, FOOTPRINTS.stat().st_size, tuple(AREA))
    if CACHE.exists():
        kept, buildings = pickle.loads(CACHE.read_bytes())
        if kept == stamp:
            return iter(buildings)
    buildings = list(read_footprints())
    CACHE.parent.mkdir(exist_ok=True)
    CACHE.write_bytes(pickle.dumps((stamp, buildings)))
    return iter(buildings)


def read_footprints():
    """Read the source as a stream: the whole file does not fit comfortably in memory."""
    a, b, d, e, x, z = BNG_TO_SCENE
    decoder, mark, buffer = json.JSONDecoder(), '{"type":"Feature",', ""

    def read(text):
        feature = decoder.raw_decode(text)[0]
        if feature["geometry"]:
            g = shapely.transform(shape(feature["geometry"]), lambda p: np.column_stack([a * p[:, 0] + b * p[:, 1] + x, d * p[:, 0] + e * p[:, 1] + z]))
            if shapely.box(*AREA).intersects(g):
                yield from shapely.get_parts(g.buffer(0))

    with gzip.open(FOOTPRINTS, "rt") as f:
        buffer = f.read(1 << 22).split("[", 1)[1]
        while True:
            pieces = buffer.split(mark)
            for t in pieces[1:-1]:
                yield from read(mark + t)
            more = f.read(1 << 22)
            if not more:
                yield from read(mark + pieces[-1])
                return
            buffer = mark + pieces[-1] + more


def plan(buildings, tracks, fences):
    grid = np.zeros((round((AREA[3] - AREA[1]) / CELL), round((AREA[2] - AREA[0]) / CELL)), np.uint8)
    pixel = lambda r: ((shapely.get_coordinates(r) - AREA[:2]) / CELL).round().astype(np.int32)
    for g in buildings:
        cv2.fillPoly(grid, [pixel(g.exterior), *[pixel(r) for r in g.interiors]], 1)
    # Railway land beyond its fence is as closed to a street as a house.
    rails = shapely.union_all([t["line"] for t in tracks]).buffer(3)
    for _, fence in fences:
        side = max((fence.buffer(w, single_sided=True, join_style="mitre") for w in (4, -4)), key=lambda g: g.intersection(rails.buffer(3)).area)
        for g in shapely.get_parts(side):
            cv2.fillPoly(grid, [pixel(g.exterior)], 1)
    return grid


def corridor(grid, points, normals, width, fixed):
    """Offset and free width at the middle of a short run of street."""
    p = points[:, None] + SIDE[None, :, None] * normals[:, None]
    i = ((p - AREA[:2]) / CELL).astype(int)
    inside = (i >= 0).all(-1) & (i[..., 0] < grid.shape[1]) & (i[..., 1] < grid.shape[0])
    built = np.zeros(inside.shape)
    built[inside] = grid[i[inside][:, 1], i[inside][:, 0]]
    free = np.concatenate([[0], built.mean(0) < 0.12, [0]]).astype(int)
    starts, stops = np.flatnonzero(np.diff(free) == 1), np.flatnonzero(np.diff(free) == -1) - 1
    best = None
    for s, t in zip(starts, stops):
        lo, hi = SIDE[s], SIDE[t]
        open_side = s == 0 or t == len(SIDE) - 1 or hi - lo > width + 9
        room = min(hi - lo - 2 * GAP, width)
        if room < LEAST:
            continue
        move = np.clip(0, lo + GAP + room / 2, hi - GAP - room / 2) if open_side or fixed else (lo + hi) / 2
        score = room - 0.9 * abs(move)
        if abs(move) <= REACH and (best is None or score > best[0]):
            best = score, move, room if open_side or hi - lo - 2 * GAP < width else hi - lo - 2 * GAP
    return best and best[1:]


def fit(grid, line, width, fixed):
    nominal = width
    for _ in range(4):
        route = LineString(line)
        n = max(2, round(route.length / 12) + 1)
        corners = [route.project(Point(q)) for q in line[1:-1]]
        at = np.array(sorted({0, route.length, *np.round(np.linspace(0, route.length, n), 2), *corners}))
        at = at[np.concatenate([[True], np.diff(at) > 2.5])]
        nodes = shapely.get_coordinates(shapely.line_interpolate_point(route, at))
        heading = shapely.get_coordinates(shapely.line_interpolate_point(route, np.minimum(at + 3, route.length))) - shapely.get_coordinates(shapely.line_interpolate_point(route, np.maximum(at - 3, 0)))
        heading /= np.hypot(*heading.T)[:, None]
        normal = np.column_stack([-heading[:, 1], heading[:, 0]])
        moves, rooms = np.full(len(at), np.nan), np.full(len(at), nominal)
        for k, d in enumerate(at):
            run = np.arange(max(0, d - 7), min(route.length, d + 7) + 0.1, 0.7)
            points = shapely.get_coordinates(shapely.line_interpolate_point(route, run))
            found = corridor(grid, points, np.repeat(normal[k:k + 1], len(points), 0), nominal, fixed)
            if found:
                moves[k], rooms[k] = found
        known = np.isfinite(moves)
        moves = np.interp(at, at[known], moves[known]) if known.any() else np.zeros(len(at))
        smooth = np.convolve(np.pad(moves, 1, mode="edge"), [0.25, 0.5, 0.25], "valid")
        line = nodes + 0.8 * smooth[:, None] * normal
    usual = min(nominal + 2, max(nominal, float(np.median(rooms))))  # any more is front gardens
    widths = np.minimum(rooms, usual)
    return line, np.minimum(widths, np.convolve(np.pad(widths, 1, mode="edge"), [0.25, 0.5, 0.25], "valid")), float(usual)


def street_polygon(line, widths):
    """A strip along the line, as wide at each point as the street is there."""
    line, widths = np.asarray(line, float), np.asarray(widths, float)
    u = np.diff(line, axis=0)
    u /= np.maximum(np.hypot(*u.T), 1e-9)[:, None]
    n = np.column_stack([-u[:, 1], u[:, 0]]) / 2
    quads = [shapely.Polygon([a + m * w, b + m * v, b - m * v, a - m * w]) for a, b, m, w, v in zip(line[:-1], line[1:], n, widths[:-1], widths[1:])]
    joints = [Point(q).buffer(w / 2, quad_segs=4) for q, w in zip(line[1:-1], widths[1:-1])]
    return shapely.union_all([g.buffer(0) for g in quads + joints])


def link(q, u, others, tree):
    """The place on another street that an end points at, or the end of a street coming the other way, if the way is open."""
    ray = LineString([q, q + u * LINK])
    ends = [np.asarray(t.coords[k]) for t in others for k in (0, -1)]
    found = [*shapely.get_coordinates(shapely.intersection(ray, shapely.MultiLineString(others)))]
    found += [e for e in ends if 0 < np.hypot(*(e - q)) < LINK and (e - q) @ u > 0.8 * np.hypot(*(e - q))]
    for p in sorted(found, key=lambda p: np.hypot(*(p - q))):
        if not len(tree.query(LineString([q, p]).buffer(2), predicate="intersects")):
            return np.asarray(p)


def main(tracks, fences):
    streets, buildings = list(register()), list(footprints())
    grid = plan(buildings, tracks, fences)
    for s in streets:
        s["read"] = s["line"]
        if "bridge" in s["name"]:
            s["widths"] = np.full(len(s["line"]), s["width"])
        else:
            s["line"], s["widths"], s["width"] = fit(grid, s["line"], s["width"], s["fixed"])
    # Meet the neighbour: carry an end on to the centreline it stops short of, or trim it back if it runs past.
    lines, tree = [LineString(s["line"]) for s in streets], shapely.STRtree(buildings)
    for i, s in enumerate(streets):
        s["ends"] = []
        for end in (0, -1):
            q = s["line"][end]
            before = shapely.get_coordinates(lines[i].interpolate(min(12, lines[i].length / 2) if end == 0 else lines[i].length - min(12, lines[i].length / 2)))[0]
            gap, j = min((lines[j].distance(Point(q)) - t["width"] / 2, j) for j, t in enumerate(streets) if j != i)
            s["ends"].append(streets[j]["name"] if gap < 6 else None)
            u = (q - before) / np.hypot(*(q - before))
            if gap >= 6:
                far = link(q, u, [t for n, t in enumerate(lines) if n != i], tree) if LINK else None
                if far is not None:
                    order = (lambda a, b: np.concatenate([b, a])) if end == 0 else (lambda a, b: np.concatenate([a, b]))
                    s["line"], s["widths"] = order(s["line"], far[None]), order(s["widths"], s["widths"][:1] if end == 0 else s["widths"][-1:])
                    lines[i] = LineString(s["line"])
                continue
            hit = shapely.get_coordinates(LineString([before, q + u * 22]).intersection(lines[j]))
            target = hit[np.argmin(np.hypot(*(hit - q).T))] if len(hit) else shapely.get_coordinates(lines[j].interpolate(lines[j].project(Point(q))))[0]
            # Drop any points beyond the meeting place, then go straight to it.
            keep = np.ones(len(s["line"]), bool)
            keep[end] = False
            if len(hit):
                along = (s["line"] - target) @ u
                near = np.hypot(*(s["line"] - target).T) < 25
                keep &= ~(near & (along > -1.5))
            if keep.sum() == 0:
                keep[-1 if end == 0 else 0] = True
            line, widths = s["line"][keep], s["widths"][keep]
            order = (lambda a, b: np.concatenate([b, a])) if end == 0 else (lambda a, b: np.concatenate([a, b]))
            s["line"], s["widths"] = order(line, target[None]), order(widths, widths[:1] if end == 0 else widths[-1:])
        lines[i] = LineString(s["line"])
    worst, total = [], 0
    for s in streets:
        strip = street_polygon(s["line"], s["widths"])
        hit = tree.query(strip, predicate="intersects")
        for g in shapely.get_parts(shapely.union_all(shapely.intersection(np.array(buildings, object)[hit], strip))) if len(hit) else []:
            total += g.area
            if g.area > 12:
                worst.append((round(g.area), s["name"], *np.round(g.centroid.coords[0]).astype(int).tolist()))
    features = [{"type": "Feature", "properties": {"name": s["name"], "printed": s["printed"], "width": round(s["width"], 2), "widths": np.round(s["widths"], 2).tolist(), "climb": s["climb"], "crosses": s["crosses"], "meets": s["ends"]},
                 "geometry": {"type": "LineString", "coordinates": [[round(E0 + x, 2), round(N0 - z, 2)] for x, z in s["line"]]}} for s in streets]
    (ROOT / f"data/maps/{STREETS}.geojson").write_text(json.dumps({
        "type": "FeatureCollection", "name": STREETS, "crs": {"type": "name", "properties": {"name": "EPSG:27700"}},
        "evidence": "Streets read by eye from the OS five-foot plan, 1893-96, and fitted between the building footprints of 1891-96; about 1 m, or 2 to 3 m where nothing was built. "
                    "Tiles: National Library of Scotland.",
        "features": features}, separators=(",", ":")) + "\n")
    print(len(streets), "streets;", round(sum(l.length for l in lines) / 1000, 1), "km;", len(buildings), "buildings; streets over buildings:", round(total), "m2")
    for w in sorted(worst, reverse=True):
        print(*w)
    assert total < ALLOWED * len(streets), "a street runs through houses: check the register"


if __name__ == "__main__":
    main(*south_railways.read(ROOT))
