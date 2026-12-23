import { silvertownFactories, withRegionalGround } from './silvertown-factories.js';
import { createTriangleBatcher } from './lib/geometry.js';

// Compartments, process labels, dimensions and routes are authored in the data.
// This adapter adds mapped railway sidings, loading decks and raised gangways.
export function industrialFactory({
  THREE,
  scene,
  materials,
  data,
  level: terrainLevel,
  regionalGround,
  box,
  cylinder,
  beam,
}) {
  const level = withRegionalGround(terrainLevel, regionalGround);
  const counts = silvertownFactories({
    THREE,
    scene,
    materials,
    data,
    level: terrainLevel,
    regionalGround,
    box,
    cylinder,
    beam,
  });
  const iron = materials.iron.clone();
  iron.color.set('#575d59');
  const deck = materials.wood.clone();
  deck.color.set('#8c8574');
  const batch = createTriangleBatcher();
  for (const platform of data.loadingPlatforms) {
    const top =
      platform.deckSceneY ?? Math.max(...platform.footprint.map(([x, z]) => level(x, z))) + platform.deckHeight;
    const shape = new THREE.Shape(platform.footprint.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, deck);
    mesh.position.y = top;
    mesh.name = platform.id;
    mesh.receiveShadow = mesh.castShadow = true;
    scene.add(mesh);
    for (let i = 0; i < platform.footprint.length; i++) {
      const a = platform.footprint[i],
        b = platform.footprint[(i + 1) % platform.footprint.length];
      batch.quad(deck, [a[0], top - 0.25, a[1]], [a[0], top, a[1]], [b[0], top, b[1]], [b[0], top - 0.25, b[1]]);
      const steps = platform.supportSpacing
        ? Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / platform.supportSpacing)
        : 1;
      for (let j = 0; j < steps; j++) {
        const x = a[0] + ((b[0] - a[0]) * j) / steps,
          z = a[1] + ((b[1] - a[1]) * j) / steps,
          ground = level(x, z);
        cylinder(scene, x, ground, z, 0.11, 0.11, top - ground, platform.supportMaterial === 'wood' ? deck : iron, 8);
      }
    }
  }
  for (const gallery of data.galleries) {
    const top = gallery.deckSceneY ?? Math.max(...gallery.route.map(([x, z]) => level(x, z))) + gallery.height;
    for (let i = 1; i < gallery.route.length; i++) {
      const a = gallery.route[i - 1],
        b = gallery.route[i],
        length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = -(b[1] - a[1]) / length,
        nz = (b[0] - a[0]) / length;
      const at = (t, side, y) => [a[0] + (b[0] - a[0]) * t + nx * side, y, a[1] + (b[1] - a[1]) * t + nz * side];
      const half = gallery.width / 2;
      batch.quad(deck, at(0, -half, top), at(1, -half, top), at(1, half, top), at(0, half, top));
      for (const side of [-half, half]) {
        beam(scene, at(0, side, top - 0.2), at(1, side, top - 0.2), 0.12, iron);
        beam(scene, at(0, side, top + 0.95), at(1, side, top + 0.95), 0.045, iron);
      }
      const steps = Math.ceil(length / 5);
      for (let j = 0; j <= steps; j++) {
        for (const side of [-half, half]) {
          const p = at(j / steps, side, top);
          cylinder(scene, p[0], level(p[0], p[2]), p[2], 0.07, 0.07, top - level(p[0], p[2]), iron, 8);
          cylinder(scene, p[0], top, p[2], 0.035, 0.035, 0.95, iron, 6);
        }
      }
    }
  }
  const railClearances = [];
  for (const railway of data.railways) {
    for (let i = 1; i < railway.route.length; i++) {
      const a = railway.route[i - 1],
        b = railway.route[i],
        length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = -(b[1] - a[1]) / length,
        nz = (b[0] - a[0]) / length;
      // Sample along each rail so long sidings follow the bank ground, too.
      const steps = Math.ceil(length / 1.5);
      const at = (t, side) => {
        const x = a[0] + (b[0] - a[0]) * t + nx * side,
          z = a[1] + (b[1] - a[1]) * t + nz * side;
        return [x, level(x, z) + 0.16, z];
      };
      for (let j = 0; j < steps; j++) {
        for (const side of [-railway.gauge / 2, railway.gauge / 2])
          beam(scene, at(j / steps, side), at((j + 1) / steps, side), 0.035, iron);
        beam(
          scene,
          at(j / steps, -1.15).map((v, k) => (k === 1 ? v - 0.065 : v)),
          at(j / steps, 1.15).map((v, k) => (k === 1 ? v - 0.065 : v)),
          0.1,
          deck
        );
      }
      railClearances.push({ id: railway.id, segmentLength: length });
    }
  }
  batch.build(THREE, scene, { name: data.sites[0].name + ' — loading decks and raised gangways' });
  return {
    ...counts,
    railways: data.railways.length,
    loadingPlatforms: data.loadingPlatforms.length,
    galleries: data.galleries.length,
    railSegments: railClearances.length,
    sheetJoinTrims: data.sheetJoinTrims,
  };
}
