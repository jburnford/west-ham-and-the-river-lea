// The streamed world (docs/world): every tile listed is present and well formed, neighbouring ground meets exactly across
// levels of detail, and the tile chooser never leaves a hole, whatever has loaded or failed.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { MeshoptDecoder } from '../docs/vendor/three/addons/meshopt_decoder.module.js';

const dir = new URL('../docs/world/data/', import.meta.url),
  world = JSON.parse(readFileSync(new URL('world.json', dir)));
await MeshoptDecoder.ready;

// stream.js imports the loader and three.js; only its pure functions are wanted here.
const source = readFileSync(new URL('../docs/world/stream.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '');
const { plan, buildParents, distanceToBox } = await import(`data:text/javascript,${encodeURIComponent(source)}`);

const listed = new Set([...world.tiles.map((t) => t.file), world.water.file, ...Object.values(world.images)]);
for (const f of listed) assert.ok(existsSync(new URL(f, dir)), `missing ${f}`);
// Superseded tiles are the author's to delete (bake_tiles.mjs prints the command); say so, do not fail.
const stale = readdirSync(dir).filter((f) => !listed.has(f) && !['world.json', 'images.json'].includes(f));
if (stale.length) console.log(`${stale.length} superseded files in docs/world/data: see .world-bake/stale.txt`);

function readGround(tile) {
  const file = readFileSync(new URL(tile.file, dir));
  assert.equal(file.readUInt32LE(0), 0x46546c67);
  assert.equal(file.readUInt32LE(8), file.length);
  const n = file.readUInt32LE(12),
    json = JSON.parse(file.subarray(20, 20 + n)),
    bin = file.subarray(28 + n);
  const decode = (i) => {
    const { extensions } = json.bufferViews[i],
      e = extensions.EXT_meshopt_compression,
      out = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(
      out,
      e.count,
      e.byteStride,
      bin.subarray(e.byteOffset, e.byteOffset + e.byteLength),
      e.mode,
      e.filter
    );
    return out;
  };
  const points = [];
  for (const node of json.nodes) {
    const [p] = json.meshes[node.mesh].primitives,
      group = Number(json.materials[p.material].name.slice(1));
    assert.ok(world.groups[group], 'unknown material group');
    const a = json.accessors[p.attributes.POSITION],
      v = new Uint16Array(decode(a.bufferView).buffer),
      idx = json.accessors[p.indices],
      raw = decode(idx.bufferView),
      ids = idx.componentType === 5125 ? new Uint32Array(raw.buffer) : new Uint16Array(raw.buffer);
    for (const i of ids) assert.ok(i < a.count);
    if (world.groups[group].shared !== 'land') continue;
    for (let i = 0; i < a.count; i++) {
      assert.ok(v[i * 4 + 3] < world.palette.length);
      points.push([0, 1, 2].map((k) => v[i * 4 + k] * node.scale[k] + node.translation[k]));
    }
  }
  return points;
}
// Ground vertices beyond a tile's square belong to triangles that cross its edge: both levels must keep each of them.
let edges = 0;
const cells = new Map();
for (const t of world.tiles)
  if (t.level < 2) cells.set(`${t.x},${t.z}`, { ...cells.get(`${t.x},${t.z}`), [t.level]: t });
const sample = [...cells.values()].filter((c) => c[0] && c[1]).filter((_, i) => i % 9 === 0);
for (const c of sample) {
  const [fine, light] = [readGround(c[0]), readGround(c[1])],
    key = (p) => p.join(),
    have = new Set(fine.map(key));
  for (const p of light) {
    assert.ok(have.has(key(p)), `level 1 ground moved in ${c[1].file}`);
    edges++;
  }
}

const parents = buildParents(world),
  settings = { near0: 300, near1: 900 };
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
for (let trial = 0; trial < 300; trial++) {
  const eye = [random() * 5000 - 2500, 2 + random() * 400, random() * 6000 - 3000],
    have = new Set(world.tiles.filter((t) => random() < trial / 300 || t.level === 2)),
    { shown, wanted } = plan(parents, eye, settings, (t) => have.has(t));
  for (const p of parents) {
    const cellsUp = p.cells.filter((c) => shown.has(c[0]) || shown.has(c[1])).length;
    for (const c of p.cells) assert.ok(!(c[0] && c[1] && shown.has(c[0]) && shown.has(c[1])), 'both levels drawn');
    if (p.far && !wanted.has(p.far)) {
      assert.ok(distanceToBox(p.box, eye) > 2900 && distanceToBox(p.far.box, eye) > 2900, 'visible tile culled');
      assert.ok(!shown.has(p.far) && cellsUp === 0);
    } else if (p.far) assert.ok(shown.has(p.far) ? cellsUp === 0 : cellsUp === p.cells.length, 'hole or overlap');
  }
  for (const t of shown) assert.ok(have.has(t) || t.level === 2);
  assert.ok(wanted.size);
}
assert.equal(distanceToBox([0, 0, 0, 1, 1, 1], [4, 0, 5]), 5);
// Ground that has arrived near the reader is drawn at once, even before the coarse tile that stands behind it; and
// everything a phone asks for lies inside its own haze.
{
  const phone = { near0: 0, near1: 350, horizon: 1600 },
    eye = [70, 110, 130],
    fresh = buildParents(world),
    near = new Set(world.tiles.filter((t) => t.level === 1)),
    { shown, wanted } = plan(fresh, eye, phone, (t) => near.has(t));
  assert.ok([...shown].some((t) => t.level === 1));
  for (const p of fresh)
    if (p.far && wanted.has(p.far))
      assert.ok(distanceToBox(p.box, eye) <= 1600 || distanceToBox(p.far.box, eye) <= 1600, 'loaded beyond the haze');
}

const all = [0, 1, 2].map((l) => world.tiles.filter((t) => t.level === l)),
  mb = (list, k) => (list.reduce((n, t) => n + t[k], 0) / 1e6).toFixed(1);
console.log(
  JSON.stringify({
    tiles: world.tiles.length,
    downloadMB: all.map((l) => mb(l, 'bytes')),
    gpuMB: all.map((l) => mb(l, 'gpu')),
    groundVerticesCompared: edges,
  })
);
