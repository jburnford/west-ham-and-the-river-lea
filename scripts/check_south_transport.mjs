// Streets and railways of the south: on the ground, complete, and in the streamed world.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const path = (f) => new URL(`../docs/${f}`, import.meta.url),
  data = JSON.parse(readFileSync(path('data/south-transport.json'))),
  world = JSON.parse(readFileSync(path('world/data/world.json'))),
  floats = (f) => {
    const b = readFileSync(path(`data/${f}`));
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  };
assert.ok(data.roadAreaM2 > 3e5 && data.trackMetres > 2e4);
const rails = floats('south-transport.rails.f32');
for (let i = 0; i < rails.length; i += 6) {
  const [ax, az, ay, bx, bz, by] = rails.subarray(i, i + 6),
    grade = Math.abs(by - ay) / Math.max(1, Math.hypot(bx - ax, bz - az));
  assert.ok(ay > -2.5 && ay < 7, `rail at ${ax}, ${az} stands at ${ay}`);
  assert.ok(grade < 0.75, `rail at ${ax}, ${az} is too steep`);
}
// Streets reach the places a visitor would look for.
const inRing = (x, z, ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
      if (
        ring[i][1] > z !== ring[j][1] > z &&
        x < ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]
      )
        inside = !inside;
    return inside;
  },
  onRoad = (x, z) => data.roadPolygons.some(([o, ...h]) => inRing(x, z, o) && !h.some((r) => inRing(x, z, r)));
for (const [name, x, z] of [
  ['Barking Road', 760, 1455],
  ['Victoria Dock Road', 640, 1960],
  ['North Woolwich Road, Silvertown', 2560, 3048],
]) {
  let found = false;
  for (let dx = -20; dx <= 20; dx += 4) for (let dz = -20; dz <= 20; dz += 4) found ||= onRoad(x + dx, z + dz);
  assert.ok(found, `${name} is missing`);
}
// Each street is drawn, unbroken, along its whole centreline.
assert.ok(data.streets.length > 280, `only ${data.streets.length} streets`);
const broken = [];
assert.ok(data.plots.buildings < 200, `${data.plots.buildings} mapped buildings are still marks on the ground`);
for (const { name, route } of data.streets)
  for (let i = 1; i < route.length; i++) {
    const [[ax, az], [bx, bz]] = [route[i - 1], route[i]],
      steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 5);
    for (let k = 1; k < steps; k++) {
      const x = ax + ((bx - ax) * k) / steps,
        z = az + ((bz - az) * k) / steps;
      if (z > 590 && !onRoad(x, z)) broken.push(`${name} at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
  }
assert.deepEqual(broken, [], 'streets with gaps');
for (const id of ['canning-town', 'thames-wharf-sidings', 'silvertown-streets', 'coal-depot', 'premier-mills'])
  assert.ok(
    world.views.some((v) => v.id === id),
    `${id} is not in the Go to list`
  );
console.log(
  `south: ${(data.roadAreaM2 / 1e4).toFixed(0)} ha of street, ${(data.trackMetres / 1000).toFixed(0)} km of track ok`
);
