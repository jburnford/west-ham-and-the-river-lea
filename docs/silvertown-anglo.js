import { industrialFactory } from './industrial-factory.js';
import { withRegionalGround } from './silvertown-factories.js';
import { createTriangleBatcher, flatSurface } from './lib/geometry.js';

// Source-specific plant forms are selected by record kind, never by site ID.
export function angloFactories(options) {
  const { THREE, scene, materials, data, cylinder, beam } = options;
  const level = withRegionalGround(options.level, options.regionalGround);
  const counts = industrialFactory(options);
  const wood = materials.wood.clone();
  wood.color.set('#8a806c');
  const towerMaterial = materials.dark.clone();
  towerMaterial.color.set('#655c51');
  towerMaterial.side = THREE.DoubleSide;
  const iron = materials.iron.clone();
  iron.color.set('#535c59');
  const batch = createTriangleBatcher();
  const floor = (ring) => Math.max(...ring.map(([x, z]) => level(x, z))) + 0.12;
  const towers = [];
  for (const tower of data.processTowers) {
    const base = floor(tower.footprint),
      top = base + tower.height;
    for (let i = 0; i < tower.footprint.length; i++) {
      const a = tower.footprint[i],
        b = tower.footprint[(i + 1) % tower.footprint.length];
      batch.quad(towerMaterial, [a[0], base, a[1]], [b[0], base, b[1]], [b[0], top, b[1]], [a[0], top, a[1]]);
      for (let y = base + 1; y < top; y += 3) beam(scene, [a[0], y, a[1]], [b[0], y, b[1]], 0.045, iron);
    }
    flatSurface(THREE, scene, [[tower.footprint]], iron, top);
    towers.push({ id: tower.id, height: tower.height, top, heightUnitStatus: tower.heightUnitStatus });
  }
  let dryingPosts = 0;
  for (const frame of data.dryingFrames) {
    const base = floor(frame.footprint),
      top = base + frame.height;
    const sides = [];
    for (let i = 0; i < frame.footprint.length; i++) {
      const a = frame.footprint[i],
        b = frame.footprint[(i + 1) % frame.footprint.length];
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / frame.postSpacing);
      const at = (t, y) => [a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t];
      for (let j = 0; j < steps; j++) {
        const p = at(j / steps, top);
        cylinder(scene, p[0], base, p[2], 0.13, 0.13, frame.height, wood, 8);
        dryingPosts++;
        if (j % 2 === 0) beam(scene, at(j / steps, base + 0.6), at((j + 1) / steps, top - 0.3), 0.07, wood);
      }
      for (let k = 1; k <= frame.rackLevels; k++)
        beam(
          scene,
          at(0, base + (k * frame.height) / frame.rackLevels),
          at(1, base + (k * frame.height) / frame.rackLevels),
          0.1,
          wood
        );
      sides.push([a, b]);
    }
    // Cross-bars carry bags; the mapped frame receives no opaque roof.
    const [a, b] = sides[0],
      [c, d] = sides[2];
    const steps = Math.ceil(Math.hypot(d[0] - a[0], d[1] - a[1]) / frame.postSpacing);
    for (let j = 0; j <= steps; j++)
      for (let k = 1; k <= frame.rackLevels; k++) {
        const t = j / steps,
          y = base + (k * frame.height) / frame.rackLevels;
        beam(
          scene,
          [a[0] + (d[0] - a[0]) * t, y, a[1] + (d[1] - a[1]) * t],
          [b[0] + (c[0] - b[0]) * t, y, b[1] + (c[1] - b[1]) * t],
          0.065,
          wood
        );
      }
  }
  let trestles = 0;
  for (const route of data.overheadRoutes) {
    const top = floor(route.route) + route.height;
    const support = route.material === 'wood' ? wood : iron;
    for (let i = 1; i < route.route.length; i++) {
      const a = route.route[i - 1],
        b = route.route[i],
        length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = -(b[1] - a[1]) / length,
        nz = (b[0] - a[0]) / length;
      const at = (t, s, y) => [a[0] + (b[0] - a[0]) * t + nx * s, y, a[1] + (b[1] - a[1]) * t + nz * s];
      for (const side of [-0.45, 0.45]) beam(scene, at(0, side, top), at(1, side, top), 0.045, iron);
      const steps = Math.ceil(length / route.supportSpacing);
      for (let j = 0; j <= steps; j++) {
        const t = j / steps,
          centre = at(t, 0, top),
          ground = level(centre[0], centre[2]);
        for (const side of [-0.7, 0.7]) beam(scene, at(t, side * 1.7, ground), at(t, side, top), 0.12, support);
        beam(scene, at(t, -1, top - 0.15), at(t, 1, top - 0.15), 0.13, support);
        beam(scene, at(t, -1.05, ground + 1.2), at(t, 0.7, top - 0.4), 0.065, support);
        trestles++;
      }
    }
  }
  let pierPiles = 0;
  const pierStates = [];
  for (const pier of data.unfinishedPiers) {
    const [a, b, c, d] = pier.footprint,
      top = pier.deckSceneY,
      bottom = pier.pileBottomSceneY;
    const length = Math.hypot(d[0] - a[0], d[1] - a[1]),
      steps = Math.ceil(length / pier.transverseSpacing);
    const left = (t, y) => [a[0] + (d[0] - a[0]) * t, y, a[1] + (d[1] - a[1]) * t];
    const right = (t, y) => [b[0] + (c[0] - b[0]) * t, y, b[1] + (c[1] - b[1]) * t];
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      for (const p of [left(t, top), right(t, top)]) {
        cylinder(scene, p[0], bottom, p[2], 0.18, 0.2, top - bottom, wood, 8);
        pierPiles++;
      }
      beam(scene, left(t, top - 0.2), right(t, top - 0.2), 0.17, wood);
      beam(scene, left(t, bottom + 1), right(t, top - 0.35), 0.1, wood);
      if (j < steps) {
        beam(scene, left(t, top - 0.2), left((j + 1) / steps, top - 0.2), 0.16, wood);
        beam(scene, right(t, top - 0.2), right((j + 1) / steps, top - 0.2), 0.16, wood);
      }
    }
    // A short estimated working deck leaves most of the unfinished pier open.
    const start = 1 - pier.partialDeckFraction;
    batch.quad(wood, left(start, top), right(start, top), right(1, top), left(1, top));
    pierStates.push({ id: pier.id, state: 'under-construction', partialDeckFraction: pier.partialDeckFraction });
  }
  batch.build(THREE, scene, { name: data.sites[0].name + ' — reconstructed acid towers and unfinished pier' });
  return {
    ...counts,
    processTowers: towers,
    dryingFrames: data.dryingFrames.length,
    dryingFrameHeights: data.dryingFrames.map((f) => f.height),
    dryingPosts,
    unroofedDryingFrames: true,
    overheadRoutes: data.overheadRoutes.length,
    trestles,
    pierPiles,
    unfinishedPiers: pierStates,
  };
}
