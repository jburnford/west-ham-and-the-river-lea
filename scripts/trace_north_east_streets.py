"""Streets of Leyton, Leytonstone, Cann Hall and Manor Park, read by program from the Ordnance Survey five-foot plan of 1893-96.

On that plan the street is the one space between solid lines (fences, walls, house fronts) that runs on and on; kerbs are broken
lines and letters are short, so both are set aside. Its middle line is taken, and kept only where the plan prints a name or a level
in it (the text layer of the plan, EPFL, in reference/), or where it links two such stretches. The width is what lies clear between
the solid lines, at most WIDEST. Tramways and the country beyond the five-foot sheets were read by eye: data/maps/north-east-1893.txt.

    python3 scripts/trace_north_east_streets.py plan 0    one of the BLOCKS (a few run side by side)
    python3 scripts/trace_north_east_streets.py lines     join the blocks into stretches of street
    python3 scripts/trace_north_east_streets.py join      choose among them, with those read by eye: .world-bake/ne/streets.json
"""
import json
import math
import pickle
import sys

import cv2
import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString
from shapely.strtree import STRtree

import factory_map_sources as source
from north_east_map import FIVE, ROOT, WORK, _tile

EXTENT = (-2850, -5150, 3350, -1650)
BLOCKS = 6
CELL = 2 * source.SHIFT / 2**18 / 256  # Mercator metres to a pixel
METRE = 0.372  # ground metres to a pixel here
WIDEST, NARROWEST = 13.0, 5.0
GAP = 75  # metres an open end is carried on
disc = lambda m, px=METRE: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(round(2 * m / px)) | 1,) * 2)


def frame():
    p = [source.TO_MERCATOR.transform(538900 + x, 183209 - z) for x in EXTENT[::2] for z in EXTENT[1::2]]
    west, east = min(q[0] for q in p), max(q[0] for q in p)
    south, north = min(q[1] for q in p), max(q[1] for q in p)
    step = CELL * 256
    return math.floor((west + source.SHIFT) / step), math.floor((source.SHIFT - north) / step), math.floor((east + source.SHIFT) / step) + 1, math.floor((source.SHIFT - south) / step) + 1


def to_scene(p, px=1):
    x0, y0, *_ = frame()
    e, n = source.FROM_MERCATOR.transform((x0 * 256 + p[:, 0] * px) * CELL - source.SHIFT, source.SHIFT - (y0 * 256 + p[:, 1] * px) * CELL)
    return np.column_stack([np.asarray(e) - 538900, 183209 - np.asarray(n)])


def to_pixel(p, px=1):
    x0, y0, *_ = frame()
    x, y = source.TO_MERCATOR.transform(p[:, 0] + 538900, 183209 - p[:, 1])
    return np.column_stack([(np.asarray(x) + source.SHIFT) / CELL - x0 * 256, (source.SHIFT - np.asarray(y)) / CELL - y0 * 256]) / px


def long(mask, metres):
    n, lab, st, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    keep = np.maximum(st[:, 2], st[:, 3]) * METRE > metres
    keep[0] = False
    return keep[lab].astype(np.uint8)


def runs(solid, clear, open_, least):
    free = (cv2.distanceTransform(1 - solid, cv2.DIST_L2, 5) > clear / METRE).astype(np.uint8)
    wide = cv2.dilate((cv2.distanceTransform(free, cv2.DIST_L2, 5) > open_ / METRE).astype(np.uint8), disc(open_))
    s = free & (1 - wide)
    n, lab, st, _ = cv2.connectedComponentsWithStats(s, connectivity=4)
    keep = (st[:, 4] * METRE**2 > least) & (np.maximum(st[:, 2], st[:, 3]) * METRE > 40)
    keep[0] = False
    return keep[lab].astype(np.uint8)


def plan(k):
    x0, y0, x1, y1 = frame()
    edge = [round(x0 + (x1 - x0) * i / BLOCKS) for i in range(BLOCKS + 1)]
    a, b = max(x0, edge[k] - 1), min(x1, edge[k + 1] + 1)
    canvas = np.concatenate([np.concatenate([cv2.cvtColor(_tile(FIVE, 18, x, y), cv2.COLOR_RGB2GRAY) for x in range(a, b)], 1) for y in range(y0, y1)])
    none = cv2.morphologyEx((canvas < 3).astype(np.uint8), cv2.MORPH_OPEN, disc(5))
    small = cv2.medianBlur(cv2.resize(canvas, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA), 41)
    paper = cv2.resize(small, canvas.shape[::-1]).astype(np.int16)
    ink = ((paper - canvas > 20) & (none == 0)).astype(np.uint8)
    # the joints of the sheets, ruled right across, are not on the ground
    for across in (np.ones((1, 900), np.uint8), np.ones((900, 1), np.uint8)):
        ink &= 1 - cv2.dilate(cv2.morphologyEx(cv2.dilate(ink, np.ones((3, 3), np.uint8)), cv2.MORPH_OPEN, across), np.ones((3, 3), np.uint8))
    solid = long(ink, 9) | none
    s = runs(solid, 1.5, 9.0, 300)
    # A road laid out but not yet fenced lies between broken lines: join the dashes, and look only where nothing solid is near.
    dashed = long(cv2.morphologyEx(ink, cv2.MORPH_CLOSE, disc(1.3)), 14) | none
    far = (cv2.distanceTransform(1 - solid, cv2.DIST_L2, 5) > 5 / METRE).astype(np.uint8)
    s |= runs(dashed, 1.0, 7.0, 300) & far
    left, right = (edge[k] - a) * 256, (edge[k + 1] - a) * 256
    np.save(WORK / f"streets{k}.npy", np.packbits(cv2.resize(s[:, left:right], None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA) > 0, axis=1))
    np.save(WORK / f"solid{k}.npy", np.packbits(cv2.resize(solid[:, left:right], None, fx=0.5, fy=0.5, interpolation=cv2.INTER_NEAREST) > 0, axis=1))


def raster(name):
    x0, y0, x1, y1 = frame()
    edge = [round(x0 + (x1 - x0) * i / BLOCKS) for i in range(BLOCKS + 1)]
    return np.concatenate([np.unpackbits(np.load(WORK / f"{name}{k}.npy"), axis=1)[:, : (edge[k + 1] - edge[k]) * 128] for k in range(BLOCKS)], 1)


def graph(skeleton):
    """Edges of a one-pixel skeleton: pixel runs between its ends and junctions."""
    s = np.pad(skeleton, 1).astype(np.uint8)
    count = cv2.filter2D(s, cv2.CV_8U, np.array([[1, 1, 1], [1, 0, 1], [1, 1, 1]], np.uint8), borderType=cv2.BORDER_CONSTANT) * s
    joint = ((count != 2) & (s > 0)).astype(np.uint8)
    n, lab = cv2.connectedComponents(joint, connectivity=8)
    middle = np.array([[0, 0]] + [[0, 0]] * (n - 1), float)
    ys, xs = np.nonzero(joint)
    size = np.bincount(lab[ys, xs], minlength=n)
    middle = np.column_stack([np.bincount(lab[ys, xs], xs, n), np.bincount(lab[ys, xs], ys, n)]) / np.maximum(size, 1)[:, None]
    m, line = cv2.connectedComponents(((s > 0) & (joint == 0)).astype(np.uint8), connectivity=8)
    ys, xs = np.nonzero(line)
    order = np.argsort(line[ys, xs], kind="stable")
    ys, xs, ids = ys[order], xs[order], line[ys[order], xs[order]]
    edges = []
    for part in np.split(np.arange(len(ids)), np.flatnonzero(np.diff(ids)) + 1):
        p = np.column_stack([xs[part], ys[part]])
        near = {int(v): i for i, q in enumerate(p) for v in np.unique(lab[q[1] - 1 : q[1] + 2, q[0] - 1 : q[0] + 2]) if v}
        if not near or len(near) > 2:
            continue
        # walk along it from one end
        first = p[next(iter(near.values()))]
        done, tree, at = [first], {tuple(q) for q in p.tolist()} - {tuple(first.tolist())}, first
        while tree:
            step = next((q for d in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)) if (q := (at[0] + d[0], at[1] + d[1])) in tree), None)
            if step is None:
                break
            tree.discard(step)
            done.append(np.array(step))
            at = step
        a, b = next(iter(near)), list(near)[-1]
        edges.append([a, b, np.vstack([middle[a], np.array(done, float), middle[b]]) - 1])
    return edges


def lines():
    import pandas as pd
    from skimage.morphology import skeletonize

    street = raster("streets")
    clear = cv2.distanceTransform(1 - raster("solid"), cv2.DIST_L2, 5) * METRE * 2
    street = cv2.morphologyEx(cv2.morphologyEx(street, cv2.MORPH_CLOSE, disc(1.5, METRE * 2)), cv2.MORPH_OPEN, disc(1.2, METRE * 2))
    edges = graph(skeletonize(street > 0))
    # prune the whiskers a few times over
    for least in (6, 12, 18, 22):
        ends = np.bincount([e[k] for e in edges for k in (0, 1)])
        edges = [e for e in edges if not (1 in (ends[e[0]], ends[e[1]]) and len(e[2]) * METRE * 2 < least)]
    text = pd.read_pickle(WORK / "text.pickle")
    word = text.label_corrected.fillna(text.label_raw).astype(str)
    level = text.label_raw.astype(str).str.match(r"^\W*(B\.?\s*M|[2-9]\d[.·]\d)")
    name = word.str.match(r"^[A-Z’'. ]{4,}$") & ~word.str.contains(r"CEMETERY|WANST|LEYTON$|HAM$|ESSEX")
    marks = cKDTree(text[level | name][["x", "z"]].values.astype(float))
    out = []
    ends = np.bincount([e[k] for e in edges for k in (0, 1)])
    for a, b, p in edges:
        q = to_scene(p + 0.5, 2)
        line = LineString(q)
        along = shapely.get_coordinates(shapely.segmentize(line, 4))
        named = marks.query_ball_point(along, 7.5)
        hits = len({i for h in named for i in h})
        w = clear[np.clip(np.round(p[:, 1]).astype(int), 0, clear.shape[0] - 1), np.clip(np.round(p[:, 0]).astype(int), 0, clear.shape[1] - 1)] * 2
        out.append({"a": int(a), "b": int(b), "hits": hits, "length": round(line.length, 1), "width": round(float(np.median(w)), 2), "loose": int((ends[a] == 1) + (ends[b] == 1)), "line": np.round(shapely.get_coordinates(line.simplify(0.8)), 2).tolist()})
    (WORK / "street-edges.json").write_text(json.dumps(out))
    print(len(out), "edges", round(sum(e["length"] for e in out) / 1000, 1), "km; named", round(sum(e["length"] for e in out if e["hits"]) / 1000, 1))


def register(kind):
    """Lines of data/maps/north-east-1893.txt of one kind, each a list of its fields."""
    rows = [[t.strip() for t in line.split("|")] for line in (ROOT / "data/maps/north-east-1893.txt").read_text().splitlines() if line.strip() and line[0] != "#"]
    return [r[1:] for r in rows if r[0] == kind]


points = lambda text: np.array([[float(v) for v in p.split(",")] for p in text.split()])


def smooth(q):
    """Without the small steps of the pixels."""
    q = shapely.get_coordinates(shapely.segmentize(LineString(q).simplify(0.4), 3))
    if len(q) > 6:
        w = np.array([1, 2, 3, 2, 1]) / 9
        p = np.pad(q, ((2, 2), (0, 0)), mode="reflect", reflect_type="odd")
        q = np.column_stack([np.convolve(p[:, k], w, "valid") for k in (0, 1)])
    return shapely.get_coordinates(LineString(q).simplify(0.7))


def join():
    edges = json.loads((WORK / "street-edges.json").read_text())
    hand = [{"name": n, "width": float(w), "line": points(p), "hand": True} for n, w, p in register("street")]
    shut = shapely.union_all([shapely.Polygon(points(p)) for _, p in register("without")] + [LineString(points(p)[:, :2]).buffer(float(w) / 2) for _, w, p in register("railway")])
    main_ = shapely.union_all([LineString(h["line"]).buffer(h["width"] / 2 + 3, cap_style="flat") for h in hand])
    keep = {i for i, e in enumerate(edges) if e["hits"]}
    for _ in range(6):  # a stretch without a name, between two that have one
        nodes = {edges[i][k] for i in keep for k in "ab"}
        more = {i for i, e in enumerate(edges) if i not in keep and e["length"] < 160 and e["a"] != e["b"] and e["a"] in nodes and e["b"] in nodes}
        if not more:
            break
        keep |= more
    kept = [edges[i] for i in sorted(keep)]
    # neither a railway yard nor beside a road read by eye
    kept = [e for e in kept if (g := LineString(e["line"])).intersection(shut).length < 0.4 * g.length and g.intersection(main_).length < 0.6 * g.length]
    lines_ = [smooth(e["line"]) for e in kept] + [h["line"] for h in hand]
    # Bridge the gaps: a loose end is carried straight on to the street it points at.
    outlines = pickle.loads((WORK / "footprints-wide.pickle").read_bytes())
    houses = STRtree(outlines)
    shapes = [LineString(q) for q in lines_]
    tree = STRtree(shapes)
    at = {}
    for i, q in enumerate(lines_):
        for k in (0, -1):
            at.setdefault(tuple(np.round(q[k] / 6).astype(int)), []).append(i)
    links = []
    for i, q in enumerate(lines_[: len(kept)]):
        for k, k2 in ((0, min(3, len(q) - 1)), (-1, -min(4, len(q)))):
            p = q[k]
            if len(tree.query(shapely.Point(p), predicate="dwithin", distance=4)) > 1:
                continue
            d = p - q[k2]
            if not np.hypot(*d):
                continue
            d = d / np.hypot(*d)
            best = None
            for angle in np.radians(np.arange(-24, 25, 4)):
                u = np.array([d[0] * np.cos(angle) - d[1] * np.sin(angle), d[0] * np.sin(angle) + d[1] * np.cos(angle)])
                ray = LineString([p + u * 0.5, p + u * GAP])
                for j in tree.query(ray, predicate="intersects"):
                    if j == i:
                        continue
                    s = shapely.line_locate_point(ray, ray.intersection(shapes[j])) if ray.intersection(shapes[j]).geom_type == "Point" else None
                    if s is None:
                        continue
                    cost = s * (1 + 2.5 * abs(angle))
                    if best is None or cost < best[0]:
                        best = (cost, p + u * (s + 0.5))
            if best is not None:
                link = LineString([p, best[1]])
                if not len(houses.query(link.buffer(2), predicate="intersects")) and not link.intersects(shut):
                    links.append((i, link))
    out = [{"width": min(WIDEST, max(NARROWEST, e["width"])), "line": np.round(q, 2).tolist()} for e, q in zip(kept, lines_)]
    out += [{"width": out[i]["width"], "line": np.round(shapely.get_coordinates(g), 2).tolist(), "link": True} for i, g in links]
    out += [{**h, "line": h["line"].tolist()} for h in hand]
    (WORK / "streets.json").write_text(json.dumps({"streets": out}))
    print(len(kept), "stretches", len(links), "links", len(hand), "by eye;", round(sum(LineString(s["line"]).length for s in out) / 1000, 1), "km")


if __name__ == "__main__":
    {"plan": lambda: plan(int(sys.argv[2])), "lines": lines, "join": join}[sys.argv[1]]()
