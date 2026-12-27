"""Put the facts found by the corpus search on their streets. Reads ~/west-ham-deep-dives/resources/corpus-search/reading/*.json,
writes data/streets/finds.json {street key: [{date, says, source, page}]} and lists what could not be placed."""
import json, re, sys
from collections import Counter, defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent)); import street_register
from street_register import ALIAS, tidy
ROOT = Path(__file__).resolve().parent.parent; READ = Path('/home/jic823/west-ham-deep-dives/resources/corpus-search/reading')
S, _ = street_register.load(True); by = defaultdict(list)
for s in S:
    for n in {tidy(s['name']).replace("'", '')} | {a.replace("'", '') for a in ALIAS.get(s['name'], [])}: by[n].append(s)
OK = {'Canning Town': ('Canning Town', None), 'Tidal Basin': ('Canning Town', None), 'Hallsville': (None,), 'Stratford New Town': ('Stratford',), 'West Ham': ('West Ham', 'Stratford', 'Upton', 'Plaistow')}
EDITS = json.loads((ROOT / 'data/streets/find-edits.json').read_text()) if (ROOT / 'data/streets/find-edits.json').exists() else {}
FINES_OK = {'health-early-1:42'}   # a crowd of tenants, and nobody who could be named
def load():
    out = []
    for f in sorted(READ.glob('*.json')):
        for i, r in enumerate(json.loads(f.read_text())): out.append({**r, 'id': f'{f.stem}:{i}', **EDITS.get(f'{f.stem}:{i}', {})})
    return out
def place(name, r):
    n = tidy(name.replace('’', "'")).replace("'", ''); c = by.get(n, [])
    if len(c) > 1 and r.get('district'):
        a = OK.get(r['district'], (r['district'],)); c = [s for s in c if s.get('area') in a] or []
    return c
if __name__ == '__main__':
    lost, out, shown = [], defaultdict(list), Counter()
    for r in load():
        if r.get('drop') or r['score'] < 3: continue
        if re.search(r'\bfined?\b|\bsummon', r['says']) and not re.search('Company|charity', r['says']) and r['id'] not in FINES_OK: print('check', r['id'], r['says']); continue
        for n in r['streets']:
            c = [s for s in S if s['key'] == n.removesuffix(' @')] if '@' in n else place(n, r)
            if len(c) == 1: out[c[0]['key']].append({k: r[k] for k in ('id', 'date', 'says', 'source', 'page', 'score')}); shown[r['id']] += 1
            else: lost.append((r['id'], n, r.get('district'), [s['key'] for s in c] or [s['key'] for s in by.get(tidy(n), [])]))
    (ROOT / 'data/streets/finds.json').write_text(json.dumps(dict(sorted(out.items())), indent=0, ensure_ascii=False) + '\n')
    print(len(shown), 'facts on', len(out), 'streets;', len(lost), 'not placed')
    if '-v' in sys.argv:
        for x in lost: print(*x)
