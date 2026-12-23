// May 1900 Goad compartments; estimated elevations and an interpreted c1880 frontage.
import { factoryBuildings } from './factory-buildings.js';
import { createTriangleBatcher } from './lib/geometry.js';

// The regional plane is drawn at -0.1 m but excluded from the triangle sampler
// (its huge triangles would fill the sampler's index). Respect its water holes.
export function withRegionalGround(level, polygons = []) {
  const inRing = (ring, x, z) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i],
        b = ring[j];
      if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  };
  return (x, z) => {
    const ground = level(x, z);
    return ground < -0.1 &&
      polygons.some(([outer, ...holes]) => inRing(outer, x, z) && !holes.some((hole) => inRing(hole, x, z)))
      ? -0.1
      : ground;
  };
}

// Large corner-only triangles cut through the quay slope. Split long edges
// and resolve height changes before sampling the actual ground at each vertex.
export function drapeYard(THREE, footprint, level, clearance) {
  const flat = new THREE.ShapeGeometry(new THREE.Shape(footprint.map(([x, z]) => new THREE.Vector2(x, -z))));
  flat.rotateX(-Math.PI / 2);
  const p = flat.attributes.position,
    indices = flat.index.array,
    vertices = [];
  let minimumClearance = Infinity;
  const height = ([x, z]) => level(x, z);
  const split = (a, b, c, depth = 0) => {
    const edges = [
      [a, b, c],
      [b, c, a],
      [c, a, b],
    ];
    edges.sort(
      (u, v) => Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) - Math.hypot(u[0][0] - u[1][0], u[0][1] - u[1][1])
    );
    const [u, v, w] = edges[0],
      mid = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
    const centre = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
    const heights = [height(a), height(b), height(c)];
    const error = Math.max(
      ...edges.map(([p, q]) => Math.abs(height([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]) - (height(p) + height(q)) / 2)),
      Math.abs(height(centre) - heights.reduce((s, h) => s + h, 0) / 3)
    );
    if (depth < 20 && (Math.hypot(u[0] - v[0], u[1] - v[1]) > 2 || error > 0.015)) {
      split(u, mid, w, depth + 1);
      split(mid, v, w, depth + 1);
      return;
    }
    // Bound the remaining interpolation error, including steep bank joins.
    const lift = Math.max(0, error - 0.015);
    for (let i = 0; i < 3; i++) vertices.push([a, b, c][i][0], heights[i] + clearance + lift, [a, b, c][i][1]);
    minimumClearance = Math.min(minimumClearance, clearance + lift - error);
  };
  for (let i = 0; i < indices.length; i += 3) {
    const at = (j) => [p.getX(indices[i + j]), p.getZ(indices[i + j])];
    split(at(0), at(1), at(2));
  }
  flat.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return { geometry, minimumClearance, triangles: vertices.length / 9 };
}

export function silvertownFactories({
  THREE,
  scene,
  materials: m,
  data,
  level: groundLevel,
  regionalGround,
  box,
  cylinder,
  beam,
}) {
  const level = withRegionalGround(groundLevel, regionalGround);
  const stone = m.stone.clone();
  stone.color.set('#aaa596');
  const glass = m.window.clone();
  glass.color.set('#505b58');
  glass.side = THREE.DoubleSide;
  const frame = m.iron.clone();
  frame.color.set('#494d49');
  const roof = m.iron.clone();
  roof.color.set('#777e79');
  roof.side = THREE.DoubleSide;
  const yard = m.plot.clone();
  yard.color.set('#a39c89');
  yard.side = THREE.DoubleSide;
  const brick = m.brick.clone();
  brick.color.set('#8c8270');
  // Shared floor for connected ranges, sampled from the ground actually drawn.
  // The plinth buries each wall foot; no large floating plane beneath the works.
  const floor = (points) => Math.max(...points.map(([x, z]) => level(x, z)));
  const buildings = data.buildings.map((b) => {
    const low = Math.min(...b.footprint.map(([x, z]) => level(x, z))) - 0.2;
    return { ...b, landscapeLift: low, baseHeight: floor(b.footprint) - low + 0.12 };
  });
  const structures = data.structures.map((s) => ({ ...s, landscapeLift: level(s.x, s.z) }));
  const counts = factoryBuildings({
    THREE,
    scene,
    materials: m,
    data: { ...data, buildings, structures },
    box,
    cylinder,
    beam,
  });
  const keepBox = (...args) => {
    const mesh = box(...args);
    mesh.userData.liteKeep = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  const yardSurfaces = [];
  const groundPatch = (record, material) => {
    const draped = drapeYard(
      THREE,
      record.footprint,
      level,
      record.surfaceClearance ?? (record.surface === 'cinder' ? 0.035 : 0.1)
    );
    const { geometry } = draped;
    yardSurfaces.push({ id: record.id, triangles: draped.triangles, minimumClearance: draped.minimumClearance });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = record.id;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  for (const record of data.yards) {
    const surface = yard.clone();
    if (record.surface === 'cinder') surface.color.set('#8b8779');
    groundPatch(record, surface);
  }
  for (const b of buildings) {
    if (!b.facade) continue;
    const [a, end] = b.facade.edge;
    const length = Math.hypot(end[0] - a[0], end[1] - a[1]);
    const angle = Math.atan2(end[1] - a[1], end[0] - a[0]);
    const group = new THREE.Group();
    group.name = 'Knight arched frontage — interpreted from c1880 engraving';
    group.position.set(a[0], b.landscapeLift + b.baseHeight, a[1]);
    group.rotation.y = -angle;
    scene.add(group);
    const pitch = length / b.facade.bays;
    const radius = Math.min(1.45, pitch * 0.3);
    const sill = 1.15,
      spring = 8.9;
    for (let bay = 0; bay < b.facade.bays; bay++) {
      const x = (bay + 0.5) * pitch;
      const opening = new THREE.Shape();
      opening.moveTo(x - radius, sill);
      opening.lineTo(x + radius, sill);
      opening.lineTo(x + radius, spring);
      opening.absarc(x, spring, radius, 0, Math.PI, false);
      opening.lineTo(x - radius, sill);
      const window = new THREE.Mesh(new THREE.ShapeGeometry(opening, 16), glass);
      window.position.z = 0.08;
      group.add(window);
      for (const side of [-1, 1])
        keepBox(group, x + side * (radius + 0.1), sill - 0.15, 0.13, 0.2, spring - sill + 0.15, 0.25, stone);
      for (const y of [4.1, 7.2, spring]) {
        keepBox(group, x, y, 0.16, radius * 2, 0.1, 0.13, frame);
        if (y < spring) keepBox(group, x, y - 0.3, 0.14, radius * 2 + 0.3, 0.22, 0.23, stone);
      }
      for (const dx of [-radius / 2, 0, radius / 2])
        keepBox(group, x + dx, sill, 0.17, 0.055, spring - sill, 0.08, frame);
      // Flat voussoirs preserve the arched silhouette at both quality settings.
      const local = createTriangleBatcher();
      for (let j = 0; j < 18; j++) {
        const at = (r, t) => [x + r * Math.cos(t), spring + r * Math.sin(t), 0.2];
        const t0 = (j * Math.PI) / 18,
          t1 = ((j + 1) * Math.PI) / 18;
        local.quad(stone, at(radius, t0), at(radius + 0.25, t0), at(radius + 0.25, t1), at(radius, t1));
      }
      local.build(THREE, group, { name: 'Knight window arch' });
      keepBox(group, x, sill - 0.18, 0.2, radius * 2 + 0.5, 0.18, 0.5, stone);
    }
    for (let bay = 0; bay <= b.facade.bays; bay++) {
      const x = bay * pitch;
      keepBox(group, x, 0.05, 0.21, 0.72, 11.05, 0.48, brick);
      keepBox(group, x, 0.05, 0.34, 0.94, 0.6, 0.72, stone);
      keepBox(group, x, 10.85, 0.34, 0.97, 0.45, 0.65, stone);
    }
    for (const [y, h, depth] of [
      [11.3, 0.22, 0.54],
      [11.65, 0.35, 0.75],
      [12.12, 0.22, 0.9],
    ])
      keepBox(group, length / 2, y, depth / 2, length + 1, h, depth, stone);
    keepBox(group, length / 2, 12.5, 0.15, length - 1, 1.2, 0.4, stone);
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.scale(0.5, 0.5);
    ctx.fillStyle = '#b6b19e';
    ctx.fillRect(0, 0, 2048, 128);
    ctx.fillStyle = '#32352f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = b.facade.sign;
    ctx.font = 'bold 76px Georgia';
    const size = Math.min(76, (76 * 1940) / ctx.measureText(text).width);
    ctx.font = `bold ${size}px Georgia`;
    ctx.fillText(text, 1024, 66);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const signMaterial = new THREE.MeshStandardMaterial({ map: texture, roughness: 1, side: THREE.DoubleSide });
    signMaterial.userData.preserveUV = true;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(length - 1.2, 1.05), signMaterial);
    sign.position.set(length / 2, 13.1, 0.365);
    group.add(sign);
    counts.archWindows = b.facade.bays;
  }
  for (const canopy of data.canopies) {
    const base = floor(canopy.footprint),
      y = base + canopy.height;
    const shape = new THREE.Shape(canopy.footprint.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, roof);
    mesh.position.y = y;
    mesh.name = canopy.id + ' — open sides';
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    for (let i = 0; i < canopy.footprint.length; i++) {
      const a = canopy.footprint[i],
        b = canopy.footprint[(i + 1) % canopy.footprint.length];
      beam(scene, [a[0], y, a[1]], [b[0], y, b[1]], 0.09, frame);
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7));
      for (let j = 0; j < steps; j++) {
        const x = a[0] + ((b[0] - a[0]) * j) / steps,
          z = a[1] + ((b[1] - a[1]) * j) / steps;
        const ground = level(x, z);
        cylinder(scene, x, ground, z, 0.09, 0.09, y - ground, frame, 8);
      }
    }
  }
  for (const record of data.unfinished) {
    const earth = m.land.clone();
    earth.color.set('#716b55');
    earth.side = THREE.DoubleSide;
    groundPatch(record, earth);
    const base = floor(record.footprint);
    // Only low unfinished edges; no completed building over the May 1900 pits.
    for (let i = 0; i < record.footprint.length; i++) {
      const a = record.footprint[i],
        b = record.footprint[(i + 1) % record.footprint.length];
      beam(scene, [a[0], base + 0.18, a[1]], [b[0], base + 0.18, b[1]], 0.15, brick);
    }
  }
  const tankMetal = frame.clone();
  tankMetal.side = THREE.DoubleSide;
  const tankWater = glass.clone();
  tankWater.color.set('#596b65');
  for (const tank of data.outdoorTanks) {
    const base = floor(tank.footprint) + 0.1,
      top = base + tank.height;
    const batch = createTriangleBatcher();
    for (let i = 0; i < tank.footprint.length; i++) {
      const a = tank.footprint[i],
        b = tank.footprint[(i + 1) % tank.footprint.length];
      batch.quad(tankMetal, [a[0], base, a[1]], [b[0], base, b[1]], [b[0], top, b[1]], [a[0], top, a[1]]);
      beam(scene, [a[0], top, a[1]], [b[0], top, b[1]], 0.07, frame);
    }
    batch.build(THREE, scene, { name: tank.id + ' — estimated open metal tank' });
    const shape = new THREE.Shape(tank.footprint.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    const surface = new THREE.Mesh(geometry, tank.contents === 'water' ? tankWater : m.dark);
    // Unspecified contents stay unfilled; only explicitly named water tanks
    // receive a water surface. These surfaces do not follow the river tide.
    surface.position.y = tank.contents === 'water' ? top - 0.2 : base + 0.04;
    scene.add(surface);
  }
  for (const tramway of data.tramways) {
    for (let i = 1; i < tramway.route.length; i++) {
      const a = tramway.route[i - 1],
        b = tramway.route[i];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
        nx = -(b[1] - a[1]) / length,
        nz = (b[0] - a[0]) / length;
      const at = (t, side) => {
        const x = a[0] + (b[0] - a[0]) * t + nx * side,
          z = a[1] + (b[1] - a[1]) * t + nz * side;
        return [x, level(x, z) + tramway.height, z];
      };
      for (const side of [-0.55, 0.55]) beam(scene, at(0, side), at(1, side), 0.065, frame);
      const steps = Math.ceil(length / 5.5);
      for (let j = 0; j <= steps; j++) {
        const t = j / steps,
          p = at(t, 0),
          left = at(t, -0.75),
          right = at(t, 0.75);
        beam(scene, left, right, 0.065, frame);
        for (const side of [-0.65, 0.65]) {
          const top = at(t, side),
            ground = level(top[0], top[2]);
          cylinder(scene, top[0], ground, top[2], 0.065, 0.065, top[1] - ground, frame, 6);
        }
        if (j < steps) beam(scene, [left[0], p[1] - 0.45, left[2]], at((j + 1) / steps, 0.75), 0.035, frame);
      }
    }
  }
  // Resin barrels and empties are named on the plan; quantities are estimates.
  // Human-scale staves and hoops, with no giant decorative cargo or figures.
  for (const cluster of data.barrelGroups)
    for (let row = 0; row < cluster.rows; row++)
      for (let col = 0; col < cluster.columns; col++) {
        const x = cluster.position[0] + col * 0.82,
          z = cluster.position[1] + row * 0.82;
        const y = level(x, z) + 0.09;
        cylinder(scene, x, y, z, 0.29, 0.29, 0.88, m.wood, 12);
        for (const h of [0.14, 0.66]) cylinder(scene, x, y + h, z, 0.31, 0.31, 0.05, frame, 12);
      }
  return {
    ...counts,
    canopies: data.canopies.length,
    unfinishedPits: data.unfinished.length,
    elevatedTramways: data.tramways.length,
    outdoorTanks: data.outdoorTanks.length,
    labelledWaterTanks: data.outdoorTanks.filter((t) => t.contents === 'water').length,
    yardSurfaces,
    barrels: data.barrelGroups.reduce((sum, g) => sum + g.rows * g.columns, 0),
    footprintSource: data.provenance.planSourceUrl,
    facadeInterpretation: true,
    buildingBases: buildings.map((b) => ({
      id: b.id,
      ground: b.landscapeLift,
      eaves: b.landscapeLift + b.baseHeight + b.height,
    })),
    views: data.views.map((v) => v.id),
  };
}
