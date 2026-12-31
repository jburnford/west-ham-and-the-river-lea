"""Write one page for each West Ham street, and the street finder, into docs/streets.

Order: read_street_tables.py (reports -> data/streets/tables.json), read_cow_tables.py, place_street_finds.py (the corpus search), then this.
Names of people prosecuted are never shown; the reports are linked instead (Jim's ruling, 27 December 2026)."""
import csv, glob, html, json, math, re, sqlite3
from collections import Counter, defaultdict
from pathlib import Path
import yaml
import street_register, street_trades
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'docs/streets'; OUT.mkdir(exist_ok=True)
SITE = 'https://jimclifford.ca/west-ham-and-the-river-lea/'
GRAPH = Path('/home/jic823/west-ham-graph')
e = lambda t: html.escape(str(t), quote=True)

works = {}
for r in csv.DictReader(open('/home/jic823/west-ham-deep-dives/resources/inventory.csv')):
    m = re.search(r'(b\w{8})$', r['manifest'].strip()); works[m[1] if m else ''] = r['source']
T = json.loads((ROOT / 'data/streets/tables.json').read_text())
REPORT = {int(y): works.get(d['source'].split('_')[-1]) for y, d in T.items()}
YEARS = sorted(REPORT)

claims, sources = {}, dict(yaml.safe_load((GRAPH / 'sources.yaml').read_text()) or {})
for f in glob.glob(str(GRAPH / 'claims/*.yaml')):
    d = yaml.safe_load(open(f)); sources.update(d.get('sources') or {})
    for c in d['claims']: claims[c['id']] = c
SOURCE = {'dickens-1855': 'Alfred Dickens, report to the General Board of Health on West Ham, 1855', 'express-1881-01-22': 'Stratford Express, 22 January 1881', 'express-1897-12-01': 'Newspaper report of 1 December 1897, probably the Stratford Express',
          'howarth-wilson-1907': 'Howarth and Wilson, West Ham: A Study in Social and Industrial Problems, 1907', 'mansfield-minutes-1890-1896': 'Mansfield House settlement, committee minutes, 1890 to 1896', 'mansfield-report-1894': 'Mansfield House settlement, annual report, 1894',
          'sewer-map-1867-76': 'Six-inch Ordnance map marked up by the commissioners of sewers, about 1867 to 1876', 'sewer-rate-1870': 'Commissioners of Sewers, rate book, April 1870', 'whlb-minutes-1875': 'West Ham Local Board minutes, 23 November 1875'}
def cite(c):
    m = re.match(r'moh-(\d{4})', c['source'])
    if m:
        y = int(m[1]); t = f'Medical Officer of Health, report for {y}'; u = REPORT.get(y) or (works.get('b19975612') if y == 1895 else None)
        return f'<a href="{e(u)}">{t}</a>' if u else t
    return e(SOURCE[c['source']])
def when(d):
    d = str(d); m = re.match(r'(~?)(\d{4})(?:-(\d\d))?(?:-(\d\d))?', d)
    mon = 'January February March April May June July August September October November December'.split()
    if '/' in d and '~' in d: return 'about ' + re.sub(r'[~]', '', d).replace('/', ' to ')
    if '/' in d: a, b = d[:4], re.split('/', d)[1][:4]; return a if a == b else f'{a} to {b}'
    return ' '.join(x for x in [m[4] and str(int(m[4])), m[3] and mon[int(m[3]) - 1], m[2]] if x)

streets, _ = street_register.load(True)
# A year is left out when Wellcome's separate reading of the line has the same houses but other deaths.
CHECKED = json.loads((ROOT / 'data/streets/checked.json').read_text()); PEOPLE = {y: json.loads((ROOT / f'data/streets/people-{y}.json').read_text()) for y in (1897, 1900)}
disputed = 0
for s in streets:
    for y in list(s['years']):
        got, r = CHECKED.get(str(y), {}).get(s['key'], 'agree'), s['years'][y][0]
        if got != 'agree' and (y < 1898 or any(g[0] == (r.get('houses') or 0) for g in got)): del s['years'][y]; disputed += 1
trades = street_trades.load(streets)
COWS = json.loads((ROOT / 'data/streets/cows.json').read_text())
ANIMAL = re.compile(r"\bcow|dair|farrier|\bcorn |cat.?s.? meat|horse|veterin|\bvet |bird|naturalist|\bpigs? |job ?m|saddler|harness|milk sel|shoeing|cab (own|prop)|cattle|poult|hay sales", re.I)
# Found by hand in Kelly's trade lists, the Ordnance plan and the health reports (livestock register).
BEASTS = json.loads((ROOT / 'data/streets/animals.json').read_text())
INSTITUTION = re.compile(r"[A-Z]{4,}|School|Church|Chapel|Hall\b|Mission|Board|Lim(ited|\.)|\bCo\b|Bro(ther)?s\b|& Sons?\b|Works|Club|Station|Hospital|Society|Institut|Convent|Office|Company|Bank\b|Dispensary|Library|Orphan|Home\b|Union|Association|Depôt|Baths|Laundry|Stables|Yard|Tavern|Hotel|Fund|Lodge of|Court\b")
homes = {}
for k in trades:   # people the directory lists with no trade were householders, not shops
    homes[k] = [t for t in trades[k] if not t['trade'] and not t.get('pub') and not t.get('place') and not INSTITUTION.search(t['name'].partition(' ')[2]) and not re.search('[A-Z]{4,}', t['name'])]; trades[k] = [t for t in trades[k] if t not in homes[k]]
FINDS = json.loads((ROOT / 'data/streets/finds.json').read_text())
streets = [s for s in streets if s['years'] or trades.get(s['key']) or homes.get(s['key']) or s['key'] in COWS or s['key'] in FINDS]
for t in (t for v in trades.values() for t in v if 'kept by &' in t['trade']): t['name'] += t['trade'].split('kept by')[1]; t['trade'] = 'public house'
WORDS = {f'{k}:river-angell-004': f'The top of the great tide of that day was measured at {h} above the level of the street.' for k, h in (('Bidder Street', '12 feet'), ('Stephenson Street', '12 feet'), ('Victoria Dock Road', '9 feet 3 inches'))}
# Plainer words for claims that lean on their neighbours in the notes.
PLAIN = {'health-moh1910-003': 'Eight people caught typhus in Poplar, Sabberton, Smith and Sidney Streets, and one died. They were the first group of cases since the borough was made.',
         'health-moh1908-015': "A bad year for measles, which killed 223 people in the borough. It spread worst through three groups of schools, and Clarkson Street was one.",
         'land-moh1907-001': 'A cowkeeper in Thomas Street had cows out on pasture at Leyes Road and Tunmarsh Lane, on the marsh to the east.',
         'health-moh1899-010': 'Five linked cases of typhoid in one family ran from Clarence Road to Stephenson Street and Ernest Road. The medical officer said that taking the first patient to hospital would have saved the rest.',
         'health-moh1895-003': 'Nelson Street was the centre of an outbreak of small-pox, which followed hop-pickers home from Kent.',
         'health-dickens-016': 'Alfred Dickens, a government inspector, was told that cholera had been very bad in Roscoe Street, where a foul ditch ran behind the houses.',
         'work-mansfield-019': 'The Mansfield House settlement opened a shared home for eight men at 314 Barking Road, above a shop.'}
# A shorter form for the card in the landscape, where the page has too much for it.
SHORT = {'Lansdowne Road': 'Five people from this street drowned when a crowded footbridge collapsed in the wave from the launch of the battleship Albion. Three were children.'}
def says(k, c): return WORDS.get(k + ':' + str(c.get('id'))) or PLAIN.get(c.get('id')) or c['says']
stories = json.loads((ROOT / 'data/streets/stories.json').read_text())
for k in stories: assert any(s['key'] == k for s in streets), k
# Facts from the corpus search, with their sources.
BOOKS = {'Alfred_L_Dickens': SOURCE['dickens-1855'], 'WHBH_meeting': SOURCE['whlb-minutes-1875'].replace(', 23 November 1875', ', November 1875'), 'westhamstudy': SOURCE['howarth-wilson-1907'], 'Mansfield_House_Report_1894': SOURCE['mansfield-report-1894'],
         'Mansfield_House_Magazine_Vol_I_': 'Mansfield House Magazine, March 1894', 'Mansfield_House_Minute': SOURCE['mansfield-minutes-1890-1896'], 'Mansfield_House_Report_Sixth': 'Mansfield House settlement, sixth annual report', 'Minutebook_for_women': 'Canning Town Women’s Settlement, minute book',
         'Mansfield_House_Magazine_Vol_V': 'Mansfield House Magazine, March 1898', 'Mansfield_House_Magazine_Loose': 'Mansfield House Magazine', 'West_Ham_Council_Minutes_1898': 'West Ham Council minutes, 1898', 'Distreess': 'West Ham Distress Committee, papers, 1905 to 1906', 'A127': 'West Ham Public Health Committee, minutes, 1905 to 1906',
         'Lee_Conservancy_Board': 'Lee Conservancy Board, papers, 1908 to 1912', 'ELWC': 'East London Waterworks Company, engineering papers', 'West_Ham_sewage': 'Papers on West Ham sewage and flood relief, 1930s', 'W004': 'West Ham Health Week, official guide book, 1926'}
NOTES = {'clifford-2017': 'Jim Clifford, West Ham and the River Lea, 2017', 'channelsea-overflow-1881': 'Plan for an overflow to the Channelsea, 1881', 'high-street-plan-1890s': 'Plan of the High Street and Mill Meads, about 1890 to 1909', 'council-minutes-1898': 'West Ham Council minutes, 1898',
         'public-health-committee-1905-06': 'West Ham Public Health Committee, minutes, 1905 to 1906', 'elwc-bundle-2': 'East London Waterworks Company, papers, 1898', 'elwc-engineer-1896': 'East London Waterworks Company, engineer’s papers, 1896', 'lcb-engineer-1890-92': 'Lee Conservancy Board, engineer’s reports, 1890 to 1892',
         'lcb-engineer-1908': 'Lee Conservancy Board, engineer’s reports, 1908', 'lcb-minutes-1907-12': 'Lee Conservancy Board, minutes, 1907 to 1912', 'lcb-minutes-1929-30': 'Lee Conservancy Board, minutes, 1929 to 1930', 'lcb-flood-relief-1930s': 'Lee Conservancy Catchment Board, papers on flood relief, 1930s', 'distress-report-1906': 'West Ham Distress Committee, report, 1906'}
def find_source(f):
    if f['source'].startswith('graph:moh-'): y = int(f['source'][-4:]); return f'Medical Officer of Health, report for {y}', REPORT.get(y) or LATER.get(y)
    if f['source'].startswith('graph:'): return (SOURCE | NOTES)[f['source'][6:]], None
    if f['source'].startswith('vch6-'): return 'Victoria County History of Essex, vol. 6', 'https://www.british-history.ac.uk/vch/essex/vol6/' + f['source'][5:-4]
    m = re.search(r'Medical Officer of Health · (\d{4})|MOH_(\d{4})', f['source'])
    if m:
        y = int(m[1] or m[2]); u = REPORT.get(y) or LATER.get(y); return f"Medical Officer of Health, report for {y if y != 1920 else '1920 and 1921'}", u
    if f['source'] == 'Albion launch 1898': return 'Newspaper reports of June and July 1898, checked against the memorial in East London Cemetery (London Remembers)', 'https://londonremembers.com/memorials/hms-albion-disaster'
    if f['source'].startswith('Newspapers'): return {'1881': 'Stratford Express, January 1881', '1897': 'Newspaper report, December 1897'}.get(f['date'][:4], f"Newspaper report, {f['date'][:4]}"), None
    return next(v for k, v in BOOKS.items() if f['source'].startswith(k)), None
db = sqlite3.connect('file:/home/jic823/west-ham-deep-dives/resources/corpus-search/WestHam.sqlite?mode=ro', uri=True); LATER = {}
for title, name in db.execute("select title, name || ' ' || path || ' ' || source from catalogue where title like '%Medical Officer of Health ·%'"):
    m = re.search(r'· (\d{4})$', title); b = re.search(r'(b\w{8})', name or '')
    if m and b and works.get(b[1]): LATER[int(m[1])] = works[b[1]]
MONTHS = 'January February March April May June July August September October November December'.split()
VCH_PART = {"43-50": "Introduction", "50-57": "Domestic buildings", "57-61": "Rivers, bridges, wharfs and docks", "61-63": "Transport and postal services", "64-67": "Worthies, entertainments, sports and pastimes", "68-74": "Manors and estates", "74-76": "Agriculture", "76-89": "Industries", "89-93": "Ancient mills", "93-96": "Markets and fairs, marshes and forest", "96-112": "Local government and public services", "112-114": "Stratford Abbey", "112": "Parliamentary representation", "114-123": "Churches", "123-141": "Roman Catholicism, Nonconformity and Judaism", "141-144": "Philanthropic institutions", "144-157": "Education", "157-163": "Charities"}
def vch_foot(seen):
    L = sorted((re.search(r'href="([^"]+)"', c)[1] for c in seen), key=lambda u: int(re.search(r'pp?(\d+)[^/]*$', u)[1]))
    return '<p class="source">From the Victoria County History of Essex, volume 6 (1973), in our own words. Read it in full: ' + ', '.join(f'<a href="{u}">{e(VCH_PART[re.search(r"pp?([-0-9]+)$", u)[1]])}</a>' for u in L) + '.</p>'
def told_when(d): return when(d) if re.fullmatch(r'\d{4}-(0\d|1[0-2])(-\d\d)?', d) else re.sub(r'(\d{4}) ?[-–] ?(\d\d+)', lambda m: f"{m[1]} to {m[2] if len(m[2]) == 4 else m[1][:2] + m[2]}", d)
def sort_date(d):
    y = re.search(r'\d{4}', str(d)); m = re.search(r'\d{4}-(\d\d)', str(d)); return int(y[0]) if y else 0, int(m[1]) if m and int(m[1]) < 13 else next((i + 1 for i, w in enumerate(MONTHS) if w in str(d)), 0)
def alike(a, b):
    f = lambda x: set(re.findall(r'[a-z]{4,}|\d{2,}', x.lower())) - {'street', 'road', 'lane', 'council', 'houses', 'this', 'were', 'with', 'that', 'from', 'here'}
    A, B = f(a), f(b); return len(A & B) / max(1, min(len(A), len(B)))
labels = json.loads((ROOT / 'docs/world/labels.json').read_text()); CARDS = json.loads((ROOT / 'docs/world/cards.json').read_text()); cards = CARDS['cards']

def seg(p, a, b):
    L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2; t = max(0, min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L)) if L else 0
    return math.dist(p, (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
BOX = {}
def box_of(L):
    if id(L) not in BOX: q = [p for l in L for p in l]; BOX[id(L)] = (min(p[0] for p in q), min(p[1] for p in q), max(p[0] for p in q), max(p[1] for p in q))
    return BOX[id(L)]
def far(A, B, d=40):
    if not A or not B: return True
    a, b = box_of(A), box_of(B); return any(a[i] > b[i + 2] + d or b[i] > a[i + 2] + d for i in (0, 1))
def close_by(at, L, d=25): b = box_of(L); return b[0] - d < at[0] < b[2] + d and b[1] - d < at[2] < b[3] + d
def off(p, lines): return min(seg(p, a, b) for l in lines for a, b in zip(l, l[1:]))
def gap(A, B): return min(min(off(p, B) for l in A for p in l), min(off(p, A) for l in B for p in l))
def length(l): return sum(math.dist(a, b) for a, b in zip(l, l[1:]))
def middle(l):
    half, d = length(l) / 2, 0
    for a, b in zip(l, l[1:]):
        s = math.dist(a, b)
        if d + s >= half and s: t = (half - d) / s; return (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])), ((b[0] - a[0]) / s, (b[1] - a[1]) / s)
        d += s

LONG = {'Barking Road', 'Victoria Dock Road', 'Romford Road @ fg', 'High Street @ s', 'North Woolwich Road @ sil'}
MAIN = {'Barking Road': 'Canning Town and Plaistow', 'Victoria Dock Road': 'Canning Town', 'Romford Road @ fg': 'Stratford and Forest Gate', 'High Street @ s': 'Stratford', 'North Woolwich Road @ sil': 'Silvertown'}
# These cards say the same as the dated events on the page.
SAID = {'Hermit Road', 'Fisher Street'}
def stands(b): return [25, 0, -1090] if b['id'] == 'town-hall' else b['at']   # its name is on the dome, at the far corner from West Ham Lane
def label_of(s): return next((b['id'] for b in labels if s['lines'] and b['kind'] == 'street' and b['text'].replace('’', "'") == s['name'] and off((b['at'][0], b['at'][2]), s['lines']) < 60), None)
def an(w): return ('an ' if w[0] in 'aeiou' else 'a ') + w
def listing(x): return x[0] if len(x) == 1 else ', '.join(x[:-1]) + ' and ' + x[-1]
# Trades the directory prints in full, in words a reader knows.
CLEAR = '''baker|butcher|grocer|greengrocer|confectioner|tobacconist|hairdresser|fishmonger|fried fish shop|boot maker|boot repairer|dressmaker|tailor|draper|chandler|chandler's shop|dairyman|dairy|cowkeeper|laundry|coffee rooms|dining rooms|pawnbroker|chemist|newsagent|stationer|ironmonger|oilman|corn dealer|coal dealer|marine store dealer|furniture dealer|undertaker|builder|plumber|watch maker|surgeon|midwife|blacksmith|wheelwright|umbrella maker|cheesemonger|hosier|milliner|photographer|beer retailer|carpenter|cooper|sweep|chimney sweep|clothier|outfitter|bootmaker|piano-forte teacher'''.split('|')
def shops_line(shops):
    pubs = [t for t in shops if t.get('pub')]; rest = [t for t in shops if not t.get('pub')]
    got = Counter(t['trade'].lower().replace('’', "'") for t in rest); got = sorted((w for w in got if w in CLEAR), key=lambda w: (w == 'beer retailer', CLEAR.index(w)))[:4]
    if not shops: return ''
    if len(shops) == 1 and not pubs: return 'The directory of 1896 lists one business here' + (f': {an(got[0])}.' if got else '.')
    out = f"The directory of 1896 lists {len(shops)} shops{', pubs' if pubs else ''} and other businesses here" + (f', among them {listing([an(w) for w in got])}.' if got else '.')
    if 1 <= len(pubs) <= 3: out += (' The pub was the ' if len(pubs) == 1 else ' The pubs were the ') + listing([t['name'] for t in pubs]) + '.'
    return out

PARTS = ['Canning Town', 'Custom House', 'Silvertown', 'Plaistow', 'West Ham', 'Stratford', 'Forest Gate', 'Upton', 'Upton Park', 'Not placed']
NEW = {'West Street @ s', 'South Street @ s', 'Queen Street @ s', 'North Street @ s'}
PILOT = street_trades.PILOT
for s in streets:
    s['metres'] = sum(map(length, s['lines']))
    if s['key'] in PILOT:
        s['where'] = s['where'] or ('Old Canning Town' if s['x'] < 335 else 'Canning Town')
        s['place'] = place = 'Canning Town' if s['where'].startswith('by ') or s['where'] == 'Barking Road' else s['where']
        slug = re.sub(r'[^a-z0-9]+', '-', re.sub(r"['’]", '', (s['name'] + ' ' + (s['where'] if s['key'] in street_register.TWINS else place)).lower())).strip('-')
        s['slug'] = slug if re.search('canning-town|tidal', slug) else slug + '-canning-town'; s['part'] = 'Canning Town'
    else:
        s['place'] = s['part'] = s['area'] or 'West Ham'; s['part'] = s['area'] if s['area'] in PARTS else 'Not placed'
        s['where'] = 'in Stratford New Town' if s['key'] in NEW else 'off Stratford High Street' if re.search(r' s -?\d+$', s['key']) else 'in ' + s['place'] if s['area'] else ''
        s['slug'] = re.sub(r'[^a-z0-9]+', '-', re.sub(r"['’]", '', s['name'] + ' ' + (s['where'].replace('in ', '').replace('off ', 'by ') if s['key'] in NEW or 'High Street' in s['where'] else s['place'])).lower()).strip('-')
    s['title'] = f"{s['name']}, {s['place']}"
same_name = defaultdict(list)
for s in streets: same_name[s['name']].append(s)
c = Counter(s['slug'] for s in streets); assert max(c.values()) == 1, [k for k in c if c[k] > 1]

def svg(s, all_streets, box=None, label=True):
    big = box is None
    if big: pts = [p for l in s['lines'] for p in l]; cx = (min(p[0] for p in pts) + max(p[0] for p in pts)) / 2; cz = (min(p[1] for p in pts) + max(p[1] for p in pts)) / 2; r = max(170, min(420, max(max(abs(p[0] - cx), abs(p[1] - cz)) for p in pts) * 1.15)); box = (cx - r * 1.25, cz - r, 2.5 * r, 2 * r)
    x0, z0, w, h = box; k = w / (700 if s is None else 430); out = []
    d = lambda l: 'M' + 'L'.join(f'{p[0]:.0f} {p[1]:.0f}' for p in l)
    seen, frame = [], [[(x0, z0), (x0 + w, z0 + h)]]; BOX.pop(id(frame), None)
    for q in all_streets:
        if not q['lines'] or far(q['lines'], frame, 1) or not any(x0 < p[0] < x0 + w and z0 < p[1] < z0 + h for l in q['lines'] for p in l): continue
        me = s is not None and q is s
        path = ''.join(d(l) for l in q['lines'])
        out.append((me, f'<a href="{q["slug"]}.html"{" aria-current=page" if me else ""}><title>{e(q["title"])}</title><path class="hit" d="{path}"/><path class="{"me" if me else "st"}" d="{path}"/></a>'))
        if label and not me:
            l = max(q['lines'], key=length); (mx, mz), (ux, uz) = middle(l); a = math.degrees(math.atan2(uz, ux)); a = a - 180 if a > 90 else a + 180 if a < -90 else a
            fs = 12 * k; tw = len(q['name']) * fs * .52
            if length(l) > tw * .8 and x0 + tw / 2 < mx < x0 + w - tw / 2 and z0 + 14 * k < mz < z0 + h - 14 * k and all(math.dist((mx, mz), o) > (62 if s is None else 30) * k for o in seen):
                seen.append((mx, mz)); out.append((True, f'<text transform="translate({mx:.0f} {mz:.0f}) rotate({a:.0f})" dy="{-5 * k:.1f}" font-size="{fs:.1f}">{e(q["name"])}</text>'))
    out.sort(key=lambda t: t[0])
    return f'<svg class="plan{" all" if s is None else ""}" viewBox="{x0:.0f} {z0:.0f} {w:.0f} {h:.0f}" style="--k:{k:.3f}" role="img" aria-label="Plan of {e(s["title"]) if s else "the streets"} and the streets around it, traced from the Ordnance Survey plan of 1893 to 1896">' + ''.join(t for _, t in out) + '</svg>'

FEEDBACK = 'https://docs.google.com/forms/d/e/1FAIpQLSfJrr1wbomUp-0JcmSDv4CUtZ4FApXw7hWHUnyXUec-7g_jmA/viewform?usp=pp_url&amp;entry.2065892129='  # docs/world/feedback.js
from urllib.parse import quote


def page(title, desc, body, path, extra=''):
    return f'''<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>{e(title)}</title>
    <meta name="description" content="{e(desc)}" />
    <link rel="canonical" href="{SITE}streets/{path}" />
    <meta property="og:title" content="{e(title)}" />
    <meta property="og:description" content="{e(desc)}" />
    <meta property="og:image" content="{SITE}home/opening.webp" />
    <link rel="stylesheet" href="../home/site.css" />
    <link rel="stylesheet" href="streets.css" />
    <script src="../home/mode.js"></script>
  </head>
  <body>
    <header class="top wrap">
      <a class="me" href="../">West Ham and the River Lea</a>
      <nav aria-label="Site"><a href="./">Find a street</a><a href="../world/">The landscape</a><a href="../maps/">Historic maps</a><a href="../about.html">How do we know?</a></nav>
      <button type="button" class="mode" hidden>Dark mode</button>
    </header>
    <main class="wrap street">
{body}
    </main>
    <footer class="foot wrap"><div>
      <p>A public history project by <a href="https://jimclifford.ca/">Jim Clifford</a>, Department of History, University of Saskatchewan.</p>
      <p><a href="{FEEDBACK}{quote("About: " + title + chr(10) * 2, safe="")}">Report a mistake or send feedback</a></p>
    </div></footer>{extra}
  </body>
</html>
'''

def plural(n, one, many=None): return f'{n:,} {one if n == 1 else many or one + "s"}'
borough = {}
for y, d in T.items():
    good = [r for r in d['rows'] if r.get('houses')]
    borough[int(y)] = (sum((r['infectious'] or 0) + (r['other'] or 0) for r in good), sum(r['houses'] for r in good))
def numbers(t):
    # Bold in the report = a notice was served. Keep only house numbers, never anything else printed there.
    out, bold = [], False
    for part in re.split(r'(</?b>|\*\*)', t):
        if part in ('<b>', '</b>', '**'): bold = part == '<b>' or (part == '**' and not bold); continue
        out += [(n, bold) for n in re.findall(r'\b\d{1,4}[a-zA-Z]?\b', part)]
    return out
twice = []; impossible = []
# Two Edward Streets, with 10 and 86 houses. In 1899 and 1900 the report gives the short one 21 and 23 deaths and the long one 2 and 1;
# from 1903 it is the other way about. Checked on the page images (b18223059 p. 145, b19971217 p. 135). 1901 (11 and 9) is uncertain too.
SWAPPED = {'Edward Street': (1899, 1900, 1901), 'Edward Street, Canning Town': (1899, 1900, 1901)}
_two = 'There were two Edward Streets in Canning Town, one with about 86 houses and one with about 10. The reports for 1899 and 1900 print 21 and 23 deaths against the short street, and only 2 and 1 against the long one. '
SWAP_NOTE = dict.fromkeys(SWAPPED, _two + 'The two lines were probably exchanged by mistake, and the line for 1901 may be wrong as well. The figures are shown here as they were printed.')
SEEN = {1909}  # years whose impossible lines were looked up on the page image
by_length = sorted(streets, key=lambda q: -q['metres'])
for s in streets:
    k, name, yrs = s['key'], s['name'], s['years']
    row = {y: r[0] for y, r in yrs.items()}
    houses = [row[y]['houses'] for y in row if row[y].get('houses')]
    h1901 = next((row[y]['houses'] for y in sorted(row, key=lambda y: abs(y - 1901)) if row[y].get('houses')), None)
    shops = trades.get(k, []); pubs = [t for t in shops if t.get('pub')]
    # Lines printed in the reports that cannot be right. They stay in the table, marked; doubtful totals are left out of the sums.
    unsure = {y for y in row if y in SWAPPED.get(k, ())}
    babies = sorted(y for y in row if y >= 1909 and (row[y].get('infants') or 0) > (row[y]['infectious'] or 0) + (row[y]['other'] or 0))
    impossible.extend((name, y) for y in babies)
    deaths = sum((r['infectious'] or 0) + (r['other'] or 0) for y, r in row.items() if y not in unsure)
    owners = homes.get(k, [])
    near = sorted((q for q in streets if q is not s and not far(s['lines'], q['lines'], 14) and gap(s['lines'], q['lines']) < 14), key=lambda q: q['name'])
    p = []
    lead = f"{name} was a street in {s['place'] + ', in ' if s['place'] != 'West Ham' else ''}the County Borough of West Ham" + (f", with about {h1901} houses in the early 1900s." if h1901 else '.') if k not in LONG else f"{name} was one of the main roads of {MAIN[k]}, in the County Borough of West Ham."
    if k in PILOT and (s['where'].startswith('by ') or s['where'] == 'Barking Road'): lead += f" This is the one {s['where'] if s['where'].startswith('by ') else 'off the Barking Road'}."
    if k not in PILOT and (k in NEW or 'High Street' in s['where']): lead += f" This is the one {s['where']}."
    began = min(yrs) if yrs else None
    if not s['lines']: lead += ' We have not found it on the Ordnance Survey plan of the 1890s, so we cannot show it on the map.' + (f' It first appears in the health report for {began}, and may have been built about then.' if began and began >= 1898 and not shops and not owners else '')
    if shops: lead += f" In 1896 the directory listed {plural(len(shops), 'shop, pub, business or institution', 'shops, pubs, businesses and institutions')} here."
    if k in street_register.OTHER: lead += ' It was ' + ' and '.join(f'{w} called {n}' if w in ('later', 'once', 'earlier', 'at first') else f'called {n} {w}' for w, n in street_register.OTHER[k]) + '.'
    twins = [q for q in same_name[name] if q is not s]
    if s['lines']:
        l = max(s['lines'], key=length); (mx, mz), (ux, uz) = middle(l); lb = label_of(s)
        if lb:   # look at the place where the landscape already shows the name
            q = next((b['at'][0], b['at'][2]) for b in labels if b['id'] == lb); l, a, b = min(((l, a, b) for l in s['lines'] for a, b in zip(l, l[1:]) if a != b), key=lambda v: seg(q, v[1], v[2])); d = math.dist(a, b); (mx, mz), (ux, uz) = q, ((b[0] - a[0]) / d, (b[1] - a[1]) / d)
        back = min(75, length(l) / 2 + 25)
        at = ','.join(f'{v:.0f}' for v in (mx - ux * back, 30, mz - uz * back, mx + ux * 25, 2, mz + uz * 25))
    p.append(f'''      <p class="crumb"><a href="./">West Ham streets</a></p>
      <h1>{e(name)}</h1>
      <p class="label">{e(s['place'] + ', West Ham' if s['place'] != 'West Ham' else 'West Ham')}</p>
      <div class="two head"><div>
        <p class="lead">{e(lead)}</p>''')
    if s['lines']: p.append(f'        <p class="actions"><a class="go first" href="../world/?at={at}&amp;name={e(name)}">See the street in 1900</a> <a class="go" href="../maps/?street={s['slug']}">See it on the old maps</a></p>')
    if twins: p.append(f'        <p class="near"><strong>Not this {e(name)}?</strong> There was more than one in the borough: ' + ', '.join(f'<a href="{q["slug"]}.html">{e(q["name"])} {e(q["where"] if not q["where"][:1].isupper() else "in " + q["where"] if q["where"] != "Barking Road" else "off the Barking Road")}</a>' for q in twins) + '.</p>')
    if near: p.append('        <p class="near"><strong>Streets it met or passed:</strong> ' + ', '.join(f'<a href="{q["slug"]}.html">{e(q["name"])}</a>' for q in near) + '.</p>')
    p.append('      </div>' + (f'<figure>{svg(s, by_length)}<figcaption>Traced from the Ordnance Survey plan of 1893 to 1896. Choose a street to go to its page.</figcaption></figure>' if s['lines'] else '') + '</div>')
    jump = []
    S = [dict(claims[i] if isinstance(i, str) else i, score=5) for i in stories.get(k, [])]
    for c in S: c['words'], c['cited'], c['when'] = says(k, c), cite(c), when(c['date'])
    for f in sorted(FINDS.get(k, []), key=lambda f: -f['score']):
        if any(sort_date(c['date'])[0] == sort_date(f['date'])[0] and alike(c['words'], f['says']) > .5 and not ('kind' in f and c.get('from') == f['id'].split(':')[0]) for c in S): twice.append((k, f['id'])); continue
        name_, u = find_source(f); w = told_when(f['date']); S.append({'from': f['id'].split(':')[0], 'date': f['date'], 'score': f['score'], 'kind': f.get('kind'), 'words': f['says'], 'when': w[0].upper() + w[1:], 'cited': f'<a href="{e(u)}">{e(name_)}</a>' if u else e(name_)})
    S.sort(key=lambda c: sort_date(c['date']))
    rows = lambda L, each=True: '<dl class="facts">' + ''.join(f'<div><dt>{e(c["when"])}</dt><dd>{e(c["words"])}' + (f' <span class="source">{c["cited"]}.</span>' if each else '') + '</dd></div>' for c in L) + '</dl>'
    for sid, head, more, kinds in (('stories', 'What happened here', 'event', None), ('works', 'Works and industry', 'entry', ('works',)), ('institutions', 'Churches, schools and public buildings', 'entry', ('church', 'school', 'building'))):
        L = [c for c in S if (c.get('kind') in kinds if kinds else c.get('kind') not in ('works', 'church', 'school', 'building'))]
        if not L: continue
        best = sorted(L, key=lambda c: -c['score'])[:12] if len(L) > 14 else L; rest = [c for c in L if not any(c is b for b in best)]
        each = any(not str(c.get('from')).startswith('vch') for c in L); seen = sorted({c['cited'] for c in L})   # one source for the whole list is named once, at its foot
        p.append(f'      <section id="{sid}"><h2>{head}</h2>' + rows([c for c in L if any(c is b for b in best)], each) + (f'<details><summary>{plural(len(rest), "more " + more, "more entries" if more == "entry" else None)}</summary>' + rows(rest, each) + '</details>' if rest else '') + ('' if each else vch_foot(seen)) + '</section>')
    lid = label_of(s); card = cards.get(lid) if lid else None
    if card and k not in SAID:
        words = card['text'][:1] if k == 'Stephenson Street' else card['text']
        p.append('      <section id="about"><h2>About the street</h2>' + ''.join(f'<p>{e(w)}</p>' for w in words) + '<p class="source">' + '; '.join(f'<a href="{e(CARDS["sources"][x][1])}">{e(CARDS["sources"][x][0])}</a>' for x in card['sources']) + '.</p></section>')
    B = [] if not s['lines'] else [(b, cards.get(b['id'])) for b in labels if b['kind'] in ('place', 'works') and s['metres'] < 1500 and close_by(stands(b), s['lines']) and off((stands(b)[0], stands(b)[2]), s['lines']) < 24]
    B = [(b, c) for b, c in B if 'station' not in b['text'].lower() or 'fire' in b['text'].lower()]
    B = [(b, c) for b, c in B if not any(re.sub(r'\W', '', t['name'].lower()).startswith(re.sub(r'\W', '', b['text'].lower())[:9]) for t in shops)]
    if B:
        p.append('      <section id="buildings"><h2>Buildings on or beside the street</h2><ul class="plain">' + ''.join(f'<li><strong>{e(b["text"])}</strong>' + (f' {e(re.sub(r"<[^>]+>", "", c["text"][0]))}' if c and c.get('text') else '') + '</li>' for b, c in B) + '</ul><p class="source">Placed from the Ordnance Survey plan of 1893 to 1896.</p></section>')
    if shops:
        rows = ''.join(f'<tr><td>{e(t["no"])}</td><td>{e(t["name"])}</td><td>{e(t["trade"])}</td></tr>' for t in shops)
        p.append(f'''      <section id="shops"><h2>Shops, pubs and businesses in 1896</h2>
        <p>Surnames come first, as the directory prints them. It lists people in trade. Most families in the street are not in it.</p>
        <div class="scroll"><table class="list"><thead><tr><th>No.</th><th>Name</th><th>Trade</th></tr></thead><tbody>{rows}</tbody></table></div>
        <p class="source"><a href="https://specialcollections.le.ac.uk/digital/collection/p16445coll4">Kelly’s Suburban Directory, 1896</a>, University of Leicester Special Collections. Read by machine, so a name may be misspelt.</p></section>''')
    # animals
    cow = COWS.get(k); keep = [t for t in shops if ANIMAL.search(t['trade'])]; own = BEASTS.get(k, []); cow_line = ''
    if cow or keep or own:
        q = []
        if cow and cow['cows']:
            C = {int(y): n for y, n in cow['cows'].items()}; y0, y1 = min(C), max(C); top_y = max(C, key=lambda y: C[y]); heads = lambda n: f'{n} cow' + ('s' if n != 1 else '')
            q.append('Cows were kept here, as they were in many streets of the borough, to sell fresh milk. The Medical Officer’s reports counted ' + (f'{heads(C[y0])} in {y0}' if len(C) == 1 else f'{heads(C[y0])} in {y0}' + (f', {C[top_y]} in {top_y}' if top_y not in (y0, y1) else '') + f' and {C[y1]} in {y1}') + '.')
            cow_line = f"{heads(C[top_y])[0].upper() + heads(C[top_y])[1:]} {'was' if C[top_y] == 1 else 'were'} kept in this street in {top_y}."
        K4 = [x for x in (cow or {}).get('keepers', []) if x['year'] == 1904 and re.search('[A-Za-z]', x['name'])]
        for x in K4: q.append(f"In 1904 the keeper was {x['name']}" + (f" at No. {x['no']}" if x['no'] else '') + '.' + (f" The shed had room for {x['room']}." if x.get('room') else ''))
        if cow and cow.get('list1900') is not None and not K4: q.append('The report for 1900 lists a cowshed' + (f" at No. {cow['list1900']}" if cow['list1900'] else ' here') + '.'); cow_line = cow_line or 'There was a cowshed here in 1900.'
        src_c = sorted({min(C), *( [1904] if K4 else []), max(C)} & set(REPORT)) if cow and cow['cows'] else [1900] if cow else []
        body = f'<p>{e(" ".join(q))}</p>' if q else ''
        for o in own: body += f'<p>{e(o["text"])} <span class="source">{e(o["source"])}.</span></p>'
        if keep:
            body += '<p>In the directory of 1896:</p><ul class="plain">' + ''.join(f'<li>{"<strong>No. " + e(t["no"]) + "</strong> " if t["no"] else ""}{e(t["name"])}, {e(t["trade"])}</li>' for t in keep) + '</ul>'
            if any('dair' in t['trade'].lower() for t in keep) and not cow: body += '<p class="source">A dairy in the directory was often only a shop that sold milk. The health reports do not list cows in this street.</p>'
        if src_c: body += '<p class="source">' + ' and '.join(f'<a href="{REPORT[y]}">Medical Officer of Health, report for {y}</a>' for y in src_c if REPORT.get(y)) + '. Before 1903 the reports do not give a count.</p>'
        p.append(f'      <section id="animals"><h2>Animals in the street</h2>{body}</section>')
        if not cow_line and own: cow_line = own[0].get('card', '')
        if not cow_line and keep:
            g = [w for w, rx in (('a cowkeeper', r'cowk|cow k'), ('a dairy', 'dair|milk'), ('a horse slaughterer', 'horse sla'), ('a pig dealer', 'pig'), ('a farrier', 'farrier|shoeing'), ('a vet', 'veterin|vet '), ('a horse dealer', 'horse deal'), ('a job master, who hired out horses', 'job'), ('a cab owner', '^cab|cab own|cab prop'), ('a bird dealer', 'bird'), ('a naturalist', 'natural'), ('a corn dealer', 'corn'), ("a cats' meat dealer", "cat.?s"), ('a saddler', 'saddl|harness')) if any(re.search(rx, t['trade'], re.I) for t in keep)][:3]
            if g: cow_line = f"The directory of 1896 lists {listing(g)} here."
    if owners:
        rows = ''.join(f'<tr><td>{e(t["no"])}</td><td>{e(t["name"])}</td></tr>' for t in owners)
        p.append(f'''      <section id="householders"><h2>Householders listed in 1896</h2>
        <p>The directory also printed {plural(len(owners), 'private householder')} in {e(name)}, with no trade given. It never set out to list everyone, and it leaves out most lodgers and tenants.</p>
        <details{' open' if len(owners) < 13 else ''}><summary>{plural(len(owners), 'name')}</summary><div class="scroll"><table class="list"><thead><tr><th>No.</th><th>Name</th></tr></thead><tbody>{rows}</tbody></table></div></details>
        <p class="source"><a href="https://specialcollections.le.ac.uk/digital/collection/p16445coll4">Kelly’s Suburban Directory, 1896</a>. Read by machine, so a name may be misspelt.</p></section>''')
    P7, P0 = PEOPLE[1897].get(k), PEOPLE[1900].get(k); first = P7 or P0
    part = bool(first and first['houses'] and houses and first['houses'] < .62 * min(houses))
    said = lambda P: f"<strong>{P['people']:,} {'people in ' + str(P['houses']) + (' houses' if P['houses'] > 1 else ' house') if P['houses'] else 'people'}</strong>" + (f", about {P['people'] / P['houses']:.0f} to a house" if P['houses'] else '') + f". Of these, {P['children']:,} were children under 13."
    if first:
        q = []
        if P7: q.append(f"In 1897 the Medical Officer of Health had the people counted from house to house. In {e(name)} there were {said(P7)}")
        if P0: q.append(("In 1900 the count was made again, and found " if P7 else f"In 1900 the Medical Officer of Health and the health visitors went from door to door. In {e(name)} they counted ") + said(P0) + ' The report for 1900 warns that some families may have given too low a number.')
        if part: q.append(f'The count seems to leave out some of the houses. The street had about {h1901}.')
        p.append(f'''      <section id="people"><h2>How many people lived here</h2><p>{' '.join(q)}</p><p class="source">{' and '.join(f'<a href="{REPORT[y]}">Medical Officer of Health, report for {y}</a>' for y, P in ((1897, P7), (1900, P0)) if P)}.</p></section>''')
    good = [y for y in row if row[y].get('houses') and y in borough and y not in unsure]
    a = sum((row[y]['infectious'] or 0) + (row[y]['other'] or 0) for y in good); hs = sum(row[y]['houses'] for y in good)
    # Which columns this street's rows carry.
    kids = any(row[y].get('infants') is not None for y in row)
    if row:
        sure = [y for y in row if y not in unsure]
        worst = max(sure, key=lambda y: (row[y]['infectious'] or 0) + (row[y]['other'] or 0))
        tot = lambda y: (row[y]['infectious'] or 0) + (row[y]['other'] or 0)
        top = max(map(tot, row)) or 1
        tr = ''.join(f'<tr><th scope="row">{f"""<a href="{REPORT[y]}">{y}</a>""" if REPORT[y] else y}{" *" if y in unsure or y in babies else ""}</th><td>{row[y].get("houses") or ""}</td><td>{row[y]["infectious"] or 0}</td><td>{row[y]["other"] or 0}</td>' + (f'<td>{(row[y].get("infants") or 0) if y >= 1909 else ""}</td>' if kids else '') + f'<td class="bar" aria-hidden="true"><i style="width:{100 * tot(y) / top:.0f}%"></i></td></tr>' for y in sorted(row))
        text = f"Each year the borough’s Medical Officer of Health counted the deaths in every street. The reports we hold count {plural(deaths, 'death')} in {name} over {plural(len(sure), 'year')}" + (f", most of them in {worst}, with {tot(worst)}." if False else '.')
        if len(sure) >= 6 and tot(worst) > 1: text += f" The worst of those years was {worst}, with {tot(worst)}."
        if len(good) >= 8 and hs > 200:
            r1, r2 = 100 * a / hs, 100 * sum(borough[y][0] for y in good) / sum(borough[y][1] for y in good)
            text += f" On average that is about {r1:.0f} deaths a year for every 100 houses, against about {r2:.0f} across the borough’s streets in the same years. Many houses held more than one family, so this is not a death rate."
        star = ''.join(f'\n        <p class="source">* {x}</p>' for x in [
            f'{SWAP_NOTE[k]} We have left {listing([str(y) for y in sorted(unsure)])} out of the totals above.' if unsure else '',
            f"The line for {listing([str(y) for y in babies])} gives more deaths of babies than deaths in all, so one of its figures must be wrong. {'We checked it against the page of the report, and it is printed that way.' if set(babies) <= SEEN else 'We have only a transcription of that report, so the mistake may be in the copying.'}" if babies else ''] if x)
        p.append(f'''      <section id="health"><h2>Health, year by year</h2><p>{e(text)}</p>
        <div class="scroll"><table class="years"><thead><tr><th>Year</th><th>Houses, about</th><th>Deaths from the main infectious diseases</th><th>Other deaths</th>{"<th>Of all these, babies under one</th>" if kids else ""}<th class="bar"><span class="skip">Total</span></th></tr></thead><tbody>{tr}</tbody></table></div>{star}
        <p class="source">The reports count seven main infectious diseases together. Years are left out where we have no report, or where the line for this street could not be read with confidence. The figures were read by machine from the scans, and most were checked against a second reading. Look at the report itself before relying on one.</p></section>''')
    ins = {y: numbers(row[y]['inspected']) for y in sorted(row) if row[y].get('inspected')}
    ins = {y: v for y, v in ins.items() if v and all(int(re.match(r'\d+', n)[0]) < 1000 for n, _ in v)}
    if ins:
        body = ''.join(f'<div><dt>{y}</dt><dd>' + ', '.join(f'<b>{n}</b>' if b else n for n, b in v) + '</dd></div>' for y, v in ins.items())
        p.append(f'''      <section id="houses"><h2>Was the house inspected?</h2>
        <p>If you know the house number, look for it here. Council inspectors visited these houses. A number in <b>bold</b> had a notice served on it, usually to clean or repair something. Being on the list says as much about the landlord as the family.</p>
        <details><summary>Houses inspected, {min(ins)} to {max(ins)}</summary><dl class="facts numbers">{body}</dl></details></section>''')
    p.append(f'''      <section id="next"><h2>Looking for a family here?</h2>
        <p>{'Apart from the names above, we' if shops or owners else 'We'} do not hold lists of the people who lived in {e(name)}. These are the places to look next.</p>
        <ul class="plain">
          <li><strong>The census</strong> names everyone in each house, every ten years from 1841 to 1921. Search by name, or by street, on a family history site. <a href="https://www.nationalarchives.gov.uk/help-with-your-research/research-guides/census-records/">The National Archives explains how</a>.</li>
          <li><strong>Baptism, marriage and school registers</strong> often give the street and the father’s work. Newham’s archives and the Essex Record Office are the places to ask.</li>
          <li><strong>Births, marriages and deaths</strong> from 1837 were registered by district. <a href="https://www.freebmd.org.uk/">FreeBMD</a> is a free index made by volunteers, for searching by name. It gives the district and the quarter of the year, not the street. The certificate itself gives the address.</li>
          <li><strong>Church registers</strong> are being copied by volunteers at <a href="https://www.freereg.org.uk/">FreeREG</a>, also free. Not every West Ham church is there, so look at the list of places it covers first.</li>
          <li><strong>Street names and house numbers changed.</strong> West Ham had several streets of the same name, so check the district as well.</li>
        </ul></section>''')
    top_trades = [t for t, _ in Counter(t['trade'] for t in shops if t['trade'] and not t.get('pub')).most_common(3)]
    desc = f"{s['title']}, about 1900: " + ', '.join(x for x in [f'about {h1901} houses' if h1901 else '', f'{len(shops)} shops and businesses in 1896' if len(shops) > 1 else '', f'{len(owners)} householders named' if len(owners) > 4 else '', 'health and housing records year by year' if row else '', 'a map and a 3D view' if s['lines'] else ''] if x) + '. For family and local historians.'
    # The short version, for the card that opens from the street's name in the landscape.
    brief, src = [], []
    told = ' '.join(card['text']) if card else ''
    if first and '1897' not in told:
        y = 1897 if P7 else 1900
        brief.append(f"In {y} a count from house to house found {first['people']:,} people here" + (f" in {plural(first['houses'], 'house')}, about {first['people'] / first['houses']:.0f} to a house." if first['houses'] else '.') + (' It seems to leave out some of the houses.' if part else '')); src.append([f'Annual Report of the Medical Officer of Health, West Ham, for {y} (Wellcome Collection)', REPORT[y]])
    elif not card and h1901: brief.append(f'A street of about {plural(h1901, "house")} in the early 1900s.' if k not in LONG else ''); src.append(['Annual reports of the Medical Officer of Health, West Ham (Wellcome Collection)', REPORT[1903]])
    S = [{**c, 'words': SHORT[k]} if k in SHORT and c.get('from') == 'albion-1898' else c for c in S]
    fit = [c for c in S if len(c['words']) < 260 and c.get('id') != 'land-sewmap-006' and c['score'] >= 4 and 1850 < sort_date(c['date'])[0] < 1938]
    if fit and not (card and (k in SAID or len(card['text']) > 1)):
        c = max(fit, key=lambda c: (1885 <= sort_date(c['date'])[0] <= 1914, c['score'], sort_date(c['date']))); m = re.search(r'href="([^"]+)">(.+?)</a>', c['cited']); w = c['when']
        brief.append(f"{w[0].upper() + w[1:]}: {c['words']}"); src.append([html.unescape(m[2]), html.unescape(m[1])] if m else [html.unescape(c['cited']), None])
    if shops and 'directory' not in told: brief.append(shops_line(shops)); src.append(CARDS['sources']['kellys-1896'])
    if cow_line and 'cow' not in told and 'dair' not in told:
        brief.append(cow_line); y = C and max(C, key=lambda y: C[y]) if cow and cow['cows'] else 1900
        src.append([f'Annual Report of the Medical Officer of Health, West Ham, for {y} (Wellcome Collection)', REPORT.get(y)] if cow else CARDS['sources']['kellys-1896'] if keep else [own[0]['source'], None])
    if not card and len(brief) < 3 and len(good) >= 8 and hs > 30 * len(good) and 4 < r1 < 30 and round(r1) != round(r2):
        brief.append(f'Each year about {r1:.0f} people died here for every 100 houses. Across the borough’s streets it was about {r2:.0f}. Many houses held more than one family.')
        if not any('Medical' in x[0] for x in src): src.append(['Annual reports of the Medical Officer of Health, West Ham (Wellcome Collection)', REPORT[1903]])
    if not brief and not card: brief.append('A short street with few records of its own. We have its entries in the health reports.'); src.append(['Annual reports of the Medical Officer of Health, West Ham (Wellcome Collection)', REPORT[1903]])
    src = [x for i, x in enumerate(src) if x not in src[:i]]
    if not s['lines']: s['card'] = None
    else: s['card'] = {'id': 'street-' + s['slug'], 'name': lid, 'text': name.replace("'", '’'), 'at': [round(mx), 5, round(mz)], 'words': [w.replace("'", '’') for w in brief if w], 'sources': src, 'more': s['slug'], 'metres': s['metres']}
    s['desc'] = desc; s['was'] = ' and '.join(n for _, n in street_register.OTHER.get(k, [])); s['shops'] = len(shops); s['stories'] = len(S); s['houses'] = h1901
    (OUT / f"{s['slug']}.html").write_text(page(f"{s['title']}: a street history", desc, '\n'.join(p), s['slug'] + '.html'))

order = sorted(streets, key=lambda s: (s['name'], s['where']))
def item(s):
    alt = ' '.join(street_register.ALIAS.get(s['name'], []) + [n for _, n in street_register.OTHER.get(s['key'], [])])
    extra = ' · '.join(x for x in ['also ' + s['was'] if s['was'] else '', s['where'] if s['key'] in street_register.TWINS or s['where'] not in ('Canning Town', '', 'in ' + s['place']) else '', f"{s['houses']} houses" if s['houses'] else '', plural(s['shops'], 'business', 'businesses') if s['shops'] else ''] if x)
    return f'<li data-find="{e((s["name"] + " " + s["where"] + " " + alt).lower().replace(chr(39), "").replace("’", ""))}"><a href="{s["slug"]}.html">{e(s["name"])}</a> <span>{e(extra)}</span></li>'
rich = [s for q in ('Bidder Street', 'Abbey Road @ wh', 'High Street @ s', 'Angel Lane @ s', 'Constance Street @ sil', 'Balaam Street @ p', 'Romford Road @ fg') for s in streets if s['key'] == q]
def district(d):
    L = [s for s in order if s['part'] == d]; q = [p for s in L if s['key'] not in LONG for l in s['lines'] for p in l]
    if not L: return ''
    plan = ''
    if q:
        x0, x1 = min(p[0] for p in q) - 30, max(p[0] for p in q) + 30; z0, z1 = min(p[1] for p in q) - 30, max(p[1] for p in q) + 30
        plan = f'<details class="planbox"><summary>Find it on the plan of {e(d)}</summary><figure class="whole">{svg(None, [s for s in by_length if s["part"] == d], (x0, z0, x1 - x0, z1 - z0))}<figcaption>The streets as they stood on the Ordnance Survey plan of 1893 to 1896. North is at the top.</figcaption></figure></details>'
    head = d if d != 'Not placed' else 'Streets we have not placed on the map'
    note = '<p>These are in the health reports or the directory, but not on the plan of the 1890s. Many were built after it.</p>' if d == 'Not placed' else ''
    return f'<section class="part" id="{d.lower().replace(" ", "-")}"><h2>{e(head)} <span>{len(L)}</span></h2>{note}{plan}<ul class="streets">{"".join(map(item, L))}</ul></section>'
body = f"""      <h1>Find a street in West Ham</h1>
      <p class="lead">Did your family live here? Choose a street to see what we know about it about 1900: the shops and pubs, the houses, the cows and horses, the health of the street, and a view of it in the landscape.</p>
      <form class="find" role="search" onsubmit="return false"><label for="q">Street name</label><input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="Abbey Road" /></form>
      <p id="none" role="status" hidden>No street of that name here. This list covers the old County Borough of West Ham: Stratford, West Ham, Forest Gate, Upton, Plaistow, Canning Town, Custom House and Silvertown. East Ham and Leyton were separate. Spellings varied, so try the first few letters.</p>
      <p class="near" id="rich"><strong>Good places to start:</strong> {', '.join(f'<a href="{s["slug"]}.html">{e(s["name"])}</a>' for s in rich)}.</p>
      <p class="near" id="parts"><strong>Or go to a district:</strong> {', '.join(f'<a href="#{d.lower().replace(" ", "-")}">{d}</a>' for d in PARTS if d != 'Not placed')}.</p>
      {''.join(map(district, PARTS))}"""
script = '''
    <script>
      const q = document.querySelector('#q'), items = [...document.querySelectorAll('.streets li')];
      const plain = (t) => t.toLowerCase().replace(/['’.]/g, '').replace(/\\bst$/, 'st').replace(/\\brd\\b/, 'road').trim();
      const sift = () => {
        const words = plain(q.value).split(/\\s+/).filter(Boolean);
        let n = 0;
        for (const li of items) { li.hidden = !words.every((w) => li.dataset.find.split(' ').some((t) => t.startsWith(w))); n += !li.hidden; }
        for (const part of document.querySelectorAll('.part')) part.hidden = !part.querySelector('.streets li:not([hidden])');
        document.querySelector('#parts').hidden = words.length > 0;
        document.querySelector('#none').hidden = n > 0;
        document.querySelector('#rich').hidden = words.length > 0;
      };
      q.addEventListener('input', sift);
      q.addEventListener('keydown', (ev) => { const left = items.filter((li) => !li.hidden); if (ev.key === 'Enter' && q.value && left.length) location.href = left[0].querySelector('a').href; });
      sift();
    </script>'''
(OUT / 'index.html').write_text(page('Find a street in West Ham: street histories about 1900', f'Look up {len(streets)} streets in Stratford, Forest Gate, Plaistow, Canning Town, Silvertown and the rest of West Ham, as they were about 1900: shops, pubs, houses, animals, health records, maps and a 3D view. For family and local historians.', body, '', script))
(ROOT / 'docs/world/streets.json').write_text(json.dumps([{x: v for x, v in s['card'].items() if v is not None and x != 'metres'} for s in order if s['card']], ensure_ascii=False, separators=(',', ':')).replace('},{"id"', '},\n{"id"') + '\n')
# The street lines for the historic maps page, in hundred-thousandths of a degree from 51.5 N, 0 E (about a metre).
from scene_degrees import degrees
flat = lambda l: [n for x, z in l for lat, lon in [degrees(x, z)] for n in (round((lat - 51.5) * 1e5), round(lon * 1e5))]
(ROOT / 'docs/maps/data/streets.json').write_text(json.dumps([{'id': s['slug'], 'n': s['name'].replace("'", '’'), 'p': s['place'], 'l': [flat(l) for l in s['lines']]} for s in order if s['lines']], ensure_ascii=False, separators=(',', ':')).replace('},{"id"', '},\n{"id"') + '\n')
urls = ['', 'world/', '1810/', 'maps/', 'tour.html', 'about.html', 'project.html', 'streets/', 'directory/', 'read/'] + [f'read/{s}.html' for s in ('marsh', 'resources', 'knight', 'howards', 'imperial-sawmills', 'labour', 'health', 'floods')] + [f"streets/{s['slug']}.html" for s in order]
(ROOT / 'docs/sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'  <url><loc>{SITE}{u}</loc></url>\n' for u in urls) + '</urlset>\n')
assert all(s['part'] in PARTS for s in streets), 'a street is missing from the list'
assert sorted(impossible) == [('Boleyn Road', 1909), ('Dundee Road', 1909), ('Grant Street', 1912), ('Liverpool Terrace', 1911), ('Rochester Avenue', 1909)], f'more babies than deaths: look these up in the report: {impossible}'
print(disputed, 'disputed years left out;', len(streets), 'pages;', sum(s['shops'] for s in streets), 'directory entries;', sum(len(s['years']) for s in streets), 'street-years;', sum(1 for s in streets if s['stories']), 'streets with stories; start with', [s['name'] for s in rich])
print(len(twice), 'finds already told:', twice[:40]); print('missing report links', [y for y in YEARS if not REPORT[y]])
