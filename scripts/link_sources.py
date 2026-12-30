#!/usr/bin/env python3
"""Give the story sources that can be found online their links, wherever the story itself leaves one out.

    python3 scripts/link_sources.py          fill in the missing links in docs/goods/*.json
    python3 scripts/link_sources.py --check  fail if one is missing

Run it after writing a story again. It never changes a link that is already there. A source with no rule here has no online
copy that we have found yet, or its citation covers several documents.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CARDS = json.loads((ROOT / 'docs/world/cards.json').read_text())['sources']

# The West Ham health reports in the Wellcome Collection. The reports for 1898, 1901, 1911, 1912, 1920 and 1921 are not placed yet.
REPORT = {
    1893: 'dux97urx', 1895: 'mx25pvqp', 1896: 'jqcyrt2x', 1897: 'ez88m9tj', 1899: 'sgsuwgac', 1900: 'zhtpjhx4', 1903: 'snd7shet',
    1904: 'skfbu7cg', 1905: 'b5tqpyab', 1906: 'qjth288h', 1907: 'hr4b43cd', 1908: 'hyxycft3', 1909: 'zk6j3qy2', 1910: 'bvf7jcfh',
    1913: 'x7mz855p', 1914: 'kf726bbm', 1918: 'ck449gxq', 1923: 'bf2zt5ng', 1924: 'saxjv88n',
}  # fmt: skip
MONTHS = 'January February March April May June July August September October November December'.split()
ECONOMIST = [(1843, 1869), (1870, 1889), (1890, 1907), (1908, 1925)]
FIXED = [
    (r'Howarth and Mona Wilson, West Ham', 'https://archive.org/details/westhamstudyinso00oute'),
    (r'Crory, East London Industries', 'https://archive.org/details/eastlondonindus00crorgoog'),
    (r'Victoria County History of Essex, vol\. 6 \(1973\), pp\. 76 to 89', 'https://www.british-history.ac.uk/vch/essex/vol6/pp76-89'),
    (r'Morley.*Londoners over the Border', 'http://www.djo.org.uk/household-words/volume-xvi/page-241.html'),
    (r'^Jim Clifford, West Ham and the River Lea', 'https://www.ubcpress.ca/west-ham-and-the-river-lea'),
    (r'British ghost acres and environmental changes', 'https://doi.org/10.1016/j.jhg.2022.05.002'),
    (r'London timber consumption and its hinterland', 'https://doi.org/10.1515/9783112258149-008'),
    (r'(quoted in|figures in) Clifford \(2021\)', 'https://doi.org/10.3197/096734019X15463432086982'),
    (r'Goad insurance plan, July 1893, sheet F2 ', CARDS['goad-f2'][1]),
    (r'Goad insurance plan, July 1893, sheet F3 ', CARDS['goad-f3'][1]),
    (r'Goad insurance plan, May 1900, sheet G36 ', CARDS['goad-g36-1'][1]),
]


def link(citation):
    if 'Medical Officer of Health' in citation:
        years = re.findall(r'(?:for|Report for) (\d{4})\b(?! (?:to|and) \d{4})', citation)
        return f'https://wellcomecollection.org/works/{REPORT[int(years[0])]}' if len(years) == 1 and int(years[0]) in REPORT else None
    if 'The Economist, ' in citation:  # Jim Clifford's edition, a page to each issue; the first issue where two are cited
        m = re.search(r'(\d{1,2}) (%s)(?: and \d{1,2} \w+)? (1[89]\d\d)' % '|'.join(MONTHS), citation)
        day, month, year = int(m[1]), MONTHS.index(m[2]) + 1, int(m[3])
        a, b = next((a, b) for a, b in ECONOMIST if a <= year <= b)
        return f'https://jimclifford.ca/the_economist_{a}_{b}/issues/{year}-{month:02}-{day:02}.html'
    return next((url for rule, url in FIXED if re.search(rule, citation)), None)


missing = []
for path in sorted((ROOT / 'docs/goods').glob('*.json')):
    text = path.read_text()
    story = json.loads(text)
    if not story.get('stops'):
        continue
    new = text
    for key, source in story['sources'].items():
        url = None if source.get('url') else link(source['citation'])
        if not url:
            continue
        missing.append((path.stem, key, url))
        quoted = json.dumps(source['citation'], ensure_ascii=False)
        assert new.count(f'"citation": {quoted}') == 1, (path.name, key)
        spot = re.search(r'\n?[ ]*$', new[: new.index(f'"citation": {quoted}')])[0]
        new = new.replace(f'"citation": {quoted}', f'"citation": {quoted},{spot or " "}"url": {json.dumps(url)}')
    if new != text and '--check' not in sys.argv:
        again = json.loads(new)
        for s in again['sources'].values():
            assert s.get('citation')
        path.write_text(new)
for m in missing:
    print(*m)
print(len(missing), 'links missing' if '--check' in sys.argv else 'links added')
if '--check' in sys.argv and missing:
    sys.exit(1)
