// The main lines: complete across the borough, carried past its edge, clear under every bridge, level at every crossing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const path = (f) => new URL(`../docs/${f}`, import.meta.url),
  read = (f) => JSON.parse(readFileSync(path(f))),
  floats = (f, Type = Float32Array) => {
    const b = readFileSync(path(`data/${f}`));
    return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  },
  data = read('data/borough-railways.json'),
  south = read('data/south-transport.json'),
  world = read('world/data/world.json');
assert.equal(data.lines.length, 9);
assert.equal(data.bridges.length, 18);
// Every line runs well past the borough (x -1,500 to 2,900; z -2,800 to 3,700), so that it fades instead of stopping.
const ends = data.lines.map((l) => [l.id, l.route.at(-1)]),
  past = ([x, , ,], z) => Math.max(-1500 - x, x - 2900, -2800 - z, z - 3700);
for (const [id, end] of ends.filter(([id]) => id !== 'bow-extension'))
  // which joins two others
  assert.ok(
    past(end, end[1]) > (id === 'blackwall-west' ? 800 : 1000),
    `${id} stops ${past(end, end[1])} m from the borough`
  );
for (const [name, least] of [
  ['Beckton branch', 4400],
  ['Royal Albert Dock Railway', 4800],
  ['Woolwich branch, Connaught Road to Silvertown', 4300],
]) {
  const reach = Math.max(...south.railRoutes.filter((r) => r.name === name).flatMap((r) => r.route.map((p) => p[0])));
  assert.ok(reach > least, `${name} ends at ${reach}`);
}
// The ground lies below the rails everywhere on it, and bridges leave room for an engine.
const p = floats(data.surfaces.ground.positionFile),
  index = floats(data.surfaces.ground.indexFile, Uint32Array),
  cells = new Map(),
  size = 40;
for (let i = 0; i < index.length; i += 3) {
  const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3],
    xs = [p[a], p[b], p[c]],
    zs = [p[a + 2], p[b + 2], p[c + 2]];
  for (let x = Math.floor(Math.min(...xs) / size); x <= Math.max(...xs) / size; x++)
    for (let z = Math.floor(Math.min(...zs) / size); z <= Math.max(...zs) / size; z++) {
      const k = `${x},${z}`;
      cells.has(k) ? cells.get(k).push(i) : cells.set(k, [i]);
    }
}
const ground = (x, z) => {
  for (const i of cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? []) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3],
      d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]),
      u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d,
      v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1];
  }
  return null;
};
const rails = floats('borough-railways.rails.f32'),
  buried = [];
let on = 0;
for (let i = 0; i < rails.length; i += 6) {
  const x = (rails[i] + rails[i + 3]) / 2,
    z = (rails[i + 1] + rails[i + 4]) / 2,
    y = (rails[i + 2] + rails[i + 5]) / 2,
    g = ground(x, z);
  if (g === null) continue;
  on++;
  if (g > y - 0.1) buried.push(`${x.toFixed(0)},${z.toFixed(0)} by ${(g - y).toFixed(2)}`);
}
assert.ok(on > 4000, `only ${on} lengths of rail on the new ground`);
assert.deepEqual(buried.slice(0, 12), [], `${buried.length} lengths of rail under the ground`);
for (const b of data.bridges) {
  assert.ok(b.deck - 0.8 - b.formation > 4, `${b.name} is too low`);
  for (const t of b.tracks) assert.ok(t > b.span[0] + 1 && t < b.span[1] - 1, `${b.name} misses a track`);
}
// Level crossings: the rails cross at the road's own level.
assert.equal(south.crossings.length, 8);
const steel = floats('south-transport.rails.f32');
for (const c of south.crossings.filter((c) => c.name !== 'Abbey Road'))
  for (const line of c.tracks) {
    const [x, z] = line[Math.floor(line.length / 2)];
    let best = [Infinity];
    for (let i = 0; i < steel.length; i += 6) {
      const [ax, az, ay, bx, bz, by] = steel.subarray(i, i + 6),
        l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1,
        t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2)),
        d = Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z);
      if (d < best[0]) best = [d, ay + (by - ay) * t];
    }
    assert.ok(best[0] < 0.5 && Math.abs(best[1] - c.level) < 0.3, `${c.name}: rail at ${best[1]}, road at ${c.level}`);
  }
for (const v of data.views)
  assert.ok(
    world.views.some((w) => w.id === v.id),
    `${v.id} is not in the Go to list`
  );
console.log(
  `main lines: ${(data.trackMetres / 1000).toFixed(0)} km of track, ${data.bridges.length} bridges, ${south.crossings.length} level crossings ok`
);
