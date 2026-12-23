// The Royal Docks reached the streamed world: held water above low tide, quays above the water, warehouses and the mill.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/${f}`, import.meta.url)));
const docks = read('data/royal-docks.json'),
  world = read('world/data/world.json');
assert.ok(docks.waterAreaM2 > 6e5 && docks.waterAreaM2 < 9e5);
assert.ok(docks.waterLevel > 1 && docks.waterLevel < 2, 'the docks hold water near ordinary high tide');
for (const wall of docks.walls)
  for (const [, , top] of wall) assert.ok(top > docks.waterLevel + 0.5, 'quay under water');
assert.ok(docks.buildings.length > 150);
assert.ok(docks.buildings.some((b) => b.id === 'millennium-mills-main') && /1905/.test(docks.mill.dateNote));
for (const id of ['royal-victoria-dock', 'royal-albert-dock', 'millennium-mills'])
  assert.ok(
    world.views.some((v) => v.id === id),
    `${id} is not in the Go to list`
  );
// Tiles beside the docks rise to the quays, and the mill's tower and chimney stand above everything near it.
const at = (x, z) =>
  world.tiles.find((t) => t.level === 0 && t.x === Math.floor(x / 250) && t.z === Math.floor(z / 250));
for (const [x, z] of [
  [1900, 2790],
  [3300, 2480],
  [3300, 2660],
])
  assert.ok(at(x, z)?.box[4] > docks.waterLevel + 5, `no warehouses in the tile at ${x}, ${z}`);
assert.ok(
  at(...docks.mill.chimney).box[4] > docks.mill.base + docks.mill.chimney2.height - 2,
  'the mill chimney is missing'
);
console.log(`royal docks: ${(docks.waterAreaM2 / 1e4).toFixed(0)} ha of water, ${docks.buildings.length} buildings ok`);
