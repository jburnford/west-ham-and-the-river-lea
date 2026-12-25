// What the river yards share in the scene: loading, cutting the ground, quays, and simple shapes for their fittings.
// The data come from scripts/yard_layer.py. Used by thames-ironworks.js and victoria-wharves.js.
import { retainTriangles } from './thames-barking.js';
import { roadMaterial } from './infrastructure.js';
import { createTriangleBatcher, flatSurface } from './lib/geometry.js';

// In the order they are applied; each was cut from the ground the one before it leaves.
export const YARDS = [
  'thames-ironworks',
  'victoria-wharves',
  'silvertown-wharves',
  'thames-refinery',
  'silvertown-gasworks',
  'marsh-ditches',
  'lea-west',
];

export async function loadYard(load, name) {
  const data = await load(`./data/${name}.json`);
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
  ]);
  return data;
}

// Take a layer's envelope out of the ground drawn before it.
export function cutGround(data, { background, thames, system, seam, dockshore }) {
  const grids = data.mainLandscape.grids,
    river = data.riverSystem;
  grids.groundMesh = retainTriangles(grids.groundMesh, background, 9, background.edges);
  data.thamesBarking.indices = retainTriangles(data.thamesBarking.indices, thames, 3);
  data.thamesBarking.systemEdges = retainTriangles(data.thamesBarking.systemEdges, seam, 9, seam.edges);
  if (dockshore)
    data.royalDocks.thamesEdges = retainTriangles(data.royalDocks.thamesEdges, dockshore, 9, dockshore.edges);
  river.indices = retainTriangles(river.indices, system, 3);
  const copings = (system.removedCopings ?? 0) * 3,
    earth = system.removedTriangles * 3 - copings;
  river.bankSections.materialGroups = river.bankSections.materialGroups.map((g, i) =>
    i === 0 ? { ...g, count: g.count - earth } : { ...g, start: g.start - earth, count: g.count - copings }
  );
  river.triangles = river.indices.length / 3;
}

export function applyYards(data, yards) {
  if (!data.mainLandscape || !data.royalDocks) return;
  for (const yard of yards) {
    cutGround(data, yard.groundCuts);
    data.riverSystem.regionalGround = yard.replacementRegionalGround;
    data.riverNetwork.baseGround = yard.replacementBaseGround;
    data.thamesBarking.regionalWaterGround = yard.regionalWaterGround;
  }
  data.yards = Object.fromEntries(yards.map((yard, i) => [YARDS[i], yard]));
}

// The ground meshes of every yard, for looking up heights.
export const yardGround = (yards) =>
  Object.values(yards ?? {}).flatMap((yard) => [
    ...Object.values(yard.surfaces),
    { positions: yard.groundCuts.thames.edges },
    { positions: yard.groundCuts.system.edges },
  ]);

export function yardKit({ THREE, scene, materials: m, data, name }) {
  const tint = (material, colour, side = THREE.DoubleSide) => {
    const c = material.clone();
    c.color.set(colour);
    c.side = side;
    return c;
  };
  /* ---------- Ground, water and walls ---------- */
  // silt: 255 for mud, 0 for mud only below the tide line, null for none.
  function land(positions, indices, material, name, silt) {
    const g = new THREE.BufferGeometry(),
      n = positions.length / 3,
      uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) uv.set([positions[i * 3], positions[i * 3 + 2]], i * 2);
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (silt !== undefined) {
      g.setAttribute(
        'sediment',
        new THREE.BufferAttribute(
          Uint8Array.from({ length: n }, (_, i) => (silt === null ? 0 : silt || positions[i * 3 + 1] < 1.7 ? 255 : 0)),
          1,
          true
        )
      );
      g.setAttribute('landCover', new THREE.BufferAttribute(new Uint8Array(n * 2), 2, true));
    }
    // Always indexed: the page's batching keeps only plain attributes, and would lose which ground is mud.
    g.setIndex(new THREE.BufferAttribute(indices ?? Uint32Array.from({ length: n }, (_, i) => i), 1));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    mesh.userData.keepIndexed = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const batch = createTriangleBatcher();
  const stone = tint(m.stone, '#7c786b'),
    timber = tint(m.wood, '#6f6352'),
    plank = tint(m.wood, '#a2957d'),
    brick = tint(m.brick, '#84695a'),
    red = tint(m.brick, '#8d5f4e'),
    darkRed = tint(m.brick, '#6b4a3f'),
    trim = tint(m.stone, '#cfc9b8'),
    slate = tint(m.roof, '#6c6f72'),
    glass = tint(m.window, '#4b5654'),
    iron = tint(m.iron, '#454a49'),
    steel = tint(m.iron, '#75726b'),
    plate = tint(m.iron, '#6f4a3d'),
    dark = tint(m.dark, '#22221f');
  const quad = (material, a, b, c, d) => batch.quad(material, a, b, c, d);
  // A square bar between two points: cheaper than a round one, and there are thousands.
  function bar(material, a, b, r) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      flat = Math.hypot(d[0], d[2]),
      n = Math.hypot(flat, d[1]);
    if (n < 1e-6) return;
    const u = flat > 1e-3 ? [-d[2] / flat, 0, d[0] / flat] : [1, 0, 0],
      v = [(d[1] * u[2] - d[2] * u[1]) / n, (d[2] * u[0] - d[0] * u[2]) / n, (d[0] * u[1] - d[1] * u[0]) / n];
    const at = (p, i) => {
      const s = [r, r, -r, -r][i],
        t = [r, -r, -r, r][i];
      return p.map((q, k) => q + u[k] * s + v[k] * t);
    };
    for (let i = 0; i < 4; i++) quad(material, at(a, i), at(b, i), at(b, (i + 1) % 4), at(a, (i + 1) % 4));
  }
  // Points along a line on plan: a metres along it, y up, d metres to the right of the way it runs.
  function frame([x, z], [dx, dz], base = 0) {
    const n = Math.hypot(dx, dz),
      [ux, uz] = [dx / n, dz / n];
    const at = (a, y, d = 0) => [x + ux * a - uz * d, base + y, z + uz * a + ux * d];
    at.block = (material, a0, a1, y0, y1, d0, d1) => {
      const p = (i, j, k) => at(i ? a1 : a0, j ? y1 : y0, k ? d1 : d0);
      quad(material, p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1));
      quad(material, p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0));
      quad(material, p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0));
      quad(material, p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1));
      quad(material, p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0));
    };
    return at;
  }
  function ground() {
    const { yard, bed } = data.surfaces,
      { thames, system } = data.groundCuts;
    // Trodden cinders and earth, not paving.
    const cinder = roadMaterial(THREE, m, 'cinder');
    cinder.color.set('#9b9a94');
    land(yard.positions, yard.indices, cinder, `${name} — yards`);
    land(bed.positions, bed.indices, m.land, `${name} — mud and slips`, 255);
    if (thames.edges.length) land(thames.edges, null, m.land, `${name} — Thames bank beside the yards`, 0);
    if (system.edges.length) land(system.edges, null, m.land, `${name} — creek bank beside the yards`, 0);
    const tidal = new THREE.Group();
    tidal.position.y = data.tideLow;
    tidal.name = `${name} — tidal water at the quays`;
    flatSurface(THREE, tidal, data.waterPolygons, m.tidalWater, 0);
    scene.add(tidal);
    for (const [ax, az, at, bx, bz, bt, foot, quay] of data.walls)
      quad(quay ? stone : brick, [ax, foot, az], [bx, foot, bz], [bx, bt + 0.12, bz], [ax, at + 0.12, az]);
  }
  function rails() {
    for (const line of data.rails)
      for (let i = 1; i < line.length; i++) {
        const [ax, az, ay] = line[i - 1],
          [bx, bz, by] = line[i],
          n = Math.hypot(bx - ax, bz - az),
          at = frame([ax, az], [bx - ax, bz - az]);
        if (n < 0.1) continue;
        for (const d of [-0.76, 0.76]) quad(steel, at(0, ay + 0.09, d - 0.07), at(n, by + 0.09, d - 0.07), at(n, by + 0.09, d + 0.07), at(0, ay + 0.09, d + 0.07)); // prettier-ignore
      }
  }
  function gangways() {
    for (const { route, close } of data.gangways)
      for (let i = 1; i < route.length; i++) {
        const [ax, az, ay] = route[i - 1],
          [bx, bz, by] = route[i],
          n = Math.hypot(bx - ax, bz - az),
          at = frame([ax, az], [bx - ax, bz - az]),
          y = (a) => ay + ((by - ay) * a) / n + 0.1;
        quad(plank, at(0, y(0), -1.3), at(n, y(n), -1.3), at(n, y(n), 1.3), at(0, y(0), 1.3));
        for (const d of [-1.3, 1.3]) {
          quad(timber, at(0, y(0) - 0.35, d), at(n, y(n) - 0.35, d), at(n, y(n), d), at(0, y(0), d));
          bar(plank, at(0, y(0) + 1.05, d), at(n, y(n) + 1.05, d), 0.05);
          if (close) quad(timber, at(0, -2.9, d), at(n, -2.9, d), at(n, y(n), d), at(0, y(0), d));
        }
        for (let a = 0; a <= n; a += close ? 1.9 : 2.7)
          for (const d of [-1.35, 1.35]) bar(timber, at(a, -3, d), at(a, y(a) + 1.05, d), 0.15);
      }
  }
  // Painted names. The lettering is on a panel of its own, like the other signs in the scene.
  function sign(lines, [w, h], { ground, ink, font = 'Georgia', size = 0.62 }) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = Math.max(32, Math.round((1024 * h) / w));
    const c = canvas.getContext('2d'),
      row = canvas.height / lines.length;
    c.fillStyle = ground;
    c.fillRect(0, 0, 1024, canvas.height);
    c.fillStyle = ink;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    lines.forEach((text, i) => {
      c.font = `bold ${row * size}px ${font}`;
      const fit = Math.min(1, 980 / c.measureText(text).width);
      c.font = `bold ${row * size * fit}px ${font}`;
      c.fillText(text, 512, row * (i + 0.53));
    });
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshStandardMaterial({ map, roughness: 1, side: THREE.DoubleSide });
    material.userData.preserveUV = true;
    return material;
  }
  function panel(material, at, a, y, d, w, h, name) {
    const g = new THREE.BufferGeometry(),
      p = [at(a, y, d), at(a + w, y, d), at(a + w, y + h, d), at(a, y, d), at(a + w, y + h, d), at(a, y + h, d)];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    scene.add(mesh);
  }

  return {
    tint, land, batch, quad, bar, frame, ground, rails, gangways, sign, panel,
    stone, timber, plank, brick, red, darkRed, trim, slate, glass, iron, steel, plate, dark,
  }; // prettier-ignore
}
