// Fittings of the river yards: tanks, ponds, tar stills, timber stacks, gantries, quay cranes and painted names.
// Positions and sizes come from the registers in data/maps through scripts/build_river_yards.py.
// The forms are simple types, helped by the photographs and prints listed in the scenes' SOURCES.md.
import { flatSurface } from './lib/geometry.js';

export function yardFittings({ THREE, scene, materials: m, data, kit, name }) {
  const { tint, batch, quad, bar, frame, timber, plank, iron, steel, slate, red, dark } = kit;
  const tankIron = tint(m.iron, '#6c6a63'),
    tankTop = tint(m.iron, '#7d7b73'),
    tarred = tint(m.dark, '#33302b'),
    creosoted = tint(m.wood, '#4b3f33'),
    fresh = tint(m.wood, '#94826a'),
    plateIron = tint(m.iron, '#5d3f36'),
    ironClad = tint(m.iron, '#54544f'),
    pane = tint(m.window, '#8f9a97');

  // An upright drum with a slightly raised top.
  function drum(side, lid, x, z, radius, y0, y1, rise, sides) {
    const p = (i, r, y) => {
      const t = (i / sides) * Math.PI * 2;
      return [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
    };
    for (let i = 0; i < sides; i++) {
      quad(side, p(i, radius, y0), p(i + 1, radius, y0), p(i + 1, radius, y1), p(i, radius, y1));
      batch.triangle(lid, p(i, radius, y1), p(i + 1, radius, y1), [x, y1 + rise, z]);
    }
  }

  for (const { rings, level, floor, dry } of data.ponds ?? []) {
    if (dry) continue;
    const group = new THREE.Group();
    group.position.y = level;
    group.name = `${name} — pond`;
    flatSurface(THREE, group, rings, m.water, 0);
    scene.add(group);
    // Baulks afloat, lying loosely together.
    if (level - floor > 1) floatTimber(rings[0][0], level);
  }
  function floatTimber(ring, level) {
    if (!name.startsWith('Silvertown')) return;
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[1]),
      inside = (x, z) => {
        let hit = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
          if (ring[i][1] > z !== ring[j][1] > z && x < ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) hit = !hit; // prettier-ignore
        return hit;
      };
    // The oil company's reservoir, west of the timber yard, was only for water.
    if (Math.max(...xs) < 2195) return;
    for (let i = 0; i < 150; i++) {
      const r = (k) => (Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1,
        x = Math.min(...xs) + Math.abs(r(1)) * (Math.max(...xs) - Math.min(...xs)),
        z = Math.min(...zs) + Math.abs(r(2)) * (Math.max(...zs) - Math.min(...zs)),
        turn = Math.floor(Math.abs(r(3)) * 2) * 1.5 + r(4) * 0.2,
        at = frame([x, z], [Math.cos(turn), Math.sin(turn)], level);
      if ([-6, 6].some((a) => { const [px, , pz] = at(a, 0); return !inside(px, pz); })) continue; // prettier-ignore
      for (let k = 0; k < 4; k++) at.block(fresh, -5, 5, -0.1, 0.12, k * 0.5, k * 0.5 + 0.42);
    }
  }

  for (const { x, z, radius, height, ground } of data.tanks ?? []) {
    const sides = radius > 6 ? 28 : radius > 3 ? 18 : 12;
    drum(tankIron, tankTop, x, z, radius, ground - 0.3, ground + height, radius * 0.09, sides);
    if (radius > 5) {
      // A ladder and the plate seams.
      for (const d of [-0.25, 0.25]) bar(steel, [x + d, ground, z + radius + 0.12], [x + d, ground + height + 0.8, z + radius + 0.12], 0.04); // prettier-ignore
      for (let y = 1.4; y < height; y += 1.4)
        for (let i = 0; i < sides; i++) {
          const a = (i / sides) * Math.PI * 2,
            b = ((i + 1) / sides) * Math.PI * 2,
            r = radius + 0.02;
          bar(iron, [x + Math.cos(a) * r, ground + y, z + Math.sin(a) * r], [x + Math.cos(b) * r, ground + y, z + Math.sin(b) * r], 0.03); // prettier-ignore
        }
    }
  }
  // Gas holders: an iron bell in its brick tank, between cast-iron guide columns tied by a ring of girders.
  for (const { x, z, radius, height, columns, ground } of data.gasHolders ?? []) {
    drum(red, red, x, z, radius + 1, ground - 0.3, ground + 0.8, 0, 36);
    drum(plateIron, tankTop, x, z, radius - 0.6, ground + 0.4, ground + height * 0.8, radius * 0.06, 36);
    for (let y = 2.4; y < height * 0.8; y += 2.4) ring(iron, x, z, radius - 0.57, ground + y, 0.05, 36);
    const top = ground + height + 1.2;
    for (let i = 0; i < columns; i++) {
      const t = (i / columns) * Math.PI * 2,
        p = [x + Math.cos(t) * (radius + 0.5), z + Math.sin(t) * (radius + 0.5)];
      bar(ironClad, [p[0], ground, p[1]], [p[0], top, p[1]], 0.26);
      bar(ironClad, [p[0], ground, p[1]], [p[0], ground + 1.1, p[1]], 0.5);
      bar(ironClad, [p[0], top, p[1]], [p[0], top + 0.7, p[1]], 0.16);
    }
    ring(ironClad, x, z, radius + 0.5, top - 0.2, 0.13, columns);
    ring(ironClad, x, z, radius + 0.5, top - 1.1, 0.1, columns);
  }
  function ring(material, x, z, r, y, thick, sides) {
    const p = (i) => [x + Math.cos((i / sides) * Math.PI * 2) * r, y, z + Math.sin((i / sides) * Math.PI * 2) * r];
    for (let i = 0; i < sides; i++) bar(material, p(i), p(i + 1), thick);
  }
  // Tar stills: an iron pot set in brickwork over its fire, with a swan neck.
  for (const { x, z, radius, ground } of data.stills ?? []) {
    drum(red, tarred, x, z, radius, ground - 0.2, ground + 2.6, 0.1, 12);
    drum(tarred, tarred, x, z, radius * 0.8, ground + 2.6, ground + 3.3, 0.6, 12);
    bar(iron, [x, ground + 3.8, z], [x, ground + 4.6, z], 0.14);
    bar(iron, [x, ground + 4.6, z], [x + radius + 1.4, ground + 3.6, z], 0.12);
  }
  for (const ring of data.pitchBeds ?? []) {
    const y = Math.max(...ring.map((p) => p[2])) + 0.25,
      shape = ring.map(([x, z]) => [x, z]);
    const group = new THREE.Group();
    group.position.y = y;
    group.name = `${name} — pitch bed`;
    flatSurface(THREE, group, [[shape]], tarred, 0);
    scene.add(group);
    ring.forEach(([ax, az, ag], i) => {
      const [bx, bz, bg] = ring[(i + 1) % ring.length];
      quad(red, [ax, ag - 0.3, az], [bx, bg - 0.3, bz], [bx, y + 0.35, bz], [ax, y + 0.35, az]);
    });
  }

  for (const { height, rails } of data.gantries ?? []) {
    for (const [a, b] of rails) {
      const n = Math.hypot(b[0] - a[0], b[1] - a[1]),
        at = frame(a, [b[0] - a[0], b[1] - a[1]]),
        top = a[2] + height;
      for (const d of [-0.2, 0.2]) bar(ironClad, at(0, top, d), at(n, top, d), 0.16);
      bar(ironClad, at(0, top - 0.9, 0), at(n, top - 0.9, 0), 0.1);
      for (let s = 0; s <= n + 0.1; s += n / Math.round(n / 7.5)) {
        bar(ironClad, at(s, Math.min(a[2], b[2]) - 4, 0), at(s, top, 0), 0.2);
        if (s + 3 < n) bar(ironClad, at(s, top - 3, 0), at(s + 3, top - 0.9, 0), 0.08);
      }
    }
    // The travelling bridge, about halfway along.
    const mid = ([a, b]) => [a[0] * 0.45 + b[0] * 0.55, a[2] + height + 0.5, a[1] * 0.45 + b[1] * 0.55],
      [p, q] = rails.map(mid);
    for (const d of [-0.9, 0.9]) {
      bar(ironClad, [p[0], p[1], p[2] + d], [q[0], q[1], q[2] + d], 0.22);
      bar(ironClad, [p[0], p[1] + 0.9, p[2] + d], [q[0], q[1] + 0.9, q[2] + d], 0.1);
    }
  }

  // Timber facing of a quay: piles, two walings and the top beam.
  for (const line of data.piles ?? [])
    for (let i = 1; i < line.length; i++) {
      const [ax, az, y] = line[i - 1],
        [bx, bz] = line[i],
        n = Math.hypot(bx - ax, bz - az),
        at = frame([ax, az], [bx - ax, bz - az]);
      for (let s = 0; s <= n; s += 1.9) bar(timber, at(s, -2.6, -0.25), at(s, y + 0.25, -0.25), 0.17);
      for (const h of [0.2, 1.7, y]) bar(timber, at(0, h, -0.42), at(n, h, -0.42), 0.14);
      quad(creosoted, at(0, -2.6, -0.05), at(n, -2.6, -0.05), at(n, y, -0.05), at(0, y, -0.05));
    }

  // Hydraulic quay cranes as in the photograph of Tate's: a pyramid base, a tall post and a long timber jib.
  for (const { x, z, ground, headingDegrees } of data.quayCranes ?? []) {
    const t = (headingDegrees * Math.PI) / 180,
      base = frame([x, z], [1, 0], ground),
      at = frame([x, z], [Math.cos(t), Math.sin(t)], ground);
    const lower = [[-2, -2], [2, -2], [2, 2], [-2, 2]], // prettier-ignore
      upper = lower.map(([a, d]) => [a * 0.32, d * 0.32]);
    lower.forEach(([a, d], i) => {
      const j = (i + 1) % 4;
      quad(plank, base(a, 0, d), base(...[lower[j][0], 0, lower[j][1]]), base(upper[j][0], 3.4, upper[j][1]), base(upper[i][0], 3.4, upper[i][1])); // prettier-ignore
    });
    at.block(dark, -0.5, 0.5, 3.4, 11, -0.45, 0.45);
    at.block(plank, -2.4, -0.5, 3.6, 5.8, -0.8, 0.8);
    const foot = at(0.5, 4.4, 0),
      tip = at(8.6, 14.2, 0);
    for (const d of [-0.35, 0.35]) bar(creosoted, at(0.5, 4.4, d), at(8.6, 14.2, d * 0.3), 0.17);
    bar(iron, at(0, 11, 0), tip, 0.045);
    bar(iron, at(-1.6, 5.8, 0), at(0, 11, 0), 0.06);
    bar(iron, tip, [tip[0], ground + 6, tip[2]], 0.03);
    bar(iron, foot, at(0, 7.5, 0), 0.08);
  }

  for (const { words, from, to, y, size, ground, ink } of data.signs ?? []) {
    const n = Math.hypot(to[0] - from[0], to[1] - from[1]),
      at = frame(from, [to[0] - from[0], to[1] - from[1]]),
      paint = kit.sign([words], [n, size], { ground, ink, font: 'Arial', size: 0.8 });
    kit.panel(paint, at, 0, y, 0.3, n, size, `${name} — painted name`);
  }

  for (const b of data.buildings) {
    if (!b.upper && !b.ridgeVent) continue;
    const t = (b.rotation * Math.PI) / 180,
      at = frame([b.x, b.z], [Math.cos(t), Math.sin(t)], b.landscapeLift + b.baseHeight),
      [[u0, v0], [u1, v1]] = b.localBounds;
    if (b.upper) {
      // An iron-clad upper part rising out of a brick ground storey, its long sides sloping back from the wall top.
      const [eaves, inset] = b.upper,
        a = v0 + inset,
        c = v1 - inset - 1.6,
        mid = (a + c) / 2,
        top = eaves + (c - a) * 0.3,
        h = b.height;
      for (const [edge, wall] of [[v0, a], [v1 - 1.6, c]]) quad(ironClad, at(u0, h, edge), at(u1, h, edge), at(u1, h + 3, wall), at(u0, h + 3, wall)); // prettier-ignore
      for (const d of [a, c]) {
        quad(ironClad, at(u0, h, d), at(u1, h, d), at(u1, eaves, d), at(u0, eaves, d));
        quad(slate, at(u0, eaves, d), at(u1, eaves, d), at(u1, top, mid), at(u0, top, mid));
      }
      for (const u of [u0, u1]) {
        quad(ironClad, at(u, h, a), at(u, h, c), at(u, eaves, c), at(u, eaves, a));
        batch.triangle(ironClad, at(u, eaves, a), at(u, eaves, c), at(u, top, mid));
        for (const [e, w] of [[v0, a], [v1 - 1.6, c]]) batch.triangle(ironClad, at(u, h, e), at(u, h, w), at(u, h + 3, w)); // prettier-ignore
        const o = u === u1 ? 0.06 : -0.06;
        for (const y of [h + 1.2, eaves - 0.6]) quad(pane, at(u + o, y, mid - 1.2), at(u + o, y, mid + 1.2), at(u + o, y + 1.3, mid + 1.2), at(u + o, y + 1.3, mid - 1.2)); // prettier-ignore
      }
      vent(at, u0 + 4, u1 - 12, mid, top, 1.1);
      at.block(ironClad, u1 - 11, u1 - 5, top - 0.6, top + 2.4, mid - 2, mid + 2);
    } else vent(at, u0 + 3, u1 - 3, (v0 + v1) / 2, b.height + b.roofRise, 1);
  }
  // A long louvred ventilator along a ridge.
  function vent(at, a0, a1, d, y, w) {
    at.block(timber, a0, a1, y - 0.7, y + 0.9, d - w, d + w);
    for (const s of [-1, 1]) quad(slate, at(a0 - 0.3, y + 0.8, d + s * (w + 0.35)), at(a1 + 0.3, y + 0.8, d + s * (w + 0.35)), at(a1 + 0.3, y + 1.5, d), at(a0 - 0.3, y + 1.5, d)); // prettier-ignore
    for (const a of [a0, a1]) batch.triangle(timber, at(a, y + 0.8, d - w), at(a, y + 0.8, d + w), at(a, y + 1.5, d));
  }

  // Kinds of stack beyond coal, timber and casks. Returns false for those.
  function stack(kind, at, [l, w, h]) {
    if (kind === 'sleepers') {
      // Blocks of sleepers crossed layer by layer, with narrow ways between.
      const nx = Math.max(1, Math.round(l / 5.6)),
        nz = Math.max(1, Math.round(w / 3.4)),
        dx = l / nx,
        dz = w / nz;
      for (let i = 0; i < nx; i++)
        for (let k = 0; k < nz; k++) {
          const a = -l / 2 + i * dx,
            d = -w / 2 + k * dz,
            top = h * (0.72 + 0.28 * Math.abs(Math.sin(i * 12.9 + k * 78.2)));
          const material = (i + 2 * k) % 5 ? creosoted : fresh;
          at.block(material, a + 0.3, a + dx - 0.4, 0, top, d + 0.2, d + dz - 0.2);
          for (let y = 1; y < top; y += 1)
            for (const e of [d + 0.14, d + dz - 0.14]) bar(dark, at(a + 0.3, y, e), at(a + dx - 0.4, y, e), 0.05);
        }
      return true;
    }
    if (kind === 'drums') {
      // Iron storage tanks lying side by side on cradles.
      const n = Math.max(1, Math.round(w / 2.6)),
        r = Math.min(h / 2, (w / n) * 0.45),
        sides = 10;
      for (let k = 0; k < n; k++) {
        const d = -w / 2 + ((k + 0.5) * w) / n,
          p = (i, a) =>
            at(a, r + 0.4 + Math.sin((i / sides) * Math.PI * 2) * r, d + Math.cos((i / sides) * Math.PI * 2) * r);
        for (let i = 0; i < sides; i++) {
          quad(tankIron, p(i, -l / 2), p(i, l / 2), p(i + 1, l / 2), p(i + 1, -l / 2));
          for (const s of [-l / 2, l / 2]) batch.triangle(tankTop, p(i, s), p(i + 1, s), at(s, r + 0.4, d));
        }
        for (const a of [-l / 3, l / 3]) at.block(red, a - 0.2, a + 0.2, -0.1, 0.7, d - r * 0.8, d + r * 0.8);
      }
      return true;
    }
    if (kind === 'vat') {
      at.block(tankIron, -l / 2, l / 2, -0.2, h, -w / 2, w / 2);
      quad(tarred, at(-l / 2 + 0.2, h + 0.02, -w / 2 + 0.2), at(l / 2 - 0.2, h + 0.02, -w / 2 + 0.2), at(l / 2 - 0.2, h + 0.02, w / 2 - 0.2), at(-l / 2 + 0.2, h + 0.02, w / 2 - 0.2)); // prettier-ignore
      return true;
    }
    if (kind === 'iron') {
      // Girders laid out on the wharf.
      for (let d = -w / 2; d < w / 2; d += 0.9) {
        const s = Math.abs(Math.sin(d * 7.3)) * l * 0.25;
        at.block(kit.plate, -l / 2 + s, l / 2 - s * 0.4, 0, h * (0.6 + 0.4 * Math.abs(Math.sin(d * 3))), d, d + 0.35);
      }
      return true;
    }
    if (kind === 'reels') {
      for (let a = -l / 2; a <= l / 2; a += 2.6)
        for (let d = -w / 2 + 1; d <= w / 2 - 0.9; d += 2.4) {
          const sides = 12,
            p = (i, e, r) =>
              at(a + Math.cos((i / sides) * Math.PI * 2) * r, 1 + Math.sin((i / sides) * Math.PI * 2) * r, d + e);
          for (let i = 0; i < sides; i++) {
            quad(tarred, p(i, -0.4, 0.6), p(i + 1, -0.4, 0.6), p(i + 1, 0.4, 0.6), p(i, 0.4, 0.6));
            for (const e of [-0.45, 0.45]) batch.triangle(plank, p(i, e, 1), p(i + 1, e, 1), at(a, 1, d + e));
          }
        }
      return true;
    }
    return false;
  }
  return { stack };
}
