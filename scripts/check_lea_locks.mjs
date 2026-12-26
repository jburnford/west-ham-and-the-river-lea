// The locks: gates that fit their chambers and meet in a point, dug chambers under water, and nothing left of the ground across an overfall.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { digLocks } from '../docs/lea-locks.js';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/data/${f}`, import.meta.url))),
  { locks } = read('lea-locks.json'),
  far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
assert.deepEqual(
  locks.map((l) => l.id),
  ['old-ford', 'old-ford-flood', 'bow', 'marshgate', 'waterworks', 'bromley', 'bottom']
);
let pairs = 0;
for (const { name, coping, gates, bridges } of locks) {
  assert.ok(coping > 1.5 && coping < 3.2, `${name}: coping at ${coping}`);
  for (const { line, wet } of gates) {
    const [a, apex, b] = line,
      [p, q] = [far(a, apex), far(apex, b)];
    assert.ok(Math.max(p, q) / Math.min(p, q) < 1.7, `${name}: leaves of ${p.toFixed(1)} and ${q.toFixed(1)} m`);
    assert.ok(p + q > far(a, b) + 0.05, `${name}: a pair of gates that does not point upstream`);
    assert.ok(wet > 0.4 || name === 'Bow Tidal Lock', `${name}: a gate on dry land`);
    pairs++;
  }
  for (const { rise } of bridges) assert.ok(rise > 0.5, `${name}: a footbridge too low for the gates`);
}

// A flat piece of ground over every chamber and overfall is dug below its water; ground outside is left alone.
const spots = locks.flatMap((l) => [
  ...l.chambers.map((c) => [c.ring, c.bed, c.water]),
  ...l.aprons.map((a) => [a.dig, -2.4, -2]),
]);
assert.ok(spots.length >= 4);
for (const [ring, bed, water] of spots) {
  const xs = ring.map((p) => p[0]),
    zs = ring.map((p) => p[1]),
    p = [];
  for (let x = Math.min(...xs) - 3; x <= Math.max(...xs) + 3; x++)
    for (let z = Math.min(...zs) - 3; z <= Math.max(...zs) + 3; z++) p.push(x, 1.5, z);
  const positions = new Float32Array(p),
    connections = [{ id: 'bow-locks', polygons: [[[]]] }];
  digLocks({
    leaLocks: { locks },
    riverNetwork: { positions, reviewedConnections: { connections }, tide: { polygons: [] } },
  });
  let dug = 0;
  for (let i = 1; i < positions.length; i += 3) if (positions[i] < 1.5) dug++;
  assert.ok(dug > 20 && dug < positions.length / 3 - 20, `dug ${dug} of ${positions.length / 3}`);
  assert.ok(bed < water - 0.3, 'a chamber as shallow as its water');
  assert.equal(connections[0].polygons.length, 0);
}
console.log(`lea locks ok: ${locks.length} places, ${pairs} pairs of gates`);
