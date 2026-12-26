// The water held above the tide: each stretch stands above the one below it, under its lock's coping, and no tidal water is drawn over it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stillLevel } from '../docs/water-levels.js';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/data/${f}`, import.meta.url))),
  waterLevels = read('water-levels.json'),
  coping = Object.fromEntries(read('lea-locks.json').locks.map((l) => [l.id, l.coping])),
  riverNetwork = { waterLevel: 0.06 },
  at = (x, z) => stillLevel({ waterLevels, riverNetwork }, x, z);
const level = Object.fromEntries(waterLevels.pounds.map((p) => [p.id, p.level]));
assert.ok(level.hertford > level.hackney && level.hackney > level.bow + 1.5 && level.bow > 0.5, JSON.stringify(level));
assert.ok(
  coping['old-ford'] > level.hackney + 0.3 && coping.bottom > level.hertford + 0.3 && coping.bow > level.bow + 0.3
);
// Above and below each gate, the old river, and the creek.
for (const [name, x, z, y] of [
  ['above Old Ford Lock', -1545, -815, level.hackney],
  ['in its western chamber', -1554, -778, level.hackney],
  ['in its eastern chamber', -1543, -778, level.bow],
  ['below Old Ford Lock', -1555, -700, level.bow],
  ['the old river beyond the flood gates', -1500, -750, 0.06],
  ['the Limehouse Cut', -1200, 1390, level.bow],
  ['the Bow Back River above its lock', -895, -95, level.bow],
  ['the Bow Back River below its lock', -830, -110, 0.06],
  ['the Hertford Union above Bottom Lock', -1865, -995, level.hertford],
  ['the Hertford Union below it', -1705, -1115, level.hackney],
  ['the Channelsea', -240, -850, level.channelsea],
])
  assert.equal(at(x, z), y, name);
const tidal = { waterLevels: { pounds: [{ level: 1, polygons: waterLevels.tidePolygons }] }, riverNetwork };
assert.equal(stillLevel(tidal, -895, -95), 0.06, 'the tide is drawn above the Marshgate Lane lock');
assert.equal(stillLevel(tidal, -830, -110), 1, 'no tide below the Marshgate Lane lock');
let metres = 0;
for (const { id, level: y, banks } of waterLevels.pounds)
  for (const { crest, rows } of banks) {
    assert.ok(crest > y + 0.3, `${id}: a bank below the water`);
    for (const r of rows)
      assert.ok(r[4] >= 1 && r[5] <= crest, `${id}: a bank that does not fall away at ${r[0]}, ${r[1]}`);
    metres += (rows.length - 1) * 2.5;
  }
console.log(`water levels ok: ${JSON.stringify(level)}, about ${Math.round(metres)} m of bank`);
