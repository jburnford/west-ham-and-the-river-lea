// Walking in the streamed world: walls hold, bridges carry, water and drops stop you. Uses the published tiles.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSolidWorld, landingNear, surfaceAt, walk, BODY, pushOut } from '../docs/world/walk.js';

const dir = new URL('../docs/world/data/', import.meta.url),
  world = JSON.parse(readFileSync(new URL('world.json', dir))),
  solid = createSolidWorld({
    world,
    fetchTile: async (t) => {
      const b = readFileSync(new URL(t.file, dir));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
    },
  });

// The sewer bridge: stand on its deck, walk along it, and do not fall off the side.
let w = await solid.enter(0, 0);
const deck = surfaceAt(w, 0, 0).floor;
assert.ok(Math.abs(deck - world.sewer.height) < 0.4, `deck at ${deck}`);
const across = walk(w, [0, deck, 0], 0, 30);
assert.ok(Math.abs(across[1] - deck) < 0.6 && across[2] < 12, `walked off the bridge to ${across}`);

// Walk straight at Abbey Mills from the south for 60 m: stopped at its wall, still outside it.
w = await solid.enter(-183, 30);
let visitor = landingNear(w, -183, 45);
for (let i = 0; i < 120; i++) visitor = walk(w, visitor, 0, -0.5);
console.log(`abbey mills from the south: stopped at ${visitor.map((v) => v.toFixed(1))}`);
assert.ok(visitor[2] < 32 && visitor[2] > 0, 'the pumping station did not stop the visitor');
// Eaves and a corner turret overhang the wall, so look back rather than up: indoors there would be a wall in the way.
for (let t = 0; t < 1; t += 0.0005) {
  const [x, z] = [visitor[0] + (-183 - visitor[0]) * t, visitor[2] + (45 - visitor[2]) * t],
    clear = pushOut(w, x, z, visitor[1], 0.04);
  assert.ok(
    clear && Math.hypot(clear[0] - x, clear[1] - z) < 0.01,
    `a wall stands between the visitor and the way in, at ${z}`
  );
}
// And the wall is right there, all the way across: nobody gets further in by trying either side.
for (let x = -186; x <= -180; x += 0.5) {
  let other = landingNear(w, x, 20);
  for (let i = 0; i < 60; i++) other = walk(w, other, 0, -0.5);
  assert.ok(other[2] > 3, `walked into the building at x ${x}: ${other}`);
}

// Walk at every building from 16 directions at each place. Nobody may end up inside a wall or through one.
const places = [
  ['abbey mills', -183, -10],
  ['three mills', -527, 401],
  ['terraces', -540, -225],
  ['city mills', -745, -330],
  ['gasworks', -214, -345],
];
let walks = 0,
  stopped = 0;
for (const [name, x, z] of places) {
  const started = performance.now();
  w = await solid.enter(x, z);
  const start = landingNear(w, x, z);
  assert.ok(start, `nowhere to land at ${name}`);
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8;
    let at = start;
    for (let i = 0; i < 40; i++) {
      const next = walk(w, at, Math.cos(a) * 0.5, Math.sin(a) * 0.5);
      assert.ok(Math.hypot(next[0] - at[0], next[2] - at[2]) < 1.2, `${name}: jumped`);
      assert.ok(Math.abs(next[1] - at[1]) < 5 * BODY.step, `${name}: rose or fell`);
      const clear = pushOut(w, next[0], next[2], next[1]);
      assert.ok(
        clear && Math.hypot(clear[0] - next[0], clear[1] - next[2]) < 0.02,
        `${name}: inside a wall at ${next}`
      );
      at = next;
    }
    walks++;
    if (Math.hypot(at[0] - start[0], at[2] - start[2]) < 18) stopped++;
  }
  console.log(
    `${name}: lands at ${start.map((v) => v.toFixed(1))}, ${w.triangles} triangles, ${Math.round(performance.now() - started)} ms`
  );
}
assert.ok(stopped > 10, 'nothing stopped anyone');
console.log(`${walks} walks, ${stopped} stopped or turned by walls, water or drops`);
