"""Read the street-by-street tables in the West Ham Medical Officer of Health reports into data/streets/tables.json.

Each row: report year, street as printed, houses, deaths (infectious, other, under one), houses inspected, PDF page.
Nothing is corrected here; build_street_pages.py joins the spellings."""
import html, json, re
from collections import Counter
from pathlib import Path

R = Path('/home/jic823/west-ham-deep-dives/resources')
OUT = Path(__file__).resolve().parent.parent / 'data/streets/tables.json'
# folder -> year the figures cover
EARLY = {'1897_b19971199': 1896, '1898_b19971205': 1897, '1900_b18223059': 1899, '1901_b19971217': 1900, '1904_b19971229': 1903,
         '1905_b19971230': 1904, '1906_b30438160': 1905, '1907_b19971254': 1906, '1908_b19971266': 1907, '1909_b30438147': 1908,
         '1910_b1997128x': 1909, '1911_b19971291': 1910, '1914_b19971308': 1913, '1915_b1997131x': 1914}
LATE = [1898, 1901, 1911, 1912]
DASH = {'', '—', '-', '–', '...', '…', '―', '——', '. .', '..'}

def clean(t):
    t = re.sub(r'<br\s*/?>', ' ', t)
    t = re.sub(r'<(?!/?b>)[^>]+>', '', t)
    return re.sub(r'\s+', ' ', html.unescape(t)).strip()
def plain(t): return re.sub(r'</?b>|\*\*', '', t).strip()
def num(t):
    t = plain(t).strip(' .[]')
    if t in DASH or not t: return None
    return int(t) if re.fullmatch(r'\d{1,3}', t) else 'x'
def name(t):
    t = plain(t).replace('*', '')
    t = re.sub(r'[\s.…,„"]*(\.{2,}|…)[\s.…]*$', '', t)
    return re.sub(r'[\s.,„—–-]+$', '', re.sub(r'\s+', ' ', t)).strip()

def roles(cells):
    out = []
    for c in cells:
        c = plain(c).lower()
        out.append('houses' if 'approximate' in c or 'no. of houses' in c else 'infectious' if 'zymotic' in c or 'infectious' in c else 'other' if 'other cause' in c
                   else 'infants' if 'under one' in c else 'street' if 'name of street' in c or c == 'street' else 'inspected' if 'inspected' in c else '')
    return out

def rows_html(text):
    """(page, cells, is_head) for every table row, with the page marker the transcription prints."""
    page = 0
    for m in re.finditer(r'^(\d{1,3})-{20,}\s*$|<tr[^>]*>(.*?)</tr>', text, re.S | re.M):
        if m[1]: page = int(m[1]) + 1; continue
        cells = re.findall(r'<t([hd])[^>]*>(.*?)</t[hd]>', m[2], re.S)
        yield page, [clean(c) for _, c in cells], all(k == 'h' for k, _ in cells) and bool(cells)

def rows_md(text):
    page = 0
    for line in text.split('\n'):
        m = re.match(r'## Scan (\d+)', line)
        if m: page = int(m[1]); continue
        if line.startswith('|'):
            cells = [re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', c.strip()) for c in line.strip().strip('|').split('|')]
            yield page, cells, 'NAME OF STREET' in line.upper()

def read(year, rows):
    default = ['houses', 'street', 'infectious', 'other'] if year <= 1902 else \
              ['houses', 'infectious', 'other', 'street', 'inspected'] if year <= 1908 else \
              ['houses', 'infectious', 'other', 'infants', 'street', 'inspected']
    if year <= 1897: default = ['street', 'infectious', 'other']
    want = [k for k in default if k not in ('street', 'inspected')]
    out, bad = [], []
    for page, cells, head in rows:
        if head or len(cells) < len(default) - 1: continue
        if year <= 1902:
            if len(cells) != len(default): continue
            r = dict(zip(default, cells))
        else:
            # The reader of the scans often adds a column holding only the printed dots: step over those.
            at = next((i for i, c in enumerate(cells) if re.match(r"[A-Z'‘’][A-Za-z.'’]", plain(c))), None)
            if at is None or at < len(want): continue
            stats = cells[:at]
            if len(stats) > len(want): stats = [c for c in stats if plain(c) not in ('...', '…', '. .', '..', '')]
            if len(stats) != len(want): bad.append((page, cells)); continue
            r = dict(zip(want, stats)); r['street'] = cells[at]
            if 'inspected' in default: r['inspected'] = ' '.join(c for c in cells[at + 1:] if not re.fullmatch(r'[\s.…]*', plain(c)))
        n = name(r['street'])
        if not re.match(r"^[A-Z'‘’]", n) or re.search(r'\d', n) or len(n) > 60: continue
        nums = {k: num(r[k]) for k in want}
        if 'x' in nums.values(): bad.append((page, cells)); continue
        out.append({'page': page, 'street': n, **nums, **({'inspected': r['inspected']} if 'inspected' in r else {})})
    return out, bad

# The street table is one alphabetical run on neighbouring pages; keep only that run.
def run(rows):
    pages = Counter(r['page'] for r in rows); keep = set()
    best = []
    cur = []
    for p in sorted(p for p, n in pages.items() if n >= 8):
        if cur and p - cur[-1] > 4: best = max(best, cur, key=lambda c: sum(pages[q] for q in c)); cur = []
        cur.append(p)
    best = max(best, cur, key=lambda c: sum(pages[q] for q in c))
    return [r for r in rows if best and best[0] - 1 <= r['page'] <= best[-1] + 1], best

if __name__ == '__main__':
    data = {}
    jobs = [(y, f, R / f'Chandra_OCR/{f}/{f}.md', rows_html) for f, y in EARLY.items()] + \
           [(y, f'Annual_Report_MOH_{y}', R / f'primary-archives/Annual_Report_MOH_{y}/Annual_Report_MOH_{y}_FULL.md', rows_md) for y in LATE]
    for y, folder, path, reader in sorted(jobs):
        rows, bad = read(y, reader(path.read_text()))
        rows, pages = run(rows)
        data[y] = {'source': folder, 'rows': rows}
        letters = Counter(r['street'][0] for r in rows)
        print(y, folder, 'rows', len(rows), 'pages', pages[:1], pages[-1:], 'unread', len([b for b in bad if pages and pages[0] <= b[0] <= pages[-1]]),
              'infectious', sum(r['infectious'] or 0 for r in rows), 'other', sum(r['other'] or 0 for r in rows), ''.join(sorted(letters)))
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=0))
