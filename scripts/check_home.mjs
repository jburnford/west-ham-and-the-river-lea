// The home page and the guided tour must tell the same six stories, and every local link must lead somewhere.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { STORIES } from '../docs/world/stories.js';

const docs = new URL('../docs/', import.meta.url);
const read = (file) => readFileSync(new URL(file, docs), 'utf8');
const words = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const home = read('home.html');
const stops = home.split('<li class="stop" ').slice(1);
assert.equal(stops.length, STORIES.length);
STORIES.forEach((story, i) => {
  assert.ok(stops[i].startsWith(`id="stop-${story.id}"`), `${story.id} is out of order`);
  assert.equal(words(stops[i].match(/<h3>(.*?)<\/h3>/s)[1]), story.title);
  assert.equal(words(stops[i].match(/<p class="story">(.*?)<\/p>/s)[1]), story.text);
  assert.ok(existsSync(new URL(`home/${story.id}.webp`, docs)), `${story.id} has no picture`);
});
for (const page of ['home.html', 'about.html'])
  for (const [, link] of read(page).matchAll(/(?:href|src|srcset)="([^"]+)"/g)) {
    if (/^https?:/.test(link)) continue;
    const [path, id] = link.split('#');
    const file = path.split('?')[0] || page;
    assert.ok(existsSync(new URL(file, docs)), `${page} links to missing ${link}`);
    if (id) assert.ok(read(file).includes(`id="${id}"`), `${page} links to missing ${link}`);
  }
console.log(`home page: ${STORIES.length} stops agree with the tour; links ok`);
