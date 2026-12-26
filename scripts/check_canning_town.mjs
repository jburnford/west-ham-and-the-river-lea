// The houses, pubs and stations of Canning Town and Custom House reached the streamed world, clear of the railway and the streets.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/${f}`, import.meta.url)));
const south = read('data/south-transport.json'),
  labels = read('world/labels.json'),
  world = read('world/data/world.json');
const list = labels.labels ?? labels;
const near = (px, pz, [ax, az], [bx, bz]) => {
  const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))); // prettier-ignore
  return Math.hypot(ax + t * (bx - ax) - px, az + t * (bz - az) - pz);
};
const branch = south.railRoutes.filter((r) => /Woolwich branch/.test(r.name ?? ''));
const ids = world.views.map((v) => v.id);
assert.equal(new Set(ids).size, ids.length, `two views share an id: ${ids.filter((id, i) => ids.indexOf(id) !== i)}`);
for (const [file, houses, shops, pubs, stations, places, highest = 7] of [
  // prettier-ignore
  ['canning-town', 6500, 200, 63, 2, [[614, 1742], [885, 1942], [1130, 1010], [298, 1438], [989, 2262]]],
  // prettier-ignore
  ['custom-house', 2300, 80, 10, 1, [[1613, 1898], [1800, 2170], [2480, 2100], [1540, 1030], [1920, 678]], 7.1], // the highest stand on the street's climb to its bridge over the outfall sewer
  // prettier-ignore
  ['plaistow', 5200, 350, 16, 0, [[1480, 60], [2050, 240], [430, -300], [1150, -420]], 9],
  // prettier-ignore
  ['upton', 2700, 60, 5, 0, [[1600, -1150], [2050, -1000], [1450, -800]], 11],
  // prettier-ignore
  ['stratford', 4900, 300, 27, 0, [[20, -1100], [-420, -760], [480, -650], [700, -1330]], 11],
  // prettier-ignore
  ['stratford-new-town', 2700, 200, 14, 0, [[-180, -2050], [200, -1600], [330, -1880]], 12],
  // prettier-ignore
  ['forest-gate', 5200, 250, 15, 0, [[1600, -2050], [2200, -2090], [1230, -1950], [1080, -2300]], 14],
  // prettier-ignore
  ['hackney-wick', 2000, 90, 11, 0, [[-1900, -1480], [-1720, -1050], [-1700, -720]], 12],
  // prettier-ignore
  ['bow', 1500, 200, 17, 0, [[-1250, 480], [-1130, 260], [-880, 400]], 14],
  // prettier-ignore
  ['bromley', 2500, 250, 13, 0, [[-1000, 1400], [-800, 900], [-1350, 900]], 14],
  // prettier-ignore
  ['poplar', 3500, 350, 39, 0, [[-600, 1850], [-650, 2250], [-450, 2700], [350, 2130]], 9],
]) {
  const town = read(`data/${file}.json`);
  assert.ok(town.houses.length > houses && town.houses.filter((h) => h.shop).length > shops);
  for (const h of town.houses) {
    assert.ok(h.y > -1.5 && h.y < highest && h.foot < h.y, `a house at ${h.at} stands at ${h.y}`);
    assert.ok(h.street < 48, `a house at ${h.at} faces no street`);
  }
  assert.equal(town.pubs.length, pubs);
  assert.equal(town.stations.length, stations);
  for (const { name, centre } of town.pubs.filter((p) => p.name)) {
    const over = (l) => Math.hypot(l.at[0] - centre[0], l.at[2] - centre[1]) < 15;
    assert.ok(
      list.some((l) => l.text === name.split(', ')[0] && over(l)),
      `${name} has no label over it`
    );
  }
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
  // No view starts below the doorsteps around it.
  for (const { id, position } of town.views) {
    const [x, y, z] = position;
    const doors = town.houses.filter((h) => Math.hypot(h.at[0] - x, h.at[1] - z) < 60).map((h) => h.y);
    assert.ok(!doors.length || y > Math.max(...doors) + 1.5, `${id} starts at ${y}, below the street`);
  }
  // Every tile the houses stand on has something as tall as a house, near and far.
  for (const [level, size] of [
    [0, 250],
    [1, 250],
    [2, 500],
  ])
    for (const [x, z] of places) {
      const tile = world.tiles.find(
        (t) => t.level === level && t.x === Math.floor(x / size) && t.z === Math.floor(z / size)
      );
      assert.ok(tile && tile.box[4] > 6, `no houses at level ${level} around ${x},${z}`);
    }
  console.log(`${file}: ${town.houses.length} houses, ${town.pubs.length} pubs, ${town.stations.length} stations ok`);
}
