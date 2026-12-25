"""Every river, dock and creek of the finished world is open water: no ground or bank of any layer lies over it.

Reads the baked scene (.world-bake/full, written by dump_scene.py), so it sees what a visitor sees, whichever layer drew it.
"""
import json
from pathlib import Path

import numpy as np
from numba import njit
from scipy.ndimage import binary_erosion, label

ROOT = Path(__file__).resolve().parents[1]
SCENE = ROOT / ".world-bake/full"
X0, Z0, X1, Z1, STEP = -2700, -3800, 3800, 3600, 2.5
HIGH = 1.575  # ordinary high water, scene metres
TYPES = {"Uint32Array": "<u4", "Uint16Array": "<u2"}
# Places where the plan's own quays stand inside an older water outline, read on the Ordnance Survey plan: x0, z0, x1, z1.
# The last is the raised bank of the Channelsea by the coal depot, which overlaps the edge of the sheet.
QUAYS = [(-1000, 2380, 330, 3000), (330, 2464, 640, 3000), (-32, 208, -10, 268)]


@njit(cache=True)
def fill(grid, p, index, x0, z0, s):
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


scene = json.loads((SCENE / "scene.json").read_text())
shape = (int((Z1 - Z0) / STEP), int((X1 - X0) / STEP))
ground, water = np.full(shape, -99.0, np.float32), np.full(shape, -99.0, np.float32)
for r in scene["records"]:
    m = scene["materials"][r["material"]]
    wet = m["shared"] in ("water", "tidalWater")
    # Railway and sewer banks cross rivers on bridges and are left out; the land of every layer counts.
    if r["instances"] or r["name"].startswith("Provisional regional") or not (wet or m["shared"] == "land"):
        continue
    p = np.fromfile(SCENE / f"m{r['i']}.position", "<f4").reshape(-1, 3).astype(float)
    matrix = np.array(r["matrix"], float).reshape(4, 4).T
    p = p @ matrix[:3, :3].T + matrix[:3, 3]
    index = np.fromfile(SCENE / f"m{r['i']}.index", TYPES[r["index"]["type"]]).astype(np.int64) if r.get("index") else np.arange(len(p))
    if r.get("range") and r.get("index"):
        index = index[r["range"][0] : r["range"][0] + r["range"][1]]
    fill(water if wet else ground, p, index, X0, Z0, STEP)

drawn = water > -90
assert drawn.sum() * STEP**2 > 2e6, "hardly any water was found: this check would test nothing"
covered = drawn & (ground > np.where(water < -1, HIGH, water + 0.05))
for x0, z0, x1, z1 in QUAYS:
    covered[int((z0 - Z0) / STEP) : int((z1 - Z0) / STEP), int((x0 - X0) / STEP) : int((x1 - X0) / STEP)] = False
# A bank may overlap the edge of the sheet beneath it by a sample or two; anything wider narrows the river.
wide = binary_erosion(covered, np.ones((3, 3)))
parts, count = label(wide, np.ones((3, 3)))
faults = []
for k in range(1, count + 1):
    j, i = np.nonzero(parts == k)
    if len(j) >= 6:
        faults.append((len(j) * STEP**2, X0 + STEP * i.mean(), Z0 + STEP * j.mean(), float(np.median(ground[parts == k] - water[parts == k]))))
for area, x, z, up in sorted(faults, reverse=True):
    print(f"ground over water: at least {area:.0f} m2 about {x:.0f},{z:.0f}, {up:.1f} m above the sheet")
assert not faults, f"{len(faults)} places where ground covers water"
print("all water open ok")
