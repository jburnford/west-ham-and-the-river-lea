// The northern streets: they lie on the drawn ground, meet the railway bridges, and no row of houses stands in them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyNorthStreets } from '../docs/north-streets.js';
const path = (f) => new URL(`../docs/data/${f}`, import.meta.url),
  read = (f) => JSON.parse(readFileSync(path(f))),
  floats = (f, Type = Float32Array) => {
    const b = readFileSync(path(f));
    return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  },
  northStreets = read('north-streets.json'),
  infrastructure = read('infrastructure.json'),
  housingDetail = read('housing-detail.json'),
  rails = read('borough-railways.json'),
  before = housingDetail.rows.length;
applyNorthStreets({ northStreets, infrastructure, housingDetail });
assert.equal(housingDetail.rows.length, 0, 'the districts have replaced every early row of houses');
assert(infrastructure.roadTriangles.length > 2000, 'the High Street and the mill lanes stay');
for (const list of Object.values(infrastructure.roadSurfaces)) for (const t of list) assert.equal(t.length, 3);

const { road } = northStreets.surfaces,
  p = floats(road.positionFile),
  index = floats(road.indexFile, Uint32Array),
  size = 25,
  cells = new Map();
for (let i = 0; i < index.length; i += 3) {
  const at = [0, 1, 2].map((k) => index[i + k] * 3),
    xs = at.map((k) => p[k]),
    zs = at.map((k) => p[k + 2]);
  for (let x = Math.floor(Math.min(...xs) / size); x <= Math.max(...xs) / size; x++)
    for (let z = Math.floor(Math.min(...zs) / size); z <= Math.max(...zs) / size; z++) {
      const k = `${x},${z}`;
      cells.has(k) ? cells.get(k).push(at) : cells.set(k, [at]);
    }
}
const surface = (x, z) => {
  for (const [a, b, c] of cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? []) {
    const d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]),
      u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d,
      v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d;
    if (u >= 0 && v >= 0 && u + v <= 1) return u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1];
  }
  return null;
};
// Every named street can be walked along most of its length.
let bare = 0,
  all = 0;
for (const s of northStreets.streets)
  for (let i = 1; i < s.route.length; i++) {
    const [a, b] = [s.route[i - 1], s.route[i]];
    all++;
    if (surface((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) === null) bare++;
  }
assert(bare / all < 0.06, `${bare} of ${all} stretches of street have no road`);
// The road comes up to the deck of each bridge it joins.
assert(northStreets.bridgesJoined.length >= 9);
for (const b of rails.bridges.filter((q) => northStreets.bridgesJoined.includes(q.name)))
  for (const [t, way] of [
    [b.span[0], -1],
    [b.span[1], 1],
  ]) {
    if (way < 0 && northStreets.parapets[b.name]) continue; // a street passes over this end
    const y = surface(b.centre[0] + b.axis[0] * (t + way), b.centre[1] + b.axis[1] * (t + way));
    assert(y !== null && Math.abs(y - b.deck) < 0.5, `${b.name}: road at ${y}, deck at ${b.deck}`);
  }
// Fronts, backs and middles of the houses are clear of the roads.
const inRoad = [];
for (const r of housingDetail.rows) {
  const c = r.footprint.reduce((s, q) => [s[0] + q[0] / r.footprint.length, s[1] + q[1] / r.footprint.length], [0, 0]);
  if ([c, ...r.footprint.map((q) => [(q[0] + c[0]) / 2, (q[1] + c[1]) / 2])].some((q) => surface(...q) !== null))
    inRoad.push(r.id);
}
assert.equal(inRoad.length, 0, `houses in a road: ${inRoad}`);
console.log(`north streets ok: ${northStreets.streets.length} streets, ${bare} of ${all} stretches cut`);
