"""Shops, pubs, works and listed householders in each West Ham street, from Kelly's Suburban Directory (Northern Suburbs), 1896."""
import collections, csv, difflib, functools, re
from street_register import TWINS, ALIAS, tidy
D = '/home/jic823/oe_sources/london_directories/parsed_kelly_draft/'
# Headings the page breaks over two lines were read as two streets.
HEAD = {'to grange road': 'hermit road', 'dock rd to rathbone street': 'hallsville road', 'road to catherine street': 'hack road', 'toria dock rd to alice st': 'huntingdon street',
        'nance road': 'malmesbury road', 'dock road': None, 'pitt street|64': 'hemsworth street'}
TWIN_HEAD = {'edward street': 'Edward Street', 'edward st 27 shirley st': 'Edward Street, Canning Town', 'george st 86 victoria dck rd': 'George Street, Canning Town',
             'church street': 'Church Street', 'union street': 'Union Street, Tidal Basin', 'junction street': 'Junction Street'}
WORDS = [(r'\bgrngcr\b|\bgrngrocr\b|\bgrngrcr\b', 'greengrocer'), (r'\bcontctr\b|\bcontrctr\b', 'contractor'), (r'\bmnfrs\b|\bmfrs\b', 'manufacturers'), (r'\bmnfr\b|\bmfr\b', 'manufacturer'), (r'\bphtgrphrs\b', 'photographers'), (r'\bphtgrphr\b', 'photographer'), (r'\bmidwf\b', 'midwife'), (r'\bdpr\b', 'draper'), (r'\banylst\b', 'analyst'), (r'\bof mus$', 'of music'), (r'\bcolormn\b', 'colourman'), (r'\bcowkprs\b', 'cowkeepers'), (r'\bpropr\b|\bproprtr\b', 'proprietor'), (r'\bjobmstr\b|\bjob master & c\b', 'job master'), (r'\bhorse slighter\b', 'horse slaughterer'), (r'\bshoeingsmth\b', 'shoeing smith'), (r'\bmkr\b', 'maker'), (r'\bcorn merch\b', 'corn merchant'), (r'\bveteriny\b', 'veterinary'), (r'\bpurv\b', 'purveyor'), (r'\bgrn?gcrs\b|\bgrngrcrs\b', 'greengrocers'), (r'\bgrngro\b|\bgrngrcr\b', 'greengrocer'), (r'\bmn\b', 'man'), (r'\bretrlr\b', 'retailer'), (r'\barchit\b', 'architect'), (r'\bmedcl\b', 'medical'), (r'\bsmth\b', 'smith'), (r'\bdrsma\b|\bdrssmkr\b', 'dressmaker'), (r'\bagts\b', 'agents'), (r'\bagt\b', 'agent'), (r'\bnewsagt\b', 'newsagent'), (r'\bstr\b', 'store'), (r'\bmarne\b', 'marine'), (r'\bmt dl\b', 'meat dealer'), (r'\bfishmngcr\b', 'fishmonger'), (r'\bhabrdshr\b', 'haberdasher'), (r'\bshopk(ee)?p?e?rs?\b|\bshpkpr\b|\bshopkepr\b|\bshopkr\b|\bshopkeep\b|\bshopkeepr\b', 'shopkeeper'), (r'\bbeer re?t(ai|)?l?e?r?\b|\bbeer rtlr\b|\bbeer retailr\b', 'beer retailer'), (r'\bgr(ee)?n?gro?ce?r?\b(?!ies)|\bgreengro\b|\bgreengrcr\b|\bgrngrocer\b|\bgreengrocr\b', 'greengrocer'),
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
SHORT = {'supt': 'superintendent', 'surg': 'surgeon', 'phys': 'physician', 'fncy': 'fancy', 'plumb': 'plumber', 'fishmng': 'fishmonger', 'fishmngtr': 'fishmonger', 'cnfctr': 'confectioner', 'remvr': 'remover', 'wrkr': 'worker', 'workrs': 'workers', 'genl': 'general', 'aptrmnts': 'apartments', 'aprtnms': 'apartments', 'aptmts': 'apartments', 'aptmnts': 'apartments', 'bricklyr': 'bricklayer', 'wardrb': 'wardrobe', 'swpr': 'sweeper', 'chmsts': 'chemists', 'tbcnst': 'tobacconist', 'tbcnsts': 'tobacconists', 'glss': 'glass', 'wrtr': 'writer', 'watchmkr': 'watch maker', 'colr': 'colour', 'slsmn': 'salesman', 'engnr': 'engineer', 'engrs': 'engineers', 'gdnr': 'gardener', 'pict': 'picture', 'manfr': 'manufacturer', 'manfrs': 'manufacturers', 'wtch': 'watch', 'btma': 'boot maker', 'coff': 'coffee', 'lndrss': 'laundress', 'chmny': 'chimney', 'crpt': 'carpet', 'tunr': 'tuner', 'clnr': 'cleaner', 'manfng': 'manufacturing', 'hattsr': 'hatter'}
def trade(t):
    t = re.sub(r'\s+', ' ', t.replace('.', ' ')).strip(' ,;')
    for a, b in WORDS: t = re.sub(a, b, t, flags=re.I)
    return ' '.join(SHORT.get(w.lower()) or full(w) for w in re.sub(r'\s*&c$', '', t).strip().split(' '))
def person(n):
    n = re.sub(r'\s+', ' ', n).strip(' ,.;')
    return re.sub(r'\b([A-Z][a-z]{1,6})\.?(?=[ ,]|$)', lambda m: FIRST.get(m[1], m[0]) if m.start() else m[0], n)
def key(s): return re.sub(r'\s+', ' ', re.sub(r"[.'’,-]", '', s.lower())).strip()
def rows(f): return csv.DictReader(open(D + f + '.tsv'), delimiter='\t', quoting=csv.QUOTE_NONE)
def number(n):
    m = re.match(r'\d+', n or ''); return int(m[0]) if m else 9999

# --- the rest of the borough ---
PLACES = {'STRATFORD': ['Stratford', 'West Ham', 'Forest Gate'], 'WEST HAM': ['West Ham', 'Upton', 'Plaistow', 'Upton Park', 'Stratford', 'Forest Gate'], 'PLAISTOW': ['Plaistow', 'Upton Park', 'Custom House', 'West Ham', 'Canning Town', 'Upton', None],
          'FOREST GATE': ['Forest Gate', 'Upton', 'Upton Park', 'Stratford', 'West Ham'], 'UPTON AND UPTON PARK': ['Upton', 'Upton Park', 'Forest Gate', 'West Ham', 'Plaistow'], 'CANNING TOWN': ['Custom House', 'Canning Town', 'Plaistow', 'Silvertown'], 'SILVERTOWN': ['Silvertown']}
END = [('st', 'street'), ('str', 'street'), ('rd', 'road'), ('la', 'lane'), ('sq', 'square'), ('cres', 'crescent'), ('gro', 'grove'), ('ter', 'terrace'), ('avnu', 'avenue'), ('av', 'avenue'), ('ave', 'avenue'), ('pl', 'place'), ('gdns', 'gardens')]
SPELT = {'upton 1a': 'upton lane', 'manby road': 'manbey road', 'manby grove': 'manbey grove', 'manby street': 'manbey street', 'tuomarsh lane': 'tunmarsh lane', 'pragnell street': 'pragell street', 'phillip street': 'philip street', "masons road": 'freemasons road',
         'prince regent lane': 'prince regents lane', 'adamsons road': 'adamson road', 'grafton road nth': 'grafton road', 'west ham lane': 'west ham lane'}
FULL = re.compile(r"(\d+[A-Za-z]?),? (?:& \d+[A-Za-z]? )?([A-Z][A-Za-z'’. ]{2,28}? (?:st|street|rd|road|la|lane|sq|square|cres|crescent|gro|grove|ter|terrace|avenue|av|place|pl))\b", re.I)
@functools.lru_cache(None)
def spelt(h):
    h = re.split(r' (?:from|to|east side|west side|north side|south side)\b|\(', key(h))[0].strip()
    for a, b in END: h = re.sub(rf'\b{a}$', b, h)
    h = re.sub(r'\brd\b', 'road', h.replace('upton 1a', 'upton la').replace('sebort', 'sebert').replace('lansdown ', 'lansdowne ')); h = re.sub(r'\bla\b', 'lane', h); h = re.sub(r'(?<=\w )st\b', 'street', h); h = re.sub(r'\bnth\b', 'north', h)
    h = re.sub(r'(?<=\w )gro\b', 'grove', h); h = re.sub(r'(?<=\w )(?:av|avnu)\b', 'avenue', h)
    m = re.match(r'(.+? (?:street|road|lane|square|crescent|grove|terrace|avenue|place|gardens|park|yard)(?! (?:street|road|lane|square|crescent|avenue|place|gardens)\b))( north| south| east| west)?\b', h); h = (m[1] + (m[2] or '')) if m else h
    return SPELT.get(h, h)
TOWNS = [('stratf|strtf', 'STRATFORD'), ('plaist', 'PLAISTOW'), ('forest g', 'FOREST GATE'), ('upton', 'UPTON AND UPTON PARK'), ('west ham', 'WEST HAM'), ('silvert|silvrt', 'SILVERTOWN'), ('canning|victoria d', 'CANNING TOWN')]
PLACE = re.compile(r"(?:(\d+[A-Za-z]?(?: ?(?:&|to) ?\d+)?),? )?\b([A-Z][A-Za-z'’. ]{2,28}? (?:street|st|road|rd|lane|la|square|sq|crescent|cres|grove|gro|terrace|ter|avenue|av|place|pl)|(?:The )?(?:Grove|Broadway|Portway|Green))\b\.?,? *([A-Z][A-Za-z.' ]+)")
PLAIN_NAME = {}
jumps = []
# What the machine left of longer entries: officers' names, letters after a name, and bits of headings.
SCRAP = re.compile(r"^(Ann|Committee|Lim(ited)?|Ltd|Co\. \(branch\)|Limited \(branch\)|Stores Limited|Friendly Society \(brnch\.\)|Gibbons|Samuel Barclay|Samuel Higgs|Benjamin Fielder|Fielder|Henry William Dyne|James Kingston Balls|James Woodward|Henry William Clarke|Henry Simmons|James Henry|James Manifold|John Lowe|Station|Railway|London|Lond|Society|School|Boys|Thomas|Jane|Henry|Berry|Knight|Massey|Peacock Limited|Bennett|Dawkins|Tuckwell|Fennell|Linsley|Stephenson|Shakspeare|Langley|Kemp|George Macallan|Watson Kidd|Hospital|Church|CHURCH|CHAPEL|ROOM|HAM TERRACE|MARKET|\d+|[A-Z]\. ?(Foulger|Good|Duncan|Usher|dental surgeons)|F\.A\. Edwards|F\.I\.C|M\.[AB]|M\.R\.C\.S\. Eng|Angell M\.I\.C\.E|Offices \(F.*|Thomas'\]|From the .*|Now (numbered|called) .*|See [A-Z ]+|.*continued|.*[A-Z]{3} ?:|RIVER SIDE|FIRE ALARM POST|TOWN HALL CHAMBERS.*|Grove crescent)$")
POST = re.compile(r"^(OFFICE|Office|POST|Post)\b(?!.*[Cc]lerk).*|^POST & .*")
SAID = {'manufactr': 'manufacturer', 'manufacturng': 'manufacturing', 'ironmngtrs': 'ironmongers', 'hattr': 'hatter', 'httrs': 'hatters', 'auctnr': 'auctioneer', 'auctnrs': 'auctioneers', 'laundrss': 'laundress', 'laundrs': 'laundress', 'ndrss': 'laundress', 'temprnc': 'temperance', 'manufactrs': 'manufacturers', 'manufrs': 'manufacturers', 'manufctrs': 'manufacturers', 'manfctrs': 'manufacturers', 'mfnctrs': 'manufacturers', 'manufr': 'manufacturer', 'manufctrng': 'manufacturing', 'tbecnst': 'tobacconist', 'tbennst': 'tobacconist', 'tobecnst': 'tobacconist', 'tobaccnsts': 'tobacconists', 'tobccnsts': 'tobacconists',
        'refrshmnt': 'refreshment', 'rfrshmnt': 'refreshment', 'linendrpr': 'linen draper', 'linendrprs': 'linen drapers', 'confr': 'confectioner', 'conftr': 'confectioner', 'confctur': 'confectioner', 'confctnrs': 'confectioners', 'retlr': 'retailer', 'retalr': 'retailer', 'rtrlr': 'retailer', 'managr': 'manager', 'mangr': 'manager', 'varnsh': 'varnish', 'contrs': 'contractors', 'contractr': 'contractor', 'wtchmkr': 'watch maker', 'wtchma': 'watch maker', 'wchma': 'watch maker', 'musicslr': 'music seller', 'paprhngr': 'paperhanger', 'paperhngr': 'paperhanger', 'harnss': 'harness', 'carpnter': 'carpenter', 'carpentr': 'carpenter', 'landscp': 'landscape',
        'chiropdst': 'chiropodist', 'attendnt': 'attendant', 'rmvr': 'remover', 'elctrc': 'electric', 'elctrcn': 'electrician', 'engr': 'engineer', 'ngnrs': 'engineers', 'engrvr': 'engraver', 'gnrl': 'general', 'slctr': 'solicitor', 'solicitr': 'solicitor', 'solicttr': 'solicitor', 'solict': 'solicitor', 'slctrs': 'solicitors', 'solctrs': 'solicitors', 'bldrs': 'builders', 'nrsrymn': 'nurseryman', 'nsrymn': 'nurseryman', 'surgns': 'surgeons', 'surgs': 'surgeons', 'inspctr': 'inspector', 'monumntl': 'monumental', 'mnntl': 'monumental', 'cheesemngr': 'cheesemonger', 'cheesemongr': 'cheesemonger', 'cheesmgr': 'cheesemonger', 'tailrss': 'tailoress', 'brickmkr': 'brickmaker', 'mlnr': 'milliner',
        'furnshr': 'furnisher', 'frnshng': 'furnishing', 'furnishrs': 'furnishers', 'husefrnshrs': 'house furnishers', 'drssrs': 'dressers', 'pntr': 'painter', 'dctrts': 'decorators', 'doctrs': 'decorators', 'dctr': 'decorator', 'decttr': 'decorator', 'apartmts': 'apartments', 'embrdr': 'embroiderer', 'frntr': 'furniture', 'pawnbrk': 'pawnbroker', 'pwnbro': 'pawnbroker', 'hbdshr': 'haberdasher', 'habdshrs': 'haberdashers', 'gingr': 'ginger', 'greengrgr': 'greengrocer', 'grngcrer': 'greengrocer', 'mechncl': 'mechanical', 'wheelwrgrt': 'wheelwright', 'mtrn': 'matron', 'gasfittr': 'gasfitter', 'pictr': 'picture', 'brwrs': 'brewers', 'brushmfr': 'brush manufacturer', 'cutlr': 'cutler', 'cuttr': 'cutter',
        'wrkrs': 'workers', 'clthrs': 'clothiers', 'clothrs': 'clothiers', 'wrdrob': 'wardrobe', 'wrdrb': 'wardrobe', 'boilr': 'boiler', 'sellr': 'seller', 'shorthnd': 'shorthand', 'pianfrte': 'pianoforte', 'supertndnt': 'superintendent', 'booksellr': 'bookseller', 'chemsts': 'chemists', 'polshr': 'polisher', 'frnch': 'french', 'crndlr': 'corn dealer', 'distlrs': 'distillers', 'swprs': 'sweepers', 'msns': 'masons', 'mstr': 'master', 'chdldr': 'chandler', 'sclptr': 'sculptor', 'insrnce': 'insurance', 'pstrycook': 'pastrycook', 'removl': 'removal', 'wareho': 'warehouse', 'princpl': 'principal', 'commsn': 'commission', 'travlng': 'travelling', 'vaccintr': 'vaccinator', 'mas': 'makers', 'insur': 'insurance', 'gds': 'goods', 'dr': 'dealer', 'sec': 'secretary', 'mapls': 'principals', 'attdnt': 'attendant'}
SMALL = {'Of', 'And', 'The', 'For', 'To'}
def neat(out):
    for k, L in out.items():
        keep = []
        for r in L:
            n, job = r['name'].replace(' —', '').replace('Sir John Lawrance', 'Sir John Lawrence'), r['trade']
            if not r['no'] and SCRAP.match(n) and 'public house' not in job: continue
            if POST.match(n) and not r['no']: n, job = 'Post office', ''
            job = ' '.join(re.sub(r"[A-Za-z]+", lambda m: SAID.get(m[0], m[0]), w) for w in job.split(' '))
            if n.count('(') > n.count(')'):      # the bracket was cut in two between the name and the trade
                n, who = (x.strip(' ,') for x in n.rsplit('(', 1)); role, _, rest = job.partition(')')
                role = role.strip(' ,;').replace(' man', ' manager'); role = 'manager' if role == 'man' else role
                job = rest.strip(' ,;&') or f'{who}, {role}'.strip(' ,')
            elif ')' in job and '(' not in job[:job.index(')')]: job = job.split(')', 1)[1].strip(' ,;&') or ''
            job = re.sub(r', man$', ', manager', job)
            if re.search('[A-Z]{4}', n): n = ' '.join(w if re.fullmatch(r'(G\.?|E\.?|R\.?|N\.?|W\.?|&)', w) else 'Church' if w in ('CH', 'CH.') else w[:1] + w[1:].lower() if w[:1].isalpha() else w[:2] + w[2:].lower() for w in n.split(' ')); n = ' '.join(w.lower() if i and w in SMALL else w for i, w in enumerate(n.split(' ')))
            if any(o['name'] == n and not (o['no'] and r['no']) for o in keep): continue
            keep.append({**r, 'name': n, 'trade': job, **({'place': True} if n == 'Post office' or re.search('Chapel|Church|Hall|Rooms?$|School', n) else {})})
        out[k] = keep
def beyond(streets, out, add):
    """Streets outside the first (Canning Town) set. A run of names the alphabetical half puts in another street is moved or left out."""
    by = collections.defaultdict(list)
    for s in streets:
        if s['key'] in PILOT and s['key'] not in EAST: continue
        for n in {tidy(s['name']).replace("'", '')} | set(ALIAS.get(s['name'], [])): by[key(n)].append(s)
    names = set(by); PLAIN_NAME.clear()
    for s in streets:      # the first set of streets, by their Canning Town address
        if s['key'] in PILOT and s['key'] not in TWINS: PLAIN_NAME.update({(key(n), 'CANNING TOWN'): s for n in [tidy(s['name']).replace("'", '')] + ALIAS.get(s['name'], [])})
    @functools.lru_cache(None)
    def find(h, place, text=''):
        c = by.get(spelt(h)) or by.get(re.sub(' (north|south)$', '', spelt(h))) or []
        if place == 'PLAISTOW' and spelt(h) == 'barking road': return c[0]
        if not c:
            b = next((b for b in sorted(names, key=len, reverse=True) if spelt(h).startswith(b + ' ')), None) or next(iter(difflib.get_close_matches(spelt(h), names, 1, .93)), None); c = by.get(b, [])
        near = [s for s in c if s.get('area') in PLACES[place] and (s.get('area') or s['key'] in EAST)]
        if not near:       # not on the plan: the directory says which part of the borough it was in
            c = [s for s in c if not s['lines'] and not s.get('area')]
            if len(c) == 1: c[0]['said'] = place
            return c[0] if len(c) == 1 else None
        c = near
        best = min(PLACES[place].index(s.get('area')) for s in c); c = [s for s in c if PLACES[place].index(s.get('area')) == best]
        if len(c) == 2 and place == 'STRATFORD' and text: c = [min(c, key=lambda s: s['z']) if re.search('New ?town|Waddington', text) else max(c, key=lambda s: s['z'])]
        return c[0] if len(c) == 1 else None
    says = collections.defaultdict(set)
    for r in rows('kellys_suburban_north_1896_p2'):
        if r['kind'] != 'entry': continue
        who = r['name'].split()
        for no, st in FULL.findall(r['address'] + ' ' + r['locality']) if who else []: says[(who[0].lower().strip(',.'), no.upper())].add(spelt(st))
    runs, last, text, jump = [], None, '', None
    for r in rows('kellys_suburban_north_1896_p1'):
        if r['place'] not in PLACES or r['kind'] not in ('entry', 'cross_street', 'street_heading'): continue
        if r['place'] == 'SILVERTOWN':
            m = re.search(r"^(.*?)[ ,]*(?:(\d+[A-Za-z]?)(?: & \d+)?,? )?([A-Z][A-Za-z'’]+(?: [A-Z][a-z]+)* (?:street|road|st|rd|terrace))\b\.?$", (r['trade'] + ' ' + r['address']).strip()) if r['kind'] == 'entry' else None
            m = m or (re.search(r"^(.*?)[ ,]*(?:(\d+[A-Za-z]?),? )?([A-Z][A-Za-z'’]+(?: [A-Z][a-z]+)* (?:street|road|st|rd))\b\.?$", r['name']) if r['kind'] == 'entry' else None)
            s = m and find(m[3], 'SILVERTOWN')
            if s:
                name, job = (r['name'], m[1]) if r['trade'] else (m[1], '')
                j = re.match(r"^((?:[A-Z][\w'’.&()]*,? ?)+?) ((?:[a-z].*))$", name)
                if j: name, job = j[1], (j[2] + ' ' + job).strip()
                runs.append((s, 'SILVERTOWN', [{**r, 'house_no': m[2] or '', 'name': name, 'trade': job, 'address': ''}], r['street']))
            continue
        if r['kind'] == 'street_heading': last, text = None, r['entry_text']
        if r['kind'] != 'entry': continue
        # A heading read as a shop: "Broadway, High street", then the shops of the Broadway.
        if jump and jump[0] != (r['place'], r['street']): jump = None
        if not r['house_no'].strip() and re.match(r"(Broadway|Portway|(The )?Grove|[A-Z][a-z']+( [A-Z][a-z]+)? (road|street|lane|rd|st))$", r['name'].strip()) and re.search(r'\b(street|road|lane|rd|st|la|Cross)\b', r['trade'] + ' ' + r['address']):
            jump = ((r['place'], r['street']), r['name'].strip()); jumps.append((r['place'], r['street'], r['name'], r['trade'] + ' ' + r['address'], r['printed_page'])); continue
        if jump: r = {**r, 'street': jump[1]}
        k = (r['place'], r['street'])
        if k != last or not runs: runs.append((find(r['street'], r['place'], text), r['place'], [], r['street'])); last = k
        runs[-1][2].append(r)
    moved = lost = 0
    for s, place, L, head in runs:
        home = spelt(head) if place != 'SILVERTOWN' else None; tag = []
        for r in L:
            got = says.get((r['name'].split()[0].lower().strip(',.') if r['name'].split() else '', r['house_no'].strip().upper()), set())
            tag.append(None if not got or not home else home if home in got or any(g.startswith(home[:6]) or difflib.SequenceMatcher(None, g, home).ratio() > .8 for g in got) else sorted(got)[0] if len(got) == 1 else None)
        where = [s] * len(L); i = 0
        while i < len(L):      # three in a row, or a tail, that the other half gives to one other street
            if tag[i] and tag[i] != home:
                j, n, end = i, 0, i
                while j < len(L) and tag[j] in (None, tag[i]):
                    if tag[j]: n += 1; end = j
                    j += 1
                if n >= 3 or n == 2 and j == len(L):
                    if j == len(L): end = j - 1
                    to = find(tag[i], place); moved += to is not None; lost += to is None
                    where[i:end + 1] = [to] * (end + 1 - i); i = end + 1; continue
            i += 1
        for r, w in zip(L, where):
            n = r['name'].strip()
            if not w or not n or re.search(r'PILLAR|LETTER BOX|\.{3}|here |^[a-z(]|^\W|COMMERCIAL|PRIVATE RES', n) or len(n) > 64 or re.search(r', [a-z]+.* [A-Z]', n): continue
            note = r['address'].strip(); job = r['trade'] if not note or r['trade'] else note
            m = re.match(r"^([a-z][^A-Z]{4,}) ([A-Z][\w'’]+ (?:Mrs|Miss|[A-Z][a-z]+)\b[^,]*), ([a-z].+)$", job)
            add(w['key'], {'no': r['house_no'].strip(), 'name': person(n), 'trade': trade(m[1] if m else job) if not note or r['trade'] else note}, 'p1', r['printed_page'])
            if m: add(w['key'], {'no': '', 'name': person(m[2]), 'trade': trade(m[3])}, 'p1', r['printed_page'])
    # Firms and shops the street pages miss, most of them works printed without a house number.
    for r in rows('kellys_suburban_north_1896_p2'):
        if r['section'] != 'commercial' or r['kind'] != 'entry' or not r['name'].strip(): continue
        # In some entries the address has run into the trade: "printing ink manfrs. Sugar House la. Stratford".
        at, does = r['address'].replace('Sugar Ha.', 'Sugar House'), r['trade'].strip()
        if not at.strip():
            q = re.match(r"^(.*?[a-z)][.,]?) ((?:\d+[A-Za-z]?,? )?[A-Z][A-Za-z'. ]+)$", does.replace('Sugar Ha.', 'Sugar House'))
            if q: does, at = q[1].strip(' .,'), q[2]
        for m in PLACE.finditer(at):
            place = next((p for q, p in TOWNS if re.match(q, m[3].strip(), re.I)), None); s = place and (find(m[2], place) or PLAIN_NAME.get((spelt(m[2]), place)))
            if not s: continue
            n, job = r['name'].strip(), does
            if n == 'Harrison' and 'horse sla' in r['address']: n, job = 'Harrison, Barber & Co. Limited', 'horse slaughterers'
            if '(' in n and ')' not in n: inside_, n = n.split('(', 1)[1], n.split('(')[0]; job = re.sub(r'^(manager|mgr\.?|sec\.?|man\.?|F\.C\.S\.).*', '', job) or ('works' if re.search('Co\\b|Lim', n) else '')
            job = re.sub(r'\(.*$', '', job).strip(' ,;'); n = n.strip(' ,;'); w = re.split(r'\W', n)[0].lower()
            L = out.get(s['key'], []); no = m[1] or ''
            if not w or len(n) > 60 or not job and not re.search('Co\\b|Lim|School|Club|Church|Office', n): continue
            if any(o['name'].lower().startswith(w[:5]) or no and o['no'] == no for o in L): continue
            out.setdefault(s['key'], []).append({'no': no, 'name': person(n), 'trade': trade(job), 'src': 'p2', 'page': r['printed_page']})
    names = {'STRATFORD': 'Stratford', 'WEST HAM': 'West Ham', 'PLAISTOW': 'Plaistow', 'FOREST GATE': 'Forest Gate', 'UPTON AND UPTON PARK': 'Upton', 'CANNING TOWN': 'Canning Town', 'SILVERTOWN': 'Silvertown'}
    for s in streets:
        if s.get('said'): s['area'] = names[s['said']]
    return runs, moved, lost, find

PILOT = set(); EAST = {'Barking Road', 'Braemar Road', 'Croydon Road', 'King Street, Plaistow', 'Philip Street, Plaistow', 'Union Road, Plaistow', 'Constance Street, Plaistow'}   # printed under Plaistow

def load(streets):
    base = {}; every = streets; streets = [s for s in streets if 'area' not in s]; PILOT.clear(); PILOT.update(s['key'] for s in streets)
    for s in streets:
        if s['key'] in TWINS: continue
        for n in [tidy(s['name'])] + ALIAS.get(s['name'], []): base[n] = s['key']
    base.update({'sabbarton street': 'Sabberton Street', 'morecambe street': 'Morecombe Street', 'lansdown road': 'Lansdowne Road', 'st lukes square': "St Luke's Square", 'st johns road': "St John's Road"})
    known = {s['key'] for s in every}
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
    load.report = beyond(every, out, add); neat(out)
    for k in out: out[k].sort(key=lambda r: (number(r['no']), r['no'], r['name']))
    return out

if __name__ == '__main__':
    import street_register, random, collections
    S, _ = street_register.load(); T = load(S)
    print(len(T), 'streets', sum(map(len, T.values())), 'entries;', collections.Counter(r['src'] for v in T.values() for r in v))
    print(sorted(((k, len(v)) for k, v in T.items()), key=lambda x: -x[1]))
    for k in ('Bidder Street', 'Hermit Road', 'Edward Street', 'Alice Street'): print('##', k); [print('  ', r['no'], '|', r['name'], '|', r['trade'], '|', r['src']) for r in T.get(k, [])[:60]]
    random.seed(4); print('## sample'); [print('  ', k, r) for k, r in random.sample([(k, r) for k, v in T.items() for r in v], 45)]
