"""Move every geometry taken from the author's 1891-96 footprints into the NLS mosaic frame.

One-off migration (task I, 10 October 2026). The footprint registers hold outlines, holes,
source polygons and structure positions in the GeoPackage frame, 1.95 m west and 0.16 m north
of the mosaic that roads, rivers and spot heights are traced on (scripts/footprint_frame.py).
This shifts those values by (DX, DZ) and leaves everything that was traced on the mosaic itself
(map-traced buildings, map completions, yards, local Goad transfers proved to sit on the print),
records of earlier states (prior*, removed*, render-change records) and pixel or relative values.

A second pass redoes the local reconciliations that were made in the old frame:
- map-traced and kept outlines were cut back where a supplied outline sat; they are re-cut against the
  moved outlines, taking back any strip the old outline vacated beside them;
- outlines combining supplied geometry with a traced map completion keep the completion where it was
  traced and move the supplied part;
- the one supplied outline clipped against drawn water (east-north-brush-main) is clipped again.

Each register gets a top-level "footprintFrame" note, so the migration refuses to run twice.
The kept and shifted counts are written to data/maps/footprint-frame-correction.json.
Run from the repository root:  python3 scripts/shift_footprint_frame.py
"""
import glob
import json
from pathlib import Path

from shapely import set_precision
from shapely.affinity import translate
from shapely.geometry import Polygon
from shapely.ops import unary_union

from factory_map_sources import mosaic
from footprint_frame import DX, DZ

ROOT = Path(__file__).resolve().parents[1]
REGISTER = ROOT/'data/maps/footprint-frame-correction.json'

# Coordinate fields that carry GeoPackage-frame geometry.
POLYGON_KEYS = {'worldFootprint', 'worldHoles', 'sourcePolygons', 'reconciledPolygons', 'worldPolygon'}
POINT_KEYS = {'centre'}
XZ_SECTIONS = {'structures', 'additionalStructures', 'tanks', 'mappedPlants', 'holderAdjustments'}
# Sections traced on the mosaic, records of earlier states, and relative or pixel values.
SKIP_KEYS = {'removedBuildings', 'removedStructures', 'mapTracedBuildings', 'locallyTransferredBuildings',
             'directTrace', 'directMapTraces', 'yards', 'yard', 'yardEvidenceCrop', 'mapCompletion',
             'mappedWaterReconciliation', 'waterInterface', 'renderChanges', 'roadRenderChanges',
             'divisionParameters', 'goadRegistration', 'tankControls', 'comparison', 'paths', 'area'}

# Items whose stored outline was checked against the print (tile pixels, building tint and the
# item's own source polygons) and found already in the mosaic frame: keep.
KEEP = {
    'three-mills-north-footprint-alignment.json': [
        ('.buildings[0].worldFootprint', 'site419-range-1 outline already sits on the OS print (IoU with its source 0.63 as stored, 0.83 moved back; tint 0.87 vs 0.72).'),
        ('.groups[0].reconciledPolygons[0]', 'Reconciled copy of the same site419-range-1 outline.')],
    'east-channelsea-north-footprint-alignment.json': [
        ('.additionalBuildings[37]', 'east-north-abbey-south-direct: traced directly from the OS hatch and walls (its directMapTraces record), no supplied exterior.')],
    'lime-works-footprint-alignment.json': [
        ('.mappedPlants[1]', 'Circular apparatus fitted on the OS print (GeoPackage cover 0.50 as stored, 0.65 moved back; tint 0.66 vs 0.55).')],
}
# Mosaic-section records that are copies of a shifted outline: shift with it.
FORCE = {
    'east-channelsea-south-footprint-alignment.json': [
        ('.directMapTraces[0].worldFootprint', 'Copy of additionalBuildings east-875-main-direct, tied to source159 shared wall.'),
        ('.directMapTraces[0].worldHoles', 'Holes of the same outline.')],
    'east-channelsea-north-footprint-alignment.json': [
        ('.directMapTraces[0].rawWorldFootprint', 'Raw trace of east-north-hardware-main-direct, reconciled to the supplied neighbour walls and moved with its additionalBuildings copy.')],
}

FORMATS = [dict(indent=2), dict(indent=2, ensure_ascii=False), dict(indent=1), dict(indent=1, ensure_ascii=False)]


def shift_coords(v):
    # Values stored to the millimetre stay at millimetres; full-precision values keep their precision.
    move = lambda c, d: round(c+d, 3) if round(c, 3) == c else c+d
    if isinstance(v, list) and len(v) == 2 and all(isinstance(c, (int, float)) for c in v):
        return [move(v[0], DX), move(v[1], DZ)]
    if isinstance(v, list):
        return [shift_coords(x) for x in v]
    raise ValueError(v)


def migrate(path, counts):
    """Return the shifted register and its JSON format; nothing is written here."""
    text = path.read_text(encoding='utf-8')
    data = json.loads(text)
    fmt = next(f for f in FORMATS if json.dumps(data, **f)+'\n' == text)
    assert 'footprintFrame' not in data, f'{path.name} already shifted'
    keep = dict(KEEP.get(path.name, []))
    force = dict(FORCE.get(path.name, []))
    used = set()

    def shift_field(v, q):
        # Shift a coordinate field, leaving any kept element inside it as stored.
        if q in keep:
            used.add(q); counts['kept'] += 1
            return v
        if any(x.startswith(q+'[') for x in keep):
            return [shift_field(x, f'{q}[{i}]') for i, x in enumerate(v)]
        counts['shifted'] += 1
        return shift_coords(v)

    def walk(o, p, section, skipped):
        if isinstance(o, dict):
            for k, v in list(o.items()):
                q = f'{p}.{k}'
                if q in keep:
                    used.add(q); counts['kept'] += 1; continue
                if q in force:
                    o[k] = shift_coords(v); used.add(q); counts['forced'] += 1; continue
                skip = skipped or k in SKIP_KEYS or 'prior' in k.lower() or 'ixel' in k
                # Supplied source polygons are GeoPackage geometry wherever they are recorded, except in a
                # directTrace record, where they hold the outline traced on the mosaic.
                if k == 'sourcePolygons' and 'prior' not in q.lower() and '.directTrace' not in q:
                    o[k] = shift_field(v, q)
                elif not skip and k in POLYGON_KEYS | POINT_KEYS and isinstance(v, list):
                    o[k] = shift_field(v, q)
                elif not skip and section in XZ_SECTIONS and k in ('x', 'z') and isinstance(v, (int, float)):
                    o[k] = round(v + (DX if k == 'x' else DZ), 3); counts['shiftedXZ'] += 1
                elif isinstance(v, (dict, list)):
                    walk(v, q, k if isinstance(v, list) else section, skip)
        elif isinstance(o, list):
            for i, v in enumerate(o):
                q = f'{p}[{i}]'
                if q in keep:
                    used.add(q); counts['kept'] += 1; continue
                walk(v, q, section, skipped)

    walk(data, '', None, False)
    missing = (set(keep) | set(force)) - used
    assert not missing, (path.name, missing)
    data['footprintFrame'] = {'shift': [DX, DZ], 'register': 'data/maps/footprint-frame-correction.json',
                              'note': 'GeoPackage-frame geometry moved into the NLS mosaic frame on 10 October 2026 (task I).'}
    return data, fmt


def poly(item, key='worldFootprint'):
    return Polygon(item[key], item.get('worldHoles', []) if key == 'worldFootprint' else []).buffer(0)


def rings(g):
    g = set_precision(g, .001)
    parts = [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon' and q.area > .5]
    return parts


def store(item, g, report, label):
    # Keep one polygon per model; report any part dropped by the re-cut.
    parts = sorted(rings(g), key=lambda q: -q.area)
    if len(parts) > 1:
        report.append({'item': label, 'droppedAreaM2': round(sum(q.area for q in parts[1:]), 2)})
    q = parts[0]
    item['worldFootprint'] = [list(c) for c in q.exterior.coords[:-1]]
    if 'worldHoles' in item or q.interiors:
        item['worldHoles'] = [[list(c) for c in r.coords[:-1]] for r in q.interiors]
    return q


def recut(originals, registers, report, traces):
    """Second pass: redo reconciliations made against supplied outlines in the old frame."""
    names = list(registers)
    changes = []
    # 1. Supplied outline plus a traced map completion: move the supplied part only. Water re-clip.
    for name in names:
        old, new = originals[name], registers[name]
        # Supplied outline plus a traced map completion: move the supplied part only.
        corr = {b.get('modelId', b.get('id')): (a, b) for a, b in zip(old.get('buildings', []), new.get('buildings', []))}
        for ga, gb in zip(old.get('groups', []), new.get('groups', [])):
            if 'mapCompletion' in ga:
                src_old = unary_union([Polygon(p[0], p[1:]) for p in ga['sourcePolygons']])
                src_new = translate(src_old, DX, DZ)
                completion = Polygon(ga['mapCompletion']['worldPolygon'])
                exclusion = None
                if 'adjacentSourceExclusion' in ga:
                    ex = ga['adjacentSourceExclusion']['modelId']
                    hit = [b for n in names for b in registers[n].get('buildings', []) + registers[n].get('additionalBuildings', [])
                           if b.get('modelId', b.get('id')) == ex]
                    exclusion = poly(hit[0]) if hit else None
                parts = []
                for mid in ga['modelIds']:
                    a, b = corr[mid]
                    m_old = poly(a)
                    traced = unary_union([m_old.intersection(completion.buffer(.01)), m_old.difference(src_old)])
                    g = translate(m_old, DX, DZ).intersection(src_new).union(traced.difference(src_new))
                    if exclusion is not None: g = g.difference(exclusion)
                    q = store(b, g, report, f'{name} {mid}')
                    parts.append(q)
                    changes.append({'item': f'{name} {mid}', 'rule': 'supplied part moved, traced map completion kept',
                                    'areaBeforeM2': round(m_old.area, 2), 'areaAfterM2': round(q.area, 2)})
                # Seam slivers of the supplied-plus-completion outline go to the range they border most.
                whole = src_new.union(completion)
                if exclusion is not None: whole = whole.difference(exclusion)
                others = unary_union([poly(x) for sec in ('buildings', 'additionalBuildings') for x in new.get(sec, [])
                                      if x.get('modelId', x.get('id')) not in ga['modelIds'] and 'worldFootprint' in x])
                gaps = whole.difference(unary_union(parts)).difference(others)
                for piece in [q for q in getattr(gaps, 'geoms', [gaps]) if q.geom_type == 'Polygon' and q.area > 1e-4]:
                    k = max(range(len(parts)), key=lambda j: parts[j].buffer(.01).intersection(piece).area)
                    rows = [corr[mid][1] for mid in ga['modelIds']]
                    parts[k] = store(rows[k], unary_union([parts[k], piece]), report, f'{name} {ga["modelIds"][k]}')
                ref = unary_union(parts)
                gb['reconciledPolygons'] = [[[list(c) for c in q.exterior.coords[:-1]], *[[list(c) for c in r.coords[:-1]] for r in q.interiors]]
                                            for q in rings(ref)]
                gb['mapCompletion']['addedAreaM2'] = round(ref.difference(src_new).area, 6)
            if 'mappedWaterReconciliation' in ga:
                w = ga['mappedWaterReconciliation']
                water = unary_union([Polygon(p[0], p[1:]) for p in w['waterPolygons']])
                src_new = translate(unary_union([Polygon(p[0], p[1:]) for p in ga['sourcePolygons']]), DX, DZ)
                mask = water.buffer(w['clearanceMetres'])
                (mid,) = ga['modelIds']
                rows = [b for b in new.get('buildings', []) + new.get('additionalBuildings', []) if b.get('modelId', b.get('id')) == mid]
                for b in rows:
                    q = store(b, src_new.difference(mask), report, f'{name} {mid}')
                gb['reconciledPolygons'] = [[[list(c) for c in q.exterior.coords[:-1]], *[[list(c) for c in r.coords[:-1]] for r in q.interiors]]]
                gb['mappedWaterReconciliation']['sourceRemovedAreaM2'] = src_new.intersection(mask).area
                changes.append({'item': f'{name} {mid}', 'rule': 'moved supplied outline clipped again against the drawn water',
                                'sourceRemovedAreaM2': round(src_new.intersection(mask).area, 3)})

    # 2. Supplied outlines in their final moved form.
    supplied = []          # (old, new, model id) supplied building outlines across all registers
    for name in names:
        old, new = originals[name], registers[name]
        for sec in ('buildings', 'additionalBuildings'):
            for a, b in zip(old.get(sec, []), new.get(sec, [])):
                if 'worldFootprint' in a and a['worldFootprint'] != b['worldFootprint']:
                    supplied.append((poly(a), poly(b), a.get('modelId', a.get('id'))))
        # Chimney, tank and kiln bases on supplied outlines moved with them; traces hold openings for them.
        for sec in ('structures', 'additionalStructures', 'tanks', 'mappedPlants'):
            for a, b in zip(old.get(sec, []), new.get(sec, [])):
                if a.get('sourcePolygons') and a['sourcePolygons'] != b['sourcePolygons']:
                    base = lambda r: unary_union([Polygon(p[0], p[1:]).buffer(0) for p in r['sourcePolygons']])
                    supplied.append((base(a), base(b), a.get('id')))
    near = lambda g, own: [(a, b) for a, b, m in supplied if m != own and (a.intersects(g.buffer(3)) or b.intersects(g.buffer(3)))]
    # 3. Traced outlines, in turn: each takes back strips the old outlines vacated beside it, unless a moved
    # outline, another trace or an earlier claim holds them, and gives up the area the moved outlines newly
    # cover. Overlaps that existed before stay for the build's partition to resolve.
    traced_old = []
    for name in names:
        for sec in ('mapTracedBuildings', 'locallyTransferredBuildings'):
            traced_old += [(a.get('modelId'), poly(a)) for a in originals[name].get(sec, [])]
    traced_old += [(m, g) for m, g, _ in traces]
    claimed = []

    def printed_outline(item, register):
        # The item's own mosaic trace, else its register's direct trace (shared by the map-traced ranges).
        for rec in (item, register.get('directTrace')):
            if rec and 'mosaicPixels' in rec and 'mosaicBounds' in rec and (rec is item or item in register.get('mapTracedBuildings', [])):
                _, world, _ = mosaic(rec['mosaicBounds'])
                px = rec['mosaicPixels']
                rings_px = [px] if isinstance(px[0][0], (int, float)) else px
                return unary_union([Polygon(world(r)).buffer(0) for r in rings_px])
        return None

    def recut_geometry(own, t, printed=None):
        # `printed`: the outline traced on the mosaic, when its pixels are recorded. Vacated strips are taken
        # back only inside it; without it nothing is taken back (a strip beside a trace is not evidence).
        pairs = near(t, own)
        if not pairs: return None
        vacated = unary_union([a.difference(b) for a, b in pairs])
        newly = unary_union([b.difference(a) for a, b in pairs])
        reach = unary_union([t, vacated])
        held = unary_union([b for _, b in near(reach, own)] + [g for m, g in traced_old if m != own and g.intersects(reach)] + claimed)
        back = [q.difference(held).intersection(printed.buffer(.05)) for q in getattr(vacated, 'geoms', [vacated])
                if printed is not None and q.area > .05 and q.buffer(.05).intersection(t).area > .02]
        g = unary_union([t, *back]).difference(newly)
        if g.symmetric_difference(t).area < .05: return None
        claimed.extend(back)
        return g

    def recut_traced(label, a_item, b_item, printed=None, register=None):
        t = poly(a_item)
        if printed is not None and 'sharedEdgeSourceFids' in a_item and register is not None:
            # Recorded recipe: the printed outline less the supplied outlines it shares walls with, now moved.
            edges = unary_union([Polygon(p[0], p[1:]) for g in register.get('groups', [])
                                 if set(g['sourceFids']) & set(a_item['sharedEdgeSourceFids']) for p in g['sourcePolygons']])
            g = set_precision(printed, .001).difference(set_precision(edges, .001))
            if g.symmetric_difference(t).area < .05: return
            if 'sharedEdgeTrimAreaM2' in b_item:
                b_item['sharedEdgeTrimAreaM2'] = set_precision(printed, .001).difference(g).area
        else:
            g = recut_geometry(a_item.get('modelId', a_item.get('id')), t, printed)
        if g is None: return
        q = store(b_item, g, report, label)
        changes.append({'item': label, 'rule': 're-cut traced outline against moved supplied outlines',
                        'areaBeforeM2': round(t.area, 2), 'areaAfterM2': round(q.area, 2)})

    for name in names:
        old, new = originals[name], registers[name]
        copies = {x['id']: (x, y) for x, y in zip(old.get('additionalBuildings', []), new.get('additionalBuildings', []))}
        for sec in ('mapTracedBuildings', 'locallyTransferredBuildings'):
            for i, (a, b) in enumerate(zip(old.get(sec, []), new.get(sec, []))):
                twin = copies.get(a['modelId'])
                if twin and twin[0]['worldFootprint'] == a['worldFootprint']:
                    # The build takes this entry over its identical additionalBuildings copy: follow the copy.
                    b['worldFootprint'], b['worldHoles'] = twin[1]['worldFootprint'], twin[1].get('worldHoles', [])
                    if b['worldFootprint'] != a['worldFootprint']:
                        changes.append({'item': f'{name} {sec}[{i}] {a["modelId"]}', 'rule': 'follows its moved additionalBuildings copy'})
                    continue
                recut_traced(f'{name} {sec}[{i}] {a.get("modelId", a.get("id"))}', a, b, printed_outline(a, old), new)
        for path, _ in KEEP.get(name, []):
            sec, rest = path[1:].split('[', 1)
            i = int(rest.split(']')[0])
            whole_outline = rest.endswith(']') or rest.endswith('].worldFootprint')
            if sec in ('buildings', 'additionalBuildings') and whole_outline:
                recut_traced(f'{name} {sec}[{i}] {old[sec][i].get("modelId", old[sec][i].get("id"))}', old[sec][i], new[sec][i])
    # A direct-trace record holds the traced exterior less the supplied outlines in their old place: re-derive
    # it from its re-cut ranges.
    for name in names:
        trace = registers[name].get('directTrace')
        ranges = registers[name].get('mapTracedBuildings', [])
        if trace and ranges and any(c['item'].startswith(f'{name} mapTracedBuildings') for c in changes):
            whole = unary_union([poly(b) for b in ranges])
            trace['sourcePolygons'] = [[[list(c) for c in q.exterior.coords[:-1]], *[[list(c) for c in r.coords[:-1]] for r in q.interiors]]
                                       for q in rings(whole)]
            trace['frameCorrection'] = ('Re-derived in task I (10 October 2026) as the union of the re-cut map-traced ranges, '
                                        'after the supplied outlines it excludes moved into the mosaic frame.')
            changes.append({'item': f'{name} directTrace', 'rule': 'direct-trace record re-derived from its re-cut ranges'})
    # Original OS envelopes (factory-building-traces.json) that meet a moved outline get an explicit outline.
    for model, t, row in traces:
        g = recut_geometry(model, t)
        if g is None: continue
        q = store(row, g, report, f'factory-building-traces.json {model}')
        changes.append({'item': f'factory-building-traces.json {model}', 'rule': 're-cut OS envelope against moved supplied outlines',
                        'areaBeforeM2': round(t.area, 2), 'areaAfterM2': round(q.area, 2)})
    # Recorded water-interface overlaps are re-measured against the drawn rivers.
    plan = json.loads((ROOT/'docs/data/ground-plan.json').read_text())
    # The drawn rivers come from the author's river layers with their own local differences (no uniform
    # frame offset): an added outline that now reaches more than 1 m² into them is trimmed at render.
    west = json.loads((ROOT/'data/maps/factory-west-context.json').read_text())
    water = unary_union([Polygon(q[0], q[1:]) for r in plan['rivers'] + west['rivers'] for q in r['polygons']])
    for name in names:
        for a, b in zip(originals[name].get('additionalBuildings', []), registers[name].get('additionalBuildings', [])):
            if a['worldFootprint'] == b['worldFootprint'] or b.get('bankTrim') or 'waterInterface' in b:
                continue
            w0, w1 = poly(a).intersection(water).area, poly(b).intersection(water).area
            if w1 >= 1 and w0 < 1:
                b['bankTrim'] = True
                b['bankTrimEvidence'] = (f'Moved into the mosaic frame (task I), the supplied outline reaches {w1:.2f} m² into the drawn '
                                         'river, which follows the author\'s river layer; the render stops 0.12 m short of the water, '
                                         'source footprint retained.')
                changes.append({'item': f'{name} {b["id"]}', 'rule': 'bank trim at render', 'waterAreaM2': round(w1, 2)})
    for name in names:
        for b in registers[name].get('buildings', []):
            if 'waterInterface' in b:
                w = b['waterInterface']
                river = unary_union([Polygon(q[0], q[1:]) for r in plan['rivers'] if r['id'] == w['riverId'] for q in r['polygons']])
                area, before = poly(b).intersection(river).area, w['observedOverlapAreaM2']
                changes.append({'item': f'{name} {b["modelId"]}', 'rule': 'water-interface overlap re-measured',
                                'observedOverlapAreaM2': [round(before, 2), round(area, 2)]})
                w['observedOverlapAreaM2'] = area
                w['frameCorrection'] = ('Re-measured after the task I frame correction (10 October 2026); the overlap '
                                        f'recorded in the GeoPackage frame was {before:.2f} m².')
    return changes


def main():
    paths = sorted(Path(p) for p in glob.glob(str(ROOT/'data/maps/*.json'))
                   if 'london_buildings_1891' in Path(p).read_text(encoding='utf-8')
                   and not p.endswith(('abbey-station-plan.json', '-selection.json', 'woolwich-northern-connection.json',
                                       'footprint-frame-correction.json')))
    report = json.loads(REGISTER.read_text())
    report['registers'] = {}
    originals, registers, formats = {}, {}, {}
    for path in paths:
        counts = {'shifted': 0, 'shiftedXZ': 0, 'kept': 0, 'forced': 0}
        originals[path.name] = json.loads(path.read_text(encoding='utf-8'))
        registers[path.name], formats[path.name] = migrate(path, counts)
        report['registers'][path.name] = counts
    # OS envelopes not taken over by any register: candidates for a re-cut where a moved outline meets them.
    from build_factory_buildings import footprint
    import math
    taken = {b.get('modelId', b.get('id')) for r in registers.values()
             for sec in ('buildings', 'mapTracedBuildings', 'locallyTransferredBuildings', 'removedBuildings') for b in r.get(sec, [])}
    trace_files = {}
    traces = []
    city = json.loads((ROOT/'data/maps/city-mills-building-register.json').read_text())
    exact = {q['id'] for b in city['buildings'] for q in b.get('parts', [])}   # drawn from exact pixels by the build
    for file in ['factory-building-traces.json', 'west-bank-industry.json']:
        path = ROOT/'data/maps'/file
        text = path.read_text(encoding='utf-8')
        data = json.loads(text)
        trace_files[path] = (data, next(f for f in FORMATS + [dict(separators=(',', ':')), dict()] if json.dumps(data, **f)+'\n' == text))
        sources = json.loads((ROOT/'data/maps/factory-building-traces.json').read_text())['sources']
        for row in data['buildings']:
            if row['id'] in taken or row['id'] in exact: continue
            if 'worldFootprint' in row:
                pts = row['worldFootprint']
            elif 'pixelToWorld' in sources.get(row.get('source'), {}):
                pts = footprint(row, sources[row['source']])
            else:
                continue
            pts = [[float(c) for c in q] for q in pts]
            if 'footprintRotationDegrees' not in row:
                row['_angle'] = math.degrees(math.atan2(pts[1][1]-pts[0][1], pts[1][0]-pts[0][0]))
            row['_points'] = pts
            traces.append((row['id'], Polygon(pts, row.get('worldHoles', [])).buffer(0), row))
    dropped = []
    report['recut'] = recut(originals, registers, dropped, traces)
    for path, (data, fmt) in trace_files.items():
        changed = False
        for row in data['buildings']:
            pts = row.pop('_points', None); angle = row.pop('_angle', None)
            if pts is not None and 'worldFootprint' in row and row['worldFootprint'] != pts:
                changed = True
                if angle is not None: row['footprintRotationDegrees'] = round(angle, 5)
                row['footprintFrameNote'] = ('Envelope re-cut in task I (10 October 2026) where a supplied outline moved into the '
                                             'mosaic frame now meets it; see data/maps/footprint-frame-correction.json.')
        if changed:
            path.write_text(json.dumps(data, **fmt)+'\n', encoding='utf-8')
    report['recutDroppedParts'] = dropped
    for path in paths:
        path.write_text(json.dumps(registers[path.name], **formats[path.name])+'\n', encoding='utf-8')
    report['keptItems'] = {k: dict(v) for k, v in KEEP.items()}
    report['forcedItems'] = {k: dict(v) for k, v in FORCE.items()}
    REGISTER.write_text(json.dumps(report, indent=2, ensure_ascii=False)+'\n')
    total = {k: sum(c[k] for c in report['registers'].values()) for k in ['shifted', 'shiftedXZ', 'kept', 'forced']}
    print(len(paths), 'registers', total, len(report['recut']), 're-cut items;', len(dropped), 'dropped parts')


if __name__ == '__main__':
    main()
