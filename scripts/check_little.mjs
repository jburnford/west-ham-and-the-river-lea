// The little stories: up to date, each with a source, a way to its longer story, and a place clear of the big markers.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
globalThis.matchMedia = () => ({ matches: false });
const { STARTS } = await import('../docs/world/starts.js'),
  root = new URL('../', import.meta.url),
  read = (f) => JSON.parse(readFileSync(new URL(f, root), 'utf8')),
  tales = read('docs/world/little.json'),
  apart = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
execFileSync('python3', ['scripts/build_little_stories.py', '--check'], { cwd: root });
for (const t of tales) {
  assert(/^[a-z-]+$/.test(t.id) && t.when && t.sources.length && t.text.length);
  if (t.picture) assert(t.picture.alt && t.picture.caption && existsSync(new URL(`docs/goods/little/${t.picture.file}`, root)));
  assert.equal(t.asks, STARTS.find((s) => s.id === t.story).title);
  for (const [words, url] of t.sources) assert(words && (!url || /^https?:/.test(url)));
  for (const s of STARTS) if (s.at) assert(apart(t.at, s.at) > 40, `${t.id} is under the marker of ${s.id}`);
  assert(tales.filter((o) => apart(o.at, t.at) < 250).length <= 4, `${t.id} is in a crowd`);
}
console.log(`little stories: ${tales.length}, all with sources and a place of their own`);
