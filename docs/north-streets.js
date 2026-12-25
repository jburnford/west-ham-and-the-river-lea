// The streets of Stratford, Forest Gate, Upton, West Ham and Plaistow, from the OS five-foot plan and the building
// footprints of 1891-96. Built by scripts/build_north_streets.py; they lie on the ground of borough-railways.js.
import { roadMaterial } from './infrastructure.js';
import { dirtMaterial, plainMesh } from './south-transport.js';

export async function loadNorthStreets(load) {
  const data = await load('./data/north-streets.json');
  const buffer = async (file, Type) => new Type(await load(`./data/${file}`, 'buffer'));
  await Promise.all([
    ...Object.values(data.surfaces).map(async (s) => {
      [s.positions, s.indices] = await Promise.all([
        buffer(s.positionFile, Float32Array),
        buffer(s.indexFile, Uint32Array),
      ]);
    }),
    buffer('north-streets.skirts.f32', Float32Array).then((v) => (data.skirtsData = v)),
  ]);
  return data;
}

// The straight lines first drawn round Stratford give way, and the rows of houses there move on to their footprints.
export function applyNorthStreets(data) {
  const { northStreets: n, infrastructure: infra, housingDetail: detail } = data;
  if (!n) return;
  for (const [key, { drop, add }] of Object.entries(n.patch)) {
    const path = key.split('.'),
      last = path.pop(),
      holder = path.reduce((o, k) => o[k], infra),
      gone = new Set(drop);
    holder[last] = [...holder[last].filter((_, i) => !gone.has(i)), ...add];
  }
  const { rows, gone, plots, forecourts, walls, extensions, privies } = n.housing,
    lost = new Set(gone);
  for (const r of detail.rows) {
    if (!rows[r.id]) continue;
    const { x, z, rotation, footprint, seat, frontSign = r.frontSign } = rows[r.id];
    Object.assign(r, { x, z, rotation, footprint, frontSign, landscapeLift: seat });
  }
  const pieces = (list, changed) =>
    list.map((p, i) => (changed[i] ? { ...p, polygons: changed[i] } : p)).filter((p) => p.polygons.length);
  detail.plots = pieces(detail.plots, plots);
  detail.forecourts = pieces(detail.forecourts, forecourts);
  detail.walls = detail.walls.map((w, i) => (i in walls ? walls[i] : w)).filter(Boolean);
  const without = (list, dropped) => {
    const d = new Set(dropped);
    return list.filter((s, i) => !d.has(i) && !lost.has(s.rowId));
  };
  detail.extensions = without(detail.extensions, extensions);
  detail.privies = without(detail.privies, privies);
  for (const k of ['rows', 'plots', 'forecourts']) detail[k] = detail[k].filter((r) => !lost.has(r.rowId ?? r.id));
}

export function northStreets({ THREE, scene, data, materials: m }) {
  if (!data) return null;
  const mesh = plainMesh(THREE, scene),
    { road, setts } = data.surfaces;
  mesh(road.positions, dirtMaterial(THREE, m), 'Northern streets — roadways', road.indices);
  mesh(setts.positions, roadMaterial(THREE, m, 'setts'), 'Northern streets — stone setts', setts.indices);
  let from = 0;
  for (const [kind, base, colour] of [
    ['earth', m.ground, '#777463'],
    ['girder', m.iron, '#4c524f'],
    ['brick', m.brick, '#a08775'],
  ]) {
    const material = base.clone(),
      count = data.skirts[kind] * 3;
    material.color.set(colour);
    material.side = THREE.DoubleSide;
    if (count) mesh(data.skirtsData.slice(from, from + count), material, `Northern streets — banks, ${kind}`);
    from += count;
  }
  return { streets: data.streets.length, roadAreaM2: data.roadAreaM2 };
}
