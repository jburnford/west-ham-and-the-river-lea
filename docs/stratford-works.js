// The Great Eastern Railway at Stratford: engine works, sheds, station, junctions and sidings, up to Temple Mills.
// Data: docs/data/stratford-works.json from scripts/build_stratford_works.py; sources in scenes/stratford-works/SOURCES.md.
// Outlines and tracks follow the OS five-foot plan. Heights, roofs and the vehicles are reconstructions.
import { factoryBuildings } from './factory-buildings.js';
import { roadMaterial } from './infrastructure.js';
import { dirtMaterial, plainMesh, railMeshes } from './south-transport.js';
import { yardKit } from './yard-layer.js';

export async function loadStratfordWorks(load) {
  const data = await load('./data/stratford-works.json');
  const buffer = async (file, Type) => new Type(await load(`./data/${file}`, 'buffer'));
  await Promise.all([
    ...Object.values(data.surfaces).map(async (s) => {
      [s.positions, s.indices] = await Promise.all([
        buffer(s.positionFile, Float32Array),
        buffer(s.indexFile, Uint32Array),
      ]);
    }),
    ...Object.values(data.groundCuts).map(async (cut) => {
      cut.edges = await buffer(cut.edgeFile, Float32Array);
    }),
    ...['rails', 'sleepers'].map(async (k) => {
      data[`${k}Data`] = await buffer(`stratford-works.${k}.f32`, Float32Array);
    }),
  ]);
  return data;
}

// Also draws the sheds, platforms, signal boxes and vehicles of the west bank (lea-west.js), which has its own ground.
export function stratfordWorks({ THREE, scene, data, materials: m, box, cylinder, beam, name = 'Stratford works' }) {
  if (!data) return null;
  const kit = yardKit({ THREE, scene, materials: m, data, name }),
    { tint, batch, quad, bar, frame, stone, timber, plank, trim, slate, glass, iron, dark } = kit,
    mesh = plainMesh(THREE, scene),
    stock = tint(m.brick, '#8f8272'),
    soot = tint(m.brick, '#6f665c'),
    board = tint(m.wood, '#8c8778'),
    cream = tint(m.wood, '#c4bda5'),
    coal = tint(m.dark, '#1f1f1e');

  /* ---------- Ground, walls and tracks ---------- */
  const cinder = roadMaterial(THREE, m, 'cinder');
  cinder.color.set('#8a929c');
  cinder.userData.track = 'bed';
  if (data.surfaces.yard) {
    const { yard, passage, banks } = data.surfaces,
      flat = yard.indices.length - yard.steep * 3;
    mesh(yard.positions, cinder, `${name} — railway ground`, yard.indices.slice(0, flat));
    mesh(yard.positions.slice(), soot, `${name} — walls of the pass`, yard.indices.slice(flat));
    mesh(passage.positions, cinder, `${name} — floor of the pass`, passage.indices);
    kit.land(banks.positions, banks.indices, m.land, `${name} — banks`, null);
    for (const k of ['thames', 'system'])
      if (data.groundCuts[k].edges.length) kit.land(data.groundCuts[k].edges, null, m.land, `${name} — ground beside it, ${k}`, null); // prettier-ignore
    for (const [ax, az, ay, bx, bz, by, foot] of data.skirts)
      quad(soot, [ax, foot, az], [bx, foot, bz], [bx, by + 0.02, bz], [ax, ay + 0.02, az]);
  }
  railMeshes(THREE, m, mesh, name, data.railsData, data.sleepersData);

  if (data.surfaces.subways)
    mesh(data.surfaces.subways.positions, dirtMaterial(THREE, m), `${name} — road under the line`, data.surfaces.subways.indices); // prettier-ignore
  // The pass under the main line, and the streets under it: walls, girders and a parapet over each mouth.
  for (const pass of [data.passage, ...(data.subways ?? [])].filter(Boolean)) {
    const { corners: c, top, bed } = pass,
      at = (i, y) => [c[i][0], y, c[i][1]];
    quad(cinder, at(0, top[0]), at(1, top[1]), at(2, top[2]), at(3, top[3]));
    quad(iron, at(0, top[0] - 0.75), at(1, top[1] - 0.75), at(2, top[2] - 0.75), at(3, top[3] - 0.75));
    for (const [i, j] of [[0, 3], [1, 2]]) quad(soot, at(i, bed - 0.1), at(j, bed - 0.1), at(j, top[j]), at(i, top[i])); // prettier-ignore
    for (const [i, j] of [
      [0, 1],
      [3, 2],
    ]) {
      const n = Math.hypot(c[j][0] - c[i][0], c[j][1] - c[i][1]),
        f = frame(c[i], [c[j][0] - c[i][0], c[j][1] - c[i][1]], Math.min(top[i], top[j]));
      f.block(iron, 0, n, -0.8, 0.05, -0.15, 0.15);
      f.block(iron, 0, n, 0.95, 1.05, -0.05, 0.05);
      for (let a = 0; a <= n + 0.01; a += n / 6) f.block(iron, a - 0.04, a + 0.04, 0, 1, -0.04, 0.04);
    }
  }

  /* ---------- Buildings ---------- */
  const special = new Set(['shed', 'polygon']),
    { ranges, chimneys } = factoryBuildings({
      THREE,
      scene,
      materials: m,
      data: {
        ...data,
        sites: [],
        holders: [],
        structures: [],
        buildings: data.buildings.filter((b) => !special.has(b.style)),
      },
      box,
      cylinder,
      beam,
    });
  const inside = (ring, x, z) => {
    let odd = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, az] = ring[i],
        [bx, bz] = ring[j];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
    }
    return odd;
  };
  const framed = (b) => {
    const t = (b.rotation * Math.PI) / 180;
    return frame([b.x, b.z], [Math.cos(t), Math.sin(t)], b.landscapeLift + b.baseHeight);
  };

  // A raised, glazed ridge along each bay, as in the engraving of 1851 and the photographs of 1892.
  for (const b of data.buildings.filter((q) => q.lantern)) {
    const at = framed(b),
      [[u0, v0], [u1, v1]] = b.localBounds,
      span = (v1 - v0) / b.roofBays,
      y = b.height + b.roofRise - 0.5;
    for (let k = 0; k < b.roofBays; k++) {
      const v = v0 + (k + 0.5) * span;
      for (let u = u0 + 2; u + 6 < u1; u += 6) {
        const fits = [u - 1, u + 7].every((a) =>
          [-1.6, 1.6].every((d) => inside(b.footprint, at(a, 0, v + d)[0], at(a, 0, v + d)[2]))
        );
        if (!fits) continue;
        const p = (a, h, d) => at(a, y + h, v + d);
        for (const s of [-1.2, 1.2]) quad(glass, p(u, 0, s), p(u + 6, 0, s), p(u + 6, 1.1, s), p(u, 1.1, s));
        quad(slate, p(u, 1.05, -1.5), p(u + 6, 1.05, -1.5), p(u + 6, 1.7, 0), p(u, 1.7, 0));
        quad(slate, p(u, 1.05, 1.5), p(u + 6, 1.05, 1.5), p(u + 6, 1.7, 0), p(u, 1.7, 0));
        for (const e of [u, u + 6]) quad(board, p(e, 0, -1.2), p(e, 0, 1.2), p(e, 1.1, 1.2), p(e, 1.1, -1.2));
      }
    }
  }

  // Engine and carriage sheds: open at both ends between brick piers, with smoke louvres along each ridge.
  for (const b of data.buildings.filter((q) => q.style === 'shed')) {
    const at = framed(b),
      [[u0, v0], [u1, v1]] = b.localBounds,
      n = b.roofBays,
      span = (v1 - v0) / n,
      h = b.height,
      rise = b.roofRise,
      door = h - 1.1;
    for (const v of [v0 + 0.2, v1 - 0.2]) {
      at.block(stock, u0, u1, -0.6, h, v - 0.2, v + 0.2);
      const out = v < 0 ? v - 0.23 : v + 0.23;
      for (let u = u0 + 3; u < u1 - 2; u += 5.2) {
        quad(glass, at(u, 1.8, out), at(u + 1.8, 1.8, out), at(u + 1.8, h - 1.2, out), at(u, h - 1.2, out));
        quad(trim, at(u - 0.1, h - 1.2, out), at(u + 1.9, h - 1.2, out), at(u + 1.6, h - 0.8, out), at(u + 0.2, h - 0.8, out)); // prettier-ignore
      }
    }
    const roads = Math.max(2, Math.round((v1 - v0) / 4.15));
    for (const u of [u0, u1]) {
      const s = u === u0 ? 1 : -1,
        [a, c] = [Math.min(u, u + s * 0.5), Math.max(u, u + s * 0.5)];
      for (let k = 0; k <= roads; k += 2) {
        const v = v0 + ((v1 - v0) * k) / roads;
        at.block(stock, a, c, -0.6, door, Math.max(v0, v - 0.35), Math.min(v1, v + 0.35));
      }
      at.block(stock, a, c, door, h, v0, v1);
      at.block(iron, a - 0.05, c + 0.05, door - 0.25, door + 0.1, v0, v1);
      for (let k = 0; k < n; k++) {
        const v = v0 + k * span;
        batch.triangle(board, at(u, h, v), at(u, h, v + span), at(u, h + rise, v + span / 2));
      }
    }
    for (let k = 0; k < n; k++) {
      const v = v0 + k * span,
        mid = v + span / 2,
        slope = (d) => h + rise * (1 - Math.abs(d) / (span / 2));
      for (const s of [-1, 1]) {
        const e = mid + (s * span) / 2;
        quad(slate, at(u0 - 0.2, h, e), at(u1 + 0.2, h, e), at(u1 + 0.2, h + rise, mid), at(u0 - 0.2, h + rise, mid));
        // A band of glass halfway up.
        const [p, q] = [0.22, 0.34].map((f) => mid + s * span * f);
        quad(glass, at(u0 + 2, slope(p - mid) + 0.05, p), at(u1 - 2, slope(p - mid) + 0.05, p), at(u1 - 2, slope(q - mid) + 0.05, q), at(u0 + 2, slope(q - mid) + 0.05, q)); // prettier-ignore
      }
      at.block(board, u0 + 3, u1 - 3, h + rise - 0.35, h + rise + 0.7, mid - 0.7, mid + 0.7);
      for (const s of [-1, 1])
        quad(slate, at(u0 + 2.6, h + rise + 0.65, mid + s), at(u1 - 2.6, h + rise + 0.65, mid + s), at(u1 - 2.6, h + rise + 1.15, mid), at(u0 + 2.6, h + rise + 1.15, mid)); // prettier-ignore
      if (k) for (let u = u0 + 7; u < u1 - 4; u += 7.5) bar(iron, at(u, -0.1, v), at(u, h, v), 0.13);
    }
  }

  // The first engine house of 1840, the Polygon: a wide low cone in two tiers with a lantern, after the engraving of 1851.
  for (const b of data.buildings.filter((q) => q.style === 'polygon')) {
    const y = b.landscapeLift + b.baseHeight,
      ring = b.footprint,
      p = (i, f, h) => {
        const [x, z] = ring[i % ring.length];
        return [b.x + (x - b.x) * f, y + h, b.z + (z - b.z) * f];
      },
      h = b.height;
    for (let i = 0; i < ring.length; i++) {
      const j = i + 1,
        a = p(i, 1, 0),
        c = p(j, 1, 0),
        l = Math.hypot(c[0] - a[0], c[2] - a[2]);
      quad(stock, p(i, 1, -0.8), p(j, 1, -0.8), p(j, 1, h), p(i, 1, h));
      quad(slate, p(i, 1.02, h - 0.1), p(j, 1.02, h - 0.1), p(j, 0.42, h + 3.6), p(i, 0.42, h + 3.6));
      quad(glass, p(i, 0.42, h + 3.6), p(j, 0.42, h + 3.6), p(j, 0.42, h + 5), p(i, 0.42, h + 5));
      quad(slate, p(i, 0.45, h + 4.9), p(j, 0.45, h + 4.9), p(j, 0.09, h + 7.2), p(i, 0.09, h + 7.2));
      quad(board, p(i, 0.09, h + 7.1), p(j, 0.09, h + 7.1), p(j, 0.09, h + 8.6), p(i, 0.09, h + 8.6));
      batch.triangle(slate, p(i, 0.12, h + 8.5), p(j, 0.12, h + 8.5), [b.x, y + h + 9.9, b.z]);
      if (l < 3.4) continue;
      // An arched opening in each side.
      const f = frame([a[0], a[2]], [c[0] - a[0], c[2] - a[2]], y),
        out = (f(l / 2, 0, 1)[0] - b.x) ** 2 + (f(l / 2, 0, 1)[2] - b.z) ** 2 > (f(l / 2, 0, -1)[0] - b.x) ** 2 + (f(l / 2, 0, -1)[2] - b.z) ** 2 ? 0.06 : -0.06, // prettier-ignore
        w = Math.min(3.6, l - 1.2) / 2,
        arch = Array.from({ length: 9 }, (_, k) => f(l / 2 - w * Math.cos((k * Math.PI) / 8), h - 1.2 - w + w * Math.sin((k * Math.PI) / 8), out)); // prettier-ignore
      quad(dark, f(l / 2 - w, 0, out), f(l / 2 + w, 0, out), arch[8], arch[0]);
      for (let k = 1; k < 8; k++) batch.triangle(dark, arch[0], arch[k], arch[k + 1]);
    }
    bar(iron, [b.x, y + h + 9.8, b.z], [b.x, y + h + 11.4, b.z], 0.05);
  }

  // The works front beside the Cambridge line, from the picture of June 1897: a parapet over two storeys, banded piers, a
  // broad pediment, and one round-headed arch through which engines came out.
  for (const b of data.buildings.filter((q) => q.front)) {
    const base = b.landscapeLift + b.baseHeight,
      ring = b.footprint;
    ring.forEach((a, i) => {
      const c = ring[(i + 1) % ring.length],
        [dx, dz] = [c[0] - a[0], c[1] - a[1]],
        l = Math.hypot(dx, dz);
      if (l < 6 || Math.abs(dz) < 0.9 * l || (a[0] + c[0]) / 2 > b.x) return;
      const f = frame(a, [dx, dz], base),
        s = f(0, 0, 1)[0] < f(0, 0, 0)[0] ? 1 : -1,
        d = (p, q) => (s > 0 ? [p, q] : [-q, -p]);
      f.block(stock, 0, l, b.height - 0.2, b.height + 1.3, ...d(-0.35, 0.1));
      f.block(trim, -0.1, l + 0.1, b.height + 1.25, b.height + 1.45, ...d(-0.45, 0.22));
      f.block(trim, 0, l, b.height / 2 - 0.1, b.height / 2 + 0.12, ...d(0, 0.1));
      const n = Math.max(1, Math.round(l / 5.5));
      for (let k = 0; k <= n; k++) f.block(kit.darkRed, (l * k) / n - 0.3, (l * k) / n + 0.3, -0.4, b.height + 1.2, ...d(0, 0.18)); // prettier-ignore
    });
  }
  if (data.buildings.some((b) => b.front)) {
    const y = data.buildings.find((b) => b.front).landscapeLift + 0.3,
      f = frame([-311.9, -1502.3], [0.0716, 0.997], y),
      s = f(0, 0, 1)[0] < f(0, 0, 0)[0] ? 1 : -1,
      out = (v) => v * s,
      w = 2.15,
      spring = 3.9,
      top = 9.6,
      block = (mat, a0, a1, y0, y1, p, q) => f.block(mat, a0, a1, y0, y1, Math.min(out(p), out(q)), Math.max(out(p), out(q))); // prettier-ignore
    for (const [p, q] of [
      [-0.6, 0.5],
      [-15.4, -14.8],
    ]) {
      for (const e of [-1, 1]) block(stock, Math.min(e * w, e * 3.3), Math.max(e * w, e * 3.3), -0.6, top, p, q);
      // The ring of the arch, in steps.
      for (let k = 0; k < 10; k++) {
        const [t, u] = [k, k + 1].map((v) => (v * Math.PI) / 10),
          rows = [t, u].map((v) => [-w * Math.cos(v), spring + w * Math.sin(v)]);
        for (const g of [p, q])
          quad(stock, f(rows[0][0], rows[0][1], out(g)), f(rows[1][0], rows[1][1], out(g)), f(rows[1][0], top, out(g)), f(rows[0][0], top, out(g))); // prettier-ignore
        quad(soot, f(rows[0][0], rows[0][1], out(p)), f(rows[1][0], rows[1][1], out(p)), f(rows[1][0], rows[1][1], out(q)), f(rows[0][0], rows[0][1], out(q))); // prettier-ignore
      }
    }
    block(soot, -3.3, 3.3, 6.3, 8.6, -15, -0.4);
    // The pediment, wider than the arch.
    block(trim, -8.6, 8.6, top, top + 0.35, -0.7, 0.75);
    for (const g of [0.55, -0.6]) batch.triangle(stock, f(-8.2, top + 0.3, out(g)), f(8.2, top + 0.3, out(g)), f(0, top + 3.1, out(g))); // prettier-ignore
    for (const e of [-1, 1]) {
      quad(trim, f(e * 8.7, top + 0.3, out(0.8)), f(0, top + 3.45, out(0.8)), f(0, top + 3.45, out(-0.7)), f(e * 8.7, top + 0.3, out(-0.7))); // prettier-ignore
      quad(trim, f(e * 8.7, top + 0.3, out(0.8)), f(0, top + 3.45, out(0.8)), f(0, top + 3.05, out(0.8)), f(e * 7.8, top + 0.3, out(0.8))); // prettier-ignore
      block(kit.darkRed, e * 3.3 - 0.45, e * 3.3 + 0.45, -0.5, top, 0.45, 0.7);
      block(kit.darkRed, e * 7.8 - 0.4, e * 7.8 + 0.4, -0.5, top, 0.15, 0.55);
      block(stock, Math.min(e * 3.3, e * 8), Math.max(e * 3.3, e * 8), 8.2, top, -0.3, 0.42);
      // Gas lamps beside the arch.
      const lamp = f(e * 2.9, 0, out(0.9));
      bar(iron, [lamp[0], y + 3.4, lamp[2]], f(e * 2.9, 3.4, out(0.4)), 0.03);
      bar(cream, [lamp[0], y + 3.3, lamp[2]], [lamp[0], y + 3.8, lamp[2]], 0.13);
    }
    // The second way through the front, roofed between two ranges.
    const g = frame([-313.6, -1531], [0.0716, 0.997], y);
    g.block(slate, -3, 3, 5.4, 5.6, ...(s > 0 ? [-10, 0] : [0, 10]));
  }

  /* ---------- Signal boxes, turntables, holders, platforms and footbridges ---------- */
  for (const {
    at: p,
    along,
    size: [l, w],
    floor,
    ground,
  } of data.boxes) {
    const f = frame(p, along, ground),
      a = l / 2,
      d = w / 2;
    f.block(stock, -a, a, -0.2, floor, -d, d);
    f.block(cream, -a, a, floor, floor + 0.8, -d, d);
    f.block(glass, -a + 0.05, a - 0.05, floor + 0.8, floor + 2.1, -d + 0.05, d - 0.05);
    for (let k = 0; k <= Math.round(l / 1.5); k++)
      for (const e of [-d, d]) bar(cream, f(-a + (l * k) / Math.round(l / 1.5), floor + 0.8, e), f(-a + (l * k) / Math.round(l / 1.5), floor + 2.1, e), 0.05); // prettier-ignore
    f.block(cream, -a, a, floor + 2.1, floor + 2.35, -d, d);
    for (const e of [-1, 1]) {
      quad(slate, f(-a - 0.3, floor + 2.3, e * (d + 0.3)), f(a + 0.3, floor + 2.3, e * (d + 0.3)), f(a + 0.3, floor + 3.4, 0), f(-a - 0.3, floor + 3.4, 0)); // prettier-ignore
      batch.triangle(cream, f(e * a, floor + 2.3, -d), f(e * a, floor + 2.3, d), f(e * a, floor + 3.3, 0));
    }
  }
  const circle = (n, x, z, r, y) => Array.from({ length: n }, (_, k) => [x + r * Math.cos((k * 2 * Math.PI) / n), y, z + r * Math.sin((k * 2 * Math.PI) / n)]); // prettier-ignore
  const drum = (mat, n, x, z, r, y0, y1, r1 = r) => {
    const a = circle(n, x, z, r, y0),
      b = circle(n, x, z, r1, y1);
    a.forEach((q, k) => quad(mat, q, a[(k + 1) % n], b[(k + 1) % n], b[k]));
    return b;
  };
  const lid = (mat, ring, x, y, z) => ring.forEach((q, k) => batch.triangle(mat, q, ring[(k + 1) % ring.length], [x, y, z])); // prettier-ignore
  for (const {
    at: [x, z],
    diameter,
    ground,
  } of data.tables) {
    const r = diameter / 2;
    drum(stone, 24, x, z, r + 0.25, ground + 0.02, ground + 0.12, r);
    lid(tint(m.dark, '#4c4842'), circle(24, x, z, r, ground + 0.1), x, ground + 0.1, z);
    const f = frame([x, z], [1, 0.4], ground);
    f.block(timber, -r, r, 0.1, 0.16, -1.2, 1.2);
    for (const e of [-0.72, 0.72]) f.block(iron, -r, r, 0.16, 0.24, e - 0.05, e + 0.05);
    if (diameter > 10) for (const e of [-1.2, 1.2]) f.block(iron, -r, r, 0.1, 0.75, e - 0.08, e + 0.08);
  }
  const red = tint(m.iron, '#7d4b3c');
  for (const {
    name: label,
    at: [x, z],
    diameter,
    height,
    ground,
  } of data.holders) {
    const r = diameter / 2;
    if (label === 'Water tank') {
      for (let k = 0; k < 8; k++) {
        const t = (k * Math.PI) / 4,
          p = [x + (r - 0.4) * Math.cos(t), z + (r - 0.4) * Math.sin(t)];
        bar(iron, [p[0], ground - 0.2, p[1]], [p[0], ground + height, p[1]], 0.11);
      }
      const rim = drum(red, 16, x, z, r, ground + height, ground + height + 2.6);
      lid(red, circle(16, x, z, r, ground + height), x, ground + height, z);
      lid(m.dark, rim.map(([a, y, c]) => [a, y - 0.3, c]), x, ground + height + 2.3, z); // prettier-ignore
      continue;
    }
    const rim = drum(red, 20, x, z, r, ground - 0.1, ground + height * 0.7);
    lid(red, rim, x, ground + height * 0.7 + r * 0.12, z);
    const posts = circle(6, x, z, r + 0.4, ground);
    posts.forEach((p, k) => {
      const q = posts[(k + 1) % 6];
      bar(iron, p, [p[0], ground + height, p[2]], 0.1);
      bar(iron, [p[0], ground + height, p[2]], [q[0], ground + height, q[2]], 0.07);
    });
  }
  const shape = (part) => {
    const s = new THREE.Shape(part[0].map(([x, z]) => new THREE.Vector2(x, z)));
    s.holes = part.slice(1).map((h) => new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, z))));
    const g = new THREE.ShapeGeometry(s),
      p = g.getAttribute('position'),
      out = [];
    for (let i = 0; i < g.index.count; i += 3) out.push([0, 1, 2].map((k) => [p.getX(g.index.getX(i + k)), p.getY(g.index.getX(i + k))])); // prettier-ignore
    return out;
  };
  const paving = tint(m.stone, '#8d887c');
  for (const { canopy, floor, parts } of data.platforms)
    for (const part of parts) {
      const cover = shape(part),
        layer = (mat, h) => cover.forEach((t) => batch.triangle(mat, ...t.map(([x, z]) => [x, floor + h, z])));
      layer(paving, 0.95);
      if (canopy) {
        layer(slate, 4.75);
        layer(cream, 4.5);
      }
      for (const ring of part)
        ring.forEach(([ax, az], i) => {
          const [bx, bz] = ring[(i + 1) % ring.length],
            l = Math.hypot(bx - ax, bz - az);
          quad(soot, [ax, floor - 0.3, az], [bx, floor - 0.3, bz], [bx, floor + 0.95, bz], [ax, floor + 0.95, az]);
          if (!canopy) return;
          quad(cream, [ax, floor + 4.1, az], [bx, floor + 4.1, bz], [bx, floor + 4.8, bz], [ax, floor + 4.8, az]);
          for (let a = 4; a < l - 3; a += 9) {
            // Columns stand a little in from the edge.
            const f = frame([ax, az], [bx - ax, bz - az]),
              e = inside(part[0], f(a, 0, 1.3)[0], f(a, 0, 1.3)[2]) ? 1.3 : -1.3;
            bar(iron, f(a, floor + 0.95, e), f(a, floor + 4.5, e), 0.08);
          }
        });
    }
  for (const { from, to, deck, ground } of data.footbridges) {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]),
      f = frame(from, [to[0] - from[0], to[1] - from[1]]);
    f.block(plank, 0, l, deck - 0.15, deck, -1, 1);
    for (const d of [-1, 1]) {
      f.block(iron, 0, l, deck - 0.4, deck, d - 0.06, d + 0.06);
      f.block(iron, 0, l, deck + 1.05, deck + 1.15, d - 0.05, d + 0.05);
      for (let a = 0; a < l - 1; a += 2.4) {
        bar(iron, f(a, deck, d), f(Math.min(l, a + 2.4), deck + 1.1, d), 0.035);
        bar(iron, f(a, deck + 1.1, d), f(Math.min(l, a + 2.4), deck, d), 0.035);
      }
    }
    // Steps down at each end, square to the bridge.
    for (const [a, foot] of [
      [0, ground[0]],
      [l, ground[1]],
    ]) {
      const run = (deck - foot) * 1.6;
      for (const e of [-0.9, 0.9]) bar(timber, f(a + e, foot, 1 + run), f(a + e, deck, 1), 0.12);
      const n = Math.round((deck - foot) / 0.24);
      for (let k = 0; k < n; k++) {
        const d = 1 + (run * (n - k - 0.5)) / n,
          y = foot + ((deck - foot) * (k + 0.8)) / n;
        quad(plank, f(a - 0.9, y, d - 0.2), f(a + 0.9, y, d - 0.2), f(a + 0.9, y, d + 0.2), f(a - 0.9, y, d + 0.2));
      }
    }
  }

  /* ---------- Engines, carriages and wagons ---------- */
  const paint = {
    blue: tint(m.iron, '#2b3558'),
    black: tint(m.iron, '#232526'),
    red: tint(m.iron, '#a23a2e'),
    grey: tint(m.wood, '#565a5c'),
    under: tint(m.iron, '#2a2927'),
    teak: tint(m.wood, '#80502b'),
    brown: tint(m.wood, '#523829'),
    roof: tint(m.wood, '#a19d90'),
    van: tint(m.wood, '#5f6364'),
    brass: tint(m.iron, '#a58a4d'),
  };
  const wheel = (mat, at, a, r) => {
    for (const d of [-0.78, 0.78])
      for (let k = 1; k < 7; k++) {
        const p = (i) => at(a + r * Math.cos((i * Math.PI) / 4), r + r * Math.sin((i * Math.PI) / 4), d);
        batch.triangle(mat, p(0), p(k), p(k + 1));
      }
  };
  const tube = (mat, at, a0, a1, y, r, n = 10) => {
    const p = (a, k) => at(a, y + r * Math.sin((k * 2 * Math.PI) / n), r * Math.cos((k * 2 * Math.PI) / n));
    for (let k = 0; k < n; k++) {
      quad(mat, p(a0, k), p(a1, k), p(a1, k + 1), p(a0, k + 1));
      batch.triangle(mat, p(a1, 0), p(a1, k), p(a1, k + 1));
    }
  };
  const stack = (mat, at, a, y0, y1, r0, r1, n = 8) => {
    const p = (y, r, k) => at(a + r * Math.cos((k * 2 * Math.PI) / n), y, r * Math.sin((k * 2 * Math.PI) / n));
    for (let k = 0; k < n; k++) {
      quad(mat, p(y0, r0, k), p(y0, r0, k + 1), p(y1, r1, k + 1), p(y1, r1, k));
      batch.triangle(coal, p(y1, r1, 0), p(y1, r1, k), p(y1, r1, k + 1));
    }
  };
  const chassis = (at, half, wheels, r) => {
    at.block(paint.under, -half, half, r + 0.35, r + 0.6, -1, 1);
    for (const a of wheels) wheel(paint.under, at, a, r);
    for (const e of [-1, 1]) for (const d of [-0.85, 0.85]) at.block(paint.under, Math.min(e * half, e * (half + 0.4)), Math.max(e * half, e * (half + 0.4)), 0.95, 1.15, d - 0.1, d + 0.1); // prettier-ignore
  };
  const engine = (at, colour, { front, back, smoke, fire, cab, wheels, tanks, tender }) => {
    const c = paint[colour];
    at.block(c, back, front, 1.15, 1.32, -1.15, 1.15);
    at.block(paint.under, back + 0.2, front - 0.2, 0.75, 1.15, -0.55, 0.55);
    for (const e of [front, ...(tender ? [] : [back])])
      at.block(paint.red, e - 0.08, e + 0.08, 0.85, 1.25, -1.15, 1.15);
    tube(c, at, fire, smoke, 2.12, 0.66);
    tube(paint.black, at, smoke, smoke + 0.95, 2.12, 0.72);
    at.block(c, cab, fire + 0.1, 1.3, 2.7, -0.66, 0.66);
    stack(paint.black, at, smoke + 0.5, 2.7, 3.85, 0.19, 0.24);
    stack(c, at, (smoke + fire) / 2, 2.7, 3.35, 0.32, 0.2);
    stack(paint.brass, at, fire + 0.4, 2.7, 3.2, 0.12, 0.08, 6);
    const end = tender ? cab - 1.1 : back + 0.1;
    // The cab: a front sheet, low sides and a roof.
    at.block(c, cab - 0.05, cab + 0.05, 1.3, 3.3, -1.1, 1.1);
    for (const d of [-1.1, 1.1]) {
      at.block(c, Math.max(end, cab - 1.5), cab, 1.3, 2.35, d - 0.04, d + 0.04);
      bar(c, at(Math.max(end, cab - 1.5), 2.3, d), at(Math.max(end, cab - 1.5), 3.3, d), 0.05);
    }
    at.block(paint.under, Math.max(end, cab - 1.6), cab + 0.15, 3.3, 3.4, -1.2, 1.2);
    if (!tender) {
      at.block(c, back + 0.1, cab - 1.5, 1.3, 2.5, -1.1, 1.1);
      at.block(coal, back + 0.2, cab - 1.6, 2.5, 2.75, -0.95, 0.95);
      for (const s of [-1, 1]) at.block(c, cab, tanks, 1.3, 2.35, Math.min(s * 0.68, s * 1.12), Math.max(s * 0.68, s * 1.12)); // prettier-ignore
    }
    for (const [a, r] of wheels) {
      wheel(colour === 'black' ? paint.under : c, at, a, r);
      if (r > 0.95) for (const s of [-1, 1]) at.block(c, a - 0.8, a + 0.8, 1.3, 2 * r + 0.12, Math.min(s * 0.68, s * 0.95), Math.max(s * 0.68, s * 0.95)); // prettier-ignore
    }
    const driven = wheels.filter(([, r]) => r > 0.6 || !tender).map(([a]) => a);
    if (driven.length > 1)
      for (const d of [-0.86, 0.86]) bar(paint.red, at(Math.min(...driven), 0.62, d), at(Math.max(...driven), 0.62, d), 0.05); // prettier-ignore
    if (tender) {
      const [t0, t1] = tender;
      at.block(c, t0, t1, 1.15, 2.4, -1.15, 1.15);
      at.block(coal, t0 + 0.5, t1 - 0.2, 2.4, 2.75, -0.85, 0.85);
      at.block(paint.red, t0 - 0.08, t0 + 0.02, 0.85, 1.25, -1.15, 1.15);
      for (const f of [0.18, 0.5, 0.82]) wheel(colour === 'black' ? paint.under : c, at, t0 + (t1 - t0) * f, 0.6);
    }
  };
  const vehicles = {
    open(at, n) {
      chassis(at, 2.35, [-1.35, 1.35], 0.46);
      at.block(paint.grey, -2.3, 2.3, 1.05, 2, -1.15, 1.15);
      quad(
        n % 3 ? timber : dark,
        at(-2.2, 2.01, -1.05),
        at(2.2, 2.01, -1.05),
        at(2.2, 2.01, 1.05),
        at(-2.2, 2.01, 1.05)
      );
    },
    coal(at, n) {
      vehicles.open(at, 0);
      const top = 2.2 + (n % 4) * 0.08;
      for (const e of [-1, 1]) quad(coal, at(-2.2, 1.98, e * 1.05), at(2.2, 1.98, e * 1.05), at(1.5, top, 0), at(-1.5, top, 0)); // prettier-ignore
      for (const e of [-1, 1])
        batch.triangle(coal, at(e * 2.2, 1.98, -1.05), at(e * 2.2, 1.98, 1.05), at(e * 1.5, top, 0));
    },
    van(at) {
      chassis(at, 2.45, [-1.4, 1.4], 0.46);
      at.block(paint.van, -2.4, 2.4, 1.05, 3, -1.2, 1.2);
      for (const e of [-1, 1]) {
        quad(paint.roof, at(-2.5, 3, e * 1.28), at(2.5, 3, e * 1.28), at(2.5, 3.35, 0), at(-2.5, 3.35, 0));
        batch.triangle(paint.van, at(e * 2.4, 3, -1.2), at(e * 2.4, 3, 1.2), at(e * 2.4, 3.33, 0));
        at.block(paint.under, -0.75, 0.75, 1.15, 2.9, Math.min(e * 1.2, e * 1.24), Math.max(e * 1.2, e * 1.24));
      }
    },
    coach(at, n, half, wheels) {
      const body = n % 5 < 3 ? paint.teak : paint.brown,
        rooms = Math.round((2 * half) / 2.05),
        w = (2 * half) / rooms;
      chassis(at, half, wheels, 0.52);
      at.block(body, -half, half, 1.1, 3.05, -1.22, 1.22);
      for (const d of [-1.24, 1.24])
        for (let k = 0; k < rooms; k++)
          for (const [p, q] of [[0.12, 0.34], [0.4, 0.6], [0.66, 0.88]])
            quad(glass, at(-half + w * (k + p), 2.1, d), at(-half + w * (k + q), 2.1, d), at(-half + w * (k + q), 2.8, d), at(-half + w * (k + p), 2.8, d)); // prettier-ignore
      const arc = [[-1.3, 3.05], [-0.75, 3.35], [0, 3.47], [0.75, 3.35], [1.3, 3.05]]; // prettier-ignore
      for (let k = 1; k < 5; k++) quad(paint.roof, at(-half - 0.05, arc[k - 1][1], arc[k - 1][0]), at(half + 0.05, arc[k - 1][1], arc[k - 1][0]), at(half + 0.05, arc[k][1], arc[k][0]), at(-half - 0.05, arc[k][1], arc[k][0])); // prettier-ignore
      for (const e of [-half, half]) for (let k = 1; k < 4; k++) batch.triangle(body, at(e, ...arc[0].slice().reverse()), at(e, arc[k][1], arc[k][0]), at(e, arc[k + 1][1], arc[k + 1][0])); // prettier-ignore
    },
    four: (at, n) => vehicles.coach(at, n, 4.1, [-2.3, 2.3]),
    six: (at, n) => vehicles.coach(at, n, 5.25, [-3.4, 0, 3.4]),
    // Goods engines were mostly black from about 1890; the others deep blue.
    Y14: (at) => engine(at, 'black', { front: 6.8, back: -1.3, smoke: 5, fire: 1.3, cab: 0, wheels: [[4.7, 0.75], [2.45, 0.75], [0.1, 0.75]], tender: [-7, -2] }), // prettier-ignore
    T19: (at) => engine(at, 'blue', { front: 7, back: -1.4, smoke: 5.1, fire: 1.2, cab: -0.1, wheels: [[5.6, 0.61], [3.1, 1.07], [0.4, 1.07]], tender: [-7.1, -2.1] }), // prettier-ignore
    M15: (at) => engine(at, 'blue', { front: 4.95, back: -4.95, smoke: 3.1, fire: -0.4, cab: -1.4, tanks: 1.4, wheels: [[3.6, 0.57], [1.2, 0.81], [-1.2, 0.81], [-3.7, 0.57]] }), // prettier-ignore
    // North London Railway tanks: black; the passenger class with a bogie in front, the goods class on six wheels.
    N44: (at) => engine(at, 'black', { front: 4.9, back: -4.7, smoke: 2.9, fire: -0.5, cab: -1.5, tanks: 1.3, wheels: [[3.9, 0.42], [2.2, 0.42], [-0.2, 0.84], [-2.9, 0.84]] }), // prettier-ignore
    N60: (at) => engine(at, 'black', { front: 4.1, back: -4.1, smoke: 2.4, fire: -0.6, cab: -1.7, tanks: 1.6, wheels: [[2.4, 0.66], [0, 0.66], [-2.3, 0.66]] }), // prettier-ignore
    R24: (at) => engine(at, 'blue', { front: 3.85, back: -3.85, smoke: 2.3, fire: -0.6, cab: -1.6, tanks: 1.2, wheels: [[2.2, 0.61], [0, 0.61], [-2.1, 0.61]] }), // prettier-ignore
  };
  for (const [kind, x, z, y, turn, n] of data.stock) vehicles[kind](frame([x, z], [Math.cos(turn), Math.sin(turn)], y), n); // prettier-ignore

  batch.build(THREE, scene, { name: `${name} — sheds, station and rolling stock` });
  return { buildings: ranges, chimneys, stock: data.stock.length, trackMetres: data.trackMetres };
}
