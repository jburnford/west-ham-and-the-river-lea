#!/usr/bin/env python3
"""Data for the historic maps page (docs/maps): works, churches and other places with the words and sources of their cards,
the stories and the finds of 1810, all in latitude and longitude, and the list of sources printed in the page itself.
Run it after a change to docs/world/labels.json or cards.json, a story, or docs/1810/views.json. --check only compares.
The streets come from build_street_pages.py, which writes docs/maps/data/streets.json."""
import html, json, re, sys
from collections import Counter
from pathlib import Path
from scene_degrees import degrees

DOCS = Path(__file__).resolve().parent.parent / 'docs'
load = lambda f: json.loads((DOCS / f).read_text())
e = lambda t: html.escape(str(t), quote=True)

labels, cards = load('world/labels.json'), load('world/cards.json')
SRC = cards['sources']

# Sources made at the time, in the order the page lists them. Whatever is not named here is a later history.
def group(k):
    if k.startswith('goad-'): return 'plans'
    if re.match(r'moh-?1', k): return 'health'
    if k in ('kellys-1896', 'directories'): return 'directories'
    if k in ('os', 'os-1914', 'os-thames', 'works-1914'): return 'maps'
    if k in ('study', 'crory-jute', 'crory-howards', 'crory-soap', 'morley', 'engineer-1895', 'parker-1892', 'ttj-1882', 'ttj-1895'): return 'print'
    if k in ('photo-bidder-1891', 'works-front', 'ecr-1851', 'bfa-010697', 'wellcome-upton', 'rmg-albion', 'britain-at-work', 'simon'): return 'pictures'
    return 'later'

places, used, streets, times = [], {}, {}, Counter()
for b in labels:
    c = cards['cards'].get(b['id']) or {}
    keys = c.get('sources', [])
    for k in keys: used.setdefault(k, set()).add(b['id'])
    words = [re.sub(r'<[^>]+>', '', t) for t in c.get('text', [])]
    if b['kind'] == 'street': streets[b['id']] = {'t': words, 's': keys}; continue   # drawn from streets.json, which names this card
    x, _, z = b['at']
    times[b['id']] += 1   # a long river has its name in several places: the second is river-lea.2
    pid = b['id'] + (f'.{times[b["id"]]}' if times[b['id']] > 1 else '')
    if not words: words, keys = ['The Ordnance Survey named this works on its plan of the 1890s. We have not yet found out who ran it, or who worked here.'], ['os']; used['os'].add(pid)
    places.append({'id': pid, 'n': b['text'], 'k': b['kind'], 'r': b['rank'], 'll': degrees(x, z), 'at': [round(x), round(z)], 't': words, 's': keys})

starts = re.findall(r"\n    id: '([\w-]+)',(.*?)\n  \},", (DOCS / 'world/starts.js').read_text(), re.S)
stories = []
for sid, body in starts:
    if not (DOCS / f'goods/{sid}.json').exists(): continue
    get = lambda k: (re.search(rf"\n    {k}: '(.*?)',\n", body) or [None, None])[1]
    at = re.search(r'\n    at: \[(-?\d+), \d+, (-?\d+)\]', body)
    marks = {}
    for s in load(f'goods/{sid}.json')['stops']:
        if not s.get('mark'): continue
        x, _, z = s['mark']['at']; m = marks.setdefault((x, z), {'n': s['mark']['text'], 'll': degrees(x, z), 'stops': []})
        m['stops'].append([s['id'], s['title']])
    stories.append({'id': sid, 'g': get('group'), 'n': get('title'), 't': get('brief') or get('text'), 'll': degrees(int(at[1]), int(at[2])) if at else None, 'marks': list(marks.values())})
assert len(stories) == 7, [s['id'] for s in stories]

finds = [{'id': f['id'], 'y': f['year'], 'n': f['title'], 'll': degrees(*f['at'][:2]), 't': f['text'], 's': f['sources']} for f in load('1810/views.json')['finds']]
data = {'sources': {k: [*SRC[k], group(k)] for k in used}, 'places': places, 'streets': streets, 'stories': stories, 'finds': finds}
OUT = {DOCS / 'maps/data/places.json': json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('},{"id"', '},\n{"id"') + '\n'}

# ---------- the sources, as plain HTML ----------
# Every health report that has a public copy, as the street pages link them.
REPORTS = {}
for page in (DOCS / 'streets').glob('*.html'):
    for u, y in re.findall(r'<a href="(https://wellcomecollection\.org/works/\w+)">(?:Medical Officer of Health, report for )?(1[89]\d\d)</a>', page.read_text()): REPORTS[int(y)] = u
for k in used:
    if group(k) == 'health' and SRC[k][1]: REPORTS[int(re.search(r'\d{4}', k)[0])] = SRC[k][1]
on_map = {p['id'] for p in places}
def show(keys):
    n = len(set().union(*(used.get(k, set()) for k in keys)) & on_map)
    return f' <button type="button" class="where" data-source="{e(" ".join(keys))}">{n} place{"s" if n != 1 else ""} on the map</button>' if n else ''
def row(k, text=None):
    t, u = SRC[k]; t = text or t
    return f'<li>{f"""<a href="{e(u)}">{e(t)}</a>""" if u else e(t)}{show([k])}</li>'
def sheet(k): return re.search(r'sheet (\w+(?:-\d)?)', SRC[k][0])[1]
goad = sorted((k for k in used if group(k) == 'plans'), key=lambda k: (sheet(k)[0], [int(n) for n in re.findall(r'\d+', sheet(k))]))
when = lambda k: re.search(r'plan, (.+?), sheet', SRC[k][0])[1]
of = lambda g: [k for k in used if group(k) == g]
extra = [k for k in ('os-1914', 'works-1914') if k in used]
LIST = f'''
            <h3>Fire insurance plans</h3>
            <p>Charles Goad’s company drew the works for insurers: every shed, boiler and store, and what was kept in it. The British Library has put its copies online.</p>
            <ul class="src">{''.join(row(k, f"Sheet {sheet(k)}, {when(k)}") for k in goad)}</ul>
            <h3>Health reports</h3>
            <p>Each year the Medical Officer of Health reported on disease, housing and nuisances, street by street. The <a href="../streets/">street pages</a> use these figures. Scans at the Wellcome Collection:</p>
            <p class="years">{' '.join(f'<a href="{e(u)}">{y}</a>' for y, u in sorted(REPORTS.items()))}</p>
            <h3>Directories</h3>
            <p>Kelly’s names the shops, pubs and businesses, house by house. Its entries are on the street pages.</p>
            <ul class="src">{''.join(row(k) for k in of('directories'))}</ul>
            <h3>Maps and plans</h3>
            <p>The fourteen editions on this page are under “Old maps”. These sheets can be opened by themselves:</p>
            <ul class="src">{''.join(row(k) for k in ['os'] + extra)}</ul>
            <h3>Books and articles of the time</h3>
            <ul class="src">{''.join(row(k) for k in of('print'))}</ul>
            <h3>Photographs and pictures</h3>
            <ul class="src">{''.join(row(k) for k in of('pictures'))}</ul>
            <h3>Data from other projects</h3>
            <ul class="src">
              <li><a href="https://doi.org/10.5334/johd.602">“A Layer of Late Victorian London: The Building Footprints from the 1:1,056 Ordnance Survey Map (1891–1896)”</a>, by Remi Petitpierre, Isabella di Lenardo and others (2026), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. The buildings in the 3D landscape stand on these outlines.</li>
              <li><a href="https://www.openhistoricalmap.org/">OpenHistoricalMap</a>: the railways.</li>
            </ul>
            <details><summary>Later histories, {len(of('later'))}</summary><ul class="src">{''.join(row(k) for k in sorted(of('later'), key=lambda k: -len(used[k])))}</ul></details>
            <p>Each story lists its own sources, card by card. <a href="../read/">Read the stories as pages</a>.</p>
            '''
page = DOCS / 'maps/index.html'; now = page.read_text(); A, B = '<!-- sources -->', '<!-- /sources -->'
assert now.count(A) == now.count(B) == 1
OUT[page] = now[:now.index(A) + len(A)] + LIST + now[now.index(B):]

stale = [p for p, t in OUT.items() if not p.exists() or p.read_text() != t]
if '--check' in sys.argv:
    if stale: sys.exit('run scripts/build_maps_data.py: out of date: ' + ', '.join(p.name for p in stale))
else:
    for p in stale: p.write_text(OUT[p])
print(f'maps page: {len(places)} places, {len(stories)} stories, {len(finds)} finds, {len(used)} sources, {len(goad)} insurance sheets, health reports {sorted(REPORTS)}')
