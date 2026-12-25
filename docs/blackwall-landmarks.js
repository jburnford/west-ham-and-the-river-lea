// Landmarks of the London bank drawn one by one: the East India Dock gate and walls, and the holders and tanks of the works.
// Positions: data/maps/lea-west-town-1893.txt. Forms: Survey of London, volumes 43-44; see scenes/lea-west-bank/SOURCES.md.
import { yardFittings } from './yard-fittings.js';

export function blackwallLandmarks({ THREE, scene, materials: m, data, kit, name }) {
  const { tint, batch, quad, frame, stone, slate, glass, dark, iron, bar } = kit,
    brick = tint(m.brick, '#8d7f69'),
    coping = tint(m.stone, '#a39c8a'),
    portland = tint(m.stone, '#b9b09a'),
    lead = tint(m.iron, '#75797a');
  yardFittings({ THREE, scene, materials: m, kit, name, data: { buildings: [], gasHolders: data.gasHolders, tanks: data.tanks } }); // prettier-ignore

  // The dock wall: brick, nearly 20 ft high, with a buttress every few yards.
  for (const { height, line } of data.dockWalls ?? [])
    for (let i = 1; i < line.length; i++) {
      const [ax, az, ay] = line[i - 1],
        [bx, bz, by] = line[i],
        n = Math.hypot(bx - ax, bz - az),
        at = frame([ax, az], [bx - ax, bz - az], (ay + by) / 2);
      at.block(brick, 0, n, -0.6, height, -0.3, 0.3);
      at.block(coping, 0, n, height, height + 0.18, -0.4, 0.4);
      at.block(brick, n / 2 - 0.4, n / 2 + 0.4, -0.6, height * 0.8, -0.65, 0.65);
    }

  // The gate of 1805-7: three arches, giant pilasters, a tall attic and a domed bell turret, nearly 70 ft in all.
  for (const {
    at: [x, z],
    heading,
    width,
    depth,
    y,
  } of data.gates ?? []) {
    const t = (heading * Math.PI) / 180,
      at = frame([x, z], [Math.cos(t), Math.sin(t)], y),
      w = width / 2,
      d = depth / 2,
      cornice = 10.2,
      attic = 14.2,
      ways = [
        [-6.4, 1.35, 3.4],
        [0, 2.3, 5.2],
        [6.4, 1.35, 3.4],
      ]; // middle, half width, spring of the arch
    // Piers between the arches, then the wall over them.
    const edges = [-w, ...ways.flatMap(([c, r]) => [c - r, c + r]), w];
    for (let k = 0; k < edges.length; k += 2) at.block(portland, edges[k], edges[k + 1], -0.5, cornice, -d, d);
    for (const [c, r, spring] of ways) {
      const sides = 10,
        p = (k) => [c - r * Math.cos((k * Math.PI) / sides), spring + r * Math.sin((k * Math.PI) / sides)];
      for (let k = 0; k < sides; k++) {
        const [a0, h0] = p(k),
          [a1, h1] = p(k + 1);
        quad(coping, at(a0, h0, -d), at(a1, h1, -d), at(a1, h1, d), at(a0, h0, d));
        for (const e of [-d, d]) quad(portland, at(a0, h0, e), at(a1, h1, e), at(a1, cornice, e), at(a0, cornice, e));
      }
      for (const e of [-d - 0.06, d + 0.06]) at.block(coping, c - 0.3, c + 0.3, spring + r - 0.1, spring + r + 0.8, Math.min(e, e * 0.98), Math.max(e, e * 0.98)); // prettier-ignore
    }
    for (const e of [-1, 1])
      for (const a of [-w + 0.6, -4.35, -3.1, 3.1, 4.35, w - 0.6]) at.block(portland, a - 0.42, a + 0.42, -0.4, cornice - 0.5, e > 0 ? d : -d - 0.35, e > 0 ? d + 0.35 : -d); // prettier-ignore
    at.block(coping, -w - 0.5, w + 0.5, cornice - 0.5, cornice, -d - 0.6, d + 0.6);
    at.block(portland, -w + 0.4, w - 0.4, cornice, attic - 1.6, -d + 0.3, d - 0.3);
    at.block(portland, -4.6, 4.6, attic - 1.6, attic, -d + 0.3, d - 0.3);
    at.block(coping, -4.9, 4.9, attic, attic + 0.35, -d, d);
    // Clock and bell turret under a metal dome.
    const ring = (r, h, k, n = 8) => at(r * Math.cos(((k + 0.5) / n) * 2 * Math.PI), h, r * Math.sin(((k + 0.5) / n) * 2 * Math.PI)); // prettier-ignore
    const drum = (mat, r0, h0, r1, h1) => { for (let k = 0; k < 8; k++) quad(mat, ring(r0, h0, k), ring(r0, h0, k + 1), ring(r1, h1, k + 1), ring(r1, h1, k)); }; // prettier-ignore
    drum(portland, 1.7, attic + 0.3, 1.7, attic + 2.3);
    for (const e of [-1, 1]) quad(glass, at(-0.55, attic + 0.8, e * 1.66), at(0.55, attic + 0.8, e * 1.66), at(0.55, attic + 1.9, e * 1.66), at(-0.55, attic + 1.9, e * 1.66)); // prettier-ignore
    drum(dark, 1.2, attic + 2.3, 1.2, attic + 4);
    for (let k = 0; k < 8; k++) bar(stone, ring(1.5, attic + 2.3, k), ring(1.5, attic + 4, k), 0.12);
    let last = [1.8, attic + 4];
    for (let k = 1; k <= 4; k++) {
      const a = (k / 4) * Math.PI * 0.49,
        next = [1.8 * Math.cos(a), attic + 4 + 1.7 * Math.sin(a)];
      drum(lead, ...last, ...next);
      last = next;
    }
    bar(iron, at(0, last[1], 0), at(0, last[1] + 1.4, 0), 0.05);
    // Lower wings to either side.
    for (const s of [-1, 1]) at.block(slate, s > 0 ? w - 0.2 : -w - 0.1, s > 0 ? w + 0.1 : -w + 0.2, cornice, cornice + 0.1, -d, d); // prettier-ignore
  }
}
