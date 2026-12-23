import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root)));
const data = read('docs/data/silvertown-lyle.json');
const source = read('data/maps/silvertown-lyle-traces.geojson');
const knight = read('docs/data/silvertown-factories.json');
assert.equal(data.crs, 'EPSG:27700');
assert.deepEqual(data.origin, { easting: 538900, northing: 183209 });
for (const [path, hash] of Object.entries(data.inputHashes)) {
  assert.equal(
    createHash('sha256')
      .update(readFileSync(new URL(path, root)))
      .digest('hex'),
    hash,
    `Stale Lyle source: ${path}`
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
    assert(Math.abs(local[i][0] + data.origin.easting - bng[i][0]) < 1e-5, 'Lyle easting round trip drift');
    assert(Math.abs(data.origin.northing - local[i][1] - bng[i][1]) < 1e-5, 'Lyle northing sign or origin drift');
  }
}
assert.equal(data.buildings.length, 41);
assert.equal(data.structures.length, 10);
for (const shaft of data.structures) assert.equal(shaft.height, 80 * 0.3048);
assert(data.sheetJoinTrims.every((r) => r.removedAreaM2 > 0 && r.removedAreaM2 < 10));
assert.equal(knight.buildings.length, 36);
assert.deepEqual(data.railBuildingIntersections, []);
assert(
  data.outdoorTanks.every((t) => t.contents === null),
  'Unverified tank contents became a fact'
);
console.log('Lyle source hashes, BNG round trips, ten 80-foot chimneys, sheet joins and feature completeness passed.');
