// West Ham Park: its trees, walks and gates as the register reads them, and all of it in the streamed world.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const file = (f) => new URL(`../${f}`, import.meta.url);
const data = JSON.parse(readFileSync(file('docs/data/west-ham-park.json'))),
  bytes = readFileSync(file(`docs/data/${data.trees.file}`)),
  plants = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
assert.equal(plants.length, data.trees.count * 6);
const count = [0, 0, 0];
for (let i = 0; i < plants.length; i += 6) count[plants[i + 5]]++;
assert.ok(count[0] > 1100 && count[1] > 30 && count[2] > 200, `trees ${count}`);

// Nothing grows in a gateway or inside a building.
const near = (x, z, r) => {
  for (let i = 0; i < plants.length; i += 6) if (Math.hypot(plants[i] - x, plants[i + 1] - z) < r) return true;
  return false;
};
for (const g of data.gates) assert.ok(!near(...g.at, g.carriage / 2), `a tree stands in ${g.name}`);
assert.ok(!near(...data.bandstand.at, data.bandstand.size[0]), 'a tree stands in the bandstand');
assert.ok(!near(...data.refreshment.at, data.refreshment.size[0]), 'a tree stands in the refreshment house');

// Every gate is open: no railing crosses its carriage way.
for (const g of data.gates)
  for (const line of data.railings)
    for (const [x, z] of line)
      assert.ok(Math.hypot(x - g.at[0], z - g.at[1]) > g.carriage / 2 - 0.3, `a railing crosses ${g.name}`);
console.log(`west ham park ok: ${count[0]} trees, ${count[1]} firs, ${count[2]} bushes`);
