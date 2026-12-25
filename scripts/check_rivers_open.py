"""No trodden earth of a district lies on a river: every channel of the old core and of the wider river system stays open."""
import json
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[1] / "docs/data"
read = lambda name: json.loads((ROOT / name).read_text())
plan, works, system = read("ground-plan.json"), read("factory-buildings.json"), read("river-system-1900.json")
rings = [p for c in plan["rivers"] + works["westContext"]["rivers"] for p in c["polygons"]] + system["waterPolygons"] + system["tidalWaterPolygons"]
rivers = shapely.union_all([Polygon(p[0], p[1:]).buffer(0) for p in rings]).buffer(-0.5)
shapely.prepare(rivers)
bad = {}
for name in ("plaistow", "upton", "stratford", "stratford-new-town", "forest-gate", "hackney-wick", "bow", "bromley", "poplar"):
    earth = read(f"{name}.json")["surfaces"]["earth"]
    p = np.fromfile(ROOT / earth["positionFile"].split("/")[-1], "<f4").reshape(-1, 3).astype(float)
    t = p[np.fromfile(ROOT / earth["indexFile"].split("/")[-1], "<u4").reshape(-1, 3)][:, :, [0, 2]]
    g = shapely.make_valid(shapely.polygons(t))
    g = g[shapely.intersects(rivers, g)]
    area = float(shapely.area(shapely.intersection(g, rivers)).sum())
    print(name, round(area, 1))
    if area > 20:
        bad[name] = [round(area), shapely.centroid(g[np.argmax(shapely.area(g))]).coords[0]]
assert not bad, f"earth on the rivers: {bad}"
print("rivers open ok")

# The side streets of Abbey Lane stand on ground that only the finest meshes draw; every corner must find that ground and lie above it.
from yard_layer import valley  # noqa: E402

p = np.fromfile(ROOT / "north-streets.road.f32", "<f4").reshape(-1, 3).astype(float)
p = p[(p[:, 0] > -620) & (p[:, 0] < -380) & (p[:, 2] > -330) & (p[:, 2] < -100)]
y = valley(-640, -350, -360, -80)(p[:, [0, 2]])
found = np.isfinite(y)
under = p[found & (p[:, 1] < y + 0.02)]
assert found.sum() > 200, f"only {found.sum()} of {len(p)} street corners by Abbey Lane found any ground: this check would test nothing"
assert not len(under), f"{len(under)} of {found.sum()} street corners by Abbey Lane are buried, as at {under[:3].tolist()}"
print("streets by Abbey Lane ok:", int(found.sum()), "of", len(p), "corners compared")
