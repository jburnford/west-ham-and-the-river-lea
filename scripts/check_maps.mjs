// The historic maps page: its data is up to date, everything on it leads to a page that exists, and links made for it still open.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const docs = new URL('../docs/', import.meta.url);
const read = (f) => readFileSync(new URL(f, docs), 'utf8');
const json = (f) => JSON.parse(read(f));
execFileSync('python3', [new URL('./build_maps_data.py', import.meta.url).pathname, '--check']);
const data = json('maps/data/places.json'), streets = json('maps/data/streets.json'), cfg = json('maps/layers.json');
const slugs = new Set(streets.map((s) => s.id));
assert.equal(slugs.size, streets.length);
const named = new Map(json('world/streets.json').map((c) => [c.more, c]));
for (const s of streets) {
  assert.ok(existsSync(new URL(`streets/${s.id}.html`, docs)), `${s.id} has no page`);
  assert.ok(named.has(s.id), `${s.id} has no card`);
  assert.ok(s.l.length && s.l.every((l) => l.length >= 4 && l.length % 2 === 0), `${s.id} has no line`);
}
// Each street page that offers the old maps is on them, and the other way about.
for (const f of readdirSync(new URL('streets/', docs)).filter((f) => f.endsWith('.html') && f !== 'index.html')) {
  const to = read('streets/' + f).match(/maps\/\?street=([\w-]+)"/)?.[1];
  assert.equal(to, slugs.has(f.slice(0, -5)) ? f.slice(0, -5) : undefined, f);
}
assert.equal(new Set(data.places.map((p) => p.id)).size, data.places.length);
for (const p of data.places) {
  assert.ok(p.t.length && p.s.length, `${p.id} has no words or no source`);
  assert.ok(p.ll[0] > 51.4 && p.ll[0] < 51.6 && Math.abs(p.ll[1]) < 0.13, `${p.id} is off the map`);
  for (const k of p.s) assert.ok(data.sources[k], `${p.id}: no source ${k}`);
}
for (const s of data.stories) {
  const page = read(`read/${s.id}.html`);
  for (const [stop] of s.marks.flatMap((m) => m.stops)) assert.ok(page.includes(`id="${stop}"`), `${s.id}#${stop}`);
}
const views = json('1810/views.json');
for (const f of data.finds) assert.ok(views.finds.some((v) => v.id === f.id));
// Links in the page, and old links from the stories and cards.
const page = read('maps/index.html');
for (const [, link] of page.matchAll(/(?:href|src)="((?!https?:|#)[^"]+)"/g)) assert.ok(existsSync(new URL('maps/' + link, docs)), link);
for (const [, keys] of page.matchAll(/data-source="([^"]+)"/g)) assert.ok(data.places.some((p) => p.s.includes(keys)), keys);
const ids = new Set(cfg.layers.map((l) => l.id)), vectors = new Set(cfg.vectors.map((v) => v.id));
const all = ['world/cards.json', 'world/stories.js', 'river-system.js', 'lower-lea-region.html', 'data/lower-lea-region/index.json', ...readdirSync(new URL('goods/', docs)).filter((f) => f.endsWith('.json')).map((f) => 'goods/' + f)].map(read).join('\n');
const old = [...all.matchAll(/maps\/#([^"'\\ )]+)/g)].map((m) => m[1]);
assert.ok(old.length >= 3);
for (const h of old) {
  const [z, lat, lon, ...rest] = h.split('/');
  assert.ok([z, lat, lon].every((n) => Number.isFinite(Number(n))), h);
  for (const r of rest) {
    const [k, v = ''] = r.split(':');
    if (k === 'on') v.split(',').filter(Boolean).forEach((i) => assert.ok(ids.has(i.split('@')[0]), h));
    if (k === 'v') v.split(',').filter(Boolean).forEach((i) => assert.ok(vectors.has(i), h));
  }
}
console.log(`maps page: ${streets.length} streets, ${data.places.length} places, ${data.stories.length} stories, ${data.finds.length} finds, ${old.length} older links ok`);
