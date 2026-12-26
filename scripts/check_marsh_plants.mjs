// The marsh plants: as many as the register says, in the ditches and on the saltings, and in the streamed world near the ground only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const file = (f) => new URL(`../docs/${f}`, import.meta.url);
const read = (f) => JSON.parse(readFileSync(file(f)));
const data = read('data/marsh-plants.json'),
  bytes = readFileSync(file(`data/${data.file}`)),
  plants = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
assert.equal(plants.length, data.count * data.columns.length);
assert.ok(data.count > 10000 && data.count < 80000, `${data.count} plants: too few to see or too many for a phone`);
const rings = [
  ...read('data/river-network.json').marshDitches.features.flatMap((f) => f.renderPolygons),
  ...read('data/marsh-ditches.json').envelope,
].map((p) => {
  const x = p[0].map((q) => q[0]),
    z = p[0].map((q) => q[1]);
  return { p, box: [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] };
});
const inRing = (x, z, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i],
      [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};
let ditch = 0,
  lost = 0;
for (let i = 0; i < plants.length; i += data.columns.length) {
  const [x, z, , height, , where] = plants.subarray(i, i + 6);
  assert.ok(height > 0.2 && height < 2.2, `a plant ${height} m high`);
  if (where !== 0) continue;
  ditch++;
  // The normal scatter may put a few on the rim.
  if (!rings.some(({ p, box: b }) => x > b[0] && x < b[2] && z > b[1] && z < b[3] && inRing(x, z, p[0]) && !p.slice(1).some((h) => inRing(x, z, h)))) lost++; // prettier-ignore
}
assert.ok(lost < 0.02 * ditch, `${lost} of ${ditch} ditch plants stand outside the ditches`);
const groups = read('world/data/world.json').groups.filter((g) => g.alphaTest === 0.4 && g.roughness === 1); // the watercress has a roughness of 0.95
assert.equal(groups.length, 1, 'the plants are not in the streamed world');
console.log(`marsh plants: ${data.count}, ${ditch} of them in the ditches ok`);
