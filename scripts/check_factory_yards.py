"""Check that interpreted yard detail preserves mapped clearances."""
import json
import math
from pathlib import Path
from shapely.geometry import Polygon, Point, LineString
from shapely.ops import unary_union
from shapely.affinity import rotate,translate
from abbey_support import station_footprints

ROOT = Path(__file__).resolve().parents[1]
def load(name):
    return json.loads((ROOT/'docs/data'/name).read_text())
def polygons(rows):
    return unary_union([Polygon(p[0], p[1:]) for p in rows])

yards = load('factory-yards.json')
plan = load('ground-plan.json')
factories = load('factory-buildings.json')
frontages = load('high-street-frontages.json')
infra = load('infrastructure.json')
buildings = unary_union([Polygon(p['outer'], p['holes'])
    for b in factories['buildings'] + frontages['buildings'] for p in b['renderPolygons']])
buildings = buildings.union(station_footprints(load('abbey-station-plan.json')))
water = unary_union([polygons(r['polygons'])
    for r in plan['rivers'] + factories['westContext']['rivers']])
roads = unary_union([LineString(r['route']).buffer(r['width']/2, cap_style=2)
    for r in infra['roads']])
holders = unary_union([Point(h['x'], h['z']).buffer(h['radius'])
    for h in factories['holders'] + [h for h in plan['neighbourhood']['holders'] if h['siteId'] != 924]])
chimneys = unary_union([Point(s['x'],s['z']).buffer(s['radius']*1.2)
    for s in factories['structures'] if s['kind']=='chimney'])
tanks = unary_union([Point(s['x'],s['z']).buffer(s['radius'])
    for s in factories['structures'] if s['kind'] in {'tank','kiln'}])
blocked = unary_union([buildings, water, roads, holders, chimneys, tanks])
used = Polygon()
stocks = routes = 0
for site in yards['sites']:
    surface = polygons(site['polygons'])
    assert surface.is_valid and surface.area > 0, site['id']
    assert surface.intersection(blocked).area < .05, ('blocked surface', site['id'])
    assert surface.intersection(used).area < .05, ('overlapping surfaces', site['id'])
    used = used.union(surface)
    stock_footprints=[]
    for route in site['wearRoutes']:
        assert surface.buffer(.03).covers(LineString(route)), ('wear route', site['id'])
        routes += 1
    for stock in site['stock']:
        # Largest group is the timber/coal stack: conservative bounding circle.
        footprint = Polygon(stock['footprint']) if 'footprint' in stock else Point(stock['x'], stock['z']).buffer(2.05)
        if stock['kind'] in ['deals','battens','boards']:
            # Reconstruct the renderer's conservative rectangular extents and
            # rotation, independently of the placement footprint in the data.
            length,width=stock['length'],stock['width']
            rectangle=Polygon([[-length/2,-width/2],[length/2,-width/2],
                               [length/2,width/2],[-length/2,width/2]])
            actual=translate(rotate(rectangle,-math.degrees(stock['angle']),origin=(0,0)),stock['x'],stock['z'])
            assert footprint.buffer(.002).covers(actual), ('stack bounds',site['id'])
            # Close rows, as in photographs of London timber yards: a man can pass between any two stacks (0.7 m),
            # and the sawmill checks below keep the tramways and the ground left clear on the 1893 plan open.
            assert all(footprint.distance(other)>.7 for other in stock_footprints), 'No way between two timber stacks'
            assert 1<=stock['height']<=4.6, ('stack height',stock['height'])
        stock_footprints.append(footprint)
        assert surface.covers(footprint), ('stock outside yard', site['id'])
        assert footprint.intersection(blocked).area < .001, ('stock obstruction', site['id'])
        assert all(footprint.distance(LineString(r)) > .9 for r in site['wearRoutes']), ('stock in circulation', site['id'])
        stocks += 1
assert stocks == yards['counts']['stockGroups']
assert routes == yards['counts']['wearRoutes']
sawmill=next(s for s in yards['sites'] if s['id']==797)
sawmill_surface=polygons(sawmill['polygons'])
assert sawmill_surface.bounds[0]<-1190, 'Sawmill parcel still clipped at former scene boundary'
for track in yards['tracks']:
    route=LineString(track['points'])
    assert route.buffer(.95).intersection(blocked).area<.01, ('Track obstruction',track['id'])
    track_surface=polygons(next(s for s in yards['sites'] if s['id']==track.get('siteId',797))['polygons'])
    if track.get('sourceNodes'):
        # Mapped junction leads continue beyond the yard parcel to the branch.
        # Connectivity, source controls, grades and formation are checked by
        # check_east_depot_tracks.py; never trim them back into isolated stubs.
        assert track['siteId']==13011 and len(track['sourceNodes'])==2
        assert route.buffer(1.2,cap_style=2).intersection(blocked).area<.01,track['id']
    else:
        assert track_surface.buffer(.02).covers(route), ('Track outside its mapped yard',track['id'])
    if 'sourceTrackId' in track:
        assert track['gauge']==1.435 and track['sleeperWidth']==2.4
    assert all(Polygon(s['footprint']).distance(route)>2.9 for s in sawmill['stock']), ('Timber obstructs track',track['id'])
wharf=json.loads((ROOT/'data/maps/sawmill-wharf.json').read_text());built=yards['sawmillWharf']
rule=wharf['timberGround'];stacks=[Polygon(s['footprint']) for s in sawmill['stock']]
for b in factories['buildings']:
    if b['siteId']!=797 or not b['id'].startswith('imperial'):continue
    clear=rule['stovesClearMetres'] if b['id']=='imperial-stoves' else rule['millClearMetres']
    shape=unary_union([Polygon(p['outer'],p['holes']) for p in b['renderPolygons']])
    assert all(shape.distance(s)>clear-.05 for s in stacks), ('stack on the clear ground of the 1893 plan',b['id'])
def lying(item,form):
    l,w=form['length']/2,form['width']/2
    return translate(rotate(Polygon([(-l,-w),(l,-w),(l,w),(-l,w)]),-math.degrees(item['angle']),origin=(0,0)),item['x'],item['z'])
hulls=[lying(b,built['bargeForm']) for b in built['barges']]
raft_form=wharf['waterside']['raftForm']
rafts=[lying(r,{'length':raft_form['length'],'width':r['logs']*(raft_form['log']+.03)}) for r in built['rafts']]
afloat=hulls+rafts
for i,hull in enumerate(afloat):
    assert water.buffer(.06).covers(hull), ('boat or raft aground',i)
    assert all(hull.distance(o)>.5 for o in afloat[:i]), 'boats or rafts touching'
assert len(built['cranes'])==2 and sum(c['house'] for c in built['cranes'])==1, 'the two cranes of 1895'
road=next(t for t in yards['tracks'] if t['id']=='wharf-crane-road')
rails=LineString([p[:2] for p in road['points']])
for c in built['cranes']:
    crane=Point(c['x'],c['z'])
    # The mapped yard stops a little short of the river wall, so the truck is tested against the water itself.
    assert sawmill_surface.contains(crane) and water.distance(crane)>c['baseRadius']+.5, 'crane not on the wharf'
    assert rails.distance(crane)<.1, 'crane off its rails'
    assert all(crane.distance(s)>c['baseRadius']+.5 for s in stacks), 'stack against a crane'
    tip=Point(crane.x+c['jibReach']*math.cos(c['heading']),crane.y-c['jibReach']*math.sin(c['heading']))
    assert water.contains(tip) and min(tip.distance(h) for h in hulls)<1, 'a jib does not reach a boat'
logs=[s for s in sawmill['stock'] if s['kind']=='logs']
assert len(logs)>8 and all(Polygon(s['footprint']).distance(water)<25 for s in logs), 'the logs of 1895 stand along the water'
lots=sorted((s['lot'],s['deals']) for s in sawmill['stock'] if 'lot' in s)
assert [d for _,d in lots]==wharf['booth']['lots'] and sum(d for _,d in lots)==6002, 'lots of June 1891'
assert 'oilwharf-6' not in {b['id'] for b in factories['buildings']}, 'Yard track misclassified as building'
print(f"{len(yards['sites'])} valid yard surfaces, {routes} clear wear routes, {stocks} stock groups ({len(stacks)} timber stacks); mapped roads, buildings, water and holders clear.")
