"""What stood in John Knight's yard: docs/goods/knight/stock.json, drawn by docs/world/stock.js.

    python3 scripts/build_knight_stock.py
Where each stack stands follows the wording of the insurance plan (Goad G36, May 1900), in pixels of the scan. How high and
how full is an estimate, guided by what the works used in a week. The great
piles next door follow a photograph whose fence reads "Manhattan Wharf, W. Simpson & Co"; it is not Knight's yard.
Stacks with no plan wording (the tallow casks) are placed by judgement: the plan does not say where casks stood. `ground` is the height of
the model's own ground there, measured in the finished world."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# data/maps/silvertown-knight-registration.json: a pixel of the scan to metres in the scene
M = ((0.06293669117734213, -0.047575577745784), (0.04944062530145078, 0.06349408937375041), (1255.4225723934123, 3322.688898691429))
KINDS = {  # diameter and length in metres
    'resin': (0.62, 0.92),  # about 2 ft across, staves 33 to 40 in (Gamble, Naval Stores, 1921, p. 57)
    'empties': (0.62, 0.92),
    'petroleum': (0.62, 0.9),  # the neighbour's: the photograph shows white heads
    'oil': (0.62, 0.9),
    'tallow': (0.76, 1.27),  # 30 in at the bilge, 50 in long (Stevens, On the Stowage of Ships, 7th ed., p. 654)
}
# id, kind, plan wording, x0, y0, x1, y1 on the scan, which way the barrels point, tiers.
# At 200 to 300 tons of soap a week the works would use 100 to 190 barrels of resin (20 parts of rosin to 100 of fat), so
# about 2,000 stand here: ten weeks or more, since they came by the shipload. Tallow casks were stowed at most six high.
STACKS = [
    ('resin-north-a', 'resin', 'Resin in barrels', 225, 140, 440, 200, 'y', 5),
    ('resin-north-b', 'resin', 'Resin in barrels', 200, 290, 440, 350, 'y', 4),
    ('resin-main-a', 'resin', 'Resin in barrel & empties', 200, 412, 440, 474, 'y', 5),
    ('resin-main-b', 'resin', 'Resin in barrel & empties', 230, 520, 470, 582, 'y', 5),
    ('empties-main', 'empties', 'Resin in barrel & empties', 262, 636, 470, 698, 'y', 5),
    ('oil', 'oil', 'Oil in barrel', 520, 742, 584, 960, 'x', 1),
    ('barrel-yard-a', 'empties', 'Barrel yard', 2352, 240, 2420, 480, 'x', 4),
    ('barrel-yard-b', 'empties', 'Barrel yard', 2360, 560, 2610, 620, 'y', 3),
    ('barrel-yard-c', 'empties', 'Barrel yard', 2360, 700, 2610, 748, 'y', 3),
    ('manhattan-a', 'petroleum', 'Empties piled (W. Simpson & Co, next door)', 480, 1470, 800, 1570, 'y', 20),
    ('manhattan-b', 'petroleum', 'Empties piled (W. Simpson & Co, next door)', 540, 1610, 880, 1700, 'y', 16),
    ('tallow-covered-yard', 'tallow', None, 1284, 520, 1350, 840, 'x', 2),
    ('tallow-melting-house', 'tallow', None, 1786, 240, 1860, 400, 'x', 3),
    ('tallow-wharf', 'tallow', None, 498, 480, 584, 690, 'x', 3),
]
HEAPS = [  # id, kind, plan wording, centre x, y, length, width, height in metres, and which way it runs
    ('coals', 'coal', 'Coals', 1010, 232, 11, 3, 1.6),
    ('manure-a', 'manure', 'Manure heaps', 2700, 230, 9, 6, 2.4),
    ('manure-b', 'manure', 'Manure heaps', 2710, 350, 8, 6, 2.0),
]
LIGHTERS = [  # what they carry, and where: along the quay and out from it, in metres from its northern end
    ('resin', 6, 16), ('seed', 34, 16), ('tallow', 62, 16), ('seed', 40, 22.6), ('empty', 12, 22.6),
]
# Railway trucks on the siding north of the melting house: from and to on the scan, and what is in each
SIDING = ((1420, 187), (2010, 166))
WAGONS = ['tallow', 'tallow', 'empty', 'oil', 'tallow', 'empty']
QUAY = ((65, 150), (360, 1410))
GROUND = json.loads((ROOT / 'scripts/knight_stock_ground.json').read_text()) if (ROOT / 'scripts/knight_stock_ground.json').exists() else {}


def scene(x, y):
    return [round(x * M[0][i] + y * M[1][i] + M[2][i], 2) for i in range(2)]


SCALE = (M[0][0] ** 2 + M[0][1] ** 2) ** 0.5
out = {
    'note': 'Barrel stacks and heaps stand where the insurance plan of May 1900 names them. Their numbers are estimates. The tallow casks, lighters and railway trucks are illustrative.',
    'sources': ['goad-g36-1', 'manhattan-wharf-photo'],
    'turn': [round(v / SCALE, 6) for v in M[0]],  # the plan's x axis in the scene
    'kinds': {k: {'diameter': d, 'length': n} for k, (d, n) in KINDS.items()},
    'water': -2.0,  # the river at low water; the page adds the tide
    'stacks': [], 'heaps': [], 'lighters': [],
}
for id, kind, wording, x0, y0, x1, y1, points, tiers in STACKS:
    d, n = KINDS[kind]
    across, deep = ((x1 - x0), (y1 - y0)) if points == 'y' else ((y1 - y0), (x1 - x0))
    out['stacks'].append({
        'id': id, 'kind': kind, 'plan': wording, 'at': scene((x0 + x1) / 2, (y0 + y1) / 2), 'points': points,
        'across': int(across * SCALE / d), 'deep': max(1, int(deep * SCALE / (n + 0.04))), 'tiers': tiers, 'ground': GROUND.get(id, 0),
    })
for id, kind, wording, x, y, length, width, height in HEAPS:
    out['heaps'].append({'id': id, 'kind': kind, 'plan': wording, 'at': scene(x, y), 'size': [length, height, width], 'ground': GROUND.get(id, 0)})
a, b = scene(*QUAY[0]), scene(*QUAY[1])
run = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
u = [(b[i] - a[i]) / run for i in range(2)]
for load, along, off in LIGHTERS:
    middle = along + 12
    out['lighters'].append({'load': load, 'at': [round(a[0] + u[0] * middle - u[1] * off, 2), round(a[1] + u[1] * middle + u[0] * off, 2)], 'along': [round(v, 5) for v in u]})
a, b = scene(*SIDING[0]), scene(*SIDING[1])
run = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
u = [(b[i] - a[i]) / run for i in range(2)]
out['wagons'] = [{'load': load, 'at': [round(a[i] + u[i] * n * 6.1, 2) for i in range(2)], 'along': [round(v, 5) for v in u], 'ground': GROUND.get('coals', 0)}
                 for n, load in enumerate(WAGONS)]
total = 0
for s in out['stacks']:
    s['barrels'] = s['deep'] * sum(max(0, s['across'] - t) for t in range(s['tiers']))
    total += s['barrels']
file = ROOT / 'docs/goods/knight/stock.json'
file.write_text(json.dumps(out, indent=1) + '\n')
print(total, 'barrels', {k: sum(s['barrels'] for s in out['stacks'] if s['kind'] == k) for k in KINDS}, file.stat().st_size, 'bytes')
