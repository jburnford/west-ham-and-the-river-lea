// The river front east of John Knight's reached the streamed world: works, tanks, ponds and tall chimneys in their places.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/${f}`, import.meta.url)));
const world = read('world/data/world.json');
const at = (x, z) =>
  world.tiles.find((t) => t.level === 0 && t.x === Math.floor(x / 250) && t.z === Math.floor(z / 250));
const expected = {
  'silvertown-wharves': {
    firms: { Turner: 12, Moreland: 4, 'Brunner Mond': 18, Minoco: 14, Alizarine: 14, 'Burt Boulton': 22, 'Spencer Chapman': 15 },
    chimneys: [[61, 2500, 3114], [45.7, 2010.6, 3188.6]],
  },
  'thames-refinery': {
    firms: { 'CWS mill': 6, Keiller: 20, 'Rubber works': 38, Tate: 34 },
    chimneys: [[61, 2826.8, 3291], [58, 3335, 3271]],
  },
}; // prettier-ignore
for (const [name, { firms, chimneys }] of Object.entries(expected)) {
  const yard = read(`data/${name}.json`);
  for (const [firm, least] of Object.entries(firms)) {
    const found = yard.buildings.filter((b) => b.name.startsWith(firm)).length;
    assert.ok(found >= least, `${firm}: ${found} buildings`);
  }
  for (const [height, x, z] of chimneys) {
    assert.ok(
      yard.structures.some((c) => c.height === height && Math.hypot(c.x - x, c.z - z) < 5),
      `${height} m chimney`
    );
    assert.ok(at(x, z).box[4] > height, `the ${height} m chimney near ${x}, ${z} is missing from the world`);
  }
  // River walls; the rims of the ponds inland may lie lower.
  const rims = yard.ponds.flatMap(({ rings }) => rings.flat(2));
  const atPond = (x, z) =>
    rims.some(([ax, az], i) => {
      const [bx, bz] = rims[(i + 1) % rims.length],
        t = Math.max(
          0,
          Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1))
        );
      return Math.hypot(ax + t * (bx - ax) - x, az + t * (bz - az) - z) < 1;
    });
  for (const [ax, az, a, bx, bz, b, , quay] of yard.walls)
    if (quay && !atPond((ax + bx) / 2, (az + bz) / 2))
      assert.ok((a + b) / 2 > 1.578 + 0.3, `a wharf stands too near high water at ${ax}, ${az}`);
  for (const { level, floor, dry } of yard.ponds) assert.ok(dry ? level > -2 : level > floor + 1, 'a pond is empty');
  for (const { id } of yard.views)
    assert.ok(
      world.views.some((v) => v.id === id),
      `${id} is not in the Go to list`
    );
  console.log(
    `${name}: ${yard.buildings.length} buildings, ${yard.structures.length} chimneys, ${yard.tanks.length} tanks ok`
  );
}
