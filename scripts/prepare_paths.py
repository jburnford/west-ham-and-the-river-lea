"""Routes for the formed footpaths (data/maps/paths.json), from the OS flood-bank lines.

The OS five-foot plan letters the Long Wall and the Short Wall and marks F.P. along them; their lines and crest readings
are in os-flood-banks.json. Each path follows its wall. Where the model's drawn water or a building stands on the
mapped line, the route takes the nearest dry line instead (a least-cost route that pays for every metre away from the
mapped one), and the register records how far it moves. Levels are the wall's own readings by chainage.

    python3 scripts/prepare_paths.py
"""
import heapq
import json
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
GRID = .25
read = lambda p: json.loads((ROOT / p).read_text())
polygons = lambda ps: unary_union([Polygon(p[0], p[1:]).buffer(0) for p in ps])

plan, network = read('docs/data/ground-plan.json'), read('docs/data/river-network.json')
works, frontages = read('docs/data/factory-buildings.json'), read('docs/data/high-street-frontages.json')
banks = {b['id']: b for b in read('data/maps/os-flood-banks.json')['banks']}
readings = {r['id']: r for r in read('data/maps/os-ground-levels.json')['readings']}
water = unary_union([polygons([p for r in plan['rivers'] for p in r['polygons']]), polygons(network['tide']['polygons'])])
buildings = unary_union([Polygon(p['outer'], p['holes']).buffer(0)
                         for b in works['buildings'] + frontages['buildings'] for p in b['renderPolygons']])
vista = frontages['vista']
south = next(c for c in vista['connections'] if c['id'] == 'wall-lane-south')
bank = vista['bank']
photo_end = [bank['samples'][-1][0] + bank['pathLandOffset'], bank['samples'][-1][1]]


def dry(points, width, water_margin=.8, wall_margin=.4):
    """The nearest line to `points` that keeps the path's half width and a margin from water and buildings."""
    line = LineString(points)
    x0, z0, x1, z1 = line.buffer(16).bounds
    xs, zs = np.arange(x0, x1, GRID), np.arange(z0, z1, GRID)
    X, Z = np.meshgrid(xs, zs)
    p = shapely.points(X, Z)
    off = shapely.distance(line, p)
    room = np.minimum(shapely.distance(water, p) - water_margin, shapely.distance(buildings, p) - wall_margin) - width / 2
    cost = 1 + .5 * off ** 1.5
    cost[(room < 0) | (off > 15)] = np.inf
    cell = lambda q: (int(round((q[1] - z0) / GRID)), int(round((q[0] - x0) / GRID)))

    def open_near(q):
        i, j = cell(q)
        ok = np.argwhere(np.isfinite(cost))
        return tuple(ok[np.argmin(((ok - [i, j]) ** 2).sum(1))])
    start, goal = open_near(points[0]), open_near(points[-1])
    best, came, queue = {start: 0}, {}, [(0, start)]
    while queue:
        d, c = heapq.heappop(queue)
        if c == goal:
            break
        if d > best[c]:
            continue
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                n = (c[0] + di, c[1] + dj)
                if (di or dj) and 0 <= n[0] < cost.shape[0] and 0 <= n[1] < cost.shape[1] and np.isfinite(cost[n]):
                    e = d + cost[n] * np.hypot(di, dj)
                    if e < best.get(n, np.inf):
                        best[n], came[n] = e, c
                        heapq.heappush(queue, (e, n))
    if goal not in came:
        raise SystemExit(f'No dry route near {points[0]} to {points[-1]}')
    route, c = [goal], goal
    while c != start:
        route.append(c := came[c])
    route = np.array([[xs[j], zs[i]] for i, j in route[::-1]])
    # Ease the grid's corners without leaving dry ground.
    route = np.array([LineString(route).interpolate(s).coords[0] for s in np.arange(0, LineString(route).length, 2)] + [route[-1]])
    clear = lambda q: water.distance(shapely.Point(q)) >= width / 2 + water_margin - .1 and buildings.distance(shapely.Point(q)) >= width / 2 + wall_margin - .1
    for _ in range(12):
        eased = route.copy()
        eased[1:-1] = (route[:-2] + 2 * route[1:-1] + route[2:]) / 4
        for k in range(1, len(route) - 1):
            if clear(eased[k]):
                route[k] = eased[k]
    return route.tolist()


def stations(route, bank_id, extra=()):
    line, b = LineString(route), banks[bank_id]
    found = sorted((round(line.project(shapely.Point(readings[r]['position'])), 1), readings[r]['sceneY'], r) for r in b['crestReadings'])
    return sorted([[s, y] for s, y, _ in found] + [[round(s % (line.length + 1), 1), y] for s, y in extra])


def path(id, name, mapped, route, levels, width, **notes):
    m, r = LineString(mapped), LineString(route)
    moved = [m.distance(r.interpolate(s)) for s in np.arange(0, r.length, 2)]
    return {'id': id, 'name': name, 'width': width, 'route': [[round(v, 2) for v in p] for p in route], 'levels': levels,
            'lengthMetres': round(r.length, 1), 'offMappedLine': {'medianMetres': round(float(np.median(moved)), 2), 'maxMetres': round(max(moved), 2)},
            **notes}


long_wall = banks['long-wall']['line']
# From the wall's bend by the Channelsea up the embankment path to the foot of the sewer bank.
north = [[-41.5, 58.0], [-40.9, 46.8], [-42.4, 27.0], [-43.4, 13.9], [-42.0, 6.8]]
long_route = long_wall + north
short_wall = banks['short-wall']['line']
short_mapped = [photo_end] + short_wall + [[-547.18, 264.23], [-548.23, 293.99]]
short_route = dry(short_mapped, 1.8)
short_route[0], short_route[-1] = photo_end, short_mapped[-1]
mill_mapped = [[p[0], p[2]] for p in south['route']]
mill_route = dry(mill_mapped, 1.3, .1, .02)
mill_route[0], mill_route[-1] = short_route[-1], mill_mapped[-1]
register = {
    'description': 'Footpaths formed level across on the banks the OS five-foot plan (1893-96) marks F.P. (author, 22 December 2026: '
                   'paths must be coherent now that readers can walk them). scripts/build_main_landscape.py forms the ground to '
                   'each route; docs/paths.js draws the worn surface. Written by scripts/prepare_paths.py.',
    'frame': 'scene x = easting - 538900, z = 183209 - northing; levels are scene y metres',
    'replaces': ['Mill Mead riverbank path', 'Mill Mead riverbank path, north of the sewer', 'Three Mills Wall lane'],
    'replacesConnections': ['wall-lane-north', 'wall-lane-south'],
    'paths': [
        path('long-wall-path', 'Long Wall path, Mill Meads', long_route, long_route,
             stations(long_route, 'long-wall', [(LineString(long_route).project(shapely.Point(-41.53, 46.83)), 3.529)]), 2.0,
             evidence='Mapped: LONG WALL with F.P. along its top, OS five-foot plan; levels are the OS readings on it. '
                      'North of (-48, 78): the embankment path to the later sewer bank, OS VIII.32 trace and reading 18.9 ft. Estimated: width.'),
        path('short-wall-path', 'Short Wall and river-wall path, Three Mills', short_mapped, short_route,
             [[0, bank['crestHeight']]] + stations(short_route, 'short-wall') + [[round(LineString(short_route).length, 1), 2.6]], 1.8,
             evidence='Mapped: SHORT WALL and the river-wall path north of it, OS five-foot plan; levels are the OS readings on them. '
                      'Moved landward where the drawn river is wider than the mapped one (offMappedLine). Joins the photograph path at its '
                      'estimated 2.05 m. Estimated: width, and the last 50 m past the wall, easing to 2.6 m.'),
        path('three-mills-river-path', 'River path, Three Mills', mill_mapped, mill_route,
             [[0, 2.6], ['end', 'ground']], 1.3,
             evidence='Continues the river-wall path to Three Mills Lane, OS five-foot plan. Narrow where the drawn river and a mill '
                      'building leave about 2 m. Estimated: levels, from the wall to the street.'),
    ],
    'overSewer': {
        'route': [[-42.0, 6.8], [-48.0, 1.0], [-51.5, -7.5], [-52.5, -18.0], [-52.0, -28.0], [-44.5, -34.0], [-36.5, -37.5], [-31.5, -38.0], [-30.8, -39.8]],
        'width': 1.3,
        'evidence': 'Interpretation, not mapped (author, 22 December 2026): a worn track over the Northern Outfall Sewer embankment, '
                    'joining the two parts of the path the embankment cut. No steps, tunnel or creep is documented.',
    },
}
for p in register['paths']:
    print(p['id'], p['lengthMetres'], 'm', p['offMappedLine'], p['levels'])
(ROOT / 'data/maps/paths.json').write_text(json.dumps(register, indent=1, ensure_ascii=False) + '\n')
