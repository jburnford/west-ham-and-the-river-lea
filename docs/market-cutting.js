// The Woolwich branch in its cutting at Stratford Market, under High Street.
// Data and evidence: scripts/build_market_cutting.py.
import { roadMaterial } from './infrastructure.js';
import { dirtMaterial, plainMesh } from './south-transport.js';
import { cutGround } from './yard-layer.js';

export async function loadMarketCutting(load) {
  const data = await load('./data/market-cutting.json');
  await Promise.all([
    ...['floor', 'fill', 'deck'].map(async (k) => {
      data[k] = new Float32Array(await load(`./data/market-cutting.${k}.f32`, 'buffer'));
    }),
    ...Object.values(data.groundCuts).map(async (cut) => {
      cut.edges = new Float32Array(await load(`./data/${cut.edgeFile}`, 'buffer'));
    }),
  ]);
  return data;
}

export function applyMarketCutting(data) {
  if (data.marketCutting && data.mainLandscape) cutGround(data, data.marketCutting.groundCuts);
}

// The flat ground under the whole model lies above the floor of the cutting, so it is cut as well.
// Call it after the last layer that replaces that ground (borough-railways.js).
export function cutMarketBaseGround(data) {
  if (!data.marketCutting || !data.mainLandscape) return;
  const holed = new Map(data.marketCutting.baseGround);
  data.riverNetwork.baseGround = data.riverNetwork.baseGround.flatMap((rings, i) => holed.get(i) ?? [rings]);
}

// The booking office stands on the bridge, at the level of the street.
export function seatBookingOffice(data) {
  const office = data.stratford?.buildings.find((b) => b.name === 'Stratford Market Station, booking office');
  if (office && data.marketCutting) office.landscapeLift += data.marketCutting.roof.road - 0.1 - office.baseHeight - office.landscapeLift; // prettier-ignore
}

// The ground it lays, for looking up heights.
export const marketGround = (c) =>
  c
    ? [c.floor, c.fill, c.deck, c.groundCuts.thames.edges, c.groundCuts.system.edges]
        .filter((p) => p.length)
        .map((positions) => ({ positions }))
    : [];

export function marketCutting({ THREE, scene, data, materials: m }) {
  if (!data) return null;
  const mesh = plainMesh(THREE, scene),
    lists = { brick: [], iron: [], stone: [] },
    quad = (list, a, b, c, d) => list.push(...a, ...b, ...c, ...a, ...c, ...d),
    tint = (material, colour) => {
      const c = material.clone();
      c.color.set(colour);
      c.side = THREE.DoubleSide;
      return c;
    };
  // A wall standing on a line in plan, with thickness.
  const wall = (list, a, b, low, highA, highB, thick) => {
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      o = [(-(b[1] - a[1]) / n) * (thick / 2), ((b[0] - a[0]) / n) * (thick / 2)],
      at = (p, k, y) => [p[0] + o[0] * k, y, p[1] + o[1] * k];
    for (const k of [-1, 1]) quad(list, at(a, k, low), at(b, k, low), at(b, k, highB), at(a, k, highA));
    quad(list, at(a, -1, highA), at(b, -1, highB), at(b, 1, highB), at(a, 1, highA));
    for (const [p, y] of [
      [a, highA],
      [b, highB],
    ])
      quad(list, at(p, -1, low), at(p, 1, low), at(p, 1, y), at(p, -1, y));
  };
  const cinder = roadMaterial(THREE, m, 'cinder');
  cinder.color.set('#8a929c');
  cinder.userData.track = 'bed';
  mesh(data.floor, cinder, 'Stratford Market cutting — floor');
  for (const [k, positions] of [
    ['made ground', data.fill],
    ['ground beside it, thames', data.groundCuts.thames.edges],
    ['ground beside it, system', data.groundCuts.system.edges],
  ])
    if (positions.length) mesh(positions, m.ground, `Stratford Market cutting — ${k}`);
  mesh(data.deck, dirtMaterial(THREE, m), 'Stratford Market cutting — roadway on the bridge');
  // Retaining walls, with a parapet where the drop is a danger.
  for (const [ax, az, a0, a1, bx, bz, b0, b1] of data.walls) {
    const guard = Math.max(a1 - a0, b1 - b0) > 1.3 ? 0.95 : 0.12;
    wall(lists.brick, [ax, az], [bx, bz], Math.min(a0, b0), a1 + guard, b1 + guard, 0.35);
  }
  const { ring, mouths, underside, road } = data.roof;
  for (let i = 1; i < ring.length; i++)
    quad(lists.brick, [ring[i - 1][0], underside, ring[i - 1][1]], [ring[i][0], underside, ring[i][1]], [ring[i][0], road - 0.06, ring[i][1]], [ring[i - 1][0], road - 0.06, ring[i - 1][1]]); // prettier-ignore
  const [[a, b], [c, d]] = mouths,
    steps = 24;
  for (let i = 0; i < steps; i++) {
    // The soffit in strips, and girders across the line under the roadway.
    const at = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t],
      [p, q, r, s] = [at(a, c, i / steps), at(b, d, i / steps), at(b, d, (i + 1) / steps), at(a, c, (i + 1) / steps)];
    quad(
      lists.iron,
      [p[0], underside, p[1]],
      [q[0], underside, q[1]],
      [r[0], underside, r[1]],
      [s[0], underside, s[1]]
    );
    if (i % 2) wall(lists.iron, p, q, underside - 0.22, underside, underside, 0.25);
  }
  for (const [p, q] of mouths) {
    wall(lists.iron, p, q, underside - 0.25, road, road, 0.3);
    wall(lists.brick, p, q, road, road + 1.15, road + 1.15, 0.4);
    wall(lists.stone, p, q, road + 1.15, road + 1.25, road + 1.25, 0.5);
  }
  for (const rows of data.platforms) {
    for (let i = 1; i < rows.length; i++) {
      const [e, f] = [rows[i - 1], rows[i]];
      quad(lists.stone, [e[0], e[4], e[1]], [e[2], e[4], e[3]], [f[2], f[4], f[3]], [f[0], f[4], f[1]]);
      quad(lists.brick, [e[0], e[4] - 1.5, e[1]], [f[0], f[4] - 1.5, f[1]], [f[0], f[4], f[1]], [e[0], e[4], e[1]]);
    }
    for (const e of [rows[0], rows.at(-1)])
      quad(lists.brick, [e[0], e[4] - 1.5, e[1]], [e[2], e[4] - 1.5, e[3]], [e[2], e[4], e[3]], [e[0], e[4], e[1]]);
  }
  for (const [k, material] of [
    ['brick', tint(m.brick, '#7d7063')],
    ['iron', tint(m.iron, '#4c524f')],
    ['stone', tint(m.stone, '#a39d90')],
  ])
    mesh(new Float32Array(lists[k]), material, `Stratford Market cutting — ${k}`);
  return { chainage: data.chainage, walls: data.walls.length };
}
