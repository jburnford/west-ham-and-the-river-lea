"""House types for West Ham north of the sewer: what the five-foot plan shows of a house decides how it is drawn.

Width, depth, the bays, the gap beside the house and the depth of its front garden come from the mapped outline. Wide houses set
back behind gardens become villas; narrow ones on the pavement, cottages. The Woodgrange Estate follows Newham's conservation
appraisal: villas three windows wide under hipped roofs, a lower service wing at the side, and glazed verandas. Along one run of
touching houses the height, brick and trim are the same, as a builder left them.
"""
import json

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box
from shapely.strtree import STRtree

from yard_layer import ROOT

MISSING = "data/maps/north-missing-buildings-1893.json"
MODELLED = "data/maps/north-already-modelled.json"
# The Woodgrange Estate, built 1877-92 (Newham, Woodgrange Conservation Area appraisal).
WOODGRANGE = {"Hampton Road", "Claremont Road", "Windsor Road", "Osborne Road"}
# Streets where Kelly's directory of 1896 lists mostly private residents (at least three entries in four, and twelve or more).
RESIDENTS = {"Osborne Road", "Sebert Road", "Claremont Road", "Windsor Road", "Hampton Road", "Earlham Grove", "Capel Road", "Lansdown Road", "Clova Road", "Ham Park Road", "Disraeli Road",
             "Khedive Road", "Borthwick Road", "Chaucer Road", "Chestnut Avenue", "Hamfrith Road", "Dunbar Road", "Gower Road", "Carnarvon Road", "Cranmer Road", "Stopford Road", "Skelton Road",
             "Glenparke Road", "Norwich Road", "Atherton Road", "Avenue Road", "Crosby Road", "Ismailia Road", "Deanery Road", "Halley Road", "Palmerston Road", "Sprowston Road", "Latimer Road",
             "Ridley Road", "Elmhurst Road", "Knox Road", "Salisbury Road", "East Road", "Kingsley Road", "Lancaster Road", "Strone Road", "Lorne Road", "Upton Avenue", "Vaughan Road", "Romford Road"}
STOCK, PALE, RED = 0, 1, 2


def missing():
    return [Polygon(r).buffer(0) for r in json.loads((ROOT / MISSING).read_text())["rings"]]


def shape_of(g, turn, road, row=0, least=3):
    """A house in its own frame: u along the street, v back from it, with every projection of its front."""
    c = np.array(g.centroid.coords[0])
    u, v = np.array([np.cos(turn), np.sin(turn)]), np.array([-np.sin(turn), np.cos(turn)])
    reach = [LineString([c, c + s * v * 48]).intersection(road) for s in (1, -1)]
    gap = [r.distance(Point(c)) if not r.is_empty else 99 for r in reach]
    if min(gap) == 99:
        if row < least:
            return None
        # A terrace on a street that is not traced (just over the borough's edge): the front is the straighter side.
        t = (shapely.get_coordinates(g) - c) @ v
        ends = [shapely.intersection(g, LineString([c + v * k - u * 20, c + v * k + u * 20])).length for k in (t.min() + 1.3, t.max() - 1.3)]
        gap = [15, 99] if ends[1] > ends[0] else [99, 15]
    if gap[0] <= gap[1]:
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
    if not body:
        return None
    w, d = body[2] - body[0], back - front
    if not (3.2 < w < 16.5 and 3.6 < d < 21) or q.area < 0.62 * (u1 - u0) * (v1 - v0) and w > 9:
        return None
    pieces = lambda lo, hi, least: [p for p in shapely.get_parts(q.intersection(box(u0 - 1, lo, u1 + 1, hi))) if p.geom_type == "Polygon" and p.area > least]
    r = lambda t: [round(float(k), 2) for k in t]
    bays = sorted((r([p.bounds[0], p.bounds[2], p.bounds[1]]) for p in pieces(v0 - 1, front, 0.5) if 1.2 < p.bounds[2] - p.bounds[0] < 0.75 * w + 0.6), key=lambda b: b[0]) if 0.35 < front - v0 < 2.2 else []
    rear = max(pieces(back, v1 + 1, 0.5), key=lambda p: p.area, default=None) if v1 - back > 0.8 else None
    # A side that stands back from the front: the service wing of a villa.
    edge = lambda a, b: q.intersection(box(a, v0 - 1, b, v1 + 1)).bounds
    strips = [edge(body[0], body[0] + 0.2 * w), edge(body[2] - 0.2 * w, body[2])]
    lie = [s[1] - v0 if s else 0 for s in strips]
    return {"at": r(c), "turn": round(float(np.arctan2(u[1], u[0])), 4), "u": r([body[0], body[2]]), "v": r([front, back]), "street": round(float(min(gap)), 1), "bays": bays,
            "bay": bays[0] if bays else None, "rear": r([rear.bounds[0], rear.bounds[2], rear.bounds[3]]) if rear is not None else None, "lie": r(lie)}


def raise_houses(shapes, used, turns, touching, tree, road, floor, shopping, pubs, streets, least=3):
    """As build_silvertown_town.raise_houses, with larger houses let in and outbuildings behind the rows kept low."""
    lines = STRtree([l for _, l, _ in streets])
    big = [g.area > 16 for g in shapes]
    houses, sheds, spare, low = [], [], [], []
    for i, g in enumerate(shapes):
        if i in used:
            continue
        house, tries = None, []
        if 20 < g.area < 260:
            tries = [shape_of(g, turns[i], road, len(touching[i]), least), shape_of(g, turns[i] + np.pi / 2, road)]
        for k, house in enumerate(tries):
            if not house:
                continue
            u, v = np.array([np.cos(house["turn"]), np.sin(house["turn"])]), np.array([-np.sin(house["turn"]), np.cos(house["turn"])])
            c, mid = np.array(house["at"]), sum(house["v"]) / 2
            world = lambda a, b: c + u * a + v * b
            centre = sum(house["u"]) / 2
            out = LineString([world(centre, house["v"][0] - 0.6), world(centre, house["v"][0] - 0.6 - house["street"])]).difference(road)
            out = max(shapely.get_parts(out), key=lambda p: p.length, default=out) if not out.is_empty else out
            blocked = [j for j in tree.query(out, predicate="intersects") if j != i and big[j] and shapes[j].intersection(out).length > 2]
            row = sum(big[j] for j in touching[i])
            if blocked and (row < 3 or g.area < 24):
                house = None
                continue
            break
        if house is None:
            if any(tries) and g.area < 70:
                low.append((i, g))
            else:
                (sheds if g.area < 20 else spare).append((i, g))
            continue
        u, v = np.array([np.cos(house["turn"]), np.sin(house["turn"])]), np.array([-np.sin(house["turn"]), np.cos(house["turn"])])
        c, mid = np.array(house["at"]), sum(house["v"]) / 2
        centre = sum(house["u"]) / 2
        y = floor(g)
        (u0, u1), (f, b) = house["u"], house["v"]
        side_open = [not any(shapes[j].contains(Point(world((u1 if k else u0) + (0.7 if k else -0.7), mid + d))) for j in touching[i] for d in (-1, 1)) for k in (0, 1)]
        front = Point(world(centre, f))
        n = lines.query_nearest(front, max_distance=40, all_matches=False)
        name = streets[n[0]][0].split(",")[0] if len(n) else ""
        house.update(open=side_open, y=round(float(y.max()) + 0.12, 2), foot=round(float(y.min()) - 0.4, 2), shop=False, index=i, name=name)
        behind = LineString([world(centre, b + 0.5), world(centre, b + 36)])
        stops = [behind.intersection(shapes[j]).distance(Point(behind.coords[0])) for j in tree.query(behind, predicate="intersects") if j != i and shapes[j].area > 25]
        street = behind.intersection(road)
        if not street.is_empty:
            stops.append(2 * street.distance(Point(behind.coords[0])) - 1)
        house["yard"] = round(float(np.clip(min(stops, default=24) / 2, 0, 16)), 1)
        room = []
        for a in (u0, u1):
            line = LineString([world(a, f), world(a, f - 13)]).intersection(road)
            room.append(line.distance(Point(world(a, f))) if not line.is_empty else 13)
        house["room"] = round(float(min(room)), 2)
        house["u"] = [round(u0 - (0 if side_open[0] else 0.13), 2), round(u1 + (0 if side_open[1] else 0.13), 2)]
        houses.append(house)
    choose_shops(houses, shopping, pubs)
    dress(houses, touching)
    return houses, sheds, spare, low


def garden(h):
    """The ground between a house and its front hedge."""
    u, front, back = np.array([np.cos(h["turn"]), np.sin(h["turn"])]), h["v"][0], h["v"][0] - h["forecourt"]
    v = np.array([-u[1], u[0]])
    return Polygon([np.array(h["at"]) + u * a + v * b for a, b in ((h["u"][0], front), (h["u"][1], front), (h["u"][1], back), (h["u"][0], back))])


def choose_shops(houses, shopping, pubs):
    """As many shops in each street as Kelly's lists tradesmen there, on flat fronts at the pavement, those nearest a public house first."""
    doors = [Point(h["at"][0] + np.sin(h["turn"]) * -h["v"][0], h["at"][1] + np.cos(h["turn"]) * h["v"][0]) for h in houses]
    for line, reach, count in shopping:
        found = sorted((60 * bool(h["bays"]) + min((p.distance(d) for p in pubs), default=0), k) for k, (h, d) in enumerate(zip(houses, doors)) if h["room"] < 3.2 and line.distance(d) < reach)
        for _, k in found[:count]:
            houses[k]["shop"] = True


def dress(houses, touching):
    """Give every house its type, and each row of touching houses one height, brick and trim."""
    where = {h["index"]: k for k, h in enumerate(houses)}
    lead = list(range(len(houses)))

    def top(i):
        while lead[i] != i:
            lead[i] = lead[lead[i]]
            i = lead[i]
        return i

    for k, h in enumerate(houses):
        for j in touching[h["index"]]:
            if j in where and houses[where[j]]["name"] == h["name"]:
                lead[top(k)] = top(where[j])
    runs = {}
    for k in range(len(houses)):
        runs.setdefault(top(k), []).append(k)
    for ks in runs.values():
        row = [houses[k] for k in ks]
        median = lambda f: float(np.median([f(h) for h in row]))
        w, d = median(lambda h: h["u"][1] - h["u"][0]), median(lambda h: h["v"][1] - h["v"][0])
        whole = median(lambda h: (h["rear"][2] if h["rear"] else h["v"][1]) - h["v"][0])
        room, bays = median(lambda h: h["room"]), np.mean([bool(h["bays"]) for h in row])
        street = row[0]["name"]
        good = street in RESIDENTS
        x, z = row[0]["at"]
        seed = int(abs(np.floor(x / 23) * 7 + np.floor(z / 31) * 13 + len(row)))
        shops = all(h["shop"] for h in row)
        estate = street in WOODGRANGE
        if shops:
            kind = "shop"
        elif estate and w > 9.5:
            kind = "villa"
        elif w > 8.4 and room > 2:
            kind = "villa"
        elif len(row) <= 2 and w > 5.4 and room > 1.5 and (bays or good or d > 8.5):
            kind = "semi"
        elif w > 5.35 and (bays > 0.5 or good) and room > 1.2 or good and bays > 0.5 and w > 4.9:
            kind = "tall"
        elif bays > 0.4:
            kind = "bay"
        elif w < 4.45 and whole < 9.5 and room < 1.2 or whole < 7.2:
            kind = "cottage"
        else:
            kind = "plain"
        large = w * d
        three = kind == "shop" and (street in {"Broadway", "The Broadway", "The Grove", "High Street"} or street == "Woodgrange Road" and w > 5) or kind == "semi" and w > 6.6 and d > 9.5 and seed % 3 == 0
        eaves = {"cottage": 4.7, "plain": 5.4, "bay": 5.7, "tall": 6.3, "semi": 6.6, "villa": 6.5, "shop": 6.0}[kind] + (seed % 4 - 1.5) * 0.12 + (3.0 if three else 0)
        brick = {"cottage": STOCK, "plain": STOCK, "shop": STOCK if seed % 4 else RED}.get(kind)
        if brick is None:  # grey and white bricks were common in the better streets; red came in about 1885
            brick = (PALE, STOCK, RED, STOCK, PALE)[seed % 5] if kind in ("villa", "semi", "tall") else (STOCK, STOCK, STOCK, PALE, STOCK, RED)[seed % 6]
        trim = kind in ("tall", "semi", "villa") or kind == "bay" and seed % 2 == 0
        for h in row:
            width = h["u"][1] - h["u"][0]
            own = "shop" if h["shop"] else kind
            if kind == "villa" and width < 7:
                own = "tall"
            h["kind"], h["eaves"], h["floors"], h["brick"], h["trim"] = own, round(eaves, 2), 3 if three else 2, brick, bool(trim)
            h["shop"] = own == "shop"
            tall_bay = own in ("semi", "tall", "villa") and (seed % 5 > 1 if not estate else seed % 3 == 0)
            h["bayFloors"] = 2 if tall_bay and h["bays"] else 1
            h["hip"] = [bool(own == "villa" or o and own == "semi") for o in h["open"]]
            if own == "villa" and len(h["bays"]) == 1 and h["bays"][0][1] - h["bays"][0][0] > 0.45 * width:
                # One projection across the front is the veranda on the plan: with it, a bay to each front room or none.
                a, z, d = h["bays"][0]
                h["bays"] = [[a, round(a + 0.3 * (z - a), 2), d], [round(z - 0.3 * (z - a), 2), z, d]] if seed % 3 else []
            h["gablet"] = bool(tall_bay and h["bays"] and own != "villa" and seed % 2)
            h["porch"] = "veranda" if estate and own == "villa" else "porch" if own in ("semi", "villa") or own == "tall" and seed % 2 else None
            wing = None
            if own == "villa" and width > 10.5:
                lie = h.pop("lie")
                side = int(np.argmax(lie)) if max(lie) - min(lie) > 0.5 else (0 if h["open"][0] and not h["open"][1] else 1)
                wing = [side, round(width * 0.3, 2)]
            h.pop("lie", None)
            h["wing"] = wing
            # The front garden or area, to the back of the pavement.
            h["forecourt"] = round(float(min(h["room"] - 0.15, 12)), 2) if h["room"] > 1.1 and not h["shop"] else 0
            # A house far back from any street, or a plain one with much ground before it, stands in a yard, not behind a garden hedge.
            if h["forecourt"] > 6 and (not h["name"] or h["street"] + h["v"][0] > 24 or own in ("plain", "cottage")):
                h["forecourt"] = 0
            for k in ("room",):
                h.pop(k)
