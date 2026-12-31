// The records on the factory cards: every card exists, every link has a target we can see, and the page has every anchor.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8');
const records = JSON.parse(read('world/records.json')),
  { cards } = JSON.parse(read('world/cards.json')),
  labels = new Set(JSON.parse(read('world/labels.json')).map((l) => l.id)),
  page = read('directory/index.html');
const home = process.env.HOME;
let n = 0;
for (const [id, rows] of Object.entries(records)) {
  assert.ok(cards[id] && labels.has(id), `${id} has no card on the landscape`);
  assert.ok(rows.length && rows.length <= 9, `${id}: ${rows.length} links`);
  assert.equal(new Set(rows.map((r) => r[1])).size, rows.length, `${id}: the same link twice`);
  for (const [text, url] of rows) {
    n++;
    assert.ok(text && !/[—_]|undefined/.test(text), `${id}: ${text}`);
    if (url.startsWith('../directory/#')) assert.ok(page.includes(`id="${url.split('#')[1]}"`), `${id}: no ${url}`);
    else assert.match(url, /^https:\/\/(jimclifford\.ca|www\.gracesguide\.co\.uk|www\.thegazette\.co\.uk)\//);
    // The Economist and the firm pages are on this computer as well as on the web.
    const local = /^https:\/\/jimclifford\.ca\/(the_economist[^#]*)/.exec(url);
    if (local && existsSync(`${home}/the_economist`)) assert.ok(existsSync(`${home}/${local[1]}`), `${id}: no ${local[1]}`);
  }
}
const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(ids).size, ids.length, 'an id is used twice on the directory page');
assert.ok(!/undefined|None|T ?A "/.test(page.replace(/<script[\s\S]*?<\/script>/g, '')));
console.log(`${Object.keys(records).length} cards with ${n} links to records`);
