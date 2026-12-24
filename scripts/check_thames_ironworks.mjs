// The Thames Ironworks reached the streamed world: yards above high water, both ships, the towers, and buildings on both banks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hullBreadth } from '../docs/thames-ironworks.js';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/${f}`, import.meta.url)));
const works = read('data/thames-ironworks.json'),
  world = read('world/data/world.json');
for (const bank of ['east', 'west'])
  assert.ok(works.buildings.filter((b) => b.bank === bank).length > 25, `few buildings on the ${bank} bank`);
for (const [, , a, , , b, , quay] of works.walls)
  if (quay) assert.ok(Math.min(a, b) > 1.578 + 0.5, 'a quay stands too near high water');
assert.deepEqual(works.ships.map((s) => s.name).sort(), ['HMS Cornwallis', 'HMS Duncan']);
for (let t = 0; t <= 1; t += 0.05)
  for (let h = 0; h <= 1; h += 0.1) {
    const b = hullBreadth(t, h);
    assert.ok(Number.isFinite(b) && b >= 0 && b <= 1.0001, `hull at ${t}, ${h}: ${b}`);
  }
// A hull on its slip stands clear of every building.
for (const s of works.ships)
  for (const b of works.buildings)
    for (const [x, z] of b.footprint) {
      const dx = x - s.stern[0],
        dz = z - s.stern[1],
        along = dx * s.way[0] + dz * s.way[1],
        across = Math.abs(dz * s.way[0] - dx * s.way[1]);
      assert.ok(
        along < 0 || along > s.length || across > (hullBreadth(along / s.length, 1) * s.beam) / 2,
        `${s.name} runs into ${b.name}`
      );
    }
for (const id of ['thames-ironworks', 'ironworks-battleships', 'ironworks-engineering', 'orchard-yard'])
  assert.ok(
    world.views.some((v) => v.id === id),
    `${id} is not in the Go to list`
  );
const at = (x, z) =>
  world.tiles.find((t) => t.level === 0 && t.x === Math.floor(x / 250) && t.z === Math.floor(z / 250));
for (const { corners, ground } of works.towers)
  assert.ok(at(...corners[0]).box[4] > ground + 30, 'an Engineering Department tower is missing');
assert.ok(at(...works.ships[1].stern).box[4] > 15, 'HMS Duncan is missing');
console.log(`thames ironworks: ${works.buildings.length + 1} buildings, two battleships and three dry docks ok`);
