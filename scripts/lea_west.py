"""The ground on the London side of the Lea: its outline, its levels and the ground of its railways and docks.

Shared by build_lea_west.py, which draws it, and the layers that stand on it. Source: data/maps/lea-west-1893.txt.
"""
import json

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon, box, shape

from build_royal_docks import ROOT, level_of, polygons
from trace_south_streets import E0, N0
from yard_layer import old_channels, points, read

REGISTER = "data/maps/lea-west-1893.txt"
BOROUGH = "data/maps/west-ham-1911.geojson"
HEIGHTS = "data/maps/borough-ground-heights-1893.json"
TRACKS = ("data/maps/west-yard-tracks.json", "data/maps/blackwall-yard-tracks.json")
JOIN = 16  # metres over which it meets ground drawn before
BANK = 14  # metres back from the Lea and its canals over which the ground rises from the water's edge


def poly(t):
    """A hand-read outline; where it crosses itself both parts are kept."""
    g = shapely.make_valid(Polygon(points(t)))
    return shapely.union_all([p for p in shapely.get_parts(g) if p.geom_type in ("Polygon", "MultiPolygon")]).buffer(0)


def land_of(rows):
    """The region of the register, less West Ham: below Bromley the borough's edge is the middle of the creek, and its own bank is drawn already."""
    borough = shape(json.loads((ROOT / BOROUGH).read_text())["features"][0]["geometry"])
    borough = shapely.transform(borough, lambda q: np.column_stack([q[:, 0] - E0, N0 - q[:, 1]])).buffer(0)
    beside = shapely.union_all([poly(t) for (t,) in rows["beside"]])
    return shapely.union_all([poly(t) for (t,) in rows["region"]]).difference(beside).difference(borough.intersection(box(-1000, 900, 2000, 4000)))


def weighted(marks, xz, near=12, soft=900):
    d, k = cKDTree(marks[:, :2]).query(xz, min(near, len(marks)))
    if d.ndim == 1:
        d, k = d[:, None], k[:, None]
    w = 1 / (d**2 + soft)
    return (w * marks[k, 2]).sum(1) / w.sum(1)


class West:
    def __init__(self, inputs):
        inputs.paths += [REGISTER]
        self.rows = rows = read(REGISTER)
        river, thames = inputs.json("docs/data/river-system-1900.json"), inputs.json("docs/data/thames-barking.json")
        water = shapely.union_all([polygons(river["waterPolygons"]), polygons(river["tidalWaterPolygons"]), polygons(thames["waterPolygons"]), polygons(thames["remainingSystemTidalPolygons"]), old_channels(inputs),
                                   polygons(inputs.json("docs/data/river-network.json")["tide"]["polygons"]), polygons(inputs.json("docs/data/thames-ironworks.json")["waterPolygons"])])
        self.front = box(-1100, 2380, 330, 3000).union(box(330, 2464, 640, 3000))  # there the plan's own quays set the edge
        inputs.paths += [BOROUGH]
        region = land_of(rows)
        self.water = water
        self.keep = shapely.union_all([poly(t) for (t,) in rows["keep"] + rows["beside"]])
        land = region.difference(self.keep).difference(water.difference(self.front).buffer(0.2))
        land = shapely.union_all([g for g in shapely.get_parts(land.buffer(-0.8).buffer(0.8, join_style="mitre")) if g.area > 1500])
        self.envelope = land.intersection(region).buffer(0)
        self.basins = [(name, how, float(bed), poly(t).intersection(self.envelope)) for name, how, bed, t in rows["basin"]]
        self.land = self.envelope.difference(shapely.union_all([g for *_, g in self.basins]))
        shapely.prepare(self.land)
        self.unders = [(name, poly(t), float(depth)) for name, t, depth in rows["under"]]
        self.under = shapely.union_all([g for _, g, _ in self.unders])
        self.zones = [(name, kind, float(slope), poly(t)) for name, kind, slope, t in rows["zone"]]
        self.zones += [(name, "rail", float(slope), LineString(points(t)).buffer(float(half), cap_style="flat", join_style="mitre")) for name, slope, half, t in rows["corridor"]]
        self.lines = {name: LineString(points(t)) for name, _, _, t in rows["corridor"]}
        everywhere = np.array(inputs.json(HEIGHTS)["heights"])
        printed = np.column_stack([everywhere[:, :2], level_of(everywhere[:, 2])])
        own = np.array([[*points(at)[0], level_of(float(ft.strip("~")))] for at, ft in rows["mark"]])
        self.levelled = [z for z in self.zones if z[1] != "flat"]
        rail = shapely.union_all([g for _, _, _, g in self.levelled]).buffer(1.5)
        decks = shapely.union_all([LineString([points(a)[0], points(b)[0]]).buffer(float(w) / 2 + 4) for _, a, b, w, *_ in rows["bridge"]])
        self.ramps = [(np.array(points(a)[0]), np.array(points(b)[0]), float(w) / 2, level_of(float(ft))) for _, a, b, w, ft, kind in rows["bridge"] if kind == "road"]
        inside = lambda g, p: shapely.contains_xy(g, *p[:, :2].T)
        canal = shapely.dwithin(water.intersection(box(-2300, -1800, -1560, -300)), shapely.points(printed[:, :2]), 14)  # its towing path stands on banks that are not drawn
        self.natural_marks = np.concatenate([printed[~inside(rail, printed) & ~inside(decks, printed) & ~canal], own[~inside(rail, own)]])
        self.marks = {}
        for name, kind, _, g in self.levelled:
            m = own[inside(g.buffer(2), own)]
            if kind == "quay":
                m = np.concatenate([m, printed[inside(g, printed)]])
            if kind == "low":  # the marks on the bridge above are not its own
                m = m[~inside(shapely.union_all([z[3] for z in self.zones if z[1] == "rail"]), m)]
            if name in self.lines and len(m) > 1:  # nor those of a road beneath: off the climb by more than a storey
                s = np.argsort(shapely.line_locate_point(self.lines[name], shapely.points(m[:, :2])))
                m = m[s]
                y = m[:, 2]
                m = m[~np.r_[False, (y[1:-1] < np.minimum(y[:-2], y[2:]) - 2.5), False]]
            assert len(m), f"no level in {name}"
            self.marks[name] = m
        self.tracked = shapely.union_all([g for _, kind, _, g in self.zones if kind in ("rail", "low", "flat")])
        self.low = shapely.union_all([g for _, kind, _, g in self.zones if kind == "low"])
        edge = shapely.boundary(self.envelope)
        rim = shapely.get_coordinates(shapely.segmentize(edge, 8))
        self.wet_edge = shapely.intersection(edge, water.buffer(1.2))
        kept = shapely.dwithin(self.keep, shapely.points(rim), 1.5)
        self.seam = rim[kept]
        self.old = None  # set by the builder: the ground drawn before, at the seam

    def zone(self, name, xz):
        if name in self.lines:  # an even climb from mark to mark along the line
            m, line = self.marks[name], self.lines[name]
            s = shapely.line_locate_point(line, shapely.points(m[:, :2]))
            o = np.argsort(s)
            return np.interp(shapely.line_locate_point(line, shapely.points(np.asarray(xz, float).reshape(-1, 2))), s[o], m[o, 2])
        # A line that dives under another has its marks close together, and each counts only near by.
        return weighted(self.marks[name], xz, *((4, 150) if any(name == n and kind == "low" for n, kind, *_ in self.zones) else (8, 1500)))

    def railway(self, xz):
        """The level of the railway's own ground, over its bridges too; NaN away from it."""
        xz = np.asarray(xz, float).reshape(-1, 2)
        total, weight = np.zeros(len(xz)), np.zeros(len(xz))
        for name, kind, _, g in self.levelled:
            if kind != "rail":
                continue
            d = shapely.distance(g, shapely.points(xz))
            on = d < 10
            if on.any():
                w = np.clip(1 - d[on] / 10, 1e-3, 1) ** 2  # where two meet, one passes evenly into the other
                total[on] += w * self.zone(name, xz[on])
                weight[on] += w
        return np.where(weight > 0, total / np.maximum(weight, 1e-9), np.nan)

    def natural(self, xz):
        xz = np.asarray(xz, float).reshape(-1, 2)
        y = weighted(self.natural_marks, xz)
        if self.old is not None and len(self.seam):
            d, k = self.tie.query(xz, 6)
            w = 1 / (d**2 + 1e-4)
            t = np.clip(d[:, 0] / JOIN, 0, 1)
            y = y + (w * self.step[k]).sum(1) / w.sum(1) * (1 - t * t * (3 - 2 * t))
        # North of Bow Bridge the river and its canals lie between earth banks.
        north = np.flatnonzero(xz[:, 1] < 700)
        d = shapely.distance(self.wet_edge, shapely.points(xz[north]))
        t = np.clip(d / BANK, 0, 1)
        y[north] = np.minimum(y[north], 1.35 + (np.maximum(y[north], 1.35) - 1.35) * t)
        return y

    def climbing(self, xz, y):
        """The streets climb to their bridges on banks of earth."""
        for a, b, half, deck in self.ramps:
            u = (b - a) / np.hypot(*(b - a))
            t, n = (xz - a) @ u, np.abs((xz - a) @ np.array([-u[1], u[0]]))
            beyond = np.maximum(0, np.maximum(-t, t - np.hypot(*(b - a))))
            near = (beyond < 75) & (n < half + 12)
            y[near] = np.maximum(y[near], deck - 0.15 - beyond[near] / 18 - np.maximum(0, n[near] - half - 0.8) / 1.5)
        return y

    def set_old(self, level):
        self.old = level(self.seam)
        self.tie = cKDTree(self.seam)
        self.step = self.old - weighted(self.natural_marks, self.seam)

    def surface(self, xz):
        xz = np.asarray(xz, float).reshape(-1, 2)
        bare = self.climbing(xz, self.natural(xz))
        y, best, inner = bare.copy(), np.full(len(xz), np.inf), np.zeros(len(xz), bool)
        lo, hi = np.full(len(xz), -np.inf), np.full(len(xz), np.inf)
        rail = self.railway(xz)
        for name, kind, slope, g in self.levelled:
            d = shapely.distance(g, shapely.points(xz))
            near = np.flatnonzero(d < 24)
            if not len(near):
                continue
            f = self.zone(name, xz[near]) if kind != "rail" else np.where(np.isfinite(rail[near]), rail[near], self.zone(name, xz[near]))
            on = d[near] == 0
            y[near[on]], inner[near[on]] = f[on], True
            out = near[~on]
            lo[out], hi[out] = np.maximum(lo[out], f[~on] - d[out] / slope), np.minimum(hi[out], f[~on] + d[out] / slope)
        out = ~inner
        y[out] = np.where(lo[out] <= hi[out], np.clip(bare[out], lo[out], hi[out]), (lo[out] + hi[out]) / 2)
        road = shapely.contains_xy(self.under, *xz.T)
        y[road] = bare[road]
        beneath = road & shapely.contains_xy(self.low, *xz.T)
        y[beneath] = self.low_level(xz[beneath])
        return y

    def low_level(self, xz):
        """The level of the lines that pass under others."""
        xz = np.asarray(xz, float).reshape(-1, 2)
        y = np.full(len(xz), np.nan)
        for name, kind, _, g in self.levelled:
            if kind == "low":
                on = shapely.dwithin(g, shapely.points(xz), 1.6)
                y[on] = self.zone(name, xz[on])
        return y

    def tracks(self):
        return [t for path in TRACKS for t in json.loads((ROOT / path).read_text())["tracks"]]
