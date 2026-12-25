"""Raise the houses, shops, pubs, chapels, schools, works and stations of Canning Town and Custom House from the mapped outlines of 1893-96.

The houses are made as in Silvertown (build_silvertown_town.py); landmarks come from the hand-read registers
data/maps/canning-town-1893.txt and custom-house-1893.txt, which takes in Plaistow south of the sewer. Give one name to build one. Run after build_south_transport.py and build_north_streets.py, whose streets it needs.
"""
import functools
import json
import sys
from dataclasses import dataclass

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.strtree import STRtree

import south_railways
from build_royal_docks import OUT, ROOT, polygons, sha
from build_silvertown_town import DISTRICT as SILVERTOWN, MODELLED, frames, raise_houses
from trace_south_streets import E0, N0, footprints
from yard_layer import YARDS, Ground, Inputs, buildings, common, mesh, points, read, write

HOUSE = 4.6  # metres of street to a house, where a whole row is mapped as one
BOROUGH = "data/maps/west-ham-1911.geojson"
view = lambda i, n, p, t: {"id": i, "name": n, "position": p, "target": t, "fov": 60}


@dataclass(frozen=True)
class District:
    title: str
    region: object
    houses: int  # at least this many
    pubs: int
    stations: int
    views: list
    shops: str

    register = property(lambda self: f"data/maps/{next(k for k, v in DISTRICTS.items() if v is self)}-1893.txt")


DISTRICTS = {
    "canning-town": District(
        "Canning Town", box(-60, 575, 1440, 2720), 6500, 63, 2,
        [view("rathbone-street", "Rathbone Street", [772.8, 5, 1756], [760, 3, 1668]), view("canning-town-station", "Canning Town station", [372, 24, 1690], [425, 3, 1645]),
         view("barking-road-library", "Barking Road — Public Hall and Library", [688, 7, 1526], [745, 6, 1462]), view("hallsville", "Hallsville from above", [640, 90, 2130], [790, 0, 1950]),
         view("st-lukes", "St Luke’s Church and the Tidal Basin streets", [860, 45, 2170], [930, 4, 2070]), view("tidal-basin-station", "Tidal Basin station", [1015, 16, 2425], [1070, 3, 2380]),
         view("star-lane", "Star Lane and the newer streets", [1010, 70, 1130], [1130, 0, 1010]), view("hermit-road-school", "Board school west of Hermit Road", [806, 34, 860], [728, 4, 915])],
        "Barking Road, Victoria Dock Road and Rathbone Street"),
    "custom-house": District(
        "Custom House", box(1440, 575, 3320, 2320), 2300, 10, 1,
        [view("custom-house-station", "Custom House station", [1800, 24, 2318], [1868, 3, 2274]), view("freemasons-road", "Freemasons Road", [1722, 5, 1990], [1716, 3, 1890]),
         view("custom-house-streets", "Custom House from above", [1560, 95, 2260], [1720, 0, 2070]), view("prince-of-wales-road", "Prince of Wales Road and the marsh", [2330, 70, 2260], [2480, 0, 2090]),
         view("denmark-street-school", "Denmark Street — the board school", [1530, 38, 1110], [1470, 5, 1045]), view("st-andrews-plaistow", "St Andrew’s Church, Plaistow", [1805, 34, 700], [1880, 6, 645]),
         view("recreation-ground", "Recreation ground, Beckton Road", [1690, 45, 1420], [1860, 0, 1530])],
        "Barking Road, Victoria Dock Road and Freemasons Road"),
}


@functools.cache
def outlines(name):
    """The mapped outlines of the district: whole terraces, taken by the middle of each run of touching buildings."""
    region = DISTRICTS[name].region
    near = region.buffer(260)
    borough = shapely.transform(shape(json.loads((ROOT / BOROUGH).read_text())["features"][0]["geometry"]), lambda p: np.column_stack([p[:, 0] - E0, N0 - p[:, 1]])).buffer(0)
    shapely.prepare(borough)
    shapes = [g for g in footprints() if g.area >= 3 and not g.buffer(-0.3).is_empty and near.intersects(g) and borough.contains(g.centroid) and not SILVERTOWN.contains(g.centroid)]
    lead = list(range(len(shapes)))

    def top(i):
        while lead[i] != i:
            lead[i] = lead[lead[i]]
            i = lead[i]
        return i

    for i, j in STRtree(shapes).query(shapes, predicate="dwithin", distance=0.3).T.tolist():
        lead[top(i)] = top(j)
    run = np.array([top(i) for i in range(len(shapes))])
    c, area = shapely.get_coordinates(shapely.centroid(shapes)), shapely.area(shapes)
    middle = np.column_stack([np.bincount(run, c[:, k] * area, len(shapes)) for k in (0, 1)]) / np.maximum(np.bincount(run, area, len(shapes)), 1e-9)[:, None]
    inside = shapely.contains_xy(region, middle)[run]
    return [g for g, keep in zip(shapes, inside) if keep]


def split(g, turn):
    """The houses of a row that the source holds as one outline, cut at even widths along the street; or nothing."""
    c = np.array(g.centroid.coords[0])
    u, v = np.array([np.cos(turn), np.sin(turn)]), np.array([-np.sin(turn), np.cos(turn)])
    a, b = ((shapely.get_coordinates(g) - c) @ np.column_stack([u, v])).T
    long, deep = np.ptp(a), np.ptp(b)
    n = round(long / HOUSE)
    # A row has a bay or a back addition for each house or pair of houses; a works or a hall is a plainer outline.
    if n < 2 or not 6 < deep < 18 or len(g.simplify(0.25).exterior.coords) - 1 < 4 * n:
        return []
    marks = a.min() + long * np.arange(n + 1) / n
    slabs = [Polygon([c + u * s + v * t for s, t in ((lo, b.min() - 1), (hi, b.min() - 1), (hi, b.max() + 1), (lo, b.max() + 1))]) for lo, hi in zip(marks, marks[1:])]
    parts = [max((p for p in shapely.get_parts(g.intersection(s)) if p.geom_type == "Polygon"), key=lambda p: p.area, default=Polygon()) for s in slabs]
    return parts if min(p.area for p in parts) > 0.5 * g.area / n else []


def surface(inputs, region, *names):
    """The height of the nearest road surface within reach of a point, or minus infinity."""
    soup = []
    for name in names:
        s = inputs.json(f"docs/data/{name}.json")["surfaces"]["road"]
        soup.append(inputs.indexed(s["positionFile"], s["indexFile"]).astype(float))
    soup = np.concatenate(soup)
    x0, z0, x1, z1 = region.buffer(150).bounds
    mid = soup.mean(1)
    soup = soup[(mid[:, 0] > x0) & (mid[:, 0] < x1) & (mid[:, 2] > z0) & (mid[:, 2] < z1)]
    flat = shapely.polygons(soup[:, :, [0, 2]])
    tree = STRtree(flat)

    def at(p, reach=5):
        i = tree.query_nearest(Point(p), max_distance=reach, all_matches=False)
        if not len(i):
            return -np.inf
        q = shapely.get_coordinates(shapely.shortest_line(flat[i[0]], Point(p)))[0]
        near = soup[i[0]]
        d = np.hypot(*(near[:, [0, 2]] - q).T) + 1e-6
        return float((near[:, 1] / d).sum() / (1 / d).sum())

    return at


def build(NAME):
    place = DISTRICTS[NAME]
    REGION = place.region
    inputs, register = Inputs(place.register, BOROUGH, south_railways.PATH), read(place.register)
    ground = Ground(inputs, YARDS, east=True)
    south, north = inputs.json("docs/data/south-transport.json"), inputs.json("docs/data/north-streets.json")
    streets = [(s["name"], LineString(s["route"]), s.get("width")) for s in south["streets"] + north["streets"] if len(s["route"]) > 1]
    near = REGION.buffer(120)
    road = shapely.union_all([*[g for g in shapely.get_parts(polygons(south["roadPolygons"])) if g.intersects(near)], *[l.buffer(w / 2, cap_style="flat") for _, l, w in streets if w and l.intersects(near)]])
    shapely.prepare(road)
    kerb = surface(inputs, REGION, "south-transport", "north-streets")
    made = shapely.union_all([polygons(y["envelope"]) for y in ground.yards] + [polygons(ground.docks["envelope"])])
    shapely.prepare(made)
    boxes = [b["footprint"] for name in (*MODELLED, "factory-buildings", "silvertown-town", "thames-ironworks") for b in inputs.json(f"docs/data/{name}.json")["buildings"] if len(b.get("footprint", [])) > 2]
    boxes += [r["footprint"] for r in inputs.json("docs/data/housing-detail.json")["rows"] if len(r.get("footprint", [])) > 2]
    modelled = np.array([Polygon(b).buffer(0) for b in boxes], object)
    taken = STRtree(modelled)
    clear = shapely.union_all([Polygon(points(t)) for (t,) in register["clear"]])
    level = ground.level(REGION.buffer(160))
    floors = {}

    def floor(g):
        key = id(g)
        if key not in floors:
            floors[key] = level(shapely.get_coordinates(g.exterior)[:-1])
        return floors[key]

    shapes = []
    for g in outlines(NAME):
        c = g.centroid
        if made.contains(c) or clear.contains(c):
            continue
        hit = taken.query(g, predicate="intersects")
        if len(hit) and shapely.union_all(modelled[hit]).intersection(g).area > 0.25 * g.area:
            continue
        if road.intersection(g).area > 0.5 * g.area or floor(g).min() < -1.2:  # stairs, bridges and jetties
            continue
        shapes.append(g)
    tree = STRtree(shapes)

    used, rows, styles = set(), [], []

    ring_of = lambda g: " ".join(f"{x:.3f},{z:.3f}" for x, z in shapely.get_coordinates(g.exterior)[:-1])

    def find(outline):
        at = Point(points(outline[3:])[0])
        hit = [i for i in tree.query(at.buffer(1.5), predicate="intersects") if shapes[i].area > 12]
        assert hit, f"no mapped building at {outline}"
        i = min(hit, key=lambda i: shapes[i].distance(at))
        assert i not in used, f"{outline} is used twice"
        used.add(i)
        return ring_of(shapes[i])

    def claim(outline):
        g = Polygon(points(outline))
        used.update(int(i) for i in tree.query(g, predicate="intersects") if shapes[i].intersection(g).area > 0.3 * shapes[i].area)
        return outline

    for name, style, storeys, height, material, bays, options, outline in register["building"]:
        if outline.startswith("os "):
            outline = find(outline)
        else:
            claim(outline)
        rows.append(["town", name, storeys, height, material, bays, options, outline])
        styles.append(style)
    pubs = []
    for name, storeys, height, outline in register["pub"]:
        outline = find(outline) if outline.startswith("os ") else claim(outline)
        pubs.append({"name": None if name == "-" else name, "row": len(rows)})
        rows.append(["town", name if name != "-" else "Public house", storeys, height, "brick", 1, "-", outline])
        styles.append("pub")

    turns, touching = frames(shapes, tree)
    rowed = {i: parts for i, g in enumerate(shapes) if i not in used and g.area > 45 and (parts := split(g, turns[i]))}
    print("rows mapped as one outline:", len(rowed), "into", sum(map(len, rowed.values())), sorted((len(v), *[round(k) for k in shapes[i].centroid.coords[0]]) for i, v in rowed.items())[-40:])
    left = [i for i in range(len(shapes)) if i not in rowed]
    used = {n for n, i in enumerate(left) if i in used}
    shapes = [shapes[i] for i in left] + [p for parts in rowed.values() for p in parts]
    tree = STRtree(shapes)
    turns, touching = frames(shapes, tree)
    shopping = [(shapely.union_all([l for n, l, _ in streets if n.split(",")[0] == name]), float(reach)) for name, reach in register["shopstreet"]]
    assert not any(l.is_empty for l, _ in shopping)
    houses, sheds, spare = raise_houses(shapes, used, turns, touching, tree, road, floor, lambda p: any(l.distance(p) < reach for l, reach in shopping))
    for h in houses:
        h["shop"] = h["shop"] and not h["bay"]
        v = np.array([-np.sin(h["turn"]), np.cos(h["turn"])])
        # A street on a bank carries its doorsteps with it.
        h["y"] = round(max(h["y"], min(kerb(np.array(h["at"]) + v * h["v"][0]) + 0.02, h["y"] + 2.5)), 2)
    # Everything else keeps its plain outline: outbuildings, and larger works with their roofs in bays.
    for i, g in spare:
        ring = " ".join(f"{x:.2f},{z:.2f}" for x, z in shapely.get_coordinates(g.simplify(0.25).exterior)[:-1])
        side = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
        across = min(np.hypot(*(side[1] - side[0])), np.hypot(*(side[2] - side[1])))
        size = (1, 6.5) if g.area > 220 else (2, 6) if g.area > 45 else (1, 3)
        rows.append(["town", "Works" if g.area > 220 else "Building", *size, "brick", max(1, round(across / 13)), "iron" if g.area > 220 and g.centroid.x < 330 else "-", ring])
        styles.append("works" if g.area > 220 else "plain")
    ranges, land, marks = [], {"town": REGION.buffer(200)}, len(register["building"]) + len(pubs)
    for a, b in [(0, marks), *((k, k + 150) for k in range(marks, len(rows), 150))]:  # in parts: the outlines do not overlap
        for r, _ in buildings(NAME, {"building": rows[a:b]}, land, Polygon(), level):
            r.update(id=f"{NAME}-{len(ranges)}", style=styles[len(ranges)])
            if r["style"] in ("church", "chapel"):  # a steep roof, on walls lower by part of what it gains
                span = r["localBounds"][1][1] - r["localBounds"][0][1]
                r["roofRise"] = round(max(r["roofRise"], min(9.5, span * (0.5 if r["style"] == "church" else 0.36))), 2)
            ranges.append(r)
    for p in pubs:
        b = ranges[p["row"]]
        ring, walls = b["footprint"], []
        whole = Polygon(ring)
        for a, z in zip(ring, ring[1:] + ring[:1]):
            mid = Point((a[0] + z[0]) / 2, (a[1] + z[1]) / 2)
            if np.hypot(z[0] - a[0], z[1] - a[1]) > 3 and road.distance(mid) < 7 and not any(shapes[j].buffer(0.4).contains(mid) and not shapes[j].buffer(-0.5).intersects(whole) for j in tree.query(mid.buffer(0.5))):
                walls.append([a, z])
        if not walls:  # set back from the street: its nearest wall
            walls = [min(([a, z] for a, z in zip(ring, ring[1:] + ring[:1]) if np.hypot(z[0] - a[0], z[1] - a[1]) > 3), key=lambda w: road.distance(LineString(w)))]
            print("set back", p["name"], round(b["x"]), round(b["z"]), round(road.distance(LineString(walls[0])), 1))
        step = max(kerb([(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], 7) for a, z in walls)
        b["baseHeight"] = round(max(b["baseHeight"], min(step + 0.02 - b["landscapeLift"], b["baseHeight"] + 2.5)), 3)
        p.update(y=round(b["landscapeLift"] + b["baseHeight"], 2), walls=walls, centre=[b["x"], b["z"]])

    # Trodden earth around the houses, from the road back to the yard ends.
    tracks = [(t["name"], t["line"], t["tracks"]) for t in south_railways.read(ROOT)[0] if t["line"].intersects(near)]
    running = shapely.union_all([l.buffer(1.7 * (n - 1) + 1.5) for name, l, n in tracks if "Woolwich branch" in name])
    lines = shapely.union_all([l.buffer(1.7 * (n - 1) + 2.4) for _, l, n in tracks])
    town = shapely.simplify(shapely.union_all(shapely.buffer(shapes, 0.05)), 0.2)
    cut = shapely.union_all([road.buffer(-1.5), lines.buffer(-1.4), made])
    earth = town.buffer(12, quad_segs=3).buffer(-8.5, quad_segs=3).union(town.buffer(3, quad_segs=3)).intersection(REGION.buffer(60)).difference(cut).buffer(-0.3).buffer(0.3)
    earth = shapely.union_all([Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > 12]) for p in shapely.get_parts(earth) if p.area > 20]).difference(cut)
    school = shapely.union_all([Polygon(points(t)).buffer(0) for (t,) in register["yard"]]).difference(cut)
    earth = earth.union(school)
    earth = shapely.simplify(shapely.union_all([p for p in shapely.get_parts(earth) if p.geom_type == "Polygon" and p.area > 5]), 0.15).buffer(0)
    surfaces = {"earth": mesh(NAME, "earth", earth, lambda xz: level(xz) + 0.1, 9)}

    # Stations.
    y_at = lambda p: round(float(level(np.array([p], float))[0]), 2)
    stations = {}
    part = lambda n: stations.setdefault(n, {"name": n, "platforms": [], "huts": [], "bridges": []})
    for name, which, outline in register["platform"]:
        whole = Polygon(points(outline)).buffer(0)
        g = max(shapely.get_parts(whole.difference(running)), key=lambda p: p.area)
        assert g.area > 0.55 * whole.area, (name, which, g.area, whole.area)
        ring = shapely.get_coordinates(shapely.segmentize(g, 12).exterior)[:-1]
        c = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
        u = max((c[1] - c[0], c[2] - c[1]), key=lambda d: np.hypot(*d))
        u = u / np.hypot(*u) * (1 if u[0] > 0 else -1)
        at = np.array(g.representative_point().coords[0]) - u * 2.2
        part(name)["platforms"].append({"which": which, "ring": np.round(np.column_stack([ring, level(ring)]), 2).tolist(), "board": np.round([*at, *u, y_at(at)], 3).tolist()})
    for name, material, height, lift, outline in register["hut"]:
        part(name)["huts"].append({"material": material, "height": float(height), "raised": float(lift), "ring": points(outline), "y": max(y_at(p) for p in points(outline))})
    for name, kind, way, *stairs in register["bridge"]:
        part(name)["bridges"].append({"covered": kind == "covered", "way": [[*p, y_at(p)] for p in points(way)], "stairs": [[[*p, y_at(p)] for p in points(s)] for s in stairs]})
    # School walls, on the ground and open where a street or a building stands; and the trees of a recreation ground.
    solid, walls = road.buffer(0.3).union(shapely.union_all([Polygon(b["footprint"]) for b in ranges if Polygon(b["footprint"]).distance(school) < 30]).buffer(0.2)), []
    for (line,) in register["wall"]:
        for piece in shapely.get_parts(LineString(points(line)).difference(solid)):
            if piece.length > 1:
                walls.append([[*np.round(c, 2).tolist(), y_at(c)] for c in shapely.get_coordinates(shapely.segmentize(piece, 8))])
    trees = []
    for spacing, line in register.get("trees", []):
        line = LineString(points(line))
        for s in np.arange(2, line.length, float(spacing)):
            p = np.round(shapely.get_coordinates(line.interpolate(s))[0] + 0.7 * np.array([np.sin(s * 7), np.cos(s * 5)]), 2)
            if not cut.contains(Point(p)) and all(np.hypot(p[0] - x, p[1] - z) > 5 for x, z, _ in trees):
                trees.append([*p.tolist(), y_at(p)])
    write(NAME, {
        **common(ground, inputs), "buildings": ranges, "structures": [], "holders": [], "sites": [{"id": NAME, "name": place.title}], "leastWall": 0.05, "partyWalls": True, "surfaces": surfaces,
        "houses": [{k: v for k, v in h.items() if k != "index"} for h in houses],
        "sheds": [{"ring": np.round(shapely.get_coordinates(shapely.simplify(g, 0.3).exterior)[:-1], 2).tolist(), "y": round(float(floor(g).min()), 2)} for _, g in sheds],
        "pubs": [{k: v for k, v in p.items() if k != "row"} for p in pubs], "stations": list(stations.values()),
        "schoolWalls": walls, "trees": trees, "views": place.views,
        "limitations": [
            "Outlines are the mapped buildings of 1893-96, squared up. Streets built between then and 1900 are missing.",
            "Fronts, windows, doors and heights are types. Bay windows are drawn only where the plan draws them; yard fences are placed by rule.",
            f"Houses without bays on {place.shops} are drawn as shops; the plan does not mark shops one by one.",
            "Public houses are marked P.H. on the plan. Only those that fit one directory address without doubt are named.",
            "Churches, chapels, schools, works and stations are plain shapes on their mapped outlines.",
        ],
    })


def check(NAME):
    place = DISTRICTS[NAME]
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild {NAME}"
    h = d["houses"]
    road = polygons(json.loads((OUT / "south-transport.json").read_text())["roadPolygons"])
    shapely.prepare(road)
    corner = lambda q, a, b: (q["at"][0] + a * np.cos(q["turn"]) - b * np.sin(q["turn"]), q["at"][1] + a * np.sin(q["turn"]) + b * np.cos(q["turn"]))
    body = [Polygon([corner(q, a, b) for a, b in ((q["u"][0], q["v"][0]), (q["u"][1], q["v"][0]), (q["u"][1], q["v"][1]), (q["u"][0], q["v"][1]))]) for q in h]
    blocked = [(round(road.intersection(g).area), q["at"]) for g, q in zip(body, h) if road.intersects(g)]
    bad = sorted((b for b in blocked if b[0] > 6), reverse=True)
    clash = [h[i]["at"] for i, j in STRtree(body).query(body, predicate="intersects").T.tolist() if i < j and body[i].intersection(body[j]).area > 0.2 * body[i].area]
    print(NAME, len(h), "houses,", sum(bool(q["bay"]) for q in h), "with bays,", sum(q["shop"] for q in h), "shops,", len(d["pubs"]), "pubs,", len(d["buildings"]), "other buildings,", len(d["sheds"]), "sheds; in the road", len(bad), bad[:6], "clashes", len(clash), clash[:6])
    assert len(h) > place.houses and len(d["pubs"]) == place.pubs and len(d["stations"]) == place.stations
    assert len(bad) < 40 and len(clash) < 60


if __name__ == "__main__":
    for name in sys.argv[1:] or DISTRICTS:
        build(name)
        check(name)
