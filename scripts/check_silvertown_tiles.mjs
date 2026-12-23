// Check what the visitor downloads, independently of the assembled scene.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from '../docs/vendor/three/addons/meshopt_decoder.module.js';
import { buildWindow, decodeSolid, surfaceAt } from '../docs/world/walk.js';

const read = (file) => readFileSync(new URL('../docs/' + file, import.meta.url));
const world = JSON.parse(read('world/data/world.json'));
const works = ['factories', 'lyle', 'anglo', 'walmsley'].map((name) =>
  JSON.parse(read(`data/silvertown-${name}.json`))
);
const labels = JSON.parse(read('world/labels.json'));
await MeshoptDecoder.ready;
const decode = (tile) => {
  const b = read('world/data/' + tile.file);
  return decodeSolid(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), world.groups);
};
assert.deepEqual(
  works.map((w) => w.buildings.length),
  [36, 41, 39, 17]
);
for (const {
  sites: [site],
  views: [overview],
} of works) {
  const views = world.views.filter((v) => v.id === 'factory-' + site.id);
  assert.equal(views.length, 1, site.name);
  assert.deepEqual(views[0].target, overview.target);
  assert.deepEqual(views[0].portrait, overview.portrait);
  const [x, , z] = overview.target;
  const pin = labels.find((l) => l.id === site.id);
  assert.ok(Math.hypot(pin.at[0] - x, pin.at[2] - z) < 1, site.name);
}
// The shared water stays upstream. Check the full opening and both lighter
// tiers against the actual tile planner, with every requested file available.
const source = read('world/stream.js')
  .toString()
  .replace(/^import .*$/gm, '');
const { plan, buildParents } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
for (const [near0, near1] of [
  [550, 1500],
  [0, 450],
  [0, 250],
]) {
  const parents = buildParents(world);
  const choose = (eye) => plan(parents, eye, { near0, near1 }, () => true);
  const opening = choose([70, 110, 130]);
  for (const {
    views: [view],
  } of works) {
    const [x, , z] = view.target;
    const contains = (tile) => {
      const size = world.tileMetres * (tile.level === 2 ? world.parentTiles : 1);
      return Math.floor(x / size) === tile.x && Math.floor(z / size) === tile.z;
    };
    assert.ok(![...opening.wanted.keys()].some(contains), `Works loaded at opening: ${view.id}`);
    assert.ok(
      [...choose(view.position).shown].some((t) => t.level < 2 && contains(t)),
      view.id
    );
  }
}
const common = decode(world.water);
for (const level of [0, 1, 2]) {
  const tiles = world.tiles.filter((t) => t.level === level);
  const around = (x, z, radius) =>
    tiles.filter(({ box: b }) => b[0] <= x + radius && b[3] >= x - radius && b[2] <= z + radius && b[5] >= z - radius);
  const parts = around(1350, 3200, 260).flatMap(decode);
  // Index packed corners to a centimetre, allowing for the tile's quantization.
  const heights = new Map();
  for (const { points, origin, step } of parts) {
    for (let i = 0; i < points.length; i += 4) {
      const x = Math.round((origin[0] + step * points[i]) * 100);
      const z = Math.round((origin[2] + step * points[i + 2]) * 100);
      const key = x * 1000000 + z;
      heights.set(key, Math.max(heights.get(key) ?? -Infinity, origin[1] + step * points[i + 1]));
    }
  }
  for (const w of works) {
    if (level < 2)
      for (const b of w.buildings) {
        const corners = b.renderPolygons.flatMap((p) => p.outer);
        const found = corners.filter(([x, z]) => {
          const key = Math.round(x * 100) * 1000000 + Math.round(z * 100);
          for (let dx = -1; dx <= 1; dx++)
            for (let dz = -1; dz <= 1; dz++) if (heights.get(key + dx * 1000000 + dz) > b.height - 1) return true;
          return false;
        });
        assert.ok(found.length >= 3, `Missing upper corners of ${b.id}, level ${level}`);
      }
    for (const s of w.structures) {
      // Only substantial shafts survive the distant size filter.
      if (level === 2 && s.radius < 0.9) continue;
      const window = buildWindow(parts, s.x, s.z);
      const { land } = surfaceAt(window, s.x, s.z);
      assert.notEqual(land, null, s.id);
      // The distant mesh keeps the shaft but filters short, separate crown rings.
      const crown = s.material === 'iron' ? 0.15 : 0.45;
      const top = land + (s.baseHeight ?? 0.34) + s.height - (level === 2 ? crown : 0);
      let found = false;
      for (let i = 0; i < window.triangles * 9; i += 3) {
        const [x, y, z] = window.corners.subarray(i, i + 3);
        if (Math.abs(y - top) < 0.3 && Math.hypot(x - s.x, z - s.z) < s.radius * 1.3) {
          found = true;
          break;
        }
      }
      assert.ok(found, `Missing shaft top at ${s.id}, level ${level}`);
    }
  }
  // Sample both sides of the old cut and the channel beyond the join at low tide.
  for (const [x, z, upstream] of [
    [596, 2371, true],
    [596, 2375],
    [596, 2381],
    [667, 2518],
    [1200, 3599],
    [3750, 3690],
    [7750, 1813],
  ]) {
    const local = around(x, z, 1).flatMap(decode);
    const window = buildWindow(upstream ? [...local, ...common] : local, x, z);
    const { water, land } = surfaceAt(window, x, z);
    assert.ok(
      water !== null && Math.abs(water - world.tide.low) < 0.01 && land !== null && land < water,
      `Channel at ${x},${z} level ${level}: bed ${land}, water ${water}`
    );
    assert.ok(
      Math.abs(surfaceAt(window, x, z, Infinity, world.tide.high - world.tide.low).water - world.tide.high) < 0.01
    );
  }
}
console.log('Silvertown destinations, range corners, chimney crowns, open Bow Creek join and tidal tiles passed.');
