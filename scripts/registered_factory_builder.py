"""Shared, source-checked BNG factory builder; public wrappers select a register."""
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from shapely.geometry import shape, Polygon, LineString
from shapely import union_all, get_parts

def build_registered_factory(root, trace, registration_path, controls_path, neighbours):
    ROOT = Path(root)
    TRACE, REGISTRATION, CONTROLS = [ROOT/p for p in [trace, registration_path, controls_path]]
    neighbour_paths = [ROOT/p for p in neighbours]
    source = json.loads(TRACE.read_text())
    registration = json.loads(REGISTRATION.read_text())
    controls = json.loads(CONTROLS.read_text())
    assert source['crs']['properties']['name'] == 'EPSG:27700'
    origin = source['origin']
    assert origin == {'easting': 538900, 'northing': 183209}
    os = {f['properties']['sourceFid']: shape(f['geometry']) for f in controls['features']}
    for sheet in registration['sheets'].values():
        rows = sheet['controls']
        pixels = np.array([r['nativePixel'] + [1] for r in rows])
        bng = np.array([r['bng'] for r in rows])
        fitted = np.linalg.lstsq(pixels, bng, rcond=None)[0]
        assert np.max(np.abs(fitted - sheet['nativePixelToBNGMatrix'])) < 1e-7
        assert sheet['rmsMetres'] < 1
        for r in rows:
            assert os[r['osSourceFid']].distance(shape({'type': 'Point', 'coordinates': r['bng']})) < .001
        for check in sheet['independentChecks']:
            scale = sheet['pixelDimensions'][0] / sheet['workingPreviewWidth']
            points = np.array([[x*scale, y*scale, 1] for x, y in check['workingPixelEnvelope']]) @ fitted
            polygon = Polygon(points)
            coverage = polygon.intersection(os[check['osSourceFid']]).area / polygon.area
            assert abs(coverage-check['tracedAreaCoveredByOSEnvelope']) < 1e-8
            assert coverage > .9

    def local(point):
        return [round(point[0]-origin['easting'], 6), round(origin['northing']-point[1], 6)]

    output = dict(schemaVersion=1, epoch=source['epoch'], origin=origin,
                  crs='EPSG:27700', axes='x east; z south; metres relative to origin',
                  verticalReference=source['verticalReference'],
                  interpretation=source['evidenceNotes'],
                  provenance={'planSourceUrls': source.get('planSourceUrls', [
                      'https://commons.wikimedia.org/wiki/File:Insurance_Plan_of_London_East_District_Vol._G%3B_sheet_34_%28BL_152184%29.tiff',
                      'https://commons.wikimedia.org/wiki/File:Insurance_Plan_of_London_East_District_Vol._G%3B_sheet_35_%28BL_152185%29.tiff']),
                      'registrationCaution': registration['accuracyCaution']},
                  inputHashes={p.relative_to(ROOT).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                               for p in [TRACE, REGISTRATION, CONTROLS, *neighbour_paths, ROOT/'docs/data/thames-barking.json']},
                  sites=[{'id': source['siteId'], 'name': source['name']}],
                  buildings=[], structures=[], holders=[], canopies=[], unfinished=[],
                  tramways=[], barrelGroups=[], outdoorTanks=[], yards=[],
                  railways=[], galleries=[], loadingPlatforms=[], views=[])
    if source.get('independentEnvelopeChecks'):
        path = ROOT/source['independentEnvelopeChecks']
        checks = json.loads(path.read_text())
        output['inputHashes'][path.relative_to(ROOT).as_posix()] = hashlib.sha256(path.read_bytes()).hexdigest()
        envelopes = {f['properties']['sourceFid']: shape(f['geometry']) for f in checks['features']}
        traces = {f['properties']['id']: shape(f['geometry']) for f in source['features']}
        for row in checks['checks']:
            polygon = traces[row['building']]
            coverage = polygon.intersection(envelopes[row['osSourceFid']]).area/polygon.area
            assert abs(coverage-row['tracedAreaCoveredByOSEnvelope']) < 1e-8
            assert coverage >= row['minimumCoverage'], row['building']
        output['independentEnvelopeChecks'] = checks['checks']
    ids = set()
    for feature in source['features']:
        record = feature['properties']
        ident = record['id']
        assert ident not in ids
        ids.add(ident)
        kind = record['kind']
        sheet = registration['sheets'][record['sourceId'].replace('goad-', '')]
        native = record['nativePixels']
        w, h = sheet['pixelDimensions']
        assert all(0 <= x <= w and 0 <= y <= h for x, y in native), ident
        projected = np.array([p+[1] for p in native]) @ np.array(sheet['nativePixelToBNGMatrix'])
        geometry = shape(feature['geometry'])
        assert geometry.is_valid and not geometry.is_empty, ident
        original = list(geometry.exterior.coords)[:-1] if geometry.geom_type == 'Polygon' else list(geometry.coords)
        assert np.max(np.abs(projected-original)) < 1e-5, ident
        item = {k: v for k, v in record.items() if k not in ['nativePixels', 'kind']}
        item['siteId'] = source['siteId']
        if kind in ['building', 'yard', 'platform', 'tank', 'canopy', 'process-tower', 'drying-frame', 'unfinished-pier']:
            footprint = [local(p) for p in original]
            assert geometry.area > .1, ident
            item['footprint'] = footprint
            if kind == 'building':
                matrix = sheet['nativePixelToBNGMatrix']
                angle = math.atan2(-matrix[0][1], matrix[0][0])
                c, s = math.cos(angle), math.sin(angle)
                centre = geometry.centroid
                x, z = local([centre.x, centre.y])
                points = [[(px-x)*c+(pz-z)*s, -(px-x)*s+(pz-z)*c] for px, pz in footprint]
                bounds = [[min(p[i] for p in points) for i in range(2)],
                          [max(p[i] for p in points) for i in range(2)]]
                item.update(x=x, z=z, rotation=math.degrees(angle), localBounds=bounds,
                            width=bounds[1][0]-bounds[0][0], depth=bounds[1][1]-bounds[0][1],
                            renderPolygons=[{'outer': footprint, 'holes': []}],
                            roofAxis=item.get('roofAxis', 'x'), material=item.get('material', 'brick'))
                if item.get('mappedEavesFeet'):
                    assert abs(item['height']-item['mappedEavesFeet']*.3048) < 1e-10
                else:
                    assert item['heightEvidence'].startswith('Explicit estimate'), ident
                output['buildings'].append(item)
            else:
                if item.get('mappedHeightFeet'):
                    assert abs(item['height']-item['mappedHeightFeet']*.3048) < 1e-10
                key = {'yard': 'yards', 'platform': 'loadingPlatforms', 'tank': 'outdoorTanks', 'canopy': 'canopies', 'process-tower': 'processTowers', 'drying-frame': 'dryingFrames', 'unfinished-pier': 'unfinishedPiers'}[kind]
                output.setdefault(key, []).append(item)
        elif kind in ['railway', 'gallery', 'overhead-route']:
            item['route'] = [local(p) for p in original]
            key = {'railway': 'railways', 'gallery': 'galleries', 'overhead-route': 'overheadRoutes'}[kind]
            output.setdefault(key, []).append(item)
        elif kind == 'chimney':
            item.update(kind='chimney', x=local(original[0])[0], z=local(original[0])[1], rotation=item.get('rotation', 0))
            if item.get('mappedHeightFeet'):
                assert abs(item['height']-item['mappedHeightFeet']*.3048) < 1e-10
            else:
                assert item['heightEvidence'].startswith('Explicit estimate'), ident
            output['structures'].append(item)
        else:
            raise AssertionError(kind)

    buildings = output['buildings']
    knight = {'buildings': [b for path in neighbour_paths for b in json.loads(path.read_text())['buildings']]}
    knight_by_id = {b['id']: b for b in knight['buildings']}
    output['sheetJoinTrims'] = []
    for building in buildings:
        rule = building.get('renderJoinExclusions')
        if not rule:
            continue
        original = Polygon(building['footprint'])
        exclude = union_all([Polygon(knight_by_id[k]['footprint']) for k in rule['buildingIds']])
        trimmed = original.difference(exclude)
        removed = original.area-trimmed.area
        assert 0 < removed < rule['maximumAreaM2']
        building['renderPolygons'] = [{'outer': list(p.exterior.coords)[:-1], 'holes': [list(h.coords)[:-1] for h in p.interiors]} for p in get_parts(trimmed)]
        output['sheetJoinTrims'].append({'building': building['id'], 'removedAreaM2': removed, 'evidence': rule['evidence']})
    def rendered(building):
        return union_all([Polygon(p['outer'], p['holes']) for p in building.get('renderPolygons', [{'outer': building['footprint'], 'holes': []}])])
    for i, a in enumerate(buildings):
        pa = rendered(a)
        for b in buildings[i+1:] + knight['buildings']:
            overlap = pa.intersection(rendered(b)).area
            assert overlap < .01, (a['id'], b['id'], overlap)
    for tank in output['outdoorTanks']:
        assert all(Polygon(tank['footprint']).intersection(Polygon(b['footprint'])).area < .01 for b in buildings), tank['id']
    output['railBuildingIntersections'] = []
    for rail in output['railways']:
        line = LineString(rail['route'])
        for b in buildings + knight['buildings']:
            overlap = line.intersection(rendered(b).buffer(.75)).length
            if overlap > .01:
                output['railBuildingIntersections'].append({'rail': rail['id'], 'building': b['id'], 'length': overlap})
    assert not output['railBuildingIntersections'], output['railBuildingIntersections']
    thames = json.loads((ROOT/'docs/data/thames-barking.json').read_text())
    water = union_all([Polygon(p[0], p[1:]) for p in thames['waterPolygons']])
    assert all(rendered(b).intersection(water).area < .01 for b in buildings), 'A factory range overlaps mapped Thames water'
    if output.get('unfinishedPiers'):
        output['pierWaterCoverage'] = []
        for pier in output['unfinishedPiers']:
            polygon = Polygon(pier['footprint'])
            coverage = polygon.intersection(water).area/polygon.area
            assert coverage > .9, (pier['id'], 'Mapped pier is on dry ground', coverage)
            output['pierWaterCoverage'].append({'id': pier['id'], 'coverage': coverage})
    for view in source['views']:
        output['views'].append({k: v for k, v in view.items() if k not in ['positionY', 'targetY', 'priorPositionY']})
        output['views'][-1]['position'] = [local(view['position'])[0], view['positionY'], local(view['position'])[1]]
        output['views'][-1]['target'] = [local(view['target'])[0], view['targetY'], local(view['target'])[1]]
        if view.get('priorPosition'):
            output['views'][-1]['priorPosition'] = [local(view['priorPosition'])[0], view.get('priorPositionY', view['positionY']), local(view['priorPosition'])[1]]
        if view.get('priorTarget'):
            output['views'][-1]['priorTarget'] = [local(view['priorTarget'])[0], view['targetY'], local(view['priorTarget'])[1]]
    return json.dumps(output, indent=2, ensure_ascii=False)+'\n'

