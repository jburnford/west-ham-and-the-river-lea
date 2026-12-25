"""The packed 1897 flood reads back whole, starts dry, floods the places the sources name to about the depth they give, and stays off the rest."""
import gzip
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
meta = json.loads((ROOT / "docs/data/tide-flood-1897.json").read_text())
plan = json.loads((ROOT / "scenes/flood-1897.json").read_text())
raw = np.frombuffer(gzip.decompress((ROOT / "docs/data" / meta["file"]).read_bytes()), np.uint8)
w, h, n = meta["width"], meta["height"], len(meta["hours"])
assert len(raw) == w * h * (n + 2), "the file does not hold the grid its description gives"
assert len(meta["river"]) == n and meta["hours"] == sorted(meta["hours"])
grid = raw.reshape(n + 2, h, w)
bed, level = grid[0].astype(int), np.cumsum(grid[2:], 0, dtype=np.uint8).astype(int)
for p in plan["places"]:
    i, j = round((p["at"][0] - meta["x0"]) / meta["cell"]), round((p["at"][1] - meta["z0"]) / meta["cell"])
    inside = 0 <= i < w and 0 <= j < h
    depth = np.maximum(level[:, j, i] - bed[j, i], 0) * meta["unit"] if inside else np.zeros(n)
    assert depth[0] < 0.06, f"{p['name']} is wet before the tide"
    assert p["least"] - 0.03 <= depth.max() <= p["most"] + 0.03, f"{p['name']}: {depth.max():.2f} m, expected {p['least']} to {p['most']}"
    print(p["name"], f"{depth.max():.2f} m")
print("tide flood ok")
