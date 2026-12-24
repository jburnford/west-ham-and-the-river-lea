// The wharves west of Silvertown reached the streamed world: works, towers and chimneys, and a lock open to the river.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/${f}`, import.meta.url)));
const works = read('data/victoria-wharves.json'),
  docks = read('data/royal-docks.json'),
  world = read('world/data/world.json');
const inRing = (x, z, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    if (
      ring[i][1] > z !== ring[j][1] > z &&
      x < ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]
    )
      inside = !inside;
  return inside;
};
const within = (polygons, x, z) => polygons.some(([o, ...h]) => inRing(x, z, o) && !h.some((r) => inRing(x, z, r)));
for (const firm of ['Odams', 'Gibbs', 'Clyde Wharf', 'Farmer'])
  assert.ok(works.buildings.filter((b) => b.name.startsWith(firm)).length >= 8, `${firm}: few buildings`);
assert.ok(works.structures.some((c) => c.height === 76.2) && works.towers.length > 10);
for (const [, , a, , , b, , quay] of works.walls)
  if (quay) assert.ok(Math.min(a, b) > 1.578 + 0.3, 'a wharf stands too near high water');
// The dock holds its water up to the outer gate; outside it the river comes in.
assert.ok(
  within(docks.waterPolygons, 1000, 2806) && !within(docks.waterPolygons, 945, 2835),
  'the lock ends at its gates'
);
assert.ok(within(works.envelope, 945, 2835) && !within(works.yards, 945, 2835), 'the entrance is open');
for (const { id } of works.views)
  assert.ok(
    world.views.some((v) => v.id === id),
    `${id} is not in the Go to list`
  );
const at = (x, z) =>
  world.tiles.find((t) => t.level === 0 && t.x === Math.floor(x / 250) && t.z === Math.floor(z / 250));
assert.ok(at(1137, 2982).box[4] > 75, 'the 250 ft chimney is missing');
console.log(`victoria wharves: ${works.buildings.length} buildings, ${works.towers.length} towers ok`);
