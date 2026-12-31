// What the published model already holds at the eastern end, on a square grid of metres: the borough's landscape and the country
// beyond it on the north and east. As sample_built.mjs, but it keeps water, land and the rest apart and reads both sets of tiles.
//   node scripts/sample_east_end.mjs <x from> <x to> <z from> <z to> <spacing> <out>
// writes out.{ground,water,top}.f32: the height of the drawn land, of standing or tidal water, and of anything else; -99 where none.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { MeshoptDecoder } from '../docs/vendor/three/addons/meshopt_decoder.module.js';

const dir = new URL('../docs/world/data/', import.meta.url),
  world = JSON.parse(readFileSync(new URL('world.json', dir))),
  beyond = JSON.parse(readFileSync(new URL('../distance/index.json', dir))),
  [x0, x1, z0, z1, step] = process.argv.slice(2, 7).map(Number),
  out = process.argv[7],
  wide = Math.round((x1 - x0) / step),
  deep = Math.round((z1 - z0) / step),
  grids = Object.fromEntries(['ground', 'water', 'top'].map((k) => [k, new Float32Array(wide * deep).fill(-99)]));
await MeshoptDecoder.ready;

function fill(grid, a, b, c) {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = [...a, ...b, ...c],
    d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(d) < 1e-9) return;
  const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / step - 0.5)),
    i1 = Math.min(wide - 1, Math.floor((Math.max(ax, bx, cx) - x0) / step - 0.5)),
    j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / step - 0.5)),
    j1 = Math.min(deep - 1, Math.floor((Math.max(az, bz, cz) - z0) / step - 0.5));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * step,
        z = z0 + (j + 0.5) * step,
        u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d,
        v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
      const y = u * ay + v * by + (1 - u - v) * cy,
        at = j * wide + i;
      if (y > grid[at]) grid[at] = y;
    }
}
for (const t of [
  ...world.tiles.filter((q) => q.level === 1),
  world.water,
  ...beyond.tiles.filter((q) => q.level === 1),
]) {
  const [ax, , az, bx, , bz] = t.box;
  if (bx < x0 || ax > x1 || bz < z0 || az > z1) continue;
  const file = readFileSync(new URL(t.file, dir)),
    n = file.readUInt32LE(12),
    json = JSON.parse(file.subarray(20, 20 + n)),
    bin = file.subarray(28 + n);
  const decode = (i) => {
    const e = json.bufferViews[i].extensions.EXT_meshopt_compression,
      bytes = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(bytes, e.count, e.byteStride, bin.subarray(e.byteOffset, e.byteOffset + e.byteLength), e.mode, e.filter); // prettier-ignore
    return bytes.buffer;
  };
  for (const node of json.nodes) {
    const [p] = json.meshes[node.mesh].primitives,
      kind = world.groups[Number(json.materials[p.material].name.slice(1))].shared,
      grid = kind === 'land' ? grids.ground : kind ? grids.water : grids.top,
      v = new Uint16Array(decode(json.accessors[p.attributes.POSITION].bufferView)),
      ids = json.accessors[p.indices],
      index = new (ids.componentType === 5125 ? Uint32Array : Uint16Array)(decode(ids.bufferView)),
      P = (i) => [0, 1, 2].map((k) => v[i * 4 + k] * node.scale[k] + node.translation[k]);
    for (let k = 0; k < index.length; k += 3) fill(grid, P(index[k]), P(index[k + 1]), P(index[k + 2]));
  }
}
mkdirSync(dirname(out), { recursive: true });
for (const [name, grid] of Object.entries(grids)) writeFileSync(`${out}.${name}.f32`, grid);
