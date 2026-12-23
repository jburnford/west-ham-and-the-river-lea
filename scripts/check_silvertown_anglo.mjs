import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root)));
const data = read('docs/data/silvertown-anglo.json');
const source = read('data/maps/silvertown-anglo-traces.geojson');
const knight = read('docs/data/silvertown-factories.json');
assert.equal(data.crs, 'EPSG:27700');
assert.deepEqual(data.origin, { easting: 538900, northing: 183209 });
for (const [path, hash] of Object.entries(data.inputHashes)) {
  assert.equal(
    createHash('sha256')
      .update(readFileSync(new URL(path, root)))
      .digest('hex'),
    hash,
    `Stale Anglo source: ${path}`
  );
}
const records = new Map(
  [
    ...data.buildings,
    ...data.structures,
    ...data.yards,
    ...data.loadingPlatforms,
    ...data.outdoorTanks,
    ...data.railways,
    ...data.galleries,
    ...data.canopies,
    ...data.processTowers,
    ...data.dryingFrames,
    ...data.overheadRoutes,
    ...data.unfinishedPiers,
  ].map((r) => [r.id, r])
);
assert.equal(records.size, source.features.length, 'Source features missing or duplicated');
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
    assert(Math.abs(local[i][0] + data.origin.easting - bng[i][0]) < 1e-5, 'Anglo easting round trip drift');
    assert(Math.abs(data.origin.northing - local[i][1] - bng[i][1]) < 1e-5, 'Anglo northing sign or origin drift');
  }
}
assert.equal(data.buildings.length, 39);
assert.equal(data.structures.length, 3);
assert.equal(data.structures.filter((s) => s.mappedHeightFeet).length, 1);
assert.equal(data.structures.find((s) => s.mappedHeightFeet).height, 150 * 0.3048);
assert.equal(data.buildings.find((b) => b.mappedEavesFeet).height, 30 * 0.3048);
assert.deepEqual(
  data.processTowers.map((t) => t.planHeightNumber),
  [80, 70, 50, 80]
);
assert(
  data.processTowers.every(
    (t) => t.heightUnitStatus === 'provisional-feet' && t.heightEvidence.startsWith('Explicit estimate')
  )
);
assert(data.dryingFrames.every((f) => !f.roof && f.functionEvidence.includes('no roof')));
assert.equal(data.unfinishedPiers[0].partialDeckFraction, 0.2);
assert.equal(data.dryingFrames[0].height, 6 * 0.3048);
assert.equal(data.dryingFrames[0].mappedHeightFeet, 6);
assert(data.unfinishedPiers[0].evidence.includes('Under Constr.'));
assert.equal(data.outdoorTanks.length, 4);
assert(
  data.pierWaterCoverage.every((p) => p.coverage > 0.9),
  'Unfinished pier returned to dry ground'
);
assert.equal(data.independentEnvelopeChecks.length, 4);
assert(data.independentEnvelopeChecks.every((p) => p.tracedAreaCoveredByOSEnvelope >= p.minimumCoverage));
assert(data.outdoorTanks.every((t) => t.contents === 'water'));
assert.equal(knight.buildings.length, 36);
assert.equal(read('docs/data/silvertown-lyle.json').buildings.length, 41);
assert.deepEqual(data.railBuildingIntersections, []);

// A mapped open first storey must contain posts, not an opaque wall to ground.
const THREE = await import('three');
const { factoryBuildings } = await import('../docs/factory-buildings.js');
const geometry = await import('../docs/lib/geometry.js');
globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
const materials = Object.fromEntries(
  ['wood', 'brick', 'dark', 'iron', 'roof', 'stone', 'window'].map((k) => [k, new THREE.MeshStandardMaterial()])
);
const building = data.buildings.find((b) => b.openGroundStoreyHeight);
const scene = new THREE.Scene();
const result = factoryBuildings({
  THREE,
  scene,
  materials,
  data: { sites: data.sites, buildings: [building], structures: [], holders: [] },
  box: geometry.box.bind(null, THREE),
  cylinder: geometry.cylinder.bind(null, THREE),
  beam: geometry.beam.bind(null, THREE),
});
assert.equal(result.openGroundStoreys.length, 1);
const wall = scene.children.find((o) => o.material === materials.iron && o.geometry.type === 'BufferGeometry');
assert(wall, 'Open chamber upper walls missing');
const positions = wall.geometry.getAttribute('position');
for (let i = 0; i < positions.count; i++)
  assert(positions.getY(i) >= 0.12 + building.openGroundStoreyHeight - 0.161, 'Opaque wall below open storey');
assert(scene.children.filter((o) => o.geometry.type === 'CylinderGeometry').length > 30, 'Iron stanchions missing');
console.log(
  'Anglo source hashes, BNG round trips, mapped heights, provisional acid units, unfinished pier and open-storey geometry passed.'
);
