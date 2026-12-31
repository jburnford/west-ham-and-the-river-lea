"""Copy the printed entry of each works out of the 1895 and 1896 directories.

Reads data/maps/factory-directories.txt and the local machine reading of the directories, which stays out of the
repository. Writes data/maps/factory-directories.json: the entries, with volume and page, for build_factory_records.py."""
import csv, json, re
from pathlib import Path
ROOT, SRC = Path(__file__).resolve().parents[1], Path.home() / 'oe_sources/london_directories'
csv.field_size_limit(10**9)
# volume: file, difference between the page of the scan and the printed page (the machine misreads some printed numbers)
VOLUMES = {'po-commercial': ('parsed/po_london_1895_commercial.tsv', 756), 'po-streets': ('parsed/po_london_1895_street.tsv', 153),
           'kelly-streets': ('parsed_kelly_draft/kellys_suburban_north_1896_p1.tsv', -27), 'kelly-names': ('parsed_kelly_draft/kellys_suburban_north_1896_p2.tsv', 508)}
# Trade headings as printed, set right where the machine lost a line. None: a heading that is not this firm's.
HEADS = {'Chemists—Manufacturing': 'Chemists, manufacturing', 'Chemists—Analytical': 'Chemists, analytical', 'SALE & MANUFACTURING': 'Confectioners, wholesale and manufacturing', 'ING MILLS': 'Saw mills', 'MANUFACTURERS': None, 'DEALERS': None, 'BUILDERS': 'Builders', 'PHONOGRAPH COMPANY': None, 'JOINERS—MANUFACTURING': 'Joiners, manufacturing',
         'JAM MAKERS—WHOLESALE': 'Jam makers, wholesale', 'FLINTS—DEALERS IN': 'Flint dealers', 'Engineers—Electric': 'Engineers, electric', 'CAUSTIC SODA & CAUSTIC LIQUOR': 'Caustic soda manufacturers'}
SHORT = {'MANUFACTRS': 'manufacturers', 'MANUFRS': 'manufacturers', 'MANUFERS': 'manufacturers', 'MANFRS': 'manufacturers', 'MNFRS': 'manufacturers', 'MANUFR': 'manufacturers', 'MERCHNTS': 'merchants', 'MERS': 'merchants', 'MANUFACTRS.': 'manufacturers', 'COLOR': 'colour'}
def trade(h):
    h = re.sub(r'\s+', ' ', h).strip(' .')
    for k, v in HEADS.items():
        if h.startswith(k) and (h == k or len(k) > 14): return v
    return ' '.join(SHORT.get(w, w.lower()) for w in h.split()).capitalize()
SLIPS = {'whitig': 'whiting', 'f reign': 'foreign', 'Ceyla mills': 'Ceylon mills', 'StrtfdE': 'Strtfd E', 'Stratfde': 'Stratfd E'}
def tidy(t):  # telegraph and telephone addresses are left out, and lines of the next entry that ran on
    t = re.split(r'(?i)[.,;]? telegraphic addresses|\.? Telegrams,|\. Telephone No', t)[0]
    t = re.sub(r'\s*—?\s*\(?\s*\bT\.? ?A\b\.?[^"“;)]{0,14}["“][^"”]*["”]?(?:; to City offices?, "[^"]*"?)?;?\s*(?:T\.? ?N\b[\d ,.]*)?\)?', lambda m: '; ' if t[m.end():].lstrip()[:1].isupper() and t[m.end():m.end() + 1] != ';' else ' ', t)
    t = re.sub(r'\s*[(;]?\s*\bT\.? ?N\b\.?[\d ,]*\)?', ' ', t)
    t = re.sub(r'\s+', ' ', re.sub(r'\s+([;,)])', r'\1', t)).strip(' "*—;,(')
    for k, v in SLIPS.items(): t = t.replace(k, v)
    return re.sub(r'(?i)\be ?c$', 'E C', re.sub(r' e$', ' E', t))
RAN_ON = {('513', 'kelly-streets'): ' Berk F.W.', ('876', 'po-commercial'): ' & at N', ('791', 'po-commercial'): '—T A', ('9010', 'po-streets'): ' Ernest', ('burt-boulton', 'po-commercial'): '; Cardiff',
          ('947', 'kelly-streets'): None, ('964', 'kelly-streets'): None, ('orchard-graving-dock', 'po-streets'): None, ('poplar-gas-works', 'po-streets'): None}  # None: the wrong address
works, group = {}, None
for line in (ROOT / 'data/maps/factory-directories.txt').read_text().splitlines():
    if line.startswith('['): group = line.strip('[]')
    elif line and line[0] != '#':
        c, fit, pattern = line.split(' | ')
        works[c] = {'group': group, 'fit': fit, 'find': re.compile(pattern, re.I), 'entries': [], 'trades': []}
for volume, (name, shift) in VOLUMES.items():
    with open(SRC / name) as f:
        for r in csv.DictReader(f, delimiter='\t'):
            text = re.sub(r'\s+', ' ', r['entry_text']).strip(' "*')
            if len(text) < 6 or (r.get('street') or '').startswith('King William'): continue
            for c, w in works.items():
                if not w['find'].search(text): continue
                if volume == 'kelly-names' and r['heading']:
                    h = trade(r['heading'])
                    if h and h not in w['trades'] and not (h == 'Builders' and c != '565'): w['trades'].append(h)
                elif (c, volume) in RAN_ON and RAN_ON[c, volume] is None: continue
                elif len([x for x in w['entries'] if x['volume'] == volume]) < 2:
                    w['entries'].append({'volume': volume, 'page': int(r['pdf_page']) + shift, 'text': tidy(text.split(RAN_ON.get((c, volume)) or '\n')[0])} | ({'street': r['street']} if volume == 'po-streets' else {}))
for w in works.values():
    del w['find']
    w['entries'] = [x for i, x in enumerate(w['entries']) if x not in w['entries'][:i]]
    kinds = {x['volume'] for x in w['entries']}
    if {'po-commercial', 'kelly-names'} <= kinds or 'kelly-streets' in kinds: w['entries'] = [x for x in w['entries'] if x['volume'] != 'po-streets']
(ROOT / 'data/maps/factory-directories.json').write_text(json.dumps(works, ensure_ascii=False, indent=1) + '\n')
print(len(works), 'works;', sum(len(w['entries']) for w in works.values()), 'entries; none for', [c for c, w in works.items() if not w['entries']])
