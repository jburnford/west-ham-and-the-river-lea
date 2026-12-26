// Cows on Temple Mills marsh and in three dairy yards, and the watercress beds beside the Lea, about 1895.
// Data: docs/data/livestock.json from scripts/build_livestock.py (register: data/maps/livestock-1893.txt).
// What is known and what is guessed: scenes/livestock/SOURCES.md.
import { createRandom } from './lib/prng.js';
import { yardKit } from './yard-layer.js';

const name = 'Livestock';

// Sections of a cow from tail to muzzle: distance forward, height of the middle, half height, half width.
const TRUNK = [
    [-0.94, 1.12, 0.1, 0.12],
    [-0.86, 1.04, 0.3, 0.24],
    [-0.62, 1.0, 0.37, 0.31],
    [-0.25, 0.93, 0.44, 0.35],
    [0.15, 0.92, 0.45, 0.35],
    [0.48, 0.97, 0.42, 0.28],
    [0.7, 1.02, 0.35, 0.21],
  ],
  DOWN = [
    [0.94, 0.9, 0.27, 0.14],
    [1.16, 0.62, 0.2, 0.11],
    [1.26, 0.46, 0.18, 0.13],
    [1.36, 0.33, 0.14, 0.13],
    [1.47, 0.14, 0.1, 0.09],
    [1.51, 0.07, 0.05, 0.08],
  ],
  UP = [
    [0.94, 1.18, 0.28, 0.14],
    [1.12, 1.36, 0.2, 0.11],
    [1.24, 1.42, 0.17, 0.13],
    [1.38, 1.37, 0.15, 0.13],
    [1.6, 1.24, 0.11, 0.09],
    [1.65, 1.21, 0.07, 0.08],
  ];

// Patches of leaves on the water, with gaps between them.
function cressMaterial(THREE) {
  const canvas = document.createElement('canvas'),
    rnd = createRandom(1905);
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 520; i++) {
    const [x, y, r] = [rnd() * 256, rnd() * 256, 6 + rnd() * 9],
      v = 150 + Math.floor(rnd() * 105);
    if (Math.sin(x / 19) + Math.cos(y / 23) + rnd() * 0.9 < -0.55) continue;
    ctx.fillStyle = `rgb(${v - 10},${v},${v - 40})`;
    for (const dx of [-256, 0, 256])
      for (const dy of [-256, 0, 256]) {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map: texture, color: '#4f6638', alphaTest: 0.4, roughness: 0.95 });
  material.userData.preserveUV = true;
  return material;
}

export function livestock({ THREE, scene, data, materials: m, lite }) {
  if (!data) return null;
  const { batch, quad, bar, frame, tint } = yardKit({ THREE, scene, materials: m, data, name }),
    rnd = createRandom(1893),
    plain = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 }),
    // Red, roan, white and black, as in a mixed London herd.
    coats = ['#57301f', '#6f5145', '#b3ab98', '#262321'].map(plain),
    white = coats[2],
    pink = plain('#9a7568'),
    horn = plain('#cfc4a4'),
    hoof = plain('#35302a'),
    churn = tint(m.iron, '#a3a6a4'),
    earth = tint(m.land ?? m.wood, '#7f8259');

  /* ---------- Cows ---------- */
  const sides = lite ? 7 : 10;
  function cow([x, z, y, turn, pose, coat, size]) {
    const place = frame([x, z], [Math.cos(turn), Math.sin(turn)], y),
      drop = pose === 2 ? 0.55 : 0,
      at = (a, h, d = 0) => place(a * size, Math.max(0, h - drop) * size, d * size),
      own = coats[coat],
      marked = rnd() < 0.45,
      parts = [...TRUNK, ...(pose ? UP : DOWN)];
    const ring = ([a, middle, high, wide]) =>
      Array.from({ length: sides }, (_, i) => {
        const t = ((i + 0.5) / sides) * Math.PI * 2;
        return at(a, middle + Math.cos(t) * high, Math.sin(t) * wide);
      });
    const rings = parts.map(ring);
    for (let i = 1; i < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const j = (k + 1) % sides,
          // White under the belly, and on some cows a white patch or two on the flanks.
          low = Math.abs(k + 1 - sides / 2) < 1,
          patch = i > 2 && i < 6 && (low || (marked && Math.sin(i * 2.1 + k * 1.3 + x) > 0.75));
        quad(patch ? white : own, rings[i - 1][k], rings[i - 1][j], rings[i][j], rings[i][k]);
      }
    for (const [r, p, material] of [
      [rings[0], at(-0.9, 1.08), own],
      [rings.at(-1), at(...[parts.at(-1)[0] + 0.02, parts.at(-1)[1]]), pink],
    ])
      for (let k = 0; k < sides; k++) batch.triangle(material, r[k], r[(k + 1) % sides], p);
    if (pose === 2) {
      for (const [a, d] of [[0.55, 0.24], [-0.5, 0.3]]) bar(own, at(a, 0.62, d), at(a + 0.42, 0.62, d + 0.06), 0.07 * size); // prettier-ignore
    } else
      for (const [a, d] of [
        [0.55, 0.16],
        [0.6, -0.16],
        [-0.62, 0.17],
        [-0.56, -0.17],
      ]) {
        bar(own, at(a, 0.8, d), at(a + (a < 0 ? -0.05 : 0), 0.42, d), 0.065 * size);
        bar(own, at(a + (a < 0 ? -0.05 : 0), 0.44, d), at(a, 0.06, d), 0.036 * size);
        bar(hoof, at(a, 0.08, d), at(a + 0.02, 0, d), 0.05 * size);
      }
    if (pose !== 2) bar(pink, at(-0.42, 0.6), at(-0.22, 0.5), 0.14 * size);
    bar(own, at(-0.88, 1.15), at(-0.95, 0.5), 0.022 * size);
    bar(own, at(-0.95, 0.52), at(-0.95, 0.36), 0.045 * size);
    const [ha, hy] = pose ? [1.22, 1.54] : [1.24, 0.6];
    for (const s of [-1, 1]) {
      bar(own, at(ha, hy - 0.05, s * 0.1), at(ha - 0.02, hy - 0.08, s * 0.27), 0.04 * size);
      if (lite) continue;
      bar(horn, at(ha, hy + 0.02, s * 0.08), at(ha + 0.05, hy + 0.08, s * 0.2), 0.022 * size);
      bar(horn, at(ha + 0.05, hy + 0.08, s * 0.2), at(ha + 0.14, hy + 0.13, s * 0.16), 0.014 * size);
    }
  }
  for (const herd of data.herds) herd.cows.forEach(cow);

  /* ---------- Milk churns ---------- */
  for (const [x, z, y] of data.churns) {
    const n = lite ? 6 : 10,
      hoop = (r, h) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + h, z + Math.sin((i / n) * Math.PI * 2) * r]); // prettier-ignore
    const rings = [hoop(0.21, 0), hoop(0.17, 0.5), hoop(0.11, 0.6), hoop(0.13, 0.7)];
    for (let i = 1; i < rings.length; i++)
      for (let k = 0; k < n; k++) quad(churn, rings[i - 1][k], rings[i - 1][(k + 1) % n], rings[i][(k + 1) % n], rings[i][k]); // prettier-ignore
    for (let k = 0; k < n; k++) batch.triangle(churn, rings[3][k], rings[3][(k + 1) % n], [x, y + 0.72, z]);
  }

  /* ---------- Watercress beds: water, cress and the low banks between ---------- */
  const cress = { position: [], uv: [] };
  const sheet = (lines, z, y, i, k, lift) => [
    [lines[k][i - 1], y[i - 1] + lift, z[i - 1]],
    [lines[k + 1][i - 1], y[i - 1] + lift, z[i - 1]],
    [lines[k + 1][i], y[i] + lift, z[i]],
    [lines[k][i], y[i] + lift, z[i]],
  ];
  const bank = (a, b) => {
    // Sloping sides and a narrow top to walk along.
    const d = [b[0] - a[0], b[2] - a[2]],
      n = Math.hypot(...d),
      u = [-d[1] / n, d[0] / n],
      p = (q, out, up) => [q[0] + u[0] * out, q[1] + up, q[2] + u[1] * out];
    quad(earth, p(a, -0.25, 0.24), p(a, 0.25, 0.24), p(b, 0.25, 0.24), p(b, -0.25, 0.24));
    for (const s of [-1, 1])
      quad(earth, p(a, s * 0.6, -0.12), p(a, s * 0.25, 0.24), p(b, s * 0.25, 0.24), p(b, s * 0.6, -0.12));
  };
  for (const [list, planted] of [
    [data.beds, true],
    [data.pools, false],
  ])
    // prettier-ignore
    for (const { z, y, lines } of list) {
      const last = lines.length - 1,
        bare = lines.map(() => planted && rnd() < 0.16);
      for (let i = 1; i < z.length; i++) {
        for (let k = 0; k < last; k++) {
          quad(m.water, ...sheet(lines, z, y, i, k, 0));
          // A few strips have been cut and show open water.
          if (!planted || (bare[k] && i > z.length * 0.3)) continue;
          const c = sheet(lines, z, y, i, k, 0.07);
          for (const j of [0, 2, 1, 0, 3, 2]) {
            cress.position.push(...c[j]);
            cress.uv.push(c[j][0] / 1.9, c[j][2] / 1.9);
          }
        }
        for (const l of lines) bank([l[i - 1], y[i - 1], z[i - 1]], [l[i], y[i], z[i]]);
      }
      for (const i of [0, z.length - 1]) bank([lines[0][i] - 0.6, y[i], z[i]], [lines[last][i] + 0.6, y[i], z[i]]);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(cress.position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(cress.uv, 2));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, cressMaterial(THREE));
  mesh.name = `${name} — watercress`;
  scene.add(mesh);
  batch.build(THREE, scene, { name: `${name} — cows, churns and cress beds` });
  return { cows: data.herds.reduce((n, h) => n + h.cows.length, 0) };
}
