"""Build the map-traced Thames extension and sparse cuts to existing display ground.

Original terrain assets, flood fields, factories and upstream rivers stay intact.
This adapter clips display triangles locally, and supplies a common-stage tidal
surface with estimated bed and foreshore sections. --check verifies sources and
physical coverage, including the former crop edge and Barking Creek branch.
"""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
import shapely
from scipy.spatial import Delaunay, cKDTree
from shapely.geometry import Polygon, LineString, MultiPoint, box
from factory_map_sources import mosaic
import barking_creek

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs/data'
INPUT='data/maps/thames-barking-traces.json'


def geometry(parts):return shapely.union_all([Polygon(p[0],p[1:]) for p in parts])
def rings(g):return [[list(p.exterior.coords),*[list(h.coords) for h in p.interiors]] for p in shapely.get_parts(g) if p.geom_type=='Polygon' and p.area>1e-7]
def hash_file(path):return hashlib.sha256((ROOT/path).read_bytes()).hexdigest()
def upward(coords):
    coords=np.asarray(coords)[:3]
    a,b=coords[1]-coords[0],coords[2]-coords[0]
    return coords[[0,2,1]] if a[0]*b[1]-a[1]*b[0]>0 else coords
def segments(indices):
    if not len(indices):return []
    chunks=np.split(indices,np.flatnonzero(np.diff(indices)>1)+1)
    return [[int(a[0]),len(a)] for a in chunks]


def build():
    inputs=[]
    def read(path):inputs.append(path);return json.loads((ROOT/path).read_text())
    def binary(path,dtype='<f4'):inputs.append(path);return np.fromfile(ROOT/path,dtype=dtype)
    source=read(INPUT);registration=read(source['sourceRegistration'])
    inputs.append(registration['mosaicPath'])
    for path,digest in registration['sourceTileHashes'].items():assert hash_file(path)==digest,path
    e0,n0,e1,n1=registration['boundsBNG']
    _,world,_=mosaic((e0-538900,183209-n1,e1-538900,183209-n0),zoom=registration['zoom'],layer=registration['sourceLayer'])
    north=list(world(source['highWaterNorthNativePixels']))
    refinements=[];moved={}
    for path in source.get('localShorelineRefinements',[]):
        refinement=read(path)
        assert refinement['crs']['properties']['name']=='EPSG:27700'
        for tile,digest in refinement['sourceTileHashes'].items():assert hash_file(tile)==digest,tile
        _,fine_world,_=mosaic(refinement['sourceMosaicBoundsScene'],zoom=refinement['zoom'],layer=refinement['sourceLayer'])
        measured=fine_world(refinement['sourceMosaicPixels'])
        at=refinement['insertAfterNorthIndex']
        assert source['highWaterNorthNativePixels'][at]==refinement['expectedStartNativePixel']
        end=refinement.get('endNorthIndex',at+1)
        assert source['highWaterNorthNativePixels'][end]==refinement['expectedEndNativePixel']
        bng=refinement['features'][0]['geometry']['coordinates']
        local=np.array([[e-538900,183209-n] for e,n in bng])
        assert np.max(np.abs(local-measured))<1e-5
        # Descending spans preserve the original source indices and joins.
        assert not refinements or at < refinements[-1][0]['insertAfterNorthIndex']
        north[at+1:end]=local.tolist()
        refinements.append((refinement,local.tolist(),path))
        # Where the coarse join itself was off the bank, it moves to the finer line too.
        for key,at_native in [('movedStartBNG','expectedStartNativePixel'),('movedEndBNG','expectedEndNativePixel')]:
            if key in refinement:
                e,n=refinement[key];moved[tuple(refinement[at_native])]=[e-538900,183209-n]
    index={tuple(p):i for i,p in enumerate(source['highWaterNorthNativePixels'])}
    original=list(world(source['highWaterNorthNativePixels']))
    for native,point in moved.items():
        at=next(i for i,p in enumerate(north) if np.allclose(p,original[index[native]]))
        north[at]=point
    high=Polygon(north+list(world(source['highWaterSouthNativePixels'][::-1])))
    low_north=world(source['lowWaterNorthNativePixels']).tolist()
    for row in sorted(source.get('lowWaterNorthRefinements',[]),key=lambda r:-r['from']):
        low_north[row['from']:row['to']+1]=[[e-538900,183209-n] for e,n in row['coordinatesBNG']]
    raw_low=Polygon(low_north+world(source['lowWaterSouthNativePixels'][::-1]).tolist())
    # Barking Creek is taken from the 25-inch plan, finer than the native trace.
    inputs+=[barking_creek.PATH,barking_creek.SHORE]
    high=barking_creek.shore(barking_creek.high_line(high.exterior.coords[:]).exterior.coords[:],'high');raw_low=barking_creek.shore(barking_creek.low_line(raw_low.exterior.coords[:]).exterior.coords[:],'low')
    assert high.is_valid and raw_low.is_valid
    # Coincident quay lines and manually traced corners can cross by a few pixels.
    # Report the reconciliation, retain the high-water bank, and never add water inland.
    reconciliation=raw_low.difference(high).area
    assert reconciliation/raw_low.area<.02
    low=raw_low.intersection(high)
    config=source['heightAssumptions']
    cuts=[LineString(world(p)) for p in source['openCutsNativePixels']]
    cuts=[barking_creek.TOP if c.bounds[1]<400 else c for c in cuts]
    system=read('docs/data/river-system-1900.json')
    main=read('docs/data/main-landscape-1900.json')
    region=read('docs/data/regional-footprints/index.json')
    old_mouth=geometry(next(r['polygons'] for r in system['reaches'] if r['id']=='thames-mouth-context'))
    assert high.intersection(old_mouth).area>10000,'Thames disconnected at the old crop edge'
    source_high=high
    # Replace the old cropped Thames, including its inland water slivers and
    # artificial closing bank. A small registered legacy creek neck connects
    # the new map shoreline to the upstream reconstruction, pending its own
    # source registration review. Do not carry the old Thames outline eastward.
    neck=old_mouth.intersection(box(500,0,800,2900))
    high=high.union(neck)
    # Apply the estimated bank width to the sides, never across the open join.
    old_water=geometry(system['tidalWaterPolygons'])
    upstream=old_water.difference(old_mouth)
    creek=neck.union(upstream).buffer(-config['creekInsetMetres']).intersection(neck)
    low=low.union(creek).intersection(high)
    cuts.append(LineString([[566.5856673099333,2375.8046223900747],
                           [652.8237880164525,2368.978674021142]]))
    open_zones=shapely.union_all(cuts).buffer(config['bankBeltMetres']+2)
    # Include the retired crop's outer bank as well as its bed. Clipping at
    # the old waterline alone left a dark ridge across the replacement land.
    belt=config['bankBeltMetres']
    envelope=high.buffer(belt,join_style='mitre').union(old_mouth.buffer(belt))
    envelope=envelope.difference(open_zones.difference(high))
    background=binary('docs/data/'+main['files']['groundMesh']).reshape(-1,3)
    points=np.unique(background,axis=0)
    tree=cKDTree(points[:,[0,2]])
    def original_level(xz):
        distance,index=tree.query(xz,k=4)
        weight=1/np.maximum(distance,1)**2
        result=np.sum(points[index,1]*weight,axis=1)/weight.sum(axis=1)
        return np.where(distance[:,0]<45,result,-.1)
    # Dense bank lines plus a modest interior grid keep triangle bounds small;
    # this also keeps the runtime ground sampler's spatial index inexpensive.
    nodes=[]
    for g in [high,low,envelope]:
        for p in shapely.get_parts(g):
            for r in [p.exterior,*p.interiors]:nodes.extend(shapely.get_coordinates(shapely.segmentize(r,14)))
    x0,z0,x1,z1=envelope.bounds
    xx,zz=np.meshgrid(np.arange(x0,x1+80,80),np.arange(z0,z1+80,80))
    grid=np.column_stack([xx.ravel(),zz.ravel()])
    nodes.extend(grid[shapely.contains_xy(envelope,grid[:,0],grid[:,1])])
    foreshore=high.difference(low)
    xx,zz=np.meshgrid(np.arange(x0,x1+20,20),np.arange(z0,z1+20,20))
    grid=np.column_stack([xx.ravel(),zz.ravel()])
    nodes.extend(grid[shapely.contains_xy(foreshore,grid[:,0],grid[:,1])])
    # The narrow creek needs interior samples in the display mesh. Otherwise
    # triangles from one bank reach into open water and expose long mud spikes.
    cx,cz,ex,ez=neck.bounds
    xx,zz=np.meshgrid(np.arange(cx,ex,5),np.arange(cz,ez,5))
    grid=np.column_stack([xx.ravel(),zz.ravel()])
    nodes.extend(grid[shapely.contains_xy(neck,grid[:,0],grid[:,1])])
    nodes=np.unique(np.round(nodes,6),axis=0)
    triangles=nodes[Delaunay(nodes).simplices]
    polys=shapely.polygons(triangles)
    intersects=shapely.intersects(polys,envelope)
    polygons=shapely.intersection(polys[intersects],envelope)
    xyz=[]
    for p in polygons:
        if p.is_empty or p.area<1e-6:continue
        for part in shapely.get_parts(p):
            if part.geom_type!='Polygon':continue
            for tri in shapely.get_parts(shapely.constrained_delaunay_triangles(part)):
                coords=np.asarray(tri.exterior.coords)[:3]
                xyz.extend(upward(coords))
    xz=np.asarray(xyz)
    vertex,indices=np.unique(xz.astype('<f4'),axis=0,return_inverse=True)
    triangles=indices.reshape(-1,3)
    coords=vertex[triangles].astype('float64')
    a,b=coords[:,1]-coords[:,0],coords[:,2]-coords[:,0]
    indices=triangles[(a[:,0]*b[:,1]-a[:,1]*b[:,0]) < -1e-7].ravel()
    point=shapely.points(vertex)
    dh=shapely.distance(point,high.boundary);dl=shapely.distance(point,low.boundary)
    inside_low=shapely.covers(low,point)|(dl<.002)
    inside_high=shapely.covers(high,point)|(dh<.002)
    y=original_level(vertex)
    retired=shapely.covers(old_mouth.buffer(belt).difference(high),point)
    y=np.where(retired,-.1,y)
    y=np.where(inside_high,config['lowWaterBankSceneY']+(config['highWaterBankSceneY']-config['lowWaterBankSceneY'])*dl/np.maximum(dh+dl,1e-8),y)
    y=np.where(inside_low,config['lowWaterBankSceneY']+(config['channelBedSceneY']-config['lowWaterBankSceneY'])*np.minimum(dl/8,1),y)
    # Estimated narrow bank belt blends to the prior surface, never a blanket marsh fill.
    crest=config['bankCrestSceneY'];belt=config['bankBeltMetres']
    y=np.where(~inside_high,(crest*(1-np.minimum(dh/belt,1))+y*np.minimum(dh/belt,1)),y)
    positions=np.column_stack([vertex[:,0],y,vertex[:,1]]).astype('<f4')
    positions.tofile(OUT/'thames-barking.f32');indices.astype('<u4').tofile(OUT/'thames-barking.u32.bin')
    sediment=np.where(inside_high,255,0).astype('u1');sediment.tofile(OUT/'thames-barking.silt')
    def cut_mesh(name,p,ix=None,limit=None):
        tris=p.reshape(-1,3,3) if ix is None else p[ix.reshape(-1,3)]
        count=len(tris) if limit is None else limit//3
        corners=tris[:count,:,[0,2]]
        # First select bounding boxes, then exact intersections. Unrelated triangles
        # remain byte-for-byte identical and keep their original indices.
        mins=corners.min(axis=1);maxs=corners.max(axis=1)
        active=np.flatnonzero((maxs[:,0]>=x0)&(mins[:,0]<=x1)&(maxs[:,1]>=z0)&(mins[:,1]<=z1))
        polys=shapely.polygons(corners[active]);active=active[shapely.intersects(polys,envelope)]
        edge=[]
        for index in active:
            tri=tris[index];poly=Polygon(tri[:,[0,2]])
            remainder=poly.difference(envelope)
            if remainder.is_empty:continue
            # Original triangle's barycentric height on its retained edge pieces.
            basis=np.column_stack([tri[:,0],tri[:,2],np.ones(3)])
            if abs(np.linalg.det(basis))<1e-10:continue
            coefficients=np.linalg.solve(basis,tri[:,1])
            for part in shapely.get_parts(remainder):
                if part.geom_type!='Polygon' or part.area<1e-7:continue
                for q in shapely.get_parts(shapely.constrained_delaunay_triangles(part)):
                    xy=upward(q.exterior.coords)
                    yy=np.column_stack([xy,np.ones(3)])@coefficients
                    edge.extend(np.column_stack([xy[:,0],yy,xy[:,1]]))
        np.asarray(edge,dtype='<f4').reshape(-1,3).tofile(OUT/f'thames-barking.{name}-edges.f32')
        return {'sourceVertices':len(p),'sourceTriangles':len(tris),'dropTriangleRanges':segments(active),
                'removedTriangles':len(active),'edgeFile':f'thames-barking.{name}-edges.f32','edgeVertices':len(edge)}
    clipped={'background':cut_mesh('background',background)}
    sp=binary('docs/data/'+system['positionFile']).reshape(-1,3)
    sp[:,1]=binary('docs/data/'+main['files']['system'])
    si=binary('docs/data/'+system['indexFile'],'<u4')
    clipped['system']=cut_mesh('system',sp,si,system['bankSections']['materialGroups'][0]['count'])
    base=geometry(main['replacementBaseGround']).difference(envelope)
    regional=geometry(main['replacementRegionalGround']).difference(envelope)
    old_base=geometry(main['replacementBaseGround'])
    map_ground=box(*region['bounds']).difference(box(*old_base.bounds)).difference(envelope)
    quays=[]
    for row in source['quays']:
        route=world(row['nativePixels']).tolist() if row['nativePixels'] else [[e-538900,183209-n] for e,n in row['routeBNG']]
        route=[moved.get(tuple(p),q) for p,q in zip(row['nativePixels'],route)] or route
        prior=list(route)
        for refinement,points,path in refinements:
            for i in range(len(row['nativePixels'])-1):
                if row['nativePixels'][i]==refinement['expectedStartNativePixel']:
                    end=row['nativePixels'].index(refinement['expectedEndNativePixel'])
                    route[i+1:end]=points
        item={**row,'route':route,'crest':crest,'toe':config['highWaterBankSceneY']-.3}
        if route!=prior:item['priorRoute']=prior;item['alignmentEvidence']='Quay face follows the locally refined five-foot OS bank; original native route retained.'
        quays.append(item)
    # A single triangulation can span kilometres. Cut only the moving sheet at
    # tile edges so each part can follow the tide and unload with its own bank.
    size=250
    sheets=[]
    for x in range(int(x0//size), int(x1//size)+1):
        for z in range(int(z0//size), int(z1//size)+1):
            cell=box(x*size,z*size,(x+1)*size,(z+1)*size)
            sheets.extend(rings(high.intersection(cell)))
    assert abs(sum(Polygon(p[0],p[1:]).area for p in sheets)-high.area)<.001
    result={'schemaVersion':1,'origin':{'easting':538900,'northing':183209},
            'crs':'EPSG:27700','axes':'x east; z south; metres relative to origin',
            'verticalReference':read('docs/data/terrain-1900.json')['verticalReference'],
            'epoch':source['epoch'],'sourceLayer':source['sourceLayer'],
            'sourceDates':source['sourceDates'],'method':source['method'],
            'sourceRegistration':{k:registration[k] for k in ['zoom','tileOrigin','size','mosaicSha256','sourceUrl','dateCaution']},
            'inputHashes':{path:hash_file(path) for path in dict.fromkeys(inputs)},
            'positionFile':'thames-barking.f32','indexFile':'thames-barking.u32.bin','sedimentFile':'thames-barking.silt',
            'vertices':len(positions),'triangles':len(indices)//3,'bounds':list(envelope.bounds),
            'waterPolygons':rings(high),'tidalSheets':sheets,'lowWaterPolygons':rings(low),'bankEnvelope':rings(envelope),
            'sourceWaterPolygons':rings(source_high),'legacyMouthConnectionM2':neck.difference(source_high).area,
            'retiredMouthGroundM2':old_mouth.difference(high).area,
            'waterAreaM2':high.area,'foreshoreAreaM2':foreshore.area,
            'lowWaterReconciliationM2':reconciliation,'oldMouthOverlapM2':high.intersection(old_mouth).area,
            'heightAssumptions':config,'tideLow':-2,'quays':quays,
            'groundCuts':clipped,'replacementBaseGround':rings(base),'replacementRegionalGround':rings(regional),
            'regionalWaterGround':rings(map_ground),'remainingSystemTidalPolygons':rings(upstream.difference(high)),
            'openCuts':[list(c.coords) for c in cuts],'views':source['views'],
            'floodDomainChanged':False,'navigationBounds':{'x':[-4500,9500],'z':[-5891,6809],'height':[2,2400]},
            'limitations':['Native shoreline tracing is approximate; the selected mosaic has varying sheet dates.',
                           'Bed depth, bank crests, masonry treatment and foreshore gradients are display estimates.',
                           'One shared stage follows the existing tide control; no tide propagation or calibrated flooding.']}
    (OUT/'thames-barking.json').write_text(json.dumps(result,indent=2)+'\n')
    print(f"Thames: {high.area/1e6:.3f} km² water; {foreshore.area/1e6:.3f} km² foreshore; {len(indices)//3:,} terrain triangles.",flush=True)
    check()


def check():
    data=json.loads((OUT/'thames-barking.json').read_text())
    for path,digest in data['inputHashes'].items():assert hash_file(path)==digest,path
    high=geometry(data['waterPolygons']);low=geometry(data['lowWaterPolygons'])
    assert high.is_valid and low.is_valid and low.difference(high).area<1e-6
    assert data['oldMouthOverlapM2']>10000 and data['waterAreaM2']>4e6
    assert high.bounds[2]>8500 and high.bounds[1]<500,'Barking reach or creek missing'
    p=np.fromfile(OUT/data['positionFile'],'<f4').reshape(-1,3);i=np.fromfile(OUT/data['indexFile'],'<u4')
    assert len(p)==data['vertices'] and len(i)==data['triangles']*3
    assert np.isfinite(p).all() and i.max()<len(p)
    t=p[i.reshape(-1,3)].astype('float64')
    assert (np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])[:,1]>0).all(),'Bed normals must face up'
    terrain=shapely.polygons(p[i.reshape(-1,3)][:,:,[0,2]])
    covered=shapely.union_all(terrain)
    assert high.difference(covered).area<1,'Display bed has uncovered water'
    for name,cut in data['groundCuts'].items():
        assert cut['removedTriangles']==sum(n for _,n in cut['dropTriangleRanges'])
        assert all(a>=0 and a+n<=cut['sourceTriangles'] for a,n in cut['dropTriangleRanges'])
        assert (OUT/cut['edgeFile']).stat().st_size==cut['edgeVertices']*12
    assert not data['floodDomainChanged']
    print('Thames source, connectivity, mesh coverage and local ground-cut checks passed.',flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    check() if args.check else build()
