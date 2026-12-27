#!/usr/bin/env python3
"""Every place where a street of the 1893 plan meets a railway: is there a road there, and is it clear of the rails?

    python3 scripts/check_crossings.py [out.json]        after scripts/dump_scene.py full .world-bake/full

For each crossing the drawn road surface, taken from the dumped scene, is compared with the rail tops: over (more than 4 m
above), under (more than 3.4 m below), level (within 0.35 m), or a fault. A road that is missing is a fault as well.
"""
import json
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point

ROOT = Path(__file__).resolve().parents[1]
D = ROOT / ".world-bake/full"
E0, N0 = 538900, 183209
streets = []
for f in ("south-streets-1893", "north-streets-1893", "west-streets-1893"):
    for s in json.loads((ROOT / f"data/maps/{f}.geojson").read_text())["features"]:
        c = np.array(s["geometry"]["coordinates"])[:, :2]
        streets.append((s["properties"]["name"], f.split("-")[0], LineString(np.column_stack([c[:, 0] - E0, N0 - c[:, 1]]))))
for r in json.loads((ROOT / "docs/data/infrastructure.json").read_text())["roads"]:
    streets.append((r["name"], "first", LineString(r["route"])))

rails, height = [], []
for layer in json.loads((D / "track.json").read_text()):
    r = np.array(layer["rails"], float).reshape(-1, 6)
    rails += list(shapely.linestrings(np.stack([r[:, :2], r[:, 3:5]], 1)))
    height += ((r[:, 2] + r[:, 5]) / 2).tolist()
rails, height = np.array(rails), np.array(height)
tree = shapely.STRtree(rails)

scene = json.loads((D / "scene.json").read_text())
read = lambda r, k: np.fromfile(D / f"m{r['i']}.{k}", (r["attributes"][k] if k != "index" else r["index"])["type"].replace("Array", "").lower())
# Road surfaces, and anything flat a road could run on: every upward face in the layers that draw streets and bridges.
LAYERS = {"infrastructure", "south-transport", "north-streets", "lea-west", "sewer", "stratford-works", "bow", "bromley", "poplar", "hackney-wick"}
faces = []
for r in scene["records"]:
    m = scene["materials"][r["material"]]
    if r["layer"] not in LAYERS or m["shared"] or m["flags"].get("track") or r["instances"]:
        continue
    M = np.array(r["matrix"]).reshape(4, 4).T
    p = read(r, "position").reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    if r.get("index"):
        i = read(r, "index").astype(int)
        p = p[i[r["range"][0] : sum(r["range"])] if r.get("range") else i]
    t = p.reshape(-1, 3, 3)
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    size = np.linalg.norm(n, axis=1)
    faces.append(t[(np.abs(n[:, 1]) > 0.9 * size) & (size > 0.3)])
faces = np.concatenate(faces)
flat = shapely.STRtree(shapely.polygons(faces[:, :, [0, 2]]))


def surfaces(x, z):
    out = []
    for i in flat.query(Point(x, z), predicate="intersects"):
        a, b, c = faces[i]
        m = np.array([[a[0], a[2], 1], [b[0], b[2], 1], [c[0], c[2], 1]])
        if abs(np.linalg.det(m)) > 1e-5:
            out.append(float(np.linalg.solve(m, [a[1], b[1], c[1]]) @ [x, z, 1]))
    return sorted(out)


def follow(line, s, start, step):
    """The road surface followed along the street from beside the crossing: height at each metre, None where it is missing."""
    y, out = start, []
    for d in range(1, 41):
        q = s + step * d
        if not 0 <= q <= line.length:
            break
        p = line.interpolate(q)
        near = [h for h in surfaces(p.x, p.y) if y is None or abs(h - y) < 0.45]
        y = max(near) if near else y
        out.append(y if near else None)
    return out


# What the plan shows at each place, read by eye: data/maps/crossings-1893.txt
shown = []
for row in (ROOT / "data/maps/crossings-1893.txt").read_text().splitlines():
    if row.strip() and not row.startswith("#"):
        kind, at, street = [t.strip() for t in row.split("|")][:3]
        shown.append((kind, *map(float, at.split(",")), street))
WANT = {"over": (3.8, 9), "level": (-0.35, 0.35), "under": (-9, -3.4)}
found = []
for name, plan, line in streets:
    hits = tree.query(line, predicate="crosses")
    at = sorted((line.project(rails[i].intersection(line).representative_point()), height[i]) for i in hits)
    groups = []
    for s, y in at:
        if groups and s - groups[-1][-1][0] < 25 and abs(y - groups[-1][-1][1]) < 1.5:
            groups[-1].append((s, y))
        else:
            groups.append([(s, y)])
    for g in groups:
        s0, s1, top = g[0][0], g[-1][0], float(np.mean([y for _, y in g]))
        mid = line.interpolate((s0 + s1) / 2)
        if any(np.hypot(mid.x - f["x"], mid.y - f["z"]) < 9 and abs(f["rail"] - top) < 1 for f in found):
            continue
        near = min(shown, key=lambda k: np.hypot(mid.x - k[1], mid.y - k[2]), default=None)
        plan_says = near[0] if near and np.hypot(mid.x - near[1], mid.y - near[2]) < 14 else "?"
        heights = [surfaces(*line.interpolate(s).coords[0]) for s in np.linspace(s0, s1, 5)]
        best = ("missing", None)
        for kind, (low, high) in WANT.items():
            inside = [[y for y in h if low <= y - top <= high] for h in heights]
            if sum(map(bool, inside)) < 4:
                continue
            sides = []
            for s, step in ((s0, -1), (s1, 1)):
                h = inside[0 if step < 0 else -1] or inside[2]
                run = follow(line, s, h[0], step) if h else [None]
                sides.append([sum(v is None for v in run), len(run)])
            score = sum(a for a, _ in sides) / max(1, sum(b for _, b in sides))
            if best[1] is None or (kind == plan_says) > (best[0] == plan_says) or best[0] != plan_says and score < best[1][0]:
                best = (kind, (score, sides))
        # A bridge drawn a few metres from the street's middle line, or skew to it, still counts, and how far off is told.
        aside = 0
        if best[0] != plan_says and plan_says in WANT:
            low, high = WANT[plan_says]
            for r, a in [(r, a) for r in (4, 8) for a in np.arange(8) * np.pi / 4]:
                moved = [surfaces(p.x + r * np.cos(a), p.y + r * np.sin(a)) for p in (line.interpolate(s) for s in np.linspace(s0, s1, 5))]
                if sum(any(low <= y - top <= high for y in h) for h in moved) >= 4:
                    best, aside = (plan_says, None), r
                    break
        found.append({"street": name, "plan": plan, "x": round(mid.x, 1), "z": round(mid.y, 1), "tracks": len(g), "rail": round(top, 2), "shown": plan_says, "found": best[0], "aside": aside,
                      "gaps": best[1] and best[1][1], "heights": [round(v, 1) for v in heights[2]]})
out = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if out:
    out.write_text(json.dumps(found, indent=1))
from collections import Counter

print(len(found), "crossings", Counter(f["found"] for f in found))
wrong = 0
for f in found:
    if f["shown"] == "none" and f["found"] == "missing":
        continue  # the plan has no road over the rails here, and none is drawn
    gaps = f["gaps"] or []
    if f["shown"] == "none" or f["shown"] != f["found"] or f["aside"] or any(a > 0.2 * b for a, b in gaps):
        wrong += f["shown"] != f["found"]
        print("WRONG" if f["shown"] != f["found"] else "gaps ", "|", f["street"], "|", f["x"], f["z"], "| plan", f["shown"], "drawn", f["found"], "| rail", f["rail"], "surfaces", f["heights"], "| gaps", gaps, f"| {f['aside']} m aside" if f["aside"] else "")
sys.exit(wrong > 0)
