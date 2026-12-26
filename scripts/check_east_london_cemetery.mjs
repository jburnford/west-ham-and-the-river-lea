// East London Cemetery: its size, its drives kept clear, and nothing growing or buried in a gateway or a building.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const file = (f) => new URL(`../${f}`, import.meta.url);
const data = JSON.parse(readFileSync(file('docs/data/east-london-cemetery.json')));
const floats = (f) => {
  const b = readFileSync(file(`docs/data/${f}`));
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const graves = floats(data.graves.file),
  plants = floats(data.plants.file);
assert.equal(graves.length, data.graves.count * 6);
assert.equal(plants.length, data.plants.count * 6);
assert.ok([...graves, ...plants].every(Number.isFinite), 'a grave or plant has no height');
assert.ok(data.acres > 26 && data.acres < 34, `${data.acres} acres; the company gives about 33 today`);

const inside = (ring, x, z) => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i],
      [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};
const drives = data.surfaces.drives,
  p = floats(drives.positionFile),
  b = readFileSync(file(`docs/data/${drives.indexFile}`)),
  index = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
const cells = new Map();
for (let i = 0; i < index.length; i += 3) {
  const t = [0, 1, 2].map((k) => [p[index[i + k] * 3], p[index[i + k] * 3 + 2]]);
  const [x, z] = [0, 1].map((k) => t.map((v) => Math.floor(v[k] / 5)));
  for (let a = Math.min(...x); a <= Math.max(...x); a++)
    for (let c = Math.min(...z); c <= Math.max(...z); c++)
      cells.set(`${a},${c}`, [...(cells.get(`${a},${c}`) ?? []), t]);
}
const onDrive = (x, z) => (cells.get(`${Math.floor(x / 5)},${Math.floor(z / 5)}`) ?? []).some((t) => inside(t, x, z));
for (const [what, rows] of [
  ['grave', graves],
  ['plant', plants],
])
  // prettier-ignore
  for (let i = 0; i < rows.length; i += 6) {
    const [x, z] = [rows[i], rows[i + 1]];
    assert.ok(!onDrive(x, z), `a ${what} on a drive at ${x},${z}`);
    for (const ring of [data.lodge.ring, ...data.chapels.map((c) => c.ring)]) assert.ok(!inside(ring, x, z), `a ${what} in a building at ${x},${z}`); // prettier-ignore
  }

// The chapels are the right way round: the plan prints Church of England on the eastern one.
const [church, chapel] = ['England', 'Nonconformist'].map((n) => data.chapels.find((c) => c.name.includes(n)));
assert.ok(church.at[0] > chapel.at[0], 'the Church of England chapel is the eastern one');
assert.equal(data.piers.length, 4);
console.log(`east london cemetery ok: ${data.graves.count} graves, ${data.plants.count} plants`);
