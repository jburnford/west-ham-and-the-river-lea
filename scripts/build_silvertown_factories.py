"""Register one Silvertown works at a time from explicit native Goad traces.

Eaves and architectural details are interpretations, not measured elevations.
Run --check to validate polygons, source coordinates, non-overlap and reported
chimney heights, and to check that the committed public data is reproducible.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'data/maps/silvertown-knight-traces.json'
REGISTRATION = ROOT / 'data/maps/silvertown-knight-registration.json'
OUTPUT = ROOT / 'docs/data/silvertown-factories.json'


def build():
    source = json.loads(SOURCE.read_text())
    registration = json.loads(REGISTRATION.read_text())
    matrix = registration['nativePixelToSceneMatrix']
    width, height = source['sourceNativePixelDimensions']

    def project(point, on_scan=True):
        assert len(point) == 2 and all(math.isfinite(v) for v in point)
        if on_scan:
            assert 0 <= point[0] <= width and 0 <= point[1] <= height
        return [round(point[0]*matrix[0][i]+point[1]*matrix[1][i]+matrix[2][i], 6) for i in range(2)]

    def ring(record, minimum_area=1):
        points = [project(p) for p in record['nativePixels']]
        polygon = Polygon(points)
        assert polygon.is_valid and polygon.area > minimum_area, record['id']
        return points

    rotation = math.atan2(matrix[0][1], matrix[0][0])
    c, s = math.cos(rotation), math.sin(rotation)
    buildings = []
    for record in source['buildings']:
        footprint = ring(record)
        centre = Polygon(footprint).centroid
        x, z = centre.x, centre.y
        local = [[(px-x)*c+(pz-z)*s, -(px-x)*s+(pz-z)*c] for px, pz in footprint]
        bounds = [[min(p[i] for p in local) for i in range(2)],
                  [max(p[i] for p in local) for i in range(2)]]
        building = {k: v for k, v in record.items() if k not in ('nativePixels', 'facade')}
        building.update(siteId=source['siteId'], sourceId=source['sourceId'],
                        footprint=footprint, renderPolygons=[{'outer': footprint, 'holes': []}],
                        x=round(x, 6), z=round(z, 6), rotation=math.degrees(rotation),
                        localBounds=bounds, width=bounds[1][0]-bounds[0][0],
                        depth=bounds[1][1]-bounds[0][1], roofAxis='x', material='brick')
        if record.get('facade'):
            facade = {k: v for k, v in record['facade'].items() if k != 'nativePixels'}
            facade['edge'] = [project(p) for p in record['facade']['nativePixels']]
            building['facade'] = facade
            building['landmarkDetails'] = {'facades': [facade['edge']]}
        buildings.append(building)
    for i, a in enumerate(buildings):
        for b in buildings[i+1:]:
            overlap = Polygon(a['footprint']).intersection(Polygon(b['footprint'])).area
            assert overlap < .01, (a['id'], b['id'], overlap)
    structures = []
    for record in source['chimneys']:
        x, z = project(record['nativePixel'])
        item = {k: v for k, v in record.items() if k != 'nativePixel'}
        if item['mappedHeightFeet']:
            assert abs(item['height']-item['mappedHeightFeet']*.3048) < 1e-9
        item.update(kind='chimney', siteId=source['siteId'], sourceId=source['sourceId'],
                    x=x, z=z, rotation=math.degrees(rotation))
        structures.append(item)
    terrain = ROOT / 'docs/data/terrain-1900.json'
    output = dict(schemaVersion=1, epoch=source['epoch'],
                  origin={'easting': 538900, 'northing': 183209},
                  crs='EPSG:27700', axes='x east; z south; metres relative to origin',
                  verticalReference=json.loads(terrain.read_text())['verticalReference'],
                  inputHashes={p.relative_to(ROOT).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                               for p in [SOURCE, REGISTRATION, terrain]},
                  interpretation=source['interpretation'],
                  provenance={'traceSha256': hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
                              'registrationSha256': hashlib.sha256(REGISTRATION.read_bytes()).hexdigest(),
                              'planSourceUrl': source['planSourceUrl'],
                              'facadeSourceUrl': source['facadeSourceUrl'],
                              'registrationCaution': registration['fit']['accuracyCaution']},
                  sites=[{'id': source['siteId'], 'name': source['name']}],
                  buildings=buildings, structures=structures, holders=[])
    for key in ['canopies', 'yards', 'unfinished', 'outdoorTanks']:
        output[key] = [{**{k: v for k, v in record.items() if k != 'nativePixels'},
                        'footprint': ring(record, .1 if key == 'outdoorTanks' else 1)} for record in source[key]]
    for canopy in output['canopies']:
        for building in buildings:
            assert Polygon(canopy['footprint']).intersection(Polygon(building['footprint'])).area < .01
    tanks = output['outdoorTanks']
    for i, tank in enumerate(tanks):
        assert tank['height'] > 0 and tank['contents'] in (None, 'water')
        for other in buildings + output['canopies'] + tanks[i+1:]:
            assert Polygon(tank['footprint']).intersection(Polygon(other['footprint'])).area < .01, (tank['id'], other['id'])
    output['tramways'] = [{**{k: v for k, v in item.items() if k != 'nativePixels'},
                           'route': [project(p) for p in item['nativePixels']],
                           'height': item['mappedClearanceFeet']*.3048} for item in source['tramways']]
    output['barrelGroups'] = [{**{k: v for k, v in item.items() if k != 'nativePixel'},
                              'position': project(item['nativePixel'])} for item in source['barrelGroups']]
    output['views'] = []
    for view in source['viewPixels']:
        def pose(values):
            # Camera poses may lie beyond the scan, including over the Thames.
            x, z = project([values[0]*width/1700, values[1]*height/1200], on_scan=False)
            return [x, values[2], z]
        output['views'].append({**view, 'position': pose(view['position']), 'target': pose(view['target'])})
    return json.dumps(output, indent=2, ensure_ascii=False)+'\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    result = build()
    if args.check:
        assert OUTPUT.read_text() == result, 'Public factory data differs from the native traces; rebuild it.'
    else:
        OUTPUT.write_text(result)
    data = json.loads(result)
    print(f"Knight: {len(data['buildings'])} non-overlapping ranges, {len(data['structures'])} chimneys, "
          f"{len(data['canopies'])} open-sided covered yard, {len(data['outdoorTanks'])} outdoor tanks; source and height checks passed.")
