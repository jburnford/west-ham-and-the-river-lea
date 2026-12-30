"""Figures and outline for the goods map (docs/goods/).

    python3 scripts/build_goods_series.py [path to uk_trade_db]
Reads Jim Clifford's British Imports Database extract (reference/gold_eandh.csv) and scripts/cust4_tallow.csv, and writes docs/goods/tallow.json and
docs/goods/land.json. Three known faults are handled here and nowhere else: 1898, where a digit was dropped for Argentina
(uk_trade_db/reports/soap_article_recheck.md), 1900, where two digits were misread, and 1854, which has no complete return and is left as a gap."""
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

DB = Path(sys.argv[1] if sys.argv[1:] else Path.home() / 'uk_trade_db') / 'reference'
OUT = Path(__file__).resolve().parents[1] / 'docs' / 'goods'
AUSTRALASIA = ('austral', 'new south wales', 'victoria', 'queensland', 'tasmania', 'new zealand')
PLATE = ('argentin', 'buenos', 'uruguay', 'reo de la')


# Russia and all imports, long tons, from the article's own workbook (BritishImportsDatabase_EandH.xls, sheet
# "Tallow 1800-1866"), which took them from Commons papers 1825 (009633), pp. 2-5, and 1828 (011166), p. 10.
# No other place is named. The workbook gives the last two as 1827 and 1828, but the paper was printed in 1828, and the
# customs ledgers for 1826 and 1827 have exactly the same tons from places other than Russia (437 and 634).
EARLY = {1802: (25794, 27716), 1804: (25086, 26241), 1806: (23170, 26202), 1808: (4263, 6708), 1810: (17812, 23585),
         1812: (13867, 15217), 1814: (27066, 29383), 1816: (18403, 19120), 1819: (27990, 29084), 1820: (38251, 40139),
         1822: (38069, 38917), 1824: (32672, 33066), 1826: (42811, 43248), 1827: (61761, 62395)}


def region(name):
    n = name.lower()
    if n.startswith('russia'):
        return 'Russia'
    if n == 'prussia':
        return 'Prussia'
    if any(k in n for k in AUSTRALASIA):
        return 'Australasia'
    if n.startswith('united states') and 'colombia' not in n:
        return 'United States'
    if any(k in n for k in PLATE):
        return 'River Plate'
    return 'Elsewhere'


def tallow():
    places, totals = defaultdict(dict), defaultdict(list)
    for r in csv.DictReader((DB / 'gold_eandh.csv').open()):
        if not r['commodity'].startswith('Tallow'):
            continue
        year, tons = int(r['year']), float(r['quantity'] or 0) / 20
        if r['is_world'] == '1':
            totals[year].append(tons)
        else:
            places[year][r['country_raw'].strip()] = tons
    places[1898]['Argentine Republic'] = 164037 / 20
    totals[1898] = [2021941 / 20]
    # 1900: two misread digits. With these the foreign entries make the printed subtotal, 928,413 cwt, and all the entries
    # the printed total (Trade and Navigation, House of Commons paper 1901 (000857), table 7, p. 244).
    places[1900]['United States of America Atlantic Ports'] = 568923 / 20
    places[1900]['France'] = 55063 / 20
    assert round(sum(places[1900].values()) * 20) == 2177991
    rows, missing = [], []
    for year in sorted(places):
        listed = dict(places[year])
        if 'Russia' in listed:  # the ports are then counted twice
            for port in ('Russia Northern Ports', 'Russia Southern Ports'):
                listed.pop(port, None)
        by = Counter()
        for name, tons in listed.items():
            by[region(name)] += tons
        found = sum(by.values())
        total = min(totals[year], key=lambda t: abs(t - found)) if totals[year] else None
        if not total or abs(found - total) / total > 0.035:
            missing.append(year)
            continue
        rows.append({'year': year, 'total': round(total), 'by_origin': {k: round(v) for k, v in sorted(by.items())}})
    assert missing == [1854], missing
    # The customs ledgers (The National Archives, CUST 4), from a transcription: scripts/cust4_tallow.csv. They fill years
    # the papers leave out, and name the other places in years where the papers give only Russia. To 1825, Great Britain.
    ledger = defaultdict(dict)
    for r in csv.DictReader((Path(__file__).parent / 'cust4_tallow.csv').open()):
        ledger[int(r['year'])][r['origin']] = int(r['long_tons'])
    for year, (russia, total) in EARLY.items():
        by = {'Elsewhere': total - russia, 'Russia': russia}
        if year in ledger:
            by = {**ledger.pop(year), 'Russia': russia}
            assert abs(sum(by.values()) - total) < 50, year
        rows.append({'year': year, 'total': total, 'by_origin': by})
    assert not set(ledger) & {r['year'] for r in rows}
    for year, by in ledger.items():
        rows.append({'year': year, 'total': sum(by.values()), 'by_origin': by, 'source': 'CUST 4'})
    rows.sort(key=lambda r: r['year'])
    return {
        'goods': 'Tallow',
        'unit': 'long tons',
        'measure': 'tons',
        'reporting_place': 'United Kingdom',
        'source': 'British Imports Database (Jim Clifford), from the printed returns; and the customs ledgers, CUST 4',
        'notes': ['1898 and 1900 corrected', '1858: the places add up to 530 tons more than the printed total', '1854 incomplete, left out', 'From 1871 the heading is Tallow and Stearine'],
        'rows': rows,
    }


W, H, WEST, NORTH = 960, 440, -128, 72


def xy(lon, lat):
    return round((lon - WEST) * W / 308), round((NORTH - lat) * H / 128)


def land():
    path = ''
    for f in json.loads((DB / 'ne_110m_land.geojson').read_text())['features']:
        g = f['geometry']
        for poly in [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']:
            ring = []
            for lon, lat, *_ in poly[0]:
                p = xy(lon, lat)
                if not ring or p != ring[-1]:
                    ring.append(p)
            if len(ring) > 3 and min(y for _, y in ring) < H:
                path += 'M' + 'L'.join(f'{x} {y}' for x, y in ring) + 'Z'
    return {'width': W, 'height': H, 'west': WEST, 'north': NORTH, 'lon': 308, 'lat': 128,
            'credit': 'Natural Earth, public domain', 'path': path}


OUT.mkdir(exist_ok=True)
for name, data in (('tallow', tallow()), ('land', land())):
    file = OUT / f'{name}.json'
    file.write_text(json.dumps(data, separators=(',', ':')) + '\n')
    print(file.name, file.stat().st_size // 1024, 'KB')
