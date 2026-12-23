// Millennium Mills as William Vernon and Sons built it in 1905, before the 1917 explosion and the 1930s rebuilding.
// The shared renderer draws the mapped blocks; this adds what the photograph from the dock shows. Positions along the
// front run from 0 at the east end (left, from the water) to 1 at the west, and come from the data.
import { createTriangleBatcher } from './lib/geometry.js';

// Letters as strokes on a 2 x 4 grid, enough for the sign on the ridge.
const LETTERS = {
  M: [[0, 0, 0, 4], [0, 4, 1, 1.6], [1, 1.6, 2, 4], [2, 4, 2, 0]],
  I: [[1, 0, 1, 4]],
  L: [[0.2, 4, 0.2, 0], [0.2, 0, 1.9, 0]],
  E: [[0.2, 0, 0.2, 4], [0.2, 4, 1.9, 4], [0.2, 2, 1.6, 2], [0.2, 0, 1.9, 0]],
  N: [[0, 0, 0, 4], [0, 4, 2, 0], [2, 0, 2, 4]],
  U: [[0, 4, 0, 0.6], [0, 0.6, 0.6, 0], [0.6, 0, 1.4, 0], [1.4, 0, 2, 0.6], [2, 0.6, 2, 4]],
  S: [[1.9, 3.6, 1.4, 4], [1.4, 4, 0.5, 4], [0.5, 4, 0.1, 3.3], [0.1, 3.3, 0.5, 2.3], [0.5, 2.3, 1.5, 1.8], [1.5, 1.8, 1.9, 0.9], [1.9, 0.9, 1.4, 0], [1.4, 0, 0.5, 0], [0.5, 0, 0, 0.5]],
}; // prettier-ignore

export function millenniumMills({ THREE, scene, materials, mill, buildings, cylinder }) {
  const [east, west] = mill.front,
    length = Math.hypot(west[0] - east[0], west[1] - east[1]),
    along = [(west[0] - east[0]) / length, (west[1] - east[1]) / length],
    out = [-along[1], along[0]]; // towards the dock
  if (out[1] > 0) out.forEach((v, i) => (out[i] = -v));
  // a: metres from the east end; y: metres above the quay; d: metres out from the front.
  const at = (a, y, d = 0) => [east[0] + along[0] * a + out[0] * d, mill.base + y, east[1] + along[1] * a + out[1] * d];
  const pale = materials.wood.clone();
  pale.color.set('#bcb9aa');
  pale.side = THREE.DoubleSide;
  const trim = materials.stone.clone();
  trim.color.set('#d0ccbd');
  trim.side = THREE.DoubleSide;
  const brick = materials.brick.clone();
  brick.color.set('#7d6a5b');
  brick.side = THREE.DoubleSide;
  const glass = materials.window.clone();
  glass.side = THREE.DoubleSide;
  const iron = materials.iron.clone();
  iron.color.set('#3c403e');
  iron.side = THREE.DoubleSide;
  const batch = createTriangleBatcher();
  function block(material, a0, a1, y0, y1, d0, d1) {
    const p = (i, j, k) => at(i ? a1 : a0, j ? y1 : y0, k ? d1 : d0);
    batch.quad(material, p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1));
    batch.quad(material, p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0));
    batch.quad(material, p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0));
    batch.quad(material, p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1));
    batch.quad(material, p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0));
  }
  const pane = (a, y, w, h, d) =>
    batch.quad(glass, at(a - w / 2, y, d), at(a + w / 2, y, d), at(a + w / 2, y + h, d), at(a - w / 2, y + h, d));
  const part = (name) => buildings.find((b) => b.id === `millennium-mills-${name}`);
  const span = (b) => {
    const s = b.footprint.map(([x, z]) => (x - east[0]) * along[0] + (z - east[1]) * along[1]);
    return [Math.min(...s), Math.max(...s)];
  };
  const main = part('main');
  // String courses, pilasters and parapets.
  for (const [name, parapet] of [
    ['east', 1.7],
    ['main', 0.5],
    ['west', 1.5],
  ]) {
    const b = part(name),
      [a0, a1] = span(b),
      depth = b.localBounds.map((p) => p),
      across = Math.min(depth[1][0] - depth[0][0], depth[1][1] - depth[0][1]),
      deep = name === 'main' ? across : Math.max(depth[1][0] - depth[0][0], depth[1][1] - depth[0][1]);
    for (const y of [b.height * 0.76, b.height - 0.3]) block(trim, a0 - 0.1, a1 + 0.1, y, y + 0.45, 0, 0.32);
    const count = Math.max(2, Math.round((a1 - a0) / 12));
    for (let i = 0; i <= count; i++) {
      const a = a0 + ((a1 - a0) * i) / count;
      block(trim, Math.max(a0, a - 0.35), Math.min(a1, a + 0.35), 0, b.height, 0, 0.2);
    }
    block(pale, a0, a1, b.height, b.height + parapet, -0.4, 0.1);
    if (name !== 'main')
      for (const a of [a0, a1 - 0.4]) block(pale, a, a + 0.4, b.height, b.height + parapet, -deep, 0);
    for (const a of [a0 + 0.5, a1 - 0.5]) block(trim, a - 0.5, a + 0.5, b.height, b.height + parapet + 0.9, -0.8, 0.25);
  }
  // The blind brick wall at the east end.
  {
    const b = part('east'),
      deep = Math.max(b.localBounds[1][0] - b.localBounds[0][0], b.localBounds[1][1] - b.localBounds[0][1]);
    block(brick, -0.3, -0.12, 0, b.height + 0.4, -deep, -0.2);
  }
  // Towers.
  const tower = ({ along: [t0, t1], height }, bottom, deep, windows) => {
    const a0 = t0 * length,
      a1 = t1 * length;
    block(pale, a0, a1, bottom, height, -deep, 0.35);
    block(trim, a0 - 0.25, a1 + 0.25, height - 2.2, height - 1.8, -deep - 0.2, 0.6);
    for (const a of [a0, a1])
      for (const d of [-deep, 0.35]) block(trim, a - 0.45, a + 0.45, height, height + 1.1, d - 0.45, d + 0.45);
    for (const y of windows) pane((a0 + a1) / 2, y, 1.4, 2.6, 0.4);
  };
  tower(mill.centreTower, main.height - 1, 9, [main.height + 1.6, main.height + 6.4]);
  tower(mill.eastTurret, part('east').height, 6, [part('east').height + 1]);
  tower(mill.westTower, part('west').height - 1, 7, []);
  // Rounded gables carrying shields.
  for (const t of mill.shields) {
    const a = t * length,
      ring = [];
    for (let i = 0; i <= 12; i++)
      ring.push([a + 4 * Math.cos((i * Math.PI) / 12), main.height + 0.4 + 4.4 * Math.sin((i * Math.PI) / 12)]);
    for (let i = 1; i < ring.length; i++)
      batch.triangle(pale, at(a, main.height, 0.15), at(...ring[i - 1], 0.15), at(...ring[i], 0.15));
    for (let i = 0; i < 12; i++) {
      const p = (k, r) =>
        at(a + r * Math.cos((k * Math.PI) / 6), main.height + 2.3 + r * Math.sin((k * Math.PI) / 6), 0.25);
      batch.triangle(trim, at(a, main.height + 2.3, 0.25), p(i, 1.25), p(i + 1, 1.25));
    }
  }
  // The sign along the ridge, and the row of vents east of the tower.
  const depthOfMain = Math.min(
      main.localBounds[1][0] - main.localBounds[0][0],
      main.localBounds[1][1] - main.localBounds[0][1]
    ),
    ridge = main.height + main.roofRise,
    back = -depthOfMain / 2;
  const { text, along: reach, letterHeight } = mill.sign,
    pitch = ((reach[1] - reach[0]) * length) / text.length,
    k = letterHeight / 4;
  [...text].forEach((letter, i) => {
    const start = reach[0] * length + i * pitch;
    for (const [x0, y0, x1, y1] of LETTERS[letter] || []) {
      const l = Math.hypot(x1 - x0, y1 - y0),
        nx = (-(y1 - y0) / l) * 0.26,
        ny = ((x1 - x0) / l) * 0.26,
        p = (x, y) => at(start + x * k * 0.95, ridge + 0.5 + y * k, back);
      batch.quad(iron, p(x0 - nx, y0 - ny), p(x1 - nx, y1 - ny), p(x1 + nx, y1 + ny), p(x0 + nx, y0 + ny));
    }
  });
  block(iron, reach[0] * length - 0.5, reach[1] * length, ridge + 0.3, ridge + 0.42, back - 0.05, back + 0.05);
  for (let i = 0; i < mill.vents.count; i++) {
    const t = mill.vents.along[0] + ((mill.vents.along[1] - mill.vents.along[0]) * i) / (mill.vents.count - 1),
      [x, y, z] = at(t * length, ridge - 0.6, back);
    cylinder(scene, x, y, z, 0.35, 0.5, mill.vents.height, iron, 8);
    cylinder(scene, x, y + mill.vents.height * 0.55, z, 0.7, 0.7, 0.9, iron, 8);
  }
  {
    const [x, z] = mill.chimney,
      { radius, height } = mill.chimney2;
    cylinder(scene, x, mill.base, z, radius * 0.72, radius, height, brick, 16);
    cylinder(scene, x, mill.base + height - 2.2, z, radius * 0.98, radius * 0.86, 1.6, brick, 16);
  }
  // The covered way from the elevator on the quay, over the railway, into the mill.
  {
    const lift = part('elevator'),
      [a0, a1] = span(lift),
      a = (a0 + a1) / 2,
      far = Math.min(...lift.footprint.map(([x, z]) => (x - east[0]) * out[0] + (z - east[1]) * out[1])),
      y = mill.gantry.deck;
    block(iron, a - 1.5, a + 1.5, y, y + 2.8, 0, far);
    for (const d of [far * 0.33, far * 0.7])
      for (const s of [-1.3, 1.3]) block(iron, a + s - 0.12, a + s + 0.12, 0, y, d - 0.12, d + 0.12);
  }
  batch.build(THREE, scene, { name: 'Millennium Mills, 1905: details from the photograph' });
}
