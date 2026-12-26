// The banks of Bow Creek about 1895: the gas works dock, the saltings and mud inside the bends, and West Ham's sewage works.
// Data: docs/data/bow-creek.json from scripts/build_bow_creek.py (register: data/maps/bow-creek-1893.txt).
// What is known and what is guessed: scenes/bow-creek/SOURCES.md.
import { flatSurface } from './lib/geometry.js';
import { createRandom } from './lib/prng.js';
import { yardKit } from './yard-layer.js';
import { dirtMaterial } from './south-transport.js';

export async function loadBowCreek(load) {
  const data = await load('./data/bow-creek.json');
  await Promise.all(
    Object.values(data.surfaces).map(async (s) => {
      s.positions = new Float32Array(await load(`./data/${s.positionFile}`, 'buffer'));
      s.indices = new Uint32Array(await load(`./data/${s.indexFile}`, 'buffer'));
    })
  );
  return data;
}

const inside = (ring, x, z) => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i],
      [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};

// The drawn river had a wall along every bank, and a bank across the channel where its two sheets met. Lower both, and
// carry the tide up to the new shore.
export function digBowCreek(data) {
  if (!data.bowCreek) return;
  const { lowered, digs, water } = data.bowCreek;
  const pits = [
    ...lowered.rings.map((r) => ({ ...r, bed: lowered.level })),
    ...digs.map((d) => ({ ring: d.ring, holes: [], bed: d.bed })),
  ].map((p) => {
    const xs = p.ring.map((q) => q[0]),
      zs = p.ring.map((q) => q[1]);
    return { ...p, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  const drawn = [data.riverNetwork, data.riverNetwork.liteMesh, data.riverSystem]
    .filter(Boolean)
    .map((m) => m.positions);
  if (data.mainLandscape) drawn.push(data.mainLandscape.grids.groundMesh);
  for (const p of drawn)
    for (let i = 0; i < p.length; i += 3)
      for (const { ring, holes, bed, x0, x1, z0, z1 } of pits) {
        const x = p[i],
          z = p[i + 2];
        if (p[i + 1] <= bed || x < x0 || x > x1 || z < z0 || z > z1 || !inside(ring, x, z)) continue;
        if (!holes.some((h) => inside(h, x, z))) p[i + 1] = bed;
      }
  data.riverNetwork.tide.polygons = [...data.riverNetwork.tide.polygons, ...water];
}

export function bowCreek({ THREE, scene, data, materials: m, lite }) {
  if (!data) return null;
  const name = 'Bow Creek',
    kit = yardKit({ THREE, scene, materials: m, data, name }),
    { batch, quad, bar, frame, tint, stone, timber, plank, iron, land } = kit,
    tri = (material, a, b, c) => batch.triangle(material, a, b, c),
    brick = tint(m.brick, '#6f5d50'),
    works = tint(m.brick, '#7a6a58'),
    tarred = tint(m.wood, '#2f2b27'),
    coal = tint(m.dark, '#1d1c1b'),
    hold = tint(m.wood, '#4b4136'),
    white = tint(m.wood, '#cfcabd'),
    grass = tint(m.ground, '#6f7650'),
    // What stood in the tanks: grey, and hardly moving.
    sewage = tint(m.water, '#4f4a3a', THREE.FrontSide);

  /* ---------- Ground ---------- */
  const { made, strip, bank, salting, mud } = data.surfaces;
  land(salting.positions, salting.indices, m.land, `${name} — saltings`);
  land(bank.positions, bank.indices, m.land, `${name} — bank of the works`);
  land(mud.positions, mud.indices, m.land, `${name} — mud at low water`, 255);
  const dirt = dirtMaterial(THREE, m);
  dirt.color.set('#827c72'); // ash and coal dust
  for (const [s, what] of [
    [made, 'made ground of the works'],
    [strip, 'quay beside the retort houses'],
  ]) {
    land(s.positions, s.indices, m.land, `${name} — ${what}`);
    // The trodden and tipped surface, just above the ground that the flood reads.
    const above = s.positions.slice();
    for (let i = 1; i < above.length; i += 3) above[i] += 0.05;
    land(above, s.indices, dirt, `${name} — ${what}, surface`);
  }

  /* ---------- The dock ---------- */
  const { ring, water } = data.dock;
  flatSurface(THREE, scene, [[ring]], m.water, water);
  for (let i = 1; i < data.quay.length; i++) {
    const [ax, az, ay] = data.quay[i - 1],
      [bx, bz, by] = data.quay[i],
      n = Math.hypot(bx - ax, bz - az),
      at = frame([ax, az], [bx - ax, bz - az]);
    quad(brick, at(0, -2.9), at(n, -2.9), at(n, by - 0.3), at(0, ay - 0.3));
    for (const [d, e] of [[0.02, 0.02], [0.02, -0.7]]) quad(stone, at(0, ay - 0.3, d), at(n, by - 0.3, d), at(n, by, e), at(0, ay, e)); // prettier-ignore
    for (const d of [-0.7, 0.7]) quad(stone, at(0, ay, d), at(n, by, d), at(n, by, 0), at(0, ay, 0));
    if (!lite && n > 8)
      // Timber fenders, and a mooring post on the quay.
      for (let k = 1.5; k < n; k += 3) for (const d of [-0.12, 0.12]) at.block(tarred, k - 0.12, k + 0.12, 0.6, Math.min(ay, by) - 0.35, d - 0.1, d + 0.1); // prettier-ignore
  }
  {
    // One pair of gates, meeting in a point towards the dock.
    const [a, apex, b] = data.gates;
    for (const heel of [a, b]) {
      const d = [apex[0] - heel[0], apex[1] - heel[1]],
        n = Math.hypot(...d),
        at = frame(heel, d);
      at.block(tarred, 0, n, -2.7, 2.75, -0.2, 0.2);
      if (!lite) for (let y = -1.6; y < 2.6; y += 0.9) at.block(timber, 0.2, n - 0.1, y, y + 0.22, -0.28, 0.28);
      at.block(plank, 0, n, 2.75, 2.85, -0.45, 0.45);
      for (const s of [-0.42, 0.42]) bar(white, at(0, 3.75, s), at(n, 3.75, s), 0.03);
      for (let k = 0; k <= 2; k++) for (const s of [-0.42, 0.42]) bar(white, at((n * k) / 2, 2.8, s), at((n * k) / 2, 3.75, s), 0.035); // prettier-ignore
    }
    // The swing bridge: two iron girders and a plank floor.
    const [p, q] = data.swing,
      d = [q[0] - p[0], q[1] - p[1]],
      n = Math.hypot(...d),
      at = frame(p, d);
    at.block(plank, -3.5, n + 1, 3.18, 3.26, -1, 1);
    for (const s of [-1.05, 1.05]) at.block(iron, -3.5, n + 1, 2.95, 3.62, s - 0.08, s + 0.08);
    at.block(stone, -3.4, -1.6, 2.6, 3.0, -1.1, 1.1);
  }
  for (const [p, q] of data.hoists) {
    // The covered landing from the dock to the retort house: an open timber stage, its roof running back to the building.
    const d = [q[0] - p[0], q[1] - p[1]],
      n = Math.hypot(...d),
      at = frame(p, d);
    for (let a = 0; a < n; a += 4)
      for (const s of [-3.4, 3.4]) bar(timber, at(a, a < 6 ? -1 : 2, s), at(a, 9.4, s), 0.16);
    at.block(plank, 0, n, 6.4, 6.6, -3.5, 3.5);
    for (const s of [-1, 1])
      quad(kit.slate, at(-0.5, 9.3, s * 3.9), at(n, 9.3, s * 3.9), at(n, 11.2, 0), at(-0.5, 11.2, 0));
    if (lite) continue;
    for (let a = 0; a + 4 <= n; a += 4)
      for (const s of [-3.4, 3.4]) bar(timber, at(a, 6.6, s), at(a + 4, 9.2, s), 0.08);
    bar(iron, at(-2.5, 9.6, 0), at(3, 9.6, 0), 0.14);
    bar(iron, at(-2.2, 9.6, 0), at(-2.2, 4.5, 0), 0.03);
    at.block(tarred, -2.6, -1.8, 3.6, 4.5, -0.4, 0.4);
  }

  /* ---------- Barges ---------- */
  // A Thames lighter: flat bottom, straight sides, both ends raking up to a square swim head.
  const lighter = ({ at: place, turn, laden, y }, sits) => {
    const a = (turn * Math.PI) / 180,
      base = sits ? y - 0.1 : y - (laden ? 1.55 : 0.65),
      at = frame(place, [Math.cos(a), Math.sin(a)], base),
      L = 11.5,
      W = 2.8,
      D = 2.15,
      foot = L - 3.4;
    for (const s of [-1, 1]) {
      const e = s * W;
      quad(tarred, at(-foot, 0, e), at(foot, 0, e), at(L, D, e * 0.92), at(-L, D, e * 0.92));
      quad(timber, at(-L, D, e * 0.93), at(L, D, e * 0.93), at(L, D + 0.16, e * 0.93), at(-L, D + 0.16, e * 0.93));
      quad(plank, at(-L + 3, D + 0.1, e * 0.92), at(L - 3, D + 0.1, e * 0.92), at(L - 3, D + 0.1, e * 0.75), at(-L + 3, D + 0.1, e * 0.75)); // prettier-ignore
      quad(hold, at(-L + 3, D + 0.1, e * 0.75), at(L - 3, D + 0.1, e * 0.75), at(L - 3, 0.3, e * 0.75), at(-L + 3, 0.3, e * 0.75)); // prettier-ignore
      quad(tarred, at(s * foot, 0, -W), at(s * foot, 0, W), at(s * L, D, W * 0.92), at(s * L, D, -W * 0.92));
      quad(plank, at(s * L, D + 0.1, -W * 0.92), at(s * L, D + 0.1, W * 0.92), at(s * (L - 3), D + 0.1, W * 0.92), at(s * (L - 3), D + 0.1, -W * 0.92)); // prettier-ignore
      quad(hold, at(s * (L - 3), D + 0.1, -W * 0.75), at(s * (L - 3), D + 0.1, W * 0.75), at(s * (L - 3), 0.3, W * 0.75), at(s * (L - 3), 0.3, -W * 0.75)); // prettier-ignore
      if (!lite) at.block(tarred, s * (L - 1.2) - 0.12, s * (L - 1.2) + 0.12, D, D + 0.65, -0.5, -0.26);
    }
    const h = L - 3,
      w = W * 0.75;
    if (!laden) return quad(hold, at(-h, 0.32, -w), at(h, 0.32, -w), at(h, 0.32, w), at(-h, 0.32, w));
    // Coal, heaped along the middle of the hold.
    const heap = (t, d) => at(-h + 2 * h * t, D + (d ? -0.35 : 0.55 + 0.18 * Math.sin(t * 17 + place[0])), d * w);
    const steps = lite ? 3 : 8;
    for (let k = 0; k < steps; k++)
      for (const s of [-1, 1])
        quad(coal, heap(k / steps, s), heap((k + 1) / steps, s), heap((k + 1) / steps, 0), heap(k / steps, 0));
    for (const e of [0, 1]) tri(coal, heap(e, -1), heap(e, 1), heap(e, 0));
  };
  data.barges.forEach((b) => lighter(b, false));
  data.aground.forEach((b) => lighter(b, true));

  /* ---------- The gas pipe and footbridge of 1870 ---------- */
  // One flat iron arch between pairs of brick piers, with a stepped ramp between curved walls at each end.
  {
    const { width, deck, rise, foot, ends } = data.pipeBridge,
      [p, q] = ends,
      n = Math.hypot(q[0] - p[0], q[1] - p[1]),
      at = frame(p, [q[0] - p[0], q[1] - p[1]]),
      red = tint(m.brick, '#7b4f3f'),
      buff = tint(m.stone, '#c9b48c'),
      iron = tint(m.iron, '#5a6660'),
      half = width / 2,
      steps = lite ? 10 : 24,
      arch = (t) => deck - 0.55 - rise * (2 * t - 1) ** 2,
      top = (t) => deck + 0.35 - 0.9 * (2 * t - 1) ** 2;
    for (let k = 0; k < steps; k++) {
      const [t, u] = [k / steps, (k + 1) / steps],
        [a, b] = [t * n, u * n];
      for (const s of [-1, 1]) {
        const d = s * (half - 0.35);
        for (const e of [-0.2, 0.2]) quad(iron, at(a, arch(t) - 0.75, d + e), at(b, arch(u) - 0.75, d + e), at(b, arch(u), d + e), at(a, arch(t), d + e)); // prettier-ignore
        quad(iron, at(a, arch(t) - 0.75, d - 0.3), at(b, arch(u) - 0.75, d - 0.3), at(b, arch(u) - 0.75, d + 0.3), at(a, arch(t) - 0.75, d + 0.3)); // prettier-ignore
        bar(iron, at(a, top(t), d), at(b, top(u), d), 0.14);
        bar(iron, at(a, arch(t), d), at(a, top(t), d), 0.09);
        if (lite) continue;
        bar(iron, at(a, arch(t), d), at(b, top(u), d), 0.05);
        for (const h of [0.6, 1.15]) bar(iron, at(a, top(t) + h, d), at(b, top(u) + h, d), 0.03);
        bar(iron, at(a, top(t), d), at(a, top(t) + 1.15, d), 0.035);
      }
      // The pipes lie side by side under the planks.
      quad(plank, at(a, top(t) + 0.06, -half + 0.4), at(b, top(u) + 0.06, -half + 0.4), at(b, top(u) + 0.06, half - 0.4), at(a, top(t) + 0.06, half - 0.4)); // prettier-ignore
      for (const d of [-1.1, 1.1]) bar(tarred, at(a, top(t) - 0.55, d), at(b, top(u) - 0.55, d), 0.42);
    }
    for (const e of [0, 1]) {
      const z = (a) => (e ? n + a : -a), // metres back from the water
        lo = (a, b) => [Math.min(z(a), z(b)), Math.max(z(a), z(b))];
      for (const s of [-1, 1]) {
        const d0 = Math.min(s * (half - 0.9), s * (half + 0.9)),
          d1 = d0 + 1.8;
        at.block(red, ...lo(-0.4, 2.4), -2.9, deck + 2.5, d0, d1);
        at.block(buff, ...lo(-0.45, 2.45), deck + 1.05, deck + 1.55, d0 - 0.05, d1 + 0.05);
        at.block(red, ...lo(-0.6, 2.6), deck + 2.5, deck + 2.75, d0 - 0.2, d1 + 0.2);
        at.block(stone, ...lo(-0.75, 2.75), deck + 2.75, deck + 3.1, d0 - 0.35, d1 + 0.35);
        // The wing wall sweeps down in a hollow curve to a square end.
        const wall = (t) => foot + 1.1 + (deck + 1.9 - foot - 1.1) * (1 - t) ** 2.2,
          parts = lite ? 5 : 12;
        for (let k = 0; k < parts; k++) {
          const [t, u] = [k / parts, (k + 1) / parts],
            [a, b] = [z(2.4 + t * 11), z(2.4 + u * 11)],
            [f0, f1] = [s * half - 0.35, s * half + 0.35];
          for (const d of [f0, f1]) quad(red, at(a, -1.2, d), at(b, -1.2, d), at(b, wall(u), d), at(a, wall(t), d));
          quad(stone, at(a, wall(t) + 0.04, f0 - 0.1), at(b, wall(u) + 0.04, f0 - 0.1), at(b, wall(u) + 0.04, f1 + 0.1), at(a, wall(t) + 0.04, f1 + 0.1)); // prettier-ignore
        }
        at.block(red, ...lo(13.2, 14.4), -1.2, foot + 1.3, s * half - 0.6, s * half + 0.6);
        at.block(stone, ...lo(13.1, 14.5), foot + 1.3, foot + 1.5, s * half - 0.7, s * half + 0.7);
      }
      const treads = lite ? 6 : 24;
      for (let k = 0; k < treads; k++) at.block(stone, ...lo(0 + (13.6 * k) / treads, (13.6 * (k + 1)) / treads), -1.2, deck - 0.45 - ((deck - 0.45 - foot) * k) / treads, -half + 0.3, half - 0.3); // prettier-ignore
    }
  }

  /* ---------- West Ham's sewage works ---------- */
  const { floor, walls, tanks, sumps, reservoir, shaft } = data.sewage;
  for (const { height, width, line } of walls)
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        d = [line[i][0] - a[0], line[i][1] - a[1]],
        n = Math.hypot(...d),
        at = frame(a, d, floor),
        half = width / 2;
      at.block(works, -half * 0.6, n + half * 0.6, -0.4, height - 0.12, -half, half);
      at.block(stone, -half * 0.8, n + half * 0.8, height - 0.12, height, -half - 0.06, half + 0.06);
    }
  tanks.forEach((t, k) => flatSurface(THREE, scene, [[t]], sewage, floor + (k < 4 ? 0.5 : 0.35)));
  for (const { at: c, radius } of sumps) {
    const at = frame(c, [1, 0], floor),
      p = (k, y) => at(Math.cos((k * Math.PI) / 6) * radius, y, Math.sin((k * Math.PI) / 6) * radius);
    for (let k = 0; k < 12; k++) {
      quad(works, p(k, -0.3), p(k + 1, -0.3), p(k + 1, 1.2), p(k, 1.2));
      tri(stone, p(k, 1.2), p(k + 1, 1.2), at(0, 1.2, 0));
    }
  }
  {
    // The reservoir, held up by a grassed bank.
    const { ring: r, height, drop } = reservoir,
      c = [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length],
      out = (q, by, y) => {
        const d = Math.hypot(q[0] - c[0], q[1] - c[1]);
        return [c[0] + (q[0] - c[0]) * (1 + by / d), floor + y, c[1] + (q[1] - c[1]) * (1 + by / d)];
      };
    r.forEach((q, i) => {
      const p = r[(i + 1) % r.length];
      quad(works, out(q, 0, 0), out(p, 0, 0), out(p, 0, height), out(q, 0, height));
      quad(grass, out(q, 0, height), out(p, 0, height), out(p, 1.6, height), out(q, 1.6, height));
      quad(grass, out(q, 1.6, height), out(p, 1.6, height), out(p, 6.6, -0.1), out(q, 6.6, -0.1));
    });
    flatSurface(THREE, scene, [[r]], m.water, floor + height - drop);
  }
  {
    const at = frame(shaft.at, [1, 0], floor),
      sides = lite ? 8 : 16,
      p = (k, y, q) => at(Math.cos((k * 2 * Math.PI) / sides) * q, y, Math.sin((k * 2 * Math.PI) / sides) * q),
      [r0, r1, H] = [shaft.width / 2, shaft.width * 0.32, shaft.height];
    for (let k = 0; k < sides; k++) {
      quad(works, p(k, -0.4, r0), p(k + 1, -0.4, r0), p(k + 1, H, r1), p(k, H, r1));
      quad(brick, p(k, H, r1 + 0.18), p(k + 1, H, r1 + 0.18), p(k + 1, H + 0.7, r1 + 0.22), p(k, H + 0.7, r1 + 0.22));
      tri(kit.dark, p(k, H + 0.7, r1 + 0.22), p(k + 1, H + 0.7, r1 + 0.22), at(0, H + 0.68, 0));
    }
  }

  /* ---------- Post and wire fences ---------- */
  const rnd = createRandom(1888);
  for (const line of data.fences)
    for (let i = 1; i < line.length; i++) {
      const [ax, az, ay] = line[i - 1],
        [bx, bz, by] = line[i],
        n = Math.hypot(bx - ax, bz - az),
        count = Math.max(1, Math.round(n / (lite ? 6 : 3))),
        at = frame([ax, az], [bx - ax, bz - az]);
      for (let k = 0; k < count; k++) {
        const y = ay + ((by - ay) * k) / count;
        bar(timber, at((n * k) / count, y - 0.3), at((n * k) / count + (rnd() - 0.5) * 0.12, y + 1.2, (rnd() - 0.5) * 0.1), 0.07); // prettier-ignore
      }
      if (!lite) for (const h of [0.45, 0.8, 1.12]) bar(iron, at(0, ay + h), at(n, by + h), 0.012);
    }
  batch.build(THREE, scene, { name: `${name} — dock, barges and sewage works` });
  return { barges: data.barges.length + data.aground.length };
}
