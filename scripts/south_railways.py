"""Read data/maps/south-railways-1893.txt: tracks and railway fences in scene metres."""
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString

PATH = "data/maps/south-railways-1893.txt"


def ease(line, times=3):
    """Round the corners of a hand-read line without pulling it off its points by more than a few centimetres."""
    c = shapely.get_coordinates(line)
    if len(c) < 3:
        return line
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
    slope = np.gradient(c, d, axis=0)  # cubic through every point
    out = [c[0]]
    for i in range(len(c) - 1):
        h = d[i + 1] - d[i]
        for t in np.linspace(0, 1, max(2, round(h / 5) + 1))[1:]:
            out.append((2 * t**3 - 3 * t**2 + 1) * c[i] + (t**3 - 2 * t**2 + t) * h * slope[i] + (3 * t**2 - 2 * t**3) * c[i + 1] + (t**3 - t**2) * h * slope[i + 1])
    return LineString(out)


def read(root):
    tracks, fences = [], []
    points = lambda text: LineString([[float(v) for v in p.split(",")] for p in text.split()])
    for line in (Path(root) / PATH).read_text().splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        kind, rest = line.split(": ", 1)
        name, *parts = [p.strip() for p in rest.split("|")]
        if kind == "fence":
            fences.append((name, points(parts[0])))
            continue
        flags = {"name": name.strip("~^"), "climb": "^" in name[:2], "paved": "~" in name[:2]}
        if kind == "track":
            tracks.append({**flags, "tracks": int(parts[0]), "line": ease(points(parts[1]))})
        else:  # a fan of sidings between its two outer roads
            a, b = [ease(points(p)) for p in parts[1:]]
            at = np.linspace(0, 1, 40)
            a, b = [shapely.get_coordinates(shapely.line_interpolate_point(l, at, normalized=True)) for l in (a, b)]
            for n in range(int(parts[0])):
                w = n / (int(parts[0]) - 1)
                tracks.append({**flags, "tracks": 1, "line": LineString(a * (1 - w) + b * w)})
    return tracks, fences
