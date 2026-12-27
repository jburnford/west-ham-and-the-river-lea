#!/usr/bin/env python3
"""Tops of the works chimneys already in the world, for the plumes in docs/world/smoky.js: x, height, z, radius.

Which chimneys smoke on the day shown, and how thickly, is invented.
"""
import json
from pathlib import Path

ROOT = Path(__file__).parent.parent
found = {}


def add(x, y, z, r):
    found.setdefault((round(x / 3), round(z / 3)), [round(x, 1), round(y, 1), round(z, 1), round(r, 2)])


for path in sorted((ROOT / 'docs/data').glob('*.json')):
    if path.stat().st_size > 3e7:
        continue
    data = json.loads(path.read_text())
    if not isinstance(data, dict):
        continue
    for key in ('structures', 'reclassifiedStructures', 'chimneys'):
        for p in data.get(key) or []:
            if not isinstance(p, dict) or (p.get('kind') != 'chimney' and key != 'chimneys') or 'x' not in p:
                continue
            base = p.get('baseHeight') if p.get('baseHeight') is not None else p.get('ground') or 0.34
            radius = p.get('topRadius') or (p.get('radius') or p.get('width', 2.4) / 2) * 0.8
            add(p['x'], base + (p.get('landscapeLift') or 0) + p['height'], p['z'], radius)
mill = json.loads((ROOT / 'docs/data/royal-docks.json').read_text())['mill']
add(mill['chimney'][0], 48, mill['chimney'][1], 1.5)
out = ROOT / 'docs/assets/smoky/chimneys.json'
out.write_text(json.dumps(sorted(found.values()), separators=(',', ':')) + '\n')
print(len(found), 'chimneys')
