// East London Cemetery about 1900: drives, planted rounds, graves, the gate, the lodge and the chapels' ends.
// Data: docs/data/east-london-cemetery.json from scripts/build_east_london_cemetery.py.
// What is known and what is guessed: scenes/east-london-cemetery/SOURCES.md. No stone here stands for a real person.
import { plantTrees } from './park-plants.js';
import { createRandom } from './lib/prng.js';
import { dirtMaterial, plainMesh } from './south-transport.js';
import { yardKit } from './yard-layer.js';

export async function loadEastLondonCemetery(load) {
  const data = await load('./data/east-london-cemetery.json');
  const floats = async (f) => new Float32Array(await load(`./data/${f}`, 'buffer'));
  await Promise.all([
    ...Object.values(data.surfaces).map(async (s) => {
      s.positions = await floats(s.positionFile);
      s.indices = new Uint32Array(await load(`./data/${s.indexFile}`, 'buffer'));
    }),
    floats(data.graves.file).then((g) => (data.graveRows = g)),
    floats(data.plants.file).then((p) => (data.plantRows = p)),
  ]);
  if (data.graveRows.length !== data.graves.count * 6 || data.plantRows.length !== data.plants.count * 6)
    throw new Error('Cemetery graves or plants do not match their count');
  return data;
}

const name = 'East London Cemetery';

export function eastLondonCemetery({ THREE, scene, data, materials: m, lite }) {
  if (!data) return null;
  const kit = yardKit({ THREE, scene, materials: m, data, name }),
    { tint, batch, quad, bar, frame, slate, iron, trim, glass, dark } = kit,
    mesh = plainMesh(THREE, scene),
    tri = (material, a, b, c) => batch.triangle(material, a, b, c),
    { surfaces: s } = data,
    rnd = createRandom(1872);
  const gravel = dirtMaterial(THREE, m),
    soil = dirtMaterial(THREE, m);
  soil.color.set('#7d6a50');
  mesh(s.drives.positions, gravel, `${name} — gravel drives`, s.drives.indices);
  mesh(s.beds.positions, soil, `${name} — planted rounds`, s.beds.indices);
  plantTrees({ THREE, scene, bar, name, rows: data.plantRows, seed: 1872, lite });

  /* ---------- Graves ---------- */
  {
    const marble = tint(m.stone, '#d9d7cd'),
      portland = tint(m.stone, '#b9b4a4'),
      weathered = tint(m.stone, '#918d80'),
      granite = tint(m.stone, '#837a76'),
      turf = tint(m.stone, '#93a377'),
      earth = tint(m.stone, '#8a7355'),
      g = data.graveRows;
    for (let i = 0; i < g.length; i += 6) {
      const [x, z, y, turn, size, kind] = g.subarray(i, i + 6),
        // a runs across the head of the grave, d along the body.
        at = frame([x, z], [Math.cos(turn), Math.sin(turn)], y),
        r = rnd();
      const outline = (material, points, d0, d1) => {
        // Points go round the face, left to right over the top.
        const f = points.map(([a, h]) => at(a, h, d1)),
          b = points.map(([a, h]) => at(a, h, d0));
        for (let k = 1; k < points.length - 1; k++) {
          tri(material, f[0], f[k + 1], f[k]);
          tri(material, b[0], b[k], b[k + 1]);
        }
        for (let k = 0; k < points.length - 1; k++) quad(material, f[k], f[k + 1], b[k + 1], b[k]);
      };
      if (kind === 0 || (kind < 4 && r < 0.75)) {
        // The mound: grass on old graves, bare earth on a few new ones.
        const material = kind === 0 && r > 0.95 ? earth : turf,
          [w, h] = [0.36 * size, 0.2 * size],
          p = (a, d, up) => at(a, up ? h : -0.05, d);
        const [A, B, C, D] = [p(-w, 0.15), p(w, 0.15), p(w, 2), p(-w, 2)],
          [E, F] = [p(0, 0.45, 1), p(0, 1.75, 1)];
        tri(material, A, E, B);
        tri(material, C, F, D);
        quad(material, B, E, F, C);
        quad(material, D, F, E, A);
        if (kind === 0) continue;
      }
      const stone = r < 0.3 ? marble : r < 0.6 ? portland : r < 0.9 ? weathered : granite,
        h = size * (0.75 + 0.35 * rnd()),
        w = 0.3 * size;
      if (kind === 1)
        outline(stone, [[-w, -0.1], [-w, h * 0.78], [-w * 0.6, h * 0.95], [0, h], [w * 0.6, h * 0.95], [w, h * 0.78], [w, -0.1]], -0.05, 0.05); // prettier-ignore
      else if (kind === 2)
        outline(stone, [[-w, -0.1], [-w, h * 0.72], [0, h * 1.1], [w, h * 0.72], [w, -0.1]], -0.06, 0.06); // prettier-ignore
      else if (kind === 3) {
        const t = h * 1.35;
        at.block(stone, -0.34, 0.34, -0.1, 0.18, -0.24, 0.24);
        at.block(stone, -0.22, 0.22, 0.18, 0.36, -0.16, 0.16);
        at.block(stone, -0.07, 0.07, 0.36, 0.36 + t, -0.05, 0.05);
        at.block(stone, -0.3, 0.3, 0.36 + t * 0.62, 0.36 + t * 0.62 + 0.14, -0.05, 0.05);
      } else if (kind === 4) {
        at.block(stone, -0.5, 0.5, -0.1, 0.22, 0, 0.14);
        at.block(stone, -0.5, 0.5, -0.1, 0.22, 2, 2.14);
        for (const e of [-0.5, 0.38]) at.block(stone, e, e + 0.12, -0.1, 0.22, 0.14, 2);
        outline(
          stone,
          [
            [-w, 0.2],
            [-w, h],
            [-w * 0.6, h * 1.12],
            [w * 0.6, h * 1.12],
            [w, h],
            [w, 0.2],
          ],
          0.01,
          0.12
        );
      } else {
        at.block(stone, -0.6, 0.6, -0.1, 0.25, -0.6, 0.6);
        at.block(stone, -0.42, 0.42, 0.25, 1.15, -0.42, 0.42);
        at.block(stone, -0.5, 0.5, 1.15, 1.28, -0.5, 0.5);
        const top = 2.6 + h,
          q = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; // prettier-ignore
        const low = q.map(([a, d]) => at(a * 0.27, 1.28, d * 0.27)),
          high = q.map(([a, d]) => at(a * 0.17, top, d * 0.17));
        for (let k = 0; k < 4; k++) {
          const n = (k + 1) % 4;
          quad(stone, low[k], high[k], high[n], low[n]);
          tri(stone, high[k], at(0, top + 0.3, 0), high[n]);
        }
      }
    }
  }

  /* ---------- The gate in Grange Road: four stone piers, iron gates standing open, a low wall with railings ---------- */
  {
    const pier = tint(m.stone, '#b8af9a'),
      paint = tint(m.iron, '#2f3a34'),
      p = data.piers.map(({ at }) => at),
      along = [p[3][0] - p[0][0], p[3][1] - p[0][1]],
      n = Math.hypot(...along),
      at = frame(p[0], along, data.piers[0].y),
      a = p.map(([x, z]) => ((x - p[0][0]) * along[0] + (z - p[0][1]) * along[1]) / n);
    a.forEach((c, i) => {
      const w = i % 3 ? 0.42 : 0.36,
        h = i % 3 ? 3.5 : 2.9;
      at.block(pier, c - w - 0.09, c + w + 0.09, -0.4, 0.5, -w - 0.09, w + 0.09);
      at.block(pier, c - w, c + w, 0.5, h, -w, w);
      at.block(trim, c - w - 0.1, c + w + 0.1, h, h + 0.18, -w - 0.1, w + 0.1);
      // A little gable to each face.
      const top = h + 0.18,
        tip = at(c, top + 0.95, 0),
        q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([e, d]) => at(c + e * w, top, d * w)); // prettier-ignore
      q.forEach((v, k) => tri(pier, v, tip, q[(k + 1) % 4]));
    });
    // An iron leaf from its hinge: pointed bars, tallest at the pier, with a ring band.
    const leaf = (hinge, reach, [ea, ed], high) => {
      const spot = (t, y) => at(hinge + ea * t, y, ed * t),
        bars = Math.round(reach / 0.16),
        top = (t) => high + 0.5 * (1 - t / reach) ** 2;
      for (let k = 0; k <= bars; k++) {
        const t = (reach * k) / bars;
        bar(paint, spot(t, 0.1), spot(t, top(t) + 0.12), k % bars ? 0.013 : 0.035);
      }
      for (const y of [0.14, 0.95, 1.25, high - 0.12]) bar(paint, spot(0, y), spot(reach, y), 0.024);
      if (!lite) bar(paint, spot(0, 0.14), spot(reach, 0.95), 0.016);
    };
    const wide = (a[2] - a[1]) / 2 - 0.45;
    leaf(a[1] + 0.45, wide, [0.12, -0.993], 2.1);
    leaf(a[2] - 0.45, wide, [-0.12, -0.993], 2.1);
    leaf(a[0] + 0.38, a[1] - a[0] - 0.8, [1, 0], 1.9);
    leaf(a[2] + 0.45, a[3] - a[2] - 0.83, [1, 0], 1.9);
    for (const line of data.walls)
      for (let i = 1; i < line.length; i++) {
        const [u, v] = [line[i - 1], line[i]],
          len = Math.hypot(v[0] - u[0], v[1] - u[1]),
          w = frame(u, [v[0] - u[0], v[1] - u[1]], Math.min(u[2], v[2]));
        w.block(kit.brick, 0, len, -0.3, 0.75, -0.17, 0.17);
        w.block(trim, 0, len, 0.75, 0.87, -0.22, 0.22);
        for (let t = 0.08; t < len; t += lite ? 0.32 : 0.16) bar(paint, w(t, 0.87), w(t, 2), 0.013);
        for (const y of [1, 1.84]) bar(paint, w(0, y), w(len, y), 0.02);
      }
  }

  /* ---------- The lodge: a picturesque Gothic house; only its outline is on the plan ---------- */
  {
    const yellow = tint(m.brick, '#a08e6c'),
      { ring, y } = data.lodge,
      [sw, se] = [ring.reduce((a, b) => (b[1] - 0.6 * b[0] > a[1] - 0.6 * a[0] ? b : a)), ring.reduce((a, b) => (b[1] + 0.6 * b[0] > a[1] + 0.6 * a[0] ? b : a))], // prettier-ignore
      at = frame(sw, [se[0] - sw[0], se[1] - sw[1]], y),
      house = (a0, a1, d0, d1, h, rise, across) => {
        at.block(yellow, a0, a1, -0.5, h, d0, d1);
        at.block(trim, a0 - 0.04, a1 + 0.04, 0.35, 0.5, d0 - 0.04, d1 + 0.04);
        const e = 0.35,
          mid = across ? (a0 + a1) / 2 : (d0 + d1) / 2,
          P = across ? (o, l, up) => at(o, up, l) : (o, l, up) => at(l, up, o),
          [o0, o1, l0, l1] = across ? [a0, a1, d0, d1] : [d0, d1, a0, a1],
          drop = (rise * e) / ((o1 - o0) / 2);
        for (const o of [o0, o1]) {
          const out = o === o0 ? o0 - e : o1 + e;
          quad(slate, P(out, l0 - e, h - drop + 0.1), P(out, l1 + e, h - drop + 0.1), P(mid, l1 + e, h + rise + 0.1), P(mid, l0 - e, h + rise + 0.1)); // prettier-ignore
        }
        for (const l of [l0, l1]) {
          tri(yellow, P(o0, l, h), P(mid, l, h + rise), P(o1, l, h));
          const f = l === l0 ? l - e : l + e;
          // Bargeboards.
          for (const o of [o0 - e, o1 + e]) bar(trim, P(o, f, h - drop), P(mid, f, h + rise), 0.09);
          bar(trim, P(mid, f, h + rise - 0.6), P(mid, f, h + rise + 0.7), 0.05);
        }
      };
    const window = (a, d, y0, y1, w, face) => {
      // face: 'a' for a wall that runs along a, 'd' for one that runs along d; o is outwards.
      const [f, o] = face,
        q = (e, up, k) => (f === 'a' ? at(a + e, up, d + o * k) : at(a + o * k, up, d + e)),
        tip = y1 + w * 0.55;
      quad(
        trim,
        q(-w - 0.13, y0 - 0.13, 0.03),
        q(w + 0.13, y0 - 0.13, 0.03),
        q(w + 0.13, y1, 0.03),
        q(-w - 0.13, y1, 0.03)
      );
      tri(trim, q(-w - 0.13, y1, 0.03), q(w + 0.13, y1, 0.03), q(0, tip + 0.2, 0.03));
      quad(glass, q(-w, y0, 0.05), q(w, y0, 0.05), q(w, y1, 0.05), q(-w, y1, 0.05));
      tri(glass, q(-w, y1, 0.05), q(w, y1, 0.05), q(0, tip, 0.05));
      bar(trim, q(0, y0, 0.06), q(0, y1 + w * 0.4, 0.06), 0.035);
    };
    house(0, 6, -11, 0, 5.4, 4.2, true);
    house(6, 12.7, -9, -1.6, 4.9, 3.5, false);
    house(-1.7, 0, -6.9, -4.6, 2.5, 1.4, false);
    for (const [y0, y1] of [
      [0.9, 2.3],
      [3.4, 4.7],
    ]) {
      // prettier-ignore
      window(3, 0, y0, y1, 0.75, ['a', 1]);
      window(3, -11, y0, y1, 0.75, ['a', -1]);
      for (const a of [8, 10.8]) window(a, -1.6, y0, y1 - 0.2, 0.45, ['a', 1]);
      for (const d of [-9.2, -2]) window(0, d, y0, y1, 0.45, ['d', -1]);
      window(12.7, -5.3, y0, y1 - 0.2, 0.5, ['d', 1]);
    }
    window(-1.7, -5.75, 0.2, 1.8, 0.45, ['d', -1]);
    for (const [a, d, h] of [
      [3, -5.5, 11.4],
      [10.2, -5.3, 10],
    ]) {
      // prettier-ignore
      at.block(yellow, a - 0.55, a + 0.55, 6, h - 0.3, d - 0.32, d + 0.32);
      at.block(trim, a - 0.65, a + 0.65, h - 0.3, h - 0.12, d - 0.42, d + 0.42);
      for (const e of [-0.28, 0.28])
        at.block(kit.red, a + e - 0.13, a + e + 0.13, h - 0.12, h + 0.45, d - 0.13, d + 0.13);
    }
  }

  /* ---------- Glasshouses in the lodge yard ---------- */
  for (const { a, b, width, y } of data.glass) {
    const at = frame(a, [b[0] - a[0], b[1] - a[1]], y),
      n = Math.hypot(b[0] - a[0], b[1] - a[1]),
      w = width / 2,
      paint = tint(m.stone, '#dedccf');
    at.block(kit.red, 0, n, -0.3, 0.8, -w, w);
    for (const d of [-1, 1]) {
      quad(glass, at(0, 0.8, d * w), at(n, 0.8, d * w), at(n, 1.6, d * w), at(0, 1.6, d * w));
      quad(glass, at(0, 1.6, d * w), at(n, 1.6, d * w), at(n, 2.9, 0), at(0, 2.9, 0));
      for (let t = 0; t <= n + 0.01; t += n / 12) {
        bar(paint, at(t, 0.8, d * w), at(t, 1.6, d * w), 0.03);
        bar(paint, at(t, 1.6, d * w), at(t, 2.9, 0), 0.03);
      }
      bar(paint, at(0, 1.6, d * w), at(n, 1.6, d * w), 0.045);
    }
    bar(paint, at(0, 2.92, 0), at(n, 2.92, 0), 0.05);
    for (const t of [0, n]) {
      quad(glass, at(t, 0.8, -w), at(t, 0.8, w), at(t, 1.6, w), at(t, 1.6, -w));
      tri(glass, at(t, 1.6, -w), at(t, 1.6, w), at(t, 2.9, 0));
    }
  }

  /* ---------- The chapels' ends: the plan shows a round apse on one, a shallow bay on the other, and doors to the south ---------- */
  for (const { name: which, y, height } of data.chapels) {
    const church = which.includes('England'),
      rag = tint(m.stone, '#a19c8c'),
      north = church ? [944.7, 369.4] : [926.2, 373],
      south = church ? [946.9, 382.1] : [928.5, 385.6],
      dir = [south[0] - north[0], south[1] - north[1]],
      n = Math.hypot(...dir),
      at = frame(north, dir, y);
    // North end.
    const side = church ? 3 : 6,
      half = church ? 2.4 : 1.8,
      deep = church ? 1.5 : 1.8,
      foot = Array.from({ length: side + 1 }, (_, k) => {
        const t = (Math.PI * k) / side;
        return church ? [[0.3, -half], [-deep, -half], [-deep, half], [0.3, half]][k] : [0.2 - deep * Math.sin(t), -half * Math.cos(t)]; // prettier-ignore
      }),
      top = height * 0.62;
    for (let k = 0; k < side; k++) {
      const [p, q] = [foot[k], foot[k + 1]];
      quad(rag, at(p[0], -0.4, p[1]), at(q[0], -0.4, q[1]), at(q[0], top, q[1]), at(p[0], top, p[1]));
      tri(slate, at(p[0], top, p[1]), at(q[0], top, q[1]), at(0.3, top + 1.8, 0));
    }
    // The south door, under a pointed arch with a small gable, two steps below it.
    const o = n + 0.05;
    at.block(trim, n - 0.1, n + 0.9, -0.3, 0.16, -1.5, 1.5);
    const face = (w, h, tip, k, material) => {
      quad(material, at(o + k, 0.1, -w), at(o + k, 0.1, w), at(o + k, h, w), at(o + k, h, -w));
      tri(material, at(o + k, h, -w), at(o + k, h, w), at(o + k, tip, 0));
    };
    face(1.25, 2.3, 3.9, 0.02, trim);
    face(0.85, 2.05, 3.1, 0.06, dark);
  }
  batch.build(THREE, scene, { name: `${name} — graves, gate, lodge and chapel ends` });
  return { graves: data.graves.count, acres: data.acres };
}
