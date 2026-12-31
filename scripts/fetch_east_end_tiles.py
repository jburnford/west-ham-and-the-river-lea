"""Fetch the Ordnance Survey tiles for the eastern end (scene x 2900 to 7100, z 500 to 3800) into reference/east-end/tiles.

National Library of Scotland tiles (CC-BY), from its public bucket. Eight at a time, with a pause; what is there already is not asked
for again. A tile the layer does not have is noted as an empty file.
    python3 scripts/fetch_east_end_tiles.py [layer ...]
"""
import sys
import time
import threading
from http.client import HTTPException, HTTPSConnection
from concurrent.futures import ThreadPoolExecutor

from east_end_map import AREA, LAYERS, TILES, tile_range

BUCKET = "mapseries-tilesets.s3.amazonaws.com"
PARTS = {"essex25": (4900, 500, 7100, 2300), "five": (3500, 2300, 5900, 3700), "gap25": (5000, 1300, 7100, 2700), "kent25": (6000, 1400, 7100, 2000)}  # where these are the better map
line = threading.local()


def fetch(job):
    layer, z, x, y = job
    path = TILES / layer / str(z) / str(x) / f"{y}.png"
    if path.exists():
        return 0
    path.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(3):
        try:
            if not getattr(line, "open", None):
                line.open = HTTPSConnection(BUCKET, timeout=40)
            line.open.request("GET", f"/{LAYERS[layer][0]}/{z}/{x}/{y}.png", headers={"User-Agent": "map-tile-reader/1.0"})
            answer = line.open.getresponse()
            data = answer.read()
            if answer.status in (200, 403, 404):
                path.write_bytes(data if answer.status == 200 else b"")
                break
        except (OSError, HTTPException):
            line.open = None
        time.sleep(2 * (attempt + 1))
    time.sleep(0.05)
    return 1


for name in sys.argv[1:] or LAYERS:
    x0, x1, y0, y1 = tile_range(name, PARTS.get(name, AREA))
    jobs = [(name, LAYERS[name][1], x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
    print(name, len(jobs), "tiles", flush=True)
    with ThreadPoolExecutor(8) as pool:
        print(sum(pool.map(fetch, jobs)), "asked for", flush=True)
