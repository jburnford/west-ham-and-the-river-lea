"""Where the nine lots of June 1891 stand in the baked world, for docs/world/timber-lots.js.

Run after scripts/bake_world.sh, whose dump gives the height of the ground under each stack:
    python3 scripts/build_sawmill_lots.py .world-bake/full
"""
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
BEARER = 0.22  # the deals lie on bearers this high (docs/sawmill-yard.js)
dump = Path(sys.argv[1])
scene = json.loads((dump / 'scene.json').read_text())
yards = json.loads((ROOT / 'docs/data/factory-yards.json').read_text())
wharf = json.loads((ROOT / 'data/maps/sawmill-wharf.json').read_text())
stock = next(s for s in yards['sites'] if s['id'] == 797)['stock']
points = [np.fromfile(dump / f"m{r['i']}.position", np.float32).reshape(-1, 3) for r in scene['records']
          if r['layer'] == 'yards' and scene['materials'][r['material']]['map'] and scene['materials'][r['material']]['flags'].get('preserveUV')
          and not scene['materials'][r['material']]['flags'].get('tidalFloat')]
points = np.concatenate(points)
lots = []
for s in sorted((s for s in stock if 'lot' in s), key=lambda s: s['lot']):
    near = points[np.hypot(points[:, 0] - s['x'], points[:, 2] - s['z']) < 3]
    lots.append({'lot': s['lot'], 'deals': s['deals'], 'x': s['x'], 'z': s['z'], 'angle': s['angle'],
                 'ground': round(float(near[:, 1].min()) - BEARER, 3)})
    assert len(near) and near[:, 1].max() < lots[-1]['ground'] + s['height'] + .1, s
out = {'origin': {'easting': 538900, 'northing': 183209}, 'crs': 'EPSG:27700 local metres, x east, z south, y up',
       'source': 'data/maps/sawmill-wharf.json', 'evidence': wharf['booth']['evidence'], 'dealsWide': wharf['booth']['dealsWide'],
       'deal': {'length': 3.886, 'thick': 0.0762, 'wide': 0.2794}, 'lots': lots}
(ROOT / 'docs/data/sawmill-lots.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
print(f"{len(lots)} lots, {sum(l['deals'] for l in lots)} deals, ground {min(l['ground'] for l in lots)} to {max(l['ground'] for l in lots)} m")
