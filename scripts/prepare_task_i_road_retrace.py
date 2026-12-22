"""Re-read the roads that were fitted to the old footprint frame (task I follow-up, 11 October 2026).

Task I moved the author's 1891-96 footprints 1.95 m east and 0.16 m north onto the NLS OS five-foot
mosaic (scripts/footprint_frame.py). Several road controls had been nudged to clear the footprints
where they used to sit, so the moved buildings now reach into those streets. Each stretch below was
re-read on the mosaic: a lateral fit of each local corridor piece against the printed building tint and
the moved outlines, cross-sections for walls and dotted kerbs, then a visual check of every candidate
on the print with the street lettering. Only the listed controls move; junction ends, bridge-span
controls and everything else are kept. Prior values are stored in each record ("taskIRetrace"), so the
script refuses to run twice.
Run from the repository root:  python3 scripts/prepare_task_i_road_retrace.py
"""
import json
import math
from pathlib import Path

from pyproj import Transformer
from shapely.geometry import LineString, Point

from factory_map_sources import SHIFT, TO_MERCATOR, mosaic

ROOT = Path(__file__).resolve().parents[1]
DATE = '11 October 2026'

# road name -> {control index: new [x, z]}
MOVED = {
    'Sugar House Lane': {
        2: [-715.502, -99.726], 4: [-730.961, -71.083], 5: [-733.469, -61.786], 6: [-736.025, -52.24],
        7: [-737.702, -43.468], 8: [-735.312, -25.209], 11: [-716.547, 69.328], 12: [-712.06, 82.334],
        13: [-704.742, 97.689]},
    'Warton Road — Stratford Marsh section': {
        0: [-701.493, -992.485], 1: [-701.043, -987.98], 2: [-702.041, -985.616], 3: [-701.856, -983.691],
        4: [-703.511, -981.389], 5: [-723.946, -944.75], 6: [-724.445, -942.515], 7: [-729.885, -934.154],
        8: [-744.806, -907.382], 9: [-748.248, -899.694], 10: [-754.421, -874.813]},
    'Marshgate Lane — northern arm': {
        0: [-866.162, -200.212], 1: [-863.304, -206.94], 2: [-856.869, -215.869], 3: [-845.689, -224.184],
        4: [-838.675, -228.841], 5: [-838.722, -234.663], 7: [-875.494, -274.405], 8: [-903.48, -301.479],
        9: [-927.149, -327.372], 10: [-932.019, -337.308]},
    'Cook’s Road': {
        1: [-1188.6, -100.545], 2: [-1144.845, -67.17], 3: [-1124.743, -53.057], 4: [-1098.423, -37.669], 5: [-1068.151, -20.203], 6: [-1047.867, -12.951],
        7: [-1025.323, -6.023], 8: [-1008.57, -1.852]},
    'Marshgate Lane — north of the sewer': {
        17: [-1228.336, -658.833], 18: [-1233.767, -665.466]},
}
REVIEWS = {
    'Sugar House Lane': 'Controls 2 and 4-8 (Hodson Street to the cooperage) and 11-13 (printing works) had been '
        'set 1-2 m west to clear the footprints in their old frame. Re-read on the print between the moved '
        'Oil and Colour Works frontage and the opposite works, with the street lettering on the centre: '
        '0.9-2.0 m east. Width 5.2 m, ends and the Kendrick controls retained.',
    'Warton Road — Stratford Marsh section': 'The task H kerb trace north of control 10 hugged the western frontage '
        'in the old frame. Re-centred between the moved Chemical Works frontage and the Hudson Bay Works on the '
        'print: 1.1-3.0 m east. Controls 5 and 6 (2 m apart) move together; the southern controls are kept.',
    'Marshgate Lane — northern arm': 'Controls 7-9 ran diagonally through the Brush and Fibre Works ranges (already '
        'trimmed at render on main). Re-read on the print: the lane runs along the works frontage with the '
        'MARSHGATE LANE lettering on it, 2.3-6.5 m north-east of the old controls. Controls 0-5 (the south gate '
        'bend and free lane head) crossed the moved fibre works rooms and south range; re-read 1.4-2.2 m '
        'south-east into the printed lane, kept 1.1 m clear of the Brush works where the lane narrows. Control 10 '
        'moved 1.2 m north-east: the print puts the lane\'s west edge on the site791-814 frontage and widens to '
        'the east. Width 7 m and control 6 kept.',
    'Cook’s Road': 'Controls 1-8 re-read between the printed road lines, dotted kerbs and the COOK\'S ROAD lettering: '
        '1.0-1.8 m north, clear of the moved oil wharf and Cook houses on the south side. Control 0 (the road '
        'end) and controls 9-11 (shared with the provisional Hunts Lane deck) are kept.',
    'Marshgate Lane — north of the sewer': 'Lane head re-centred 0.4 m between the walls the print shows 6.0 m apart '
        '(no footway). See the clearance review for the moved building on its west side.',
}
WIDTHS = {
    'Marshgate Lane': (4.8, 'OS cross-sections at controls 2-9: walls 6.8-7.4 m apart, dotted kerbs 3.4-4.8 m apart '
        'on the existing centreline. The interpreted 7 m carriageway was the wall-to-wall width; with the '
        'moved frontages its 1.1 m shoulders entered the houses. Carriageway 4.8 m between the kerbs; the '
        'provisional deck keeps its 7 m width.'),
}
CLEARANCE = {
    'Marshgate Lane — north of the sewer': dict(modelIds=['b868-infill-10139'], shoulderWidth=0,
        evidence='The print shows the lane wall to wall, 6.0 m at the lane head, with no footway; the moved '
                 'building fronts the lane directly. Carriageway width kept; no shoulder on this frontage.'),
}
ATTACH = {  # road -> (end index, moved road it starts or ends on)
    'Sugar House Lane works passage': (0, 'Sugar House Lane')}
ABBEY_LOOP = {  # Abbey front loop path, control index -> new scene [x, z]
    10: [-208.116, 29.205], 11: [-215.352, 23.559]}
ABBEY_REVIEW = ('Controls 10-11 moved 1.4-2.0 m north-east along the dotted walk, off the moved support building '
                'the old controls crossed for 7 m. The rest of the loop is unchanged.')


def write(path, data):
    (ROOT/path).write_text(json.dumps(data, indent=2)+'\n')


def retrace_roads():
    path = 'data/maps/district-road-traces.json'
    data = json.loads((ROOT/path).read_text())
    roads = {r['name']: r for r in data['roads']}
    assert not any('taskIRetrace' in r for r in data['roads']), 'already applied'
    for name in sorted(set(MOVED) | set(WIDTHS) | set(CLEARANCE)):
        road = roads[name]
        record = dict(date=DATE, priorPoints=[list(p) for p in road['points']])
        if 'sourcePixels' in road:
            record['priorSourcePixels'] = road['sourcePixels']
        if name in MOVED:
            for i, point in MOVED[name].items():
                assert math.dist(point, road['points'][i]) < 7, (name, i)
                road['points'][i] = point
            record['changedIndices'] = sorted(MOVED[name])
            record['review'] = REVIEWS[name]
        if name in WIDTHS:
            width, evidence = WIDTHS[name]
            record.update(priorWidth=road['width'], widthReview=evidence)
            for span in road.get('bridgeSpans', []):
                span.setdefault('width', road['width'])
            road['width'] = width
        if name in CLEARANCE:
            road.setdefault('buildingClearanceReviews', []).append(CLEARANCE[name])
            record['clearanceReview'] = 'added for '+', '.join(CLEARANCE[name]['modelIds'])
        finish(road, record)
    # Roads that start or end on a moved road keep their junction: the end control goes to the nearest
    # point of the re-read centreline.
    for name, (index, target) in ATTACH.items():
        road = roads[name]
        record = dict(date=DATE, priorPoints=[list(p) for p in road['points']])
        if 'sourcePixels' in road:
            record['priorSourcePixels'] = road['sourcePixels']
        line = LineString(roads[target]['points'])
        end = line.interpolate(line.project(Point(road['points'][index])))
        assert math.dist(road['points'][index], [end.x, end.y]) < 3, name
        road['points'][index] = [round(end.x, 3), round(end.y, 3)]
        record.update(changedIndices=[index % len(road['points'])],
                      review=f'Junction control kept on {target} after its task I re-read.')
        finish(road, record)
    write(path, data)


def finish(road, record):
    if 'sourceBounds' in road and 'sourcePixels' in road:
        _, _, pixel = mosaic(road['sourceBounds'])
        road['sourcePixels'] = pixel(road['points']).round(3).tolist()
    elif 'sourcePixels' in road:
        assert road['sourceMosaic'] == 'm18_131060_87140'
        step = 2*SHIFT/(2**18*256)
        projected = [TO_MERCATOR.transform(538900+x, 183209-z) for x, z in road['points']]
        road['sourcePixels'] = [[round((x+SHIFT)/step-131060*256, 3), round((SHIFT-y)/step-87140*256, 3)]
                                for x, y in projected]
    if 'priorPoints' in record and record['priorPoints'] == road['points']:
        del record['priorPoints']
    road['taskIRetrace'] = record


def retrace_abbey_loop():
    path = 'data/maps/abbey-supporting-buildings.json'
    data = json.loads((ROOT/path).read_text())
    loop = next(p for p in data['paths'] if p['name'] == 'Abbey front loop')
    assert 'taskIRetrace' not in loop, 'already applied'
    reg = data['pathRegistration']
    size = reg['tileSize'] * 2**reg['zoom']
    circumference = 2 * math.pi * 6378137
    project = Transformer.from_crs(27700, 3857, always_xy=True)
    prior = [list(p) for p in loop['mosaicPixels']]
    for i, (x, z) in ABBEY_LOOP.items():
        mx, my = project.transform(538900+x, 183209-z)
        gx, gy = (mx/circumference+.5)*size, (.5-my/circumference)*size
        loop['mosaicPixels'][i] = [round(gx-reg['tileX']*reg['tileSize'], 2), round(gy-reg['tileY']*reg['tileSize'], 2)]
    loop['taskIRetrace'] = dict(date=DATE, priorMosaicPixels=prior, changedIndices=sorted(ABBEY_LOOP), review=ABBEY_REVIEW)
    write(path, data)


if __name__ == '__main__':
    retrace_roads()
    retrace_abbey_loop()
    print('Re-read', len(MOVED), 'district roads,', len(WIDTHS), 'width and', len(CLEARANCE),
          'clearance review,', len(ATTACH), 'junction; Abbey front loop controls', sorted(ABBEY_LOOP))
