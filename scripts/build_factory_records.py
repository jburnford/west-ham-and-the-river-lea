"""The firms behind the factory cards: links for the cards, and the page of directory entries.

Reads data/maps/factory-directories.json (from extract_factory_directories.py), data/maps/factory-records.txt (chosen by
hand) and data/maps/factory-streets.txt. Writes docs/world/records.json and docs/directory/index.html."""
import html, json, re
from pathlib import Path
from urllib.parse import quote
ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://jimclifford.ca/west-ham-and-the-river-lea/'
e = lambda s: html.escape(s, quote=True)
entries = json.loads((ROOT / 'data/maps/factory-directories.json').read_text())
labels = {}
for l in json.loads((ROOT / 'docs/world/labels.json').read_text()): labels.setdefault(l['id'], l)
cards = json.loads((ROOT / 'docs/world/cards.json').read_text())['cards']
LEICESTER = 'https://leicester.contentdm.oclc.org/digital/collection/p16445coll4'
VOLUMES = {'po-commercial': ('Post Office London Directory, 1895, commercial part', LEICESTER + '/id/8848'), 'po-streets': ('Post Office London Directory, 1895, street part', LEICESTER + '/id/8845'),
           'kelly-names': ('Kelly’s London Suburban Directory, 1896, northern suburbs, commercial part', None), 'kelly-streets': ('Kelly’s London Suburban Directory, 1896, northern suburbs, street lists', None)}
EDITIONS = [(1859, '1840_1859'), (1869, '1860_1869'), (1879, '1870_1879'), (1889, '1880_1889'), (1899, '1890_1899'), (1909, '1900_1909'), (1925, '1910_1925')]
MONTHS = 'January February March April May June July August September October November December'.split()
def gazette(issue, date, words):
    ed = next((x for y, x in EDITIONS if int(date[-4:]) <= y), None)
    if not ed: return f'https://www.thegazette.co.uk/London/issue/{issue}'
    return f'https://jimclifford.ca/the_london_gazette_{ed}/issues/{issue}.html' + ('' if words == '-' else '#:~:text=' + quote(words, safe='').replace('-', '%2D'))
links = {}
for line in (ROOT / 'data/maps/factory-records.txt').read_text().splitlines():
    if not line or line[0] == '#': continue
    c, kind, *p = [x.strip() for x in line.split('|')]
    assert c in cards, c
    if kind == 'gazette':
        y = (int(p[1][-4:]), MONTHS.index(p[1].split()[1]), int(p[1].split()[0]))
        row = (0, y, f'The London Gazette, {p[1]}: {p[3]}', gazette(p[0], p[1], p[2]))
    elif kind == 'economist':
        a, m, d = map(int, p[1].split('-'))
        row = (0, (a, m - 1, d), f'The Economist, {d} {MONTHS[m - 1]} {a}: {p[2]}', p[0])
    elif kind == 'graces': row = (1, (), 'Grace’s Guide: ' + ('probably this firm, ' if len(p) > 1 else '') + p[0].replace('_', ' ').replace(' Co', ' Company').replace('Companympany', 'Company'), 'https://www.gracesguide.co.uk/' + p[0])
    elif kind == 'firm': row = (2, (), 'The firm in The Economist and The London Gazette, gathered on one page', f'https://jimclifford.ca/the_economist/firm/{p[0]}.html')
    links.setdefault(c, []).append(row)
for v in links.values(): v.sort(key=lambda r: (r[0], r[1]))
streets, street = [], None
for line in (ROOT / 'data/maps/factory-streets.txt').read_text().splitlines():
    if line.startswith('['): name, page, works = line.strip('[]').split(' | '); street = (name, page, works.split(), []); streets.append(street)
    elif line and line[0] != '#': street[3].append(line.split(' | '))
slug = lambda t: re.sub(r'[^a-z]+', '-', t.lower().replace('’', '')).strip('-')
records = {}
for c in {*entries, *links, *(w for s in streets for w in s[2])}:
    rows = []
    if c in entries: rows.append(['London directories, 1895 and 1896: the printed entries' + (', probably for this firm' if entries[c]['fit'] == 'P' else ''), f'../directory/#{c}'])
    for name, page, works, _ in streets:
        if c in works: rows.append([f'Kelly’s Directory, 1896: firms in {name} that we have not placed', f'../directory/#{slug(name)}'])
    records[c] = rows + [[t, u] for _, _, t, u in links.get(c, [])]
(ROOT / 'docs/world/records.json').write_text(json.dumps(dict(sorted(records.items())), ensure_ascii=False, separators=(',', ':')).replace(']],"', ']],\n"') + '\n')
FIT = {'N': 'The address names the works.', 'S': 'The address gives the street or district. The trade and the old maps show which building it was.', 'O': 'The directory gives only the firm’s office. The insurance plan of 1900 names the firm at the works.', 'P': 'This is probably the firm. The street and trade fit, but the directory does not give the exact address.'}
def works(c):
    w, l = entries[c], labels[c]
    x, _, z = l['at']
    view = f'../world/?at={x},55,{z + 110},{x},8,{z}&name={quote(l["text"])}'
    said = ''
    for i in w['entries']:
        book, scan = VOLUMES[i['volume']]
        cite = f'<a href="{scan}">{book}</a>' if scan else book
        said += f'<li><q>{e(i["text"])}</q><cite>{cite}, page {i["page"]}{", under " + e(i["street"].rstrip(".")) if i.get("street") else ""}</cite></li>'
    trades = f'<p class="small">Kelly’s also lists the firm under: {e("; ".join([w["trades"][0]] + [t[0].lower() + t[1:] for t in w["trades"][1:]]))}.</p>' if w['trades'] else ''
    more = ''.join(f'<li><a href="{e(u)}">{e(t)}</a></li>' for _, _, t, u in links.get(c, []))
    more = f'<details><summary>The firm in other records</summary><ul>{more}</ul></details>' if more else ''
    return f'<article class="firm" id="{c}"><h3>{e(l["text"])}</h3><p>{FIT[w["fit"]]} <a href="{e(view)}">See it in the landscape</a></p><ul class="said">{said}</ul>{trades}{more}</article>'
groups = {}
for c, w in entries.items(): groups.setdefault(w['group'], []).append(c)
total = sum(len(w['entries']) for w in entries.values())
alone = [c for c in entries if not links.get(c)]
body = ''.join(f'<section class="part" id="{slug(g)}-works"><h2>{e(g)}</h2>{"".join(map(works, sorted(v, key=lambda c: labels[c]["text"].lower())))}</section>' for g, v in groups.items())
rest = ''.join(f'<h3 id="{slug(n)}">{e(n)}</h3><p class="small">Kelly’s London Suburban Directory, 1896, northern suburbs, street lists, page {p}</p><ul class="unplaced">{"".join(f"<li><strong>{e(a)}</strong>, {e(b)}</li>" for a, b in rows)}</ul>' for n, p, _, rows in streets)
title, about = 'The factories in the directories of 1895 and 1896', f'The printed directory entries for {len(entries)} factories in and around West Ham, with links to The London Gazette, The Economist and Grace’s Guide, and to each works in a 3D landscape.'
(ROOT / 'docs/directory').mkdir(exist_ok=True)
(ROOT / 'docs/directory/index.html').write_text(f'''<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>{title} · West Ham and the River Lea</title>
    <meta name="description" content="{about}" />
    <link rel="canonical" href="{SITE}directory/" />
    <meta property="og:title" content="{title}" />
    <meta property="og:description" content="{about}" />
    <meta property="og:image" content="{SITE}home/share.jpg" />
    <link rel="stylesheet" href="../home/site.css" />
    <link rel="stylesheet" href="directory.css" />
    <script src="../home/mode.js"></script>
  </head>
  <body>
    <header class="top wrap">
      <a class="me" href="../">West Ham and the River Lea</a>
      <nav aria-label="Site"><a href="../world/">The landscape</a><a href="../read/">The stories</a><a href="../streets/">Find a street</a><a href="../maps/">Historic maps</a><a href="../about.html">How do we know?</a></nav>
      <button type="button" class="mode" hidden>Dark mode</button>
    </header>
    <main class="wrap directory">
      <h1>{title}</h1>
      <p class="lead">Every year London’s directories listed the firms at work in the city and its suburbs, with their trades and addresses. They are often the best evidence we have for who ran a factory. This page gives the printed entries for {len(entries)} works in our landscape.</p>
      <p>The old maps mark many buildings only as “chemical works” or “varnish works”. A directory gives the name of a firm, its trade and its street. When the map and the directory agree, we can put a name to the building. {len(alone)} of these works have no notice, article or company history linked here, so the directory is the main record of the firm.</p>
      <form class="find" role="search" onsubmit="return false"><label for="q">Find a firm, a trade or a street</label><input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="varnish" /></form>
      <p id="none" role="status" hidden>Nothing here matches. Try the first few letters of a name or trade.</p>
      <p class="jump"><strong>Go to:</strong> {', '.join(f'<a href="#{slug(g)}-works">{e(g)}</a>' for g in groups)}, <a href="#not-placed">firms we have not placed</a>.</p>
      {body}
      <section class="part" id="not-placed"><h2>Firms we have not placed</h2><p>Kelly’s street lists of 1896 name these firms as well. We do not know which building each one used. Some of them must have worked in the buildings whose owners we have not found.</p>{rest}</section>
      <section class="part" id="about"><h2>About these entries</h2>
        <p>The entries were read from scans by machine and matched to the works one at a time. A few letters may be wrong, so check the scan before you quote one. Telegraph addresses and telephone numbers are left out. The printed abbreviations are kept.</p>
        <p>The directories were scanned by the University of Leicester for its <a href="{LEICESTER}">Historical Directories of England and Wales</a>. Credit: University of Leicester Special Collections, CC BY-NC 2.0 UK. The links open the volume, and the page number is the one printed at the top of the page. Kelly’s suburban directory is in the same collection.</p>
        <p>The links to Grace’s Guide come from the <a href="https://jimclifford.ca/spark-drive-archive/london_industry/">map of London industry</a>.</p></section>
    </main>
    <footer class="foot wrap"><div>
      <p>A public history project by <a href="https://jimclifford.ca/">Jim Clifford</a>, Department of History, University of Saskatchewan.</p>
      <p><a href="https://docs.google.com/forms/d/e/1FAIpQLSfJrr1wbomUp-0JcmSDv4CUtZ4FApXw7hWHUnyXUec-7g_jmA/viewform?usp=pp_url&amp;entry.2065892129=About%3A%20Factories%20in%20the%20directories%0A%0A">Report a mistake or send feedback</a></p>
    </div></footer>
    <script>
      const q = document.querySelector('#q'), firms = [...document.querySelectorAll('.firm, .unplaced li')].map((el) => [el, el.textContent.toLowerCase()]);
      q.addEventListener('input', () => {{
        const words = q.value.toLowerCase().split(/\\s+/).filter(Boolean);
        let n = 0;
        for (const [el, text] of firms) {{ el.hidden = !words.every((w) => text.includes(w)); n += !el.hidden; }}
        for (const part of document.querySelectorAll('.part')) part.hidden = words.length > 0 && !part.querySelector('.firm:not([hidden]), .unplaced li:not([hidden])');
        document.querySelector('.jump').hidden = words.length > 0;
        document.querySelector('#none').hidden = n > 0;
      }});
    </script>
  </body>
</html>
''')
print(len(entries), 'works,', total, 'entries,', sum(map(len, links.values())), 'chosen links,', len(alone), 'known mainly from the directories')
