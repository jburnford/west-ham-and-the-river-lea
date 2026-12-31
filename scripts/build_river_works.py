#!/usr/bin/env python3
"""The river plan of 1908 and the rivers made in the 1930s, for drawing over the landscape in the flood and work story.

1908: the Stratford back rivers that Charles Tween and John Morley proposed to make into canals, as named in
Jim Clifford, West Ham and the River Lea, chapter 6. The outlines are his own (sources/Lower_River_Lea.geojson).
1935: centre lines traced from his map of the flood relief works, which was fitted to the same outlines
(affine, about 0.79 m a pixel, 30 December 2026). The map shows the channels as they were built. Most banks fall
within about 5 m; the ends of the traced channels are less certain. The widths are read from the map.
Coordinates are the scene's: x = easting - 538900, z = 183209 - northing, in metres.
"""
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs/goods/floods/works.json'
FIT = np.array([[0.790568197, 0.000462551306, -1659.78846], [0.0026137441, 0.788556541, -1656.51319]])
to_bng = Transformer.from_crs(4326, 27700, always_xy=True)


def rivers():
    data = json.loads((ROOT / 'data/maps/lower-lea-region/sources/Lower_River_Lea.geojson').read_text())
    for f in data['features']:
        q = f['geometry']
        for part in q['coordinates'] if q['type'] == 'MultiPolygon' else [q['coordinates']]:
            lon, lat = np.array(part[0])[:, :2].T
            e, n = to_bng.transform(lon, lat)
            yield f['properties']['Name'], Polygon(np.c_[e - 538900, 183209 - n]).buffer(0)


def channel(points, width):
    """A channel from pixels on the works map: its centre line, and its width in metres."""
    p = np.c_[np.array(points, float), np.ones(len(points))] @ FIT.T
    return LineString(p).buffer(width / 2, cap_style='flat', join_style='round')


REACH = box(-1700, -1290, 300, 420)  # Carpenter's Road down to the Three Mills
NAMES = {'Waterworks River', 'City Mill River', 'Pudding Mill River', 'Bow Back River', 'Three Mill Wall River', 'Three Mills Back River'}
old = {}
for name, shape in rivers():
    if name in NAMES or name is None:
        old.setdefault(name, []).append(shape.intersection(REACH))
plan = unary_union([s for shapes in old.values() for s in shapes])

built = unary_union([
    # The Waterworks River and the Three Mills Wall River, made one wide channel
    channel([(560, 510), (640, 560), (700, 605), (770, 665), (845, 735), (905, 805), (955, 885), (1000, 965), (1040, 1060),
             (1075, 1140), (1110, 1190), (1165, 1220), (1225, 1290), (1265, 1345), (1303, 1400), (1335, 1455), (1350, 1505),
             (1350, 1560), (1334, 1602), (1280, 1660), (1245, 1705), (1238, 1745), (1255, 1800), (1275, 1850), (1290, 1905),
             (1321, 2000), (1352, 2100), (1376, 2160), (1382, 2220), (1386, 2300), (1382, 2400), (1366, 2480), (1350, 2540)], 30.5),
    # The Prescott Channel
    channel([(1385, 2165), (1440, 2200), (1500, 2232), (1560, 2272), (1602, 2316), (1632, 2366), (1645, 2420), (1650, 2500),
             (1658, 2570), (1667, 2630), (1665, 2662)], 22),
    # The City Mill River
    channel([(510, 640), (560, 690), (620, 752), (680, 815), (738, 878), (756, 925), (742, 965), (726, 1010), (715, 1100), (711, 1180),
             (725, 1222), (760, 1290), (815, 1355), (900, 1432), (985, 1482), (1012, 1530), (1062, 1588), (1112, 1640), (1146, 1692),
             (1160, 1740), (1152, 1800)], 17),
    # The new cut from the City Mills to the Bow Back River
    channel([(1222, 1738), (1182, 1782), (1150, 1822), (1100, 1862), (1040, 1896), (975, 1928), (935, 1955), (900, 2008), (875, 2070),
             (840, 2125), (785, 2205)], 17),
])
# The pool above the Three Mills stayed water.
gone = plan.intersection(box(-1700, -1290, 300, 270)).difference(built.buffer(7)).buffer(-1.5).buffer(1.5)
gone = [g for g in getattr(gone, 'geoms', [gone]) if g.area > 500]


def write(shape):
    out = []
    for g in getattr(shape, 'geoms', [shape]):
        g = g.simplify(0.6)
        if g.area > 20:
            out.append([[[round(x, 1), round(z, 1)] for x, z in ring.coords[:-1]] for ring in (g.exterior, *g.interiors)])
    return out


if __name__ == '__main__':
    result = {
        'source': 'Jim Clifford’s outlines of the rivers in the 1890s and his map of the flood relief works of the 1930s',
        'drawings': {
            '1908': [{'key': 'canal', 'label': 'Rivers to be made into canals', 'shapes': write(plan)}],
            '1935': [
                {'key': 'built', 'label': 'New, widened or straightened', 'shapes': write(built)},
                {'key': 'gone', 'label': 'Filled in or cut off', 'shapes': write(unary_union(gone))},
            ],
        },
    }
    OUT.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(OUT.stat().st_size, 'bytes;', {k: [(l['key'], len(l['shapes'])) for l in v] for k, v in result['drawings'].items()})
    print('built', round(built.area), 'm2; plan', round(plan.area), 'm2; gone', [(round(g.area), tuple(map(round, g.centroid.coords[0]))) for g in gone])
