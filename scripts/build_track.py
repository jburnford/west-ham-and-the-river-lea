#!/usr/bin/env python3
"""Railway track for close viewing: rails, sleepers and chairs in 250 m squares, from every track line in the scene.

    python3 scripts/build_track.py .world-bake/full docs/world/track

Reads track.json (scripts/dump_scene.py), which holds the centreline of every track the scene draws. Where two tracks
meet at points their sleepers become one long timber. Read back by docs/world/track.js.

What is known: gauge, and a Great Eastern bullhead rail of 85 lb a yard, 139 mm high and 64 mm wide (Science Museum
Group, co208097, rolled 1901). What is estimated: eleven sleepers to a 30 ft rail, sleepers 8 ft 6 in long, chairs,
and how the timbers are laid at points.
"""
import json
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

SOURCE, OUT = Path(sys.argv[1]), Path(sys.argv[2])
TILE, SPACING, LENGTH, RAIL = 250, 9.144 / 11, 2.6, 0.7495
# Layers lifted in the lighter tiles (LAID in scripts/bake_tiles.mjs): their track has to rise with them.
# How far each layer's bedding lies below its rail tops as drawn (measured from the dump). Every line is moved by a few
# centimetres so that its sleepers sit equally deep in the ash.
BED = {'First': 0.22, 'Southern': 0.18, 'Main lines': 0.24, 'Stratford': 0.2, 'West bank': 0.2}
SEAT = 0.25
seat = lambda name: SEAT - next((v for k, v in BED.items() if name.startswith(k)), 0.28)
LAID = lambda name: not name.startswith(('Stratford', 'West bank'))


def chains(r):
    """Segments joined end to end into lines of (x, z, y)."""
    a, b = r[:, :3], r[:, 3:]
    cut = np.flatnonzero(np.abs(a[1:] - b[:-1]).max(1) > 0.02) + 1
    for part in np.split(np.arange(len(r)), cut):
        line = np.vstack([a[part], b[part[-1]][None]])
        keep = np.r_[True, np.hypot(*np.diff(line[:, :2], axis=0).T) > 0.05]
        if keep.sum() > 1:
            yield line[keep]


rails, boards, ties, laid_ties, owner, count = [], [], [], [], [], 0
names = []
for layer in json.loads((SOURCE / 'track.json').read_text()):
    r = np.array(layer['rails'], float).reshape(-1, 6)
    s = np.array(layer['sleepers'], float).reshape(-1, 4)
    names.append((layer['name'], len(r), len(s)))
    if not len(r) or not len(s):
        continue
    r[:, [2, 5]] += seat(layer['name'])
    laid, near = LAID(layer['name']), cKDTree(s[:, :2])
    for line in chains(r):
        step = np.diff(line, axis=0)
        run = np.hypot(step[:, 0], step[:, 1])
        turn = np.unwrap(np.arctan2(step[:, 1], step[:, 0]))
        ends = np.r_[turn[0], (turn[1:] + turn[:-1]) / 2, turn[-1]]
        rails.append(np.column_stack([line[:-1], line[1:], ends[:-1], ends[1:], np.full(len(step), laid)]))
        d = np.r_[0, np.cumsum(run)]
        at = np.arange(SPACING / 2, d[-1], SPACING)
        if not len(at):
            continue
        p = np.column_stack([np.interp(at, d, line[:, k]) for k in range(3)])
        # The scene leaves sleepers out on level crossings, and also, to save weight, on the outer main lines: those get them.
        have = (near.query(p[:, :2])[0] < 1.3) | layer['name'].startswith('Main lines')
        # Where a road crosses, boards up to the rail tops in lengths of up to 2.5 m.
        gaps = np.flatnonzero(np.diff(np.r_[False, ~have, False].astype(int))).reshape(-1, 2)
        for i, j in gaps[np.diff(gaps, axis=1)[:, 0] > 2]:
            low, high = max(0, at[i] - 2.4), min(d[-1], at[j - 1] + 2.4)
            cut = np.linspace(low, high, max(2, int(np.ceil((high - low) / 2.5)) + 1))
            q = np.column_stack([np.interp(cut, d, line[:, n]) for n in range(3)])
            face = np.interp(cut, d, ends)
            boards.append(np.column_stack([q[:-1], q[1:], face[:-1], face[1:], np.full(len(q) - 1, laid)]))
        k = np.clip(np.searchsorted(d, at, 'right') - 1, 0, len(turn) - 1)
        ties.append(np.column_stack([p, turn[k]])[have])
        laid_ties.append(np.full(have.sum(), laid))
        owner.append(np.full(have.sum(), count))
        count += 1
rails, boards, ties, laid_ties, owner = np.vstack(rails), np.vstack(boards), np.vstack(ties), np.concatenate(laid_ties), np.concatenate(owner)

# One timber where tracks run together.
alive = np.ones(len(ties), bool)
low, high = np.full(len(ties), -LENGTH / 2), np.full(len(ties), LENGTH / 2)
extra = {}
pairs = cKDTree(ties[:, :2]).query_pairs(2.75, output_type='ndarray')
i, j = pairs.T
turned = np.abs((ties[i, 3] - ties[j, 3] + np.pi / 2) % np.pi - np.pi / 2)
ok = (owner[i] != owner[j]) & (turned < 0.35) & (np.abs(ties[i, 2] - ties[j, 2]) < 0.15)
pairs = pairs[ok]
pairs = pairs[np.lexsort((pairs[:, 1], pairs[:, 0]))]
for i, j in pairs.tolist():
    if not alive[i] or not alive[j]:
        continue
    c, s = np.cos(ties[i, 3]), np.sin(ties[i, 3])
    dx, dz = ties[j, 0] - ties[i, 0], ties[j, 1] - ties[i, 1]
    along, side = dx * c + dz * s, -dx * s + dz * c
    if abs(along) > SPACING / 2 + 0.03:
        continue
    alive[j] = False
    low[i], high[i] = min(low[i], side - LENGTH / 2), max(high[i], side + LENGTH / 2)
    here = extra.setdefault(i, [-RAIL, RAIL])
    here += [side + o for o in (-RAIL, RAIL) if min(abs(side + o - q) for q in here) > 0.2]

middle = (low + high) / 2
c, s = np.cos(ties[:, 3]), np.sin(ties[:, 3])
centre = ties[:, :2] + np.column_stack([-s, c]) * middle[:, None]
chairs = np.array([[ties[i, 0] - s[i] * o, ties[i, 1] + c[i] * o, ties[i, 2], ties[i, 3] + (0 if o > 0 else np.pi), laid_ties[i]]
                   for i, list_ in extra.items() if alive[i] for o in list_]).reshape(-1, 5)
timbers = np.column_stack([centre, ties[:, 2:4], high - low, [k in extra for k in range(len(ties))], laid_ties])[alive]

angle = lambda a: np.round(((a + np.pi) % (2 * np.pi) - np.pi) / np.pi * 32767).astype('<i2')
cm = lambda v: np.round(v * 100).astype('<i2')
up = lambda v: np.round(v * 500).astype('<i2')
OUT.mkdir(parents=True, exist_ok=True)
tiles, total = {}, 0
cells = lambda p: [tuple(q) for q in np.floor(p / TILE).astype(int).tolist()]
where = {}
for kind, points in (('rails', (rails[:, :2] + rails[:, 3:5]) / 2), ('boards', (boards[:, :2] + boards[:, 3:5]) / 2), ('timbers', timbers[:, :2]), ('chairs', chairs[:, :2])):
    for n, key in enumerate(cells(points)):
        where.setdefault(key, {'rails': [], 'boards': [], 'timbers': [], 'chairs': []})[kind].append(n)
for (x, z), part in sorted(where.items()):
    o = np.array([x * TILE, z * TILE])
    r, t, h = rails[part['rails']], timbers[part['timbers']], chairs[part['chairs']]
    # All sixteen-bit: rails 9 numbers, timbers 6, chairs 5, crossing boards 9.
    R, B = (np.column_stack([cm(r[:, :2] - o), up(r[:, 2]), cm(r[:, 3:5] - o), up(r[:, 5]), angle(r[:, 6]), angle(r[:, 7]), r[:, 8].astype('<i2')])
            for r in (r, boards[part['boards']]))
    T = np.column_stack([cm(t[:, :2] - o), up(t[:, 2]), angle(t[:, 3]), cm(t[:, 4]), (t[:, 5] + 2 * t[:, 6]).astype('<i2')])
    H = np.column_stack([cm(h[:, :2] - o), up(h[:, 2]), angle(h[:, 3]), h[:, 4].astype('<i2')])
    # Column by column, which compresses far better.
    body = np.array([len(R), len(T), len(H), len(B)], '<i2').tobytes() + b''.join(m.astype('<i2').T.tobytes() for m in (R, T, H, B))
    (OUT / f'{x}_{z}.bin').write_bytes(body)
    tiles[f'{x},{z}'] = len(body)
    total += len(body)
(OUT / 'index.json').write_text(json.dumps({'tile': TILE, 'squares': list(tiles)}, separators=(',', ':')) + '\n')
print(names)
print(len(boards), 'lengths of crossing boards;', len(rails), 'rail lengths,', round(np.hypot(*(rails[:, 3:5] - rails[:, :2]).T).sum() / 1000, 1), 'km;', len(timbers), 'timbers,',
      len(extra), 'at points;', len(chairs), 'chairs there;', len(tiles), 'squares,', round(total / 1e6, 1), 'MB, largest', max(tiles.values()))
