// Canning Town's houses, pubs and stations reached the streamed world, clear of the railway and the streets.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/${f}`, import.meta.url)));
const town = read('data/canning-town.json'),
  south = read('data/south-transport.json'),
  labels = read('world/labels.json'),
  world = read('world/data/world.json');
assert.ok(town.houses.length > 6500 && town.houses.filter((h) => h.shop).length > 200);
for (const h of town.houses) {
  assert.ok(h.y > -1.5 && h.y < 7 && h.foot < h.y, `a house at ${h.at} stands at ${h.y}`);
  assert.ok(h.street < 45, `a house at ${h.at} faces no street`);
}
assert.equal(town.pubs.length, 63);
const list = labels.labels ?? labels;
for (const { name, centre } of town.pubs.filter((p) => p.name)) {
  const label = list.find((l) => l.text === name);
  assert.ok(label && Math.hypot(label.at[0] - centre[0], label.at[2] - centre[1]) < 15, `${name} has no label over it`);
}
const near = (px, pz, [ax, az], [bx, bz]) => {
  const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))); // prettier-ignore
  return Math.hypot(ax + t * (bx - ax) - px, az + t * (bz - az) - pz);
};
const branch = south.railRoutes.filter((r) => /Woolwich branch/.test(r.name ?? ''));
for (const { name, platforms } of town.stations) {
  let least = 99;
  for (const { ring } of platforms)
    for (const [x, z] of ring)
      for (const { route } of branch) for (let i = 1; i < route.length; i++) least = Math.min(least, near(x, z, route[i - 1], route[i])); // prettier-ignore
  assert.ok(
    platforms.length === 2 && least > 2.9 && least < 8,
    `${name}: a platform is ${least.toFixed(1)} m from the line`
  );
}
for (const { id } of town.views) assert.ok(world.views.some((v) => v.id === id), `${id} is not in the Go to list`); // prettier-ignore
// Every tile the houses stand on has something as tall as a house, near and far.
for (const [level, size] of [
  [0, 250],
  [1, 250],
  [2, 500],
])
  // prettier-ignore
  for (const [x, z] of [[614, 1742], [885, 1942], [1130, 1010], [298, 1438], [989, 2262]]) { // prettier-ignore
    const tile = world.tiles.find((t) => t.level === level && t.x === Math.floor(x / size) && t.z === Math.floor(z / size));
    assert.ok(tile && tile.box[4] > 6, `no houses at level ${level} around ${x},${z}`);
  }
console.log(
  `canning town: ${town.houses.length} houses, ${town.pubs.length} pubs, ${town.stations.length} stations ok`
);
