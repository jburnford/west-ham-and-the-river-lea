"""Join each Canning Town street on the 1893 plan to its rows in the health reports. Used by build_street_pages.py."""
import collections, difflib, json, re
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
E0, N0 = 538900, 183209
DISTRICT = [(r'old canning town|old c ?t|o ?c ?t', 'old'), (r'canning town|c ?t', 'ct'), (r'tidal basin|t ?b', 'tb'), (r'custom house|c ?h', 'ch'), (r'silvertown|sil', 'sil'),
            (r'plaistow|p', 'p'), (r'stratford( new town| marsh)?|sd|n ?t|new town', 's'), (r'forest gate|f ?g', 'fg'), (r'upton( park| manor)?|u ?p?', 'u'), (r'west ham|w ?h', 'wh')]
def tidy(n):
    n = n.lower().replace('’', "'").replace('‘', "'")
    n = re.sub(r'\bst\.? (?=[a-z])', 'st ', n); n = re.sub(r"[.'\"*\[\]()?]", ' ' if re.search(r'[A-Z]\.', n) else '', n)
    n = re.sub(r',?\s*(continued|contd)$', '', re.sub(r'\s*[,—–-]\s*', ', ', re.sub(r'\brd$', 'road', n)))
    return re.sub(r'\s+', ' ', n).strip(' ,')
def split(n):
    n = tidy(n)
    m = re.match(r'(.+?)\s*\((.+)\)$|(.+?), (.+)$', n)
    if not m: return n, ''
    base, d = (m[1], m[2]) if m[1] else (m[3], m[4])
    for rx, code in DISTRICT:
        if re.fullmatch(rx, d.strip()): return base, code
    return base, d.strip()

# Pieces of one street carry a part name on the traced map.
PART = re.compile(r', (west|east|north|south|middle|laid out|station|bridge|end|arm|Public Library to Star Lane)$')
NOT_STREETS = re.compile(r'track|lane$|cross street|^Path|^School|^Street |^Lane |Laid-out|Tree|^Woolwich Branch|passage|bridge|^Butchers')
# Two streets of one name: which district label in the reports belongs to which.
TWINS = {'Charlotte Street, west': ('Charlotte Street', 'Old Canning Town', ['old']), 'Charlotte Street': ('Charlotte Street', 'Tidal Basin', ['tb']),
         'Edward Street, Canning Town': ('Edward Street', 'by Shirley Street', ['ct']), 'Edward Street': ('Edward Street', 'by Morgan Street', ['barking road', 'b r', 'br', 'hud']),
         'New Road': ('New Road', 'Old Canning Town', ['old']), 'Junction Street': ('Junction Street', 'Old Canning Town', ['old', 'ct', '']),
         'George Street, Canning Town': ('George Street', 'Canning Town', ['ct']), 'Arthur Street, Canning Town': ('Arthur Street', 'Tidal Basin', ['tb']),
         'Church Street': ('Church Street', 'Barking Road', ['barking road', 'b r', 'br', 'ct', 'n']), 'Union Street, Tidal Basin': ('Union Street', 'Tidal Basin', ['tb']),
         # The reports count these, north of the Barking Road, with Plaistow.
         'King Street, Plaistow': ('King Street', 'by Star Lane', ['p']), 'Constance Street, Plaistow': ('Constance Street', 'by Star Lane', ['p']),
         'Union Road': ('Union Road', 'by Croydon Road', ['p']), 'Philip Street': ('Philip Street', 'by Star Lane', ['p']), 'Cross Street': ('Cross Street', 'by Star Lane', ['ct'])}
# From 1900 the reports muddle the two Constance Streets (this one and Silvertown's): use only the years before.
UNTIL = {'Constance Street, Plaistow': 1899}
ALIAS = {'Morecombe Street': ['morecambe street'], 'Lansdowne Road': ['lansdown road'], "Hudson's Road": ['hudson road'], 'Sabberton Street': ['sabbarton street'],
         'Lea Street': ['lee street']}
# The bare name in these cases is ours: the other street of the name is always labelled, or was gone after 1896.
BARE = {'Catherine Street', 'Merton Street', 'Junction Street'}
WHERE = {'old': 'Old Canning Town', 'ct': 'Canning Town', 'tb': 'Tidal Basin'}

def same(a, b): return abs(a - b) <= max(2, .12 * max(a, b))

def in_pilot(x, z):
    if x < 440: return 1150 < z < 1760          # between the railway and Bow Creek
    if z < 1255 and x < 960: return z > 930      # Hermit Road and Malmesbury Road side
    if z < 1480: return x < 1350 and z > 915    # Croydon Road and Star Lane side
    return x < 1420 and z < 2660

def load():
    g = json.loads((ROOT / 'data/maps/south-streets-1893.geojson').read_text())
    S = {}
    for f in g['features']:
        n = f['properties']['name']; line = [(round(p[0] - E0, 1), round(N0 - p[1], 1)) for p in f['geometry']['coordinates']]
        key = n if n in TWINS else PART.sub('', n)
        S.setdefault(key, []).append(line)
    T = json.loads((ROOT / 'data/streets/tables.json').read_text())
    rows = collections.defaultdict(lambda: collections.defaultdict(lambda: collections.defaultdict(list)))   # base -> district -> year
    for y, d in T.items():
        for r in d['rows']:
            b, c = split(r['street']); rows[b][c][int(y)].append({**r, 'source': d['source']})
    out = []
    for key, lines in S.items():
        pts = [p for l in lines for p in l]; x = sum(p[0] for p in pts) / len(pts); z = sum(p[1] for p in pts) / len(pts)
        if (NOT_STREETS.search(key) and key not in ('Star Lane', 'Forty Acre Lane')) or not (in_pilot(x, z) or key in ('Barking Road', 'Victoria Dock Road')): continue
        name, where, codes = TWINS.get(key, (key, None, ['old', 'ct', 'tb']))
        years, dropped = collections.defaultdict(list), []
        ours, theirs, bare = [], [], {}
        for base in [tidy(name)] + ALIAS.get(name, []):
            D = rows.get(base, {})
            named = {c for c in D if c and c not in codes}
            for c, Y in D.items():
                for y, rs in Y.items():
                    if c in codes or (c == '' and ((not named and key not in TWINS) or key in BARE)): years[y] += rs; ours += [r['houses'] for r in rs if r.get('houses')]
                    elif c == '': bare[y] = rs
                    else: theirs += [r['houses'] for r in rs if r.get('houses')]
        # A bare name shared by several streets is ours only if its house count is, and is nobody else's.
        for y, rs in bare.items():
            fit = [r for r in rs if r.get('houses') and any(same(r['houses'], h) for h in ours) and not any(same(r['houses'], h) for h in theirs)]
            if y not in years and len(fit) == 1: years[y] = fit
            else: dropped.append(y)
        # A misread spelling is accepted only where the year is otherwise missing and the houses agree.
        for base in difflib.get_close_matches(tidy(name), [b for b in rows if b != tidy(name)], 6, .9):
            for c, Y in rows[base].items():
                if c in codes + ['']:
                    for y, rs in Y.items():
                        if y not in years and len(Y) <= 3 and rs[0].get('houses') and any(same(rs[0]['houses'], h) for h in ours): years[y] = rs
        for y in [y for y in years if y > UNTIL.get(key, 9999)]: del years[y]
        # A house count unlike the years on both sides means the line was misread: leave that year out.
        years = {y: [r for r in rs if r.get('houses') or r['infectious'] or r['other'] ] for y, rs in sorted(years.items())}
        years = {y: rs for y, rs in years.items() if rs}
        doubtful = []
        order = [y for y in years if years[y][0].get('houses')]
        for i, y in enumerate(order):
            near = [years[q][0]['houses'] for q in order[max(0, i - 2):i] + order[i + 1:i + 3]]
            if near and not any(same(years[y][0]['houses'], h) for h in near): doubtful.append(y)
        for y in list(years):
            if len(years[y]) > 1:   # a street carried over a page is printed twice, the second time without figures
                full = [r for r in years[y] if r.get('houses') or r['other']]
                if len(full) == 1 or len({(r.get('houses'), r['infectious'], r['other']) for r in full}) == 1: years[y] = (full or years[y])[:1] + [r for r in years[y] if r not in full]
                else: doubtful.append(y)
        for y in set(doubtful): years.pop(y, None)
        out.append({'key': key, 'name': name, 'where': where, 'x': round(x), 'z': round(z), 'lines': lines, 'years': dict(sorted(years.items())), 'dropped': dropped, 'doubtful': sorted(set(doubtful))})
    return out, rows

if __name__ == '__main__':
    out, rows = load()
    Y = [1896, 1897, 1898, 1899, 1900, 1901, *range(1903, 1915)]
    print(len(out), 'streets')
    for s in sorted(out, key=lambda s: len(s['years'])):
        miss = [y for y in Y if y not in s['years']]
        dbl = [y for y, r in s['years'].items() if len(r) > 1]
        h = [r[0].get('houses') for r in s['years'].values() if r[0].get('houses')]
        near = difflib.get_close_matches(tidy(s['name']), [b for b in rows if b != tidy(s['name'])], 3, .88) if miss else []
        odd = h and max(h) > 1.6 * min(h)
        if len(miss) > 2 or dbl or odd: print(s['key'], '|', s['x'], s['z'], '| missing', miss if len(miss) < 18 else 'ALL', '| ambiguous', s['dropped'], '| doubtful', s['doubtful'], '| double', dbl, '| houses', sorted(set(h)) if odd else '', '| near', near, {b: list(rows[b]) for b in [tidy(s['name'])] if miss and len(rows.get(b, {})) > 1})
