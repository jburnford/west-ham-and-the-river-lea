"""The water held above the tide: a level for each stretch between the locks, and its surface out to the banks.

Read from data/maps/water-levels-1893.txt. The drawn waterways are parted at the gates; each part is raised to its level and
spread over the ground that lies under it, no farther than REACH from the mapped water. What is known and what is estimated:
scenes/lea-locks/SOURCES.md. The ground is read from the last bake; the tide flood starts from these levels.
"""
import argparse
import json

import numpy as np
import shapely
from scipy.ndimage import distance_transform_edt, label
from shapely.geometry import LineString, Point, Polygon

from build_royal_docks import OUT, ROOT, sha
from yard_layer import Inputs, points, read, sampler

NAME, REGISTER = "water-levels", "data/maps/water-levels-1893.txt"
SCENE = ROOT / ".world-bake/full"
STEP, REACH, NEAR_GATE, BLOCK = 0.5, 7.0, 9.0, 200
HEADS = {"hackney": "old-ford", "hertford": "bottom"}  # locks whose walls stand well above the land
FREE = 0.6  # the banks stand this far above the water

poly = lambda p: Polygon(p[0], p[1:]).buffer(0)
rings = lambda g: [[np.round(shapely.get_coordinates(r), 2).tolist() for r in (q.exterior, *q.interiors)] for q in shapely.get_parts(g) if q.geom_type == "Polygon" and q.area > 0.5]


def waterways(inputs):
    """Every still stretch, and the tidal water of the old core, as the page draws them."""
    system, net = inputs.json("docs/data/river-system-1900.json"), inputs.json("docs/data/river-network.json")
    core = inputs.json("docs/data/ground-plan.json")["rivers"] + inputs.json("docs/data/factory-buildings.json")["westContext"]["rivers"]
    held = {*net["retainedWaterChannelIds"], *net["aboveTidalLimitChannelIds"]}
    still = [poly(p) for r in core if r["id"] in held for p in r["polygons"]] + [poly(p) for p in system["waterPolygons"]]
    still += [poly(p) for c in net["reviewedConnections"]["connections"] if not c.get("tidalDisplay") and c["id"] != "bow-locks" for p in c["polygons"]]
    return shapely.union_all(still), shapely.union_all([poly(p) for p in net["tide"]["polygons"]])


class Drawn:
    """The land of the finished world (.world-bake/full, from the last bake), whichever layer drew it."""

    def __init__(self, area):
        x0, z0, x1, z1 = area.bounds
        kinds = {"Uint32Array": "<u4", "Uint16Array": "<u2"}
        scene, soups = json.loads((SCENE / "scene.json").read_text()), []
        for r in scene["records"]:
            if r["instances"] or r["name"].startswith(("Provisional regional", "Canal banks")) or scene["materials"][r["material"]]["shared"] != "land":
                continue
            p = np.fromfile(SCENE / f"m{r['i']}.position", "<f4").reshape(-1, 3).astype(float)
            m = np.array(r["matrix"], float).reshape(4, 4).T
            p = p @ m[:3, :3].T + m[:3, 3]
            i = np.fromfile(SCENE / f"m{r['i']}.index", kinds[r["index"]["type"]]).astype(int) if r.get("index") else np.arange(len(p))
            if r.get("range") and r.get("index"):
                i = i[r["range"][0] : r["range"][0] + r["range"][1]]
            t = p[i.reshape(-1, 3)]
            lo, hi = t[:, :, [0, 2]].min(1), t[:, :, [0, 2]].max(1)
            soups.append(t[(hi[:, 0] > x0) & (lo[:, 0] < x1) & (hi[:, 1] > z0) & (lo[:, 1] < z1)].astype("<f4"))
        self.soup = np.concatenate(soups)
        self.lo, self.hi, self.cache = self.soup[:, :, [0, 2]].min(1), self.soup[:, :, [0, 2]].max(1), {}

    def __call__(self, xz):
        xz = np.asarray(xz, float)
        y, block = np.full(len(xz), -np.inf), np.floor(xz / 250).astype(int)
        for key in np.unique(block, axis=0):
            k, at = tuple(key), (block == key).all(1)
            if k not in self.cache:
                a, b = key * 250 - 1, key * 250 + 251
                near = (self.hi > a).all(1) & (self.lo < b).all(1)
                self.cache[k] = sampler(self.soup[near].astype(float)) if near.any() else None
            if self.cache[k]:
                y[at] = self.cache[k](xz[at])
        return y


def spread(water, level, ground, gates):
    """The water out to its banks. Where no bank within reach holds it, it stays at the mapped line."""
    parts, (x0, z0, x1, z1) = [], water.bounds
    pad = REACH + 9
    for bx in np.arange(x0 - 10, x1 + 10, BLOCK):
        for bz in np.arange(z0 - 10, z1 + 10, BLOCK):
            here = water.intersection(shapely.box(bx - pad, bz - pad, bx + BLOCK + pad, bz + BLOCK + pad))
            if here.is_empty:
                continue
            X, Z = np.meshgrid(np.arange(bx - pad, bx + BLOCK + pad, STEP) + STEP / 2, np.arange(bz - pad, bz + BLOCK + pad, STEP) + STEP / 2)
            shapely.prepare(here)
            wet = shapely.contains_xy(here, X, Z)
            if not wet.any():
                continue
            far = distance_transform_edt(~wet) * STEP
            ring = (far > 0) & (far <= REACH)
            ring &= ~shapely.contains_xy(gates, X, Z)  # beside a gate the lock walls hold the water at the mapped line
            y = np.full(X.shape, np.inf)
            y[ring] = ground(np.column_stack([X[ring], Z[ring]]))
            under = ring & (y < level)
            joined, _ = label(wet | under)
            under &= np.isin(joined, np.unique(joined[wet]))
            loose = under & (far > REACH - 2 * STEP)
            if loose.any():
                under &= (distance_transform_edt(~loose) * STEP > REACH + 1) | (far <= STEP)
            cells = under & (X >= bx) & (X < bx + BLOCK) & (Z >= bz) & (Z < bz + BLOCK)
            if cells.any():
                parts.append(shapely.union_all(shapely.box(X[cells] - 0.4, Z[cells] - 0.4, X[cells] + 0.4, Z[cells] + 0.4)))
    return shapely.union_all([water, *parts]).buffer(1).buffer(-1).simplify(0.25).buffer(0)


def bank(at, out, crest, top, ground):
    """Where the back of a bank, one in one and a half behind a level top, meets the ground."""
    steps = np.arange(0.5, 11, 0.5)
    y = np.stack([ground(at + out * d) for d in steps], 1)
    y[~np.isfinite(y)] = -0.1
    fall = crest - np.maximum(steps - top, 0) / 1.5
    meets = (y >= fall) & (steps >= top)
    k = np.where(meets.any(1), meets.argmax(1), len(steps) - 1)
    n = np.arange(len(at))
    foot = np.minimum(y[n, k], fall[k]) - 0.15
    return y, [[*np.round(at[i], 2).tolist(), *np.round(out[i], 3).tolist(), round(float(steps[k[i]]), 2), round(float(foot[i]), 2)] for i in n]


def banks(surface, level, ground, clear):
    """Canal walls with an earth bank behind, along every edge where the drawn ground is lower than the water needs."""
    runs, crest = [], level + FREE
    for q in shapely.get_parts(surface):
        if q.geom_type != "Polygon" or q.area < 30:
            continue
        for r in (q.exterior, *q.interiors):
            n = max(8, int(r.length / 2.5))
            at = np.array([r.interpolate(i / n, normalized=True).coords[0] for i in range(n)])
            way = np.roll(at, -1, 0) - np.roll(at, 1, 0)
            way /= np.maximum(np.hypot(*way.T), 1e-6)[:, None]
            out = np.column_stack([way[:, 1], -way[:, 0]])
            flip = shapely.contains_xy(q, *(at + out * 0.6).T)
            out[flip] *= -1
            y, rows = bank(at, out, crest, 1, ground)
            need = (y[:, :6].max(1) < level + 0.3) & ~shapely.contains_xy(clear, *at.T)
            # close short gaps, and drop single points
            need |= np.roll(need, 1) & np.roll(need, -1)
            need &= np.roll(need, 1) | np.roll(need, -1)
            if need.all():
                runs.append(rows + rows[:1])
                continue
            start = int(np.argmin(need))
            run = []
            for i in [(start + j) % n for j in range(n + 1)]:
                if need[i]:
                    run.append(rows[i])
                elif run:
                    runs.append(run)
                    run = []
    return [{"crest": round(crest, 2), "top": 1, "wall": True, "rows": r} for r in runs if len(r) > 1]


def lock_banks(lock, ground):
    """The made ground beside a lock that stands above the land about it, behind the lock's own walls."""
    made = []
    for w in lock["walls"]:
        line = LineString(w["line"])
        n = int(line.length / 2.5) + 2
        at = np.array([line.interpolate(i / (n - 1), normalized=True).coords[0] for i in range(n)])
        way = np.gradient(at, axis=0)
        way /= np.hypot(*way.T)[:, None]
        out = np.column_stack([way[:, 1], -way[:, 0]])  # away from the chamber
        rows = bank(at + out * w["width"], out, lock["coping"] - 0.06, 3, ground)[1]
        made.append({"crest": round(lock["coping"] - 0.06, 2), "top": 3, "wall": False, "rows": rows})
    return made


def build():
    inputs, reg = Inputs(REGISTER), read(REGISTER)
    still, tide = waterways(inputs)
    cuts = shapely.union_all([LineString(points(r[0])) for r in reg["cut"]])
    knife = cuts.buffer(0.1, cap_style="round")
    parts = list(shapely.get_parts(still.buffer(0.1).difference(knife))) + list(shapely.get_parts(tide.difference(knife)))
    everything = shapely.union_all(parts)
    locks = {l["id"]: l for l in inputs.json("docs/data/lea-locks.json")["locks"]}
    ground = Drawn(everything.buffer(20))
    pounds, tidal = [], tide
    for key, name, level, seeds, basis in reg["pound"]:
        level, mine = float(level), []
        for p in points(seeds):
            hit = [q for q in parts if q.distance(Point(p)) < 25]
            assert hit, f"{key}: no water at {p}"
            mine.append(min(hit, key=lambda q: q.distance(Point(p))))
        water = shapely.union_all(mine)
        if tide.intersection(water).area > 50:
            tidal = tidal.difference(water.buffer(0.2))
        surface = spread(water, level, ground, cuts.buffer(NEAR_GATE))
        clear = shapely.union_all([cuts.buffer(NEAR_GATE), everything.difference(water.buffer(1)).buffer(6)])
        walls = banks(surface, level, ground, clear)
        print(f"{name}: {level} m, {water.area:.0f} m2 mapped {np.round(water.bounds).astype(int).tolist()}, {surface.area:.0f} m2 drawn, {sum(len(w['rows']) - 1 for w in walls) * 2.5:.0f} m of bank in {len(walls)} runs")
        walls += lock_banks(locks[HEADS[key]], ground) if key in HEADS else []
        pounds.append({"id": key, "name": name, "level": level, "basis": basis, "polygons": rings(surface), "banks": walls})
    result = {"inputHashes": inputs.hashes(), "pounds": pounds, "tidePolygons": rings(tidal),
              "limitations": ["Every level is an estimate: no survey of the water above the locks has been found.",
                              "The old River Lea and the upper Waterworks River took the tide but are drawn at one still level."]}
    (OUT / f"{NAME}.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")


def check():
    d = json.loads((OUT / f"{NAME}.json").read_text())
    for path, digest in d["inputHashes"].items():
        assert sha(ROOT / path) == digest, f"{path} changed: run build_water_levels.py"
    print("water levels ok:", {p["id"]: p["level"] for p in d["pounds"]})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    check() if parser.parse_args().check else build()
