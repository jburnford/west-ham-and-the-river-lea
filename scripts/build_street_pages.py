"""Write one page for each Canning Town street, and the street finder, into docs/streets.

Order: read_street_tables.py (reports -> data/streets/tables.json), then this.
Names of people prosecuted are never shown; the reports are linked instead (Jim's ruling, 27 December 2026)."""
import csv, glob, html, json, math, re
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

streets, _ = street_register.load()
# A year is left out when Wellcome's separate reading of the line has the same houses but other deaths.
CHECKED = json.loads((ROOT / 'data/streets/checked.json').read_text()); PEOPLE = {y: json.loads((ROOT / f'data/streets/people-{y}.json').read_text()) for y in (1897, 1900)}
disputed = 0
for s in streets:
    for y in list(s['years']):
        got, r = CHECKED.get(str(y), {}).get(s['key'], 'agree'), s['years'][y][0]
        if got != 'agree' and (y < 1898 or any(g[0] == (r.get('houses') or 0) for g in got)): del s['years'][y]; disputed += 1
streets = [s for s in streets if s['years']]
trades = street_trades.load(streets)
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
def says(k, c): return WORDS.get(k + ':' + str(c.get('id'))) or PLAIN.get(c.get('id')) or c['says']
stories = json.loads((ROOT / 'data/streets/stories.json').read_text())
for k in stories: assert any(s['key'] == k for s in streets), k
labels = json.loads((ROOT / 'docs/world/labels.json').read_text()); CARDS = json.loads((ROOT / 'docs/world/cards.json').read_text()); cards = CARDS['cards']

def seg(p, a, b):
    L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2; t = max(0, min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L)) if L else 0
    return math.dist(p, (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
def far(A, B, d=40):
    f = lambda L, i, g: g(p[i] for l in L for p in l)
    return any(f(A, i, min) > f(B, i, max) + d or f(B, i, min) > f(A, i, max) + d for i in (0, 1))
def off(p, lines): return min(seg(p, a, b) for l in lines for a, b in zip(l, l[1:]))
def gap(A, B): return min(min(off(p, B) for l in A for p in l), min(off(p, A) for l in B for p in l))
def length(l): return sum(math.dist(a, b) for a, b in zip(l, l[1:]))
def middle(l):
    half, d = length(l) / 2, 0
    for a, b in zip(l, l[1:]):
        s = math.dist(a, b)
        if d + s >= half and s: t = (half - d) / s; return (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])), ((b[0] - a[0]) / s, (b[1] - a[1]) / s)
        d += s

LONG = {'Barking Road', 'Victoria Dock Road'}
# These cards say the same as the dated events on the page.
SAID = {'Hermit Road', 'Fisher Street'}
def label_of(s): return next((b['id'] for b in labels if b['kind'] == 'street' and b['text'].replace('’', "'") == s['name'] and off((b['at'][0], b['at'][2]), s['lines']) < 60), None)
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

for s in streets:
    s['where'] = s['where'] or ('Old Canning Town' if s['x'] < 335 else 'Canning Town')
    place = 'Canning Town' if s['where'].startswith('by ') or s['where'] == 'Barking Road' else s['where']
    s['place'] = place; s['title'] = f"{s['name']}, {place}"
    slug = re.sub(r'[^a-z0-9]+', '-', re.sub(r"['’]", '', (s['name'] + ' ' + (s['where'] if s['key'] in street_register.TWINS else place)).lower())).strip('-')
    s['slug'] = slug if re.search('canning-town|tidal', slug) else slug + '-canning-town'
    s['metres'] = sum(map(length, s['lines']))
assert len({s['slug'] for s in streets}) == len(streets)

def svg(s, all_streets, box=None, label=True):
    big = box is None
    if big: pts = [p for l in s['lines'] for p in l]; cx = (min(p[0] for p in pts) + max(p[0] for p in pts)) / 2; cz = (min(p[1] for p in pts) + max(p[1] for p in pts)) / 2; r = max(170, min(420, max(max(abs(p[0] - cx), abs(p[1] - cz)) for p in pts) * 1.15)); box = (cx - r * 1.25, cz - r, 2.5 * r, 2 * r)
    x0, z0, w, h = box; k = w / (700 if s is None else 430); out = []
    d = lambda l: 'M' + 'L'.join(f'{p[0]:.0f} {p[1]:.0f}' for p in l)
    seen = []
    for q in sorted(all_streets, key=lambda q: -q['metres']):
        if not any(x0 < p[0] < x0 + w and z0 < p[1] < z0 + h for l in q['lines'] for p in l): continue
        me = s is not None and q is s
        path = ''.join(d(l) for l in q['lines'])
        out.append((me, f'<a href="{q["slug"]}.html"{" aria-current=page" if me else ""}><title>{e(q["title"])}</title><path class="hit" d="{path}"/><path class="{"me" if me else "st"}" d="{path}"/></a>'))
        if label and not me:
            l = max(q['lines'], key=length); (mx, mz), (ux, uz) = middle(l); a = math.degrees(math.atan2(uz, ux)); a = a - 180 if a > 90 else a + 180 if a < -90 else a
            fs = 12 * k; tw = len(q['name']) * fs * .52
            if length(l) > tw * .8 and x0 + tw / 2 < mx < x0 + w - tw / 2 and z0 + 14 * k < mz < z0 + h - 14 * k and all(math.dist((mx, mz), o) > (62 if s is None else 30) * k for o in seen):
                seen.append((mx, mz)); out.append((True, f'<text transform="translate({mx:.0f} {mz:.0f}) rotate({a:.0f})" dy="{-5 * k:.1f}" font-size="{fs:.1f}">{e(q["name"])}</text>'))
    out.sort(key=lambda t: t[0])
    return f'<svg class="plan{" all" if s is None else ""}" viewBox="{x0:.0f} {z0:.0f} {w:.0f} {h:.0f}" style="--k:{k:.3f}" role="img" aria-label="Plan of {e(s["title"]) if s else "the Canning Town streets"} and the streets around it, traced from the Ordnance Survey plan of 1893 to 1896">' + ''.join(t for _, t in out) + '</svg>'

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
      <nav aria-label="Site"><a href="./">Find a street</a><a href="../world/">The landscape</a><a href="../about.html">How do we know?</a></nav>
      <button type="button" class="mode" hidden>Dark mode</button>
    </header>
    <main class="wrap street">
{body}
    </main>
    <footer class="foot wrap"><div>
      <p>A public history project by <a href="https://jimclifford.ca/">Jim Clifford</a>, Department of History, University of Saskatchewan.</p>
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
count_words = Counter()
for s in streets:
    k, name, yrs = s['key'], s['name'], s['years']
    row = {y: r[0] for y, r in yrs.items()}
    houses = [row[y]['houses'] for y in row if row[y].get('houses')]
    h1901 = next((row[y]['houses'] for y in sorted(row, key=lambda y: abs(y - 1901)) if row[y].get('houses')), None)
    shops = trades.get(k, []); pubs = [t for t in shops if t.get('pub')]
    deaths = sum((r['infectious'] or 0) + (r['other'] or 0) for r in row.values())
    near = sorted((q for q in streets if q is not s and not far(s['lines'], q['lines']) and gap(s['lines'], q['lines']) < 14), key=lambda q: q['name'])
    p = []
    lead = f"{name} was a street in {s['place']}, in the County Borough of West Ham" + (f", with about {h1901} houses in the early 1900s." if h1901 else '.') if k not in LONG else f"{name} was one of the main roads of Canning Town, in the County Borough of West Ham."
    if s['where'].startswith('by ') or s['where'] == 'Barking Road': lead += f" There was more than one {name} in the borough. This is the one {s['where'] if s['where'].startswith('by ') else 'off the Barking Road'}."
    elif k in street_register.TWINS: lead += f' There was more than one {name} in the borough. This is the one in {s["where"]}.'
    if shops: lead += f" In 1896 the directory listed {plural(len(shops), 'shop, pub, business or institution', 'shops, pubs, businesses and institutions')} here."
    l = max(s['lines'], key=length); (mx, mz), (ux, uz) = middle(l); back = min(75, length(l) / 2 + 25)
    at = ','.join(f'{v:.0f}' for v in (mx - ux * back, 30, mz - uz * back, mx + ux * 25, 2, mz + uz * 25))
    p.append(f'''      <p class="crumb"><a href="./">Canning Town streets</a></p>
      <h1>{e(name)}</h1>
      <p class="label">{e(s['place'])}, West Ham</p>
      <div class="two head"><div>
        <p class="lead">{e(lead)}</p>
        <p class="actions"><a class="go first" href="../world/?at={at}&amp;name={e(name)}">See the street in 1900</a></p>''')
    if near: p.append('        <p class="near"><strong>Streets it met or passed:</strong> ' + ', '.join(f'<a href="{q["slug"]}.html">{e(q["name"])}</a>' for q in near) + '.</p>')
    p.append(f'      </div><figure>{svg(s, streets)}<figcaption>Traced from the Ordnance Survey plan of 1893 to 1896. Choose a street to go to its page.</figcaption></figure></div>')
    jump = []
    S = stories.get(k, []); S = sorted((claims[i] if isinstance(i, str) else i for i in S), key=lambda c: re.sub(r'\D', '', str(c['date']))[:4])
    if S:
        jump.append('What happened here')
        p.append('      <section id="stories"><h2>What happened here</h2><dl class="facts">' + ''.join(f'<div><dt>{e(when(c["date"]))}</dt><dd>{e(says(k, c))} <span class="source">{cite(c)}.</span></dd></div>' for c in S) + '</dl></section>')
    lid = label_of(s); card = cards.get(lid) if lid else None
    if card and k not in SAID:
        words = card['text'][:1] if k == 'Stephenson Street' else card['text']
        p.append('      <section id="about"><h2>About the street</h2>' + ''.join(f'<p>{e(w)}</p>' for w in words) + '<p class="source">' + '; '.join(f'<a href="{e(CARDS["sources"][x][1])}">{e(CARDS["sources"][x][0])}</a>' for x in card['sources']) + '.</p></section>')
    B = [(b, cards.get(b['id'])) for b in labels if b['kind'] in ('place', 'works') and off((b['at'][0], b['at'][2]), s['lines']) < 24 and s['metres'] < 1500]
    B = [(b, c) for b, c in B if 'station' not in b['text'].lower() or 'fire' in b['text'].lower()]
    B = [(b, c) for b, c in B if not any(re.sub(r'\W', '', t['name'].lower()).startswith(re.sub(r'\W', '', b['text'].lower())[:9]) for t in shops)]
    if B:
        p.append('      <section id="buildings"><h2>Buildings on or beside the street</h2><ul class="plain">' + ''.join(f'<li><strong>{e(b["text"])}</strong>' + (f' {e(re.sub(r"<[^>]+>", "", c["text"][0]))}' if c and c.get('text') else '') + '</li>' for b, c in B) + '</ul><p class="source">Placed from the Ordnance Survey plan of 1893 to 1896.</p></section>')
    if shops:
        rows = ''.join(f'<tr><td>{e(t["no"])}</td><td>{e(t["name"])}</td><td>{e(t["trade"])}</td></tr>' for t in shops)
        p.append(f'''      <section id="shops"><h2>Shops, pubs and businesses in 1896</h2>
        <p>Surnames come first, as the directory prints them. It lists people in trade and a few better-off householders. Most families in the street are not in it.</p>
        <div class="scroll"><table class="list"><thead><tr><th>No.</th><th>Name</th><th>Trade</th></tr></thead><tbody>{rows}</tbody></table></div>
        <p class="source"><a href="https://specialcollections.le.ac.uk/digital/collection/p16445coll4">Kelly’s Suburban Directory, 1896</a>, University of Leicester Special Collections. Read by machine, so a name may be misspelt.</p></section>''')
    P7, P0 = PEOPLE[1897].get(k), PEOPLE[1900].get(k); first = P7 or P0
    part = bool(first and first['houses'] and houses and first['houses'] < .62 * min(houses))
    said = lambda P: f"<strong>{P['people']:,} {'people in ' + str(P['houses']) + (' houses' if P['houses'] > 1 else ' house') if P['houses'] else 'people'}</strong>" + (f", about {P['people'] / P['houses']:.0f} to a house" if P['houses'] else '') + f". Of these, {P['children']:,} were children under 13."
    if first:
        q = []
        if P7: q.append(f"In 1897 the Medical Officer of Health had the people counted from house to house. In {e(name)} there were {said(P7)}")
        if P0: q.append(("In 1900 the count was made again, and found " if P7 else f"In 1900 the Medical Officer of Health and the health visitors went from door to door. In {e(name)} they counted ") + said(P0) + ' The report for 1900 warns that some families may have given too low a number.')
        if part: q.append(f'The count seems to leave out some of the houses. The street had about {h1901}.')
        p.append(f'''      <section id="people"><h2>How many people lived here</h2><p>{' '.join(q)}</p><p class="source">{' and '.join(f'<a href="{REPORT[y]}">Medical Officer of Health, report for {y}</a>' for y, P in ((1897, P7), (1900, P0)) if P)}.</p></section>''')
    good = [y for y in row if row[y].get('houses') and y in borough]
    a = sum((row[y]['infectious'] or 0) + (row[y]['other'] or 0) for y in good); hs = sum(row[y]['houses'] for y in good)
    # Which columns this street's rows carry.
    kids = any(row[y].get('infants') is not None for y in row)
    worst = max(row, key=lambda y: (row[y]['infectious'] or 0) + (row[y]['other'] or 0))
    tot = lambda y: (row[y]['infectious'] or 0) + (row[y]['other'] or 0)
    top = max(map(tot, row)) or 1
    tr = ''.join(f'<tr><th scope="row">{f"""<a href="{REPORT[y]}">{y}</a>""" if REPORT[y] else y}</th><td>{row[y].get("houses") or ""}</td><td>{row[y]["infectious"] or 0}</td><td>{row[y]["other"] or 0}</td>' + (f'<td>{(row[y].get("infants") or 0) if y >= 1909 else ""}</td>' if kids else '') + f'<td class="bar" aria-hidden="true"><i style="width:{100 * tot(y) / top:.0f}%"></i></td></tr>' for y in sorted(row))
    text = f"Each year the borough’s Medical Officer of Health counted the deaths in every street. The reports we hold count {plural(deaths, 'death')} in {name} over {plural(len(row), 'year')}" + (f", most of them in {worst}, with {tot(worst)}." if False else '.')
    if len(row) >= 6 and tot(worst) > 1: text += f" The worst of those years was {worst}, with {tot(worst)}."
    if len(good) >= 8 and hs > 200:
        r1, r2 = 100 * a / hs, 100 * sum(borough[y][0] for y in good) / sum(borough[y][1] for y in good)
        text += f" On average that is about {r1:.0f} deaths a year for every 100 houses, against about {r2:.0f} across the borough’s streets in the same years. Many houses held more than one family, so this is not a death rate."
    p.append(f'''      <section id="health"><h2>Health, year by year</h2><p>{e(text)}</p>
        <div class="scroll"><table class="years"><thead><tr><th>Year</th><th>Houses, about</th><th>Deaths from the main infectious diseases</th><th>Other deaths</th>{"<th>Of all these, babies under one</th>" if kids else ""}<th class="bar"><span class="skip">Total</span></th></tr></thead><tbody>{tr}</tbody></table></div>
        <p class="source">The reports count seven main infectious diseases together. Years are left out where we have no report, or where the line for this street could not be read with confidence. The figures were read by machine from the scans, and most were checked against a second reading. Look at the report itself before relying on one.</p></section>''')
    ins = {y: numbers(row[y]['inspected']) for y in sorted(row) if row[y].get('inspected')}
    ins = {y: v for y, v in ins.items() if v and all(int(re.match(r'\d+', n)[0]) < 1000 for n, _ in v)}
    if ins:
        body = ''.join(f'<div><dt>{y}</dt><dd>' + ', '.join(f'<b>{n}</b>' if b else n for n, b in v) + '</dd></div>' for y, v in ins.items())
        p.append(f'''      <section id="houses"><h2>Was the house inspected?</h2>
        <p>If you know the house number, look for it here. Council inspectors visited these houses. A number in <b>bold</b> had a notice served on it, usually to clean or repair something. Being on the list says as much about the landlord as the family.</p>
        <details><summary>Houses inspected, {min(ins)} to {max(ins)}</summary><dl class="facts numbers">{body}</dl></details></section>''')
    p.append(f'''      <section id="next"><h2>Looking for a family here?</h2>
        <p>We do not hold lists of the people who lived in {e(name)}. These are the places to look next.</p>
        <ul class="plain">
          <li><strong>The census</strong> names everyone in each house, every ten years from 1841 to 1921. Search by name, or by street, on a family history site. <a href="https://www.nationalarchives.gov.uk/help-with-your-research/research-guides/census-records/">The National Archives explains how</a>.</li>
          <li><strong>Baptism, marriage and school registers</strong> often give the street and the father’s work. Newham’s archives and the Essex Record Office are the places to ask.</li>
          <li><strong>Street names and house numbers changed.</strong> West Ham had several streets of the same name, so check the district as well.</li>
        </ul></section>''')
    top_trades = [t for t, _ in Counter(t['trade'] for t in shops if t['trade'] and not t.get('pub')).most_common(3)]
    desc = f"{s['title']}, about 1900: " + ', '.join(x for x in [f'about {h1901} houses' if h1901 else '', f'{len(shops)} shops and businesses in 1896' if len(shops) > 1 else '', 'health and housing records year by year', 'a map and a 3D view'] if x) + '. For family and local historians.'
    # The short version, for the card that opens from the street's name in the landscape.
    brief, src = [], []
    told = ' '.join(card['text']) if card else ''
    if first and '1897' not in told:
        y = 1897 if P7 else 1900
        brief.append(f"In {y} a count from house to house found {first['people']:,} people here" + (f" in {plural(first['houses'], 'house')}, about {first['people'] / first['houses']:.0f} to a house." if first['houses'] else '.') + (' It seems to leave out some of the houses.' if part else '')); src.append([f'Annual Report of the Medical Officer of Health, West Ham, for {y} (Wellcome Collection)', REPORT[y]])
    elif not card and h1901: brief.append(f'A street of about {plural(h1901, "house")} in the early 1900s.' if k not in LONG else ''); src.append(['Annual reports of the Medical Officer of Health, West Ham (Wellcome Collection)', REPORT[1903]])
    fit = [c for c in S if len(says(k, c)) < 260]
    fit = [c for c in fit if c.get('id') != 'land-sewmap-006']
    if fit and not (card and (k in SAID or len(card['text']) > 1)):
        c = fit[-1]; m = re.search(r'href="([^"]+)">(.+?)</a>', cite(c)); w = when(c['date'])
        brief.append(f"{w[0].upper() + w[1:]}: {says(k, c)}"); src.append([html.unescape(m[2]), html.unescape(m[1])] if m else [html.unescape(cite(c)), None])
    if shops and 'directory' not in told: brief.append(shops_line(shops)); src.append(CARDS['sources']['kellys-1896'])
    if not card and len(brief) < 3 and len(good) >= 8 and hs > 30 * len(good) and 4 < r1 < 30 and round(r1) != round(r2):
        brief.append(f'Each year about {r1:.0f} people died here for every 100 houses. Across the borough’s streets it was about {r2:.0f}. Many houses held more than one family.')
        if not any('Medical' in x[0] for x in src): src.append(['Annual reports of the Medical Officer of Health, West Ham (Wellcome Collection)', REPORT[1903]])
    if not brief and not card: brief.append('A short street with few records of its own. We have its entries in the health reports.'); src.append(['Annual reports of the Medical Officer of Health, West Ham (Wellcome Collection)', REPORT[1903]])
    s['card'] = {'id': 'street-' + s['slug'], 'name': lid, 'text': name.replace("'", '’'), 'at': [round(mx), 5, round(mz)], 'words': [w.replace("'", '’') for w in brief if w], 'sources': src, 'more': s['slug'], 'metres': s['metres']}
    s['desc'] = desc; s['shops'] = len(shops); s['stories'] = len(S); s['houses'] = h1901
    (OUT / f"{s['slug']}.html").write_text(page(f"{s['title']}: a street history, 1896 to 1914", desc, '\n'.join(p), s['slug'] + '.html'))

order = sorted(streets, key=lambda s: (s['name'], s['where']))
allpts = [p for s in streets for l in s['lines'] for p in l if s['key'] not in LONG]
x0, x1 = min(p[0] for p in allpts) - 30, max(p[0] for p in allpts) + 30; z0, z1 = min(p[1] for p in allpts) - 30, max(p[1] for p in allpts) + 30
def item(s):
    alt = ' '.join(street_register.ALIAS.get(s['name'], []))
    extra = ' · '.join(x for x in [s['where'] if s['key'] in street_register.TWINS or s['place'] != 'Canning Town' else '', f"{s['houses']} houses" if s['houses'] else '', plural(s['shops'], 'business', 'businesses') if s['shops'] else ''] if x)
    return f'<li data-find="{e((s["name"] + " " + s["where"] + " " + alt).lower().replace(chr(39), "").replace("’", ""))}"><a href="{s["slug"]}.html">{e(s["name"])}</a> <span>{e(extra)}</span></li>'
rich = sorted(streets, key=lambda s: -(s['stories'] * 4 + min(s['shops'], 40) / 8))[:6]
body = f'''      <h1>Find a street in Canning Town</h1>
      <p class="lead">Did your family live here? Choose a street to see what we know about it about 1900: the shops and pubs, the houses, the health of the street, the floods, and a view of it in the landscape.</p>
      <form class="find" role="search" onsubmit="return false"><label for="q">Street name</label><input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="Bidder Street" /></form>
      <p id="none" role="status" hidden>No street of that name here yet. We have begun with Canning Town and the Tidal Basin. Custom House, Silvertown, Plaistow and Stratford will follow. Spellings varied, so try the first few letters.</p>
      <p class="near" id="rich"><strong>Good places to start:</strong> {', '.join(f'<a href="{s["slug"]}.html">{e(s["name"])}</a>' for s in rich)}.</p>
      <ul class="streets">{''.join(map(item, order))}</ul>
      <section><h2>Or find it on the plan</h2><figure class="whole">{svg(None, streets, (x0, z0, x1 - x0, z1 - z0))}<figcaption>The streets as they stood on the Ordnance Survey plan of 1893 to 1896. North is at the top.</figcaption></figure></section>'''
script = '''
    <script>
      const q = document.querySelector('#q'), items = [...document.querySelectorAll('.streets li')];
      const plain = (t) => t.toLowerCase().replace(/['’.]/g, '').replace(/\\bst$/, 'st').replace(/\\brd\\b/, 'road').trim();
      const sift = () => {
        const words = plain(q.value).split(/\\s+/).filter(Boolean);
        let n = 0;
        for (const li of items) { li.hidden = !words.every((w) => li.dataset.find.split(' ').some((t) => t.startsWith(w))); n += !li.hidden; }
        document.querySelector('#none').hidden = n > 0;
        document.querySelector('#rich').hidden = words.length > 0;
      };
      q.addEventListener('input', sift);
      q.addEventListener('keydown', (ev) => { const left = items.filter((li) => !li.hidden); if (ev.key === 'Enter' && q.value && left.length) location.href = left[0].querySelector('a').href; });
      sift();
    </script>'''
(OUT / 'index.html').write_text(page('Find a street in Canning Town: street histories about 1900', f'Look up {len(streets)} streets in Canning Town, West Ham, as they were about 1900: shops, pubs, houses, health records, floods, maps and a 3D view. For family and local historians.', body, '', script))
(ROOT / 'docs/world/streets.json').write_text(json.dumps([{x: v for x, v in s['card'].items() if v is not None and x != 'metres'} for s in order], ensure_ascii=False, separators=(',', ':')).replace('},{"id"', '},\n{"id"') + '\n')
urls = ['', 'world/', '1810/', 'maps/', 'about.html', 'streets/'] + [f"streets/{s['slug']}.html" for s in order]
(ROOT / 'docs/sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'  <url><loc>{SITE}{u}</loc></url>\n' for u in urls) + '</urlset>\n')
print(disputed, 'disputed years left out;', len(streets), 'pages;', sum(s['shops'] for s in streets), 'directory entries;', sum(len(s['years']) for s in streets), 'street-years;', sum(1 for s in streets if s['stories']), 'streets with stories; start with', [s['name'] for s in rich])
print('missing report links', [y for y in YEARS if not REPORT[y]])
