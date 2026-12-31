// Packs scripts/build_north_east_distance.py's houses, streets and railways into tiles of their own, docs/world/distance/.
//
// They are apart from docs/world/data so that the published tiles stay as they are and the opening view waits for nothing here:
// stream.js asks for index.json once the first view is complete. The packing is that of bake_tiles.mjs, and surfaces and colours are
// the ones the landscape already has, found by what they are, so that baking the landscape again cannot leave these behind.
//   node scripts/bake_north_east_distance.mjs
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';

const from = new URL('../.world-bake/ne/', import.meta.url),
  target = new URL('../docs/world/distance/', import.meta.url),
  world = JSON.parse(readFileSync(new URL('../docs/world/data/world.json', import.meta.url))),
  { parts, summary } = JSON.parse(readFileSync(new URL('distance.json', from))),
  data = readFileSync(new URL('distance.bin', from));
await MeshoptEncoder.ready;

const LIFT = { road: { 1: 0.12, 2: 0.7 }, ground: { 1: 0.1, 2: 0.6 } }; // as LAID in bake_tiles.mjs
const surfaces = {
  brick: { roughness: 0.9, weathered: true, wall: true, kind: 'brick' },
  roof: { roughness: 0.9, weathered: true, wall: false, kind: 'roof' },
  grass: { roughness: 0.9, weathered: true, wall: false, kind: 'grass' },
  ballast2: { roughness: 0.9, weathered: true, wall: false, kind: 'stone' },
  ballast: { roughness: 0.9, weathered: true, wall: false, kind: 'stone', lift: LIFT.ground },
  track: { roughness: 0.9, weathered: true, wall: false, kind: 'stone', lift: LIFT.ground },
  glass: { roughness: 0.34, weathered: false, wall: false },
  road: { roughness: 0.96, weathered: true, wall: false, file: 'picture-f34b02ac33bb.png', lift: LIFT.road },
};
function groupOf(surface, level) {
  const s = surfaces[surface],
    lift = s.lift?.[level],
    fits = world.groups.map(
      (g) =>
        !g.shared &&
        Boolean(g.map) === Boolean(s.kind || s.file) &&
        !g.track &&
        !g.wet &&
        !g.soil &&
        !g.sediment &&
        !g.tidalFloat &&
        !g.alphaTest &&
        !g.polygonOffset &&
        g.cast &&
        g.roughness === s.roughness &&
        g.weathered === s.weathered &&
        g.wall === s.wall &&
        g.lift === lift &&
        g.map?.kind === s.kind &&
        g.map?.file === s.file
    );
  // One-sided where there is a choice.
  let i = fits.findIndex((f, k) => f && world.groups[k].side === 0);
  if (i < 0) i = fits.indexOf(true);
  if (i < 0) throw Error(`the landscape has no surface like ${surface}`);
  return i;
}
function paintOf(colour) {
  const off = world.palette.map((p) => Math.hypot(...p.map((v, k) => v - colour[k]))),
    best = Math.min(...off);
  if (best > 0.02) throw Error(`the landscape has no colour near ${colour}`);
  return off.indexOf(best);
}

const pad4 = (n) => (n + 3) & ~3;
function pack(list) {
  const json = {
      asset: { version: '2.0', generator: 'west-ham bake_north_east_distance.mjs' },
      extensionsUsed: ['KHR_mesh_quantization', 'EXT_meshopt_compression'],
      extensionsRequired: ['KHR_mesh_quantization', 'EXT_meshopt_compression'],
      scene: 0,
      scenes: [{ nodes: [] }],
      nodes: [],
      meshes: [],
      materials: [],
      accessors: [],
      bufferViews: [],
      buffers: [{ byteLength: 0 }, { byteLength: 0, extensions: { EXT_meshopt_compression: { fallback: true } } }],
    },
    chunks = [],
    box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  let offset = 0,
    raw = 0,
    triangles = 0;
  const view = (count, stride, mode, encoded) => {
    json.bufferViews.push({
      buffer: 1,
      byteOffset: raw,
      byteLength: count * stride,
      ...(mode === 'ATTRIBUTES' ? { byteStride: stride, target: 34962 } : { target: 34963 }),
      extensions: {
        EXT_meshopt_compression: {
          buffer: 0,
          byteOffset: offset,
          byteLength: encoded.length,
          byteStride: stride,
          count,
          mode,
        },
      },
    });
    raw += pad4(count * stride);
    chunks.push(encoded, new Uint8Array(pad4(encoded.length) - encoded.length));
    offset += pad4(encoded.length);
    return json.bufferViews.length - 1;
  };
  const accessor = (a) => json.accessors.push(a) - 1;
  const byGroup = new Map();
  for (const p of list) {
    const g = groupOf(p.surface, p.level);
    byGroup.set(g, [...(byGroup.get(g) ?? []), { ...p, paint: paintOf(p.colour) }]);
  }
  for (const [group, pieces] of [...byGroup].sort((a, b) => a[0] - b[0])) {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity],
      lift = world.groups[group].lift ?? 0,
      read = pieces.map((p) => ({
        ...p,
        v: new Float32Array(
          data.buffer.slice(data.byteOffset + p.offset, data.byteOffset + p.offset + p.vertices * 32)
        ),
      }));
    for (const { v } of read)
      for (let i = 0; i < v.length; i += 8) {
        v[i + 1] += lift;
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], v[i + k]);
          hi[k] = Math.max(hi[k], v[i + k]);
        }
      }
    const origin = lo.map(Math.floor);
    let step = 1 / 512;
    while (Math.max(...hi.map((h, k) => h - origin[k])) / step > 65000) step *= 2;
    // Corners are joined where place, slope and picture agree.
    const total = read.reduce((n, p) => n + p.vertices, 0),
      packed = new Uint8Array(total * 20),
      bytes = new DataView(packed.buffer),
      seen = new Map(),
      index = [];
    let used = 0;
    for (const { v, paint } of read)
      for (let i = 0; i < v.length; i += 8) {
        const o = used * 20,
          l = Math.hypot(v[i + 3], v[i + 4], v[i + 5]) || 1;
        for (let k = 0; k < 3; k++) {
          bytes.setUint16(o + k * 2, Math.round((v[i + k] - origin[k]) / step), true);
          bytes.setInt8(o + 8 + k, Math.round((v[i + 3 + k] / l) * 127));
        }
        bytes.setUint16(o + 6, paint, true);
        bytes.setInt8(o + 11, 0);
        for (const k of [0, 1]) bytes.setFloat32(o + 12 + k * 4, Math.round(v[i + 6 + k] * 128) / 128 + 0, true);
        const key = String.fromCharCode(...new Uint16Array(packed.buffer, o, 10));
        let j = seen.get(key);
        if (j === undefined) seen.set(key, (j = used++));
        index.push(j);
      }
    const order = Uint32Array.from(index),
      [remap] = MeshoptEncoder.reorderMesh(order, true, true);
    const attribute = (at, size) => {
      const out = new Uint8Array(used * size);
      for (let i = 0; i < used; i++) out.set(packed.subarray(i * 20 + at, i * 20 + at + size), remap[i] * size);
      return view(used, size, 'ATTRIBUTES', MeshoptEncoder.encodeVertexBuffer(out, used, size));
    };
    const place = attribute(0, 8),
      attributes = {
        POSITION: accessor({
          bufferView: place,
          componentType: 5123,
          count: used,
          type: 'VEC3',
          min: lo.map((v, k) => Math.round((v - origin[k]) / step)),
          max: hi.map((v, k) => Math.round((v - origin[k]) / step)),
        }),
        _PAINT: accessor({ bufferView: place, byteOffset: 6, componentType: 5123, count: used, type: 'SCALAR' }),
        NORMAL: accessor({
          bufferView: attribute(8, 4),
          componentType: 5120,
          normalized: true,
          count: used,
          type: 'VEC3',
        }),
        TEXCOORD_0: accessor({ bufferView: attribute(12, 8), componentType: 5126, count: used, type: 'VEC2' }),
      },
      wide = used > 65535,
      ids = new Uint8Array((wide ? order : Uint16Array.from(order)).buffer),
      size = wide ? 4 : 2,
      indices = accessor({
        bufferView: view(order.length, size, 'TRIANGLES', MeshoptEncoder.encodeIndexBuffer(ids, order.length, size)),
        componentType: wide ? 5125 : 5123,
        count: order.length,
        type: 'SCALAR',
      }),
      material = json.materials.push({ name: `g${group}` }) - 1;
    json.meshes.push({ primitives: [{ attributes, indices, material }] });
    json.scenes[0].nodes.push(
      json.nodes.push({ mesh: json.meshes.length - 1, translation: origin, scale: [step, step, step] }) - 1
    );
    triangles += order.length / 3;
    for (let k = 0; k < 3; k++) {
      box[k] = Math.min(box[k], lo[k]);
      box[k + 3] = Math.max(box[k + 3], hi[k]);
    }
  }
  json.buffers[0].byteLength = offset;
  json.buffers[1].byteLength = raw;
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc(pad4(text.length) - text.length, 32)]);
  const head = Buffer.alloc(20),
    bin = Buffer.alloc(8);
  [0x46546c67, 2, 28 + text.length + offset, text.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4));
  bin.writeUInt32LE(offset, 0);
  bin.writeUInt32LE(0x004e4942, 4);
  return {
    file: Buffer.concat([head, text, bin, ...chunks]),
    box: box.map((v) => Math.round(v * 10) / 10),
    triangles,
    gpu: raw,
  };
}

mkdirSync(target, { recursive: true });
const byTile = new Map();
for (const p of parts) byTile.set(`${p.level}_${p.x}_${p.z}`, [...(byTile.get(`${p.level}_${p.x}_${p.z}`) ?? []), p]);
const tiles = [],
  sum = {};
for (const [name, list] of byTile) {
  const { file, ...about } = pack(list),
    hash = createHash('sha256').update(file).digest('hex').slice(0, 10),
    path = `l${name}.${hash}.glb.bin`,
    zipped = gzipSync(file, { level: 9 }).length,
    { level, x, z } = list[0];
  if (!existsSync(new URL(path, target))) writeFileSync(new URL(path, target), file);
  // `file` is read from docs/world/data/, where every other tile is.
  tiles.push({ level, x, z, file: `../distance/${path}`, ...about, bytes: zipped });
  const s = (sum[level] ??= { tiles: 0, triangles: 0, gpuMB: 0, zippedMB: 0, onDiskMB: 0 });
  s.tiles++;
  s.triangles += about.triangles;
  s.gpuMB += about.gpu / 1e6;
  s.zippedMB += zipped / 1e6;
  s.onDiskMB += file.length / 1e6;
}
// The groups are numbers in world.json: check_north_east_distance.mjs says if they no longer mean what they did here.
const used = [...new Set(parts.map((p) => groupOf(p.surface, p.level)))].sort((a, b) => a - b),
  meaning = createHash('sha256')
    .update(
      JSON.stringify([
        used.map((i) => world.groups[i]),
        [...new Set(parts.map((p) => paintOf(p.colour)))].sort((a, b) => a - b).map((i) => world.palette[i]),
      ])
    )
    .digest('hex');
writeFileSync(
  new URL('index.json', target),
  JSON.stringify({ schema: 1, tileMetres: 250, parentTiles: 2, meaning, summary, tiles })
);
console.table(sum);
const listed = new Set(tiles.map((t) => t.file.split('/').pop())),
  stale = readdirSync(target).filter((f) => !listed.has(f) && f !== 'index.json');
if (stale.length) console.log('No longer used in docs/world/distance:', stale.length);
