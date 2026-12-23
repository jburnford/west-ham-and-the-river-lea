import { industrialFactory } from './industrial-factory.js';
import { withRegionalGround } from './silvertown-factories.js';
import { createTriangleBatcher } from './lib/geometry.js';

// Hipped hoods interpret crossed kiln outlines; their elevations are estimates.
export function walmsleyFactories(options) {
  const { THREE, scene, materials, data, box } = options;
  const counts = industrialFactory(options);
  const level = withRegionalGround(options.level, options.regionalGround);
  const batch = createTriangleBatcher();
  const roof = materials.roof.clone();
  roof.side = THREE.DoubleSide;
  const vents = [];
  const roofTanks = [];
  for (const building of data.buildings) {
    if (!building.roofTank) continue;
    const base = Math.max(...building.footprint.map(([x, z]) => level(x, z))) + 0.12 + building.height;
    for (let i = 0; i < building.footprint.length; i++) {
      const a = building.footprint[i],
        b = building.footprint[(i + 1) % building.footprint.length];
      const edge = new THREE.Group();
      edge.position.set((a[0] + b[0]) / 2, base, (a[1] + b[1]) / 2);
      edge.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      scene.add(edge);
      box(
        edge,
        0,
        0,
        0,
        Math.hypot(b[0] - a[0], b[1] - a[1]),
        building.roofTank.height,
        building.roofTank.wallThickness,
        materials.iron
      );
    }
    roofTanks.push({ id: building.id, contents: building.roofTank.contents, base, height: building.roofTank.height });
  }
  for (const building of data.buildings) {
    if (building.roof !== 'kiln-hood') continue;
    const floor = Math.max(...building.footprint.map(([x, z]) => level(x, z))) + 0.12;
    const bottom = floor + building.height;
    const top = bottom + building.hoodRise;
    const half = building.hoodWidth / 2;
    const angle = (building.rotation * Math.PI) / 180;
    const cap = building.footprint.map(([x, z]) => {
      const dx = x - building.x,
        dz = z - building.z;
      const distance = Math.hypot(dx, dz);
      return [building.x + (dx * half) / distance, top, building.z + (dz * half) / distance];
    });
    for (let i = 0; i < building.footprint.length; i++) {
      const a = building.footprint[i],
        b = building.footprint[(i + 1) % building.footprint.length];
      batch.quad(roof, [a[0], bottom, a[1]], [b[0], bottom, b[1]], cap[(i + 1) % cap.length], cap[i]);
    }
    const vent = new THREE.Group();
    vent.name = building.id + ' — estimated louvred kiln hood';
    vent.position.set(building.x, top, building.z);
    vent.rotation.y = -angle;
    scene.add(vent);
    box(vent, 0, 0, 0, building.hoodWidth, building.hoodHeight, building.hoodWidth, materials.dark);
    for (let y = 0.12; y < building.hoodHeight; y += 0.2)
      for (const side of [-1, 1]) {
        box(vent, 0, y, side * half, building.hoodWidth + 0.12, 0.07, 0.1, materials.wood);
        box(vent, side * half, y, 0, 0.1, 0.07, building.hoodWidth + 0.12, materials.wood);
      }
    box(vent, 0, building.hoodHeight, 0, building.hoodWidth + 0.3, 0.15, building.hoodWidth + 0.3, roof);
    vents.push({ id: building.id, eaves: bottom, top: top + building.hoodHeight });
  }
  batch.build(THREE, scene, { name: 'Interpreted kiln roof hoods' });
  return { ...counts, kilnHoods: vents, roofTanks };
}
