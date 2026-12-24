"""Raise the houses, shops, pubs, churches, schools and station of Silvertown from the mapped outlines of 1893-96.

Every house keeps its own outline from the Ordnance Survey five-foot plan, reduced to a main range, a back addition and a
ground-floor bay where the plan draws one. The street side is the side the street is on. Landmarks and shops come from the
hand-read register data/maps/silvertown-town-1893.txt. Run after build_south_transport.py, whose streets it needs.
"""
import json

import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.strtree import STRtree

import south_railways
from build_royal_docks import OUT, ROOT, polygons, sha
from trace_south_streets import footprints
from yard_layer import YARDS, Ground, Inputs, buildings, common, mesh, points, read, write

NAME = "silvertown-town"
REGISTER = "data/maps/silvertown-town-1893.txt"
# The district: north of North Woolwich Road, the streets beside Knight's, and the houses among the rubber works.
REGION = shapely.union_all([Polygon([(1290, 2860), (1480, 2860), (1480, 3010), (1440, 2985), (1360, 2942), (1290, 2898)]), box(1480, 2860, 3765, 3182),
                            box(1478, 3090, 1760, 3290), box(3000, 3100, 3110, 3225)])
# Its edges, where only the ground outside the dock estate and the works is ours: North Woolwich Road up to the swing bridge, the works
# beside the Tidal Basin, the lock side and Thames Wharf, Connaught Road, the L Warehouse and its neighbours, and the composition works.
EDGES = shapely.union_all([Polygon([(1165, 2790), (1480, 2790), (1480, 3010), (1390, 3010), (1290, 2935), (1195, 2850)]), box(2940, 2790, 3140, 2860), box(1960, 2322, 2305, 2400), box(2655, 2405, 2765, 2500),
                           Polygon([(700, 2655), (1000, 2655), (1000, 2745), (940, 2800), (925, 2840), (780, 2840)])])
DISTRICT = REGION.union(EDGES)
WORKS_YARD = Polygon([(1262, 2816), (1268, 2832), (1284, 2843), (1311, 2857), (1352, 2880), (1383, 2880), (1383, 2816)])  # fenced, on the plan
MODELLED = ("royal-docks", "silvertown-factories", "silvertown-lyle", "silvertown-anglo", "silvertown-walmsley")
EAVES = 5.5


def frames(shapes, tree):
    """The direction along the street for each outline, from its party walls, evened out along the row."""
    turn, touching = np.zeros(len(shapes)), []
    for i, g in enumerate(shapes):
        c = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
        a = np.arctan2(*(c[1] - c[0])[::-1])
        near = [j for j in tree.query(g.buffer(0.3), predicate="intersects") if j != i and shapes[j].area > 18]
        touching.append(near)
        pull = np.zeros(2)
        for j in near:
            d = np.subtract(shapes[j].centroid.coords[0], g.centroid.coords[0])
            u = np.array([np.cos(a), np.sin(a)])
            pull += [abs(d @ u), abs(d @ [-u[1], u[0]])]
        turn[i] = a if pull[0] >= pull[1] else a + np.pi / 2
    out = turn.copy()
    for i, near in enumerate(touching):
        close = [turn[i]]
        for j in near:
            d = (turn[j] - turn[i] + np.pi / 2) % np.pi - np.pi / 2
            if abs(d) < 0.12:
                close.append(turn[i] + d)
        out[i] = np.median(close)
    return out, touching


def shape_of(g, turn, road):
    """A house in its own frame: u along the street, v back from it. None when the outline is not a plain house."""
    c = np.array(g.centroid.coords[0])
    u, v = np.array([np.cos(turn), np.sin(turn)]), np.array([-np.sin(turn), np.cos(turn)])
    reach = [LineString([c, c + s * v * 45]).intersection(road) for s in (1, -1)]
    gap = [r.distance(Point(c)) if not r.is_empty else 99 for r in reach]
    if min(gap) == 99:
        return None
    if gap[0] <= gap[1]:  # the street lies along +v: turn the frame round
        u, v = -u, -v
    q = shapely.transform(g, lambda p: np.column_stack([(p - c) @ u, (p - c) @ v]))
    u0, v0, u1, v1 = q.bounds
    at = np.arange(v0 + 0.1, v1, 0.2)
    width = shapely.length(shapely.intersection(q, shapely.linestrings(np.stack([np.column_stack([np.full(len(at), u), at]) for u in (u0 - 1, u1 + 1)], 1))))
    full = width > 0.8 * width.max()
    first = int(np.argmax(full))
    last = first + int(np.argmin(np.append(full[first:], False))) - 1
    front, back = (at[first] - 0.1 if first else v0), (at[last] + 0.1 if last < len(at) - 1 else v1)
    body = q.intersection(box(u0 - 1, front, u1 + 1, back)).bounds
    if not body or not (3.2 < body[2] - body[0] < 9 and 3.8 < back - front < 12.5):
        return None
    piece = lambda lo, hi: next(iter(sorted((p for p in shapely.get_parts(q.intersection(box(u0 - 1, lo, u1 + 1, hi))) if p.geom_type == "Polygon" and p.area > 0.5), key=lambda p: -p.area)), None)
    bay = piece(v0 - 1, front) if 0.35 < front - v0 < 1.7 else None
    rear = piece(back, v1 + 1) if v1 - back > 0.8 else None
    r = lambda t: [round(float(k), 2) for k in t]
    return {"at": r(c), "turn": round(float(np.arctan2(u[1], u[0])), 4), "u": r([body[0], body[2]]), "v": r([front, back]), "street": round(float(min(gap)), 1),
            "bay": r([bay.bounds[0], bay.bounds[2], bay.bounds[1]]) if bay is not None else None, "rear": r([rear.bounds[0], rear.bounds[2], rear.bounds[3]]) if rear is not None else None}


def raise_houses(shapes, used, turns, touching, tree, road, floor, is_shop, lone=lambda g: False):
    """The plain houses among the outlines, each with its street front, yard and forecourt; then the sheds and whatever is left."""
    houses, sheds, spare = [], [], []
    for i, g in enumerate(shapes):
        if i in used:
            continue
        y = floor(g)
        house = shape_of(g, turns[i], road) if 20 < g.area < 130 and (touching[i] or not lone(g)) else None
        if house is None:
            (sheds if g.area < 20 else spare).append((i, g))
            continue
        u, v = np.array([np.cos(house["turn"]), np.sin(house["turn"])]), np.array([-np.sin(house["turn"]), np.cos(house["turn"])])
        c, mid = np.array(house["at"]), sum(house["v"]) / 2
        world = lambda a, b: c + u * a + v * b
        side_open = [not any(shapes[j].contains(Point(world(house["u"][k] + (0.7 if k else -0.7), mid + d))) for j in touching[i] for d in (-1, 1)) for k in (0, 1)]
        front = Point(world(sum(house["u"]) / 2, house["v"][0]))
        house.update(open=side_open, y=round(float(y.max()) + 0.12, 2), foot=round(float(y.min()) - 0.4, 2), shop=is_shop(front), index=i)
        # The yard runs back halfway to whatever stands behind.
        behind = LineString([world(sum(house["u"]) / 2, house["v"][1] + 0.5), world(sum(house["u"]) / 2, house["v"][1] + 28)])
        stops = [behind.intersection(shapes[j]).distance(Point(behind.coords[0])) for j in tree.query(behind, predicate="intersects") if j != i and shapes[j].area > 25]
        street = behind.intersection(road)
        if not street.is_empty:
            stops.append(2 * street.distance(Point(behind.coords[0])) - 1)
        house["yard"] = round(float(np.clip(min(stops, default=18) / 2, 0, 12)), 1)
        # A forecourt behind a low wall where the street leaves room for one.
        room = min(LineString([world(a, house["v"][0]), world(a, house["v"][0] - 6)]).intersection(road).distance(Point(world(a, house["v"][0]))) if LineString([world(a, house["v"][0]), world(a, house["v"][0] - 6)]).intersects(road) else 6 for a in house["u"])
        house["forecourt"] = round(float(min(room - 0.15, 2.4)), 2) if house["bay"] and room > 1.1 else 0
        # Close the hairline gaps the squaring-up leaves at party walls.
        house["u"] = [round(house["u"][0] - (0 if side_open[0] else 0.13), 2), round(house["u"][1] + (0 if side_open[1] else 0.13), 2)]
        houses.append(house)
    return houses, sheds, spare


def build():
    inputs, register = Inputs(REGISTER, south_railways.PATH), read(REGISTER)
    ground = Ground(inputs, YARDS)
    south = inputs.json("docs/data/south-transport.json")
    road = polygons(south["roadPolygons"])
    shapely.prepare(road)
    made = shapely.union_all([polygons(y["envelope"]) for y in ground.yards])
    modelled = [Polygon(b["footprint"]).buffer(0) for name in MODELLED for b in inputs.json(f"docs/data/{name}.json")["buildings"]]
    taken = STRtree(modelled)
    dock_water = polygons(ground.docks["waterPolygons"])
    level = ground.level(DISTRICT)
    estate = polygons(ground.docks["envelope"])
    edge = EDGES.difference(REGION).difference(estate)
    silos = shapely.union_all([Point(points(at)[0]).buffer(6) for at, *_ in register["silo"]])
    shapes = []
    for g in footprints():
        if g.area < 3 or silos.intersects(g) or not (REGION.contains(g.centroid) or edge.contains(g.centroid)) or made.contains(g.centroid) or dock_water.intersects(g):
            continue
        near = taken.query(g, predicate="intersects")
        if len(near) and shapely.union_all(np.array(modelled, object)[near]).intersection(g).area > 0.25 * g.area:
            continue
        shapes.append(g)
    tree = STRtree(shapes)

    def find(outline):
        """The mapped building at a place, or an outline; and which shapes it uses up."""
        at = Point(points(outline[3:])[0])
        hit = [i for i in tree.query(at.buffer(1.5), predicate="intersects") if shapes[i].area > 12]
        assert hit, f"no mapped building at {outline}"
        return min(hit, key=lambda i: shapes[i].distance(at))

    # Landmarks go through the same drawing as the works.
    used, rows, styles = set(), [], []
    for name, style, storeys, height, material, bays, options, outline in register["building"]:
        if outline.startswith("os "):
            i = find(outline)
            assert i not in used, name
            used.add(i)
        else:
            g = Polygon(points(outline))
            used |= {int(i) for i in tree.query(g, predicate="intersects") if shapes[i].intersection(g).area > 0.3 * shapes[i].area}
        rows.append(["town", name, storeys, height, material, bays, options, outline])
        styles.append(style)
    pubs = []
    for name, storeys, height, outline in register["pub"]:
        i = find(outline)
        used.add(i)
        pubs.append({"name": None if name == "-" else name, "row": len(rows)})
        rows.append(["town", name if name != "-" else "Public house", storeys, height, "brick", 1, "-", outline])
        styles.append("pub")
    (axis, half, tower, side, apse, radius) = register["church"][0]
    church_area = Point(2989, 3036)
    church = next(i for i, g in enumerate(shapes) if g.contains(church_area))
    used.add(church)

    floor = lambda g: level(shapely.get_coordinates(g.exterior)[:-1])
    turns, touching = frames(shapes, tree)
    line = [LineString(points(t)).buffer(9, cap_style="flat") for (t,) in register["shops"]]
    houses, sheds, spare = raise_houses(shapes, used, turns, touching, tree, road, floor, lambda front: any(b.contains(front) for b in line), lambda g: edge.contains(g.centroid))
    land = {"town": DISTRICT.buffer(60)}
    for i, g in spare:
        outline = " ".join(f"{x:.2f},{z:.2f}" for x, z in shapely.get_coordinates(g.simplify(0.25).exterior)[:-1])
        rows.append(["town", "Building", *((1, 3.4) if edge.contains(g.centroid) else (2, 6) if g.area > 45 else (1, 3)), "brick", 1, "-", outline])
        styles.append("plain")
    ranges = []
    for (b, flags), style, row in zip(buildings(NAME, {"building": rows}, land, Polygon(), level), styles, rows):
        b["style"] = style
        if "vent" in flags:
            b["ridgeVent"] = True
        ranges.append(b)
    for p in pubs:
        b = ranges[p["row"]]
        ring = b["footprint"]
        walls = []
        for a, z in zip(ring, ring[1:] + ring[:1]):
            mid = Point((a[0] + z[0]) / 2, (a[1] + z[1]) / 2)
            if np.hypot(z[0] - a[0], z[1] - a[1]) > 3 and road.distance(mid) < 5 and not any(shapes[j].buffer(0.4).contains(mid) and not shapes[j].buffer(-0.5).intersects(Polygon(ring)) for j in tree.query(mid.buffer(0.5))):
                walls.append([a, z])
        assert walls, p
        p.update(y=round(b["landscapeLift"] + b["baseHeight"], 2), walls=walls, centre=[b["x"], b["z"]])

    running = shapely.union_all([t["line"].buffer(1.7 * (t["tracks"] - 1) + 1.5) for t in south_railways.read(ROOT)[0] if "Woolwich branch" in t["name"]])
    # Trodden earth around the houses, from the road back to the yard ends; the churchyard and open marsh stay green.
    built = shapely.union_all([g for i, g in enumerate(shapes) if i != church and not g.intersects(box(3025, 3045, 3056, 3066))] + [Polygon(b["footprint"]) for b in ranges])
    lines = shapely.union_all([t["line"].buffer(1.7 * (t["tracks"] - 1) + 2.4) for t in south_railways.read(ROOT)[0]])
    # The strips between the roads and the railway are bare too.
    strips = shapely.union_all([lines, road.intersection(DISTRICT.buffer(30))]).buffer(14).buffer(-14)
    earth = built.buffer(12).buffer(-8.5).union(built.buffer(3)).union(strips).union(WORKS_YARD).intersection(DISTRICT.buffer(8)).difference(shapely.union_all([road.buffer(-1.5), lines.buffer(-1.4), made, polygons(ground.docks["envelope"])]))
    earth = shapely.union_all([Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > 12]) for p in shapely.get_parts(earth.buffer(-0.3).buffer(0.3)) if p.area > 20])
    earth = shapely.union_all([p for p in shapely.get_parts(earth.difference(shapely.union_all([road.buffer(-1.5), lines.buffer(-1.4)]))) if p.geom_type == "Polygon" and p.area > 5])
    surfaces = {"earth": mesh(NAME, "earth", earth, lambda xz: level(xz) + 0.1, 7)}
    rail_level = lambda xz: level(np.asarray(xz, float).reshape(-1, 2))
    platforms = []
    for which, outline in register["platform"]:
        g = max(shapely.get_parts(Polygon(points(outline)).buffer(0).difference(running)), key=lambda p: p.area)
        assert g.area > 0.55 * Polygon(points(outline)).area, (which, g.area)
        ring = shapely.get_coordinates(shapely.segmentize(g, 12).exterior)[:-1]
        platforms.append({"which": which, "ring": np.round(np.column_stack([ring, rail_level(ring)]), 2).tolist()})
    one = lambda t: points(t)[0]
    silo_box = lambda at, s, t: affinity.rotate(Point(one(at)).buffer(float(s) / 2, cap_style="square"), float(t))
    y_at = lambda p: round(float(rail_level([p])[0]), 2)
    huts = [{"material": m, "height": float(h), "ring": points(o), "y": max(y_at(p) for p in points(o))} for m, h, o in register["hut"]]
    bridges = [{"covered": kind == "covered", "way": [[*p, y_at(p)] for p in points(way)], "stairs": [[[*p, y_at(p)] for p in points(s)] for s in stairs]} for kind, way, *stairs in register["bridge"]]
    ring = shapely.get_coordinates(shapes[church].simplify(0.4).exterior)[:-1]
    view = lambda i, n, p, t: {"id": i, "name": n, "position": p, "target": t, "fov": 60}
    write(NAME, {
        **common(ground, inputs), "buildings": ranges, "structures": [], "holders": [], "sites": [{"id": NAME, "name": "Silvertown"}], "leastWall": 0.05, "surfaces": surfaces,
        "houses": [{k: v for k, v in h.items() if k != "index"} for h in houses],
        "sheds": [{"ring": np.round(shapely.get_coordinates(shapely.simplify(g, 0.3).exterior)[:-1], 2).tolist(), "y": round(float(floor(g).min()), 2)} for _, g in sheds],
        "pubs": [{k: v for k, v in p.items() if k != "row"} for p in pubs],
        "silos": [{"x": one(at)[0], "z": one(at)[1], "side": float(s), "turn": float(t), "faces": faces, "reach": round(float(silo_box(at, s, t).distance(dock_water)), 2), "y": round(float(ground.level(Point(one(at)).buffer(10))(np.array([one(at)]))[0]), 2)} for at, s, t, faces in register["silo"]],
        "church": {"axis": points(axis), "half": float(half), "tower": one(tower), "side": float(side), "apse": one(apse), "radius": float(radius), "ring": np.round(ring, 2).tolist(), "y": round(float(level(ring).max()), 2)},
        "station": {"platforms": platforms, "huts": huts, "bridges": bridges},
        "views": [view("silvertown-station", "Silvertown station", [3120, 22, 3135], [3185, 2, 3096]), view("st-marks", "St Mark’s Church", [2955, 16, 3080], [2992, 9, 3037]),
                  view("silvertown-streets", "Constance and Andrew Streets", [3140, 45, 3015], [3160, 0, 2930]), view("wilton-street", "Wilton Street", [3668, 5, 2948], [3620, 2, 2932]),
                  view("market-place", "Market Place, North Woolwich Road", [2790, 7, 3062], [2700, 3, 3040]), view("west-silvertown", "West Silvertown", [1700, 60, 3110], [1640, 0, 2980])],
        "limitations": [
            "Outlines are the mapped buildings of 1893-96, squared up. Streets built between then and 1900 are missing.",
            "Fronts, windows, doors and heights are types: two storeys as the insurance plan notes, with bay windows only where the plan draws them. Yard fences are placed by rule.",
            "Shops are drawn where the plans note a post office, shops or the Market Place; there were more. Unnamed public houses are marked P.H. on the plan.",
            "The forms of the church, schools, chapels and station are simplified from the plans and descriptions.",
        ],
    })


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild {NAME}"
    h = d["houses"]
    assert len(h) > 1000 and len(d["pubs"]) == 5 and len(d["station"]["platforms"]) == 2
    south = json.loads((OUT / "south-transport.json").read_text())
    road = polygons(south["roadPolygons"])
    shapely.prepare(road)
    corner = lambda q, a, b: (q["at"][0] + a * np.cos(q["turn"]) - b * np.sin(q["turn"]), q["at"][1] + a * np.sin(q["turn"]) + b * np.cos(q["turn"]))
    body = [Polygon([corner(q, a, b) for a, b in ((q["u"][0], q["v"][0]), (q["u"][1], q["v"][0]), (q["u"][1], q["v"][1]), (q["u"][0], q["v"][1]))]) for q in h]
    blocked = [round(road.intersection(g).area) for g in body]
    assert sum(b > 6 for b in blocked) < 12, sorted(blocked)[-15:]
    tree = STRtree(body)
    clash = sum(body[i].intersection(body[j]).area > 0.2 * body[i].area for i, j in tree.query(body, predicate="intersects").T if i < j)
    assert clash < 12, clash
    print(NAME, "ok:", len(h), "houses,", sum(bool(q["bay"]) for q in h), "with bays,", sum(q["shop"] for q in h), "shops,", len(d["buildings"]), "other buildings,", len(d["sheds"]), "sheds; in the road", sum(b > 6 for b in blocked), "clashes", clash)


if __name__ == "__main__":
    build()
    check()
