"""Shops, pubs and works in each Canning Town street, from Kelly's Suburban Directory (Northern Suburbs), 1896."""
import csv, difflib, re
from street_register import TWINS, ALIAS, tidy
D = '/home/jic823/oe_sources/london_directories/parsed_kelly_draft/'
# Headings the page breaks over two lines were read as two streets.
HEAD = {'to grange road': 'hermit road', 'dock rd to rathbone street': 'hallsville road', 'road to catherine street': 'hack road', 'toria dock rd to alice st': 'huntingdon street',
        'nance road': 'malmesbury road', 'dock road': None, 'pitt street|64': 'hemsworth street'}
TWIN_HEAD = {'edward street': 'Edward Street', 'edward st 27 shirley st': 'Edward Street, Canning Town', 'george st 86 victoria dck rd': 'George Street, Canning Town',
             'church street': 'Church Street', 'union street': 'Union Street, Tidal Basin', 'junction street': 'Junction Street'}
WORDS = [(r'\bmt dl\b', 'meat dealer'), (r'\bfishmngcr\b', 'fishmonger'), (r'\bhabrdshr\b', 'haberdasher'), (r'\bshopk(ee)?p?e?rs?\b|\bshpkpr\b|\bshopkepr\b|\bshopkr\b|\bshopkeep\b|\bshopkeepr\b', 'shopkeeper'), (r'\bbeer re?t(ai|)?l?e?r?\b|\bbeer rtlr\b|\bbeer retailr\b', 'beer retailer'), (r'\bgr(ee)?n?gro?ce?r?\b(?!ies)|\bgreengro\b|\bgreengrcr\b|\bgrngrocer\b|\bgreengrocr\b', 'greengrocer'),
         (r'\bc(o)?nf(e)?ct(io)?ne?r\b|\bconfectionr\b|\bcnfctnr\b|\bconfctnr\b', 'confectioner'), (r'\btob(a)?c+o?n+i?st\b|\btobconst\b|\btobaccnst\b', 'tobacconist'), (r'\bhair ?dress?e?r\b', 'hairdresser'), (r'\bfishmongr\b|\bfishmngr\b', 'fishmonger'),
         (r'\brms\b', 'rooms'), (r'\bho\b', 'house'), (r'\bshp\b', 'shop'), (r'\bdlr\b|\bdealr\b|\bdler\b', 'dealer'), (r'\bdlrs\b', 'dealers'), (r'\bma\b', 'maker'), (r'\bboot ?ma(k(e)?r)?\b|\bbootmkr\b', 'boot maker'), (r'\bmers\b', 'merchants'), (r'\bmer\b|\bmerchnt\b|\bmercht\b', 'merchant'),
         (r'\bprovsn\b|\bprovn\b|\bprov\b', 'provision'), (r'\bdrapr\b', 'draper'), (r'\bpawnbrkr\b', 'pawnbroker'), (r'\bmillnr\b', 'milliner'), (r'\bmidwfe\b', 'midwife'), (r'\bdr(e)?ss ?ma\b|\bdressma\b|\bdrssma\b', 'dressmaker'), (r'\bchndlr\b|\bchandlr\b', 'chandler'), (r'\bbrkrs\b', 'brokers'), (r'\bbrkr\b', 'broker'),
         (r'\bfruitr\b|\bfruitrer\b', 'fruiterer'), (r'\bwatchma\b', 'watch maker'), (r'\bdressr\b', 'dresser'), (r'\bfurn\b', 'furniture'), (r'\bgro\b', 'grocer'), (r'\bcolor\b', 'colour'), (r'\bcoffee rooms?\b', 'coffee rooms')]
FIRST = {'Wm': 'William', 'Jas': 'James', 'Jn': 'John', 'Jno': 'John', 'Geo': 'George', 'Chas': 'Charles', 'Thos': 'Thomas', 'Hy': 'Henry', 'Saml': 'Samuel', 'Fredk': 'Frederick', 'Fred': 'Frederick', 'Alfd': 'Alfred', 'Benj': 'Benjamin', 'Edwd': 'Edward', 'Edwd': 'Edward', 'Ed': 'Edward', 'Robt': 'Robert', 'Rd': 'Richard', 'Richd': 'Richard', 'Jsph': 'Joseph', 'Jos': 'Joseph', 'Danl': 'Daniel', 'Danl': 'Daniel', 'Arth': 'Arthur', 'Hbt': 'Herbert', 'Herbt': 'Herbert', 'Walt': 'Walter', 'Matt': 'Matthew', 'Michl': 'Michael', 'Eliz': 'Elizabeth', 'Hny': 'Henry', 'Andw': 'Andrew', 'Stephn': 'Stephen', 'Elizh': 'Elizabeth', 'Elizth': 'Elizabeth', 'Edwu': 'Edwin', 'Albt': 'Albert', 'Alf': 'Alfred', 'Christphr': 'Christopher'}
VOCAB = '''agent baker butcher chemist gardener market marine store dealer dealers temperance wardrobe house shop maker builder tailor draper grocer greengrocer fishmonger tobacconist confectioner hairdresser
 dairyman dairy cowkeeper undertaker stationer newsagent plumber painter decorator carman surgeon physician dentist photographer laundry milliner midwife herbalist oilman ironmonger cooper blacksmith farrier wheelwright furniture
 provision clothier outfitter hosier jeweller upholsterer cabinet fruiterer florist corn chandler coal merchant pawnbroker dining coffee eating fried fish rooms haberdasher dresser machinist manager stevedore cycle repository printer teacher dressmaker dressmakers makers brokers stores meat tripe tools timber tailors builders butchers bakers grocers drapers oilmen carmen lightermen lighterman chandlers master station mistress minister school coffin metal rag boat barge ship shipping wine water wire decorators plumbers painters stationers undertakers merchants marine mariner'''.split()
def full(w):
    '''Kelly's drops vowels to save space: "bakr", "chmst". Restore a word only when one trade word fits.'''
    l = w.lower()
    if len(l) < 4 or l in VOCAB or not l.isalpha(): return w
    def sub(a, b):
        it = iter(b); return all(c in it for c in a)
    fit = [v for v in VOCAB if v[0] == l[0] and v[-1] == l[-1] and len(l) >= .55 * len(v) and len(v) > len(l) and sub(l, v) and len(re.findall('[aeiou]', l)) < len(re.findall('[aeiou]', v))]
    if len(fit) == 1: return fit[0]
    near = difflib.get_close_matches(l, VOCAB, 1, .86)
    return near[0] if near and near[0][0] == l[0] and l + 's' != near[0] and l != near[0] + 's' else w
def trade(t):
    t = re.sub(r'\s+', ' ', t.replace('.', ' ')).strip(' ,;')
    for a, b in WORDS: t = re.sub(a, b, t, flags=re.I)
    return ' '.join(full(w) for w in re.sub(r'\s*&c$', '', t).strip().split(' '))
def person(n):
    n = re.sub(r'\s+', ' ', n).strip(' ,.;')
    return re.sub(r'\b([A-Z][a-z]{1,6})\.?(?=[ ,]|$)', lambda m: FIRST.get(m[1], m[0]) if m.start() else m[0], n)
def key(s): return re.sub(r'\s+', ' ', re.sub(r"[.'’,-]", '', s.lower())).strip()
def rows(f): return csv.DictReader(open(D + f + '.tsv'), delimiter='\t', quoting=csv.QUOTE_NONE)
def number(n):
    m = re.match(r'\d+', n or ''); return int(m[0]) if m else 9999

def load(streets):
    base = {}
    for s in streets:
        if s['key'] in TWINS: continue
        for n in [tidy(s['name'])] + ALIAS.get(s['name'], []): base[n] = s['key']
    base.update({'sabbarton street': 'Sabberton Street', 'morecambe street': 'Morecombe Street', 'lansdown road': 'Lansdowne Road', 'st lukes square': "St Luke's Square", 'st johns road': "St John's Road"})
    known = {s['key'] for s in streets}
    out = {}
    def add(k, r, src, page):
        if k not in known: return
        L = out.setdefault(k, [])
        m = re.match(r'(.+?) (?:P\.? ?H\.?|tav\.?|tavern)(?: (.+))?$', r['name'])
        if m: r = {**r, 'name': m[1] + (' tavern' if ' tav' in r['name'] else ''), 'trade': 'public house' + (f', kept by {m[2]}' if m[2] else ''), 'pub': True}
        if src == 'p2' and any(o['name'] == r['name'] for o in L): return
        if r['no'] and any(o['no'] == r['no'] and (o['src'] != src or o['name'] == r['name']) for o in L): return
        if any(o['name'].split()[:1] == r['name'].split()[:1] and (not r['no'] or not o['no']) for o in L): return
        L.append({**r, 'src': src, 'page': page})
    shut = set()   # the docks and the Tidal Basin are printed straight after these streets, without a heading the reader saw
    for r in rows('kellys_suburban_north_1896_p1'):
        if r['place'] != 'CANNING TOWN' or r['kind'] != 'entry': continue
        if re.match(r'Royal Victoria & Albert Docks|Tidal Basin$', r['name'].strip()): shut.add(r['street'])
        if r['street'] in shut: continue
        h = key(r['street']); h2 = re.sub(r'\brd\b', 'road', re.sub(r'\bst\b(?= |$)', 'street', re.sub(r'^st ', 'saint ', h))).replace('saint ', 'st ')
        if h in HEAD or f"{h}|{r['pdf_page']}" in HEAD:
            h2 = HEAD.get(f"{h}|{r['pdf_page']}", HEAD.get(h)) or ''
            k = base.get(h2)
        elif h in TWIN_HEAD: k = TWIN_HEAD[h]
        else: k = next((base[b] for b in sorted(base, key=len, reverse=True) if h2 == b or h2.startswith(b + ' ')), None)
        n = r['name'].strip()
        if not k or not n or re.search(r'PILLAR|LETTER BOX|\.{3}|here |^[a-z(]|^\W', n) or len(n) > 64 or re.search(r', [a-z]+.* [A-Z]', n): continue
        note = r['address'].strip()
        add(k, {'no': r['house_no'].strip(), 'name': person(n), 'trade': trade(r['trade']) if not note or r['trade'] else note}, 'p1', r['printed_page'])
    # The alphabetical half of the volume repeats most of these and adds a few the street pages miss.
    rx = re.compile(r"^(\d+[A-Za-z]?),? ([A-Z][A-Za-z'’. ]+? (?:st|street|rd|road|la|lane|sq|square|cres|crescent))\b\.?,? *Canning T", re.I)
    for r in rows('kellys_suburban_north_1896_p2'):
        if r['section'] != 'commercial' or r['kind'] != 'entry': continue
        m = rx.match(r['address'].strip())
        if not m: continue
        b = key(m[2])
        for a, c in ((' st', ' street'), (' rd', ' road'), (' la', ' lane'), (' sq', ' square'), (' cres', ' crescent')):
            if b.endswith(a): b = b[:-len(a)] + c
        if b in base and r['name'].strip(): add(base[b], {'no': m[1], 'name': person(r['name']), 'trade': trade(r['trade'])}, 'p2', r['printed_page'])
    for k in out: out[k].sort(key=lambda r: (number(r['no']), r['no'], r['name']))
    return out

if __name__ == '__main__':
    import street_register, random, collections
    S, _ = street_register.load(); T = load(S)
    print(len(T), 'streets', sum(map(len, T.values())), 'entries;', collections.Counter(r['src'] for v in T.values() for r in v))
    print(sorted(((k, len(v)) for k, v in T.items()), key=lambda x: -x[1]))
    for k in ('Bidder Street', 'Hermit Road', 'Edward Street', 'Alice Street'): print('##', k); [print('  ', r['no'], '|', r['name'], '|', r['trade'], '|', r['src']) for r in T.get(k, [])[:60]]
    random.seed(4); print('## sample'); [print('  ', k, r) for k, r in random.sample([(k, r) for k, v in T.items() for r in v], 45)]
