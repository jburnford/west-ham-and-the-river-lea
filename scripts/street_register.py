"""Join each street of the borough on the plan of the 1890s to its rows in the health reports. Used by build_street_pages.py.
load() gives every street: Canning Town first (pilot, worked out by hand), then the rest by district, then those not found on the plan."""
import collections, difflib, json, math, re, sqlite3, struct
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
ALIAS = {'Butchers Hedge Lane': ['butcher road', 'butchers road'], 'Chandler Avenue': ['chandlers avenue'], 'Morecombe Street': ['morecambe street'], 'Lansdowne Road': ['lansdown road'], "Hudson's Road": ['hudson road'], 'Sabberton Street': ['sabbarton street'],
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

def years_of(rows, key, name, codes, twin):
    """The yearly rows that belong to one street, leaving out years that cannot be told apart or read."""
    years, dropped = collections.defaultdict(list), []
    ours, theirs, bare = [], [], {}
    for base in [tidy(name)] + ALIAS.get(name, []):
        D = rows.get(base, {})
        named = {c for c in D if c and c not in codes}
        for c, Y in D.items():
            for y, rs in Y.items():
                if c in codes or (c == '' and ((not named and not twin) or key in BARE)): years[y] += rs; ours += [r['houses'] for r in rs if r.get('houses')]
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
    return dict(sorted(years.items())), dropped, sorted(set(doubtful))

# ---- The rest of the borough ----
PIECE = re.compile(r', (west|east|north|south|middle|laid out|station|bridge|end|south end|arm|across|north side|south side|by the church|south of the church|by the park|high road|wharves|the Boleyn|Public Library to Star Lane)$')
SKIP = re.compile(r'^(Unnamed|Laid-out|Farm|Cemetery|Path|Road (to|over)|Street (to|off|by)|Lane (off|below)|School|Woolwich Branch|Prospect Farm|Cumberland Farm)|[Tt]rack|[Cc]ross street|[Pp]assage|bridge$|, East Ham$')
# Names our tracing misread or split, against the reports.
NAME = {'Earwick Road': 'Barwick Road', 'Rignold Road': 'Bignold Road', 'Dornham Grove': 'Thornham Grove', 'Winkfield Street': 'Winkfield Road', 'Wythe Street': 'Wythes Road', 'Boxley Street': 'Boxley Road', 'Dorris Road': 'Doris Road',
        'Grendon Road': 'Credon Road', 'Grey Street': 'Gray Street', 'Beale Street North': 'Beale Street', 'Channel Sea Road': 'Channelsea Road', 'Channel Sea Street': 'Channelsea Street', 'Chandos Road East': 'Chandos Road', 'Chandos Road West': 'Chandos Road',
        'Castle Street East': 'Castle Street', 'Castle Street West': 'Castle Street', 'Fairland Road North': 'Fairland Road', 'Fairland Road South': 'Fairland Road', 'The Broadway': 'Broadway', "Auger's Lane": "Augur's Lane"}
ALIAS.update({'Temple Mills Lane': ['temple mill lane'], 'Beechey Place': ['beechy place'], "Cook's Road": ['cooks road'], 'Hudson Road': ['hudsons road'], "St James's Road": ['st james road'], 'Redriffe Road': ['redriff road'], 'Clever Road': ['cleaver road'], 'Channelsea Road': ['channelsea road'], 'Camel Road': ['camel street'], "Augur's Lane": ['augurs lane']})
NAME.update({'Dock road': 'Dock Road', 'Redriffe Road': 'Redriff Road', 'Clever Road': 'Cleaver Road'}); ALIAS.update({'Redriff Road': ['redriffe road'], 'Cleaver Road': ['clever road']})
# One street traced in several pieces, or named again some way off.
ONE = {'Upton Lane', 'Hollybush Street', "St Mary's Road", 'North Woolwich Road', 'Chandos Road'}
COWS = {'Camel Road': 'sil', 'Clegg Street': 'p', 'Colne Street': 'p'}     # short runs in the reports, kept because cows were
# Lines from Jim Clifford's own map of the borough's roads, for streets our tracing of the plan lacks.
FROM_GIS = {'Sugar House Lane': 'Sugar House Lane', 'Abbey Mill Lane': 'Abbey Lane', 'Marshgate Lane': 'Marshgate Lane', 'Cook`s Lane': "Cook's Road", 'Colegrave Road': 'Colegrave Road', 'Wycliffe Road': 'Wycliffe Road', 'New Street': 'New Street', 'Warton Road': 'Warton Road',
            'Devon Terrace': 'Devon Terrace', 'Primrose Court': 'Primrose Court', 'Russell Street': 'Russell Street', 'New City Road': 'New City Road', 'Old Street': 'Old Street'}
AREA = {'s': 'Stratford', 'wh': 'West Ham', 'p': 'Plaistow', 'fg': 'Forest Gate', 'u': 'Upton', 'up': 'Upton Park', 'ch': 'Custom House', 'sil': 'Silvertown', 'ct': 'Canning Town', 'tb': 'Tidal Basin', 'old': 'Old Canning Town'}
CODES = {'s': ['s', 'sd n t', 's n t', 'snt', 'stratford marsh }', 'maryland'], 'wh': ['wh', 'west ham lane'], 'p': ['p', 'grange road'], 'fg': ['fg'], 'u': ['u'], 'up': ['u', 'st marys road'], 'ch': ['ch'], 'sil': ['sil'], 'ct': ['ct']}
SUFFIX = {'Plaistow': 'p', 'Silvertown': 'sil', 'Custom House': 'ch', 'Upton': 'u', 'Upton Park': 'up', 'West Ham': 'wh', 'Stratford Marsh': 's', 'Stratford': 's', 'Maryland': 's'}
def zone(x, z):
    if z > 2500 and x > 1100: return 'sil'
    if z > 1480 or (z > 1250 and x > 1420) or (x > 1500 and z > 1000): return 'ch' if x > 1350 else 'ct'
    if z < -1700 and x > 480 or z < -1330 and x > 900: return 'fg'
    if x > 1880 and -950 < z < 480: return 'up'
    if x > 1000 and z < -480: return 'u'
    if x > 760 and z > -480 or z > 480: return 'p'
    if x > 380 or (x > 120 and z > -620): return 'wh'
    return 's'
# Where the district rule or the reports need a hand: (name, zone) -> report codes. [] means the rows cannot be told apart.
HAND = {('Argyle Road', 'ch'): ['ch'], ('Campbell Road', 'p'): [], ('Napier Road', 'wh'): ['p'], ('Leonard Street', 'sil'): ['sil'], ('Philip Street', 'ch'): ['ct', 'ch'], ('Percy Road', 'p'): ['u', 'wh'], ('Harold Road', 'up'): ['u', 'p', 'wh'], ('Union Street', 's'): ['s', 'stratford marsh }'],
        ('Queen Street', 's'): ['s'], ("Queen's Road", 'up'): ['p'], ('Western Road', 'up'): ['p'], ('Junction Road', 'up'): ['p'], ('Junction Road', 'wh'): ['fg'], ('Junction Road', 's'): ['fg'], ('John Street', 'wh'): ['p'], ('Union Road', 'wh'): ['s', 'vicarage lane'], ('Channelsea Road', 's'): ['burford road'], ('West Road', 'up'): [], ('West Road', 'u'): ['p'], ('Eastern Road', 's'): ['west ham lane'], ('Eastern Road', 'wh'): ['west ham lane'], ('Morton Road', 'wh'): ['wh', 'ct'], ('Plaistow Road', 'p'): ['p'], ('Plaistow Road', 'wh'): ['p'], ("Howard's Road", 'fg'): ['s', 'fg'], ('Florence Road', 'up'): ['u'], ('Florence Road', 'p'): ['p'],
        ('Merton Road', 'wh'): ['p', 'grange road'], ('Merton Road', 'p'): ['grange road'], ('Ethel Road', 'p'): ['p', 'barking road'], ('Junction Road', 'u'): ['fg'], ('Newton Road', 's'): ['s', 's n t', 'snt'], ('Preston Road', 's'): ['s'], ('Albert Road', 'fg'): ['fg', 's'], ('Leonard Road', 'fg'): ['fg', 's']}
PLACED = {'West Street @ s': (['sd n t'], 30), 'South Street @ s': (['sd n t'], 30), 'Queen Street @ s': (['sd n t', 'snt', 's n t'], 67), 'North Street @ s': (['sd n t'], None), 'West Street @ s -370': (['s'], 36), 'South Street @ s -335': (['s'], 18), 'Queen Street @ s 17': (['s'], 18), 'North Street @ s -373': (['s'], 20)}
OWNER = {('Cecil Road', 'wh'): False, ('William Street', 's', 'Stratford Marsh'): False}
# Silvertown's Constance Street is muddled with Plaistow's in the reports for 1900 to 1907.
MUDDLED = {('Constance Street', 'sil'): range(1900, 1908)}

def close(A, B, d):
    def dist(p, a, b):
        L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2; t = max(0, min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L)) if L else 0
        return math.dist(p, (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
    return any(dist(p, a, b) < d for X, Y in ((A, B), (B, A)) for l in X for p in l for m in Y for a, b in zip(m, m[1:]))
def gis_lines():
    c = sqlite3.connect('file:/home/jic823/west-ham-deep-dives/resources/Study1907/links/Roads_1893.gpkg?mode=ro', uri=True); out = collections.defaultdict(list)
    for n, g in c.execute('select Names, geom from Roads_1893'):
        if n not in FROM_GIS or not g: continue
        b = g[8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(g[3] >> 1) & 7]:]
        def read(b, o):
            f = '<' if b[o] else '>'; kind = struct.unpack_from(f + 'I', b, o + 1)[0]; dims = 2 + (kind // 1000 in (1, 2)) + 2 * (kind // 1000 == 3); n = struct.unpack_from(f + 'I', b, o + 5)[0]; o += 9
            if kind % 1000 == 5:
                L = []
                for _ in range(n): l, o = read(b, o); L += l
                return L, o
            pts = [struct.unpack_from(f + f'{dims}d', b, o + 8 * dims * i)[:2] for i in range(n)]
            return [[(round(p[0] - E0, 1), round(N0 - p[1], 1)) for p in pts]], o + 8 * dims * n
        out[FROM_GIS[n]] += read(b, 0)[0]
    return out

def rest(pilot, rows):
    ring = json.loads((ROOT / 'data/streets/borough-outline.json').read_text())
    def inside(x, z):
        k = False
        for (a, b), (c, d) in zip(ring, ring[1:]):
            if (b > z) != (d > z) and x < (c - a) * (z - b) / (d - b) + a: k = not k
        return k
    parts = []
    for f in ('north', 'south'):
        for q in json.loads((ROOT / f'data/maps/{f}-streets-1893.geojson').read_text())['features']:
            n = q['properties']['name']
            if SKIP.search(n) or n.startswith('Mark'): continue
            parts.append((n, [[(round(p[0] - E0, 1), round(N0 - p[1], 1)) for p in q['geometry']['coordinates']]]))
    parts += list(gis_lines().items())
    done = {tuple(l[0]) + tuple(l[-1]) for s in pilot for l in s['lines']}; groups = []
    for n, lines in parts:
        if tuple(lines[0][0]) + tuple(lines[0][-1]) in done: continue
        n = PIECE.sub('', n); n, _, suf = n.partition(', '); suf = suf.split(',')[0]; n = NAME.get(n, n)
        if not any(inside(*l[len(l) // 2]) for l in lines) and not (n == 'Blind Lane' and any(inside(*p) for l in lines for p in l)): continue
        home = next((s for s in pilot if s['name'] == n and (n in ('Barking Road', 'Victoria Dock Road') or close(s['lines'], lines, 60))), None)
        if home: home['lines'] += lines; continue
        g = next((g for g in groups if g['name'] == n and (n in ONE or close(g['lines'], lines, 90))), None)
        if g: g['lines'] += lines; g['suf'] = g['suf'] or suf
        else: groups.append({'name': n, 'lines': list(lines), 'suf': suf})
    count = collections.Counter(g['name'] for g in groups) + collections.Counter(s['name'] for s in pilot); out = []
    for g in groups:
        pts = [p for l in g['lines'] for p in l]; x = sum(p[0] for p in pts) / len(pts); z = sum(p[1] for p in pts) / len(pts); n = g['name']
        zn = {'North Woolwich Road': 'sil', 'Upton Lane': 'u'}.get(n) or zone(x, z); area = SUFFIX.get(g['suf'], zn); found = {c for b in [tidy(n)] + ALIAS.get(n, []) for c in rows.get(b, {}) if c}
        codes = HAND.get((n, area), HAND.get((n, zn), CODES[area]))
        if codes and not found & set(codes) and len(found) == 1 and count[n] == 1: codes = list(found)          # one street, one district in the reports: they are the same
        hit = found & set(codes)
        if hit and not hit & set(CODES[area]):
            area = next((a for a in ('s', 'wh', 'p', 'fg', 'u', 'ch', 'sil', 'ct') if hit & set(CODES[a])), area)
        k = f'{n} @ {area}'
        if any(o['key'] == k for o in out): k += f' {round(x)}'
        years, dropped, doubtful = years_of(rows, k, n, codes, count[n] > 1) if codes and OWNER.get((n, area), OWNER.get((n, area, g['suf']), True)) else ({}, [], [])
        if not years and codes and count[n] > 1 and not found and OWNER.get((n, area), OWNER.get((n, area, g['suf']), True)) and any(o is False for q, o in OWNER.items() if q[0] == n): years, dropped, doubtful = years_of(rows, k, n, codes, False)
        if k in PLACED:
            codes, want = PLACED[k]; years, dropped, doubtful = years_of(rows, k, n, codes, True); years = {y: v for y, v in years.items() if want and (not v[0].get('houses') or same(v[0]['houses'], want) or want == 67 and v[0]['houses'] == 78)}
        for y in MUDDLED.get((n, area), ()): years.pop(y, None)
        out.append({'key': k, 'name': n, 'where': None, 'area': AREA[area], 'x': round(x), 'z': round(z), 'lines': g['lines'], 'years': years, 'dropped': dropped, 'doubtful': doubtful})
    return out

NAMED = {'mcdonald road': 'McDonald Road', 'st thomas road': "St Thomas's Road", 'barbers road': "Barber's Road", 'reeves court': "Reeve's Court", 'wardens road': "Warden's Road", 'burtons court': "Burton's Court", 'deans court': "Dean's Court", 'woodwards gardens': "Woodward's Gardens", 'wiltons yard': "Wilton's Yard"}
KNOWN = {('constance street', 'p'), ('constance street', 'sil')}    # on their pages, for the years that can be told apart
# Streets with facts of their own that the rules below would pass over: too few years in the reports, or built later.
WANTED = {n: a for a, L in {
    'ch': 'Rosetta Road, Maplin Road, Brindisi Terrace', 'ct': 'Radland Road, Gainsborough Road, Mona Street, Tant Avenue, Chandler Avenue, Eldon Road, Blake Road, Caxton Street North, Silvertown Way, Bowman Avenue, Wharf Place, Dartmouth Terrace',
    'wh': "Memorial Avenue, Baker's Row, New Plaistow Road", 's': "Barber's Road, Crow's Road, Tramway Avenue, Pudding Mill Lane, Welfare Road, Wells Street, Wood's Yard, Rabbit Hutch Row, Gilby's Alley", 'p': "Barclay Road, Savage Gardens, Pinnock's Place, Black Lion Row",
    'sil': 'Boxley Street, Holt Road', 'fg': 'Whitehall Place, Balmoral Road', 'u': 'Gipsy Lane'}.items() for n in L.split(', ')}
# Other names of the same street, most of them from the Victoria County History: when, and the name.
OTHER = {'High Street @ p': [('once', 'Cordwainer Street')], "Prince Regent's Lane @ ch": [('in 1667', 'Trinity Marsh Lane')], 'Tunmarsh Lane @ up': [('at its north end, in 1869', 'Hook End Lane')], 'Second Avenue @ p': [('at first', 'Avenel Road')], 'Third Avenue @ p': [('at first', 'Lennox Street')],
         'West Ham Lane @ s': [('in the 1740s', 'Stratford Lane')], 'Abbey Road @ wh': [('in the 1740s', 'Abbey Lane')], 'Manor Road @ p': [('in part, until the later 1800s', 'Marsh Lane')], 'Vicarage Lane @ wh': [('in the 1740s', 'Ass House Lane or Jackass Lane')], 'Plashet Road @ u': [('earlier', 'Plashet Lane')],
         'Green Street @ up': [('at its northern end', 'Gipsy Lane')], 'Victoria Road @ fg': [('at first', 'Vale Road')], 'Freemasons Road @ ch': [('in the 1740s', 'Green Lane'), ('for part of the 1800s', 'Dirty Lane')], 'Butchers Hedge Lane @ ch': [('later', 'Butchers Road')], 'Roscoe Street': [('later', 'Ruscoe Road')],
         'Victoria Dock Road': [('in part, until 1887', 'Liliput Road')], 'Barking Road': [('at first', 'New Road')], 'Station Street @ s': [('earlier', 'Great North Street and Little North Street')], 'Gift Lane @ wh': [('earlier', 'Little Lane')], 'Khedive Road @ u': [('later', "St Antony's Road")], 'Wilberforce Street': [('later', 'Killip Close')],
         'Chapel Street @ fg': [('later', 'Chapter Street')], 'Charles Street @ p': [('later', 'Colne Street')], 'Frederick Road @ ch': [('later', 'Bridgeland Road')], 'Cobbold Road @ fg': [('later', 'Clinton Road')], 'Tenby Road @ s': [('later', 'Oxford Road')]}
def unplaced(known, rows):
    """Streets the reports list for years that we cannot find on the plan: mostly built after it, or sharing a name with one that is."""
    by = collections.defaultdict(list)
    for s in known:
        for b in [tidy(s['name'])] + ALIAS.get(s['name'], []): by[b].append(s)
    ident = lambda r: (r['source'], r.get('page'), r['street'], r.get('houses'), r['infectious'], r['other'])
    used = {ident(r) for s in known for v in s['years'].values() for r in v}; out = []
    full = {b: {y for Y in D.values() for y in Y} for b, D in rows.items()}
    for b, D in rows.items():
        want = next((n for n in WANTED if tidy(n).replace("'", '') == b), None)
        if not want and (re.search(r'hospital|almshouse|cottages|buildings|park$|forty|mills$|bakers row', b) or not re.search(r'(road|street|lane|avenue|place|court|terrace|square|grove|gardens|yard|alley|row|point)$', b)): continue
        cows = next((n for n in COWS if tidy(n) == b), None)
        # A name nearly like a street we have is a misreading of it, unless the reports print both in the same years.
        if not cows and not want and b not in by and any(len(full[b] & full.get(n, set())) < 3 for n in difflib.get_close_matches(b, by, 3, .88)): continue
        n = NAMED.get(b) or re.sub(r"(^|[ ])([a-z])", lambda m: m[1] + m[2].upper(), b).replace("Jamess", "James's").replace('Queens ', "Queen's ").replace('Kings ', "King's ")
        groups = [c for c in D if c in AREA] or ['']
        if b not in by and len(groups) == 1: todo = [(groups[0], groups + [''], False)]
        else: todo = [(c, [c], True) for c in groups if c]
        if want: n, todo = want, [(WANTED[want], [WANTED[want], '', 'tb', 'cust'], False)]
        if cows: n, todo = cows, [(COWS[cows], [COWS[cows], ''], False)]
        for c, codes, twin in todo:
            if (b, c) in KNOWN or b in by and not any(ident(r) not in used and (r.get('houses') or r['infectious'] or r['other']) for v in D[c].values() for r in v): continue
            k = f'{n} @ {c + " " if b in by or len(groups) > 1 else ""}unplaced'
            years, dropped, doubtful = years_of(rows, k, n, codes, twin); years = {y: v for y, v in years.items() if ident(v[0]) not in used}
            if not want and (len(years) < 6 and not cows) or not want and not any(r.get('houses') for v in years.values() for r in v): continue
            home = next((s for s in by.get(b, []) if s.get('area') == AREA.get(c) and len(s['years']) < 3), None)
            if home: home['years'] = years; continue
            out.append({'key': k, 'name': n, 'where': None, 'area': AREA.get(c), 'x': None, 'z': None, 'lines': [], 'years': years, 'dropped': dropped, 'doubtful': doubtful})
    for n, a in WANTED.items():
        if tidy(n).replace("'", '') not in rows and tidy(n) not in by: out.append({'key': f'{n} @ unplaced', 'name': n, 'where': None, 'area': AREA[a], 'x': None, 'z': None, 'lines': [], 'years': {}, 'dropped': [], 'doubtful': []})
    return out

def load(everything=False):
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
        years, dropped, doubtful = years_of(rows, key, name, codes, key in TWINS)
        out.append({'key': key, 'name': name, 'where': where, 'x': round(x), 'z': round(z), 'lines': lines, 'years': years, 'dropped': dropped, 'doubtful': doubtful})
    if everything:
        more = rest(out, rows); out += more
        for s in more:   # a second New Street, by Bidder Street, was joined to the Stratford one
            if s['key'] == 'New Street @ s': s['lines'] = [l for l in s['lines'] if l[0][1] < 0]; s['x'], s['z'] = -280, -646
        out += unplaced(out, rows); at = {s['key']: s for s in out}
        for new, old in (('Colne Street @ unplaced', 'Charles Street @ p'), ('Oxford Road @ unplaced', 'Tenby Road @ s')):   # renamed in 1909 and 1901: the reports change name in that year
            at[old]['years'] = {**at[new]['years'], **at[old]['years']}; at[old]['years'] = dict(sorted(at[old]['years'].items())); out.remove(at[new])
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
