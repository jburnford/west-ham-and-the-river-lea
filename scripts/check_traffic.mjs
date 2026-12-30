// Moving trains and barges: three hours of traffic, run without drawing it. No two trains touch, every train calls at its
// stations and starts again, wheels stay on the drawn track, and barges float, ground and come back.
//   node scripts/check_traffic.mjs [.world-bake/full/track.json]
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from '../docs/vendor/three/three.module.js';

globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(url))) });
const { createTraffic } = await import('../docs/world/traffic.js');
const scene = new THREE.Scene(),
  TIDE = { low: -2, high: 1.578, seconds: 720 };
let t = 0;
const water = () => TIDE.low + ((TIDE.high - TIDE.low) * (1 - Math.cos((t / TIDE.seconds) * 2 * Math.PI))) / 2,
  traffic = await createTraffic({ THREE, scene, tier: 'full', raise: 0, water });

const data = JSON.parse(readFileSync(new URL('../docs/world/traffic.json', import.meta.url)));
const calls = {},
  starts = {},
  far = {},
  turns = [0, 0, 0, 0];
let closest = Infinity,
  where = null,
  before = traffic.stats();
for (; t < 10800; t += 0.5) {
  traffic.advance(0.5);
  const now = traffic.stats();
  now.trains.forEach((a, i) => {
    const was = before.trains[i];
    if (a.kind === 'passenger' && was.v > 0 && a.v === 0) calls[i] = (calls[i] || 0) + 1;
    if (a.s < was.s - 1000) starts[i] = (starts[i] || 0) + 1;
    assert.ok(a.v <= 13.1 && a.v >= 0, `train ${i} at ${a.v} m/s`);
  });
  now.boats.forEach((b, i) => {
    far[i] = Math.max(far[i] || 0, b.s);
    if (before.boats[i].s > 20 && b.s <= 20) turns[i]++;
    assert.ok(b.at[1] > -4 && b.at[1] < 1.4, `barge ${i} at height ${b.at[1]}`);
  });
  if (t % 5 === 0) {
    // Vehicles of different trains, middle to middle, on the same level.
    const cars = traffic.cars();
    for (let i = 0; i < cars.length; i++)
      for (let j = i + 1; j < cars.length; j++) {
        const [a, b] = [now.trains[i], now.trains[j]];
        if (Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) > a.long + b.long + 20) continue;
        for (const p of cars[i])
          for (const q of cars[j]) {
            const d = Math.hypot(p[0] - q[0], p[2] - q[2]);
            if (Math.abs(p[1] - q[1]) < 3 && d < closest) [closest, where] = [d, [t, i, j, p.map(Math.round)]];
          }
      }
  }
  before = now;
}
console.log('station calls', calls, 'fresh starts', starts, 'barges went', far, 'and returned', turns);
console.log('closest vehicles of two trains', closest.toFixed(2), 'm', JSON.stringify(where));
assert.ok(closest > 2.8, 'two trains touch');
for (let i = 0; i < 6; i++) assert.ok(calls[i] >= 12 && starts[i] >= 2, `train ${i} is stuck`);
for (let i = 6; i < 10; i++) assert.ok(starts[i] >= 2, `goods train ${i} is stuck`);
turns.forEach((n, i) => assert.ok(n >= 10, `barge ${i} did not come back with the ebb`));

const track = process.argv[2] || '.world-bake/full/track.json';
if (existsSync(track)) {
  // Distance from the middle of each route's points to the nearest drawn track, in plan.
  const near = new Map(),
    key = (x, z) => `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
  for (const layer of JSON.parse(readFileSync(track)))
    for (let i = 0; i < layer.rails.length; i += 6) {
      const [ax, az, ay, bx, bz, by] = layer.rails.slice(i, i + 6),
        n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
      for (let k = 0; k <= n; k++) {
        const p = [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, ay + ((by - ay) * k) / n];
        (near.get(key(p[0], p[1])) || near.set(key(p[0], p[1]), []).get(key(p[0], p[1]))).push(p);
      }
    }
  for (const [name, line] of Object.entries(data.lines)) {
    let at = [0, 0, 0],
      off = 0,
      total = 0,
      worst = 0,
      high = 0;
    for (let i = 0; i < line.points.length; i += 3) {
      at = at.map((v, k) => v + line.points[i + k]);
      const [x, y, z] = at.map((v) => v / 100);
      let best = [99, 0];
      for (let a = -1; a < 2; a++)
        for (let b = -1; b < 2; b++)
          for (const p of near.get(key(x + a * 10, z + b * 10)) || []) {
            const d = Math.hypot(p[0] - x, p[1] - z);
            if (d < best[0]) best = [d, Math.abs(p[2] - y)];
          }
      total++;
      if (best[0] > 0.75) off++;
      else high = Math.max(high, best[1]);
      worst = Math.max(worst, best[0]);
    }
    console.log(
      `${name}: ${total} points, ${off} off the track (${worst.toFixed(1)} m at most), height within ${high.toFixed(2)} m`
    );
    assert.ok(off / total < 0.02, `${name} leaves the track`);
  }
}
console.log('traffic ok');
