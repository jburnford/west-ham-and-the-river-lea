"""Compare every street figure with Wellcome's own, separate machine reading of the same reports.
Writes data/streets/checked.json: {year: {street key: "agree" | [other reading]}}. Text in .perf/wtext/<b number>.txt."""
import json, re, sys
from collections import Counter
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent)); import street_register
ROOT = Path(__file__).resolve().parent.parent
N = r"(\d{1,3}|[-—–―_.]+|I|l|i)"
def n(t): return 1 if t in ('I', 'l', 'i') else int(t) if t.isdigit() else 0
S, _ = street_register.load(True); tally = Counter(); out = {}; show = []
texts = {}
for s in S:
    for y, rs in s['years'].items():
        r = rs[0]; b = r['source'].split('_')[-1]; f = ROOT / f'.perf/wtext/{b}.txt'
        if not f.exists(): tally['no second reading held'] += 1; continue
        t = texts.setdefault(b, f.read_text())
        base = re.split(r'[,(]', r['street'])[0].strip(); nm = re.escape(base).replace("'", "['’]?") + r"(?:,? ?\(?[A-Z][\w. ]{0,18}?\)?)?"
        if y == 1896 or y == 1897: rx = rf"{nm}[ .…]* {N} {N}(?= )"; want = (r['infectious'] or 0, r['other'] or 0); pick = lambda m: (n(m[1]), n(m[2]))
        elif y <= 1902: rx = rf"(?<![\d]){N} {nm}[ .…]* {N} {N}(?= )"; want = (r['houses'] or 0, r['infectious'] or 0, r['other'] or 0); pick = lambda m: (n(m[1]), n(m[2]), n(m[3]))
        elif y <= 1908: rx = rf"(?<![\d]){N} {N} {N} {nm}"; want = (r['houses'] or 0, r['infectious'] or 0, r['other'] or 0); pick = lambda m: (n(m[1]), n(m[2]), n(m[3]))
        else: rx = rf"(?<![\d]){N} {N} {N} {N} {nm}"; want = (r['houses'] or 0, r['infectious'] or 0, r['other'] or 0, r.get('infants') or 0); pick = lambda m: tuple(n(m[i]) for i in range(1, 5))
        rx = re.compile(rx); spots = [m.start() for m in re.finditer(re.escape(base).replace("'", "['’]?"), t)]   # look only where the name stands
        got = list({m.start(): pick(m) for i in spots for m in rx.finditer(t, max(0, i - 40), i + len(base) + 70)}.values())
        if not got: tally['line not found in the second reading'] += 1; continue
        if want in got: tally['agree'] += 1; out.setdefault(y, {})[s['key']] = 'agree'
        else: tally['differ'] += 1; out.setdefault(y, {})[s['key']] = got; show.append((y, s['key'], want, got[:3]))
print(dict(tally)); print(Counter(y for y, *_ in show))
for x in show: print(*x)
(ROOT / 'data/streets/checked.json').write_text(json.dumps(out, indent=0))
