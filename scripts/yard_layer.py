"""What the river yards share: a hand-read register, the ground drawn up to a layer, and its quays, walls and buildings.

A yard is a separate layer over the drawn ground, like the Royal Docks (build_royal_docks.py). Each one starts from the
ground that the layers before it leave, and replaces it inside its own envelope. Used by build_thames_ironworks.py,
build_victoria_wharves.py and build_river_yards.py; build_south_transport.py lays the streets over the result.
"""
import json
import subprocess

import numpy as np
import shapely
from scipy.spatial import Delaunay
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

from build_royal_docks import E0, N0, OUT, ROOT, applied, cut_mesh, level_of, polygons, rings, sha, upward
from trace_south_streets import footprints

LEAST = 2.1  # quays stand at least half a metre above ordinary high water, 1.578
FOOT = -2.6  # foot of the quay walls, below low water
YARDS = ("thames-ironworks", "victoria-wharves", "silvertown-wharves", "thames-refinery", "silvertown-gasworks", "marsh-ditches", "lea-west")  # in the order the scene applies them
NONE = np.empty((0, 3, 3), "<f4")


def read(path):
    """A register, line by line: kind and its fields."""
    rows = {}
    for line in (ROOT / path).read_text().splitlines():
        line = line.split("#")[0].strip()
        if line:
            kind, *rest = [t.strip() for t in line.split("|")]
            rows.setdefault(kind, []).append(rest)
    return rows


points = lambda t: [[float(v) for v in q.split(",")] for q in t.split()]
pair = lambda t: [points(p)[0] for p in t]
largest = lambda g: max((q for q in shapely.get_parts(g) if q.geom_type == "Polygon"), key=lambda q: q.area, default=Polygon())
flat = lambda ring: np.round(shapely.get_coordinates(ring)[:-1], 3).tolist()


def sampler(soup):
    """The highest of some triangles at each point; -inf where there is none."""
    plan = soup[:, :, [0, 2]]
    soup = soup[np.abs(np.cross(plan[:, 1] - plan[:, 0], plan[:, 2] - plan[:, 0])) > 1e-4]
    tree = STRtree(shapely.polygons(soup[:, :, [0, 2]]))

    def level(xz):
        xz = np.asarray(xz, float).reshape(-1, 2)
        y = np.full(len(xz), -np.inf)
        n, t = tree.query(shapely.points(xz), predicate="intersects")
        if len(n):
            a = soup[t]
            plane = np.linalg.solve(np.stack([a[:, :, 0], a[:, :, 2], np.ones(a.shape[:2])], -1), a[:, :, 1, None])[..., 0]
            np.maximum.at(y, n, (plane * np.column_stack([xz[n], np.ones(len(n))])).sum(1))
        return y

    return level


class Inputs:
    """Files read from the project, remembered so that a check can tell when they change."""

    def __init__(self, *first):
        self.paths = list(first)

    def json(self, path):
        self.paths.append(path)
        return json.loads((ROOT / path).read_text())

    def raw(self, path, dtype="<f4"):
        self.paths.append(path)
        return np.fromfile(ROOT / path, dtype)

    def soup(self, name):
        return self.raw("docs/data/" + name).reshape(-1, 3, 3)

    def indexed(self, positions, indices):
        return self.raw("docs/data/" + positions).reshape(-1, 3)[self.raw("docs/data/" + indices, "<u4").reshape(-1, 3)]

    def hashes(self):
        return {p: sha(p) for p in dict.fromkeys(self.paths)}


def old_channels(inputs):
    """The old core's channels, the Lea above Bow Bridge among them. They are in the first ground plan and with the factories, and in no later river file."""
    rivers = inputs.json("docs/data/ground-plan.json")["rivers"] + inputs.json("docs/data/factory-buildings.json")["westContext"]["rivers"]
    return shapely.union_all([Polygon(p[0], p[1:]).buffer(0) for r in rivers for p in r["polygons"]])


def valley(x0, z0, x1, z1):
    """The finest ground of the river valley, as the page composes it. Where it alone is drawn (about Abbey Lane), layers must stand on it."""
    baked = ROOT / ".world-bake/network.f32"
    sources = [ROOT / "docs/data/river-network.f32", ROOT / "docs/data/river-system-1900.json", ROOT / "docs/data/main-landscape-1900.json"]
    if not baked.exists() or baked.stat().st_mtime < max(p.stat().st_mtime for p in sources):
        baked.parent.mkdir(exist_ok=True)
        subprocess.run(["node", str(ROOT / "scripts/bake_network_heights.mjs"), str(baked)], check=True, stdout=subprocess.DEVNULL)
    p = np.fromfile(baked, "<f4").reshape(-1, 3)
    near = (p[:, 0] > x0) & (p[:, 0] < x1) & (p[:, 2] > z0) & (p[:, 2] < z1)
    index = np.fromfile(ROOT / "docs/data/river-network.u32.bin", "<u4").reshape(-1, 3)
    soup = p[index[near[index].any(1)]].astype(float)
    # The old core's outer ground, a mesh of its own, lies between the river mesh and the regional ground.
    outer = np.fromfile(ROOT / "docs/data/terrain-1900.extension.f32", "<f4").reshape(-1, 3).astype(float)
    outer[:, 1] = np.fromfile(ROOT / "docs/data/main-landscape-1900.extension.f32", "<f4")
    outer = outer.reshape(-1, 3, 3)
    lo, hi = outer[:, :, [0, 2]].min(1), outer[:, :, [0, 2]].max(1)
    soup = np.concatenate([soup, outer[(hi[:, 0] > x0) & (lo[:, 0] < x1) & (hi[:, 1] > z0) & (lo[:, 1] < z1)]])
    return sampler(soup) if len(soup) else lambda xz: np.full(len(xz), -np.inf)


class Ground:
    """The ground as the scene draws it before a layer: triangle soups by source, in the scene's own order."""

    def __init__(self, inputs, yards, east=False):
        data = lambda n: inputs.json(f"docs/data/{n}.json")
        self.main, self.system = data("main-landscape-1900"), data("river-system-1900")
        self.thames, self.docks = data("thames-barking"), data("royal-docks")
        soup, thames, docks = inputs.soup, self.thames["groundCuts"], self.docks["groundCuts"]
        background = applied(soup(self.main["files"]["groundMesh"]), thames["background"], soup(thames["background"]["edgeFile"]))
        sp = inputs.raw("docs/data/" + self.system["positionFile"]).reshape(-1, 3).copy()
        sp[:, 1] = inputs.raw("docs/data/" + self.main["files"]["system"])
        self.parts = {
            "background": applied(background, docks["background"], soup(docks["background"]["edgeFile"])),
            "thames": applied(inputs.indexed(self.thames["positionFile"], self.thames["indexFile"]), docks["thames"], NONE),
            "system": applied(sp[inputs.raw("docs/data/" + self.system["indexFile"], "<u4").reshape(-1, 3)], thames["system"], NONE),
            "seam": soup(thames["system"]["edgeFile"]),
            "dockshore": soup(docks["thames"]["edgeFile"])}
        self.surfaces = [inputs.indexed(self.docks["positionFile"], self.docks["indexFile"])]
        self.yards = [data(n) for n in yards]
        self.removed = thames["system"]["removedTriangles"]
        works = [data("stratford-works")] if east and east != "borough" else []  # the railway's own ground at Stratford (build_stratford_works.py)
        for yard in [*self.yards, *works]:
            for name, cut in yard["groundCuts"].items():
                edges = soup(cut["edgeFile"])
                kept = applied(self.parts[name], cut, edges if name in ("background", "seam", "dockshore") else NONE)
                self.parts[name] = kept
                if name in ("thames", "system"):
                    self.surfaces.append(edges)
            system = yard["groundCuts"]["system"]
            self.removed += system["removedTriangles"] - system.get("removedCopings", 0)
            self.surfaces += [inputs.indexed(s["positionFile"], s["indexFile"]) for s in yard["surfaces"].values()]
        if east:  # the ground the borough railways laid over the plain, north-east of Plaistow (build_borough_railways.py)
            s = data("borough-railways")["surfaces"]["ground"]
            self.surfaces.append(inputs.indexed(s["positionFile"], s["indexFile"]))
        self.last = self.yards[-1] if self.yards else self.docks

    def everything(self):
        return np.concatenate([*self.parts.values(), *self.surfaces]).astype(float)

    def level(self, area):
        """The highest drawn ground at each point, near an area."""
        old = self.everything()
        x0, z0, x1, z1 = area.buffer(3).bounds
        lo, hi = old[:, :, [0, 2]].min(1), old[:, :, [0, 2]].max(1)
        old = old[(hi[:, 0] >= x0) & (lo[:, 0] <= x1) & (hi[:, 1] >= z0) & (lo[:, 1] <= z1)]
        plan = old[:, :, [0, 2]]
        old = old[np.abs(np.cross(plan[:, 1] - plan[:, 0], plan[:, 2] - plan[:, 0])) > 1e-4]
        tree = STRtree(shapely.polygons(old[:, :, [0, 2]]))

        spare = None

        def level(xz):
            nonlocal spare
            y = np.full(len(xz), -np.inf)
            n, t = tree.query(shapely.points(xz), predicate="intersects")
            if len(n):
                a = old[t]
                plane = np.linalg.solve(np.stack([a[:, :, 0], a[:, :, 2], np.ones(a.shape[:2])], -1), a[:, :, 1, None])[..., 0]
                np.maximum.at(y, n, (plane * np.column_stack([np.asarray(xz, float)[n], np.ones(len(n))])).sum(1))
            lost = ~np.isfinite(y)
            if lost.any():
                spare = spare or valley(x0, z0, x1, z1)
                y[lost] = np.maximum(spare(np.asarray(xz, float)[lost]), -0.1)
            return y

        return level

    def cut(self, name, envelope, sources):
        """Take an envelope out of the ground; returns the record the scene needs to do the same."""
        cuts = {k: cut_mesh(k, self.parts[k], envelope, name) for k in sources}
        first = self.system["bankSections"]["materialGroups"][0]
        earth = first["count"] // 3 - self.removed  # the triangles after these are the copings of the river walls, another material
        copings = sum(max(0, s + n - max(s, earth)) for s, n in cuts["system"]["dropTriangleRanges"])
        if copings:
            cuts["system"]["removedCopings"] = copings
        return cuts

    def planes(self, envelope):
        return {k: rings(polygons(self.last[k]).difference(envelope)) for k in ("replacementBaseGround", "replacementRegionalGround", "regionalWaterGround")}


def between(marks, least=LEAST, soft=60):
    """A level between the printed heights, each counting by how near it is."""
    marks = np.array([[*points(at)[0], level_of(float(feet))] for at, feet in marks])

    def level(xz):
        xz = np.asarray(xz, float).reshape(-1, 2)
        w = 1 / (np.hypot(xz[:, None, 0] - marks[:, 0], xz[:, None, 1] - marks[:, 1]) ** 2 + soft)
        y = (w * marks[:, 2]).sum(1) / w.sum(1)
        return y if least is None else np.maximum(y, least)

    return level


def mesh(name, stem, area, level, step):
    nodes = [shapely.get_coordinates(shapely.segmentize(shapely.simplify(area, 0.02), step))]
    a0, b0, a1, b1 = area.bounds
    grid = np.stack(np.meshgrid(np.arange(a0, a1, step), np.arange(b0, b1, step)), -1).reshape(-1, 2)
    shapely.prepare(area)
    nodes.append(grid[shapely.contains_xy(area.buffer(-step * 0.3), grid[:, 0], grid[:, 1])])
    nodes = np.unique(np.round(np.concatenate(nodes), 3), axis=0)
    faces = shapely.polygons(nodes[Delaunay(nodes).simplices])
    xz = []
    for p in shapely.get_parts(shapely.intersection(faces[shapely.intersects(faces, area)], area)):
        for q in shapely.get_parts(p):
            if q.geom_type == "Polygon" and q.area > 1e-3:
                xz += [upward(t.exterior.coords) for t in shapely.get_parts(shapely.constrained_delaunay_triangles(q))]
    vertex, index = np.unique(np.round(np.concatenate(xz), 3), axis=0, return_inverse=True)
    index = index.reshape(-1, 3)
    c = vertex.astype("<f4")[index].astype(float)
    a, b = c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]
    index = index[a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] < -2e-3]
    np.column_stack([vertex[:, 0], level(vertex), vertex[:, 1]]).astype("<f4").tofile(OUT / f"{name}.{stem}.f32")
    index.ravel().astype("<u4").tofile(OUT / f"{name}.{stem}.u32.bin")
    return {"positionFile": f"{name}.{stem}.f32", "indexFile": f"{name}.{stem}.u32.bin", "vertices": len(vertex), "triangles": len(index)}


def walls(yards, bed, shelving, drawn, level, below):
    """Quays down to below low water, and retaining walls down to the old ground on the landward side."""
    out, wet = [], bed.buffer(0.4)
    for p in shapely.get_parts(yards):
        for r in [p.exterior, *p.interiors]:
            c = shapely.get_coordinates(shapely.segmentize(r, 12))
            middle, top, base = shapely.points((c[1:] + c[:-1]) / 2), level(c), below(c)
            quay, slope = shapely.distance(middle, wet) < 0.3, shapely.distance(middle, shelving) < 0.3
            for i in np.flatnonzero(~slope):
                foot = FOOT if quay[i] or shapely.distance(middle[i], drawn) < 1 else round(float(min(base[i], base[i + 1])) - 0.4, 3)
                out.append([*np.round(c[i], 3).tolist(), round(float(top[i]), 3), *np.round(c[i + 1], 3).tolist(), round(float(top[i + 1]), 3), foot, int(foot == FOOT)])
    return out


def buildings(name, register, land, pits, level):
    """Each building of the register, the first keeping its whole outline; returns them with their options."""
    wanted = {tuple(points(t[-1][3:])[0]) for t in register["building"] if t[-1].startswith("os ")}
    found = {}
    if wanted:
        mapped = [g for g in footprints() if g.area > 12]
        order = sorted(wanted)
        for n, i in sorted(STRtree(mapped).query(shapely.points(order), predicate="dwithin", distance=1.5).T.tolist(), reverse=True):
            found[order[n]] = mapped[i]  # the first in the source wins
    assert not wanted - found.keys(), f"no mapped building at {wanted - found.keys()}"
    taken, out = Polygon(), []
    for n, (site, title, storeys, height, material, bays, options, outline) in enumerate(register["building"]):
        g = found[tuple(points(outline[3:])[0])] if outline.startswith("os ") else Polygon(points(outline)).buffer(0)
        whole = g.area
        g = largest(shapely.simplify(g, 0.25).difference(taken.buffer(0.02, join_style="mitre")).difference(pits).buffer(-0.15, join_style="mitre").buffer(0.15, join_style="mitre"))
        assert g.area > 0.7 * whole, (title, n, g.area / whole, outline[:160])
        assert land[site].buffer(0.6).contains(g), (title, outline, g.difference(land[site]).area)
        g = largest(g.intersection(land[site]))
        taken = taken.union(g)
        flags = dict((o.split("=") + [True])[:2] for o in options.split() if o != "-")
        ring = shapely.get_coordinates(g.exterior)[:-1]
        if "ridge" in flags:
            dx, dz = points(flags["ridge"])[0]
        else:
            frame = shapely.get_coordinates(shapely.minimum_rotated_rectangle(g))
            dx, dz = max((frame[1] - frame[0], frame[2] - frame[1]), key=lambda d: np.hypot(*d))
        turn = float(np.arctan2(dz, dx))
        centre = np.array([g.centroid.x, g.centroid.y])
        rel = ring - centre
        u, v = rel @ [np.cos(turn), np.sin(turn)], rel @ [-np.sin(turn), np.cos(turn)]
        span, levels = float(v.max() - v.min()) / int(bays), level(ring)
        b = {"id": f"{name}-{n}", "name": title, "bank": site, "siteId": name, "footprint": np.round(ring, 3).tolist(), "x": round(float(centre[0]), 3), "z": round(float(centre[1]), 3),
             "rotation": round(float(np.degrees(turn)), 4), "localBounds": [[float(u.min()), float(v.min())], [float(u.max()), float(v.max())]],
             "height": float(height), "storeys": int(storeys) if float(height) < 10 or int(storeys) > 1 else 2, "roof": "gable", "roofBays": int(bays), "roofAxis": "x",
             "roofRise": round(min(4.2, span * 0.24), 2), "roofMaterial": "iron" if "iron" in flags else "slate", "material": material,
             "landscapeLift": round(float(levels.min()) - 0.3, 3), "baseHeight": round(float(levels.max() - levels.min()) + 0.42, 3)}
        if g.interiors:
            b["renderPolygons"] = [{"outer": b["footprint"], "holes": [np.round(shapely.get_coordinates(r)[:-1], 3).tolist() for r in g.interiors]}]
        if "glass" in flags:
            b["roofGlazing"] = True
        if "pale" in flags:
            b["finish"] = "pale"
        if "flat" in flags:
            b.update(roofRise=0.05, tankRoof=True)
        if "open" in flags:
            b.update(openGroundStoreyHeight=float(flags["open"]), openGroundPostSpacing=6)
        out.append((b, flags))
    return out


def chimneys(name, register, ground_at):
    out = []
    for n, (title, height, at, *section) in enumerate(register["chimney"]):
        (x, z), h = points(at)[0], float(height)
        out.append({"id": f"{name}-chimney-{n}", "kind": "chimney", "name": title, "siteId": name, "x": x, "z": z, "height": h, "radius": round(0.55 + h * 0.03, 2),
                    "section": section[0] if section else "square" if h < 20 else "round", "landscapeLift": ground_at(x, z)})
    return out


def rails(register, yards, pits, level):
    out = []
    for (line,) in register["rail"]:
        for piece in shapely.get_parts(LineString(points(line)).intersection(yards.buffer(-0.8)).difference(pits)):
            if piece.geom_type == "LineString" and piece.length > 3:
                c = shapely.get_coordinates(shapely.segmentize(piece, 5))
                out.append(np.round(np.column_stack([c, level(c)]), 2).tolist())
    return out


def common(ground, inputs):
    return {"schemaVersion": 1, "epoch": "1900", "origin": {"easting": E0, "northing": N0}, "crs": "EPSG:27700", "axes": "x east; z south; metres relative to origin",
            "verticalReference": ground.thames["verticalReference"], "inputHashes": inputs.hashes()}


def write(name, result):
    (OUT / f"{name}.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")


def check(name):
    """The checks every yard passes; returns its data."""
    d = json.loads((OUT / f"{name}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(path) == digest, f"{path} changed: rebuild {name}"
    area = 0
    for s in d["surfaces"].values():
        p = np.fromfile(OUT / s["positionFile"], "<f4").reshape(-1, 3)
        t = p[np.fromfile(OUT / s["indexFile"], "<u4").reshape(-1, 3)].astype(float)
        assert np.isfinite(p).all() and p[:, 1].min() > -4.5 and p[:, 1].max() < 5
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1]
        assert (n > 0).all(), "ground must face up"
        area += n.sum() / 2
    pits = sum(Polygon(k["rings"][0]).area for k in d.get("dryDocks", []))
    assert abs(area + pits - polygons(d["envelope"]).area) < 150, "holes in the ground"
    yards = polygons(d["yards"])
    shapes = [Polygon(b["footprint"], b.get("renderPolygons", [{"holes": []}])[0]["holes"]) for b in d["buildings"]]
    tree = STRtree(shapes)
    for i, j in tree.query(shapes, predicate="intersects").T if shapes else ():
        assert i >= j or shapes[i].intersection(shapes[j]).area < 0.5, (d["buildings"][i]["name"], d["buildings"][j]["name"])
    assert all(yards.buffer(0.1).contains(g) for g in shapes)
    return d
