// The new shores of Bow Creek: the works stand at the printed height, the dock holds water, the saltings lie just above the
// high tide, the mud runs from there to low water, nothing of the old bank shows, and no barge or barrow stands in a wall.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { digBowCreek } from '../docs/bow-creek.js';
const url = (f) => new URL(`../docs/data/${f}`, import.meta.url),
  read = (f) => JSON.parse(readFileSync(url(f))),
  floats = (f) => {
    const b = readFileSync(url(f));
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  },
  d = read('bow-creek.json'),
  heights = (k) => floats(d.surfaces[k].positionFile).filter((_, i) => i % 3 === 1),
  range = (k) => [heights(k).reduce((a, b) => Math.min(a, b)), heights(k).reduce((a, b) => Math.max(a, b))];
const within = (k, lo, hi) => {
  const [a, b] = range(k);
  assert.ok(a >= lo && b <= hi, `${k}: ${a.toFixed(2)} to ${b.toFixed(2)}`);
};
within('made', 2.85, 3.6);
within('salting', 1.45, 3.15);
within('bank', 1.45, 3.15);
within('mud', -2.2, 1.55);
assert.ok(d.quay.every(([, , y]) => y > 2.9 && y < 3.6) && d.dock.water < 2.9);
const inside = (ring, x, z) => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i],
      [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};
for (const { at, turn } of d.barges)
  for (const s of [-11.5, 11.5]) {
    const a = (turn * Math.PI) / 180;
    assert.ok(
      inside(d.dock.ring, at[0] + Math.cos(a) * s, at[1] + Math.sin(a) * s),
      `a barge through the quay at ${at}`
    );
  }

// The lowering reaches every mesh of the river, and only there.
const mesh = () => ({ positions: new Float32Array([-338, 3, 1500, -300, 3, 1500, -490, 1, 1370]) }),
  scene = { bowCreek: d, riverNetwork: { ...mesh(), liteMesh: mesh(), tide: { polygons: [] } }, riverSystem: mesh() };
digBowCreek(scene);
for (const { positions: p } of [scene.riverNetwork, scene.riverNetwork.liteMesh, scene.riverSystem])
  assert.ok(p[1] < -2 && p[4] === 3 && p[7] < -2, [...p].join());
assert.ok(scene.riverNetwork.tide.polygons.length);

const { stalls } = read('street-stalls.json'),
  built = ['canning-town', 'stratford', 'stratford-new-town'].flatMap((t) => read(`${t}.json`)),
  walls = built.flatMap((t) => t.buildings.map((b) => b.footprint));
for (const { at } of stalls) assert.ok(!walls.some((w) => inside(w, ...at)), `a barrow inside a wall at ${at}`);
for (const [i, a] of stalls.entries())
  for (const b of stalls.slice(i + 1)) assert.ok(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) > 2.6, `two barrows at ${a.at}`); // prettier-ignore
// Houses stand on turned plans of their own.
for (const { houses } of built)
  for (const h of houses)
    for (const { at } of stalls) {
      const [dx, dz] = [at[0] - h.at[0], at[1] - h.at[1]],
        u = dx * Math.cos(h.turn) + dz * Math.sin(h.turn),
        v = -dx * Math.sin(h.turn) + dz * Math.cos(h.turn);
      assert.ok(!(u > h.u[0] && u < h.u[1] && v > h.v[0] - 0.7 && v < h.v[1]), `a barrow against a house at ${at}`);
    }
console.log(`bow creek ok: ${d.barges.length + d.aground.length} barges, ${stalls.length} stalls`);
