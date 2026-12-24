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
// The silos stand on the piers, clear of the dock.
const dock = read('data/royal-docks.json').waterPolygons;
const inside = (px, pz, ring) => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j]; // prettier-ignore
    if (az > pz !== bz > pz && px < ((bx - ax) * (pz - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};
assert.equal(town.silos.length, 4);
for (const { x, z, side, turn } of town.silos) {
  const c = Math.cos((turn * Math.PI) / 180) * (side / 2), s = Math.sin((turn * Math.PI) / 180) * (side / 2); // prettier-ignore
  for (const u of [-1, -0.5, 0, 0.5, 1])
    for (const v of [-1, 1])
      for (const [px, pz] of [[x + u * c - v * s, z + u * s + v * c], [x + v * c - u * s, z + v * s + u * c]]) // prettier-ignore
        assert.ok(!dock.some(([outer, ...holes]) => inside(px, pz, outer) && !holes.some((h) => inside(px, pz, h))), `a silo at ${x},${z} stands in the dock`); // prettier-ignore
}
// The roofs of the big sheds run square to their walls.
for (const b of town.buildings) {
  let long = 0, area = 0, skew = 0; // prettier-ignore
  b.footprint.forEach(([ax, az], i) => {
    const [bx, bz] = b.footprint[(i + 1) % b.footprint.length], n = Math.hypot(bx - ax, bz - az); // prettier-ignore
    const off = (((Math.atan2(bz - az, bx - ax) * 180) / Math.PI - b.rotation + 45) % 90 + 90) % 90 - 45; // prettier-ignore
    long += n;
    area += (ax * bz - bx * az) / 2;
    if (Math.abs(off) > 6) skew += n;
  });
  assert.ok(Math.abs(area) < 700 || skew / long < 0.3, `the roof of ${b.name} runs across its walls`);
}
const at = (x, z) =>
  world.tiles.find((t) => t.level === 0 && t.x === Math.floor(x / 250) && t.z === Math.floor(z / 250));
assert.ok(at(2996, 3038).box[4] > 28, 'the church tower is missing');
console.log(`silvertown town: ${town.houses.length} houses, ${town.pubs.length} pubs ok`);
