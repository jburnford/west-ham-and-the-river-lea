// The wharves between the entrance lock of the Royal Victoria Dock and Walmsley's: Odams' and Gibbs' manure works,
// Clyde Wharf and Farmer's at Hall's Wharf, from the insurance plan of May 1900. A separate layer built by
// scripts/build_victoria_wharves.py, applied after the Thames Ironworks. Sources: scenes/victoria-wharves/SOURCES.md.
import { factoryBuildings } from './factory-buildings.js';
import { wharfCranes } from './wharf-cranes.js';
import { yardKit } from './yard-layer.js';

export function victoriaWharves({ THREE, scene, data, materials: m, box, cylinder, beam }) {
  if (!data) return null;
  const kit = yardKit({ THREE, scene, materials: m, data, name: 'Victoria wharves' });
  const { tint, batch, quad, bar, frame, timber, plank, iron, slate, steel } = kit;
  kit.ground();
  const { ranges, chimneys } = factoryBuildings({ THREE, scene, materials: m, data, box, cylinder, beam });
  const boards = tint(m.wood, '#7d705d'),
    lead = tint(m.iron, '#8b9093'),
    coal = tint(m.dark, '#232321');

  // Iron tanks over the engine houses and the old refinery, as the plan notes.
  for (const b of data.buildings.filter((q) => q.tankRoof)) {
    const y = b.landscapeLift + b.baseHeight + b.height;
    b.footprint.forEach(([ax, az], i) => {
      const [bx, bz] = b.footprint[(i + 1) % b.footprint.length];
      quad(iron, [ax, y - 0.1, az], [bx, y - 0.1, bz], [bx, y + 1.5, bz], [ax, y + 1.5, az]);
      bar(iron, [ax, y + 1.5, az], [bx, y + 1.5, bz], 0.08);
    });
  }

  // Acid towers: tall boarded casings in a timber frame, with a small roof and a lead pipe down one side.
  for (const { x, z, side, height, ground, rotation } of data.towers) {
    const t = (rotation * Math.PI) / 180,
      at = frame([x, z], [Math.cos(t), Math.sin(t)], ground - 0.2),
      r = side / 2;
    at.block(boards, -r, r, 0, height, -r, r);
    for (const [a, d] of [[-r, -r], [r, -r], [r, r], [-r, r]]) bar(timber, at(a, 0, d), at(a, height, d), 0.16); // prettier-ignore
    for (let y = 4; y < height - 1; y += 4)
      for (const s of [-1, 1]) {
        bar(timber, at(-r, y, s * r), at(r, y, s * r), 0.12);
        bar(timber, at(s * r, y, -r), at(s * r, y, r), 0.12);
        bar(timber, at(-r, y, s * (r + 0.05)), at(r, Math.min(height, y + 4), s * (r + 0.05)), 0.07);
      }
    const o = r + 0.35,
      top = at(0, height + side * 0.42, 0),
      c = [[-o, -o], [o, -o], [o, o], [-o, o]].map(([a, d]) => at(a, height, d)); // prettier-ignore
    c.forEach((p, i) => batch.triangle(slate, p, c[(i + 1) % 4], top));
    bar(lead, at(r + 0.35, 1, 0), at(r + 0.35, height - 0.8, 0), 0.17);
    bar(lead, at(r + 0.35, height - 0.8, 0), at(0, height - 0.8, 0), 0.17);
  }

  // Raised timber tramways.
  for (const route of data.trestles)
    for (let i = 1; i < route.length; i++) {
      const [ax, az, ay] = route[i - 1],
        [bx, bz, by] = route[i],
        n = Math.hypot(bx - ax, bz - az),
        at = frame([ax, az], [bx - ax, bz - az]),
        deck = Math.max(ay, by) + 4.8;
      quad(plank, at(0, deck, -1.1), at(n, deck, -1.1), at(n, deck, 1.1), at(0, deck, 1.1));
      for (const d of [-1.1, 1.1]) {
        bar(timber, at(0, deck - 0.2, d), at(n, deck - 0.2, d), 0.16);
        bar(timber, at(0, deck + 1, d), at(n, deck + 1, d), 0.05);
      }
      for (const d of [-0.4, 0.4]) bar(steel, at(0, deck + 0.08, d), at(n, deck + 0.08, d), 0.05);
      for (let a = 0; a <= n; a += 4.6) {
        for (const d of [-1.1, 1.1]) bar(timber, at(a, Math.min(ay, by) - 0.4, d * 1.35), at(a, deck + 1, d), 0.14);
        bar(timber, at(a, Math.min(ay, by) + 0.4, -1.4), at(a, deck - 0.3, 1.1), 0.08);
      }
    }

  for (const { kind, x, z, ground, heading, size } of data.stacks) {
    const t = (heading * Math.PI) / 180,
      at = frame([x, z], [Math.cos(t), Math.sin(t)], ground),
      [l, w, h] = size;
    if (kind === 'coal') cylinder(scene, x, ground - 0.1, z, l * 0.12, l / 2, h, coal, 11);
    else if (kind === 'timber')
      for (let i = 0; i < 4; i++) at.block(plank, -l / 2 + (i % 2) * 0.6, l / 2, 0, h * (0.6 + 0.13 * i), (i - 2) * (w / 4), (i - 1.1) * (w / 4)); // prettier-ignore
    // Carboys and casks standing in rows.
    else
      for (let a = -l / 2; a < l / 2; a += 1.25)
        for (let d = -w / 2; d < w / 2; d += 1.25) {
          const [px, , pz] = at(a + ((d * 3) % 0.3), 0, d);
          cylinder(scene, px, ground, pz, 0.3, 0.36, h, timber, 7);
        }
  }
  kit.gangways();
  kit.rails();
  wharfCranes({
    THREE,
    scene,
    materials: m,
    data: { wharfCranes: { cranes: data.cranes, form: data.craneForm, deferred: [] } },
    level: (x, z) => data.cranes.find((c) => c.x === x && c.z === z).ground,
  });
  batch.build(THREE, scene, { name: 'Victoria wharves — quays, towers and fittings' });
  return { buildings: ranges, chimneys, towers: data.towers.length };
}
