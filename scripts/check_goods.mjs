// The goods stories (docs/goods/*.json): every reference resolves, every claim says how it is known, and the figures
// in the charts match the words beside them.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../docs/goods/', import.meta.url),
  read = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')),
  cards = JSON.parse(readFileSync(new URL('../docs/world/cards.json', import.meta.url), 'utf8')).cards;
const offered = Object.values(cards).flatMap((c) => (c.goods ? [c.goods.id] : []));
for (const id of offered) assert(existsSync(new URL(`${id}.json`, dir)), `a card offers ${id}`);

let stories = 0;
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const story = read(file);
  if (!story.stops) continue;
  stories++;
  assert.equal(`${story.id}.json`, file);
  // An overview belongs to no one works.
  if (!story.overview) assert.equal(cards[story.siteId]?.goods?.id, story.id, 'its works has a card that opens it');
  assert(!/\u2014/.test(JSON.stringify(story)), 'no em dashes');
  assert(existsSync(new URL(`${story.id}/arrival.webp`, dir)));
  const known = (ids, where) => {
    assert(ids.length, `${where} gives a source`);
    for (const s of ids) assert(story.sources[s]?.citation && story.sources[s].checked, `${where}: ${s}`);
  };
  // A chapter is one run of stops: the list of stops is grouped by it.
  const runs = story.stops.map((s) => s.chapter).filter((c, i, all) => c !== all[i - 1]);
  assert.equal(new Set(runs).size, runs.length);
  const ids = story.stops.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of story.stops) {
    assert(/^[a-z-]+$/.test(s.id));
    // A reading list makes no claims of its own; every other stop says how it is known.
    if (s.reading) {
      assert.equal(s, story.stops.at(-1), 'the reading list comes last');
      for (const { title, items } of s.reading)
        for (const b of items) assert(title && b.citation && (!b.free || b.url) && (!b.url || /^https:/.test(b.url)));
    } else {
      assert(s.scope.length && s.scope.every((x) => story.scopes[x]), `${s.id} says what its evidence covers`);
      known(s.sources, s.id);
    }
    assert(s.text.length, `${s.id} has words`);
    assert(s.view.position.length === 3 && s.view.target.length === 3);
    assert(s.chapter, `${s.id} has a chapter`);
    assert([s.plate, s.map, s.chart].filter(Boolean).length < 2, `${s.id} shows one thing at a time`);
    for (const p of [s.picture, s.plate].filter(Boolean)) {
      assert(p.alt && p.caption && p.credit);
      assert(existsSync(new URL(`${story.id}/${p.file}`, dir)), p.file);
    }
    if (s.table) assert(s.table.title && s.table.rows.every((r) => r.length === s.table.head.length), `${s.id} table`);
    if (s.mark) assert(s.mark.text && s.mark.at.length === 3, `${s.id} mark`);
    for (const r of s.compare?.rows || []) assert(r.label && r.value > 0 && (r.to ?? r.value) >= r.value);
    for (const l of s.lines || [])
      assert(
        story.trails?.some((t) => t.id === l),
        l
      );
    for (const d of s.doors || [])
      assert(d.label && read(`${d.story}.json`).stops.some((x) => x.id === d.stop), `${s.id} leads to ${d.story}`);
    if (s.walk) assert(s.walk.label && (s.walk.url.startsWith('https://') || existsSync(new URL(s.walk.url.split('?')[0], dir))), `${s.id} leads on`);
    if (s.audio) assert(s.audio.label && s.audio.transcript.length && existsSync(new URL(s.audio.file, dir)), s.id);
    if (s.where) {
      assert(s.where.caption && s.where.places.length, `${s.id} map`);
      for (const w of s.where.places)
        assert(story.places[w.place] && story.map.kinds[w.kind] && w.goods && w.sent >= 0, `${s.id}: ${w.place}`);
    }
    if (s.map && !s.map.all)
      for (const m of s.map.places || [s.map])
        assert(
          story.places[m.place] && (!s.map.places || (m.goods && ['left', 'right', 'below'].includes(m.side))),
          `${s.id} map`
        );
  }
  if (story.overview && story.map) {
    assert(story.places[story.map.to]);
    for (const p of Object.values(story.places)) assert(['left', 'right', 'below', 'above'].includes(p.side), p.name);
    const shown = new Set(story.stops.flatMap((s) => s.where?.places.map((w) => w.place) || []));
    for (const p of Object.keys(story.places)) assert(shown.has(p) || p === story.map.to, `${p} is used`);
    continue;
  }
  // Only a factory's story follows goods: the routes, the map and the chart of yearly figures go together.
  if (!story.trails) {
    assert(!story.map && !story.chart && !story.stops.some((s) => s.map || s.chart || s.lines), `${story.id}`);
    continue;
  }
  for (const t of story.trails) {
    assert(ids.includes(t.stop), `${t.id} leads to a stop`);
    for (const l of t.links) {
      assert(story.places[l.from] && story.places[l.to]);
      assert(['printed', 'inferred', 'unknown'].includes(l.standing));
      assert(['this-lot', 'this-firm', 'the-trade'].includes(l.applies_to));
      known(l.sources, t.id);
    }
  }
  assert(story.places[story.map.to]);
  const { rows } = read(story.chart.series),
    years = new Set(rows.map((r) => r.year));
  for (const r of rows) {
    const sum = Object.values(r.by_origin).reduce((a, b) => a + b, 0);
    assert(Math.abs(sum - r.total) / r.total < 0.036, `${r.year} adds up`);
  }
  for (const o of Object.keys(story.chart.origins))
    assert(
      rows.some((r) => r.by_origin[o] > 0),
      `${o} has figures`
    );
  for (const m of story.chart.marked_years) assert(years.has(m.year), `${m.year} has figures`);
  for (const { id, chart } of story.stops.filter((s) => s.chart)) {
    assert(chart.title && chart.from < chart.to, id);
    for (const y of [chart.from, chart.to, chart.year]) assert(years.has(y), `${id}: ${y} has figures`);
    assert(chart.year >= chart.from && chart.year <= chart.to, id);
  }
}
assert(stories, 'there is a story');

// What the words beside the charts claim.
const rows = read('tallow.json').rows,
  at = (year, origin) => {
    const r = rows.find((x) => x.year === year);
    return (r.by_origin[origin] || 0) / r.total;
  };
assert(!rows.some((r) => r.year === 1854), '1854 is a gap');
assert(at(1834, 'Russia') > 0.9);
assert(Math.abs(at(1851, 'Russia') - 2 / 3) < 0.05);
assert(Math.abs(at(1855, 'Russia') - 0.05) < 0.01 && Math.abs(at(1855, 'Prussia') - 2 / 3) < 0.05);
assert(at(1851, 'Prussia') < 0.01 && at(1857, 'Prussia') < 0.01);
const first = (year) => Object.entries(rows.find((r) => r.year === year).by_origin).sort((a, b) => b[1] - a[1])[0][0];
assert.equal(first(1866), 'Russia');
assert.equal(first(1876), 'United States');
assert(Math.abs(at(1881, 'Australasia') - 0.5) < 0.05);
assert(at(1895, 'Russia') < 0.02);
const until = (y) => Math.max(...rows.filter((r) => r.year <= y).map((r) => r.total));
assert.equal(until(1895), rows.find((r) => r.year === 1895).total, 'more than ever before in 1895');
// What the Knight's story says about size, from the figures its sources give.
const knight = read('knight.json'),
  bars = (id) => knight.stops.find((s) => s.id === id).compare.rows.map((r) => [r.value, r.to]),
  tons = (pounds) => Math.round(pounds / 2240);
assert.deepEqual(bars('river'), [
  [tons(29627735), undefined],
  [200 * 52, 300 * 52],
  [38500, undefined],
]);
assert(Math.abs(3179 / 0.09 + 3179 - 38500) < 100, 'the 1910 figure follows from the rise the firm reported');
assert.equal(Math.round((100 * 218399) / 2563087), bars('south')[1][0]);
// The tallow stops: the tons their words give are the tons in the charts.
const says = (id, ...figures) => {
  const words = knight.stops.find((s) => s.id === id);
  for (const n of figures)
    assert([...words.text, ...words.more].join(' ').includes(n.toLocaleString('en-GB')), `${id} gives ${n}`);
};
const row = (year) => rows.find((r) => r.year === year);
says('steppe', row(1834).by_origin.Russia);
says('enemy', row(1855).by_origin.Russia, row(1855).by_origin.Prussia);
says('pampas', row(1871).by_origin['River Plate']);
assert(Math.abs(at(1871, 'River Plate') - 1 / 3) < 0.02);
says('plains', row(1876).by_origin['United States']);
assert(at(1876, 'United States') > 0.4 && first(1873) === 'United States');
says('crash', row(1887).total, row(1895).total);
// Pounds times 20 over hundredweight: the average price, and the entries of 1900 against the printed total.
assert.deepEqual(
  bars('crash').map((r) => r[0]),
  [55, Math.round((1869929 * 20) / 1950925)]
);
for (const r of rows.filter((r) => r.year > 1866))
  assert(Math.abs(Object.values(r.by_origin).reduce((a, b) => a + b) - r.total) < 6, `${r.year} adds up`);
says('glut', row(1890).by_origin.Russia);
says('century', row(1834).by_origin.Russia, row(1834).total, row(1873).total, row(1878).total, row(1895).total);
assert(at(1866, 'Russia') > 0.5 && Math.abs(at(1876, 'Russia') - 1 / 16) < 0.005 && at(1890, 'Russia') < 0.01);
// Russia leads in every year to 1867 but one, when its tallow seems to have come through Prussia.
assert.deepEqual(
  rows.filter((r) => r.year <= 1867 && first(r.year) !== 'Russia').map((r) => r.year),
  [1855]
);
assert(row(1809).by_origin['River Plate'] > 1500);
// Two kinds of record, one trade: the ledger years sit among the printed ones without a jump in Russia's share.
for (const y of [1840, 1843, 1845, 1846, 1848, 1850, 1852])
  assert(at(y, 'Russia') > 0.55 && at(y, 'Russia') < 0.95, `${y}`);
assert(at(1808, 'Russia') < 0.7 && row(1808).total < row(1806).total / 3);
assert(Math.abs(at(1895, 'Australasia') - 5 / 6) < 0.02);
// What the labour story adds up: the votes, and the count of people out of work.
const labour = read('labour.json'),
  values = (id) => labour.stops.find((s) => s.id === id).compare.rows.map((r) => r.value);
assert.equal(
  values('census').reduce((a, b) => a + b),
  44690
);
assert.equal(Math.round((100 * values('member').reduce((a, b) => a + b)) / 15549), 60);
assert(
  labour.stops.some((s) => s.id === 'walkout' && s.text.at(-1).includes('about 1900')),
  'says what year is shown'
);
// What the quinine story says beside its chart, from the import figures and the firm's two stock lists.
const howards = read('howards.json'),
  bark = read('bark.json').rows,
  cwt = (year) => bark.find((r) => r.year === year),
  part = (year, origin) => (cwt(year).by_origin[origin] || 0) / cwt(year).total,
  tells = (id, ...figures) => {
    const words = howards.stops.find((s) => s.id === id);
    for (const n of figures)
      assert([...words.text, ...words.more].join(' ').includes(n.toLocaleString('en-GB')), `${id} gives ${n}`);
  };
assert(!bark.some((r) => r.year === 1870), '1870 is a gap');
assert.deepEqual([cwt(1876).by_origin['Peru, Ecuador and Chile'], cwt(1883).by_origin.India], [6869, 6431]);
const sale = howards.stops.find((s) => s.id === 'buyers').compare.rows.map((r) => r.value);
// The sale list's other four lines bring these four to its printed total.
assert.equal(
  sale.reduce((a, b) => a + b, 27484 + 22905 + 2440 + 39780),
  466093
);
tells('colombia', cwt(1881).by_origin.Colombia, cwt(1887).by_origin.Colombia);
assert(Math.abs(cwt(1881).by_origin.Colombia / cwt(1880).by_origin.Colombia - 3) < 0.1);
tells('flood', cwt(1877).by_origin.Ceylon, cwt(1886).by_origin.Ceylon);
assert(Math.abs(part(1886, 'Ceylon') - 0.8) < 0.02);
assert.deepEqual([cwt(1872).by_origin.Ceylon, cwt(1872).by_origin.India], [15, 15]);
assert.equal(Math.max(...bark.map((r) => r.total)), cwt(1886).total);
assert(
  part(1873, 'Colombia') > 0.5 &&
    part(1893, 'India') > part(1893, 'Ceylon') &&
    part(1892, 'India') < part(1892, 'Ceylon')
);
assert(cwt(1895).total < cwt(1886).total / 4);
tells('through', Math.round(cwt(1886).total / 20));
const [weight, worth, bark1880] = howards.stops.find((s) => s.id === 'new-year').table.rows;
assert.deepEqual(
  weight.slice(1),
  [179549, 282620].map((lb) => `${Math.round(lb / 2240)} tons`)
);
assert.deepEqual(worth.slice(1), ['£26,993', '£6,262']);
assert.equal(Math.round((26993 * 240) / 179549), 36, bark1880[1]);
assert.equal(Math.round(100 * (1 - (6262 * 240) / 282620 / 36)), 85);
assert.equal(Math.round(100 * (1 - 14.5 / 96)), 85);
// The epidemic of 1934-35: deaths above the usual number, inside and outside the epidemic districts.
const more = 92556 - 33412 + (37175 - 26724);
assert(more > 69000 && more < 70000, 'nearly 70,000 more deaths');
assert.equal(Math.round(cwt(1886).by_origin.Ceylon / 2000), 57, 'about 5,700 tons');
{
  // The timber story: what it says about shares and years, and its own sums about the stack in the yard.
  const mill = read('imperial-sawmills.json'),
    wood = read('sawn-softwood.json').rows,
    loads = (year) => wood.find((r) => r.year === year),
    share = (year, origin) => (loads(year).by_origin[origin] || 0) / loads(year).total,
    canada = (year) => loads(year).by_origin.Canada,
    most = (year) => Object.entries(loads(year).by_origin).sort((a, b) => b[1] - a[1])[0][0];
  assert(share(1843, 'Canada') > 0.5 && share(1851, 'Canada') > 0.5);
  assert(share(1860, 'Canada') > 0.45 && share(1860, 'Canada') < 0.5);
  assert(canada(1866) > canada(1860) && canada(1860) > canada(1843));
  assert(most(1871) === 'Sweden' && Math.abs(share(1871, 'Canada') - 0.25) < 0.02);
  assert(Math.abs(canada(1871) / canada(1860) - 1) < 0.02);
  assert(Math.abs(canada(1883) / canada(1860) - 1.7) < 0.02);
  assert(Math.abs(canada(1891) / canada(1890) - 0.75) < 0.01);
  assert(
    wood.every((r) => r.year === 1891 || share(r.year, 'Canada') > share(1891, 'Canada')),
    'lowest in 1891'
  );
  assert(
    wood.every((r) => canada(r.year) <= canada(1897)),
    'highest in 1897'
  );
  assert(most(1906) === 'Russia' && share(1906, 'Russia') > 1 / 3 && Math.abs(share(1906, 'Canada') - 0.2) < 0.02);
  for (let y = 1873; y <= 1883; y++) if (loads(y)) assert(Math.abs(share(y, 'Canada') - 0.3) < 0.04, `${y}`);
  assert.equal(1899 - 1843 + 1 - wood.filter((r) => r.year <= 1899).length, 8, 'eight years are missing');
  // Nine lots: pieces, length in feet, and price a standard in pounds, as printed on 6 June 1891 (p. 713).
  const lots = [
      [600, 12, 7.25],
      [619, 12, 7.25],
      [600, 13, 7.25],
      [700, 13, 7.5],
      [700, 13, 7.25],
      [700, 13, 7.25],
      [700, 13, 7.25],
      [700, 13, 7.25],
      [683, 13, 7.25],
    ],
    feet = ([n, length]) => (n * length * 3 * 11) / 144;
  const sum = (f) => lots.reduce((a, l) => a + f(l), 0);
  assert.equal(
    sum(([n]) => n),
    6002
  );
  assert(Math.abs(sum(feet) - 17000) < 700 && Math.abs(sum(feet) * 12 - 206000) < 8000, 'cubic and board feet');
  assert(Math.abs(sum((l) => (feet(l) / 165) * l[2]) - 750) < 40, 'about £750');
  assert(Math.abs((sum(feet) * 12) / 14187 - 15) < 1, 'the champion load is a fifteenth of the stack');
  assert(
    mill.stops
      .find((s) => s.id === 'stack')
      .text.join(' ')
      .includes('6,002')
  );
}
console.log(`Goods: ${stories} stories, ${rows.length} years of figures`);

// The plain pages say what the stories now say.
execFileSync(process.execPath, [new URL('build_reading_pages.mjs', import.meta.url).pathname, '--check']);

// Every source we have a link for shows it.
execFileSync('python3', [new URL('link_sources.py', import.meta.url).pathname, '--check']);
