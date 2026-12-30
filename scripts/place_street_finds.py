"""Put the facts found by the corpus search on their streets. Reads ~/west-ham-deep-dives/resources/corpus-search/reading/*.json and vch/vch-N.json,
writes data/streets/finds.json {street key: [{date, says, source, page}]} and lists what could not be placed."""
import json, re, sys
from collections import Counter, defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent)); import street_register
from street_register import ALIAS, OTHER, tidy
ROOT = Path(__file__).resolve().parent.parent; READ = Path('/home/jic823/west-ham-deep-dives/resources/corpus-search/reading')
S, _ = street_register.load(True); by = defaultdict(list)
for s in S:
    for n in {tidy(s['name']).replace("'", '')} | {a.replace("'", '') for a in ALIAS.get(s['name'], [])}: by[n].append(s)
OK = {'Canning Town': ('Canning Town', None), 'Tidal Basin': ('Canning Town', None), 'Hallsville': (None,), 'Stratford New Town': ('Stratford',), 'Custom House': ('Canning Town', 'Custom House', None), 'Victoria Docks': ('Canning Town', 'Custom House', None), 'West Ham': ('West Ham', 'Stratford', 'Upton', 'Plaistow')}
EDITS = json.loads((ROOT / 'data/streets/find-edits.json').read_text()) if (ROOT / 'data/streets/find-edits.json').exists() else {}
FINES_OK = {'health-early-1:42', 'notes-1:42'}   # a crowd of tenants, and the council itself
def load():
    out = []
    for f in sorted(READ.glob('*.json')) + sorted((READ.parent / 'vch').glob('vch-[0-9].json')):
        for i, r in enumerate(json.loads(f.read_text().replace('footbridge collapsed at the launch of', 'footbridge collapsed in the wave from the launch of'))): out.append({**r, 'id': f'{f.stem}:{i}', **EDITS.get(f'{f.stem}:{i}', {})})
    return out
# Names that the sources use for a street we know by another, or that two streets share: (name, district or '') to key.
KNOWN = {(old, ''): k for k, L in OTHER.items() for _, names in L for old in names.split(' or ' if ' or ' in names else ' and ') if old not in ('Abbey Lane', 'New Road', 'Gipsy Lane', 'Oxford Road')}
KNOWN |= {(n, ''): "Prince Regent's Lane @ ch" for n in ('Prince Regent Lane', "Prince Regent's Lane", 'Regent Lane', 'Regents Lane')}
KNOWN |= {('The Broadway', 'Stratford'): 'Broadway @ s', ('The Broadway', 'Plaistow'): 'Broadway @ p', ('Oxford Road', 'Stratford'): 'Tenby Road @ s', ('Francis Street', 'Maryland Point'): 'Francis Street @ s', ('Queen Street', 'Stratford New Town'): 'Queen Street @ s', ('Queen Street', 'Stratford'): 'Queen Street @ s',
          ('William Street', 'Stratford'): 'William Street @ s', ('Edward Street', 'Canning Town'): 'Edward Street', ("Queen's Road", 'Upton Park'): "Queen's Road @ p", ('Victoria Road', 'Upton'): 'Victoria Road @ fg', ('Napier Road', 'West Ham'): 'Napier Road @ p', ('Cedar Road', 'Stratford'): 'Cedars Road @ wh',
          ('Eve Street', 'West Ham'): 'Eve Road @ wh', ('Ford Park Road', 'Canning Town'): "Ford's Park Road", ('Crows Road', ''): "Crow's Road @ unplaced", ('Pinnocks Place', ''): "Pinnock's Place @ unplaced", ('Oxford Road', ''): 'Tenby Road @ s', ('Ilford Road', ''): 'Romford Road @ fg', ('Butchers Road', ''): 'Butchers Hedge Lane @ ch'}
SKIP = {'New Road', 'Pursey Lane', 'Brewers Lane', 'Silvertown By-Pass'}      # named beside the street that has the fact
def place(name, r):
    d = r.get('district') or ''; k = KNOWN.get((name.replace('St. ', 'St '), d)) or KNOWN.get((name.replace('St. ', 'St '), ''))
    if k: return [s for s in S if s['key'] == k]
    n = tidy(name.replace('’', "'")).replace("'", ''); c = by.get(n, [])
    if len(c) > 1 and d:
        a = OK.get(d, (d,)); c = [s for s in c if s.get('area') == d] or [s for s in c if s.get('area') in a]
    return c
if __name__ == '__main__':
    lost, out, shown = [], defaultdict(list), Counter()
    for r in load():
        if r.get('drop') or r['score'] < (2 if 'kind' in r else 3): continue
        if re.search(r'\bfined?\b|\bsummon', r['says']) and not re.search('Company|charity', r['says']) and 'kind' not in r and r['id'] not in FINES_OK: print('check', r['id'], r['says']); continue
        for n in r['streets']:
            c = [s for s in S if s['key'] == n.removesuffix(' @')] if '@' in n else place(n, r)
            if n in SKIP and 'kind' in r: continue
            if len(c) == 1 and any(f['id'] == r['id'] for f in out[c[0]['key']]): continue
            if len(c) == 1: out[c[0]['key']].append({k: r[k] for k in ('id', 'date', 'says', 'source', 'page', 'score', 'kind') if k in r}); shown[r['id']] += 1
            else: lost.append((r['id'], n, r.get('district'), [s['key'] for s in c] or [s['key'] for s in by.get(tidy(n), [])]))
    (ROOT / 'data/streets/finds.json').write_text(json.dumps(dict(sorted(out.items())), indent=0, ensure_ascii=False) + '\n')
    print(len(shown), 'facts on', len(out), 'streets;', len(lost), 'not placed')
    if '-v' in sys.argv:
        for x in lost: print(*x)
