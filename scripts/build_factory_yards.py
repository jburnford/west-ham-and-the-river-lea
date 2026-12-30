"""Interpret working surfaces inside mapped parcels; keep mapped routes clear."""
import json
import math
import random
from pathlib import Path
from shapely.geometry import Polygon,LineString,Point
from shapely.affinity import rotate,translate
from shapely.geometry import box
from shapely import STRtree,prepare,intersects
from shapely.ops import unary_union,nearest_points,linemerge
from abbey_support import station_footprints
from victoria_stone_grid import build_victoria_stone_grid

ROOT=Path(__file__).resolve().parents[1]
load=lambda path:json.loads((ROOT/path).read_text())
def parts(g):return [p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and p.area>3]
def rings(g):return [[[list(q) for q in r.coords] for r in [p.exterior,*p.interiors]] for p in parts(g)]

DEAL=(.2794,.0762)   # 11 by 3 inches, the section of most Quebec pine deals sold here in 1891

def sawmill_clear(wharf,water,buildings,tracks):
    """Ground the 1893 plan leaves white, with the tramways and the wharf edge (data/maps/sawmill-wharf.json)."""
    rule=wharf['timberGround'];clear=[water.buffer(rule['wharfEdgeClearMetres'])]
    for b in buildings:
        shape=unary_union([Polygon(p['outer'],p['holes']) for p in b['renderPolygons']])
        margin=(rule['stovesClearMetres'] if b['id']==wharf['kilns']['buildingId'] else
                rule['otherBuildingsClearMetres'] if b['siteId']!=797 or not b['id'].startswith('imperial') else rule['millClearMetres'])
        clear.append(shape.buffer(margin))
    crane=Point(wharf['craneSpace1893']['x'],wharf['craneSpace1893']['z']);edge=nearest_points(crane,water)[1]
    clear.append(LineString([crane,edge]).buffer(rule['craneClearMetres']))
    clear+=[LineString(t['points']).buffer(rule['trackClearMetres']) for t in tracks]
    return unary_union(clear)

def wharf_edge(water,parcel):
    """The water's edge along the yard, from the road bridge northward."""
    edge=water.boundary.intersection(parcel.buffer(3))
    lines=[g for g in getattr(edge,'geoms',[edge]) if g.length>1]
    quay=linemerge(lines) if len(lines)>1 else lines[0]
    if quay.geom_type!='LineString':quay=max(quay.geoms,key=lambda g:g.length)
    if quay.coords[0][1]<quay.coords[-1][1]:quay=LineString(list(quay.coords)[::-1])
    return quay

def beside(quay,water,along,half):
    """Middle, direction along the wharf and direction over the water of a stretch of the wharf."""
    a,c=quay.interpolate(along-half),quay.interpolate(along+half)
    dx,dz=c.x-a.x,c.y-a.y;n=math.hypot(dx,dz);dx/=n;dz/=n
    side=(-dz,dx);mid=((a.x+c.x)/2,(a.y+c.y)/2)
    if not water.contains(Point(mid[0]+side[0]*4,mid[1]+side[1]*4)):side=(dz,-dx)
    return mid,(dx,dz),side

def crane_road(wharf,water,parcel):
    """Rails along the wharf for the travelling cranes (view of 1895)."""
    quay=wharf_edge(water,parcel);points=[]
    for k in range(21):
        mid,_,side=beside(quay,water,3+k*(quay.length-6)/20,2)
        points.append([round(mid[i]-side[i]*wharf['waterside']['railFromEdge'],3) for i in (0,1)])
    return points

def log_stacks(free,clear,wharf,water,parcel):
    """Tall stacks of logs in rows along the water, end on and lengthwise by turns (view of 1895)."""
    quay=wharf_edge(water,parcel);w=wharf['waterside'];safe=free.buffer(-.6).difference(clear);rng=random.Random(18950223);out=[]
    for row in range(w['logRows']):
        near=w['logsFromEdge']+row*(w['logRowDepth']+1.6);along=4;ends=row==0
        while along<quay.length-4:
            log=round(rng.uniform(.45,.72),2);wide=rng.uniform(6,9) if ends else rng.uniform(5.6,6.8);deep=rng.uniform(5.2,6.2) if ends else rng.uniform(4.2,5.4)
            across=max(6,round((wide if ends else deep)/(log+.02)));size=across*(log+.02)
            if ends:wide=size
            else:deep=size
            if along+wide/2>quay.length-3:break
            mid,(dx,dz),side=beside(quay,water,along+wide/2,wide/2)
            x,z=[mid[i]-side[i]*(near+deep/2) for i in (0,1)]
            spot=translate(rotate(box(-wide/2,-deep/2,wide/2,deep/2),math.degrees(math.atan2(dz,dx)),origin=(0,0)),x,z)
            if not safe.covers(spot) or any(spot.distance(Polygon(o['footprint']))<.7 for o in out):along+=.5;continue
            way=side if ends else (dx,dz)
            out.append({'x':round(x,3),'z':round(z,3),'kind':'logs','lay':'ends' if ends else 'sides','log':log,'across':across,
              'high':max(4,round(rng.uniform(3.4,5.1)/log)),'angle':round(-math.atan2(way[1],way[0]),4),'length':round(deep if ends else wide,2),
              'width':round(size,3),'height':0,'shade':rng.randrange(3),'footprint':[[round(v,3) for v in p] for p in spot.exterior.coords]})
            out[-1]['height']=round(out[-1]['high']*log,2);along+=wide+rng.uniform(.8,1.3);ends=rng.random()<.5 if len(out)>2 else not ends
    for n,(x,z) in enumerate(w['looseLogs']):
        a=math.radians(-28);spot=translate(rotate(box(-2.4,-.75,2.4,.75),math.degrees(-a),origin=(0,0)),x,z)
        out.append({'x':x,'z':z,'kind':'logs','lay':'loose','log':.72,'across':2,'high':2-n%2,'angle':round(a,4),'length':4.8,'width':1.5,'height':1.44,'shade':n%3,
          'footprint':[[round(v,3) for v in p] for p in spot.exterior.coords]})
    return out

def sawmill_stock(free,clear,wharf,logs):
    """Close rows of stacks, ends to the alleys, over the ground hatched as timber on the 1893 plan.

    Rows follow the yard tramways. In each row the stacks stand side by side with an alley a man can pass;
    every second gap between rows is wide enough to work in. Nine stacks close together hold the lots of June 1891.
    """
    angle=36.5;safe=free.buffer(-1).difference(clear).difference(unary_union([Polygon(o['footprint']) for o in logs]).buffer(1.1))
    local=rotate(safe,-angle,origin=(0,0));xmin,zmin,xmax,zmax=local.bounds
    rng=random.Random(7971900);objects=[]
    depth,row,z=5.2,0,math.floor(zmin)
    while z<zmax:
        x=xmin+rng.uniform(0,2)
        while x<xmax:
            wide=rng.choice([12,13,14,14,15]);width=wide*(DEAL[0]+.02)
            length=rng.choice([3.66,3.81,3.96,4.27,4.88,5.18])
            spot=box(x,z+(depth-length)/2,x+width,z+(depth+length)/2)
            if not local.covers(spot.buffer(.1)):x+=.4;continue
            x+=width+rng.uniform(.8,1.1)
            if rng.random()<.05:continue   # a place just cleared
            kind=rng.choices(['deals','battens','boards'],[.62,.2,.18])[0]
            height=rng.uniform(1.2,2.2) if rng.random()<.14 else rng.uniform(2.7,4.4)
            spot=rotate(spot,angle,origin=(0,0));centre=spot.centroid
            objects.append({'x':round(centre.x,3),'z':round(centre.y,3),'kind':kind,'angle':round(math.pi/2-math.radians(angle),4),
              'length':length,'width':round(width,3),'height':round(height,2),'shade':rng.randrange(4),
              'footprint':[[round(v,3) for v in p] for p in spot.exterior.coords]})
        row+=1;z+=depth+(1.0 if row%2 else 3.2)
    crane=Point(wharf['craneSpace1893']['x'],wharf['craneSpace1893']['z']);lots=wharf['booth']
    roomy=[o for o in objects if o['width']>=round(lots['dealsWide']*(DEAL[0]+.02),3) and o['length']>=3.81]
    # The nine stand together: the closest group of stacks, counting the walk from the crane a third as much.
    apart=lambda a,b:math.hypot(a['x']-b['x'],a['z']-b['z'])
    groups=[sorted(roomy,key=lambda o:apart(o,c))[:len(lots['lots'])] for c in roomy]
    near=min(groups,key=lambda g:sum(apart(g[0],o) for o in g)/len(g)+Point(g[0]['x'],g[0]['z']).distance(crane)/3)
    near.sort(key=lambda o:Point(o['x'],o['z']).distance(crane))
    for n,(o,deals) in enumerate(zip(near,lots['lots'])):
        width=lots['dealsWide']*(DEAL[0]+.02);courses=math.ceil(deals/lots['dealsWide'])
        o.update(kind='deals',length=3.81,width=round(width,3),height=round((deals//lots['dealsWide'])*(DEAL[1]+.0035),2),shade=1,lot=n+1,deals=deals)
        spot=translate(rotate(box(-width/2,-3.81/2,width/2,3.81/2),angle,origin=(0,0)),o['x'],o['z'])
        o['footprint']=[[round(v,3) for v in p] for p in spot.exterior.coords]
    return objects

def moored(quay,water,item,length,width):
    """A boat or raft lying along the wharf: 'along' metres from the road bridge, its middle at least 'offset' from the edge."""
    half=length/2;mid,(dx,dz),side=beside(quay,water,item['along'],half)
    for step in range(120):
        off=item['offset']+(step//2+1)*.1*(-1 if step%2 else 1)*(step>0)
        x,z=mid[0]+side[0]*off,mid[1]+side[1]*off
        hull=translate(rotate(box(-half,-width/2,half,width/2),math.degrees(math.atan2(dz,dx)),origin=(0,0)),x,z)
        if water.buffer(.05).covers(hull):return {'x':round(x,3),'z':round(z,3),'angle':round(-math.atan2(dz,dx),4)}
    raise AssertionError(('does not fit the channel',item))

def waterside(wharf,water,parcel):
    quay=wharf_edge(water,parcel);w=wharf['waterside'];form=wharf['bargeForm'];cranes=[]
    for c in w['cranes']:
        mid,(dx,dz),side=beside(quay,water,c['along'],2)
        cranes.append({**w['craneForm'],'x':round(mid[0]-side[0]*w['railFromEdge'],3),'z':round(mid[1]-side[1]*w['railFromEdge'],3),
          'heading':round(-math.atan2(side[1],side[0]),4),'road':round(-math.atan2(dz,dx),4),'house':c['house']})
    return {'cranes':cranes,'barges':[{**moored(quay,water,b,form['length'],form['width']),'load':b['load']} for b in wharf['barges']],
      'rafts':[{**moored(quay,water,f,w['raftForm']['length'],f['logs']*(w['raftForm']['log']+.03)),'logs':f['logs']} for f in w['rafts']],'raftForm':w['raftForm']}

def name_board(wharf,factories):
    """The board stands over the river end of its building, facing the bridge."""
    spec=wharf['nameBoard'];b=next(b for b in factories['buildings'] if b['id']==spec['buildingId']);turn=math.radians(b['rotation'])
    v=b['localBounds'][1][1]-1.2;x,z=b['x']-v*math.sin(turn),b['z']+v*math.cos(turn)
    return {'x':round(x,3),'z':round(z,3),'angle':round(-turn,4),**{k:spec[k] for k in ('lines','width','height','bottom')}}

def kiln_chimneys(wharf,factories):
    """Chimneys on the gable that faces the photographer: the south-west end of the stoves."""
    spec=wharf['kilns'];b=next(b for b in factories['buildings'] if b['id']==spec['buildingId'])
    (x0,z0),(x1,z1)=b['localBounds'];turn=math.radians(b['rotation'])
    out=[]
    for c in spec['chimneys']:
        ends=[]
        for u in (x0+.75,x1-.75):
            v=z0+(z1-z0)*c['fraction']
            ends.append((b['x']+u*math.cos(turn)-v*math.sin(turn),b['z']+u*math.sin(turn)+v*math.cos(turn)))
        x,z=max(ends,key=lambda p:p[1]-p[0])   # south-west: larger z, smaller x
        out.append({'x':round(x,3),'z':round(z,3),'angle':round(-turn,4),'width':spec['chimneyWidth'],'top':spec['chimneyTop']})
    return out

COAL_YARD_ID=9101   # data/maps/abbey-mills-coal.json; not a ground-plan site id


def build():
    plan=load('docs/data/ground-plan.json');factories=load('docs/data/factory-buildings.json')
    frontages=load('docs/data/high-street-frontages.json');infra=load('docs/data/infrastructure.json')
    names={s['id']:s['name'] for s in factories['sites']}
    buildings=unary_union([Polygon(p['outer'],p['holes']) for b in factories['buildings']+frontages['buildings'] for p in b['renderPolygons']])
    buildings=buildings.union(station_footprints(load('docs/data/abbey-station-plan.json')))
    live_holders=factories['holders']+[h for h in plan['neighbourhood']['holders'] if h['siteId']!=924]
    holders=unary_union([Point(h['x'],h['z']).buffer(h['radius']+.5) for h in live_holders])
    water=unary_union([Polygon(p[0],p[1:]) for r in plan['rivers']+factories['westContext']['rivers'] for p in r['polygons']])
    roads=unary_union([LineString(r['route']).buffer(r['width']/2+.4,cap_style=2) for r in infra['roads']])
    route_lines=unary_union([LineString(r['route']) for r in infra['roads']])
    chimneys=unary_union([Point(s['x'],s['z']).buffer(s['radius']*1.2+.25)
                         for s in factories['structures'] if s['kind']=='chimney'])
    oil=load('data/maps/oil-wharf-footprint-alignment.json')
    sugar=load('data/maps/sugar-house-footprint-alignment.json')
    west_sugar=load('data/maps/west-sugar-footprint-alignment.json')
    crystal_barber=load('data/maps/crystal-barber-footprint-alignment.json')
    tanks=unary_union([Point(s['x'],s['z']).buffer(s['radius']+.3)
                      for s in factories['structures'] if s['kind'] in {'tank','kiln'}])
    blocked=buildings.buffer(.15).union(holders).union(water.buffer(.45)).union(roads).union(chimneys).union(tanks)
    sawmill=load('data/maps/sawmill-yard.json')
    wharf=load('data/maps/sawmill-wharf.json')
    jute=load('data/maps/ritchie-jute.json')
    east=load('data/maps/east-channelsea-context-alignment.json')
    wharfs=load('data/maps/east-wharf-yards.json')['yards']
    sawmill_parcel=Polygon(sawmill['parcel'][0])
    track_space=sawmill_parcel.buffer(-1.2).difference(blocked.buffer(1.2))
    tracks=[]
    for row in sawmill['tracks']:
        clipped=LineString(row['points']).intersection(track_space)
        for line in getattr(clipped,'geoms',[clipped]):
            if line.geom_type=='LineString' and line.length>2:tracks.append({'id':row['id'],'points':[list(p) for p in line.coords]})
    # The crane road runs along the river wall, closer to the yard's mapped edge than the tramways.
    line=LineString(crane_road(wharf,water,sawmill_parcel)).intersection(sawmill_parcel.difference(blocked.buffer(1)))
    line=max(getattr(line,'geoms',[line]),key=lambda g:g.length)
    tracks.append({'id':'wharf-crane-road','points':[list(p) for p in line.coords]})
    from east_depot_tracks import build_east_depot_tracks
    tracks.extend(build_east_depot_tracks(east,infra,blocked))
    # The Abbey Mills Pumping Station coal sidings and lead to the Channelsea quay (data/maps/abbey-mills-coal.json),
    # on their made-ground bed; a metre clear of buildings, water and roads (the gap under the Long Wall path ramp).
    # The bed is a cinder yard of its own (COAL_YARD_ID), so the tracks lie on a yard surface like the sawmill's.
    coal=load('data/maps/abbey-mills-coal.json')
    coal_bed=unary_union([LineString(row['points']).buffer(coal['yardHalfWidthMetres']) for row in coal['tracks']])
    for row in coal['tracks']:
        clipped=LineString(row['points']).difference(blocked.buffer(1.0))
        for line in getattr(clipped,'geoms',[clipped]):
            if line.geom_type=='LineString' and line.length>2:
                tracks.append({'id':row['id'],'siteId':COAL_YARD_ID,'points':[list(p) for p in line.coords]})
    coal_yard={'id':COAL_YARD_ID,'name':'Abbey Mills Pumping Station coal sidings','surface':'cinder','allowStock':False,
               'polygons':[[list(p.exterior.coords),*[list(h.coords) for h in p.interiors]] for p in parts(coal_bed)]}
    tracks_union=unary_union([LineString(t['points']) for t in tracks])
    # Give the restored full sawmill parcel precedence over anonymous context.
    western=factories['westContext'].get('sites',[])
    priority_ids={797,1017,9001,COAL_YARD_ID,*[s['id'] for s in western],*[s['id'] for s in east['additionalYards']],*[s['id'] for s in wharfs]}
    source=[coal_yard,*east['additionalYards'],oil['yard'],sugar['yard'],west_sugar['yard'],*crystal_barber['yards'],{'id':797,'name':names[797],'polygons':[sawmill['parcel']]},
      {'id':1017,'name':names[1017],'polygons':[jute['parcel']]}]+western+[s for s in plan['sites'] if s['id'] not in priority_ids]+[{'id':-i-1,'name':'Western wharf context','polygons':[p]} for i,p in enumerate(factories['westContext']['yards'])]+wharfs
    river_edge=water.buffer(4);beside_buildings=buildings.buffer(14).difference(buildings.buffer(2))
    used=Polygon();sites=[]
    for site in source:
        parcel=unary_union([Polygon(p[0],p[1:]) for p in site['polygons']])
        free=parcel.difference(blocked).difference(used);used=used.union(free)
        if free.area<20:continue
        name=site['name'] if site['id']==9001 else names.get(site['id'],site.get('name') or 'Industrial yard');lower=name.lower()
        kind='cinder' if any(v in lower for v in ['gas','foundry','boiler','asphalte']) else 'stone' if any(v in lower for v in ['lime','stone','terra cotta']) else 'earth'
        kind=site.get('surface',kind)
        stock='timber' if any(v in lower for v in ['saw','wood','fibre','rope']) else 'coal' if 'gas' in lower else 'stone' if kind=='stone' else 'iron' if any(v in lower for v in ['foundry','boiler','machin']) else 'barrels' if any(v in lower for v in ['oil','chemical','soap','distill','ink','varnish','howard']) else 'crates'
        if site['id']==1017:stock='bales'
        stock=site.get('stockType',stock)
        routes=[]
        for component in sorted(parts(free),key=lambda p:-p.area)[:3]:
            centre=component.representative_point();entry,road=nearest_points(component,route_lines)
            if entry.distance(road)>24:continue
            # Only show wear where a clear connection fits the open yard. Do
            # not guess paths through buildings or call these surveyed gates.
            route=LineString([entry,centre])
            if route.length>5 and component.buffer(.02).covers(route):routes.append([list(entry.coords[0]),list(centre.coords[0])])
        if site['id']==797:routes=[]   # the 1893 plan shows its clear ground: no guessed route through the stacks
        circulation=unary_union([LineString(r).buffer(3) for r in routes])
        if site['id']==13011:circulation=circulation.union(tracks_union.buffer(3))
        safe=free.buffer(-2.2).difference(circulation).difference(river_edge)
        # Small stock groups near ranges, never a blanket scattering over yards.
        safe=safe.intersection(beside_buildings)
        rng=random.Random(site['id']+19400);objects=[]
        if site.get('allowStock',site['id'] in names) and not safe.is_empty:
            minx,minz,maxx,maxz=safe.bounds
            target=min(9,max(1,round(free.area/1800)))
            if site['id']==1017:target=3
            for _ in range(180):
                if len(objects)>=target:break
                x,z=rng.uniform(minx,maxx),rng.uniform(minz,maxz)
                if not safe.covers(Point(x,z).buffer(1.6)):continue
                if any(Point(x,z).distance(Point(o['x'],o['z']))<7 for o in objects):continue
                objects.append({'x':round(x,2),'z':round(z,2),'kind':stock,'angle':round(rng.uniform(-.3,.3),3)})
        if site['id']==797:
            mill_tracks=[t for t in tracks if 'siteId' not in t]
            clear=sawmill_clear(wharf,water,[b for b in factories['buildings'] if Polygon(b['renderPolygons'][0]['outer']).distance(parcel)<8],mill_tracks)
            logs=log_stacks(free,clear,wharf,water,sawmill_parcel)
            objects=sawmill_stock(free,clear,wharf,logs)+logs
        sites.append({'id':site['id'],'name':name,'surface':kind,'polygons':rings(free),
                      'bounds':list(free.bounds),'areaM2':round(free.area,2),'wearRoutes':routes,'stock':objects})
    surface=unary_union([Polygon(p[0],p[1:]) for s in sites for p in s['polygons']])
    extent=surface.bounds
    # Only exposed land edges feather into grass. Protect built edges, water,
    # road approaches, working stock and the interpreted circulation space.
    protected=unary_union([blocked.buffer(1.5),tracks_union.buffer(1.5),
      *[(Polygon(o['footprint']).buffer(1) if 'footprint' in o else Point(o['x'],o['z']).buffer(2.5)) for s in sites for o in s['stock']],
      *[LineString(r).buffer(2) for s in sites for r in s['wearRoutes']]])
    # Distances are to the nearest side of the protected ground, through an index: point by point against the whole took two minutes.
    sides=[LineString(pair) for p in parts(protected) for r in [p.exterior,*p.interiors] for pair in zip(r.coords,r.coords[1:])]
    index=STRtree(sides);prepare(protected)
    soft_edges=[]
    boundary=surface.boundary
    for edge in getattr(boundary,'geoms',[boundary]):
        count=max(1,math.ceil(edge.length/1.5))
        for i in range(count):
            point=edge.interpolate(i*edge.length/count);x,z=point.x,point.y
            radius=6+2.5*math.sin(x*.13+math.sin(z*.17))+1.5*math.sin(z*.31-x*.21)
            near=0 if intersects(protected,point) else index.query_nearest(point,return_distance=True)[1][0]
            radius=min(radius,max(0,near-.2))
            if radius>.65:soft_edges.append([round(x,3),round(z,3),round(radius,3)])
    result={'sites':sites,'bounds':[extent[0]-2,extent[1]-2,extent[2]+2,extent[3]+2],
      'workingGrids':[build_victoria_stone_grid()],
      'buildingEdges':[[list(q) for q in p.exterior.coords] for p in parts(buildings)],
      'softEdges':soft_edges,
      'tracks':tracks,'trackEvidence':sawmill['interpretation']+' Eastern depot siding centrelines follow OS; standard gauge, low yard elevation and sleepers are interpretations.',
      'evidence':'Parcel and building geometry from the existing GIS/map register. Surface materials, wear, damp patches and small stock groups are typological visual interpretations. Routes describe clear circulation space, not identified historical gates or roads.',
      'sawmillWharf':{'siteId':797,'source':'data/maps/sawmill-wharf.json','lowWater':load('docs/data/river-network.json')['tide']['low'],'bargeForm':wharf['bargeForm'],
        **waterside(wharf,water,sawmill_parcel),'nameBoard':name_board(wharf,factories),'kilns':kiln_chimneys(wharf,factories),
        'evidence':[wharf['timberGround']['stackEvidence'],wharf['waterside']['evidence'],wharf['waterside']['estimates'],wharf['bargeEvidence'],wharf['kilns']['evidence']]},
      'counts':{'sites':len(sites),'wearRoutes':sum(len(s['wearRoutes']) for s in sites),'stockGroups':sum(len(s['stock']) for s in sites)}}
    (ROOT/'docs/data/factory-yards.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
    print('Factory yards:',result['counts'])

if __name__=='__main__':build()
