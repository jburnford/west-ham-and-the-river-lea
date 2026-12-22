// Walk every path and lane in the model end to end on the baked tiles and report what a walker meets.
//   node scripts/audit_paths.mjs [name fragment]
import { readFileSync } from 'node:fs';
import { createSolidWorld, pushOut, surfaceAt, tryStep, BODY } from '../docs/world/walk.js';

const dir = new URL('../docs/world/data/', import.meta.url),
  world = JSON.parse(readFileSync(new URL('world.json', dir))),
  { roads } = JSON.parse(readFileSync(new URL('../docs/data/infrastructure.json', import.meta.url))),
  want = process.argv[2];
const solid = createSolidWorld({
  world,
  fetchTile: async (t) => {
    const b = readFileSync(new URL(t.file, dir));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  },
});
export async function audit(route, width) {
  const faults = [],
    profile = [];
  let w = null,
    at = null,
    length = 0,
    walked = 0;
  for (let i = 1; i < route.length; i++) {
    const [ax, az] = route[i - 1],
      [bx, bz] = route[i],
      l = Math.hypot(bx - ax, bz - az),
      n = Math.max(1, Math.ceil(l / 0.25));
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * k) / n,
        z = az + ((bz - az) * k) / n,
        s = length + (l * k) / n;
      if (!w || Math.hypot(x - w.centre[0], z - w.centre[1]) > 20) w = await solid.enter(x, z);
      const ground = surfaceAt(w, x, z, at ? at[1] + 2 : Infinity);
      const note = (kind, detail) => {
        const last = faults.at(-1);
        if (last && last.kind === kind && s - last.to < 1.5) last.to = s;
        else faults.push({ kind, from: s, to: s, x: Math.round(x), z: Math.round(z), detail });
      };
      if (ground.floor === null) {
        note('no ground', '');
        at = null;
        continue;
      }
      if (ground.water !== null && ground.water > ground.floor + 0.1)
        note('under water', (ground.water - ground.floor).toFixed(2) + ' m');
      // Cross fall: what the path is like half its width to either side.
      const ux = (bx - ax) / l,
        uz = (bz - az) / l,
        side = (o) => surfaceAt(w, x - uz * o, z + ux * o, ground.floor + 1.5).floor;
      const [left, right] = [side(-width / 2), side(width / 2)];
      if (left !== null && right !== null && Math.abs(left - right) / width > 0.2)
        note('tilts sideways', `${Math.round((Math.abs(left - right) / width) * 100)}%`);
      if (
        !pushOut(w, x, z, ground.floor) ||
        Math.hypot(...pushOut(w, x, z, ground.floor).map((v, q) => v - [x, z][q])) > 0.3
      )
        note('wall or object in the way', '');
      if (at) {
        const next = tryStep(w, at, x - at[0], z - at[2]);
        if (!next || Math.hypot(next[0] - x, next[2] - z) > 0.4)
          note('cannot step', `${(ground.floor - at[1]).toFixed(2)} m`);
        else walked += l / n;
      }
      profile.push(ground.floor);
      at = [x, ground.floor, z];
    }
    length += l;
  }
  return { length, walked, faults, low: Math.min(...profile), high: Math.max(...profile) };
}
const formed = JSON.parse(readFileSync(new URL('../docs/data/paths.json', import.meta.url))).paths.map((p) => ({
  name: p.name,
  kind: 'path',
  width: p.width,
  route: p.stations.map(([x, z]) => [x, z]),
}));
for (const r of [...formed, ...roads.filter((r) => !r.replacedBy)]) {
  if (want ? !r.name.includes(want) : !['path', 'lane'].includes(r.kind)) continue;
  const a = await audit(r.route, r.width);
  console.log(
    `\n${r.name} (${r.kind}, ${r.width} m wide): ${a.length.toFixed(0)} m, height ${a.low.toFixed(1)} to ${a.high.toFixed(1)}, ${a.faults.length} faults`
  );
  for (const f of a.faults)
    console.log(`  ${f.from.toFixed(0)}-${f.to.toFixed(0)} m at (${f.x}, ${f.z}): ${f.kind} ${f.detail}`);
}
