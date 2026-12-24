"""Build the river front of Silvertown east of John Knight's in layers, each from its hand-read register.

  silvertown-wharves  Manhattan Wharf to Spencer Chapman and Messel, with Brunner Mond, Minoco and Burt Boulton
  thames-refinery     the CWS flour mill, Keiller's, Silver's rubber works and Henry Tate's
  silvertown-gasworks the gas works and the West Ham sewage works, up to the borough boundary

Run after build_victoria_wharves.py, with the layer's name or without one for all; build_south_transport.py comes after.
yard_layer.py holds what every yard shares. The borough's flood data do not change.
Kinds of line first used in these registers:
  quay   the river front               pond      metres down to the water, or "dry" and metres of depth | outline
  tank   place | radius | height       stills    number | radius | from and to
  bed    pitch cooling on the ground   gantry    height | one rail | the other
  piles  timber facing of a quay       sign      words | from | to | height above ground | size | ground colour | ink
  holder  name | place | radius | height | guide columns
  quaycrane  place | heading           barge     place | heading | laden
"""
import sys

import numpy as np
import shapely
import shapely.affinity
from shapely.geometry import LineString, Point, Polygon, box

import south_railways
from build_royal_docks import ROOT, polygons, rings
from yard_layer import YARDS, Ground, Inputs, between, buildings, check as check_yard, chimneys, common, largest, mesh, points, rails, read, walls, write

BLEND = 11.0  # metres over which the made ground falls to its neighbours: estimate
SHORE = 24.0  # metres of foreshore redrawn in front of the quays
VIEWS = {
    "silvertown-wharves": ("Silvertown wharves", [
        ("silvertown-wharves", "Silvertown wharves from the Thames", [2000, 120, 3740], [2250, 0, 3260]),
        ("brunner-mond", "Brunner Mond’s soda works, Crescent Wharf", [2085, 26, 3118], [1985, 12, 3215]),
        ("minoco-wharf", "Minoco Wharf — oil tanks and stills", [2215, 55, 3420], [2075, 2, 3300]),
        ("burt-boulton", "Burt Boulton’s timber ponds and sleepers", [2175, 60, 3490], [2320, 0, 3330]),
        ("spencer-chapman", "Spencer Chapman’s acid works", [2640, 60, 3400], [2520, 5, 3250])]),
    "thames-refinery": ("Tate’s, the rubber works and Keiller’s", [
        ("thames-refinery", "Henry Tate’s Thames Sugar Refinery", [3225, 9, 3440], [3318, 16, 3320]),
        ("tate-yard", "Tate’s refinery from the east", [3470, 85, 3330], [3330, 5, 3240]),
        ("rubber-works", "Silver’s India rubber works from the river", [3055, 75, 3480], [3125, 0, 3230]),
        ("keiller-tay-wharf", "Keiller’s jam factory, Tay Wharf", [2985, 60, 3370], [2930, 5, 3190]),
        ("cws-mill", "Co-operative Wholesale Society flour mill", [2775, 40, 3430], [2838, 14, 3315])]),
    "silvertown-gasworks": ("Gas works and sewage works", [
        ("silvertown-gasworks", "Silvertown gas works", [3575, 55, 3400], [3495, 4, 3230]),
        ("silvertown-sewage-works", "West Ham’s sewage works at Silvertown", [3690, 45, 3390], [3610, 2, 3270])])}


def build(name):
    register_path = f"data/maps/{name}-1900.txt"
    inputs, register = Inputs(register_path), read(register_path)
    rows = lambda kind: register.get(kind, [])
    ground = Ground(inputs, YARDS[:YARDS.index(name)])
    thames, docks = ground.thames, ground.docks
    ring = lambda line: Polygon(points(line)).buffer(0)
    held = polygons(docks["envelope"])
    # Clear of the running lines; the works' own sidings cross the yards.
    inputs.paths.append(south_railways.PATH)
    tracks = [t["line"].buffer(1.7 * (t["tracks"] - 1) + 2.6) for t in south_railways.read(ROOT)[0] if "siding" not in t["name"] or "Silvertown sidings" in t["name"]]
    lines = shapely.union_all([held, *tracks, *[polygons(y["envelope"]) for y in ground.yards]])
    land = {site: largest(ring(line).difference(lines)) for site, line in register["land"]}
    whole = shapely.union_all(list(land.values()))
    ponds = [(how.split(), ring(line).intersection(whole.buffer(-1))) for how, line in rows("pond")]
    yards = whole.difference(shapely.union_all([p for _, p in ponds])) if ponds else whole
    drawn = shapely.union_all([polygons(thames["waterPolygons"]), polygons(thames["remainingSystemTidalPolygons"])])
    front = shapely.union_all([LineString(points(q)) for (q,) in rows("quay")])
    shore = shapely.union_all([front.buffer(SHORE, cap_style="flat", join_style="mitre", mitre_limit=2)]).difference(whole).difference(lines)
    # Only what lies on the river side of the front.
    shore = shapely.union_all([p for p in shapely.get_parts(shore) if p.area > 60 and p.distance(front) < 0.1 and p.intersection(drawn).area > 0.2 * p.area])
    shore = shapely.union_all([p for p in shapely.get_parts(shore.buffer(-0.2).buffer(0.2, join_style="mitre")) if p.area > 30])
    envelope = whole.union(shore).buffer(0.05).buffer(-0.05)
    envelope = shapely.union_all([Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > 5]) for p in shapely.get_parts(envelope) if p.area > 100])
    shore = envelope.difference(whole)

    old_level, printed = ground.level(envelope), between(register["height"], None)
    quay = whole.boundary.intersection(shore.buffer(0.4))
    # Beside the river a yard ends in a wall where its neighbour's ground is only beach.
    sides = []
    for line in shapely.get_parts(shapely.line_merge(whole.boundary.difference(shore.buffer(0.4)))):
        c = shapely.get_coordinates(shapely.segmentize(line, 4))
        middle = (c[1:] + c[:-1]) / 2
        beach = (old_level(middle) < 2.1) & (shapely.distance(shapely.points(middle), front) < 45)
        sides += [LineString(c[i:i + 2]) for i in np.flatnonzero(~beach)]
    landward = shapely.union_all(sides)

    def yard_level(xz):
        """The printed heights, falling to the ground already drawn along the landward sides."""
        xz = np.asarray(xz, float).reshape(-1, 2)
        p, y = shapely.points(xz), printed(xz)
        near_quay = np.clip(1 - shapely.distance(p, quay) / 6, 0, 1) if not quay.is_empty else np.zeros(len(p))
        y = np.maximum(y, y + (2.1 - y) * near_quay)
        t = np.maximum(np.clip(shapely.distance(p, landward) / BLEND, 0, 1), near_quay)
        edge = t < 1
        if edge.any():
            y[edge] = y[edge] * t[edge] + old_level(xz[edge]) * (1 - t[edge])
        return y

    pools = []
    for how, p in ponds:
        rim = float(np.median(yard_level(shapely.get_coordinates(shapely.segmentize(p.exterior, 10)))))
        dry = how[0] == "dry"
        level = round(rim - float(how[-1]), 3)
        pools.append({"rings": rings(p), "dry": dry, "level": level, "floor": level if dry else round(level - 1.4, 3)})
    rim = envelope.boundary.difference(whole.buffer(0.5))

    def bed_level(xz):
        """Foreshore from the foot of the wharves to the river, and the floors of the ponds."""
        p = shapely.points(xz)
        to_wall, to_edge = shapely.distance(p, quay), shapely.distance(p, rim)
        t = to_edge / np.maximum(to_edge + to_wall, 0.01)
        y = -2.1 + 1.3 * np.minimum(t, 1)
        y = np.where(to_edge < 0.35, np.minimum(old_level(xz), 1.9), y)
        for (_, area), pool in zip(ponds, pools):
            y = np.where(shapely.distance(p, area) < 0.05, pool["floor"], y)
        return y

    wet = shapely.union_all([shore, *[p for _, p in ponds]])
    surfaces = {"yard": mesh(name, "yard", yards, yard_level, 9), "bed": mesh(name, "bed", wet, bed_level, 6)}
    cuts = ground.cut(name, envelope, ("background", "thames", "system", "seam", "dockshore"))
    water = shore.difference(drawn).buffer(-0.05).buffer(0.05)
    water = shapely.union_all([p for p in shapely.get_parts(water) if p.geom_type == "Polygon" and p.area > 2])

    ranges = []
    for b, flags in buildings(name, register, land, shapely.union_all([p for _, p in ponds]), yard_level):
        if "upper" in flags:
            b["upper"] = points(flags["upper"])[0]
        if "vent" in flags:
            b["ridgeVent"] = True
        ranges.append(b)
    ground_at = lambda x, z: round(float(yard_level([[x, z]])[0]), 3)
    place = lambda at: dict(zip("xz", points(at)[0]))
    shapes = [Polygon(b["footprint"]) for b in ranges]
    solid = shapely.union_all(shapes)
    stacks = []
    for kind, at, heading, size in rows("stack"):
        (x, z), (a, b, h) = points(at)[0], points(size)[0]
        spot = shapely.affinity.translate(shapely.affinity.rotate(box(-a / 2, -b / 2, a / 2, b / 2), float(heading), origin=(0, 0)), x, z)
        assert spot.intersection(solid).area < 0.12 * spot.area and whole.contains(Point(x, z)), (kind, at, spot.intersection(solid).area / spot.area)
        stacks.append({"kind": kind, "x": x, "z": z, "ground": ground_at(x, z), "heading": float(heading), "size": [a, b, h]})
    towers = []
    for title, height, at, side in rows("tower"):
        spot = place(at)
        host = next((b for b, g in zip(ranges, shapes) if g.buffer(4).contains(Point(spot["x"], spot["z"]))), None)
        towers.append({"name": title, **spot, "side": float(side), "height": float(height), "ground": ground_at(**spot), "rotation": host["rotation"] if host else 0.0})
    tanks = [{**place(at), "radius": float(r), "height": float(h)} for at, r, h in rows("tank")]
    for t in tanks:
        inside = [q["floor"] for q in pools if q["dry"] and polygons(q["rings"]).contains(Point(t["x"], t["z"]))]
        t["ground"] = inside[0] if inside else ground_at(t["x"], t["z"])
    stills = []
    for count, radius, line in rows("stills"):
        a, b = points(line)
        for s in np.linspace(0, 1, int(count)):
            x, z = (np.array(a) * (1 - s) + np.array(b) * s).round(2).tolist()
            stills.append({"x": x, "z": z, "radius": float(radius), "ground": ground_at(x, z)})
    signs = []
    for words, a, b, y, size, paint, ink in rows("sign"):
        (a, b) = points(a)[0], points(b)[0]
        signs.append({"words": words, "from": a, "to": b, "y": round(max(ground_at(*a), ground_at(*b)) + float(y), 2), "size": float(size), "ground": "#" + paint, "ink": "#" + ink})
    holders = [{"name": title, **place(at), "radius": float(r), "height": float(h), "columns": int(n), "ground": ground_at(*points(at)[0])} for title, at, r, h, n in rows("holder")]
    crane = lambda kind: [{"id": f"{name}-{kind}-{n}", **place(at), "ground": ground_at(*points(at)[0]), "headingDegrees": float(heading)} for n, (at, heading) in enumerate(rows(kind))]
    label, views = VIEWS[name]
    write(name, {
        **common(ground, inputs), "surfaces": surfaces, "groundCuts": cuts, "envelope": rings(envelope), "yards": rings(whole), "waterPolygons": rings(water), "tideLow": thames["tideLow"],
        "walls": walls(yards, wet, Polygon(), drawn, yard_level, old_level), **ground.planes(envelope),
        "sites": [{"id": name, "name": label}], "buildings": ranges, "structures": chimneys(name, register, ground_at), "holders": [], "leastWall": 0.05,
        "towers": towers, "stacks": stacks, "rails": rails(register, yards, solid, yard_level),
        "gangways": [{"close": kind == "close", "route": [[*p, 3.2] for p in points(line)]} for kind, line in rows("gangway")],
        "trestles": [[[*p, ground_at(*p)] for p in points(line)] for (line,) in rows("trestle")],
        "cranes": crane("crane"), "quayCranes": crane("quaycrane"), "craneForm": docks["craneForm"],
        "gasHolders": holders, "ponds": pools, "tanks": tanks, "stills": stills, "signs": signs, "pitchBeds": [[[*p, ground_at(*p)] for p in points(line)] for (line,) in rows("bed")],
        "gantries": [{"height": float(h), "rails": [[[*p, ground_at(*p) if whole.contains(Point(p)) else 2.9] for p in points(line)] for line in (a, b)]} for h, a, b in rows("gantry")],
        "piles": [[[*p, 3.1] for p in points(line)] for (line,) in rows("piles")],
        "barges": [[*points(at)[0], float(heading), laden == "1"] for at, heading, laden in rows("barge")],
        "views": [{"id": i, "name": n, "position": p, "target": t, "fov": 60} for i, n, p, t in views],
        "limitations": [
            "Outlines are read from the insurance plan of May 1900 over the plan of 1893-96; the plans agree to between one and four metres.",
            "Heights follow the insurance plan's storeys at 4 m each. Chimneys, tanks and towers with a figure on the plan have that height; the others are estimates.",
            "The ground is drawn between printed heights and falls to its neighbours over an assumed 11 m. Depths of the ponds are estimates.",
            "Stacks of timber, casks, drums and barges, and the form of cranes and tar stills, are simplified or illustrative.",
        ],
    })


def check(name):
    d = check_yard(name)
    print(name, "ok:", len(d["buildings"]), "buildings,", len(d["structures"]), "chimneys,", len(d["tanks"]), "tanks,", len(d["stills"]), "stills,", {k: v["triangles"] for k, v in d["surfaces"].items()})


if __name__ == "__main__":
    for each in sys.argv[1:] or VIEWS:
        build(each)
        check(each)
