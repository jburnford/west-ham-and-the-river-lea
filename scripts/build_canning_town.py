"""Raise the houses, shops, pubs, chapels, schools, works and stations of West Ham's districts from the mapped outlines of 1893-96.

The houses are made as in Silvertown (build_silvertown_town.py); landmarks come from the hand-read registers
data/maps/canning-town-1893.txt and custom-house-1893.txt, which takes in Plaistow south of the sewer, and west-ham-north-1893.txt
for the five districts north of it, whose houses come in several types (north_houses.py). Give one name to build one. Run after build_south_transport.py and build_north_streets.py, whose streets it needs.
"""
import functools
import importlib
import json
import sys
from dataclasses import dataclass

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.strtree import STRtree

import north_houses
import south_railways
import trace_south_streets
from build_royal_docks import OUT, ROOT, polygons, sha
from build_silvertown_town import DISTRICT as SILVERTOWN, MODELLED, frames, raise_houses
from trace_south_streets import E0, N0, footprints
from yard_layer import YARDS, Ground, Inputs, buildings, common, mesh, points, read, write

HOUSE = 4.6  # metres of street to a house, where a whole row is mapped as one
BOROUGH = "data/maps/west-ham-1911.geojson"
SOUTH = {k: getattr(trace_south_streets, k) for k in ("AREA", "CACHE", "STREETS", "LINK")}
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
    north: bool = False

    register = property(lambda self: "data/maps/west-ham-north-1893.txt" if self.north else f"data/maps/{next(k for k, v in DISTRICTS.items() if v is self)}-1893.txt")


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
    "plaistow": District(
        "Plaistow", box(-1500, -480, 2800, 575), 5200, 15, 0,
        [view("plaistow-shops", "High Street, Plaistow — the shops", [1530, 6, 60], [1500, 3, -10]), view("plaistow-from-above", "Plaistow from above", [1500, 120, 420], [1560, 0, 150]),
         view("balaam-street", "Balaam Street", [1596, 5, 330], [1604, 3, 240]), view("abbey-road-streets", "Streets behind Abbey Mills", [420, 90, -60], [520, 0, -260])],
        "High Street, Barking Road and Balaam Street", True),
    "upton": District(
        "Upton and Upton Park", box(900, -1500, 2800, -480), 2700, 5, 0,
        [view("upton-lane", "Upton Lane", [1487, 5, -1200], [1486, 3, -1300]), view("st-antonys", "St Antony’s Church and the monastery", [1700, 35, -1085], [1650, 5, -1020]),
         view("ham-park-road", "Ham Park Road and the park", [1150, 40, -1160], [1230, 0, -1250]), view("green-street", "Green Street", [2010, 60, -950], [2100, 0, -1080])],
        "Green Street, Upton Lane and Plashet Road", True),
    "stratford": District(
        "Stratford and West Ham village", box(-1500, -1500, 900, -480), 4900, 27, 0,
        [view("stratford-broadway", "The Broadway — St John’s Church and the Town Hall", [150, 26, -1175], [55, 9, -1195]), view("stratford-town-hall", "Stratford Town Hall", [0, 25.7, -1175], [12, 10, -1095]),
         view("angel-lane", "Angel Lane", [-78, 5, -1230], [-88, 3, -1330]), view("west-ham-church", "All Saints Church, West Ham village", [455, 26, -590], [505, 6, -650]),
         view("carpenters-estate", "The Carpenters’ estate", [-380, 90, -640], [-440, 0, -760])],
        "the Broadway, High Street, Angel Lane, Church Street and West Ham Lane", True),
    "stratford-new-town": District(
        "Stratford New Town and Maryland", box(-1500, -3000, 480, -1500), 2700, 14, 0,
        [view("new-town", "Stratford New Town", [-60, 100, -1960], [-180, 0, -2100]), view("the-grove", "The Grove", [196, 5, -1480], [190, 4, -1570]),
         view("leytonstone-road", "Leytonstone Road and the board school", [385, 32, -1860], [335, 5, -1905]), view("st-pauls-maryland", "St Paul’s Church", [-100, 22, -1905], [-68, 6, -1868])],
        "the Grove, Angel Lane, Leyton Road and Leytonstone Road", True),
    "forest-gate": District(
        "Forest Gate", box(480, -3000, 2800, -1500), 5200, 15, 0,
        [view("woodgrange-road", "Woodgrange Road", [1618, 6, -1950], [1590, 4, -2060]), view("claremont-road", "The Woodgrange Estate — Claremont Road", [2150, 10.8, -2084], [2210, 1.8, -2098]),
         view("woodgrange-estate", "The Woodgrange Estate from above", [2040, 90, -1960], [2060, 0, -2100]), view("earlham-grove", "Earlham Grove", [1330, 6, -1966], [1230, 3, -1938]),
         view("emmanuel-church", "Emmanuel Church and Romford Road", [1655, 18, -1745], [1705, 6, -1778]), view("forest-gate-streets", "Forest Gate from above", [1180, 130, -2060], [1080, 0, -2300])],
        "Woodgrange Road, Forest Lane, Upton Lane and Romford Road", True),
}


@functools.cache
def outlines(name):
    """The mapped outlines of the district: whole terraces, taken by the middle of each run of touching buildings."""
    region, north = DISTRICTS[name].region, DISTRICTS[name].north
    if north:
        importlib.reload(importlib.import_module("trace_north_streets"))  # points footprints() at the northern half
    else:
        trace_south_streets.__dict__.update(SOUTH)
    near = region.buffer(260)
    borough = shapely.transform(shape(json.loads((ROOT / BOROUGH).read_text())["features"][0]["geometry"]), lambda p: np.column_stack([p[:, 0] - E0, N0 - p[:, 1]])).buffer(0)
    shapely.prepare(borough)
    shapes = [g for g in [*footprints(), *(north_houses.missing() if north else [])] if g.area >= 3 and not g.buffer(-0.3).is_empty and near.intersects(g) and borough.contains(g.centroid) and not SILVERTOWN.contains(g.centroid)]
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


def split(g, turn, least=2):
    """The houses of a row that the source holds as one outline, cut at even widths along the street; or nothing."""
    c = np.array(g.centroid.coords[0])
    u, v = np.array([np.cos(turn), np.sin(turn)]), np.array([-np.sin(turn), np.cos(turn)])
    a, b = ((shapely.get_coordinates(g) - c) @ np.column_stack([u, v])).T
    long, deep = np.ptp(a), np.ptp(b)
    n = round(long / HOUSE)
    # A row has a bay or a back addition for each house or pair of houses; a works or a hall is a plainer outline.
    if n < least or not 6 < deep < 18 or len(g.simplify(0.25).exterior.coords) - 1 < 4 * n:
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


def stand(view, level):
    """A view whose heights were given above the ground, set on the ground of the higher northern districts."""
    lift = lambda p: [p[0], round(p[1] + max(0.0, float(level(np.array([[p[0], p[2]]]))[0])), 1), p[2]]
    return {**view, **{k: lift(view[k]) for k in ("position", "target")}}


def garden(h):
    """The front garden of a house, from its wall to the street."""
    c, u, v = np.array(h["at"]), np.array([np.cos(h["turn"]), np.sin(h["turn"])]), np.array([-np.sin(h["turn"]), np.cos(h["turn"])])
    return [c + u * a + v * b for a, b in ((h["u"][0], h["v"][0] - h["forecourt"]), (h["u"][1], h["v"][0] - h["forecourt"]), (h["u"][1], h["v"][0]), (h["u"][0], h["v"][0]))]


def build(NAME):
    place = DISTRICTS[NAME]
    REGION = place.region
    inputs, register = Inputs(place.register, BOROUGH, south_railways.PATH, *([north_houses.MISSING, north_houses.MODELLED] if place.north else [])), read(place.register)
    for kind in ("clear", "platform", "hut", "bridge", "yard", "wall", "pub", "shopstreet", "tower", "avenue"):
        register.setdefault(kind, [])
    ground = Ground(inputs, YARDS, east=True)
    south, north = inputs.json("docs/data/south-transport.json"), inputs.json("docs/data/north-streets.json")
    streets = [(s["name"], LineString(s["route"]), s.get("width")) for s in south["streets"] + north["streets"] if len(s["route"]) > 1]
    near = REGION.buffer(120)
    road = shapely.union_all([*[g for g in shapely.get_parts(polygons(south["roadPolygons"])) if g.intersects(near)], *[l.buffer(w / 2, cap_style="flat") for _, l, w in streets if w and l.intersects(near)]])
    shapely.prepare(road)
    known = {n.split(",")[0] for n, _, _ in streets}
    if place.north:
        streets = [(n, l, w) for n, l, w in streets if l.intersects(near)]
    kerb = surface(inputs, REGION, "south-transport", "north-streets")
    made = shapely.union_all([polygons(y["envelope"]) for y in ground.yards] + [polygons(ground.docks["envelope"])])
    shapely.prepare(made)
    boxes = [b["footprint"] for name in (*MODELLED, "factory-buildings", "silvertown-town", "thames-ironworks") for b in inputs.json(f"docs/data/{name}.json")["buildings"] if len(b.get("footprint", [])) > 2]
    if place.north:
        boxes += [b["footprint"] for name in ("high-street-frontages", "football-grounds", "stratford-works") for b in inputs.json(f"docs/data/{name}.json").get("buildings", []) if len(b.get("footprint", [])) > 2]
        rail = inputs.json("docs/data/borough-railways.json")
        boxes += [o["corners"] for o in rail["offices"]]
    housing = north["housing"]
    boxes += [housing["rows"].get(r["id"], r)["footprint"] for r in inputs.json("docs/data/housing-detail.json")["rows"] if r["id"] not in housing["gone"]]
    modelled = np.array([Polygon(b).buffer(0) for b in boxes], object)
    taken = STRtree(modelled)
    clear = shapely.union_all([Polygon(points(t)) for (t,) in register["clear"]])
    done = shapely.multipoints(json.loads((ROOT / north_houses.MODELLED).read_text())["points"]).buffer(1) if place.north else Polygon()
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
        if made.contains(c) or clear.contains(c) or done.contains(c):
            continue
        hit = taken.query(g, predicate="intersects")
        if len(hit) and shapely.union_all(modelled[hit]).intersection(g).area > 0.25 * g.area:
            continue
        if road.intersection(g).area > 0.5 * g.area or floor(g).min() < -1.2:  # stairs, bridges and jetties
            continue
        shapes.append(g)
    tree = STRtree(shapes)

    used, rows, styles = set(), [], []
    if place.north:  # one register serves five districts: keep the rows whose building is here
        mapped = lambda o: any(shapes[i].area > 12 for i in tree.query(Point(points(o[3:])[0]).buffer(1.5), predicate="intersects")) if o.startswith("os ") else REGION.contains(Polygon(points(o)).centroid)
        for kind in ("building", "pub"):
            register[kind] = [row for row in register[kind] if mapped(row[-1])]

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
        pubs.append({"name": None if name == "-" else name.replace("'", "’"), "row": len(rows)})
        rows.append(["town", name if name != "-" else "Public house", storeys, height, "brick", 1, "-", outline])
        styles.append("pub")

    turns, touching = frames(shapes, tree)
    rowed = {i: parts for i, g in enumerate(shapes) if i not in used and g.area > 45 and (parts := split(g, turns[i], 4 if place.north else 2))}
    print("rows mapped as one outline:", len(rowed), "into", sum(map(len, rowed.values())), sorted((len(v), *[round(k) for k in shapes[i].centroid.coords[0]]) for i, v in rowed.items())[-40:])
    left = [i for i in range(len(shapes)) if i not in rowed]
    used = {n for n, i in enumerate(left) if i in used}
    shapes = [shapes[i] for i in left] + [p for parts in rowed.values() for p in parts]
    tree = STRtree(shapes)
    turns, touching = frames(shapes, tree)
    shopping = [(shapely.union_all([l for n, l, _ in streets if n.split(",")[0] == name]), float(reach), int(rest[0]) if rest else 9999) for name, reach, *rest in register["shopstreet"]]
    assert not (lost := [name for name, *_ in register["shopstreet"] if name not in known]), lost
    shopping = [s for s in shopping if not s[0].is_empty]
    is_shop = lambda p: any(l.distance(p) < reach for l, reach, _ in shopping)
    low = []
    if place.north:
        houses, sheds, spare, low = north_houses.raise_houses(shapes, used, turns, touching, tree, road, floor, shopping, [Point(points(p[3][3:] if p[3].startswith("os ") else p[3])[0]) for p in register["pub"]], streets)
    else:
        houses, sheds, spare = raise_houses(shapes, used, turns, touching, tree, road, floor, is_shop)
    for h in houses:
        h["shop"] = h["shop"] and (place.north or not h["bay"])
        v = np.array([-np.sin(h["turn"]), np.cos(h["turn"])])
        # A street on a bank carries its doorsteps with it.
        h["y"] = round(max(h["y"], min(kerb(np.array(h["at"]) + v * h["v"][0]) + 0.02, h["y"] + 2.5)), 2)
    # A shape drawn twice in the source, one ring inside another, is raised once, as the larger.
    whole = [Polygon(g.exterior) for _, g in [*spare, *low]]
    nested = {int(a) for a, b in STRtree(whole).query(whole, predicate="intersects").T if a != b and (whole[a].area, a) < (whole[b].area, b) and whole[a].intersection(whole[b]).area > 0.25 * whole[a].area}
    spare, low = [t for k, t in enumerate(spare) if k not in nested], [t for k, t in enumerate(low, len(spare)) if k not in nested]
    # Everything else keeps its plain outline: outbuildings, and larger works with their roofs in bays.
    for i, g in spare:
        ring = " ".join(f"{x:.2f},{z:.2f}" for x, z in shapely.get_coordinates(g.simplify(0.25).exterior)[:-1])
        side = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
        across = min(np.hypot(*(side[1] - side[0])), np.hypot(*(side[2] - side[1])))
        size = (1, 6.5) if g.area > 220 else (2, 6) if g.area > 45 else (1, 3)
        rows.append(["town", "Works" if g.area > 220 else "Building", *size, "brick", max(1, round(across / 13)), "iron" if g.area > 220 and g.centroid.x < 330 else "-", ring])
        styles.append("works" if g.area > 220 else "plain")
    for i, g in low:  # washhouses, stables and workshops behind the rows
        rows.append(["town", "Outbuilding", 1, 2.9, "brick", 1, "-", " ".join(f"{x:.2f},{z:.2f}" for x, z in shapely.get_coordinates(g.simplify(0.25).exterior)[:-1])])
        styles.append("plain")
    ranges, land, marks = [], {"town": REGION.buffer(200)}, len(register["building"]) + len(pubs)
    for a, b in [(0, marks), *((k, k + 150) for k in range(marks, len(rows), 150))]:  # in parts: the outlines do not overlap
        for r, _ in buildings(NAME, {"building": rows[a:b]}, land, Polygon(), level):
            r.update(id=f"{NAME}-{len(ranges)}", style=styles[len(ranges)])
            if r["style"] in ("church", "chapel"):  # a steep roof, on walls lower by part of what it gains
                span = r["localBounds"][1][1] - r["localBounds"][0][1]
                r["roofRise"] = round(max(r["roofRise"], min(9.5, span * (0.5 if r["style"] == "church" else 0.36))), 2)
                if place.north:
                    r["roofRise"], r["lancets"] = round(min(r["roofRise"], 7), 2), True
            if place.north and (r["style"] in ("school", "institute", "theatre") and r["storeys"] > 1):
                r["bands"] = True  # courses of a second colour, as on the School Board's buildings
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
    if place.north:  # deep front gardens are green, not trodden
        cut = cut.union(shapely.union_all([Polygon(garden(h)) for h in houses if h["forecourt"] > 3]))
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
    # Towers, spires and turrets, turned with the building they stand on.
    towers = []
    for kind, at, side, height, spire, material in register["tower"]:
        p = points(at)[0]
        if REGION.contains(Point(p)):
            b = min((b for b in ranges if b["style"] != "plain"), key=lambda b: Polygon(b["footprint"]).distance(Point(p)))
            assert Polygon(b["footprint"]).distance(Point(p)) < 4, (kind, at, b["name"])
            towers.append({"kind": kind, "at": p, "side": float(side), "height": float(height), "spire": float(spire), "material": material, "turn": round(np.radians(b["rotation"]), 4), "y": round(b["landscapeLift"] + b["baseHeight"], 2)})
    # Street trees where the plan marks them, one at the kerb every so many metres.
    limes = []
    for name, spacing in register["avenue"]:
        for n, l, w in streets:
            if n.split(",")[0] != name:
                continue
            for s in np.arange(4, l.length - 3, float(spacing)):
                a, b = (shapely.get_coordinates(l.interpolate(t))[0] for t in (s, s + 0.5))
                q = np.array([-(b - a)[1], (b - a)[0]]) / max(np.hypot(*(b - a)), 1e-6)
                for side in (-1, 1):
                    p = a + side * (w / 2 - 0.7) * q
                    if REGION.contains(Point(p)) and all(np.hypot(p[0] - x, p[1] - z) > 5 for x, z, _ in limes[-40:]) and not any(o != n and m.distance(Point(p)) < v / 2 + 0.5 for o, m, v in streets):
                        limes.append([*np.round(p, 2).tolist(), round(max(y_at(p), kerb(p)), 2)])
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
        "schoolWalls": walls, "trees": trees, **({"towers": towers, "limes": limes} if place.north else {}), "views": [stand(v, level) for v in place.views] if place.north else place.views,
        "limitations": [
            "Outlines are the mapped buildings of 1893-96, squared up. Streets built between then and 1900 are missing.",
            "Fronts, windows, doors and heights are types. Bay windows are drawn only where the plan draws them; yard fences are placed by rule.",
            f"Houses without bays on {place.shops} are drawn as shops; the plan does not mark shops one by one.",
            "Public houses are marked P.H. on the plan. " + ("Names come from the directory of 1896, by street and house number." if place.north else "Only those that fit one directory address without doubt are named."),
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
    if place.north:
        road = shapely.union_all([road, *[LineString(s["route"]).buffer(s["width"] / 2, cap_style="flat") for s in json.loads((OUT / "north-streets.json").read_text())["streets"] if len(s["route"]) > 1]])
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
