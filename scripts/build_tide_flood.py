"""A tide flood over the drawn ground, 1875, 1897, 1904 or 1928: docs/data/tide-flood-<year>.{json,bin.gz}.

1. The ground, banks and water of the finished baked scene (.world-bake/full, from scripts/bake_world.sh) become a 2.5 m height map.
2. River walls close every gap in the drawn banks. scenes/flood-1897.json gives their height, and the reaches the sources say were overtopped.
3. A tide with a storm surge runs up the Thames and the Lea and over the low walls: local-inertial shallow water (Bates and others, 2010) on 10 m cells.
4. The water surface every ten minutes (or "minutes" in the plan) is packed in bytes for docs/world/flood-water.js.

Run after the bake, in about two minutes: python3 scripts/build_tide_flood.py 1897
scenes/flood-1928.json is the same ground and walls ("like") with that night's water. WORLD_BAKE and FLOOD_OUT name other folders for the scene and the result.
"""
import gzip
import json
import os
import sys
import time
import warnings
from pathlib import Path as File

import numba
import numpy as np
import shapely
from matplotlib.path import Path as Ring
from numba import njit, prange
from scipy.ndimage import binary_dilation, distance_transform_edt

from yard_layer import points as marks, read

warnings.filterwarnings("ignore", "Mean of empty slice|All-NaN")
numba.set_num_threads(min(10, max(1, len(os.sched_getaffinity(0)) - 2)))
ROOT = File(__file__).resolve().parents[1]
SCENE = File(os.environ.get("WORLD_BAKE", ROOT / ".world-bake")) / "full"
OUT = File(os.environ.get("FLOOD_OUT", ROOT / "docs/data"))
YEAR = sys.argv[1]
NAME = f"tide-flood-{YEAR}"
PLAN = json.loads((ROOT / f"scenes/flood-{YEAR}.json").read_text())
if "like" in PLAN:
    PLAN = {**json.loads((ROOT / "scenes" / PLAN["like"]).read_text()), **PLAN}
STEP, CELL = 2.5, 10.0
K = int(CELL / STEP)
X0, Z0, X1, Z1 = PLAN["area"]
W, H = int((X1 - X0) / CELL), int((Z1 - Z0) / CELL)
ODN = 1.83544  # metres to add to a scene height
TYPES = {"Uint32Array": "<u4", "Uint16Array": "<u2"}
BASE, UNIT = -1.0, 0.025  # packed bytes: metres ODN


@njit(cache=True)
def fill(grid, p, index, x0, z0, s):
    """Keep the highest surface at each sample."""
    h, w = grid.shape
    for t in range(0, len(index), 3):
        a, b, c = p[index[t]], p[index[t + 1]], p[index[t + 2]]
        i0 = max(0, int(np.ceil((min(a[0], b[0], c[0]) - x0) / s - 0.5)))
        i1 = min(w - 1, int(np.floor((max(a[0], b[0], c[0]) - x0) / s - 0.5)))
        j0 = max(0, int(np.ceil((min(a[2], b[2], c[2]) - z0) / s - 0.5)))
        j1 = min(h - 1, int(np.floor((max(a[2], b[2], c[2]) - z0) / s - 0.5)))
        den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
        if i1 < i0 or j1 < j0 or abs(den) < 1e-9:
            continue
        for j in range(j0, j1 + 1):
            z = z0 + (j + 0.5) * s
            for i in range(i0, i1 + 1):
                x = x0 + (i + 0.5) * s
                u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / den
                v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / den
                if u >= -1e-6 and v >= -1e-6 and u + v <= 1 + 1e-6:
                    grid[j, i] = max(grid[j, i], u * a[1] + v * b[1] + (1 - u - v) * c[1])


def drawn():
    """Highest drawn ground and water at every sample, metres ODN (below -90 where nothing is drawn), and where the ground is a works yard."""
    scene = json.loads((SCENE / "scene.json").read_text())
    ground, water, yards = (np.full((H * K, W * K), -99.0, np.float32) for _ in range(3))
    for r in scene["records"]:
        m = scene["materials"][r["material"]]
        wet = m["shared"] in ("water", "tidalWater")
        bank = m["flags"].get("surface") == "grass" and r["layer"] in ("infrastructure", "sewer", "south-transport", "lea-west")
        # The yards of the riverside works stand on made ground, drawn over the river of the main map. The Stratford Market cutting is a hole in it.
        yard = "— yards" in r["name"] or "— made ground" in r["name"] or r["name"].endswith("cutting — floor")
        if r["instances"] or r["name"].startswith("Provisional regional") or not (wet or bank or yard or m["shared"] == "land"):
            continue
        p = np.fromfile(SCENE / f"m{r['i']}.position", "<f4").reshape(-1, 3).astype(float)
        matrix = np.array(r["matrix"], float).reshape(4, 4).T
        p = p @ matrix[:3, :3].T + matrix[:3, 3]
        index = np.fromfile(SCENE / f"m{r['i']}.index", TYPES[r["index"]["type"]]).astype(np.int64) if r.get("index") else np.arange(len(p))
        if r.get("range") and r.get("index"):
            index = index[r["range"][0] : r["range"][0] + r["range"][1]]
        fill(water if wet else yards if yard else ground, p, index, X0, Z0, STEP)
    made = yards > -90
    return np.where(made, yards, ground) + ODN, water + ODN, made


def cells(a):
    return a.reshape(H, K, W, K).transpose(0, 2, 1, 3).reshape(H, W, K * K)


def terrain():
    ground, water, yards = drawn()
    # Docks and basins stand behind their gates. Ditches and mill ponds are not part of the flood: their surface counts as ground.
    # So does the water that the locks hold up (scripts/build_water_levels.py), as high as it is.
    # A works yard covers the river that the main map draws beneath it.
    dock, tidal = water > 2.2, (water > -90) & (water < 0.2) & ~yards
    j, i = np.nonzero(dock)
    held = shapely.union_all([shapely.Polygon(p[0], p[1:]).buffer(STEP) for pound in json.loads((ROOT / "docs/data/water-levels.json").read_text())["pounds"] for p in pound["polygons"]])
    shapely.prepare(held)
    dock[j, i] = ~shapely.contains_xy(held, X0 + (i + 0.5) * STEP, Z0 + (j + 0.5) * STEP)
    still = (water > -90) & ~dock & ~tidal
    g = ground.copy()
    g[dock] = np.maximum(g[dock], 3.9)
    g[tidal] = np.minimum(g[tidal], -1.2)
    g[still] = np.maximum(g[still], water[still])
    hole = g < -50
    g = g[tuple(distance_transform_edt(hole, return_distances=False, return_indices=True))]

    points = np.stack(np.meshgrid(X0 + (np.arange(W * K) + 0.5) * STEP, Z0 + (np.arange(H * K) + 0.5) * STEP), -1).reshape(-1, 2)
    crest = np.full(g.shape, PLAN["walls"]["height"], np.float32)
    for reach in PLAN["walls"]["overtopped"]:
        crest[Ring(reach["ring"]).contains_points(points).reshape(g.shape)] = reach["height"]
    wall = binary_dilation(tidal, np.ones((3, 3)), 4) & ~tidal
    # The saltings lie outside the walls, and every high tide could reach them (data/maps/bow-creek-1893.txt).
    for ring, in read("data/maps/bow-creek-1893.txt")["salting"]:
        outside = Ring(marks(ring)).contains_points(points).reshape(g.shape)
        wall &= ~outside
        crest[outside] = -50
    g = np.where(wall, np.maximum(g, crest), g)
    for bank in PLAN["banks"]:
        strip = shapely.LineString(bank["line"]).buffer(5)
        m = shapely.contains_xy(strip, points[:, 0], points[:, 1]).reshape(g.shape) & ~tidal
        g[m] = np.maximum(g[m], bank["height"])

    # Each cell belongs to the river or to the land behind the wall, never to both.
    river = cells(tidal).mean(2) > 0.2
    bed = cells(g).mean(2)
    bed[river] = np.clip(np.nanmean(np.where(cells(tidal), cells(g), np.nan)[river], 1), -2.5, None)
    behind = np.nanmean(np.where(cells(tidal) | cells(wall), np.nan, cells(g)), 2)
    behind = np.where(np.isfinite(behind), behind, cells(crest).min(2))
    mixed = cells(tidal).any(2) | cells(wall).any(2)
    bed = np.where(~river & mixed, np.maximum(behind, -1), bed).astype(np.float32)

    # Water crosses between two cells over the lowest line of samples that joins their centres, by that line's highest point.
    def sills(a):
        rows = a.reshape(a.shape[0] // K, K, a.shape[1])
        return np.maximum.reduce([np.roll(rows, -d, 2) for d in range(K + 1)])[:, :, K // 2 :: K].min(1)

    top = cells(crest).min(2)
    faces = []
    for sill, axis in ((sills(g), 1), (sills(g.T).T, 0)):
        sill = sill.astype(np.float32)
        other, high = np.roll(river, -1, axis), np.maximum(bed, np.roll(bed, -1, axis))
        sill = np.where(river & other, high, sill)
        sill = np.where(river != other, np.maximum(sill, top), sill)
        faces.append(np.maximum(sill, high).astype(np.float32))
    return ground, g, bed, river, faces


@njit
def tide(hour, low, high, period, peak, high_water, spread):
    """An ordinary spring tide with the surge added on top, metres ODN."""
    s = hour - high_water
    return low + (high - low) * (1 + np.cos(s / period * 2 * np.pi)) / 2 + (peak - high) * np.exp(-((s / spread) ** 2))


@njit(parallel=True, fastmath=True)
def advance(h, qx, qz, bed, sx, sz, rough, sea, t, until, par):
    rows, columns = h.shape
    G = np.float32(9.81)
    deepest = np.zeros(rows, np.float32)

    def flux(q, a, b, ea, eb, sill, n, r, d_, cap):
        d = max(ea, eb) - sill
        if d <= 1e-3:
            return np.float32(0)
        q = (q - G * r * d * (eb - ea)) / (1 + G * d_ * n * n * abs(q) / (d * d * np.cbrt(d)))
        weir = np.float32(0.55) * d * np.sqrt(G * d)  # no faster than water going over a wall
        return min(max(q, -weir, -b * cap), weir, a * cap)

    while t < until - 1e-6:
        for j in prange(rows):
            m = np.float32(1)
            for i in range(columns):
                m = max(m, h[j, i])
            deepest[j] = m
        dt = min(0.7 * CELL / np.sqrt(9.81 * deepest.max()), until - t)
        d_, r, cap = np.float32(dt), np.float32(dt / CELL), np.float32(CELL / (4 * dt))
        for j in prange(rows - 1):
            for i in range(columns - 1):
                a, ea, n = h[j, i], bed[j, i] + h[j, i], rough[j, i]
                b = h[j, i + 1]
                qx[j, i] = flux(qx[j, i], a, b, ea, bed[j, i + 1] + b, sx[j, i], max(n, rough[j, i + 1]), r, d_, cap) if a > 1e-3 or b > 1e-3 else 0
                b = h[j + 1, i]
                qz[j, i] = flux(qz[j, i], a, b, ea, bed[j + 1, i] + b, sz[j, i], max(n, rough[j + 1, i]), r, d_, cap) if a > 1e-3 or b > 1e-3 else 0
        t += dt
        level = np.float32(tide(t / 3600, *par))
        for j in prange(1, rows - 1):
            for i in range(1, columns - 1):
                if sea[j, i]:
                    h[j, i] = max(np.float32(0), level - bed[j, i])
                else:
                    h[j, i] = max(np.float32(0), h[j, i] + r * (qx[j, i - 1] - qx[j, i] + qz[j - 1, i] - qz[j, i]))
    return t


def main():
    began = time.time()
    ground, g, bed, river, (sx, sz) = terrain()
    s = PLAN["surge"]
    par = (s["low"], s["high"], s["period"], s["peak"], s["highWaterHour"], s["spreadHours"])
    sea = river & ((Z0 + (np.arange(H) + 0.5) * CELL) > PLAN["thamesBelow"])[:, None]
    rough = np.where(river, 0.03, 0.06).astype(np.float32)
    h = np.where(river, np.maximum(0, tide(0.0, *par) - bed), 0).astype(np.float32)
    qx, qz, t = np.zeros_like(h), np.zeros_like(h), 0.0
    hours, depths = [0.0], [h.copy()]
    every = PLAN.get("minutes", 10) * 60.0
    for step in range(1, int(round(s["hours"] * 3600 / every)) + 1):
        t = advance(h, qx, qz, bed, sx, sz, rough, sea, t, step * every, par)
        hours.append(t / 3600)
        depths.append(h.copy())
    depth = np.array(depths)

    # The surface runs on a little past its edge, so the ground makes the shoreline; dry cells lie just under their lowest ground.
    lowest = np.minimum(np.where(cells(ground) < -50, 99, cells(ground)).min(2), bed) - 0.15
    keep = binary_dilation((depth > 0.03).any(0) & ~river, np.ones((3, 3)), 2)
    j, i = np.where(keep)
    part = (slice(max(j.min() - 1, 0), min(j.max() + 2, H)), slice(max(i.min() - 1, 0), min(i.max() + 2, W)))
    pack = lambda a: np.clip(np.round((a - BASE) / UNIT), 0, 255).astype(np.uint8)[part]
    frames = []
    for d in depth:
        wet, surface = d > 0.03, bed + d
        far, near = distance_transform_edt(~wet, return_indices=True)
        reach = surface[tuple(near)]
        frames.append(pack(np.where(wet, surface, np.where((far < 2.9) & (reach <= bed + 0.02), reach, lowest))))
    frames = np.array(frames)
    change = frames.copy()
    change[1:] = frames[1:] - frames[:-1]
    kept = keep[part].astype(np.uint8)
    data = gzip.compress(pack(bed).tobytes() + kept.tobytes() + change.tobytes(), 9, mtime=0)
    (OUT / f"{NAME}.bin.gz").write_bytes(data)
    deepest = {}
    for p in PLAN["places"]:
        a, b = int((p["at"][1] - Z0) / CELL), int((p["at"][0] - X0) / CELL)
        deepest[p["name"]] = round(float(depth[:, a, b].max()), 2)
    height, width = kept.shape
    meta = dict(file=f"{NAME}.bin.gz", x0=X0 + (part[1].start + 0.5) * CELL, z0=Z0 + (part[0].start + 0.5) * CELL, cell=CELL, width=width, height=height,
                base=BASE, unit=UNIT, hours=[round(v, 4) for v in hours], river=[round(float(tide(v, *par)), 3) for v in hours],
                highWater=s["highWaterHour"], deepest=deepest, wetHectares=round(float(((depth > 0.05).any(0) & ~river).sum() * CELL * CELL / 1e4)))
    (OUT / f"{NAME}.json").write_text(json.dumps(meta) + "\n")
    print(f"{NAME}: {len(hours)} surfaces of {width} x {height}, {len(data) // 1000} kB, {meta['wetHectares']} ha, {deepest}, {time.time() - began:.0f} s")


main()
