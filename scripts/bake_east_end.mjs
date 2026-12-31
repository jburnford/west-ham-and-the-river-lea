// Packs scripts/build_east_end.py's ground, buildings, railways and piers into tiles of their own, docs/world/east/.
//
// They are apart from docs/world/data and docs/world/distance, which stay as they are. stream.js asks for index.json only once the
// opening view is complete and the reader is near or heading here. The packing is that of bake_north_east_distance.mjs, with land
// and water added; surfaces and colours are the ones the landscape already has, found by what they are.
//   node scripts/bake_east_end.mjs
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
import { PIECES, housePieces, shipPieces } from './east_end_pieces.mjs';

const from = new URL('../.world-bake/east/', import.meta.url),
  target = new URL('../docs/world/east/', import.meta.url),
  world = JSON.parse(readFileSync(new URL('../docs/world/data/world.json', import.meta.url))),
  { parts, summary, houses, ships } = JSON.parse(readFileSync(new URL('east.json', from))),
  data = readFileSync(new URL('east.bin', from)),
  coal = JSON.parse(readFileSync(new URL('../docs/data/coal-traffic.json', import.meta.url)));
await MeshoptEncoder.ready;

// Houses and ships are drawn finer for a reader who stands near: a level 0 tile, which must then hold all else that is there.
const pieces = [...housePieces(houses), ...shipPieces(ships, coal, world.tide.low)],
  fine = new Set(pieces.filter((p) => p.level === 0).map((p) => `${p.x},${p.z}`));
parts.push(...parts.filter((p) => p.level === 1 && fine.has(`${p.x},${p.z}`)).map((p) => ({ ...p, level: 0 })));
parts.push(...pieces);

const LIFT = { road: { 1: 0.12, 2: 0.7 }, ground: { 1: 0.1, 2: 0.6 } }; // as LAID in bake_tiles.mjs
const plain = { map: undefined, weathered: false, metalness: 0 },
  surfaces = {
    land: { shared: 'land' },
    water: { shared: 'water' },
    brick: { roughness: 0.9, weathered: true, wall: true, kind: 'brick' },
    quay: { roughness: 0.9, weathered: true, wall: true, kind: 'brick' },
    roof: { roughness: 0.9, weathered: true, kind: 'roof' },
    stone: { roughness: 0.9, weathered: true, kind: 'stone' },
    plank: { roughness: 0.9, weathered: true, kind: 'wood' },
    ballast: { roughness: 0.9, weathered: true, kind: 'stone', lift: LIFT.ground },
    road: { roughness: 0.96, weathered: true, file: 'picture-f34b02ac33bb.png', lift: LIFT.road },
    glass: { ...plain, roughness: 0.34 },
    metal: { ...plain, roughness: 0.65, metalness: 0.5 },
    rail: { ...plain, roughness: 0.65, metalness: 0.5 },
    leaf: { ...plain, roughness: 0.9 },
    float: { roughness: 0.9, kind: 'wood', tidalFloat: true, any: true },
    ...PIECES,
  };
function groupOf(surface, level) {
  const s = surfaces[surface],
    lift = s.lift?.[level || 1], // the ground is not cut under a road, near or far
    fits = world.groups.map((g) =>
      s.shared
        ? g.shared === s.shared && !g.fixedLevel
        : !g.shared &&
          !g.track &&
          !g.wet &&
          !g.soil &&
          !g.sediment &&
          !g.program &&
          Boolean(g.tidalFloat) === Boolean(s.tidalFloat) &&
          !g.tidalRest &&
          (s.side === undefined || g.side === s.side) &&
          !g.alphaTest &&
          !g.polygonOffset &&
          g.cast &&
          g.roughness === s.roughness &&
          (s.any || (Boolean(g.weathered) === Boolean(s.weathered) && Boolean(g.wall) === Boolean(s.wall))) &&
          (g.metalness ?? 0) === (s.metalness ?? 0) &&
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
// The nearest colour the landscape has. Land and water are coloured by their own surface.
function paintOf(colour, surface) {
  if (surface === 'land') return 0;
  const off = world.palette.map((p) => Math.hypot(...p.map((v, k) => v - colour[k]))),
    best = Math.min(...off);
  if (best > 0.035) throw Error(`the landscape has no colour near ${colour} (${surface})`);
  return off.indexOf(best);
}

const pad4 = (n) => (n + 3) & ~3;
function pack(list) {
  const json = {
      asset: { version: '2.0', generator: 'west-ham bake_east_end.mjs' },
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
    byGroup.set(g, [...(byGroup.get(g) ?? []), { ...p, paint: paintOf(p.colour, p.surface) }]);
  }
  for (const [group, pieces] of [...byGroup].sort((a, b) => a[0] - b[0])) {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity],
      { shared, lift = 0 } = world.groups[group],
      read = pieces.map((p) => ({
        ...p,
        v: p.data
          ? p.data.slice()
          : new Float32Array(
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
        for (const k of [0, 1])
          bytes.setFloat32(o + 12 + k * 4, shared ? 0 : Math.round(v[i + 6 + k] * 128) / 128 + 0, true);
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
        ...(shared
          ? {}
          : { TEXCOORD_0: accessor({ bufferView: attribute(12, 8), componentType: 5126, count: used, type: 'VEC2' }) }),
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
    if (shared === 'land') {
      const cover = new Uint8Array(used * 4); // plain turf
      const bare = view(used, 4, 'ATTRIBUTES', MeshoptEncoder.encodeVertexBuffer(cover, used, 4));
      attributes._LANDCOVER = accessor({
        bufferView: bare,
        componentType: 5121,
        normalized: true,
        count: used,
        type: 'VEC2',
      });
      attributes._SEDIMENT = accessor({
        bufferView: bare,
        byteOffset: 2,
        componentType: 5121,
        normalized: true,
        count: used,
        type: 'SCALAR',
      });
    }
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
  tiles.push({ level, x, z, file: `../east/${path}`, ...about, bytes: zipped });
  const s = (sum[level] ??= { tiles: 0, triangles: 0, gpuMB: 0, zippedMB: 0, onDiskMB: 0 });
  s.tiles++;
  s.triangles += about.triangles;
  s.gpuMB += about.gpu / 1e6;
  s.zippedMB += zipped / 1e6;
  s.onDiskMB += file.length / 1e6;
}
// The groups are numbers in world.json: check_east_end.mjs says if they no longer mean what they did here.
const used = [...new Set(parts.map((p) => groupOf(p.surface, p.level)))].sort((a, b) => a - b),
  meaning = createHash('sha256')
    .update(
      JSON.stringify([
        used.map((i) => world.groups[i]),
        [...new Set(parts.map((p) => paintOf(p.colour, p.surface)))].sort((a, b) => a - b).map((i) => world.palette[i]),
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
if (stale.length) {
  // Set aside, not deleted.
  const aside = new URL('../.world-bake/east/stale/', import.meta.url);
  mkdirSync(aside, { recursive: true });
  for (const f of stale) renameSync(new URL(f, target), new URL(f, aside));
  console.log('Moved out of docs/world/east:', stale.length);
}
