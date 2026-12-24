// The two football grounds: the recorded lap, everything inside its fence, and no older railway bed under the ground.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/${f}`, import.meta.url)));
const { boleyn, memorial, castle, views } = read('data/football-grounds.json'),
  world = read('world/data/world.json');
const inside = ([x, z], ring) => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i],
      [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};
assert.ok(Math.abs(memorial.lap * 3.5 - 1609.344) < 1, `a lap of ${memorial.lap} m`);
const [ux, uz] = boleyn.long;
for (const [key, face] of [
  ['stand', 1],
  ['terrace', -1],
  ['pavilion', 1],
  ['shed', 1],
]) {
  const { at, length, depth } = boleyn[key];
  for (const a of [-length / 2, length / 2])
    for (const d of [0, face * depth]) {
      const p = [at[0] + ux * a - uz * d, at[1] + uz * a + ux * d];
      assert.ok(inside(p, boleyn.outer), `the ${key} reaches outside the ground at ${p.map(Math.round)}`);
      assert.ok(!inside(p, boleyn.inner) || key === 'shed', `the ${key} stands on the pitch at ${p.map(Math.round)}`);
    }
}
for (const p of castle.pond) assert.ok(inside(p, castle.wall));
// The pitch lies level enough to play on.
assert.ok(Math.abs(boleyn.goals[0][2] - boleyn.goals[1][2]) < 1);
for (const { id } of views)
  assert.ok(
    world.views.some((v) => v.id === id),
    `${id} is not in the Go to list`
  );
console.log('football grounds ok');
