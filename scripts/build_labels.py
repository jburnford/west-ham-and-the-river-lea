"""Write docs/world/labels.json: the names that float over the landscape, and where each one is pinned.

Works take their position from the world's own list of places; rivers are pinned inside their mapped water;
streets and railways along their traced lines. Names follow the 1890s maps and plans used for the model.
Rank 1 is readable from far off, rank 3 only close by. `id` finds the card in docs/world/cards.json: a works' number, or
the name of a place, street or river.
"""
import json
import re
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

DOCS = Path(__file__).resolve().parents[1] / "docs"
load = lambda f: json.loads((DOCS / f).read_text())
world, rivers, lines = load("world/data/world.json"), load("data/river-system-1900.json"), load("data/infrastructure.json")

# Shorter names for the landscape, with a rank. Everything else keeps its name at rank 3.
WORKS = {
    "john-knight": ("John Knight’s soap works", 1),
    "abram-lyle": ("Abram Lyle’s sugar refinery", 1),
    "anglo-continental": ("Anglo-Continental Guano Works", 1),
    "walmsley": ("Walmsley’s malt factory", 1),
    "873": ("West Ham Gasworks", 1),
    "924": ("Bromley-by-Bow Gasworks", 1),
    "419": ("Three Mills Distillery", 1),
    "260": ("Howards and Sons", 1),
    "796": ("East London Soap Works", 1),
    "1017": ("Ritchie’s jute mill", 1),
    "417": ("Four Mills Distillery", 1),
    "9002": ("Stratford Market", 1),
    "259": ("Bow Brewery", 2),
    "257": ("St Thomas’s Mill", 2),
    "250": ("Berger’s rice starch works", 2),
    "865": ("Leather cloth works", 2),
    "797": ("New Imperial Saw Mills", 2),
    "940": ("Marshgate Mills", 2),
    "253": ("Abbey bleaching and chemical works", 2),
    "876": ("Abbey Mills Chemical Works", 2),
    "874": ("Stirling Chemical Works", 2),
    "875": ("West Ham Chemical Works", 2),
    "1018": ("Manure works", 2),
    "258": ("Smith’s brush works", 3),
    "790": ("Jeffrey’s marine glue works", 3),
    "791": ("Alderson’s rope works", 3),
    "398": ("Crown Works, chemicals", 3),
    "572": ("Bryant and May tin box works", 3),
    "573": ("Confectionery works", 3),
    "947": ("Oil and colour works", 3),
    "964": ("Paint, varnish and ink works", 3),
    "254": ("Bone and chemical works", 3),
    "564": ("Hunt’s soap works", 3),
    "565": ("Lascelles stone and terracotta works", 3),
    "566": ("Ultramarine works", 3),
    "567": ("Oil refinery and printing ink works", 3),
    "568": ("French Asphalte works", 3),
    "569": ("Kendrick’s boiler works", 3),
    "570": ("Usher’s printing ink works", 3),
    "789": ("Bow Bridge Wharf, soap and chemicals", 3),
    "788": ("Magnet Wharf iron foundry", 3),
    "421": ("Oil and grease works", 3),
    "230": ("Imperial Works, washing chemicals", 3),
    "514": ("Cleugh’s jute mill", 3),
    "795": ("Boiler and tank works", 3),
    "942": ("Bow Pottery", 3),
    "516": ("Day’s iron works", 3),
    "794": ("St Leonard’s Works", 3),
    "229": ("Bromley Maltings", 3),
    "475": ("Bell’s match factory", 3),
    "9008": ("Corporation yard", 3),
    "9010": ("Petroleum store", 3),
}
SKIP = {"571", "9001", "9009", "504"}  # a second half of a named works, or no single name
PLACES = [
    ("Abbey Mills Pumping Station", -183, 34, -12, 1),
    ("Abbey Mill", -19, 15, -59, 1),
    ("Northern Outfall Sewer", -70, 7, -40, 1),
    ("Northern Outfall Sewer", -390, 7, -225, 2),
    ("Bow Bridge", -1036, 5, 121, 2),
]
STREETS = {
    "Stratford High Street": (0.2, 0.55, 1),
    "Abbey Lane": (0.25, 2),
    "Abbey Road": (0.4, 2),
    "Sugar House Lane": (0.5, 2),
    "Marshgate Lane": (0.5, 2),
    "Three Mills Lane": (0.3, 2),
    "Carpenters Road — Stratford Marsh section": (0.5, 2),
    "St Leonard Street": (0.5, 2),
}
RAILWAYS = {
    "Great Eastern Railway — main line": ("Great Eastern Railway", 1),
    "Great Eastern Railway, Woolwich branch": ("Railway to North Woolwich", 2),
    "London, Tilbury and Southend Railway": ("London, Tilbury and Southend Railway", 2),
}
# Views that need the river named just there: the nearest open water of that name to each point.
WATER = [("Channelsea River", -12, 150), ("River Lea", -1185, -10), ("River Lea", -660, 460)]
CORE = (-1500, -1500, 700, 1500)  # x and z: where the landscape is modelled in detail
labels = []


def add(text, kind, x, y, z, rank, key=None):
    key = key or re.sub(r"[^a-z]+", "-", text.lower()).strip("-")
    labels.append({"id": key, "text": text, "kind": kind, "at": [round(x), round(y), round(z)], "rank": rank})


for view in world["views"]:
    key = view["id"].removeprefix("factory-")
    if key == view["id"] or key in SKIP or view["name"].startswith("Buildings beside"):
        continue
    name, rank = WORKS.get(key, (re.sub(r"\s*\(([^)]*)\)", lambda m: f", {m[1].lower()}", view["name"]), 3))
    x, _, z = view["target"]
    add(name, "works", x, 34 if "Gasworks" in name else 17, z, rank, key)
for text, x, y, z, rank in PLACES:
    add(text, "place", x, y, z, rank)
for road in lines["roads"]:
    if road["name"] in STREETS:
        *parts, rank = STREETS[road["name"]]
        line = LineString([p[:2] for p in road["route"]])
        for part in parts:
            p = line.interpolate(part, normalized=True)
            add(road["name"].split(" — ")[0], "street", p.x, 5, p.y, rank)
for rail in lines["railways"]:
    if rail["name"] in RAILWAYS:
        name, rank = RAILWAYS[rail["name"]]
        route = rail.get("route") or rail["points"]
        add(name, "street", route[len(route) // 2][0], 9, route[len(route) // 2][1], rank)

# Rivers: a name every few hundred metres, always over the water itself.
water = {}
for reach in rivers["reaches"]:
    name = {"Three Mill Wall River": "Three Mills Wall River", "Channelsea River and Abbey Creek": "Channelsea River",
            "Hackney Cut / Lee Navigation": "Hackney Cut"}.get(reach["name"], reach["name"])
    if reach["role"] not in ("river", "navigation") and name not in ("Hackney Cut", "Limehouse Cut"):
        continue
    if not re.search(r"River|Creek|Cut$", name) or " to " in name:
        continue
    for polygon in reach["polygons"]:
        water.setdefault(name, []).append(Polygon(polygon[0], polygon[1:]).buffer(0))
for name, parts in water.items():
    shape, chosen = unary_union(parts), []
    # The most open water first, then others well away from it.
    x0, z0, x1, z1 = shape.bounds
    spots = [Point(x, z) for x in range(int(max(x0, CORE[0])), int(min(x1, CORE[2])) + 1, 6)
             for z in range(int(max(z0, CORE[1])), int(min(z1, CORE[3])) + 1, 6)]
    spots = [(shape.boundary.distance(p), p) for p in spots if shape.contains(p)]
    for river, x, z in WATER:
        if river == name:
            near = [p for p in spots if p[1].distance(Point(x, z)) < 60]
            assert near, f"no {name} near {x}, {z}"
            chosen.append(max(near, key=lambda s: s[0])[1])
    for _, p in sorted(spots, key=lambda s: (-round(s[0]), s[1].x, s[1].y)):
        if all(p.distance(q) > 380 for q in chosen):
            chosen.append(p)
    for i, p in enumerate(chosen):
        add(name, "water", p.x, 2, p.y, 1 if i == 0 else 2)

# The Royal Docks, over their own water, and the mill on the quay.
for name, x, z, rank in [("Royal Victoria Dock", 1900, 2590, 1), ("Royal Victoria Dock", 1640, 2660, 2), ("Tidal Basin", 1290, 2650, 2),
                         ("Victoria Graving Dock", 2230, 2955, 2), ("Royal Albert Dock", 3300, 2570, 1), ("Royal Albert Dock", 4200, 2590, 2),
                         ("Albert Dock Basin", 5050, 2690, 2)]:
    add(name, "water", x, 3, z, rank)
mill = next(v for v in world["views"] if v["id"] == "millennium-mills")["target"]
add("Millennium Mills", "works", mill[0], 38, mill[2], 1)

# Follow the main Thames channel only. Keep the core search and its existing
# river names unchanged. The widest low-water crossing avoids the creek arms.
thames = load("data/thames-barking.json")
channel = unary_union([Polygon(r[0], r[1:]) for r in thames["lowWaterPolygons"]])
for x in range(0, 8700, 600):
    crossing = channel.intersection(LineString([(x, 0), (x, 4500)]))
    reach = max(getattr(crossing, "geoms", [crossing]), key=lambda line: line.length)
    z = round(reach.interpolate(0.5, normalized=True).y)
    assert channel.contains(Point(x, z))
    add("River Thames", "water", x, 2, z, 1 if x == 1200 else 2)

(DOCS / "world/labels.json").write_text(
    "[\n" + ",\n".join(json.dumps(l, ensure_ascii=False) for l in labels) + "\n]\n")
print(len(labels), "labels;", sorted({l["text"] for l in labels if l["kind"] == "water"}))
