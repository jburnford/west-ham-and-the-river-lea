// The names over the landscape: complete, unrepeated at one spot, and inside the modelled area.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const labels = JSON.parse(readFileSync(new URL('../docs/world/labels.json', import.meta.url)));
const docks = ['royal-victoria-dock', 'royal-albert-dock', 'tidal-basin', 'albert-dock-basin', 'victoria-graving-dock'];
const royal = JSON.parse(readFileSync(new URL('../docs/data/royal-docks.json', import.meta.url)));
const ditches = JSON.parse(readFileSync(new URL('../docs/data/marsh-ditches.json', import.meta.url)));
const works = ['john-knight', 'abram-lyle', 'anglo-continental', 'walmsley'];
const { lowWaterPolygons } = JSON.parse(readFileSync(new URL('../docs/data/thames-barking.json', import.meta.url)));
const inRing = (x, z, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i],
      [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};
const west = readFileSync(new URL('../data/maps/lea-west-1893.txt', import.meta.url), 'utf8')
  .split('\n')
  .filter((l) => /^(region|keep) \|/.test(l))
  .map((l) =>
    l
      .split(' | ')[1]
      .trim()
      .split(' ')
      .map((p) => p.split(',').map(Number))
  );
const inWest = (x, z) => west.some((ring) => inRing(x, z, ring));
assert.ok(labels.length > 100);
// Places on the creek west of Canning Town: x, z and how far the name may stand from them (data/maps/bow-creek-1893.txt).
const bowCreek = {
  'gasworks-dock': [-350, 1235, 60],
  'bow-creek-saltings': [-395, 1490, 60],
  'west-ham-sewage-works': [-45, 1385, 60],
  'gas-pipe-bridge': [235, 1837, 20],
  'quadrant-street': [95, 1333, 15],
};
for (const { id, text, kind, at, rank } of labels) {
  assert.ok(id, `${text} has no id`);
  assert.ok(text && !/undefined|provisional|interpret/i.test(text), `odd name: ${text}`);
  assert.ok(['works', 'place', 'street', 'water'].includes(kind) && [1, 2, 3].includes(rank), text);
  assert.ok(at.length === 3 && at.every(Number.isFinite), text);
  const [x, , z] = at;
  if (x > 4240 && id !== 'river-thames' && !docks.includes(id)) assert.ok(x < 6900 && z > 1200 && z < 3530, `${text} is outside the eastern end`);
  else if (id === 'river-thames') {
    assert.equal(kind, 'water');
    assert.ok(
      lowWaterPolygons.some(([outer, ...holes]) => inRing(x, z, outer) && !holes.some((h) => inRing(x, z, h))),
      text
    );
  } else if (docks.includes(id)) {
    assert.ok(
      royal.waterPolygons.some(([outer, ...holes]) => inRing(x, z, outer) && !holes.some((h) => inRing(x, z, h))),
      `${text} is not over its water`
    );
  } else if (id === 'royal-albert-and-victoria-docks-cut') {
    assert.ok(
      ditches.envelope.some(([outer]) => inRing(x, z, outer)),
      `${text} is not over its water`
    );
  } else if (id === 'hertford-union-canal' || (kind !== 'water' && x < 420 && inWest(x, z))) {
    continue; // the London bank
  } else if (bowCreek[id]) {
    const [bx, bz, reach] = bowCreek[id];
    assert.ok(Math.hypot(x - bx, z - bz) < reach, `${text} is away from its place on Bow Creek`);
  } else if (kind !== 'water' && z > 1180 && !works.includes(id) && id !== 'millennium-mills') {
    assert.ok(x > 150 && x < 3700 && z < 3500, text);
  } else if (id === 'millennium-mills') {
    assert.ok(Math.hypot(x - royal.mill.front[0][0], z - royal.mill.front[0][1]) < 130, text);
  } else if (works.includes(id)) {
    assert.equal(kind, 'works');
    assert.ok(x > 1100 && x < 1500 && z > 2950 && z < 3450, text);
  } else assert.ok(x > -1600 && x < 2750 && z > -2900 && z < 1600, text); // the borough north of Canning Town
}
assert.equal(new Set(labels.map((l) => l.text + l.at)).size, labels.length);
for (const name of ['Abbey Mill', 'Abbey Mills Pumping Station', 'Howards and Sons', 'River Lea', 'Channelsea River'])
  assert.ok(
    labels.some((l) => l.text === name),
    `${name} is missing`
  );
// The cards that open from the names: every one belongs to a name, and says where its facts come from.
const { cards, sources } = JSON.parse(readFileSync(new URL('../docs/world/cards.json', import.meta.url)));
for (const id of [...works, 'river-thames']) {
  assert.ok(cards[id], id);
  assert.ok(
    labels.some((l) => l.id === id),
    id
  );
}
const { STORIES } = await import('../docs/world/stories.js');
for (const [id, card] of Object.entries(cards)) {
  assert.ok(
    labels.some((l) => l.id === id),
    `card ${id} belongs to no name`
  );
  assert.ok(card.text.length && card.text.every((t) => t.trim() && !/—/.test(t)), `card ${id}: text`);
  assert.ok(card.sources.length && card.sources.every((s) => sources[s]), `card ${id}: sources`);
  if (card.audio) {
    const { file, credit, transcript } = card.audio;
    assert.ok(readFileSync(new URL(`../docs/audio/${file}`, import.meta.url)).length > 1e5, `card ${id}: recording`);
    assert.ok(credit && transcript.length && transcript.every((t) => t.trim()), `card ${id}: credit and transcript`);
  }
  assert.ok(!card.stop || STORIES.some((s) => s.id === card.stop), `card ${id}: stop`);
}
for (const s of Object.keys(sources))
  assert.ok(
    Object.values(cards).some((c) => c.sources.includes(s)),
    `${s} is not used`
  );
for (const l of labels) assert.ok(l.kind === 'works' || cards[l.id], `${l.text} has no card`);
console.log(`labels: ${labels.length} names ok, ${Object.keys(cards).length} cards`);
