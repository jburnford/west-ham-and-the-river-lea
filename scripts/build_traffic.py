#!/usr/bin/env python3
"""Railway routes for the moving trains: continuous lines found through the separate pieces of track in the scene.

    python3 scripts/build_traffic.py .world-bake/full/track.json docs/world/traffic.json

Each route is given as places to pass (data/traffic.txt). The path between them runs only along drawn track, and crosses
from one piece to another only where their lines meet within JOIN metres and point the same way.
"""
import heapq
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter1d, map_coordinates
from skimage.graph import route_through_array
from scipy.spatial import cKDTree

SOURCE, OUT = Path(sys.argv[1]), Path(sys.argv[2])
REGISTER = Path(sys.argv[3]) if len(sys.argv) > 3 else Path(__file__).parent.parent / 'data/traffic.txt'
STEP, JOIN, TURN = 4.0, 8.0, np.cos(np.radians(22))
# As in build_track.py: the height each layer's rails are moved by when the near track is laid.
BED = {'First': 0.22, 'Southern': 0.18, 'Main lines': 0.24, 'Stratford': 0.2, 'West bank': 0.2}
seat = lambda name: 0.25 - next((v for k, v in BED.items() if name.startswith(k)), 0.28)

points, piece, along = [], [], []
n = 0
for layer in json.loads(SOURCE.read_text()):
    r = np.array(layer['rails'], float).reshape(-1, 6)
    if not len(r):
        continue
    r[:, [2, 5]] += seat(layer['name'])
    a, b = r[:, :3], r[:, 3:]
    cut = np.flatnonzero(np.abs(a[1:] - b[:-1]).max(1) > 0.02) + 1
    for part in np.split(np.arange(len(r)), cut):
        line = np.vstack([a[part], b[part[-1]][None]])
        run = np.r_[0, np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))]
        if run[-1] < 1:
            continue
        at = np.linspace(0, run[-1], max(2, int(run[-1] / STEP) + 1))
        points.append(np.column_stack([np.interp(at, run, line[:, k]) for k in range(3)]))
        piece.append(np.full(len(at), n))
        n += 1
P, piece = np.vstack(points), np.concatenate(piece)
same_next = np.r_[piece[1:] == piece[:-1], False]
way = np.zeros((len(P), 2))
for i in range(len(P)):
    j, k = (i + 1 if same_next[i] else i), (i - 1 if i and same_next[i - 1] else i)
    d = P[j, :2] - P[k, :2]
    way[i] = d / np.hypot(*d)
tree = cKDTree(P[:, :2])
ends = {i for i in range(len(P)) if not same_next[i] or not (i and same_next[i - 1])}


def steps(i, heading):
    """Next points from i, travelling in `heading` (+1 or -1 along its own piece)."""
    j = i + heading
    if 0 <= j < len(P) and piece[j] == piece[i]:
        yield j, heading, np.hypot(*(P[j, :2] - P[i, :2]))
    for j in tree.query_ball_point(P[i, :2], JOIN + STEP):
        if piece[j] == piece[i] or not (i in ends or j in ends):
            continue
        d = P[j, :2] - P[i, :2]
        gap, u = np.hypot(*d), way[i] * heading
        turn = way[j] @ u
        if abs(turn) < TURN or gap > JOIN + STEP or abs(P[j, 2] - P[i, 2]) > 1.2:
            continue
        ahead, aside = d @ u, abs(d[0] * u[1] - d[1] * u[0])
        if ahead < -0.1 or aside > 2.2:
            continue
        yield j, 1 if turn > 0 else -1, gap + aside * 25 + 2


taken = np.zeros(len(P), bool)  # track already run over by another train, or too close beside it


def between(starts, goal):
    best, back, heap = {}, {}, [(0.0, i, h) for i, h in starts]
    for _, i, h in heap:
        best[i, h] = 0.0
    heapq.heapify(heap)
    while heap:
        cost, i, h = heapq.heappop(heap)
        if cost > best[i, h]:
            continue
        if np.hypot(*(P[i, :2] - goal)) < GOAL:
            path = [(i, h)]
            while path[-1] in back:
                path.append(back[path[-1]])
            return path[::-1]
        for j, k, d in steps(i, h):
            d *= 12 if taken[j] else 1
            if cost + d < best.get((j, k), 1e9):
                best[j, k] = cost + d
                back[j, k] = (i, h)
                heapq.heappush(heap, (cost + d, j, k))
    reached = min(best, key=lambda s: np.hypot(*(P[s[0], :2] - goal)))
    raise SystemExit(f'no way on to {goal}: nearest reached {P[reached[0]].round(1)}')


def river(places, length, width):
    """Down the middle of the channel, with the height of the mud a flat-bottomed barge would settle on at each point."""
    p = np.array(places)
    x0, z0 = np.floor(p.min(0) / 40) * 40 - 80
    x1, z1 = np.ceil(p.max(0) / 40) * 40 + 80
    cell = 2.0
    raw = subprocess.run(['node', str(Path(__file__).parent / 'sample_ground.mjs'), *map(str, [x0, x1, z0, z1, cell, 2.2])],
                         capture_output=True, check=True).stdout
    grid = np.frombuffer(raw, '<f4').reshape(round((z1 - z0) / cell), round((x1 - x0) / cell), 2)
    floor, top = grid[..., 0], grid[..., 1]
    wet = (floor < -1.2) & (floor > -8)
    room = distance_transform_edt(wet) * cell
    cost = np.where(wet, 1 + 60 / (0.5 + room) ** 2, 1e6)
    at = lambda q: (int((q[1] - z0) / cell), int((q[0] - x0) / cell))
    cells = []
    for a, b in zip(p, p[1:]):
        cells += route_through_array(cost, at(a), at(b), fully_connected=True, geometric=True)[0][1 if cells else 0:]
    line = np.array(cells, float)[:, ::-1] * cell + [x0, z0]
    line = np.column_stack([gaussian_filter1d(line[:, k], 9, mode='nearest') for k in range(2)])
    run = np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))]
    even = np.arange(0, run[-1], STEP)
    line = np.column_stack([np.interp(even, run, line[:, k]) for k in range(2)])
    d = np.gradient(line, axis=0)
    d /= np.hypot(*d.T)[:, None]
    u, v = [g.ravel() for g in np.meshgrid(np.linspace(-0.5, 0.5, 13) * length, np.linspace(-0.5, 0.5, 5) * width)]
    look = lambda f, a, b: map_coordinates(f, [(b - z0) / cell, (a - x0) / cell], order=1)
    rest, over = [], []
    for q, e in zip(line, d):
        a, b = q[0] + e[0] * u - e[1] * v, q[1] + e[1] * u + e[0] * v
        rest.append(np.percentile(look(floor, a, b), 90))
        t = look(top, a, b)
        over.append(t.max())
    return line, np.array(rest), np.array(over)


GOAL = 2.2


def packed(rows):
    """Every second point, in centimetres, each as the step from the one before."""
    c = np.round(np.asarray(rows)[::2] * 100).astype(int)
    return np.vstack([c[:1], np.diff(c, axis=0)]).ravel().tolist()


routes, rivers, drawn = {}, {}, {}
for row in REGISTER.read_text().splitlines():
    if not row.strip() or row.startswith('#'):
        continue
    kind, name, *rest = [c.strip() for c in row.split('|')]
    if kind == 'stop':
        line = drawn[name][:, :2]
        far = np.hypot(*(line - [float(v) for v in rest[1].split(',')]).T)
        print(f'  {name} stops at {rest[0]}, {far.min():.0f} m from its label')
        routes[name]['stops'].append([rest[0], int(far.argmin() * STEP), int(rest[2])])
        continue
    if kind == 'river':
        length, width = float(rest[1]), float(rest[2])
        line, mud, over = river([[float(v) for v in p.split(',')] for p in rest[0].split()], length, width)
        print(f'{name}: {len(line) * STEP:.0f} m, mud {mud.min():.1f} to {mud.max():.1f}, '
              f'shallowest at {line[mud.argmax()].round()}; under {sorted(set(over[over > 2.5].round(1)))[:6]}')
        print('  mud each 40 m:', *mud[::10].round(1))
        rivers[name] = {'step': STEP * 2, 'length': length, 'width': width,
                        'points': packed(np.column_stack([line[:, 0], mud, line[:, 1]]))}
        continue
    # '>' before a place: the drawn track is broken there (under a building), so cross to it on a plain curve.
    places = [(p[0] == '>', np.array([float(v) for v in p.lstrip('>').split(',')])) for p in rest[0].split()]
    near = tree.query(places[0][1])[1]
    legs, path = [], None
    for broken, p in places[1:]:
        if broken:
            i, h = path[-1]
            j = min((j for j in tree.query_ball_point(p, GOAL)), key=lambda j: np.hypot(*(P[j, :2] - p)))
            reach = np.hypot(*(P[j, :2] - P[i, :2]))
            out = way[i] * h
            k = 1 if way[j] @ out > 0 else -1
            t = np.linspace(0, 1, max(3, int(reach / STEP) + 1))[:, None]
            curve = ((2 * t**3 - 3 * t**2 + 1) * P[i] + (t**3 - 2 * t**2 + t) * reach * np.r_[out, 0]
                     + (3 * t**2 - 2 * t**3) * P[j] + (t**3 - t**2) * reach * np.r_[way[j] * k, 0])
            legs += [P[[i for i, _ in path]], curve[1:-1]]
            path = [(j, k)]
        else:
            path = path[:-1] + between([path[-1]], p) if path else between([(near, 1), (near, -1)], p)
    line = np.vstack([*legs, P[[i for i, _ in path]]])
    gaps = np.hypot(*np.diff(line[:, :2], axis=0).T)
    keep = np.r_[True, gaps > 0.3]
    line = line[keep]
    run = np.r_[0, np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))]
    even = np.arange(0, run[-1], STEP)
    line = np.column_stack([np.interp(even, run, line[:, k]) for k in range(3)])
    smooth = np.column_stack([gaussian_filter1d(line[:, k], 1.0 if k < 2 else 3.0, mode='nearest') for k in range(3)])
    smooth[[0, -1]] = line[[0, -1]]
    off = tree.query(smooth[:, :2])[0]
    d = np.diff(smooth[:, :2], axis=0)
    bend = np.degrees(np.abs(np.diff(np.unwrap(np.arctan2(d[:, 1], d[:, 0])))))
    grade = np.abs(np.diff(smooth[:, 2])) / STEP
    print(f'{name}: {run[-1]:.0f} m, longest gap {gaps.max():.1f} m, '
          f'sharpest bend {bend.max():.1f} deg in {STEP:.0f} m at {smooth[bend.argmax()].round()}, '
          f'steepest 1 in {1 / max(grade.max(), 1e-4):.0f} at {smooth[grade.argmax()].round()}')
    routes[name] = {'step': STEP * 2, 'stops': [], 'points': packed(smooth[:, [0, 2, 1]])}
    drawn[name] = smooth
    for i, q in enumerate(smooth):
        for j in tree.query_ball_point(q[:2], 2.75):
            taken[j] |= abs(P[j, 2] - q[2]) < 3
if __name__ == '__main__':
    OUT.write_text(json.dumps({'lines': routes, 'rivers': rivers}, separators=(',', ':')) + '\n')
