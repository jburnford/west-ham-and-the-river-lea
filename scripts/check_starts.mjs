// Every story marked in the landscape is on the home page in the same words, and leads somewhere.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { STORIES } from '../docs/world/stories.js';

const docs = new URL('../docs/', import.meta.url);
const read = (file) => readFileSync(new URL(file, docs), 'utf8');
// starts.js draws with Three.js and asks the browser about touch; here only its list is wanted.
globalThis.matchMedia = () => ({ matches: false });
const { STARTS } = await import('../docs/world/starts.js');
const home = read('index.html');
const words = (html) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
assert.equal(new Set(STARTS.map((s) => s.id)).size, STARTS.length);
assert.equal(home.split('<article class="start ').length - 1, STARTS.length, 'a story is missing from a page');
for (const start of STARTS) {
  const part = home.split(`id="start-${start.id}"`)[1]?.split('</article>')[0];
  assert.ok(part, `${start.id} is not on the home page`);
  assert.equal(words(part.match(/<h3>(.*?)<\/h3>/s)[1]), start.title);
  assert.equal(words(part.match(/<p class="story">(.*?)<\/p>/s)[1]), start.brief || start.text);
  assert.equal(Boolean(start.at), Boolean(start.near), 'a marker needs both its place and a view of it');
  if (start.group === 'Introductions') assert(JSON.parse(read(`goods/${start.id}.json`)).overview);
  if (start.from) assert.equal(words(part.match(/<span class="from">(.*?)<\/span>/s)[1]), `Goes deeper from ${start.from}`);
  assert.equal(
    words(part.match(/<p class="facts-line">(.*?)<\/p>/s)[1]),
    [start.stops && `${start.stops} stops`, start.place].filter(Boolean).join(' · ')
  );
  assert.ok(part.includes(`href="${start.href}"`), `${start.id}: the home page leads elsewhere`);
  assert.ok(existsSync(new URL(start.picture, docs)), `${start.id} has no picture`);
  if (start.kind === 'tour') assert.equal(start.stops, STORIES.length);
  if (start.href.includes('?goods=')) {
    const { stops } = JSON.parse(read(`goods/${start.id}.json`));
    assert.equal(start.stops, stops.length);
    for (const [, id] of part.matchAll(/stop=([a-z-]+)/g))
      assert.ok(
        stops.some((s) => s.id === id),
        `no stop ${id}`
      );
  }
}
console.log(`story starts: ${STARTS.length} agree with the home page`);
