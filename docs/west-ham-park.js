// West Ham Park about 1900: walks, avenues, beds, railings, the main gate, bandstand, refreshment house and fountains.
// Data: docs/data/west-ham-park.json from scripts/build_west_ham_park.py.
// What is known and what is guessed: scenes/west-ham-park/SOURCES.md.
import { createRandom } from './lib/prng.js';
import { foliage } from './mapped-trees.js';
import { dirtMaterial, plainMesh } from './south-transport.js';
import { yardKit } from './yard-layer.js';

export async function loadWestHamPark(load) {
  const data = await load('./data/west-ham-park.json');
  await Promise.all([
    ...Object.values(data.surfaces).map(async (s) => {
      const [p, i] = await Promise.all([s.positionFile, s.indexFile].map((f) => load(`./data/${f}`, 'buffer')));
      s.positions = new Float32Array(p);
      s.indices = new Uint32Array(i);
    }),
    load(`./data/${data.trees.file}`, 'buffer').then((b) => (data.plants = new Float32Array(b))),
  ]);
  if (data.plants.length !== data.trees.count * 6) throw new Error('Park trees do not match their count');
  return data;
}

const name = 'West Ham Park';

// Upright bars with spear heads and two rails, one bay of 1.2 m, on an image with gaps between.
function railingMaterial(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(i * 16 + 6, 10, 4, 118);
    ctx.beginPath();
    ctx.moveTo(i * 16 + 8, 0);
    ctx.lineTo(i * 16 + 12, 12);
    ctx.lineTo(i * 16 + 4, 12);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    color: '#39403c',
    alphaTest: 0.35,
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  material.userData.preserveUV = true;
  return material;
}

export function westHamPark({ THREE, scene, data, materials: m, lite }) {
  if (!data) return null;
  const kit = yardKit({ THREE, scene, materials: m, data, name }),
    { tint, batch, quad, bar, frame, slate, iron, red, trim, glass, dark, stone } = kit,
    mesh = plainMesh(THREE, scene),
    tri = (material, a, b, c) => batch.triangle(material, a, b, c),
    { surfaces: s } = data;
  const gravel = dirtMaterial(THREE, m),
    soil = dirtMaterial(THREE, m),
    cream = tint(m.stone, '#d8d0b8'),
    green = tint(m.iron, '#3f5a48'),
    bronze = tint(m.iron, '#8a6a4c');
  gravel.color.set('#c9bd9f');
  soil.color.set('#7d6a50');
  mesh(s.paths.positions, gravel, `${name} — gravel walks`, s.paths.indices);
  mesh(s.beds.positions, soil, `${name} — planted beds`, s.beds.indices);

  /* ---------- Trees and bushes, each on its symbol on the plan ---------- */
  {
    const rnd = createRandom(1874),
      { leaves, bark } = foliage(THREE, rnd);
    const fir = leaves[0].clone(),
      bush = leaves[1].clone();
    fir.color.set('#465841');
    bush.color.set('#5d7047');
    for (const material of [fir, bush]) material.userData.preserveUV = true;
    const palette = [...leaves, fir, bush],
      soup = palette.map(() => ({ position: [], uv: [] }));
    const spray = (k, c, half) => {
      const spin = rnd() * Math.PI,
        lean = (rnd() - 0.5) * 2,
        u = [Math.cos(spin) * half, 0, Math.sin(spin) * half],
        w = [-Math.sin(spin) * Math.sin(lean) * half, Math.cos(lean) * half, Math.cos(spin) * Math.sin(lean) * half],
        p = (a, b) => c.map((q, i) => q + u[i] * a + w[i] * b);
      soup[k].position.push(...p(-1, -1), ...p(1, -1), ...p(1, 1), ...p(-1, -1), ...p(1, 1), ...p(-1, 1));
      soup[k].uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    };
    for (let n = 0; n < data.trees.count; n++) {
      const [x, z, y, h, r, kind] = data.plants.subarray(n * 6, n * 6 + 6);
      if (kind !== 2)
        bar(bark, [x, y - 0.3, z], [x + (rnd() - 0.5) * 0.4, y + h * 0.62, z], (kind ? 0.012 : 0.016) * h);
      const count = kind === 2 ? (lite ? 7 : 16) : Math.round((lite ? 30 : 74) * Math.min(1.3, h / 10));
      for (let j = 0; j < count; j++) {
        const a = rnd() * Math.PI * 2;
        let ring, up, k;
        if (kind === 1) {
          // A cone: wide low down, thin at the top.
          const t = 1 - Math.sqrt(rnd());
          ring = r * (1 - t) * Math.sqrt(rnd());
          up = h * (0.14 + 0.86 * t);
          k = 4;
        } else {
          const v = rnd() * 2 - 1,
            q = Math.cbrt(rnd());
          ring = Math.sqrt(1 - v * v) * r * q * (1 + 0.14 * Math.sin(a * 5 + n));
          up = kind === 2 ? h * (0.5 + 0.42 * v * q) : h * (0.66 + 0.33 * v * q);
          k = kind === 2 ? 5 : (n + (j % 2)) % 4;
        }
        const size = kind === 2 ? 0.55 : 0.5 + 0.042 * h;
        spray(
          k,
          [x + Math.cos(a) * ring, y + up, z + Math.sin(a) * ring],
          (lite ? 1.5 : 1) * size * (0.8 + rnd() * 0.45)
        );
      }
    }
    soup.forEach(({ position, uv }, i) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const o = new THREE.Mesh(g, palette[i]);
      o.name = `${name} — trees and bushes ${i}`;
      scene.add(o);
    });
  }

  /* ---------- Railings: iron on a low brick kerb along the streets ---------- */
  {
    const position = [],
      uv = [],
      kerb = tint(m.brick, '#7c6a5e');
    const rail = (line, high, foot) => {
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]],
          n = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (n < 0.05) continue;
        const p = (q, h) => [q[0], q[2] + h, q[1]],
          [A, B, C, D] = [p(a, foot), p(b, foot), p(b, high), p(a, high)],
          t = n / 1.2;
        position.push(...A, ...B, ...C, ...A, ...C, ...D);
        uv.push(0, 0, t, 0, t, 1, 0, 0, t, 1, 0, 1);
        for (const h of [foot + 0.12, high - 0.16]) bar(iron, p(a, h), p(b, h), 0.025);
        if (!lite) bar(iron, p(a, 0), p(a, high + 0.06), 0.035);
        if (foot < 0.2) continue;
        const at = frame(a, [b[0] - a[0], b[1] - a[1]], Math.min(a[2], b[2]));
        at.block(kerb, 0, n, -0.4, foot - 0.08 + Math.abs(a[2] - b[2]), -0.17, 0.17);
        if (!lite) at.block(trim, 0, n, foot - 0.08 + Math.abs(a[2] - b[2]), foot + Math.abs(a[2] - b[2]), -0.21, 0.21);
      }
    };
    for (const line of data.railings) rail(line, 1.85, 0.45);
    for (const { height, lines } of data.inner) for (const line of lines) rail(line, height, 0.05);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const railing = railingMaterial(THREE);
    const o = new THREE.Mesh(g, railing);
    o.name = `${name} — railings`;
    scene.add(o);

    /* Gates: square iron piers with latticed panels, as on the postcard of the Upton Lane entrance, standing open. */
    for (const { at: spot, along, y, carriage, side } of data.gates) {
      const at = frame(spot, along, y),
        high = side ? 2.75 : 2.3,
        w = side ? 0.32 : 0.24,
        piers = side ? [-carriage / 2 - side - 0.6, -carriage / 2, carriage / 2, carriage / 2 + side + 0.6] : [-carriage / 2, carriage / 2]; // prettier-ignore
      for (const p of piers) {
        at.block(cream, p - w - 0.08, p + w + 0.08, -0.4, 0.55, -w - 0.08, w + 0.08);
        at.block(bronze, p - w, p + w, 0.55, high, -w, w);
        at.block(cream, p - w - 0.09, p + w + 0.09, high, high + 0.16, -w - 0.09, w + 0.09);
        at.block(bronze, p - w + 0.06, p + w - 0.06, high + 0.16, high + 0.3, -w + 0.06, w - 0.06);
        if (lite) continue;
        for (const f of [-1, 1])
          for (let h = 0.75; h < high - 0.4; h += 0.36)
            for (const d of [-1, 1]) {
              bar(
                dark,
                at(p - d * (w - 0.08), h, f * (w + 0.01)),
                at(p + d * (w - 0.08), h + 0.36, f * (w + 0.01)),
                0.018
              );
              bar(dark, at(p + f * (w + 0.01), h, -d * (w - 0.08)), at(p + f * (w + 0.01), h + 0.36, d * (w - 0.08)), 0.018); // prettier-ignore
            }
      }
      // The leaves swing into the park and rise towards the piers.
      const [cx, cz] = at(0, 0, 3),
        inward = Math.hypot(cx - 1200, cz + 950) < Math.hypot(spot[0] - 1200, spot[1] + 950) ? 1 : -1;
      const leaf = (p, reach) => {
        for (let k = 0; k <= 9; k++) {
          const d = inward * (w + (reach * k) / 9),
            top = 1.55 + 0.95 * (1 - k / 9) ** 2;
          bar(bronze, at(p, 0.12, d), at(p, top, d), k % 9 ? 0.018 : 0.035);
          if (k) {
            const e = inward * (w + (reach * (k - 1)) / 9);
            bar(bronze, at(p, 1.55 + 0.95 * (1 - (k - 1) / 9) ** 2, e), at(p, top, d), 0.03);
          }
        }
        for (const h of [0.15, 0.75, 1.3]) bar(bronze, at(p, h, inward * w), at(p, h, inward * (w + reach)), 0.03);
      };
      leaf(-carriage / 2, carriage / 2 - 0.2);
      leaf(carriage / 2, carriage / 2 - 0.2);
    }
  }

  /* ---------- Eight-sided buildings ---------- */
  const ring = ([x, z], r, y, turn = Math.PI / 8) =>
    Array.from({ length: 8 }, (_, k) => [x + r * Math.cos(turn + (k * Math.PI) / 4), y, z + r * Math.sin(turn + (k * Math.PI) / 4)]); // prettier-ignore
  const band = (material, a, b) => a.forEach((_, k) => quad(material, a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k]));
  const cone = (material, a, tip) => a.forEach((_, k) => tri(material, a[k], a[(k + 1) % 8], tip));
  {
    const { at: c, y, size: [r] } = data.bandstand; // prettier-ignore
    band(red, ring(c, r, y - 0.4), ring(c, r, y + 1));
    band(cream, ring(c, r + 0.12, y + 1), ring(c, r + 0.12, y + 1.16));
    cone(tint(m.wood, '#a2957d'), ring(c, r + 0.12, y + 1.16), [c[0], y + 1.16, c[1]]);
    const posts = ring(c, r - 0.2, y + 1.16),
      heads = ring(c, r - 0.2, y + 4.3);
    posts.forEach((p, k) => {
      bar(green, p, heads[k], 0.07);
      const q = posts[(k + 1) % 8],
        lift = (v, h) => [v[0], v[1] + h, v[2]];
      if (k !== 3) {
        for (const h of [0.15, 0.95]) bar(green, lift(p, h), lift(q, h), 0.03);
        if (!lite)
          for (let t = 1; t < 14; t++) {
            const v = p.map((o, i) => o + ((q[i] - o) * t) / 14);
            bar(green, lift(v, 0.15), lift(v, 0.95), 0.014);
          }
      }
      // Brackets under the eaves.
      for (const [a, b] of [[p, q], [q, p]]) bar(green, lift(a, 2.4), a.map((o, i) => (i === 1 ? o + 3.05 : o + (b[i] - o) * 0.2)), 0.03); // prettier-ignore
    });
    band(cream, ring(c, r + 0.1, y + 4.2), ring(c, r + 0.1, y + 4.5));
    const eave = ring(c, r + 0.7, y + 4.35),
      shoulder = ring(c, r * 0.45, y + 5.75);
    band(slate, eave, shoulder);
    cone(slate, shoulder, [c[0], y + 7, c[1]]);
    cone(cream, eave, [c[0], y + 4.4, c[1]]);
    bar(iron, [c[0], y + 6.9, c[1]], [c[0], y + 8.1, c[1]], 0.05);
    // Steps on the west, where its fence is open.
    const step = frame(c, [0, 1], y);
    const west = step(0, 0, 1)[0] < c[0] ? 1 : -1;
    for (let k = 0; k < 6; k++) {
      const d = [west * (r - 0.5 + 0.3 * k), west * (r - 0.2 + 0.3 * k)].sort((a, b) => a - b);
      step.block(stone, -0.9, 0.9, -0.3, 1.16 - 0.19 * k, ...d);
    }
  }
  {
    const { at: c, y, size: [r, reach] } = data.refreshment; // prettier-ignore
    const wall = tint(m.brick, '#9a6a52'),
      foot = ring(c, r, y - 0.4),
      top = ring(c, r, y + 3.6);
    band(wall, foot, top);
    foot.forEach((a, k) => {
      const b = foot[(k + 1) % 8],
        n = Math.hypot(b[0] - a[0], b[2] - a[2]),
        at = frame([a[0], a[2]], [b[0] - a[0], b[2] - a[2]], y),
        out = Math.hypot(at(0, 0, 1)[0] - c[0], at(0, 0, 1)[2] - c[1]) > r ? 1 : -1,
        pane = (p, w, lo, hi, material) => {
          quad(cream, at(p - w - 0.12, lo - 0.1, out * 0.04), at(p + w + 0.12, lo - 0.1, out * 0.04), at(p + w + 0.12, hi + 0.12, out * 0.04), at(p - w - 0.12, hi + 0.12, out * 0.04)); // prettier-ignore
          quad(material, at(p - w, lo, out * 0.07), at(p + w, lo, out * 0.07), at(p + w, hi, out * 0.07), at(p - w, hi, out * 0.07)); // prettier-ignore
        };
      if (k % 2) pane(n / 2, 0.75, 0.05, 2.4, dark);
      else for (const t of [0.27, 0.73]) pane(n * t, 0.65, 0.9, 2.5, glass);
    });
    // A veranda all round on iron posts, and a lantern above the roof.
    const eave = ring(c, reach, y + 2.7),
      inner = ring(c, r, y + 3.5);
    band(slate, eave, inner);
    band(cream, ring(c, reach, y + 2.45), eave);
    ring(c, reach - 0.25, y - 0.2).forEach((p, k, all) => {
      const q = all[(k + 1) % 8];
      for (const t of [0, 1 / 3, 2 / 3]) {
        const v = p.map((o, i) => o + (q[i] - o) * t);
        bar(green, v, [v[0], y + 2.6, v[2]], 0.05);
      }
    });
    const lantern = ring(c, r * 0.3, y + 6);
    band(slate, ring(c, r + 0.35, y + 3.55), lantern);
    band(glass, lantern, ring(c, r * 0.3, y + 6.9));
    cone(slate, ring(c, r * 0.36, y + 6.85), [c[0], y + 8.3, c[1]]);
    bar(iron, [c[0], y + 8.2, c[1]], [c[0], y + 9.1, c[1]], 0.05);
  }
  for (const {
    at: c,
    y,
    size: [a, b],
  } of data.urinals) {
    // prettier-ignore
    // Iron screens, open above.
    const at = frame(c, [1, 0], y);
    at.block(green, -a / 2, a / 2, -0.2, 2.2, b / 2 - 0.06, b / 2);
    for (const e of [-1, 1]) at.block(green, (e * a) / 2 - 0.04, (e * a) / 2 + 0.04, -0.2, 2.2, -b / 2, b / 2);
    at.block(green, -a / 2, a / 2 - 1.1, -0.2, 2.2, -b / 2, -b / 2 + 0.06);
    at.block(green, a / 2 - 1.5, a / 2 - 1.44, -0.2, 2.2, -b / 2, b / 2 - 1.1);
  }

  /* ---------- Fountains, and the cairn where Ham House stood ---------- */
  {
    const rnd = createRandom(1872),
      granite = tint(m.stone, '#8f8a82');
    for (const { at: c, y, kind } of data.fountains) {
      if (kind === 'cairn') {
        for (let k = 0; k < 46; k++) {
          const h = Math.sqrt(rnd()) * -2.2 + 2.2,
            r = (1.35 * (2.5 - h)) / 2.5,
            a = rnd() * Math.PI * 2,
            q = 0.2 + rnd() * 0.22,
            at = frame(
              [c[0] + Math.cos(a) * r * 0.75, c[1] + Math.sin(a) * r * 0.75],
              [Math.cos(a * 3), Math.sin(a * 3)],
              y
            );
          at.block(k % 3 ? granite : stone, -q, q, h - 0.2, h + 0.3 + rnd() * 0.15, -q * 0.8, q * 0.8);
        }
        frame(c, [1, 0], y).block(granite, -0.6, 0.6, -0.3, 1.7, -0.6, 0.6);
        // The plan draws three round basins about it.
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI * 2) / 3,
            p = [c[0] + Math.cos(a) * 2, c[1] + Math.sin(a) * 2];
          band(granite, ring(p, 0.5, y - 0.2), ring(p, 0.6, y + 0.75));
          cone(dark, ring(p, 0.6, y + 0.72), [p[0], y + 0.6, p[1]]);
        }
      } else if (kind === 'jet') {
        band(cream, ring(c, 1.9, y - 0.2), ring(c, 1.9, y + 0.45));
        band(cream, ring(c, 1.9, y + 0.45), ring(c, 1.6, y + 0.45));
        cone(tint(m.stone, '#6f8586'), ring(c, 1.6, y + 0.32), [c[0], y + 0.32, c[1]]);
        band(granite, ring(c, 0.18, y), ring(c, 0.12, y + 1.2));
        band(granite, ring(c, 0.2, y + 1.15), ring(c, 0.6, y + 1.35));
        cone(granite, ring(c, 0.6, y + 1.35), [c[0], y + 1.25, c[1]]);
      } else {
        const at = frame(c, [1, 0], y);
        at.block(granite, -0.55, 0.55, -0.3, 0.15, -0.55, 0.55);
        band(granite, ring(c, 0.27, y + 0.1), ring(c, 0.22, y + 0.85));
        band(granite, ring(c, 0.22, y + 0.85), ring(c, 0.5, y + 1.02));
        cone(dark, ring(c, 0.5, y + 1.02), [c[0], y + 0.92, c[1]]);
        bar(iron, [c[0], y + 0.9, c[1]], [c[0], y + 1.6, c[1]], 0.06);
      }
    }
  }
  batch.build(THREE, scene, { name: `${name} — gates, bandstand, refreshment house and fountains` });
  return { trees: data.trees.count, acres: data.acres };
}
