// The names over the landscape: complete, unrepeated at one spot, and inside the modelled area.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const labels = JSON.parse(readFileSync(new URL('../docs/world/labels.json', import.meta.url)));
assert.ok(labels.length > 100);
for (const { text, kind, at, rank } of labels) {
  assert.ok(text && !/undefined|provisional|interpret/i.test(text), `odd name: ${text}`);
  assert.ok(['works', 'place', 'street', 'water'].includes(kind) && [1, 2, 3].includes(rank), text);
  assert.ok(at.length === 3 && at.every(Number.isFinite) && Math.abs(at[0]) < 1600 && Math.abs(at[2]) < 1600, text);
}
assert.equal(new Set(labels.map((l) => l.text + l.at)).size, labels.length);
for (const name of ['Abbey Mill', 'Abbey Mills Pumping Station', 'Howards and Sons', 'River Lea', 'Channelsea River'])
  assert.ok(labels.some((l) => l.text === name), `${name} is missing`);
console.log(`labels: ${labels.length} names ok`);
