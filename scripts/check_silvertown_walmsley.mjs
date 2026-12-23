import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { walmsleyFactories } from '../docs/silvertown-walmsley.js';
import * as geometry from '../docs/lib/geometry.js';

const root = new URL('../', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root)));
const data = read('docs/data/silvertown-walmsley.json');
const source = read('data/maps/silvertown-walmsley-traces.geojson');
const registration = read('data/maps/silvertown-walmsley-registration.json');
assert.equal(data.crs, 'EPSG:27700');
assert.deepEqual(data.origin, { easting: 538900, northing: 183209 });
for (const [path, hash] of Object.entries(data.inputHashes)) {
  assert.equal(
    createHash('sha256')
      .update(readFileSync(new URL(path, root)))
      .digest('hex'),
    hash,
    `Stale Walmsley source: ${path}`
  );
}
const sheet = registration.sheets.g33;
assert.equal(
  createHash('sha256')
    .update(readFileSync(new URL(sheet.sourceArchive, root)))
    .digest('hex'),
  sheet.sha256
);
assert(sheet.rmsMetres < 0.5);
assert(sheet.independentChecks.every((c) => c.tracedAreaCoveredByOSEnvelope > 0.9));
assert.deepEqual(data.provenance.planSourceUrls, source.planSourceUrls);
assert(data.provenance.planSourceUrls[0].includes('sheet_33_'));
const records = new Map(
  [...data.buildings, ...data.structures, ...data.yards, ...data.galleries].map((r) => [r.id, r])
);
assert.equal(records.size, source.features.length);
for (const feature of source.features) {
  const record = records.get(feature.properties.id);
  const type = feature.geometry.type;
  const bng =
    type === 'Polygon'
      ? feature.geometry.coordinates[0].slice(0, -1)
      : type === 'Point'
        ? [feature.geometry.coordinates]
        : feature.geometry.coordinates;
  const local = type === 'Polygon' ? record.footprint : type === 'Point' ? [[record.x, record.z]] : record.route;
  assert.equal(bng.length, local.length);
  for (let i = 0; i < bng.length; i++) {
    assert(Math.abs(local[i][0] + data.origin.easting - bng[i][0]) < 1e-5);
    assert(Math.abs(data.origin.northing - local[i][1] - bng[i][1]) < 1e-5);
  }
}
assert.equal(data.structures.length, 1);
assert.equal(data.structures[0].mappedHeightFeet, 180);
assert.equal(data.structures[0].height, 180 * 0.3048);
assert.equal(data.structures[0].section, 'octagonal');
assert(data.buildings.every((b) => b.heightEvidence.startsWith('Explicit estimate')));
assert.equal(data.buildings.filter((b) => b.goadStoreyLabel === '1=2').length, 3);
assert(data.buildings.filter((b) => b.goadStoreyLabel === '1=2').every((b) => b.storeys === 1));
assert.equal(data.galleries.length, 2);
assert.deepEqual(data.railBuildingIntersections, []);
const app = readFileSync(new URL('docs/app.js', root), 'utf8');
for (const renderer of ['silvertownFactories', 'lyleFactories', 'angloFactories', 'walmsleyFactories']) {
  assert.equal(
    app.match(new RegExp(`scene.userData.${renderer} = ${renderer}\\(`, 'g')).length,
    1,
    `${renderer} constructed more than once`
  );
}
// Exercise the actual meshes: a missing chimney radius produces NaN positions,
// while lost kiln hoods and opaque tank supports change the rendered structure.
globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
const materials = Object.fromEntries(
  ['wood', 'brick', 'dark', 'iron', 'roof', 'stone', 'window', 'plot'].map((k) => [k, new THREE.MeshStandardMaterial()])
);
const scene = new THREE.Scene();
const counts = walmsleyFactories({
  THREE,
  scene,
  materials,
  data,
  level: () => 0,
  regionalGround: [],
  box: geometry.box.bind(null, THREE),
  cylinder: geometry.cylinder.bind(null, THREE),
  beam: geometry.beam.bind(null, THREE),
});
assert.equal(counts.ranges, 17);
assert.equal(counts.chimneysWithMappedHeights, 1);
assert.equal(counts.kilnHoods.length, 2);
assert(counts.kilnHoods.every((k) => k.top > k.eaves + 5));
assert.equal(counts.openGroundStoreys.length, 1);
assert.equal(counts.roofTanks.length, 1);
assert.equal(counts.roofTanks[0].contents, null);
assert.equal(scene.children.filter((o) => o.name.endsWith('estimated louvred kiln hood')).length, 2);
scene.traverse((o) => {
  const positions = o.geometry?.getAttribute('position');
  if (positions) assert(positions.array.every(Number.isFinite), `Invalid mesh ${o.name}`);
});
console.log(
  'Walmsley G33 source, BNG round trips, 180-foot shaft, finite kiln meshes and single factory construction passed.'
);
