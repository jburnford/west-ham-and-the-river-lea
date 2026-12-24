// The ground never covers the bed of a railway: the older lines as lifted where the marsh had been drawn over them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { raiseBed } from '../docs/borough-railways.js';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/${f}`, import.meta.url))),
  { raised } = read('data/borough-railways.json'),
  { railways } = read('data/infrastructure.json');
for (const [name, rows] of Object.entries(raised)) {
  const r = railways.find((q) => q.name === name),
    key = r.stations ? 'stations' : 'levelStations',
    s = r.stations ? 5 : 3,
    before = r[key].map((q) => [...q]),
    top = Math.max(...rows.map((q) => q[1]));
  assert.ok(top > 0.2 && top < 1.6, `${name} is lifted ${top} m`);
  raiseBed(r, rows);
  const after = r[key];
  assert.deepEqual(
    [after[0][2], after.at(-1)[2]],
    [before[0][2], before.at(-1)[2]],
    `${name} still meets its neighbours`
  );
  let most = 0,
    grade = 0;
  after.forEach((q, i) => {
    const [d, lift] = rows.reduce((a, b) => (Math.abs(b[0] - q[s]) < Math.abs(a[0] - q[s]) ? b : a));
    if (Math.abs(d - q[s]) < 1.6) most = Math.max(most, lift);
    if (i && q[s] - after[i - 1][s] > 1)
      grade = Math.max(grade, Math.abs(q[2] - after[i - 1][2]) / (q[s] - after[i - 1][s]));
  });
  assert.ok(most > top - 0.15, `${name} is lifted ${most} m of ${top} m`);
  assert.ok(grade < 1 / 38, `${name} climbs at 1 in ${(1 / grade).toFixed(0)}`);
  // Clear of the pass under the main line.
  if (r.stations)
    assert.ok(
      rows.every(([d, up]) => up < 0.05 || d < 1100 || d > 1385),
      `${name} is lifted under the main line`
    );
}
console.log('older railway beds ok');
