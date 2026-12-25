// The London bank of the Lea reached the streamed world: docks hold water, bridges clear the rails, landmarks stand up.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/${f}`, import.meta.url)));
const west = read('data/lea-west.json'),
  poplar = read('data/poplar.json'),
  bromley = read('data/bromley.json'),
  world = read('world/data/world.json');

for (const b of west.bridges) assert.ok(b.foot || b.deck - b.formation > 3.8, `${b.name} is too low over the rails`);
assert.ok(west.trackMetres > 60000 && west.stock.length > 400);
assert.deepEqual(
  west.basins.filter((b) => /^East India/.test(b.name)).map((b) => b.name),
  ['East India Import Dock', 'East India Export Dock', 'East India Dock Basin']
);
// No house stands in a dock.
const inRing = (x, z, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i],
      [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};
for (const h of poplar.houses)
  for (const { name, rings } of west.basins)
    assert.ok(!rings.some(([outer]) => inRing(...h.at, outer)), `a house at ${h.at} stands in ${name}`);
assert.equal(poplar.gates.length, 1);
assert.ok(poplar.dockWalls.length >= 2 && bromley.gasHolders.length + poplar.gasHolders.length === 2);
const tall = (x, z, least) => {
  const tile = world.tiles.find((t) => t.level === 0 && t.x === Math.floor(x / 250) && t.z === Math.floor(z / 250));
  assert.ok(tile && tile.box[4] > least, `nothing ${least} m high at ${x},${z}: ${tile?.box}`);
};
tall(-837, 2267, 58); // All Saints, Poplar
tall(-516, 2159, 20); // the dock gate
tall(-129, 1765, 40); // the gasholder
tall(384, 2062, 70); // the tall chimney of Orchard Place
for (const { id } of west.views)
  assert.ok(
    world.views.some((v) => v.id === id),
    id
  );
console.log(
  `west bank: ${west.trackMetres} m of track, ${west.bridges.length} bridges, ${west.basins.length} basins ok`
);
