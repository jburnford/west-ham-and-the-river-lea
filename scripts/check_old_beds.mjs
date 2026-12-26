// The ground never covers the bed of a railway: the older lines as lifted where the marsh had been drawn over them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { raiseBed } from '../docs/borough-railways.js';
const read = (f) => JSON.parse(readFileSync(new URL(`../docs/${f}`, import.meta.url))),
  { raised, replaced } = read('data/borough-railways.json'),
  { railways } = read('data/infrastructure.json');
// Stretches now drawn with Stratford Works or the main lines stand on that ground instead.
const kept = (name, d) => !(replaced[name] ?? []).some(([a, b]) => d >= a && d <= b);
for (const [name, rows] of Object.entries(raised)) {
  const r = railways.find((q) => q.name === name),
    key = r.stations ? 'stations' : 'levelStations',
    s = r.stations ? 5 : 3,
    before = r[key].map((q) => [...q]),
    top = Math.max(...rows.filter(([d]) => kept(name, d)).map((q) => Math.abs(q[1])));
  assert.ok(top > 0.2 && top < 2.7, `${name} is moved ${top} m`);
  raiseBed(r, rows);
  const after = r[key];
  for (const i of [0, -1])
    if (kept(name, before.at(i)[s]))
      assert.equal(after.at(i)[2], before.at(i)[2], `${name} still meets its neighbours`);
  // The lift adds points of its own: the old line is read between its points.
  const old = (d) => {
    const j = Math.min(Math.max(1, before.findIndex((q) => q[s] >= d)), before.length - 1),
      [a, b] = [before[j - 1], before[j]];
    return a[2] + (b[2] - a[2]) * Math.min(1, Math.max(0, (d - a[s]) / (b[s] - a[s] || 1)));
  };
  let most = 0,
    grade = 0;
  after.forEach((q, i) => {
    if (!kept(name, q[s])) return;
    const [d, lift] = rows.reduce((a, b) => (Math.abs(b[0] - q[s]) < Math.abs(a[0] - q[s]) ? b : a));
    if (Math.abs(d - q[s]) < 1.6) most = Math.max(most, Math.abs(lift));
    if (i && kept(name, after[i - 1][s]) && q[s] - after[i - 1][s] > 1) {
      const run = q[s] - after[i - 1][s],
        now = Math.abs(q[2] - after[i - 1][2]) / run,
        was = Math.abs(old(q[s]) - old(after[i - 1][s])) / run;
      if (now > was + 1e-6) grade = Math.max(grade, now); // the lift itself; a steeper old climb is not its doing
    }
  });
  assert.ok(most > top - 0.15, `${name} is moved ${most} m of ${top} m`);
  assert.ok(grade < 1 / 38, `${name} climbs at 1 in ${(1 / grade).toFixed(0)}`);
  // Clear of the pass under the main line.
  if (r.stations)
    assert.ok(
      rows.every(([d, up]) => up < 0.05 || !kept(name, d) || d < 1100 || d > 1385),
      `${name} is lifted under the main line`
    );
}
console.log('older railway beds ok');
