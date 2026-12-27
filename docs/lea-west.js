// The London side of the Lea from Hackney Wick to Blackwall: ground, the North London and Blackwall railways, docks.
// Data: docs/data/lea-west.json from scripts/build_lea_west.py; read from the plan of 1893-96 (data/maps/lea-west-1893.txt).
import { bridgeKit } from './borough-railways.js';
import { roadMaterial } from './infrastructure.js';
import { flatSurface } from './lib/geometry.js';
import { plainMesh } from './south-transport.js';
import { stratfordWorks } from './stratford-works.js';
import { yardKit } from './yard-layer.js';

export async function loadLeaWest(load, layer) {
  layer.distance = new Float32Array(await load('./data/west-distance.f32', 'buffer'));
  await Promise.all(
    ['rails', 'sleepers'].map(async (k) => {
      layer[`${k}Data`] = new Float32Array(await load(`./data/lea-west.${k}.f32`, 'buffer'));
    })
  );
  return layer;
}

export function leaWest({ THREE, scene, data, materials: m, box, cylinder, beam, joined, parapets }) {
  if (!data) return null;
  const name = 'West bank of the Lea',
    kit = yardKit({ THREE, scene, materials: m, data, name }),
    { tint, batch, quad, bar, frame, stone, timber, plank } = kit,
    mesh = plainMesh(THREE, scene);

  /* ---------- Ground ---------- */
  const { ground } = data.surfaces,
    cinder = roadMaterial(THREE, m, 'cinder'),
    quay = tint(m.stone, '#8f8a7d'),
    slope = m.ground.clone();
  cinder.color.set('#8a929c');
  cinder.userData.track = 'bed';
  slope.color.set('#85856a');
  let from = 0;
  for (const [group, count] of ground.groups) {
    const indices = ground.indices.slice(from * 3, (from + count) * 3);
    from += count;
    if (group === 'land') kit.land(ground.positions, indices, m.land, `${name} — ground`, null);
    else mesh(ground.positions.slice(), { quay, yard: cinder, steep: slope }[group], `${name} — ${group}`, indices);
  }
  for (const k of ['thames', 'system'])
    if (data.groundCuts[k].edges.length) kit.land(data.groundCuts[k].edges, null, m.land, `${name} — ground beside it, ${k}`, null); // prettier-ignore

  /* ---------- Docks ---------- */
  for (const [ax, az, at, bx, bz, bt, foot] of data.walls) {
    quad(stone, [ax, foot, az], [bx, foot, bz], [bx, bt + 0.1, bz], [ax, at + 0.1, az]);
  }
  const wet = new THREE.Group();
  wet.name = `${name} — dock water`;
  for (const { level, bed, rings } of data.basins) {
    if (level === null) flatSurface(THREE, wet, rings, quay, bed);
    else flatSurface(THREE, wet, rings, m.water, level);
  }
  scene.add(wet);
  for (const [[ax, az], [bx, bz], w, y] of data.jetties) {
    const l = Math.hypot(bx - ax, bz - az),
      at = frame([ax, az], [bx - ax, bz - az], y);
    at.block(plank, 0, l, -0.3, 0, -w / 2, w / 2);
    for (let a = 2; a < l; a += 5)
      for (const d of [-w / 2 + 0.3, w / 2 - 0.3]) bar(timber, at(a, -4, d), at(a, 0, d), 0.18);
  }

  /* ---------- Beyond the railway: plain rows of houses (scripts/build_west_distance.py) ---------- */
  const far = data.distance,
    walls = ['#94866d', '#877962', '#8f6250'].map((c) => tint(m.brick, c));
  for (let i = 0; i < far.length; i += 9) {
    const [x, z, ux, uz, a, b, y, eaves, ridge] = far.subarray(i, i + 9),
      at = frame([x, z], [ux, uz], 0),
      wall = walls[Math.abs(Math.round(x / 37) + Math.round(z / 53)) % 3];
    for (const s of [-1, 1]) {
      quad(wall, at(-a, y - 0.6, s * b), at(a, y - 0.6, s * b), at(a, eaves, s * b), at(-a, eaves, s * b));
      quad(kit.slate, at(-a, eaves, s * b), at(a, eaves, s * b), at(a, ridge, 0), at(-a, ridge, 0));
      quad(wall, at(s * a, y - 0.6, -b), at(s * a, y - 0.6, b), at(s * a, eaves, b), at(s * a, eaves, -b));
      batch.triangle(wall, at(s * a, eaves, -b), at(s * a, eaves, b), at(s * a, ridge, 0));
    }
  }
  batch.build(THREE, scene, { name: `${name} — quays, jetties and distant rows` });

  /* ---------- Bridges, sheds and vehicles ---------- */
  const bridges = bridgeKit({ THREE, mesh, materials: m });
  bridges.roadBridges(data.bridges, `${name} — streets over the railway`, joined, parapets);
  bridges.railBridges({ spans: data.spans });
  for (const [material, v] of bridges.out) mesh(new Float32Array(v), material, `${name} — bridges`);
  return stratfordWorks({ THREE, scene, data, materials: m, box, cylinder, beam, name });
}
