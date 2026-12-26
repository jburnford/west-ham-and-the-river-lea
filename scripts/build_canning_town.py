"""Raise the houses, shops, pubs, chapels, schools, works and stations of West Ham's districts from the mapped outlines of 1893-96.

The houses are made as in Silvertown (build_silvertown_town.py); landmarks come from the hand-read registers
data/maps/canning-town-1893.txt and custom-house-1893.txt, which takes in Plaistow south of the sewer, and west-ham-north-1893.txt
for the five districts north of it, whose houses come in several types (north_houses.py). Four more stand on the London side of
the Lea, from lea-west-town-1893.txt. Give one name to build one. Run after build_south_transport.py and build_north_streets.py, whose streets it needs.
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
from lea_west import REGISTER as WEST_GROUND, land_of, poly
from trace_south_streets import E0, N0, footprints
from yard_layer import YARDS, Ground, Inputs, buildings, chimneys, common, mesh, points, read, write

OLD_LANES = ("Stratford High Street", "Sugar House Lane", "Marshgate Lane", "Cook’s Road", "River Street", "Bridge Street", "Bridge Court")
HOUSE = 4.6  # metres of street to a house, where a whole row is mapped as one
BOROUGH = "data/maps/west-ham-1911.geojson"
WEST_MISSING = "data/maps/west-missing-buildings-1893.json"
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
    west: bool = False

    register = property(lambda self: "data/maps/lea-west-town-1893.txt" if self.west else "data/maps/west-ham-north-1893.txt" if self.north else f"data/maps/{next(k for k, v in DISTRICTS.items() if v is self)}-1893.txt")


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
        "Plaistow", box(-1500, -480, 2800, 575), 5200, 16, 0,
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

WEST = shapely.union_all([land_of(read(WEST_GROUND)), *[poly(t) for (t,) in read(WEST_GROUND)["keep"]]])
DISTRICTS.update({
    "hackney-wick": District(
        "Hackney Wick and Old Ford", WEST.intersection(box(-3000, -2000, 0, -200)), 2000, 11, 0,
        [view("white-post-lane", "White Post Lane, Hackney Wick", [-1800, 6, -1321], [-1872, 4, -1307]), view("hackney-wick", "Hackney Wick and the Lea from above", [-1560, 140, -1040], [-1800, 0, -1250]),
         view("old-ford", "Old Ford and the outfall sewer", [-1600, 90, -480], [-1760, 0, -640])],
        "White Post Lane, Wallis Road and Old Ford Road", True, True),
    "bow": District(
        "Bow", WEST.intersection(box(-3000, -200, 0, 600)), 1500, 17, 0,
        [view("bow-church", "Bow Church", [-1290, 7, 290], [-1232, 6, 249]), view("bow-road", "Bow Road and the station", [-1395, 14, 318], [-1500, 4, 330]),
         view("match-factory", "The match factory, Fairfield Works", [-1660, 45, 40], [-1550, 4, -50])],
        "Bow Road and High Street, Bromley", True, True),
    "bromley": District(
        "Bromley", WEST.intersection(box(-3000, 600, 0, 1650)), 2500, 13, 0,
        [view("sick-asylum", "Poplar and Stepney Sick Asylum", [-990, 45, 860], [-970, 5, 760]), view("st-leonards-road", "St Leonard’s Road, Bromley", [-790, 7, 1240], [-770, 4, 1130]),
         view("poplar-gas-works", "Poplar Gas Works", [-330, 75, 1840], [-190, 5, 1620]), view("bromley-from-above", "Bromley from above", [-560, 150, 1280], [-800, 0, 1080])],
        "St Leonard’s Road and Devons Road", True, True),
    "poplar": District(
        "Poplar and Blackwall", WEST.intersection(box(-3000, 1650, 1000, 3000)), 3500, 39, 0,
        [view("dock-gate", "The East India Dock gate", [-575, 9, 2158], [-516, 8, 2160]), view("poplar-high-street", "High Street, Poplar", [-700, 5, 2458], [-790, 3, 2456]),
         view("all-saints-poplar", "All Saints Church, Poplar", [-890, 24, 2215], [-835, 14, 2266]), view("orchard-place", "Orchard Place and Bow Creek", [560, 60, 2330], [420, 0, 2140]),
         view("brunswick-wharf", "Brunswick Wharf, Blackwall", [-20, 22, 2640], [-90, 4, 2555]),
         view("poplar-streets", "Poplar from above", [-420, 170, 2060], [-680, 0, 1920])],
        "High Street, St Leonard’s Road, Brunswick Road and East India Dock Road", True, True),
})


@functools.cache
def outlines(name):
    """The mapped outlines of the district: whole terraces, taken by the middle of each run of touching buildings."""
    region, north, west = DISTRICTS[name].region, DISTRICTS[name].north, DISTRICTS[name].west
    if west:
        importlib.reload(importlib.import_module("trace_west_streets"))
    elif north:
        importlib.reload(importlib.import_module("trace_north_streets"))  # points footprints() at the northern half
    else:
        trace_south_streets.__dict__.update(SOUTH)
    near = region.buffer(260)
    missing = [Polygon(r).buffer(0) for r in json.loads((ROOT / WEST_MISSING).read_text())["rings"]] if west else north_houses.missing() if north else []
    borough = shapely.transform(shape(json.loads((ROOT / BOROUGH).read_text())["features"][0]["geometry"]), lambda p: np.column_stack([p[:, 0] - E0, N0 - p[:, 1]])).buffer(0)
    shapely.prepare(borough)
    thin = lambda g: g.length > 60 and 2 * g.area / g.length < 1  # a wall or a line of the map, not a building
    shapes = [g for g in [*footprints(), *missing] if g.area >= 3 and not thin(g) and not g.buffer(-0.3).is_empty and near.intersects(g) and borough.contains(g.centroid) != west and not SILVERTOWN.contains(g.centroid)]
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
    inputs, register = Inputs(place.register, BOROUGH, south_railways.PATH, *([WEST_MISSING, WEST_GROUND] if place.west else []), *([north_houses.MISSING, north_houses.MODELLED] if place.north else [])), read(place.register)
    for kind in ("clear", "platform", "hut", "bridge", "yard", "wall", "pub", "shopstreet", "front", "tower", "avenue", "flats", "chimney", "gasholder", "tank", "dockwall", "gate"):
        register.setdefault(kind, [])
    ground = Ground(inputs, YARDS, east=True)
    south, north = inputs.json("docs/data/south-transport.json"), inputs.json("docs/data/north-streets.json")
    streets = [(s["name"], LineString(s["route"]), s.get("width")) for s in south["streets"] + north["streets"] if len(s["route"]) > 1]
    if place.north and not place.west:  # the High Street and the lanes among its works were drawn before these registers
        streets += [(r["name"], LineString([q[:2] for q in r["route"]]), r["width"]) for r in inputs.json("docs/data/infrastructure.json")["roads"] if r["name"] in OLD_LANES]
    near = REGION.buffer(120)
    road = shapely.union_all([*[g for g in shapely.get_parts(polygons(south["roadPolygons"])) if g.intersects(near)], *[l.buffer(w / 2, cap_style="flat") for _, l, w in streets if w and l.intersects(near)]])
    shapely.prepare(road)
    known = {n.split(",")[0] for n, _, _ in streets}
    if place.north:
        streets = [(n, l, w) for n, l, w in streets if l.intersects(near)]
    if place.west:  # Windsor Road and others share a name with a better street of West Ham
        streets = [(f"{n}, west" if n not in north_houses.RESIDENTS else f"{n} (west)", l, w) for n, l, w in streets]
    kerb = surface(inputs, REGION, "south-transport", "north-streets")
    made = shapely.union_all([polygons(y["envelope"]) for name, y in zip(YARDS, ground.yards) if not (place.west and name == "lea-west")] + [polygons(ground.docks["envelope"])])
    running_lines = Polygon()
    if place.west:
        bank = inputs.json("docs/data/lea-west.json")
        made = made.union(shapely.union_all([polygons(b["rings"]) for b in bank["basins"]]))
        rail = np.fromfile(OUT / "lea-west.rails.f32", "<f4").reshape(-1, 6).astype(float)
        running_lines = shapely.union_all(shapely.buffer(shapely.linestrings(rail[:, [0, 1, 3, 4]].reshape(-1, 2, 2)), 1.5))
        shapely.prepare(running_lines)
    shapely.prepare(made)
    boxes = [b["footprint"] for name in (*MODELLED, "factory-buildings", "silvertown-town", "thames-ironworks") for b in inputs.json(f"docs/data/{name}.json")["buildings"] if len(b.get("footprint", [])) > 2]
    if place.north:
        boxes += [b["footprint"] for name in ("football-grounds", "stratford-works") for b in inputs.json(f"docs/data/{name}.json").get("buildings", []) if len(b.get("footprint", [])) > 2]
        rail = inputs.json("docs/data/borough-railways.json")
        boxes += [o["corners"] for o in rail["offices"]]
    if place.west:
        boxes += [b["footprint"] for b in bank["buildings"]]
    housing = north["housing"]
    boxes += [housing["rows"].get(r["id"], r)["footprint"] for r in inputs.json("docs/data/housing-detail.json")["rows"] if r["id"] not in housing["gone"]]
    modelled = np.array([Polygon(b).buffer(0) for b in boxes], object)
    taken = STRtree(modelled)
    clear = shapely.union_all([Polygon(points(t)) for (t,) in register["clear"]] + [Point(points(at)[0]).buffer(float(d) / 2 + 2) for _, at, d, *_ in register["gasholder"]] + [Point(points(at)[0]).buffer(float(a)) for at, a, _ in register["tank"]])
    done = shapely.multipoints(json.loads((ROOT / north_houses.MODELLED).read_text())["points"]).buffer(1) if place.north else Polygon()
    if place.north and not place.west:  # its first frontages were plain boxes; the mapped buildings take their place
        done = done.difference(shapely.union_all([l.buffer(55) for n, l, _ in streets if n == "Stratford High Street"]))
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
        if g.area < 400 and running_lines.intersection(g).area > 0.12 * g.area:  # footbridges and platform ends across the tracks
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

    for storeys, height, outline in register["flats"]:
        area = Polygon(points(outline))
        for i in tree.query(area, predicate="contains"):
            if int(i) not in used and shapes[i].area > 20:
                used.add(int(i))
                rows.append(["town", "Block of dwellings", storeys, height, "brick", 1, "-", ring_of(shapes[i])])
                styles.append("school")
    named = len(rows)

    turns, touching = frames(shapes, tree)
    rowed = {i: parts for i, g in enumerate(shapes) if i not in used and g.area > 45 and (parts := split(g, turns[i], 4 if place.north else 2))}
    print("rows mapped as one outline:", len(rowed), "into", sum(map(len, rowed.values())), sorted((len(v), *[round(k) for k in shapes[i].centroid.coords[0]]) for i, v in rowed.items())[-40:])
    left = [i for i in range(len(shapes)) if i not in rowed]
    used = {n for n, i in enumerate(left) if i in used}
    shapes = [shapes[i] for i in left] + [p for parts in rowed.values() for p in parts]
    tree = STRtree(shapes)
    turns, touching = frames(shapes, tree)
    # A row with a line of its own holds only the shops along that line: one side of the street, or part of it.
    shopping = [(LineString(points(rest[1])).intersection(REGION) if len(rest) > 1 else shapely.union_all([l for n, l, _ in streets if n.split(",")[0] == name]), float(reach), int(rest[0]) if rest else 9999) for name, reach, *rest in register["shopstreet"]]
    assert not (lost := [name for name, *_ in register["shopstreet"] if name not in known]), lost
    shopping = [s for s in shopping if not s[0].is_empty]
    is_shop = lambda p: any(l.distance(p) < reach for l, reach, _ in shopping)
    fronts = [(style, float(reach), LineString(points(line))) for style, reach, line in register["front"]]
    low = []
    if place.north:
        # The rivers: the old core's channels are in the first ground plan, the rest in the river system.
        channels = inputs.json("docs/data/ground-plan.json")["rivers"] + inputs.json("docs/data/factory-buildings.json")["westContext"]["rivers"]
        system = inputs.json("docs/data/river-system-1900.json")
        wet = [Polygon(p[0], p[1:]).buffer(0) for c in channels for p in c["polygons"]] + [polygons(system[k]) for k in ("waterPolygons", "tidalWaterPolygons")]
        wet = shapely.union_all(wet).intersection(REGION.buffer(80))
        houses, sheds, spare, low = north_houses.raise_houses(shapes, used, turns, touching, tree, road, floor, shopping, [Point(points(p[3][3:] if p[3].startswith("os ") else p[3])[0]) for p in register["pub"]], streets, 1 if place.west else 3)
        for h in houses:  # no garden hedge reaches over the water
            if h["forecourt"] and north_houses.garden(h).distance(wet) < 1:
                h["forecourt"] = 0
    else:
        houses, sheds, spare = raise_houses(shapes, used, turns, touching, tree, road, floor, is_shop)
    high = shapely.union_all([l for n, l, _ in streets if n == "Stratford High Street"]) if place.north and not place.west else Polygon()
    for h in houses:
        if high.distance(Point(h["at"])) < 26:  # the fronts there open on the footway
            h["forecourt"] = 0
        h["shop"] = h["shop"] and (place.north or not h["bay"])
        v = np.array([-np.sin(h["turn"]), np.cos(h["turn"])])
        # A street on a bank carries its doorsteps with it.
        h["y"] = round(max(h["y"], min(kerb(np.array(h["at"]) + v * h["v"][0]) + 0.02, h["y"] + 2.5)), 2)
        front = Point(np.array(h["at"]) + v * h["v"][0])
        for style, reach, line in fronts:  # terraces whose fronts are known from photographs
            if line.distance(front) < reach and not h["bay"]:
                h["front"] = style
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
        rows.append(["town", "Works" if g.area > 220 else "Building", *size, "brick", max(1, round(across / 13)), "iron" if g.area > (600 if place.west else 220) and g.centroid.x < 330 else "-", ring])
        styles.append("works" if g.area > 220 else "plain")
    for i, g in low:  # washhouses, stables and workshops behind the rows
        rows.append(["town", "Outbuilding", 1, 2.9, "brick", 1, "-", " ".join(f"{x:.2f},{z:.2f}" for x, z in shapely.get_coordinates(g.simplify(0.25).exterior)[:-1])])
        styles.append("plain")
    ranges, land, marks = [], {"town": REGION.buffer(200)}, named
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
    if place.west:  # the railways and the dock quays have a surface of their own
        cut = cut.union(shapely.union_all([polygons(bank["yards"]), *[poly(row[3]) for row in read(WEST_GROUND)["zone"] if row[1] in ("quay", "bank")]]))
    if place.north:  # deep front gardens are green, not trodden
        cut = cut.union(shapely.union_all([Polygon(garden(h)) for h in houses if h["forecourt"] > 3]))
    if place.north and not place.west:  # the High Street has footways of its own
        old = [l for n, l, _ in streets if n in OLD_LANES]
        infra = inputs.json("docs/data/infrastructure.json")
        flags = [Polygon([q[:2] for q in t]) for t in infra["shoulderTriangles"] + infra["pathTriangles"]]
        flags = [flags[i] for i in np.unique(STRtree(flags).query(old, predicate="dwithin", distance=14)[1])] if old else []
        cut = cut.union(shapely.union_all(shapely.buffer(flags, 0.02)))
    if place.north:  # no trodden earth on the rivers
        cut = cut.union(wet.buffer(3))
    snap = lambda g: shapely.set_precision(g, 0.001)
    town, cut = snap(town), snap(cut)
    earth = town.buffer(12, quad_segs=3).buffer(-8.5, quad_segs=3).union(town.buffer(3, quad_segs=3)).intersection(REGION.buffer(60)).difference(cut).buffer(-0.3).buffer(0.3)
    earth = shapely.union_all([Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > 12]) for p in shapely.get_parts(earth) if p.area > 20])
    earth = snap(earth).difference(cut)
    school = shapely.union_all([Polygon(points(t)).buffer(0) for (t,) in register["yard"]]).difference(cut)
    if place.north:
        school = school.intersection(REGION)
    if place.west:  # works stand in yards, and the paving of a street runs up to its fronts
        works = shapely.union_all([Polygon(b["footprint"]).buffer(0) for b in ranges if b["style"] == "works"])
        verge = shapely.union_all([town, road]).buffer(7, quad_segs=2).buffer(-7.3, quad_segs=2)
        land = polygons(bank["envelope"]).union(shapely.union_all([poly(t) for (t,) in read(WEST_GROUND)["keep"]]))
        school = school.union(works.buffer(24, quad_segs=2).buffer(-15, quad_segs=2)).union(verge).intersection(REGION).intersection(land.buffer(-1)).difference(cut)
    # The older works of the Lea stand in worked ground too, up to the kerbs of their streets.
    order = ("stratford", "plaistow", "bromley", "bow", "hackney-wick")
    if NAME in order:
        earlier = [DISTRICTS[n].region for n in order[:order.index(NAME)]]
        old = [p for b in inputs.json("docs/data/factory-buildings.json")["buildings"] if REGION.contains(p := Polygon(b["footprint"]).buffer(0)) and not any(r.contains(p) for r in earlier)]
        old = shapely.union_all(old)
        fill = shapely.union_all([old.buffer(24, quad_segs=2).buffer(-16, quad_segs=2), shapely.union_all([old, road.intersection(old.buffer(40))]).buffer(8, quad_segs=2).buffer(-8.3, quad_segs=2)])
        fill, cut = snap(fill), snap(cut)
        banks = shapely.union_all([p for p in shapely.get_parts(fill.difference(cut)) if p.intersects(old)])
        earth = snap(earth).union(banks.intersection(REGION).difference(cut))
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
    extra = {}
    if place.west:  # drawn by docs/blackwall-landmarks.js
        here = lambda t: points(t)[0]
        for kind in ("chimney", "gasholder", "tank", "gate"):
            register[kind] = [row for row in register[kind] if REGION.contains(Point(here(next(f for f in row if "," in f and f.replace(",", "").replace(".", "").replace("-", "").isdigit()))))]
        extra = {
            "gasHolders": [{"name": n, "x": here(at)[0], "z": here(at)[1], "radius": float(d) / 2, "height": float(h), "columns": int(k), "ground": y_at(here(at))} for n, at, d, h, k in register["gasholder"]],
            "tanks": [{"x": here(at)[0], "z": here(at)[1], "radius": float(a), "height": float(h), "ground": y_at(here(at))} for at, a, h in register["tank"]],
            "dockWalls": [{"height": float(h), "line": [[*np.round(c, 2).tolist(), y_at(c)] for c in shapely.get_coordinates(shapely.segmentize(piece, 8))]} for h, line in register["dockwall"] if REGION.contains(LineString(points(line)).centroid)
                          for piece in shapely.get_parts(LineString(points(line)).difference(shapely.union_all([Polygon(b["footprint"]) for b in ranges if len(b["footprint"]) > 2]).buffer(0.2))) if piece.length > 1],
            "gates": [{"at": here(at), "heading": float(t), "width": float(w), "depth": float(d), "y": y_at(here(at))} for at, t, w, d in register["gate"]]}
    write(NAME, {
        **common(ground, inputs), "buildings": ranges, "structures": chimneys(NAME, register, lambda x, z: y_at((x, z))), **extra, "holders": [], "sites": [{"id": NAME, "name": place.title}], "leastWall": 0.05, "partyWalls": True, "surfaces": surfaces,
        "houses": [{k: v for k, v in h.items() if k != "index"} for h in houses],
        "sheds": [{"ring": np.round(shapely.get_coordinates(shapely.simplify(g, 0.3).exterior)[:-1], 2).tolist(), "y": round(float(floor(g).min()), 2)} for _, g in sheds],
        "pubs": [{k: v for k, v in p.items() if k != "row"} for p in pubs], "stations": list(stations.values()),
        "schoolWalls": walls, "trees": trees, **({"towers": towers, "limes": limes} if place.north else {}), "views": [stand(v, level) for v in place.views] if place.north else place.views,
        "limitations": [
            "Outlines are the mapped buildings of 1893-96, squared up. Streets built between then and 1900 are missing.",
            *(["The Blackwall Tunnel of 1897, its gatehouse and its shafts are not drawn: the plan was surveyed while it was being dug."] if NAME == "poplar" else []),
            "Fronts, windows, doors and heights are types. Bay windows are drawn only where the plan draws them; yard fences are placed by rule.",
            f"Houses without bays on {place.shops} are drawn as shops; the plan does not mark shops one by one.",
            "Public houses are marked P.H. on the plan. " + ("No directory of this side of the river has been read, so none is named, and the number of shops is an estimate." if place.west else "Names come from the directory of 1896, by street and house number." if place.north else "Only those that fit one directory address without doubt are named."),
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
