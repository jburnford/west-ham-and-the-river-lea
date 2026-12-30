"""The map of the Ottawa valley in the New Imperial Saw Mills story.
    python3 scripts/build_sawmill_map.py FOLDER
FOLDER holds five Natural Earth files (public domain) from github.com/nvkelso/natural-earth-vector, saved as .json."""
import io,json,sys,matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib import patheffects as pe
from matplotlib.patches import Polygon
from PIL import Image
from pathlib import Path
NE=Path(sys.argv[1]); OUT=str(Path(__file__).resolve().parents[1]/'docs/goods/imperial-sawmills')+'/'
X,Y=(-81.7,-70.7),(43.05,47.95); BG,LAND,WATER,INK,AMB='#16211f','#33403b','#5f8fa3','#f2ede1','#e9c176'
def lines(f):
    for q in json.load(open(NE/(f+'.json')))['features']:
        g=q['geometry']
        if not g: continue
        for c in ([g['coordinates']] if g['type']=='LineString' else g['coordinates'] if g['type']=='MultiLineString' else []):
            if any(X[0]<p[0]<X[1] and Y[0]<p[1]<Y[1] for p in c): yield (q['properties'].get('name') or ''),c
def polys(f):
    for q in json.load(open(NE/(f+'.json')))['features']:
        g=q['geometry']
        if not g: continue
        for c in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates']):
            r=c[0]
            if min(p[0] for p in r)<X[1] and max(p[0] for p in r)>X[0] and min(p[1] for p in r)<Y[1] and max(p[1] for p in r)>Y[0]: yield r
P={'Ottawa':(45.42,-75.72,'The falls at Ottawa','b'),'q':(46.81,-71.21,'Quebec','l'),'m':(45.5,-73.57,'Montreal','b'),'ls':(45.6,-74.6,'Long Sault','r'),'w':(45.80,-76.88,'Westmeath','l'),
'n':(46.21,-79.2,'Booth’s railway','r'),'h':(45.05,-78.51,'Haliburton','l'),'g':(45.6,-78.3,'Algonquin\nPark','l')}
def draw(name,bright):
    fig=plt.figure(figsize=(10.6,7.2),dpi=100,facecolor=BG); ax=fig.add_axes([0,0,1,1]); ax.set_xlim(*X); ax.set_ylim(*Y); ax.set_aspect(1/.695); ax.axis('off'); ax.add_patch(plt.Rectangle((-90,40),30,12,fc='#3f6675',ec='none',zorder=-5))
    for r in polys('ne_50m_land'): ax.add_patch(Polygon(r,fc=LAND,ec='none'))
    for f in('ne_10m_rivers_north_america','ne_10m_rivers_lake_centerlines'):
        for n,c in lines(f):
            big='Ottawa' in n or 'Outaouais' in n or 'Lawrence' in n
            ax.plot(*zip(*[p[:2] for p in c]),color=WATER,lw=3.2 if big else .8,alpha=1 if big else .55,solid_capstyle='round')
    for f in('ne_10m_lakes','ne_10m_lakes_north_america'):
        for r in polys(f): ax.add_patch(Polygon([p[:2] for p in r],fc='#3f6675',ec='none'))
    o=[pe.withStroke(linewidth=4,foreground=BG)]
    for k,(la,lo,t,s) in P.items():
        on=k in bright; ax.plot(lo,la,'o',ms=11 if on else 7,mfc=AMB if on else INK,mec=BG,mew=1.5,zorder=5)
        ax.annotate(t,(lo,la),xytext=(0,-10) if s=='b' and '\n' in t else (12 if s=='r' else -12 if s=='l' else 0,-22 if s=='b' else 0),textcoords='offset points',ha='left' if s=='r' else 'right' if s=='l' else 'center',va='top' if s=='b' and '\n' in t else 'center',color=AMB if on else INK,fontsize=21 if on else 17,weight='bold' if on else 'normal',path_effects=o,zorder=6)
    for la,lo,t,ro in((46.75,-78.55,'Ottawa River',-58),(46.33,-79.85,'Lake Nipissing',0),(43.42,-78.2,'Lake Ontario',0),(46.02,-73.0,'St Lawrence',50),(44.75,-80.95,'Lake\nHuron',0)):
        ax.text(lo,la,t,color='#a9cddb',fontsize=15,style='italic',ha='center',va='bottom',rotation=ro,path_effects=o,zorder=4)
    b=io.BytesIO(); fig.savefig(b,facecolor=BG); plt.close(fig); im=Image.open(b).convert('RGB').crop((0,22,1060,698)); im.save(OUT+name+'.webp',quality=82,method=6); print(im.size)
draw('valley',('Ottawa',))
