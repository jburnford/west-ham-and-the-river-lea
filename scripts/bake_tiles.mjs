// Cut the dumped scene (scripts/dump_scene.py) into the streamed world under docs/world/data/.
//
// Three levels of detail, nested so that ground edges always meet:
//   0  250 m tiles, the full tier's objects and ground
//   1  250 m tiles, the lite tier's objects, ground simplified to 0.15 m
//   2  500 m tiles, only objects big enough to read from a distance, ground simplified to 1 m
// Simplifying never moves a tile's outer ground edge, so neighbours at different levels share it exactly.
// Each tile is a binary glTF with KHR_mesh_quantization and EXT_meshopt_compression. The file name ends in .bin
// because GitHub Pages compresses that type and not .glb.
//
//   node --max-old-space-size=14000 scripts/bake_tiles.mjs .world-bake docs/world/data
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;

const [source, target] = process.argv.slice(2);
const TILE = 250,
  PARENT = 2; // level-2 tiles are PARENT x PARENT level-1 tiles
const GROUND_ERROR = { 1: 0.15, 2: 1.0 };
// Streets and railways laid on the ground are lifted a little at the levels where the ground under them is simplified,
// so that it does not come through them.
const LAID = {
  'south-transport': { 1: 0.12, 2: 0.7 },
  infrastructure: { 1: 0.1, 2: 0.6 },
  // The still water of the marsh ditches, a few metres wide, would sink into the simplified banks.
  'marsh-ditches': { 1: 0.2, 2: 1.7 },
};
const FAR_MIN_WIDTH = 1.5, // level 2 keeps objects at least this thick and this long
  FAR_MIN_LENGTH = 4;
const SPLIT_LENGTH = 100; // longer connected objects (parapets, tracks) are cut by triangle

const types = { Float32Array, Uint32Array, Uint16Array, Uint8Array };
function read(path, type) {
  const b = readFileSync(path);
  return new types[type](b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

/* ---------- Materials: one group per shading behaviour, colours in a palette ---------- */
// Numbers already given out are kept, so that a tile whose contents did not change keeps its file.
const before = existsSync(join(target, 'world.json')) ? JSON.parse(readFileSync(join(target, 'world.json'))) : null;
const palette = before?.palette ?? [],
  groups = (before?.groups ?? []).map((g) => ({ key: JSON.stringify(g), ...g }));
function colourIndex(rgb) {
  const c = rgb.map((v) => Math.round(v * 1e5) / 1e5);
  let i = palette.findIndex((p) => p.every((v, k) => v === c[k]));
  if (i < 0) i = palette.push(c) - 1;
  return i;
}
function groupOf(m, record) {
  const f = m.flags,
    weathered = Boolean(f.surface) && f.surface !== 'tram-rails';
  const g = {
    shared: m.shared,
    roughness: m.roughness,
    metalness: m.metalness,
    side: m.side,
    alphaTest: m.alphaTest,
    polygonOffset: m.polygonOffset,
    program: m.program,
    track: f.track, // rail, sleeper or bed: drawn better close to the reader (docs/world/track.js)
    weathered,
    wall: ['brick', 'wood'].includes(f.surface),
    wet: Boolean(f.wetBed),
    soil: Boolean(f.gardenSoil),
    sediment: Boolean(record.attributes.sediment) && !m.shared,
    tidalFloat: Boolean(f.tidalFloat),
    tidalRest: f.tidalRest, // a craft on the mud: lifts only once the water is this far above low water
    fixedLevel: record.fixedLevel,
    map: m.map,
    bump: m.bump,
    bumpScale: m.bumpScale,
    cast: record.cast,
  };
  const key = JSON.stringify(g);
  let i = groups.findIndex((x) => x.key === key);
  if (i < 0) i = groups.push({ key, ...g }) - 1;
  return i;
}

/* ---------- Loading ---------- */
// Triangles of no area have no normal, and would pass that on (as black) to a neighbour welded to them.
function withoutSlivers(P, I) {
  const out = new Uint32Array(I.length);
  let n = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3],
      [ux, uy, uz] = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]],
      [vx, vy, vz] = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-6) continue;
    out.set([I[t], I[t + 1], I[t + 2]], n);
    n += 3;
  }
  return out.slice(0, n);
}
function loadTier(tier, want) {
  const dir = join(source, tier),
    scene = JSON.parse(readFileSync(join(dir, 'scene.json')));
  const meshes = [];
  for (const r of scene.records) {
    const m = scene.materials[r.material],
      // The extension's tidal sheets are already cut on the tile grid. They
      // travel with the land at every level, including the solid walking tiles.
      tidalSheet = m.shared === 'tidalWater' && r.layer === 'thames-barking',
      water = !tidalSheet && (m.shared === 'water' || m.shared === 'tidalWater'),
      ground = m.shared === 'land' || Boolean(r.attributes.sediment);
    if (!want({ ground, water })) continue;
    const get = (name) => (r.attributes[name] ? read(join(dir, `m${r.i}.${name}`), r.attributes[name].type) : null);
    let P = get('position'),
      N = get('normal'),
      I = r.index ? read(join(dir, `m${r.i}.index`), r.index.type) : null;
    if (r.range && I) I = I.slice(r.range[0], r.range[0] + r.range[1]);
    I = I ? Uint32Array.from(I) : Uint32Array.from({ length: P.length / 3 }, (_, i) => i);
    if (ground) I = withoutSlivers(P, I);
    let U = m.map ? get('uv') : null;
    const matrices = r.instances
      ? Array.from(
          { length: r.instances },
          (
            (all) => (_, i) =>
              all.subarray(i * 16, i * 16 + 16)
          )(read(join(dir, `m${r.i}.instances`), 'Float32Array'))
        )
      : [r.matrix];
    const n = P.length / 3,
      total = n * matrices.length;
    const position = new Float32Array(total * 3),
      normal = new Float32Array(total * 3);
    matrices.forEach((e, k) => {
      for (let i = 0; i < n; i++) {
        const o = (k * n + i) * 3,
          [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]],
          [a, b, c] = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
        for (let d = 0; d < 3; d++) {
          position[o + d] = e[d] * x + e[4 + d] * y + e[8 + d] * z + e[12 + d];
          normal[o + d] = e[d] * a + e[4 + d] * b + e[8 + d] * c;
        }
      }
    });
    if (matrices.length > 1) {
      const all = new Uint32Array(I.length * matrices.length);
      matrices.forEach((_, k) => I.forEach((v, i) => (all[k * I.length + i] = v + k * n)));
      I = all;
      if (U) U = Float32Array.from({ length: total * 2 }, (_, i) => U[i % (n * 2)]);
    }
    const S = get('sediment'),
      L = get('landCover'),
      C = m.vertexColors ? get('color') : null;
    let paint = null;
    if (C)
      paint = Uint16Array.from({ length: n }, (_, i) => colourIndex([0, 1, 2].map((k) => C[i * 3 + k] * m.color[k])));
    meshes.push({
      position,
      normal,
      uv: U,
      sediment: S,
      cover: L,
      paint,
      colour: colourIndex(m.color),
      index: I,
      group: groupOf(m, r),
      laid: LAID[r.layer],
      ground,
      tidalSheet,
      water,
    });
  }
  return { scene, meshes };
}

/* ---------- Geometry helpers ---------- */
// First vertex at each position (to the millimetre), by open addressing: Maps are too slow for tens of millions.
function weld(P) {
  const n = P.length / 3,
    size = 1 << Math.ceil(Math.log2(n * 2 + 16)),
    table = new Int32Array(size).fill(-1),
    out = new Uint32Array(n),
    q = new Int32Array(n * 3);
  for (let i = 0; i < n * 3; i++) q[i] = Math.round(P[i] * 1000);
  for (let i = 0; i < n; i++) {
    const a = q[i * 3],
      b = q[i * 3 + 1],
      c = q[i * 3 + 2];
    let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 0;
    h = (h ^ (h >>> 15)) & (size - 1);
    for (;;) {
      const j = table[h];
      if (j < 0) {
        table[h] = out[i] = i;
        break;
      }
      if (q[j * 3] === a && q[j * 3 + 1] === b && q[j * 3 + 2] === c) {
        out[i] = j;
        break;
      }
      h = (h + 1) & (size - 1);
    }
  }
  return out;
}
// Connected objects: id per triangle, with each object's bounds.
function components(mesh) {
  const w = weld(mesh.position),
    parent = Uint32Array.from(w, (_, i) => i),
    find = (i) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]];
      return i;
    };
  const I = mesh.index;
  for (let t = 0; t < I.length; t += 3) {
    const a = find(w[I[t]]);
    for (const k of [1, 2]) parent[find(w[I[t + k]])] = a;
  }
  const ids = new Map(),
    of = new Uint32Array(I.length / 3),
    boxes = [];
  for (let t = 0; t < I.length; t += 3) {
    const root = find(w[I[t]]);
    let id = ids.get(root);
    if (id === undefined) {
      ids.set(root, (id = boxes.length));
      boxes.push([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    }
    of[t / 3] = id;
    const b = boxes[id];
    for (let k = 0; k < 3; k++)
      for (let d = 0; d < 3; d++) {
        const v = mesh.position[I[t + k] * 3 + d];
        if (v < b[d]) b[d] = v;
        if (v > b[d + 3]) b[d + 3] = v;
      }
  }
  return { of, boxes };
}
const tileKey = (x, z, size) => `${Math.floor(x / size)},${Math.floor(z / size)}`;

// tiles: key -> [{ mesh, index }]
function place(tiles, mesh, size, keep = null) {
  const lists = new Map(),
    I = mesh.index,
    P = mesh.position,
    parts = mesh.ground || mesh.tidalSheet ? null : (mesh.parts ??= components(mesh));
  for (let t = 0; t < I.length; t += 3) {
    const box = parts?.boxes[parts.of[t / 3]];
    if (box && keep && !keep(box)) continue;
    const whole = box && Math.max(box[3] - box[0], box[5] - box[2]) <= SPLIT_LENGTH;
    const key = whole
      ? tileKey((box[0] + box[3]) / 2, (box[2] + box[5]) / 2, size)
      : tileKey(
          (P[I[t] * 3] + P[I[t + 1] * 3] + P[I[t + 2] * 3]) / 3,
          (P[I[t] * 3 + 2] + P[I[t + 1] * 3 + 2] + P[I[t + 2] * 3 + 2]) / 3,
          size
        );
    if (!lists.has(key)) lists.set(key, []);
    lists.get(key).push(I[t], I[t + 1], I[t + 2]);
  }
  for (const [key, index] of lists) {
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push({ mesh, index: Uint32Array.from(index) });
  }
}

// Simplify one tile's piece of a ground mesh. Open edges (tile and mesh boundaries) are locked.
function simplifyGround({ mesh, index }, error) {
  const local = new Map(),
    source = [],
    positions = [];
  // Compact to this tile, joining vertices at one position so shared edges are recognised as interior.
  const at = new Map(),
    compact = new Uint32Array(index.length);
  index.forEach((v, i) => {
    let j = local.get(v);
    if (j === undefined) {
      const p = [0, 1, 2].map((k) => mesh.position[v * 3 + k]),
        key = p.map((c) => Math.round(c * 1000)).join();
      j = at.get(key);
      if (j === undefined) {
        j = source.push(v) - 1;
        positions.push(...p);
        at.set(key, j);
      }
      local.set(v, j);
    }
    compact[i] = j;
  });
  const P = Float32Array.from(positions),
    A = new Float32Array(source.length * 3);
  source.forEach((v, i) => {
    A[i * 3] = mesh.sediment ? mesh.sediment[v] / 255 : 0;
    A[i * 3 + 1] = mesh.cover ? mesh.cover[v * 2] / 255 : 0;
    A[i * 3 + 2] = mesh.cover ? mesh.cover[v * 2 + 1] / 255 : 0;
  });
  const clean = [];
  for (let t = 0; t < compact.length; t += 3) {
    const [a, b, c] = [compact[t], compact[t + 1], compact[t + 2]];
    if (a !== b && b !== c && a !== c) clean.push(a, b, c);
  }
  if (!clean.length) return null;
  // A full change of ground colour (mud to grass) counts as 64 times the error, or ditch mud smears over the fields.
  const w = error * 64,
    scale = MeshoptSimplifier.getScale(P, 3);
  const [out] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(clean),
    P,
    3,
    A,
    3,
    [w / scale, w / scale, w / scale],
    null,
    0,
    error / scale,
    ['LockBorder']
  );
  return { mesh, index: out.map((i) => source[i]) };
}

/* ---------- Writing ---------- */
const stats = {};
const pad4 = (n) => (n + 3) & ~3;
function writeTile(level, name, pieces) {
  const byGroup = new Map();
  for (const piece of pieces) {
    if (!piece?.index.length) continue;
    if (!byGroup.has(piece.mesh.group)) byGroup.set(piece.mesh.group, []);
    byGroup.get(piece.mesh.group).push(piece);
  }
  if (!byGroup.size) return null;
  const chunks = [],
    json = {
      asset: { version: '2.0', generator: 'west-ham bake_tiles.mjs' },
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
    };
  let offset = 0,
    raw = 0,
    triangles = 0;
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const view = (bytes, count, stride, mode, encoded) => {
    json.bufferViews.push({
      buffer: 1,
      byteOffset: raw,
      byteLength: bytes,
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
    raw += pad4(bytes);
    chunks.push(encoded, new Uint8Array(pad4(encoded.length) - encoded.length));
    offset += pad4(encoded.length);
    return json.bufferViews.length - 1;
  };
  const accessor = (a) => json.accessors.push(a) - 1;
  for (const [group, list] of [...byGroup].sort((a, b) => a[0] - b[0])) {
    const g = groups[group],
      hasUv = Boolean(g.map),
      hasGround = g.shared === 'land' || g.sediment,
      stride = 12 + (hasUv ? 8 : 0) + (hasGround ? 4 : 0);
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    let count = 0;
    for (const { mesh, index } of list) {
      count += index.length;
      for (const v of index)
        for (let k = 0; k < 3; k++) {
          const c = mesh.position[v * 3 + k];
          if (c < lo[k]) lo[k] = c;
          if (c > hi[k]) hi[k] = c;
        }
    }
    // A power-of-two step on a shared grid, so vertices common to two tiles round to the same place.
    let step = hasGround ? (level === 2 ? 1 / 32 : 1 / 128) : 1 / 512;
    while (Math.max(...hi.map((h, k) => h - Math.floor(lo[k]))) / step > 65000) step *= 2;
    const origin = lo.map((v) => Math.floor(v));
    // Vertices are joined on their packed bytes, so flat-shaded corners stay separate and the rest are shared.
    const packed = new Uint8Array(count * stride),
      words = new Uint32Array(packed.buffer),
      data = new DataView(packed.buffer),
      W = stride / 4,
      size = 1 << Math.ceil(Math.log2(count * 2 + 16)),
      table = new Int32Array(size).fill(-1),
      index = new Uint32Array(count);
    let unique = 0,
      n = 0;
    for (const { mesh, index: source } of list)
      for (const v of source) {
        const o = unique * stride;
        for (let k = 0; k < 3; k++)
          data.setUint16(o + k * 2, Math.round((mesh.position[v * 3 + k] - origin[k]) / step), true);
        data.setUint16(o + 6, mesh.paint ? mesh.paint[v] : mesh.colour, true);
        const [a, b, c] = [mesh.normal[v * 3], mesh.normal[v * 3 + 1], mesh.normal[v * 3 + 2]],
          l = Math.hypot(a, b, c) || 1;
        [a, b, c].forEach((c2, k) => data.setInt8(o + 8 + k, Math.round((c2 / l) * 127)));
        data.setInt8(o + 11, 0);
        let q = o + 12;
        if (hasUv) {
          for (const k of [0, 1])
            data.setFloat32(q + k * 4, Math.round((mesh.uv?.[v * 2 + k] ?? 0) * 1024) / 1024 + 0, true);
          q += 8;
        }
        if (hasGround) {
          data.setUint8(q, mesh.sediment ? mesh.sediment[v] : 0);
          data.setUint8(q + 1, mesh.cover ? mesh.cover[v * 2] : 0);
          data.setUint8(q + 2, mesh.cover ? mesh.cover[v * 2 + 1] : 0);
          data.setUint8(q + 3, 0);
        }
        const w = unique * W;
        let h = 0;
        for (let k = 0; k < W; k++) h = Math.imul(h ^ words[w + k], 0x9e3779b1) ^ (h >>> 13);
        h = (h ^ (h >>> 16)) & (size - 1);
        for (;;) {
          const j = table[h];
          if (j < 0) {
            table[h] = unique;
            index[n++] = unique++;
            break;
          }
          let same = true;
          for (let k = 0; k < W && same; k++) same = words[j * W + k] === words[w + k];
          if (same) {
            index[n++] = j;
            break;
          }
          h = (h + 1) & (size - 1);
        }
      }
    const kept = [];
    const samePoint = (a, b) =>
      words[a * W] === words[b * W] && data.getUint16(a * stride + 4, true) === data.getUint16(b * stride + 4, true);
    for (let t = 0; t < n; t += 3) {
      const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
      if (!samePoint(a, b) && !samePoint(b, c) && !samePoint(a, c)) kept.push(a, b, c);
    }
    if (!kept.length) continue;
    const order = Uint32Array.from(kept),
      [remap, used] = MeshoptEncoder.reorderMesh(order, true, true);
    const pick = (from, bytes) => {
      const out = new Uint8Array(used * bytes);
      for (let i = 0; i < unique; i++)
        // Not just unused ones: the map stops short when the last vertices belong only to dropped slivers.
        if (remap[i] < used) out.set(packed.subarray(i * stride + from, i * stride + from + bytes), remap[i] * bytes);
      return out;
    };
    const attribute = (from, bytes) => {
      const a = pick(from, bytes);
      return view(a.length, used, bytes, 'ATTRIBUTES', MeshoptEncoder.encodeVertexBuffer(a, used, bytes));
    };
    const pv = attribute(0, 8),
      span = hi.map((h, k) => Math.round((h - origin[k]) / step)),
      base = lo.map((v, k) => Math.round((v - origin[k]) / step));
    const attributes = {
      POSITION: accessor({ bufferView: pv, componentType: 5123, count: used, type: 'VEC3', min: base, max: span }),
      _PAINT: accessor({ bufferView: pv, byteOffset: 6, componentType: 5123, count: used, type: 'SCALAR' }),
      NORMAL: accessor({
        bufferView: attribute(8, 4),
        componentType: 5120,
        normalized: true,
        count: used,
        type: 'VEC3',
      }),
    };
    if (hasUv)
      attributes.TEXCOORD_0 = accessor({
        bufferView: attribute(12, 8),
        componentType: 5126,
        count: used,
        type: 'VEC2',
      });
    if (hasGround) {
      const gv = attribute(12 + (hasUv ? 8 : 0), 4);
      attributes._SEDIMENT = accessor({
        bufferView: gv,
        componentType: 5121,
        normalized: true,
        count: used,
        type: 'SCALAR',
      });
      attributes._LANDCOVER = accessor({
        bufferView: gv,
        byteOffset: 1,
        componentType: 5121,
        normalized: true,
        count: used,
        type: 'VEC2',
      });
    }
    const wide = used > 65535,
      ids = wide ? order : Uint16Array.from(order),
      idBytes = new Uint8Array(ids.buffer);
    const iv = view(
      idBytes.length,
      ids.length,
      wide ? 4 : 2,
      'TRIANGLES',
      MeshoptEncoder.encodeIndexBuffer(idBytes, ids.length, wide ? 4 : 2)
    );
    const indices = accessor({ bufferView: iv, componentType: wide ? 5125 : 5123, count: ids.length, type: 'SCALAR' });
    const material = json.materials.push({ name: `g${group}` }) - 1;
    json.meshes.push({ primitives: [{ attributes, indices, material }] });
    json.scenes[0].nodes.push(
      json.nodes.push({ mesh: json.meshes.length - 1, translation: origin, scale: [step, step, step] }) - 1
    );
    triangles += ids.length / 3;
    for (let k = 0; k < 3; k++) {
      box[k] = Math.min(box[k], lo[k]);
      box[k + 3] = Math.max(box[k + 3], hi[k]);
    }
  }
  if (!triangles) return null;
  json.buffers[0].byteLength = offset;
  json.buffers[1].byteLength = raw;
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc(pad4(text.length) - text.length, 32)]);
  const head = Buffer.alloc(20),
    bin = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + text.length + offset, 8);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  bin.writeUInt32LE(offset, 0);
  bin.writeUInt32LE(0x004e4942, 4);
  const file = Buffer.concat([head, text, bin, ...chunks]),
    hash = createHash('sha256').update(file).digest('hex').slice(0, 10),
    path = `${name}.${hash}.glb.bin`;
  writeFileSync(join(target, path), file);
  const zipped = gzipSync(file, { level: 9 }).length;
  const s = (stats[level] ??= { tiles: 0, triangles: 0, gpuMB: 0, downloadMB: 0, draws: 0, largestKB: 0 });
  s.tiles++;
  s.triangles += triangles;
  s.gpuMB += raw / 1e6;
  s.downloadMB += zipped / 1e6;
  s.draws += json.meshes.length;
  s.largestKB = Math.max(s.largestKB, Math.round(zipped / 1e3));
  return { file: path, box: box.map((v) => Math.round(v * 10) / 10), triangles, gpu: raw, bytes: zipped };
}

/* ---------- Bake ---------- */
mkdirSync(target, { recursive: true });
const log = (...a) => console.log(((performance.now() / 1000) | 0) + 's', ...a);

const full = loadTier('full', () => true);
log(
  'full tier',
  full.meshes.reduce((n, m) => n + m.index.length / 3, 0),
  'triangles'
);
const ground = full.meshes.filter((m) => m.ground),
  water = full.meshes.filter((m) => m.water);
const level0 = new Map(),
  level1 = new Map(),
  level2 = new Map(),
  groundTiles = new Map(),
  farGround = new Map();
for (const m of ground) {
  place(groundTiles, m, TILE);
  place(farGround, m, TILE * PARENT);
}
for (const m of full.meshes) if (!m.water && !m.ground) place(level0, m, TILE);
const add = (tiles, key, pieces) => tiles.set(key, [...(tiles.get(key) || []), ...pieces.filter(Boolean)]);
const tiles = [];
const emit = (level, map) => {
  for (const [key, pieces] of [...map].sort()) {
    const written = writeTile(level, `l${level}_${key.replace(',', '_')}`, pieces);
    if (written) tiles.push({ level, x: Number(key.split(',')[0]), z: Number(key.split(',')[1]), ...written });
    map.delete(key);
  }
  log('level', level, JSON.stringify(stats[level]));
};
for (const [key, pieces] of groundTiles) add(level0, key, pieces);
emit(0, level0);
for (const [key, pieces] of groundTiles)
  add(
    level1,
    key,
    pieces.map((p) => simplifyGround(p, GROUND_ERROR[1]))
  );
for (const [key, pieces] of farGround)
  add(
    level2,
    key,
    pieces.map((p) => simplifyGround(p, GROUND_ERROR[2]))
  );
log('ground simplified');
full.meshes = null;
const lite = loadTier('lite', ({ ground: g, water: w }) => !g && !w);
const far = (b) => {
  const d = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((p, q) => p - q);
  return d[1] >= FAR_MIN_WIDTH && d[2] >= FAR_MIN_LENGTH;
};
// The group remembers the lift, so that a flood can hide what is really under its water (docs/world/materials.js).
const liftedGroup = (index, lift) => {
  const { key: _key, ...g } = groups[index],
    key = JSON.stringify({ ...g, lift });
  const i = groups.findIndex((x) => x.key === key);
  return i < 0 ? groups.push({ key, ...g, lift }) - 1 : i;
};
const lifted = (m, by) => ({
  ...m,
  parts: undefined,
  group: liftedGroup(m.group, by),
  position: m.position.map((v, i) => (i % 3 === 1 ? v + by : v)),
});
for (const m of lite.meshes) {
  place(level1, m.laid ? lifted(m, m.laid[1]) : m, TILE);
  place(level2, m.laid ? lifted(m, m.laid[2]) : m, TILE * PARENT, far);
}
emit(1, level1);
emit(2, level2);
const waterPieces = water.map((mesh) => ({ mesh, index: mesh.index }));
const waterTile = writeTile('water', 'water', waterPieces);
log('water', JSON.stringify(stats.water));

const { records: _r, materials: _m, points, sewer, tide, ...scene } = full.scene;
const docs = (file) => JSON.parse(readFileSync(new URL(`../docs/data/${file}`, import.meta.url)));
const coal = docs('coal-traffic.json');
writeFileSync(
  join(target, 'world.json'),
  JSON.stringify({
    schema: 1,
    ...scene,
    images: JSON.parse(readFileSync(join(target, 'images.json'))),
    sewer: { route: sewer.route, height: sewer.height },
    tide: { low: tide.low, high: tide.high, cycleSeconds: tide.cycleSeconds },
    // Open holds, where the water surface is not drawn (realism.js).
    barges: docs('ground-plan.json').neighbourhood.barges.map((b) => [b.x, b.z, b.heading]),
    coalTraffic: {
      vessels: coal.vessels.map(({ form, x, z, heading }) => ({ form, x, z, heading })),
      forms: Object.fromEntries(Object.entries(coal.forms).map(([k, f]) => [k, { holds: f.holds }])),
    },
    tileMetres: TILE,
    parentTiles: PARENT,
    palette,
    groups: groups.map(({ key: _k, ...g }) => g),
    water: waterTile,
    smoke: points,
    tiles,
  })
);
log('groups', groups.length, 'colours', palette.length, 'tiles', tiles.length);

// Superseded files are never deleted here: list them and let the author remove them.
const current = new Set([
  ...tiles.map((t) => t.file),
  waterTile.file,
  ...Object.values(JSON.parse(readFileSync(join(target, 'images.json')))),
]);
const stale = readdirSync(target).filter((f) => /\.(glb\.bin|webp)$/.test(f) && !current.has(f));
writeFileSync(join(source, 'stale.txt'), stale.map((f) => resolve(target, f) + '\n').join(''));
if (stale.length)
  console.log(
    `${stale.length} superseded files remain. To remove them:\n  xargs -d '\\n' rm -- < ${resolve(source, 'stale.txt')}`
  );
