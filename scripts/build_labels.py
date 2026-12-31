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
from shapely.ops import nearest_points, unary_union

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

place = next(v for v in world["views"] if v["id"] == "premier-mills")["target"]
add("Premier Mills", "works", place[0], 28, place[2], 1)
# The Thames Ironworks and its neighbours across the creek.
for name, x, y, z, rank in [("Thames Ironworks", 640, 24, 2275, 1), ("Engineering Department", 758, 27, 2510, 2), ("Mast House", 731, 17, 2398, 3), ("HMS Duncan", 711, 27, 2352, 2),
                            ("HMS Cornwallis", 571, 27, 2276, 2), ("Platers’ shed", 648, 16, 2288, 3), ("Saw mill", 556, 17, 2117, 3), ("Orchard Yard", 520, 14, 2437, 2),
                            ("Trinity Buoy Wharf", 568, 21, 2532, 2), ("Orchard graving dock", 478, 8, 2490, 3)]:
    add(name, "works", x, y, z, rank, "platers-shed" if name.startswith("Plat") else None)
for key, name, x, y, z, rank in [("odams", "Odams’ manure works", 1070, 22, 2905, 1), ("gibbs", "Gibbs’ manure works", 1075, 18, 2974, 3), ("clyde-wharf", "Clyde Wharf", 1103, 36, 3006, 1),
                                 ("farmer", "Farmer’s manure works", 1160, 18, 3066, 2)]:
    add(name, "works", x, y, z, rank, key)
# East of John Knight's to Tate's.
for key, name, x, y, z, rank in [("manhattan-wharf", "Manhattan Wharf", 1462, 14, 3341, 3), ("turner-varnish", "Bloomsbury Varnish Works", 1662, 16, 3245, 2), ("moreland", "Moreland’s bridge works", 1702, 18, 3426, 2),
                                 ("brunner-mond", "Brunner Mond’s soda works", 1985, 24, 3275, 1), ("minoco-wharf", "Minoco Wharf", 2085, 18, 3285, 2), ("british-alizarine", "British Alizarine dye works", 2262, 18, 3180, 2),
                                 ("burt-boulton", "Burt, Boulton and Haywood", 2350, 22, 3330, 1), ("spencer-chapman", "Spencer Chapman’s acid works", 2555, 24, 3265, 1),
                                 ("cws-mill", "Co-operative flour mill", 2845, 36, 3315, 1), ("keiller", "Keiller’s jam factory", 2945, 22, 3180, 1), ("rubber-works", "Silver’s rubber works", 3130, 24, 3225, 1),
                                 ("rubber-works-institute", "Rubber works Institute", 3045, 18, 3112, 3), ("cable-works", "Telegraph cable works", 3215, 18, 3305, 2), ("henry-tate", "Henry Tate’s sugar refinery", 3325, 32, 3235, 1)]:
    add(name, "works", x, y, z, rank, key)
for key, name, kind, x, y, z, rank in [("silvertown-gasworks", "Silvertown gas works", "works", 3516, 20, 3198, 1), ("silvertown-sewage-works", "West Ham sewage works", "works", 3612, 12, 3270, 2),
                                       ("grain-elevator", "London Grain Elevator", "works", 2083, 34, 2955, 2), ("st-marks", "St Mark’s Church", "place", 2996, 32, 3038, 1),
                                       ("silvertown-station", "Silvertown Station", "place", 3178, 9, 3098, 1), ("railway-hotel", "Railway Hotel", "place", 3176, 15, 3071, 2),
                                       ("royal-arms", "Royal Arms", "place", 3086, 15, 3113, 3), ("graving-dock-tavern", "Graving Dock Tavern", "place", 2458, 15, 3045, 2),
                                       ("royal-albert", "Royal Albert", "place", 3613, 15, 3149, 3), ("market-place", "Market Place", "street", 2745, 6, 3048, 2), ("seamens-hospital", "Seamen’s Hospital", "place", 2722, 15, 2455, 2),
                                       ("constance-street", "Constance Street", "street", 3190, 5, 2990, 2)]:
    add(name, kind, x, y, z, rank, key)
for key, name, x, y, z, rank in [("boleyn-ground", "Boleyn Ground (from 1904)", 2674, 14, -205, 1), ("boleyn-castle", "Boleyn Castle", 2520, 24, -262, 1), ("boleyn-tower", "Anne Boleyn’s Tower", 2515, 25, -214, 2),
                               ("memorial-grounds", "Memorial Grounds", 346, 10, 931, 1),
                               ("ham-house", "Site of Ham House", 1370, 13, -881, 3), ("park-bandstand", "Bandstand", 1221.5, 17, -887, 3), ("park-refreshment-house", "Refreshment House", 1293, 18, -897.5, 3)]:
    add(name, "place", x, y, z, rank, key)
# The locks and flood gates (data/maps/lea-locks-1893.txt), the dairies, the marsh cattle and the watercress beds (data/maps/livestock-1893.txt).
for key, name, x, y, z, rank in [("old-ford-lock", "Old Ford Lock", -1549, 9, -777, 1), ("bow-tidal-lock", "Bow Tidal Lock", -618, 10, 866, 1), ("bromley-lock", "Bromley Lock", -744, 9, 1013, 2),
                                 ("marshgate-lane-lock", "Marshgate Lane Lock", -858, 9, -90, 2), ("bottom-lock", "Bottom Lock", -1808, 9, -1042, 2), ("waterworks-flood-gate", "Waterworks River Flood Gate", -562, 8, -512, 3),
                                 ("vicarage-lane-dairy", "Comber’s dairy", 588, 13, -1160, 2), ("carpenters-road-dairy", "Preston’s cowsheds", -557, 9, -895, 2), ("ross-road-dairy", "Billington’s cowshed", -412, 7, -224, 2),
                                 ("marsh-cattle", "Summer grazing", -960, 8, -2228, 2), ("watercress-beds", "Watercress beds", -1128, 7, -1900, 1)]:
    add(name, "place", x, y, z, rank, key)
# The banks of Bow Creek (data/maps/bow-creek-1893.txt).
for key, name, kind, x, y, z, rank in [("gasworks-dock", "Gas works dock", "works", -345, 9, 1240, 1), ("bow-creek-saltings", "Saltings", "place", -400, 6, 1495, 2), ("west-ham-sewage-works", "West Ham sewage works", "works", -40, 9, 1392, 1),
                                       ("gas-pipe-bridge", "Gas pipe and footbridge", "place", 235, 15, 1837, 2), ("little-tommy-lee", "Little Tommy Lee sewer", "water", 640, 4, 752, 2)]:
    add(name, kind, x, y, z, rank, key)
for name, x, z, rank in [("Stephenson Street", 271, 1345, 2), ("Quadrant Street", 97, 1341, 3)]:
    add(name, "street", x, 5, z, rank)
add("Entrance to the Victoria Dock", "place", 985, 8, 2816, 2, "victoria-dock-entrance")
add("Coal depot", "works", 1462, 10, 2700, 1)
for name, x, z, rank in [("Barking Road", 760, 1455, 1), ("Barking Road", 486, 1678, 2), ("Victoria Dock Road", 640, 1960, 1), ("Victoria Dock Road", 1000, 2345, 2),
                         ("North Woolwich Road", 1290, 2915, 1), ("North Woolwich Road", 2560, 3075, 1), ("Beckton Road", 1160, 1490, 2), ("Hermit Road", 815, 1150, 2),
                         ("Connaught Road", 2905, 2880, 2), ("Railway to North Woolwich", 300, 1330, 2), ("Railway to North Woolwich", 1330, 2318, 2),
                         ("Thames Wharf sidings", 815, 2590, 1), ("Silvertown Tramway", 1700, 3100, 2)]:
    add(name, "street", x, 8 if "Rail" in name or "Tram" in name else 5, z, rank)

# North Woolwich, Beckton and the mouth of Barking Creek (data/maps/east-end-1893.txt).
for key, name, kind, x, y, z, rank in [("beckton-gasworks", "Beckton Gasworks", "works", 5480, 38, 1450, 1),
                                       ("northern-outfall-works", "Northern Outfall sewage works", "works", 6245, 42, 1465, 1),
                                       ("north-woolwich", "North Woolwich", "place", 4460, 22, 3240, 1),
                                       ("royal-victoria-gardens", "Royal Victoria Gardens", "place", 4630, 14, 3350, 1),
                                       ("north-woolwich-station", "North Woolwich station", "place", 4414, 14, 3400, 2),
                                       ("north-woolwich-pier", "North Woolwich pier", "place", 4443, 7, 3482, 3),
                                       ("woolwich-free-ferry", "Woolwich Free Ferry", "place", 4297, 7, 3515, 2),
                                       ("st-john-north-woolwich", "St John’s Church, North Woolwich", "place", 4305, 19, 3217, 3),
                                       ("cyprus", "Cyprus", "place", 4570, 14, 2235, 1),
                                       ("gallions-hotel", "Gallions Hotel", "place", 5080, 18, 2525, 2),
                                       ("beckton-pier-1", "Beckton Pier No. 1", "place", 5975, 19, 1931, 2),
                                       ("beckton-pier-2", "Beckton Pier No. 2", "place", 5752, 17, 2178, 2),
                                       ("beckton-tar-works", "Tar and Liquor Works", "works", 4560, 16, 1230, 2),
                                       ("winsor-terrace", "Winsor Terrace", "street", 4660, 5, 1590, 3),
                                       ("creekmouth", "Creekmouth", "place", 6850, 14, 1410, 1),
                                       ("barking-creek", "Barking Creek", "water", 6560, 3, 1250, 1),
                                       ("albert-road-north-woolwich", "Albert Road", "street", 4570, 5, 3281, 2),
                                       ("high-street-north-woolwich", "High Street", "street", 4405, 5, 3210, 3),
                                       ("elizabeth-street", "Elizabeth Street", "street", 4600, 5, 3158, 3)]:
    add(name, kind, x, y, z, rank, key)

# Streets the 1907 inquiry and the health reports describe, at their printed names on the five-foot plan.
for name, x, z, rank in [("Bidder Street", 285, 1603, 1), ("Hallsville Road", 730, 1965, 2), ("Vincent Street", 1000, 1712, 1), ("Oriental Road", 2713, 2910, 2), ("Rathbone Street", 775, 1750, 2), ("Arkwright Street", 763, 2030, 2), ("Star Lane", 1176, 1206, 2),
                         ("Croydon Road", 1020, 1088, 2), ("Fisher Street", 1116, 1358, 2), ("Ethel Road", 1576, 914, 2), ("Outram Street", 1578, 1128, 2),
                         ("Freemasons Road", 1713, 1894, 2), ("Wilton Street", 3608, 2943, 1)]:
    add(name, "street", x, 5, z, rank)
for name, x, y, z, rank in [("Canning Town", 880, 18, 1600, 1), ("Tate Institute", 3286, 14, 3082, 2), ("Public Hall and Library", 740, 16, 1452, 2), ("Bell and Anchor Cottages", 1090, 10, 2671, 2),
                            ("West Silvertown", 1610, 16, 2965, 1), ("Silvertown", 3120, 16, 2950, 1), ("Custom House Station", 1848, 10, 2276, 2)]:
    add(name, "place", x, y, z, rank)

# Canning Town: churches, chapels, public buildings and the public houses whose names are sure (build_canning_town.py).
for name, x, y, z, rank in [("St Gabriel’s Church", 234, 16, 1332, 2), ("Holy Trinity Church", 914, 20, 1325, 2), ("St Luke’s Church", 928, 21, 2065, 1), ("Roman Catholic Chapel", 600, 16, 1563, 3),
                            ("Wesleyan Methodist Church", 683, 17, 1469, 3), ("Primitive Methodist Chapel", 810, 17, 1485, 3), ("Congregational Chapel", 537, 17, 1607, 3), ("Presbyterian Chapel", 1144, 16, 2337, 3),
                            ("Royal Albert Music Hall", 524, 17, 1727, 2), ("Boyd Working Men’s Institute", 967, 14, 2080, 2), ("Canning Town Police Station", 1138, 16, 2087, 3),
                            ("Canning Town Station", 430, 12, 1656, 1), ("Tidal Basin Station", 1058, 12, 2386, 1), ("Paragon Printing Works", 1292, 15, 1815, 2), ("Crown Saw Mills", 263, 14, 1616, 2), ("Glass Bottle Works", 1206, 14, 1822, 3),
                            ("Anchor", 1163, 15, 1194, 3), ("Beckton Arms", 946, 16, 1435, 2), ("Bridge House Hotel", 384, 16, 1720, 2), ("Victoria Tavern and Railway Hotel", 482, 17, 1705, 2), ("Woodstock Arms", 612, 15, 1707, 3),
                            ("Red Tape Tavern", 1084, 13, 1927, 3), ("Vincent", 1033, 13, 1688, 3), ("Bell and Anchor", 1069, 16, 2658, 2)]:
    add(name, "place", x, y, z, rank)

# Custom House, Plaistow south of the sewer, and the marsh.
for name, x, y, z, rank in [("Custom House", 1650, 18, 2030, 1), ("St Andrew’s Church", 1876, 22, 645, 2), ("St Matthew’s Mission Church", 1853, 15, 2169, 3), ("Mission Church of the Ascension", 2578, 13, 2112, 3),
                            ("Ceylon Mills", 1630, 15, 1748, 2), ("Custom House Police Station", 1862, 13, 2298, 3), ("Plaistow Police Station", 1540, 14, 892, 3), ("Beckton Road Recreation Ground", 1900, 10, 1540, 2),
                            ("Cumberland Farm", 1716, 12, 1010, 3), ("New Hall Farm", 1840, 11, 1325, 3), ("Hogg Hall Farm", 1812, 11, 1365, 3)]:
    add(name, "place", x, y, z, rank)
add("Royal Albert and Victoria Docks Cut", "water", 2130, 2, 2272, 2)
for name, x, z, rank in [("Prince Regent’s Lane", 2172, 1790, 2), ("Victoria Dock Road", 2050, 2251, 2), ("Prince of Wales Road", 2440, 2109, 3)]:
    add(name, "street", x, 5, z, rank)

# The chief streets north of Canning Town, each at a point along its fitted line.
north = {}
for street in load("data/north-streets.json")["streets"]:
    north.setdefault(street["name"], []).append(LineString(street["route"]))
for name, rank, *parts in [("Romford Road", 1, 0.2, 0.6, 0.92), ("Forest Lane", 1, 0.5), ("Queen's Road", 2, 0.5), ("Manor Road", 2, 0.6), ("Portway", 1, 0.4), ("Leytonstone Road", 1, 0.5), ("Green Street", 1, 0.5),
                           ("Woodgrange Road", 1, 0.4), ("Plashet Road", 2, 0.5), ("Plaistow Road", 1, 0.5), ("Upton Lane", 1, 0.5), ("Barking Road", 1, 0.6), ("Vicarage Lane", 2, 0.5), ("Leyton Road", 2, 0.5),
                           ("West Ham Lane", 1, 0.5), ("Upper Road", 2, 0.5), ("Balaam Street", 2, 0.4), ("Greengate Street", 2, 0.5), ("Angel Lane", 2, 0.4),
                           ("Dames Road", 2, 0.5), ("Capel Road", 2, 0.4), ("Earlham Grove", 2, 0.5)]:
    line = max(north[name], key=lambda l: l.length)
    for part in parts:
        at = line.interpolate(part, normalized=True)
        add(name.replace("'", "\u2019"), "street", at.x, 12, at.y, rank)

# The northern districts: every named building and public house of data/maps/west-ham-north-1893.txt, straight from the models.
for name, x, y, z, rank in [("Stratford", 60, 34, -1260, 1), ("Stratford New Town", -160, 26, -2050, 1), ("Maryland Point", 330, 24, -1745, 2), ("Forest Gate", 1560, 28, -2130, 1), ("Woodgrange Estate", 2110, 22, -2110, 2),
                            ("Upton", 1500, 24, -1190, 1), ("Upton Park", 2080, 22, -720, 1), ("West Ham", 480, 28, -620, 1), ("Plaistow", 1590, 24, 40, 1), ("West Ham Park", 1220, 12, -1000, 1)]:
    add(name, "place", x, y, z, rank)
# Only buildings with something to tell in docs/world/cards.json are named.
NAMED = {"Town Hall": ("Town Hall", 1),
         "Court House, West Ham Lane": ("West Ham Court House", 2),
         "St John's Church, Stratford": ("St John’s Church, Stratford", 1),
         "Theatre Royal": ("Theatre Royal", 2),
         "Borough Theatre": ("Borough Theatre", 1),
         "Technical Institute": ("Technical Institute", 1),
         "Technical Institute of the Carpenters' Company": ("Carpenters’ Company Institute", 3),
         "West Ham Hospital": ("West Ham Hospital", 2),
         "Conference Hall, West Ham Lane": ("Conference Hall", 3),
         "Police Station, West Ham Lane": ("West Ham Police Station", 3),
         "Stratford Market Station, booking office": ("Stratford Market Station", 3),
         "Roman Catholic Chapel, High Street": ("Roman Catholic Chapel, High Street", 3),
         "All Saints Church, West Ham": ("All Saints Church, West Ham", 1),
         "Christ Church, High Street": ("Christ Church", 2),
         "Congregational Church, the Grove": ("Congregational Church, The Grove", 2),
         "Wesleyan Chapel, the Grove": ("Wesleyan Chapel, The Grove", 3),
         "St Francis' Roman Catholic Church": ("St Francis’ Roman Catholic Church", 2),
         "St Paul's Church": ("St Paul’s Church, New Town", 2),
         "Baptist Chapel, Major Road": ("Baptist Chapel, Major Road", 3),
         "Mechanics' Institute": ("Mechanics’ Institute", 3),
         "Presbyterian Church, Maryland Point": ("Presbyterian Church, Maryland Point", 2),
         "Board school, Leytonstone Road": ("Maryland Point School", 3),
         "Board school, Carpenters Road": ("Carpenters Road School", 3),
         "Board school, Salway Place": ("Salway Place School", 3),
         "St Thomas's Church": ("St Thomas’s Church", 3),
         "Board school, Odessa Road, boys": ("Odessa Road School", 3),
         "Board school, Ham Park Road": ("Park School", 3),
         "Board school, Upton Cross": ("Upton Cross School", 3),
         "Board school, Upton Lane": ("Upton Lane School", 3),
         "Board school, Cave Road": ("Cave Road School", 3),
         "Forest Gate District School": ("Forest Gate District School", 2),
         "St James's Church, Forest Lane": ("St James’s Church", 2),
         "St Saviour's Church": ("St Saviour’s Church", 2),
         "Emmanuel Church": ("Emmanuel Church", 2),
         "Emmanuel Institute": ("Emmanuel Institute", 3),
         "Baptist Chapel, Romford Road": ("Woodgrange Baptist Chapel", 2),
         "Congregational Chapel, Romford Road": ("Congregational Church, Romford Road", 2),
         "Wesleyan Chapel, Woodgrange Road": ("Wesleyan Chapel, Woodgrange Road", 2),
         "Congregational Church, Sebert Road": ("Congregational Church, Sebert Road", 2),
         "West Ham Cemetery, Nonconformist chapel": ("West Ham Cemetery", 2),
         "St Antony's Roman Catholic Church": ("St Antony’s Church", 2),
         "Ursuline Convent": ("Ursuline Convent", 3),
         "St Peter's Church, Upton": ("St Peter’s Church, Upton", 2),
         "Upton House, St Peter's Vicarage": ("Upton House", 3),
         "St Mary's Church, Plaistow, nave": ("St Mary’s Church, Plaistow", 2),
         "Plaistow Hospital": ("Plaistow Hospital", 3),
         "Union Congregational Church, Balaam Street": ("Congregational Church, Balaam Street", 3),
         "Balaam Street School, boys": ("Balaam Street School", 3),
         "Chesterton House": ("Chesterton House", 3),
         "Wesleyan Chapel, High Street, Plaistow": ("Wesleyan Chapel, Plaistow", 3),
         "East London Cemetery, Nonconformist chapel": ("East London Cemetery", 2)}
# The Great Eastern Railway at Stratford (build_stratford_works.py).
for key, name, kind, x, y, z, rank in [("stratford-works", "Stratford Works", "works", -232, 34, -1535, 1), ("works-entrance", "Works entrance", "works", -314, 20, -1502, 3), ("polygon-engine-house", "The Polygon", "works", -325, 25, -1634, 2),
                                       ("stratford-engine-sheds", "Engine sheds", "works", -585, 24, -1602, 1), ("carriage-shops", "Carriage shops", "works", -318, 23, -1745, 2), ("wagon-department", "Wagon department", "works", -466, 22, -1428, 2),
                                       ("oil-gas-works", "Oil gas works", "works", -412, 18, -1275, 3), ("stratford-station", "Stratford Station", "place", -321, 22, -1330, 1), ("stratford-low-level", "Stratford Station, Low Level", "place", -338, 14, -1172, 2),
                                       ("fork-junction", "Fork Junction", "place", -418, 13, -1258, 3), ("central-junction", "Central Junction", "place", -422, 17, -1141, 2), ("high-meads-loop", "High Meads Loop", "street", -700, 10, -1792, 2),
                                       ("stratford-goods-station", "Stratford Goods Station", "works", -118, 20, -1435, 2), ("temple-mills", "Temple Mills Sidings", "works", -930, 18, -2645, 1)]:
    add(name, kind, x, y, z, rank, key)
# The London bank, Hackney Wick to Blackwall (build_lea_west.py, build_canning_town.py).
for key, name, kind, x, y, z, rank in [
    ("hackney-wick", "Hackney Wick", "place", -1960, 30, -1420, 1),
    ("old-ford-district", "Old Ford", "place", -1700, 34, -430, 1),
    ("bow-district", "Bow", "place", -1330, 32, 150, 1),
    ("bromley-district", "Bromley", "place", -960, 32, 1010, 1),
    ("poplar-district", "Poplar", "place", -700, 34, 2050, 1),
    ("blackwall", "Blackwall", "place", -380, 26, 2480, 1),
    ("east-india-import-dock", "East India Import Dock", "place", -200, 14, 2190, 1),
    ("east-india-export-dock", "East India Export Dock", "place", -50, 14, 2410, 2),
    ("east-india-dock-basin", "East India Dock Basin", "place", 190, 14, 2370, 2),
    ("dock-gate", "East India Dock gate", "place", -516, 30, 2160, 1),
    ("brunswick-hotel", "Brunswick Hotel", "place", -113, 24, 2560, 2),
    ("blackwall-station", "Blackwall Station", "place", 37, 20, 2493, 2),
    ("poplar-dock", "Poplar Dock", "place", -600, 14, 2770, 2),
    ("poplar-gas-works", "Poplar Gas Works", "works", -200, 50, 1650, 1),
    ("all-saints-poplar", "All Saints Church, Poplar", "place", -825, 66, 2266, 1),
    ("all-hallows-east-india-docks", "All Hallows Church", "place", -83, 28, 1965, 2),
    ("poplar-hospital", "Poplar Hospital", "place", -507, 20, 2120, 2),
    ("poplar-town-hall", "Poplar Town Hall", "place", -867, 20, 2347, 2),
    ("workhouse", "West Ham Union Workhouse", "place", 115, 29, -2710, 2),  # docs/world/workhouse.js
    ("poplar-baths", "Poplar Public Baths", "place", -983, 20, 2250, 2),
    ("queens-poplar", "Queen’s Theatre", "place", -612, 24, 2419, 2),
    ("st-michael-poplar", "St Michael and All Angels", "place", -837, 34, 1623, 2),
    ("sick-asylum", "Poplar and Stepney Sick Asylum", "place", -970, 30, 765, 1),
    ("stepney-workhouse", "Stepney Union Workhouse", "place", -1000, 24, 670, 2),
    ("st-mary-bromley", "St Mary’s Church, Bromley", "place", -926, 28, 279, 2),
    ("bow-church", "Bow Church", "place", -1224, 34, 247, 1),
    ("bow-station", "Bow Station", "place", -1507, 26, 309, 1),
    ("bow-works", "Bow Railway Works", "works", -1381, 24, 585, 1),
    ("match-factory", "Fairfield Works, matches", "works", -1550, 28, -60, 1),
    ("bromley-vestry-hall", "Bromley Vestry Hall", "place", -1416, 22, 345, 3),
    ("grove-hall", "Grove Hall Asylum", "place", -1370, 24, 30, 2),
    ("old-ford-station", "Old Ford Station", "place", -1850, 20, -535, 3),
    ("wick-lane-rubber", "Wick Lane Rubber Works", "works", -1679, 24, -788, 2),
    ("clarnico", "Hackney Wick sweet works", "works", -1712, 22, -1402, 2),
    ("devons-road-engine-sheds", "Devons Road engine sheds", "works", -1070, 20, 1215, 2),
    ("south-bromley-station", "South Bromley Station", "place", -1055, 18, 1595, 3),
    ("hertford-union-canal", "Hertford Union Canal", "water", -1725, 8, -1108, 2),
    ("orchard-place", "Orchard Place", "place", 400, 24, 2180, 1)]:
    add(name, kind, x, y, z, rank, key)
found = set()


def add_pub(p, district):
    """A pub's name over its door; pubs that share a name take their district into the id."""
    text = p["name"].split(", ")[0]
    key = re.sub(r"[^a-z]+", "-", text.lower()).strip("-")
    add(text, "place", p["centre"][0], round(p["y"] + 14), p["centre"][1], 3, f"{key}-{district}" if any(l["id"] == key for l in labels) else key)


for district in ("plaistow", "upton", "stratford", "stratford-new-town", "forest-gate"):
    town = load(f"data/{district}.json")
    for b in town["buildings"]:
        if b["name"] not in NAMED or b["name"] in found:
            continue
        found.add(b["name"])
        text, rank = NAMED[b["name"]]
        top = max([b["height"] + b["roofRise"], *[t["height"] + t["spire"] for t in town["towers"] if Point(t["at"]).distance(Polygon(b["footprint"])) < 5]])
        # The Town Hall is a wide block with its dome at one corner: the name stands on the dome.
        dome = next((t["at"] for t in town["towers"] if text == "Town Hall" and Point(t["at"]).distance(Polygon(b["footprint"])) < 5), (b["x"], b["z"]))
        add(text, "place", dome[0], round(b["landscapeLift"] + b["baseHeight"] + top + (1 if text == "Town Hall" else 3)), dome[1], rank)
    for p in town["pubs"]:
        if p["name"]:
            add_pub(p, district)
assert found == set(NAMED), set(NAMED) - found

# The southern public houses named from Kelly's directory of 1896, beside those already listed by hand.
for district in ("canning-town", "custom-house"):
    for p in load(f"data/{district}.json")["pubs"]:
        if p["name"] and not any(l["text"] == p["name"] and Point(l["at"][0], l["at"][2]).distance(Point(p["centre"])) < 15 for l in labels):
            add_pub(p, district)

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

# A street's name stands on the street, even where its printed name was read a few metres off.
south = unary_union([Polygon(p[0], p[1:]).buffer(0) for p in load("data/south-transport.json")["roadPolygons"]])
for l in labels:
    p = Point(l["at"][0], l["at"][2])
    if l["kind"] == "street" and p.y > 900 and p.x < 4240 and "Rail" not in l["text"] and "Tram" not in l["text"] and "siding" not in l["text"]:
        inner = south.buffer(-2.5)
        near = inner.interpolate(0) if inner.is_empty else p if inner.contains(p) else nearest_points(inner, p)[0]
        assert near.distance(p) < 45, (l["text"], round(near.distance(p)))
        l["at"][0], l["at"][2] = round(near.x), round(near.y)

(DOCS / "world/labels.json").write_text(
    "[\n" + ",\n".join(json.dumps(l, ensure_ascii=False) for l in labels) + "\n]\n")
print(len(labels), "labels;", sorted({l["text"] for l in labels if l["kind"] == "water"}))
