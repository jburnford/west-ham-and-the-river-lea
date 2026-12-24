// The streets of Silvertown reached the streamed world, with their landmarks and a clear railway through the station.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/${f}`, import.meta.url)));
const town = read('data/silvertown-town.json'),
  south = read('data/south-transport.json'),
  world = read('world/data/world.json');
assert.ok(town.houses.length > 1000 && town.houses.filter((h) => h.bay).length > 400);
assert.deepEqual(
  town.pubs.map((p) => p.name).filter(Boolean).sort(),
  ['Graving Dock Tavern', 'Railway Hotel', 'Royal Albert', 'Royal Arms']
); // prettier-ignore
// Houses stand at a sensible level and never more than a street's width from one.
for (const h of town.houses) {
  assert.ok(h.y > -1 && h.y < 4.5 && h.foot < h.y, `a house at ${h.at} stands at ${h.y}`);
  assert.ok(h.street < 45, `a house at ${h.at} faces no street`);
}
// The platforms leave room for trains.
const near = (px, pz, [ax, az], [bx, bz]) => {
  const t = Math.max(
    0,
    Math.min(1, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))
  );
  return Math.hypot(ax + t * (bx - ax) - px, az + t * (bz - az) - pz);
};
const branch = south.railRoutes.filter((r) => /Woolwich branch/.test(r.name ?? ''));
assert.ok(branch.length);
let least = 99;
for (const { ring } of town.station.platforms)
  for (const [x, z] of ring)
    for (const { route } of branch) for (let i = 1; i < route.length; i++) least = Math.min(least, near(x, z, route[i - 1], route[i])); // prettier-ignore
assert.ok(least > 2.9 && least < 8, `a platform is ${least.toFixed(1)} m from the middle of the line`);
for (const { id } of town.views)
  assert.ok(
    world.views.some((v) => v.id === id),
    `${id} is not in the Go to list`
  );
const at = (x, z) =>
  world.tiles.find((t) => t.level === 0 && t.x === Math.floor(x / 250) && t.z === Math.floor(z / 250));
assert.ok(at(2996, 3038).box[4] > 28, 'the church tower is missing');
console.log(`silvertown town: ${town.houses.length} houses, ${town.pubs.length} pubs ok`);
