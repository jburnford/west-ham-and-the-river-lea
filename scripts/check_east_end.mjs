// The eastern end (docs/world/east): every tile is present and well formed, it stays small, mapped points are where the 25-inch
// plans have them, no building stands in water, on a road or railway, or on what was drawn before, and the ground joins.
//   node scripts/check_east_end.mjs            about ten seconds
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { MeshoptDecoder } from '../docs/vendor/three/addons/meshopt_decoder.module.js';

const LIMIT = 15e6, // bytes on disk
  REACH = 5, // metres a control point may be out
  [X0, Z0, WIDE, DEEP] = [2900, 450, 4300, 3300]; // the ground looked over, in squares of a metre
const dir = new URL('../docs/world/data/', import.meta.url),
  east = new URL('../docs/world/east/', import.meta.url),
  text = (path) => readFileSync(new URL(path, import.meta.url), 'utf8'),
  world = JSON.parse(text('../docs/world/data/world.json')),
  index = JSON.parse(text('../docs/world/east/index.json')),
  beyond = JSON.parse(text('../docs/world/distance/index.json'));
await MeshoptDecoder.ready;

// ---------- The files
assert.equal(index.tileMetres, world.tileMetres);
assert.equal(index.parentTiles, world.parentTiles);
const files = new Set(index.tiles.map((t) => t.file.replace('../east/', '')));
assert.equal(files.size, index.tiles.length);
for (const f of files) {
  assert.ok(existsSync(new URL(f, east)), `missing ${f}`);
  const bytes = readFileSync(new URL(f, east));
  assert.equal(
    createHash('sha256').update(bytes).digest('hex').slice(0, 10),
    f.split('.')[1],
    `${f} is not what it was`
  );
}
const extra = readdirSync(east).filter((f) => f !== 'index.json' && !files.has(f));
assert.deepEqual(extra, [], 'files no tile uses');
const size = ['index.json', ...files].reduce((n, f) => n + statSync(new URL(f, east)).size, 0);
assert.ok(size <= LIMIT, `${size} bytes is over the ${LIMIT} allowed`);

// ---------- What they hold
function* pieces(t) {
  const file = readFileSync(new URL(t.file, dir)),
    n = file.readUInt32LE(12),
    json = JSON.parse(file.subarray(20, 20 + n)),
    bin = file.subarray(28 + n);
  assert.equal(file.readUInt32LE(0), 0x46546c67);
  assert.equal(file.readUInt32LE(8), file.length);
  const decode = (i) => {
    const e = json.bufferViews[i].extensions.EXT_meshopt_compression,
      out = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset, e.byteOffset + e.byteLength), e.mode, e.filter); // prettier-ignore
    return out.buffer;
  };
  for (const node of json.nodes) {
    const [p] = json.meshes[node.mesh].primitives,
      group = Number(json.materials[p.material].name.slice(1)),
      a = json.accessors[p.attributes.POSITION],
      raw = new Uint16Array(decode(a.bufferView)),
      ids = json.accessors[p.indices],
      list = new (ids.componentType === 5125 ? Uint32Array : Uint16Array)(decode(ids.bufferView)),
      v = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++)
      for (let k = 0; k < 3; k++) v[i * 3 + k] = raw[i * 4 + k] * node.scale[k] + node.translation[k];
    yield { group, g: world.groups[group], v, raw, list, normal: () => new Int8Array(decode(json.accessors[p.attributes.NORMAL].bufferView)) }; // prettier-ignore
  }
}
const grid = () => new Float32Array(WIDE * DEEP).fill(-99);
function fill(to, v, list) {
  for (let t = 0; t < list.length; t += 3) {
    const [a, b, c] = [list[t] * 3, list[t + 1] * 3, list[t + 2] * 3],
      [ax, ay, az, bx, by, bz, cx, cy, cz] = [
        v[a],
        v[a + 1],
        v[a + 2],
        v[b],
        v[b + 1],
        v[b + 2],
        v[c],
        v[c + 1],
        v[c + 2],
      ],
      d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-6) continue;
    const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - X0 - 0.5)),
      i1 = Math.min(WIDE - 1, Math.floor(Math.max(ax, bx, cx) - X0 - 0.5)),
      j0 = Math.max(0, Math.ceil(Math.min(az, bz, cz) - Z0 - 0.5)),
      j1 = Math.min(DEEP - 1, Math.floor(Math.max(az, bz, cz) - Z0 - 0.5));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = X0 + i + 0.5,
          z = Z0 + j + 0.5,
          u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d,
          w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
        if (u < -1e-6 || w < -1e-6 || u + w > 1.000001) continue;
        const y = u * ay + w * by + (1 - u - w) * cy,
          at = j * WIDE + i;
        if (y > to[at]) to[at] = y;
      }
  }
}
const now = { land: grid(), water: grid(), roof: grid(), way: grid() },
  road = grid(), // its streets and its railways, without the cinder floors of the works
  before = { land: grid(), water: grid(), roof: grid(), way: grid(), top: grid() },
  where = (g) =>
    g.shared === 'land'
      ? 'land'
      : g.shared
        ? 'water'
        : g.map?.kind === 'roof'
          ? 'roof'
          : g.lift || g.track || g.roughness === 0.96
            ? 'way'
            : null;
const groups = new Set(),
  paints = new Set(),
  cells = new Map(),
  corners = { wall: [], deck: [], metal: [] };
// Cinders are the darker of the two browns used for ballast.
const floor = (p) => Math.hypot(...world.palette[p].map((v, k) => v - [0.09, 0.08, 0.06][k])) < 0.01;
let triangles = 0;
for (const t of index.tiles) {
  let here = 0;
  for (const { group, g, v, raw, list, normal } of pieces(t)) {
    assert.ok(g, 'unknown surface');
    groups.add(group);
    here += list.length / 3;
    for (let i = 0; i < v.length; i += 3) {
      const y = v[i + 1];
      if (y < -9 || y > 48) assert.fail(`${t.file}: a corner at height ${y}`);
      paints.add(raw[(i / 3) * 4 + 3]);
    }
    if (g.lift || g.shared) {
      const up = normal();
      for (const i of list)
        if (g.lift && up[i * 4 + 1] < 50) assert.fail(`${t.file}: a road or railway that stands on edge`);
    }
    if (t.level !== 1) continue;
    const kind = where(g);
    if (kind) fill(now[kind], v, list);
    if (kind === 'way')
      fill(
        road,
        v,
        list.filter((_, i) => !floor(raw[list[i - (i % 3)] * 4 + 3]))
      );
    const to = g.map?.kind === 'brick' ? corners.wall : g.map?.kind === 'wood' ? corners.deck : g.metalness === 0.5 ? corners.metal : null; // prettier-ignore
    if (to) for (let i = 0; i < v.length; i += 3) to.push([v[i], v[i + 1], v[i + 2]]);
  }
  assert.equal(here, t.triangles);
  triangles += here;
  if (t.level === 0) {
    assert.ok(
      index.tiles.some((q) => q.level === 1 && q.x === t.x && q.z === t.z),
      `${t.file} has no plainer version`
    );
    continue;
  }
  const key = t.level === 2 ? `${t.x},${t.z}` : `${Math.floor(t.x / 2)},${Math.floor(t.z / 2)}`;
  cells.set(key, { ...cells.get(key), [t.level]: true });
}
for (const [key, c] of cells) assert.ok(c[1] || !c[2], `far tile ${key} has nothing near`);
for (const p of paints) assert.ok(world.palette[p], 'unknown colour');
const sorted = (s) => [...s].sort((a, b) => a - b),
  meaning = createHash('sha256')
    .update(JSON.stringify([sorted(groups).map((i) => world.groups[i]), sorted(paints).map((i) => world.palette[i])]))
    .digest('hex');
assert.equal(meaning, index.meaning, 'surfaces or colours changed: run scripts/bake_east_end.mjs again');
for (const t of [
  ...world.tiles.filter((q) => q.level === 1),
  world.water,
  ...beyond.tiles.filter((q) => q.level === 1),
]) {
  const [ax, , az, bx, , bz] = t.box;
  if (bx < X0 || ax > X0 + WIDE || bz < Z0 || az > Z0 + DEEP) continue;
  for (const { g, v, list } of pieces(t)) fill(before[where(g) ?? 'top'], v, list);
}

// ---------- Points read from the plans
const near = (list, x, z, r) => list.filter((p) => Math.abs(p[0] - x) < r && Math.abs(p[2] - z) < r),
  out = [];
for (const line of text('../data/maps/east-end-control.txt').split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const [kind, name, sheet, place, radius] = line.split('|').map((s) => s.trim()),
    [x, z] = place.split(',').map(Number);
  let far;
  if (kind === 'ring') {
    const high = near(corners.metal, x, z, 48).filter(
        (p) => p[1] > 14 && Math.abs(Math.hypot(p[0] - x, p[2] - z) - radius) < 7
      ), // the tops of its columns
      mid = [0, 2].map((k) => (Math.min(...high.map((p) => p[k])) + Math.max(...high.map((p) => p[k]))) / 2);
    far = Math.hypot(mid[0] - x, mid[1] - z);
  } else if (kind === 'pier') {
    // The two corners at the end of the deck, and the point half way between them.
    const deck = near(corners.deck, x, z, 14),
      pairs = deck.flatMap((a) => deck.map((b) => [a, b])).filter(([a, b]) => a !== b && Math.abs(a[1] - b[1]) < 0.02 && Math.hypot(a[0] - b[0], a[2] - b[2]) > 4); // prettier-ignore
    far = Math.min(...pairs.map(([a, b]) => Math.hypot((a[0] + b[0]) / 2 - x, (a[2] + b[2]) / 2 - z)));
  } else far = Math.min(...near(corners.wall, x, z, 12).map((p) => Math.hypot(p[0] - x, p[2] - z)));
  out.push({ point: name, sheet, 'metres out': Math.round(far * 10) / 10 });
}
console.table(out);
assert.ok(out.length >= 10 && out.filter((p) => /Outfall/.test(p.point)).length >= 2);
for (const p of out) assert.ok(p['metres out'] <= REACH, `${p.point}: ${p['metres out']} m from the plan`);

// ---------- Nothing stands where it should not. A square counts when those round it do too, so that a shared edge is no fault.
const inside = (test) => {
  const bad = [];
  for (let j = 1; j < DEEP - 1; j++)
    for (let i = 1; i < WIDE - 1; i++) {
      const at = j * WIDE + i;
      if (test(at) && test(at - 1) && test(at + 1) && test(at - WIDE) && test(at + WIDE)) bad.push([X0 + i, Z0 + j]);
    }
  return bad;
};
const roof = (at) => now.roof[at] > -90,
  wet = (at) => before.water[at] > Math.max(before.land[at], -90);
for (const [what, test] of [
  ['in the river, a creek or a dock', wet],
  ['on one of its own ditches or ponds', (at) => now.water[at] > -90 && now.water[at] > now.land[at]],
  ['on one of its own roads or railways', (at) => road[at] > -90],
  ['on a road or railway drawn before', (at) => before.way[at] > -90 && now.land[at] < before.way[at]],
  ['on a building drawn before', (at) => before.roof[at] > -90],
]) {
  const bad = inside((at) => roof(at) && test(at));
  assert.deepEqual(bad.slice(0, 12), [], `${bad.length} square metres of roof ${what}`);
}

// Nowhere is there a hole: a large triangle of ground belongs to one tile only, and may be missed when single tiles are replaced.
const holes = inside(
  (at) =>
    before.land[at] < -90 &&
    before.water[at] < -90 &&
    before.top[at] < -90 &&
    before.way[at] < -90 &&
    now.land[at] < -90
);
assert.deepEqual(holes.slice(0, 12), [], `${holes.length} square metres without ground or water`);

// ---------- The ground: where the raised ground ends it lies on the ground drawn before, and the bank, roads and railways meet.
// Walls of brick and one steep wall stand up from the mud on purpose: the register says where.
const steep = text('../data/maps/east-end-1893.txt')
  .split('\n')
  .filter((l) => l.startsWith('bank |'))
  .map((l) => l.split('|').map((s) => s.trim()))
  .filter((f) => f[4] === 'quay' || f[3] === '0.5')
  .map((f) => ({ half: f[2] / 2, line: f[5].split(' ').map((p) => p.split(',').map(Number)) }));
const byWall = (x, z) =>
  steep.some(({ half, line }) =>
    line.slice(1).some(([bx, bz], i) => {
      const [ax, az] = line[i],
        t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      return Math.hypot(ax + t * (bx - ax) - x, az + t * (bz - az) - z) < half + 4;
    })
  );
const mine = (k) => Math.max(now.land[k], now.way[k]);
let edge = 0,
  proud = [];
for (let j = 1; j < DEEP - 1; j++)
  for (let i = 1; i < WIDE - 1; i++) {
    const at = j * WIDE + i;
    if (mine(at) < -90 || before.land[at] < -90) continue;
    if (![at - 1, at + 1, at - WIDE, at + WIDE].some((k) => mine(k) < -90)) continue;
    edge++;
    const under = Math.max(before.land[at], before.way[at], before.top[at]);
    if (mine(at) - under > 0.75 && !byWall(X0 + i, Z0 + j))
      proud.push([X0 + i, Z0 + j, Math.round((mine(at) - under) * 10) / 10]);
  }
console.log(
  `Edge of the raised ground: ${edge} m, of which ${proud.length} m stand over 0.75 m above the ground beside them.`
);
if (process.argv[2])
  console.log(
    proud
      .slice(0, 4000)
      .filter((_, i) => i % 25 === 0)
      .join(' ; ')
  );
assert.ok(proud.length < 150, `${proud.length} m of step where the ground should join`);
const at = (x, z) => Math.floor(z - Z0) * WIDE + Math.floor(x - X0);
for (const [name, x, z] of [
  ['Albert Road', 3694, 3166],
  ['Beckton Road', 2992, 1486],
  ['Beckton branch', 4500, 1647],
  ['Gallions branch', 4560, 2388],
]) {
  let [ours, theirs] = [Infinity, Infinity];
  for (let dx = -12; dx <= 12; dx++)
    for (let dz = -12; dz <= 12; dz++) {
      const r = Math.hypot(dx, dz);
      if (now.way[at(x + dx, z + dz)] > -90) ours = Math.min(ours, r);
      if (before.way[at(x + dx, z + dz)] > -90) theirs = Math.min(theirs, r);
    }
  assert.ok(ours < 6 && theirs < 6, `${name} does not join: ${ours.toFixed(1)} and ${theirs.toFixed(1)} m`);
}

// ---------- The ships: on the tide, with water under them when it is out, clear of the piers and of one another.
const rows = (kind) =>
    text('../data/maps/east-end-1893.txt')
      .split('\n')
      .filter((l) => l.startsWith(`${kind} |`))
      .map((l) => l.split('|').map((s) => s.trim())),
  SIZE = { 'steam-collier': [62, 9.4], 'sludge-steamer': [72, 11.6], 'paddle-ferry': [50, 18.3] },
  places = (s) => s.split(' ').map((p) => p.split(',').map(Number)),
  hulls = rows('ship').flatMap(([, form, heading, , where]) =>
    places(where).map(([x, z]) => {
      const a = (heading * Math.PI) / 180,
        [long, wide] = SIZE[form],
        points = [];
      for (let s = -0.5; s <= 0.501; s += 0.02)
        for (const t of [-0.5, 0, 0.5]) {
          const w = t * wide * (Math.abs(s) > 0.4 ? 0.5 : 1);
          points.push([x + w * Math.cos(a) + s * long * Math.sin(a), z - w * Math.sin(a) + s * long * Math.cos(a)]);
        }
      return { form, points };
    })
  );
assert.equal(hulls.length, 5);
const decks = [
    ...rows('pier').map((f) => [f[2] / 2, places(f[6])]),
    ...rows('afloat').map((f) => [f[2] / 2, places(f[3])]),
  ],
  clear = ([x, z]) =>
    Math.min(
      ...decks.flatMap(([half, line]) =>
        line.slice(1).map(([bx, bz], i) => {
          const [ax, az] = line[i],
            t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))); // prettier-ignore
          return Math.hypot(ax + t * (bx - ax) - x, az + t * (bz - az) - z) - half;
        })
      )
    );
for (const [n, { form, points }] of hulls.entries()) {
  for (const p of points) {
    assert.ok(before.land[at(...p)] < world.tide.low - 0.4, `${form} ${n} lies on the mud at ${p.map(Math.round)}`);
    assert.ok(clear(p) > 0.2, `${form} ${n} is in a pier at ${p.map(Math.round)}`);
  }
  for (const other of hulls.slice(n + 1))
    for (const p of points) for (const q of other.points) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 3, 'two ships touch'); // prettier-ignore
}
const afloat = index.tiles.filter(
  (t) => t.level < 2 && [...pieces(t)].some(({ g }) => g.tidalFloat && g.metalness === 0.12)
);
assert.ok(afloat.length >= 8, 'the ships do not ride on the tide');
assert.ok(index.summary['houses with their doors and windows'] > 850);

// ---------- It is asked for only after the opening view, and only by a reader who is near or on the way.
const stream = text('../docs/world/stream.js');
assert.match(stream, /settled \|\|= !queue\.length && !pending\.size && loaded\.size > 0;/);
assert.match(stream, /if \(settled && now >= askEast && nearEast\(eye, facing\)\) fetchEast\(\);/);
assert.equal(stream.match(/fetchEast\(\)/g).length, 2, 'something else asks for it');
assert.ok(!text('../docs/world/index.html').includes('east/index.json'));
const { nearEast } = await import('../docs/world/stream.js').catch(() => ({}));
if (nearEast) assert.ok(!nearEast([70, 110, 130], [-0.87, -0.49]));
console.log(
  `The eastern end: ${index.tiles.length} tiles, ${triangles} triangles, ${(size / 1e6).toFixed(2)} MB of ${LIMIT / 1e6}.`
);
