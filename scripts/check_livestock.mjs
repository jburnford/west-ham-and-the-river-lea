// Cows stand on open ground and apart, and the watercress beds hold water that runs gently downhill.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/data/${f}`, import.meta.url))),
  { herds, churns, beds, pools, limitations } = read('livestock.json');
const inside = (ring, x, z) => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i],
      [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};
const buildings = ['stratford', 'stratford-new-town', 'plaistow'].flatMap((d) => read(`${d}.json`).buildings);
let count = 0;
for (const { id, cows } of herds) {
  count += cows.length;
  cows.forEach(([x, z], i) => {
    // Nose, middle and tail are all clear of the walls.
    const turn = cows[i][3];
    for (const a of [-0.9, 0, 0.9]) {
      const p = [x + Math.cos(turn) * a, z + Math.sin(turn) * a],
        hit = buildings.find((b) => inside(b.footprint, ...p));
      assert.ok(!hit, `${id}: a cow stands in ${hit?.id} ${hit?.name}`);
    }
    for (const [u, v] of cows.slice(i + 1)) assert.ok(Math.hypot(x - u, z - v) > 1.8, `${id}: two cows in one place`);
  });
}
for (const [x, z] of churns) assert.ok(!buildings.some((b) => inside(b.footprint, x, z)), `a churn inside a wall at ${x},${z}`); // prettier-ignore

// The sheds are low: a cowshed is not a house of two storeys.
const sheds = buildings.filter((b) => /^Shed, (71 Carp|16 Ross|38 Vic)/.test(b.name));
assert.equal(sheds.length, 8);
for (const b of sheds) assert.ok(b.storeys === 1 && b.height < 4, b.name);

// Watercress: three ranks, about three acres (1905), falling southward by centimetres.
let area = 0;
for (const { z, y, lines } of beds) {
  for (let i = 1; i < y.length; i++) assert.ok(y[i] <= y[i - 1] + 0.02 && y[i - 1] - y[i] < 0.1, 'a bed too steep');
  const wide = (i) => lines.at(-1)[i] - lines[0][i];
  area += ((wide(0) + wide(z.length - 1)) / 2) * (z.at(-1) - z[0]);
}
assert.equal(beds.length, 3);
assert.ok(area / 4046.86 > 2 && area / 4046.86 < 3.2, `beds of ${(area / 4046.86).toFixed(1)} acres`);
assert.ok(pools.length === 3 && limitations.some((l) => l.includes('1903')));
const cress = JSON.parse(readFileSync(new URL('../docs/world/data/world.json', import.meta.url))).groups;
assert.equal(
  cress.filter((g) => g.alphaTest === 0.4 && g.roughness === 0.95).length,
  1,
  'no cress in the streamed world'
);
console.log(`livestock ok: ${count} cows, ${churns.length} churns, ${(area / 4046.86).toFixed(1)} acres of watercress`);
