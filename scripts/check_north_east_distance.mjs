// The country beyond the borough on the north and east (docs/world/distance): every tile is present and well formed, its surfaces are
// still the ones it was made with, nothing stands on land kept for something else, streets face the sky, and it stays small.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { MeshoptDecoder } from '../docs/vendor/three/addons/meshopt_decoder.module.js';

const dir = new URL('../docs/world/distance/', import.meta.url),
  read = (path) => readFileSync(new URL(path, import.meta.url)),
  world = JSON.parse(read('../docs/world/data/world.json')),
  index = JSON.parse(readFileSync(new URL('index.json', dir)));
await MeshoptDecoder.ready;
assert.equal(index.tileMetres, world.tileMetres);
assert.equal(index.parentTiles, world.parentTiles);

const files = new Set(index.tiles.map((t) => t.file.replace('../distance/', '')));
assert.equal(files.size, index.tiles.length);
for (const f of files) assert.ok(existsSync(new URL(f, dir)), `missing ${f}`);
const extra = readdirSync(dir).filter((f) => f !== 'index.json' && !files.has(f));
assert.deepEqual(extra, [], 'files no tile uses');
const size = [...files].reduce((n, f) => n + statSync(new URL(f, dir)).size, 0);
assert.ok(size < 40e6, `${size} bytes is over the 40 MB allowed`);

// Land left clear, from the register.
const clear = read('../data/maps/north-east-1893.txt')
  .toString()
  .split('\n')
  .filter((l) => l.startsWith('without |'))
  .map((l) => {
    const [, name, points] = l.split('|').map((s) => s.trim());
    const ring = points.split(' ').map((p) => p.split(',').map(Number)),
      side = (k, pick) => pick(...ring.map((p) => p[k]));
    return { name, ring, box: [side(0, Math.min), side(1, Math.min), side(0, Math.max), side(1, Math.max)] };
  });
assert.equal(clear.length, 2);
const depth = ({ ring, box }, x, z) => {
  if (x < box[0] || z < box[1] || x > box[2] || z > box[3]) return 0;
  let inside = false,
    near = Infinity;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length],
      t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    near = Math.min(near, Math.hypot(ax + t * (bx - ax) - x, az + t * (bz - az) - z));
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  });
  return inside ? near : 0;
};

const groups = new Set(),
  paints = new Set(),
  cells = new Map();
let triangles = 0;
for (const t of index.tiles) {
  const file = readFileSync(new URL(t.file.replace('../distance/', ''), dir));
  assert.equal(file.readUInt32LE(0), 0x46546c67);
  assert.equal(file.readUInt32LE(8), file.length);
  const n = file.readUInt32LE(12),
    json = JSON.parse(file.subarray(20, 20 + n)),
    bin = file.subarray(28 + n),
    decode = (i) => {
      const e = json.bufferViews[i].extensions.EXT_meshopt_compression,
        out = new Uint8Array(e.count * e.byteStride);
      MeshoptDecoder.decodeGltfBuffer(
        out,
        e.count,
        e.byteStride,
        bin.subarray(e.byteOffset, e.byteOffset + e.byteLength),
        e.mode,
        e.filter
      );
      return out.buffer;
    };
  let here = 0;
  for (const node of json.nodes) {
    const [p] = json.meshes[node.mesh].primitives,
      group = Number(json.materials[p.material].name.slice(1)),
      a = json.accessors[p.attributes.POSITION],
      v = new Uint16Array(decode(a.bufferView)),
      normal = new Int8Array(decode(json.accessors[p.attributes.NORMAL].bufferView)),
      ids = json.accessors[p.indices],
      list = new (ids.componentType === 5125 ? Uint32Array : Uint16Array)(decode(ids.bufferView)),
      at = (i) => [0, 1, 2].map((k) => v[i * 4 + k] * node.scale[k] + node.translation[k]);
    assert.ok(world.groups[group], 'unknown surface');
    groups.add(group);
    for (let i = 0; i < a.count; i++) {
      paints.add(v[i * 4 + 3]);
      const [x, y, z] = at(i);
      if (y < -6 || y > 45) assert.fail(`${t.file}: a corner at height ${y}`);
      for (const c of clear) if (depth(c, x, z) > 2.5) assert.fail(`${t.file}: something at ${x}, ${z} on ${c.name}`);
    }
    for (let i = 0; i < list.length; i += 3) {
      assert.ok(Math.max(list[i], list[i + 1], list[i + 2]) < a.count);
      if (!world.groups[group].lift) continue;
      assert.ok(normal[list[i] * 4 + 1] > 50, `${t.file}: a street or railway that faces down or stands on edge`);
    }
    here += list.length / 3;
  }
  assert.equal(here, t.triangles);
  triangles += here;
  const key = t.level === 2 ? `${t.x},${t.z}` : `${Math.floor(t.x / 2)},${Math.floor(t.z / 2)}`;
  cells.set(key, { ...cells.get(key), [t.level]: true });
}
// A far tile gives way to near ones, so one without the other would open or leave a hole.
for (const [key, c] of cells) assert.ok(c[1] || !c[2], `far tile ${key} has nothing near`);
for (const p of paints) assert.ok(world.palette[p], 'unknown colour');
const sorted = (s) => [...s].sort((a, b) => a - b),
  meaning = createHash('sha256')
    .update(JSON.stringify([sorted(groups).map((i) => world.groups[i]), sorted(paints).map((i) => world.palette[i])]))
    .digest('hex');
assert.equal(meaning, index.meaning, 'surfaces or colours changed: run scripts/bake_north_east_distance.mjs again');

// Nothing of it is asked for before everything nearer has come, except by a reader who is already beyond the borough.
const stream = read('../docs/world/stream.js').toString();
assert.match(stream, /const outThere = eye\[0\] > 2000 \|\| eye\[2\] < -1700;/);
assert.match(
  stream,
  /if \(\(outThere \|\| \(!queue\.length && !pending\.size && loaded\.size\)\) && now >= askBeyond\) fetchBeyond\(\);/
);
const [ox, , oz] = JSON.parse(
  read('../docs/world/world.js')
    .toString()
    .match(/const OPENING = \{ position: (\[[^\]]*\])/)[1]
);
assert.ok(ox < 2000 && oz > -1700, 'the opening asks for the country beyond');
assert.ok(!read('../docs/world/index.html').toString().includes('distance/index.json'));
console.log(
  `Country beyond on the north and east: ${index.tiles.length} tiles, ${triangles} triangles, ${(size / 1e6).toFixed(1)} MB.`
);
