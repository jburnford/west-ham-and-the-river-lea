"""The Great Eastern Railway's ground at Stratford and Temple Mills: its outline and its levels.

Shared by build_borough_railways.py, which shapes the ground beside it, and build_stratford_works.py, which draws it.
Source: data/maps/stratford-yards-1893.txt.
"""
import numpy as np
import shapely
from shapely.geometry import LineString, Polygon

import trace_north_streets  # noqa: F401  (sets the area the mapped buildings are read for)
from yard_layer import buildings, level_of, points, read

REGISTER = "data/maps/stratford-yards-1893.txt"
TRACKS = "data/maps/stratford-yard-tracks.json"
BED = 0.55  # scene level of the pass under the main line: estimate, for about 13 feet of headroom
RISE = 48  # metres along for each metre up out of it
WALL = 6  # its sides, metres up for each metre out


class Yard:
    def __init__(self):
        self.rows = read(REGISTER)
        poly = lambda t: Polygon(points(t)).buffer(0)
        self.land = shapely.union_all([poly(t) for _, t in self.rows["land"]]).buffer(1.5, join_style="mitre").buffer(-1.5, join_style="mitre")
        self.land = shapely.union_all([Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > 150]) for p in shapely.get_parts(self.land) if p.area > 400])
        self.land = self.land.difference(shapely.union_all([poly(t) for (t,) in self.rows["hole"]]))
        self.marks = np.array([[*points(at)[0], level_of(float(ft.split()[0]))] for at, ft in self.rows["mark"]])
        self.lows = [(np.array(points(at)[0]), poly(t)) for _, at, t in self.rows["low"]]
        self.passage = poly(self.rows["passage"][0][0])
        self.subways = []  # streets through the bank: name, corners (one mouth, then the other), level of the road
        for name, way, width, feet in self.rows.get("subway", []):
            a, b = np.array(points(way), float)
            inside = shapely.get_coordinates(max(shapely.get_parts(LineString([a, b]).intersection(self.land)), key=lambda g: g.length))
            a, b = inside[0], inside[-1]
            u = (b - a) / np.hypot(*(b - a))
            n = np.array([-u[1], u[0]]) * float(width) / 2
            a, b = a - u * 1.5, b + u * 1.5
            self.subways.append((name, np.array([a - n, a + n, b + n, b - n]), level_of(float(feet))))
        self.seams = []
        for at, y in self.rows.get("seam", []):
            p = np.array(points(at))
            self.seams.append((p[0], float(y) - float(self.level(p)[0])))
        shapely.prepare(self.land)

    def level(self, xz):
        """The general level, evened out between the printed heights."""
        xz = np.asarray(xz, float).reshape(-1, 2)
        out = np.empty(len(xz))
        for i in range(0, len(xz), 20000):
            p = xz[i:i + 20000]
            w = 1 / (((p[:, None] - self.marks[:, :2]) ** 2).sum(2) + 1100) ** 1.5
            y = (w * self.marks[:, 2]).sum(1) / w.sum(1)
            for at, d in getattr(self, "seams", []):
                y += d * np.exp(-((p - at) ** 2).sum(1) / 90**2)
            out[i:i + 20000] = y
        return out

    def sunk(self, xz, wall=WALL):
        """The level towards the pass, or +inf away from it."""
        xz = np.asarray(xz, float).reshape(-1, 2)
        y = np.full(len(xz), np.inf)
        for mouth, ground in self.lows:
            r = np.hypot(*(xz - mouth).T)
            y = np.minimum(y, BED + np.maximum(0, r - 14) / RISE + shapely.distance(ground, shapely.points(xz)) * wall)
        return y

    def surface(self, xz):
        xz = np.asarray(xz, float).reshape(-1, 2)
        over = shapely.contains_xy(self.passage, *xz.T)  # on the deck of the bridge
        return np.where(over, self.level(xz), np.minimum(self.level(xz), self.sunk(xz)))

    def ranges(self):
        """The buildings, each with its outline, with their options and the register they came from."""
        rows = self.rows
        register = {"building": list(rows["building"]), "chimney": [[n, h, at, sec] for n, h, at, sec in rows["chimney"]]}
        register["building"] += [["works", n, 1, h, "brick", bays, "shed", o] for n, h, bays, o in ([r[0], r[1], r[2], r[3]] for r in rows["shed"])]
        options = [set(o.split()) for *_, o, _ in register["building"]]
        register["building"] = [[*r[:6], "glass" if "glass" in r[6] else "-", r[7]] for r in register["building"]]
        return buildings("stratford-works", register, {"works": self.land.buffer(25)}, Polygon(), lambda p: self.surface(p) + 0.02), options, register

    def site(self, shapes=None):
        """The railway's ground with the plots of its buildings at the edge; holes no wider than a path are filled."""
        shapes = shapes or [Polygon(b["footprint"]) for b, _ in self.ranges()[0]]
        land = shapely.union_all([self.land, *[g.buffer(1.2, join_style="mitre") for g in shapes]]).buffer(0)
        land = max(shapely.get_parts(land), key=lambda g: g.area)
        return Polygon(land.exterior, [r for r in land.interiors if Polygon(r).buffer(-2).area > 60])
