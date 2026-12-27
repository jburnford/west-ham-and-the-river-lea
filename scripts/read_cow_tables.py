"""Cows kept in West Ham, street by street, from the Medical Officer's reports, 1900 to 1925 -> data/streets/cows.json."""
import glob, html, json, os, re, sys
from collections import defaultdict
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; R = '/home/jic823/west-ham-deep-dives/resources/'
def tables(t):
    for m in re.finditer(r'<table.*?</table>', t, re.S):
        yield m.start(), [[re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', c))).strip() for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', r, re.S)] for r in re.findall(r'<tr[^>]*>(.*?)</tr>', m[0], re.S)]
    for m in re.finditer(r'(?:^\|.*\n)+', t, re.M):
        yield m.start(), [[c.strip() for c in l.strip('| \n').split('|')] for l in m[0].split('\n') if l and not re.match(r'^[\s|:-]+$', l)]
HINT = re.compile(r"Vicarage L|Carpenter|Ross R|Gift L|Balaam|Edwin|Whitwell|Warm[ie]ngton|Poplar St|Neville R|Thomas St|Idmiston|Beale", re.I)
# Which of several streets, and slips in the reports. None: cannot be placed with confidence.
FIX = {'blind lane': 'Blind Lane @ up', 'koss road': 'Ross Road @ s', 'annie street': 'Anne Street @ p', 'annie street': 'Anne Street @ p', 'globe crescent road': 'Globe Crescent @ fg', 'church street': 'Church Street North @ wh', 'church street, west ham': 'Church Street North @ wh', 'church street w h': 'Church Street North @ wh', 'church street north': 'Church Street North @ wh',
       "queen's road": "Queen's Road", "queen's road, custom house": "Queen's Road", "queen's road, victoria dock": "Queen's Road", "queen's road, v d r": "Queen's Road", 'queens road, tidal basin': "Queen's Road", 'constance street': 'Constance Street @ sil', 'charles street': 'Charles Street @ p', 'edward street': 'Edward Street',
       'campbell road': None, 'campbell street': None, 'howards road': "Howard's Road @ p", "howard's road": "Howard's Road @ p", 'high street': 'High Street @ s', 'high street, stratford': 'High Street @ s', 'howards road, plaistow': "Howard's Road @ p"}
YEAR = {'1904_b19971229': 1903, '1905_b19971230': 1904, '1906_b30438160': 1905, '1907_b19971254': 1906, '1908_b19971266': 1907, '1909_b30438147': 1908, '1910_b1997128x': 1909, '1911_b19971291': 1910, '1914_b19971308': 1913, '1915_b1997131x': 1914, '1924_b19881344': 1923, '1925_b19881356': 1924,
        'Annual_Report_MOH_1911_FULL': 1911, 'Annual_Report_MOH_1912_FULL': 1912, 'Annual_Report_MOH_1925_FULL': 1925}
import street_register
S, _ = street_register.load(True); known = {}
for s in S: known.setdefault(s['name'].lower().replace("'", ''), []).append(s['key'])
def place(n):
    n = re.sub(r'\s*\(2 sheds\)|[.*…]+', ' ', n); n = re.sub(r'\s+', ' ', n).strip(' ,').replace('(W H )', 'W H').replace('(W.H.)', 'W H'); n = re.sub(r'\bSt$', 'Street', n)
    m = re.match(r'(\d+[A-Z]?),? (.+)', n); no, n = (m[1], m[2]) if m else ('', n); n = n.strip()
    k = n.lower().replace('(', '').replace(')', '')
    if k in FIX: return no, FIX[k]
    c = known.get(k.split(',')[0].replace("'", ''), [])
    return no, c[0] if len(c) == 1 else '?' + n
num = lambda t: int(t) if re.fullmatch(r'\d+', t) else None
out = defaultdict(lambda: {'cows': {}, 'keepers': []}); lost = set()
def count(k, y, v):
    if k is None: return
    if k[0] == '?': lost.add((k, y)); return
    if v: out[k]['cows'][y] = max(v, out[k]['cows'].get(y, 0))
for f in sorted(glob.glob(R + 'Chandra_OCR/*/*.md') + glob.glob(R + 'primary-archives/Annual*/*_FULL.md')):
    b = os.path.basename(f)[:-3]; t = open(f).read()
    for p, T in tables(t):
        s = ' '.join(' '.join(r) for r in T); before = re.sub('<[^>]+>', ' ', t[max(0, p - 900):p])
        if not (4 <= len(T) <= 45 and len(HINT.findall(s)) >= 3 and re.search('cow', before + s, re.I) and not re.search('Offence|Penalt|Notice', s)): continue
        for r in T:
            if b == 'Annual_Report_MOH_1920_1921_FULL':
                v = [num(c) for c in r[1:]]
                if len(v) == 4 and r[0] != 'Shed.': k = place(r[0])[1]; [count(k, y, max(x or 0 for x in w)) for y, w in ((1920, v[:2]), (1921, v[2:]))]
                continue
            y = YEAR[b]
            if y in (1903, 1904):
                if len(r) < 4 or r[0].startswith(('OWNER', 'NAME', '1')) or not re.search('[A-Za-z]', r[1]): continue
                no, k = place(r[1]); n = num(r[2] if y == 1903 else r[3]); room = num(r[2]) if y == 1904 else None
                if n is not None and k: count(k, y, n)
                if k and k[0] != '?' and n: out[k]['keepers'].append({'year': y, 'no': no, 'name': re.sub(r'[ .…,]+$', '', r[0]), 'cows': n, **({'room': room} if room else {})})
                continue
            if not r or not re.search(r'(Street|St\.?|Road|Lane|Crescent|V\. ?D\. ?R\.|North|Basin|Ham|Dock|sheds\)|\(W\.H\.\))[ .…]*$', r[0]) and not re.search('Street|Road|Lane', r[0]): continue
            v = [num(c) for c in r[1:]]
            if y == 1907: v = v[6:7]
            v = [x for x in v if x]
            if v: count(place(r[0])[1], y, max(v))
# The list of sheds the Medical Officer wanted visited in 1900 (report for 1900, printed pp. 20-21).
for a in """14 Maryland Street;71 Carpenters' Road;20 Vicarage Lane;149 Neville Road;4 Randall Street;Chesterton Road;16 Mason Street;Edwin Street;32 Woodstock Street;32 Thomas Street;11 Idmiston Road;10 Abbey Lane;25 Church Street North;235 Star Lane;169 Balaam Street;44 Grange Road;281 Beckton Road;25 Poplar Street;36 Rathbone Street;40 Queen's Road;257 High Street, Stratford;16 Ross Road;23 Beale Street;1 Blanche Street;22 Whitwell Road;7 Edward Street;2 Warmington Street;18 Burke Street;23 Charles Street""".split(';'):
    no, k = place(a)
    if k[0] == '?': lost.add((k, 1900)); continue
    out[k]['list1900'] = no
out['Edward Street, Canning Town']['list1900'] = '2'
json.dump({k: {**v, 'cows': dict(sorted(v['cows'].items()))} for k, v in sorted(out.items())}, open(ROOT / 'data/streets/cows.json', 'w'), indent=0, ensure_ascii=False)
print(len(out), 'streets; not placed:', lost)
tot = defaultdict(int)
for v in out.values():
    for y, n in v['cows'].items(): tot[y] += n
print(dict(sorted(tot.items())))
for k, v in out.items(): print(k, v.get('list1900', '-'), dict(sorted(v['cows'].items())), [(q['no'], q['name']) for q in v['keepers']])
