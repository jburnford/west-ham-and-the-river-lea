// Stratford Works and its yards: rails on the ground, vehicles on rails and apart, engines able to climb, sheds clear.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const path = (f) => new URL(`../docs/${f}`, import.meta.url),
  read = (f) => JSON.parse(readFileSync(path(f))),
  floats = (f, Type = Float32Array) => {
    const b = readFileSync(path(`data/${f}`));
    return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  },
  data = read('data/stratford-works.json'),
  world = read('world/data/world.json'),
  size = 20,
  cells = new Map();
for (const s of Object.values(data.surfaces)) {
  const p = floats(s.positionFile),
    index = floats(s.indexFile, Uint32Array);
  for (let i = 0; i < index.length; i += 3) {
    const t = [0, 1, 2].map((k) => [...p.subarray(index[i + k] * 3, index[i + k] * 3 + 3)]),
      [x0, x1] = [Math.min(...t.map((q) => q[0])), Math.max(...t.map((q) => q[0]))],
      [z0, z1] = [Math.min(...t.map((q) => q[2])), Math.max(...t.map((q) => q[2]))];
    for (let x = Math.floor(x0 / size); x <= x1 / size; x++)
      for (let z = Math.floor(z0 / size); z <= z1 / size; z++) {
        const k = `${x},${z}`;
        cells.has(k) ? cells.get(k).push(t) : cells.set(k, [t]);
      }
  }
}
// Every height of the works' own ground over a point: two of them where the lines pass under each other.
const heights = (x, z) => {
  const found = [];
  for (const [a, b, c] of cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? []) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d,
      v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) found.push(u * a[1] + v * b[1] + (1 - u - v) * c[1]);
  }
  return found;
};
const over = (x, z) =>
  data.passage.corners.every(([ax, az], i, all) => {
    const [bx, bz] = all[(i + 1) % all.length],
      [cx, cz] = all[(i + 2) % all.length],
      side = (px, pz) => (bx - ax) * (pz - az) - (bz - az) * (px - ax);
    return side(x, z) * side(cx, cz) >= -1;
  });
const rails = floats('stratford-works.rails.f32'),
  buried = [],
  floating = [],
  near = new Map();
let on = 0,
  steep = 0,
  metres = 0;
for (let i = 0; i < rails.length; i += 6) {
  const [ax, az, ay, bx, bz, by] = rails.subarray(i, i + 6),
    [x, z, y] = [(ax + bx) / 2, (az + bz) / 2, (ay + by) / 2],
    run = Math.hypot(bx - ax, bz - az),
    under = heights(x, z);
  metres += run;
  if (run > 1 && Math.abs(by - ay) / run > 1 / 30) steep += run;
  const k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
  near.has(k) ? near.get(k).push([ax, az, bx, bz]) : near.set(k, [[ax, az, bx, bz]]);
  if (!under.length) continue;
  on++;
  // The nearest ground is the one the track lies on; over the pass it lies on the bridge.
  if (over(x, z) && y > data.passage.bed + 3) continue;
  const gap = under.map((g) => y - g).reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
  if (gap < 0.05) buried.push(`${x.toFixed(0)},${z.toFixed(0)} by ${(-gap).toFixed(2)}`);
  if (gap > 1) floating.push(`${x.toFixed(0)},${z.toFixed(0)} by ${gap.toFixed(2)}`);
}
assert.ok(metres > 80000 && on > 10000, `${metres} m of track, ${on} lengths on the yard`);
assert.deepEqual(buried.slice(0, 12), [], `${buried.length} lengths of rail under the ground`);
assert.deepEqual(floating.slice(0, 12), [], `${floating.length} lengths of rail in the air`);
assert.ok(steep < 0.002 * metres, `${steep.toFixed(0)} m of track steeper than 1 in 30`);
// Vehicles: on a rail, and none through another.
const LENGTHS = { open: 5.5, coal: 5.5, van: 5.7, four: 8.9, six: 11.3, Y14: 14.4, T19: 14.7, M15: 10.6, R24: 8.4 },
  boxes = data.stock.map(([kind, x, z, y, turn]) => {
    assert.ok(LENGTHS[kind], kind);
    let best = Infinity;
    for (const dx of [-1, 0, 1])
      for (const dz of [-1, 0, 1])
        for (const [ax, az, bx, bz] of near.get(`${Math.floor(x / 8) + dx},${Math.floor(z / 8) + dz}`) ?? []) {
          const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1,
            t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2));
          best = Math.min(best, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z));
        }
    assert.ok(best < 0.6, `${kind} at ${x},${z} stands ${best.toFixed(2)} m off the rails`);
    return { kind, x, z, y, c: Math.cos(turn), s: Math.sin(turn), l: LENGTHS[kind] / 2 - 0.15, w: 1.2 };
  });
const apart = (a, b) =>
  [[a.c, a.s], [-a.s, a.c], [b.c, b.s], [-b.s, b.c]].some(([u, v]) => {
    const reach = (q) => q.l * Math.abs(q.c * u + q.s * v) + q.w * Math.abs(-q.s * u + q.c * v);
    return Math.abs((b.x - a.x) * u + (b.z - a.z) * v) > reach(a) + reach(b);
  }); // prettier-ignore
const struck = [];
boxes.forEach((a, i) => {
  for (const b of boxes.slice(i + 1))
    if (Math.hypot(a.x - b.x, a.z - b.z) < 16 && Math.abs(a.y - b.y) < 3 && !apart(a, b))
      struck.push(`${a.kind} and ${b.kind} at ${a.x},${a.z}`);
});
assert.deepEqual(struck.slice(0, 8), [], `${struck.length} pairs of vehicles run through each other`);
// The lines through the pass have room for an engine under the lines above.
const { top, bed } = data.passage;
assert.ok(Math.min(...top) - bed > 4.1, `the pass is ${(Math.min(...top) - bed).toFixed(2)} m deep`);
for (const name of [
  'The Polygon, first engine house',
  'Erecting and fitting shop',
  'Engine shed, north',
  'Engine shed, south',
  'Stratford Station',
])
  // prettier-ignore
  assert.ok(
    data.buildings.some((b) => b.name === name),
    `${name} is missing`
  );
for (const v of data.views) assert.ok(world.views.some((w) => w.id === v.id), `${v.id} is not in the Go to list`); // prettier-ignore
console.log(
  `stratford works: ${(data.trackMetres / 1000).toFixed(0)} km of track, ${data.buildings.length} buildings, ${boxes.length} vehicles on their rails ok`
);
