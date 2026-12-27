// The marsh ditches: still water below the ground beside it, clear of the southern streets, and in the streamed world.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const file = (f) => new URL(`../docs/${f}`, import.meta.url);
const read = (f) => JSON.parse(readFileSync(file(f)));
const floats = (f) => {
  const b = readFileSync(file(`data/${f}`));
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const ditches = read('data/marsh-ditches.json'),
  south = read('data/south-transport.json'),
  world = read('world/data/world.json');
const cells = new Map(),
  bank = floats(ditches.surfaces.bank.positionFile),
  water = floats(ditches.water.positionFile);
for (let i = 0; i < bank.length; i += 3) {
  const key = `${Math.floor(bank[i] / 4)},${Math.floor(bank[i + 2] / 4)}`;
  cells.set(key, Math.max(cells.get(key) ?? -Infinity, bank[i + 1]));
}
let over = 0,
  far = 0;
for (let i = 0; i < water.length; i += 3) {
  let top = -Infinity;
  for (const dx of [-1, 0, 1])
    for (const dz of [-1, 0, 1])
      top = Math.max(top, cells.get(`${Math.floor(water[i] / 4) + dx},${Math.floor(water[i + 2] / 4) + dz}`) ?? top);
  if (top === -Infinity) far++;
  else if (water[i + 1] > top - 0.05) over++;
}
assert.ok(
  far < 0.01 * (water.length / 3) && over === 0,
  `${over} points of water stand above the bank, ${far} away from one`
);
const inRing = (x, z, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i],
      [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};
const roads = south.roadPolygons.map((p) => {
  const x = p[0].map((q) => q[0]),
    z = p[0].map((q) => q[1]);
  return { p, box: [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] };
});
let wet = 0;
for (let i = 0; i < water.length; i += 15) {
  const [x, z] = [water[i], water[i + 2]];
  for (const { p: [outer, ...holes], box } of roads) // prettier-ignore
    if (x > box[0] && x < box[2] && z > box[1] && z < box[3] && inRing(x, z, outer) && !holes.some((h) => inRing(x, z, h))) wet++; // prettier-ignore
}
assert.ok(wet < 3, `${wet} points of ditch water lie in a street`);
for (const { id } of ditches.views) assert.ok(world.views.some((v) => v.id === id), `${id} is not in the Go to list`); // prettier-ignore
// Distant tiles raise the ditch water by up to 1.7 m. Each raised group must say by how much, or it shows through a flood.
for (const lift of [0.2, 1.7])
  assert.ok(
    world.groups.some((g) => g.lift === lift && g.roughness === 0.32),
    `no ditch water marked as raised by ${lift} m`
  );
console.log(
  `marsh ditches: ${(ditches.metres / 1000).toFixed(1)} km read, water below its banks and off the streets ok`
);
