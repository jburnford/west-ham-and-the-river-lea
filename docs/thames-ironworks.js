// The Thames Ironworks on both banks at the mouth of Bow Creek, as the insurance plan of May 1900 shows it.
// A separate layer built by scripts/build_thames_ironworks.py, applied after the Royal Docks. The Engineering Department,
// Mast House, ships and staging follow photographs: scenes/thames-ironworks/SOURCES.md.
import { retainTriangles } from './thames-barking.js';
import { factoryBuildings } from './factory-buildings.js';
import { roadMaterial } from './infrastructure.js';
import { wharfCranes } from './wharf-cranes.js';
import { createTriangleBatcher, flatSurface } from './lib/geometry.js';

export async function loadThamesIronworks(load) {
  const data = await load('./data/thames-ironworks.json');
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

export function applyThamesIronworks(data, works) {
  if (!data.mainLandscape || !data.royalDocks) return;
  const { background, thames, system, seam } = works.groundCuts,
    grids = data.mainLandscape.grids,
    river = data.riverSystem;
  grids.groundMesh = retainTriangles(grids.groundMesh, background, 9, background.edges);
  data.thamesBarking.indices = retainTriangles(data.thamesBarking.indices, thames, 3);
  data.thamesBarking.systemEdges = retainTriangles(data.thamesBarking.systemEdges, seam, 9, seam.edges);
  river.indices = retainTriangles(river.indices, system, 3);
  const removed = system.removedTriangles * 3;
  river.bankSections.materialGroups = river.bankSections.materialGroups.map((g, i) =>
    i === 0 ? { ...g, count: g.count - removed } : { ...g, start: g.start - removed }
  );
  river.triangles = river.indices.length / 3;
  river.regionalGround = works.replacementRegionalGround;
  data.riverNetwork.baseGround = works.replacementBaseGround;
  data.thamesBarking.regionalWaterGround = works.regionalWaterGround;
  data.thamesIronworks = works;
}

// The hull's half breadth, t from stern to bow and h from keel to deck, as a share of the half beam.
export function hullBreadth(t, h) {
  const plan =
    t < 0.28 ? 0.3 + 0.7 * (1 - (1 - t / 0.28) ** 2.2) : t > 0.68 ? Math.max(0, 1 - ((t - 0.68) / 0.32) ** 2.1) : 1;
  const fine = t < 0.3 ? 1 - t / 0.3 : t > 0.65 ? (t - 0.65) / 0.35 : 0;
  return plan * Math.max(0, h) ** (0.13 + 1.1 * fine);
}

export function thamesIronworks({ THREE, scene, data, level, materials: m, box, cylinder, beam, lite }) {
  if (!data) return null;
  const tint = (material, colour, side = THREE.DoubleSide) => {
    const c = material.clone();
    c.color.set(colour);
    c.side = side;
    return c;
  };
  /* ---------- Ground, water and walls ---------- */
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
          Uint8Array.from({ length: n }, (_, i) => (silt || positions[i * 3 + 1] < 1.7 ? 255 : 0)),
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
  const { yard, bed } = data.surfaces;
  // Trodden cinders and earth, not paving.
  const cinder = roadMaterial(THREE, m, 'cinder');
  cinder.color.set('#9b9a94');
  land(yard.positions, yard.indices, cinder, 'Thames Ironworks — yards');
  land(bed.positions, bed.indices, m.land, 'Thames Ironworks — mud and slips', 255);
  land(data.groundCuts.thames.edges, null, m.land, 'Thames Ironworks — Thames bank beside the yards', 0);
  land(data.groundCuts.system.edges, null, m.land, 'Thames Ironworks — creek bank beside the yards', 0);
  const tidal = new THREE.Group();
  tidal.position.y = data.tideLow;
  tidal.name = 'Thames Ironworks — tidal water at the quays';
  flatSurface(THREE, tidal, data.waterPolygons, m.tidalWater, 0);
  scene.add(tidal);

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
  for (const [ax, az, at, bx, bz, bt, foot, quay] of data.walls)
    quad(quay ? stone : brick, [ax, foot, az], [bx, foot, bz], [bx, bt + 0.12, bz], [ax, at + 0.12, az]);

  /* ---------- Dry docks ---------- */
  const ringStone = tint(m.stone, '#8f8b7d');
  for (const { rings, levels, caisson } of data.dryDocks) {
    rings.forEach((ring, k) => {
      const y = levels[k],
        below = levels[Math.min(k + 1, 4)];
      if (k < 4) {
        for (let i = 1; i < ring.length; i++) {
          const [ax, az] = ring[i - 1],
            [bx, bz] = ring[i];
          quad(ringStone, [ax, below, az], [bx, below, bz], [bx, y, bz], [ax, y, az]);
        }
        flatSurface(THREE, scene, [[ring, rings[k + 1]]], ringStone, below);
      } else flatSurface(THREE, scene, [[ring]], ringStone, y);
    });
    const [a, b] = caisson,
      at = frame(a, [b[0] - a[0], b[1] - a[1]]);
    at.block(iron, 0, Math.hypot(b[0] - a[0], b[1] - a[1]), levels[4] - 0.2, levels[0] - 0.1, -1.4, 1.4);
    for (const d of [-1.3, 1.3]) {
      const n = Math.hypot(b[0] - a[0], b[1] - a[1]);
      bar(iron, at(0, levels[0] + 1, d), at(n, levels[0] + 1, d), 0.04);
    }
  }

  /* ---------- Buildings from the plan ---------- */
  const { ranges, chimneys } = factoryBuildings({ THREE, scene, materials: m, data, box, cylinder, beam });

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

  /* ---------- The Engineering Department: its front, from The Engineer of 1895 ---------- */
  {
    const b = data.buildings.find((q) => q.name === 'Engineering Department'),
      base = b.landscapeLift + b.baseHeight,
      { west, east } = data.front,
      at = frame(west, [east[0] - west[0], east[1] - west[1]], base),
      length = Math.hypot(east[0] - west[0], east[1] - west[1]);
    const from = data.frontFrom,
      width = length - from,
      pitch = width / 15,
      middle = from + width / 2;
    // A round-headed opening with a pale keystone and springers.
    const arched = (a, y0, y1, w) => {
      const r = w / 2,
        spring = y1 - r * 0.45;
      quad(glass, at(a - r, y0, 0.06), at(a + r, y0, 0.06), at(a + r, spring, 0.06), at(a - r, spring, 0.06));
      const steps = 6;
      for (let i = 0; i < steps; i++) {
        const p = (j, grow) => {
          const t = Math.PI * (1 - j / steps);
          return at(a + Math.cos(t) * r * grow, spring + Math.sin(t) * r * 0.45 * grow, grow > 1 ? 0.12 : 0.06);
        };
        batch.triangle(glass, at(a, spring, 0.06), p(i, 1), p(i + 1, 1));
        quad(i === 0 || i === steps - 1 || i === 2 || i === 3 ? trim : darkRed, p(i, 1), p(i + 1, 1), p(i + 1, 1.3), p(i, 1.3)); // prettier-ignore
      }
      for (const u of [-0.17, 0.17]) at.block(iron, a + w * u - 0.03, a + w * u + 0.03, y0, spring, 0.05, 0.1);
      for (let y = y0 + 0.9; y < spring; y += 0.9) at.block(iron, a - r, a + r, y - 0.025, y + 0.025, 0.05, 0.1);
      at.block(trim, a - r - 0.15, a + r + 0.15, y0 - 0.22, y0, 0, 0.2);
    };
    for (let i = 0; i < 15; i++) {
      const a = from + (i + 0.5) * pitch;
      if (i !== 7) arched(a, 11.7, 14.3, 1.5);
      if (Math.abs(i - 7) > 1) arched(a, 1.5, 8, 2.1);
    }
    for (const y of [2.3, 3.6, 4.9, 6.2]) at.block(darkRed, from, length, y, y + 0.5, 0, 0.03);
    for (const [y, h, d] of [[0, 0.9, 0.12], [10.2, 0.3, 0.18], [15.7, 0.35, 0.32]]) at.block(trim, from, length, y, y + h, 0, d); // prettier-ignore
    // The parapet, stepped up in the middle to carry the name.
    at.block(red, from, length, 16.05, 16.6, -0.4, 0.1);
    at.block(trim, middle - 17, middle + 17, 16.6, 17.9, -0.4, 0.1);
    at.block(trim, middle - 9.5, middle + 9.5, 17.9, 19.2, -0.4, 0.1);
    const lettering = { ground: '#cfc9b8', ink: '#37332c', size: 0.8 };
    panel(
      sign(['THAMES IRON WORKS'], [18, 1.2], lettering),
      at,
      middle - 9,
      17.95,
      0.13,
      18,
      1.2,
      'Engineering Department — name'
    );
    panel(sign(['& SHIP BUILDING COMPANY LIMITED.'], [33, 1.25], lettering), at, middle - 16.5, 16.62, 0.13, 33, 1.25, 'Engineering Department — name'); // prettier-ignore
    // The gabled doorway with the royal arms above it.
    const w = 6.5,
      out = 2.5,
      face = (a, y) => at(middle + a, y, out);
    at.block(red, middle - w, middle - 2.2, 0, 8.4, 0, out);
    at.block(red, middle + 2.2, middle + w, 0, 8.4, 0, out);
    at.block(red, middle - 2.2, middle + 2.2, 5.9, 8.4, 0, out);
    quad(
      dark,
      at(middle - 2.2, 0, 0.4),
      at(middle + 2.2, 0, 0.4),
      at(middle + 2.2, 5.9, 0.4),
      at(middle - 2.2, 5.9, 0.4)
    );
    batch.triangle(red, face(-w, 8.4), face(w, 8.4), face(0, 11.2));
    quad(slate, at(middle - w, 8.4, out), at(middle, 11.2, out), at(middle, 11.2, 0), at(middle - w, 8.4, 0));
    quad(slate, at(middle + w, 8.4, out), at(middle, 11.2, out), at(middle, 11.2, 0), at(middle + w, 8.4, 0));
    for (const s of [-1, 1]) {
      bar(trim, at(middle + s * w, 8.5, out + 0.1), at(middle, 11.3, out + 0.1), 0.2);
      quad(glass, face(s * 4.4 - 0.7, 1.6).map((v) => v), face(s * 4.4 + 0.7, 1.6), face(s * 4.4 + 0.7, 5.6), face(s * 4.4 - 0.7, 5.6)); // prettier-ignore
      for (let k = 0; k < 5; k++) {
        const a = s * (0.5 + k * 1.15);
        batch.triangle(trim, at(middle + a - 0.45, 6.6, out + 0.06), at(middle + a + 0.45, 6.6, out + 0.06), at(middle + a, 8.6 - k * 0.28, out + 0.06)); // prettier-ignore
      }
    }
    at.block(trim, middle - 1.5, middle + 1.5, 11.6, 14.2, 0, 0.35);
    // Two towers, 100 ft high to the cresting.
    for (const { corners, ground } of data.towers) {
      const y0 = ground - 0.3,
        cx = corners.reduce((s, c) => s + c[0], 0) / 4,
        cz = corners.reduce((s, c) => s + c[1], 0) / 4;
      const p = (i, y, grow = 1) => {
        const [x, z] = corners[i % 4];
        return [cx + (x - cx) * grow, y0 + y, cz + (z - cz) * grow];
      };
      const band = (material, y, h, g0, g1 = g0) => {
        for (let i = 0; i < 4; i++) {
          quad(material, p(i, y, g0), p(i + 1, y, g0), p(i + 1, y + h, g1), p(i, y + h, g1));
          const inner = Math.min(0.9, g1 - 0.05);
          quad(material, p(i, y + h, g1), p(i + 1, y + h, g1), p(i + 1, y + h, inner), p(i, y + h, inner));
        }
      };
      band(red, 0, 23.3, 1);
      for (const y of [2.6, 4.4, 6.2]) band(darkRed, y, 0.5, 1.01);
      band(trim, 0, 0.9, 1.04);
      for (const y of [10.4, 16]) band(trim, y, 0.35, 1.05);
      band(trim, 22.8, 0.5, 1.09);
      band(slate, 23.3, 6.6, 1.15, 0.5);
      flatSurface(THREE, scene, [[[0, 1, 2, 3, 0].map((i) => [p(i, 0, 0.52)[0], p(i, 0, 0.52)[2]])]], iron, y0 + 29.92);
      band(iron, 29.9, 0.18, 0.55);
      for (let i = 0; i < 4; i++) {
        const [a, b2] = [corners[i], corners[(i + 1) % 4]],
          side = frame(a, [b2[0] - a[0], b2[1] - a[1]], y0),
          w2 = Math.hypot(b2[0] - a[0], b2[1] - a[1]) / 2,
          face2 = Math.sign((side(w2, 0, 1)[0] - cx) ** 2 + (side(w2, 0, 1)[2] - cz) ** 2 - w2 * w2) || 1;
        for (const s of [-0.75, 0.75]) {
          side.block(trim, w2 + s - 0.6, w2 + s + 0.6, 11.8, 14.4, 0, 0.08 * face2);
          quad(glass, side(w2 + s - 0.4, 12, 0.12 * face2), side(w2 + s + 0.4, 12, 0.12 * face2), side(w2 + s + 0.4, 14.2, 0.12 * face2), side(w2 + s - 0.4, 14.2, 0.12 * face2)); // prettier-ignore
        }
        for (let k = 0; k < 16; k++) {
          const q = (j, r) => side(w2 + Math.cos((j * Math.PI) / 8) * r, 19.3 + Math.sin((j * Math.PI) / 8) * r, 0.1 * face2); // prettier-ignore
          batch.triangle(glass, side(w2, 19.3, 0.1 * face2), q(k, 0.95), q(k + 1, 0.95));
          quad(k % 4 < 2 ? trim : darkRed, q(k, 0.95), q(k + 1, 0.95), q(k + 1, 1.35), q(k, 1.35));
        }
        // Lucarnes, and the iron cresting.
        const mid = (y, grow) => p(i, y, grow).map((v, k) => (v + p(i + 1, y, grow)[k]) / 2);
        bar(trim, mid(25, 1.02), mid(26.6, 1.02), 0.45);
        bar(iron, p(i, 30.9, 0.55), p(i + 1, 30.9, 0.55), 0.04);
        for (let k = 0; k < 5; k++) {
          const g = (y) => p(i, y, 0.55).map((v, j) => v + ((p(i + 1, y, 0.55)[j] - v) * k) / 5);
          bar(iron, g(30), g(31.1), 0.03);
        }
      }
      bar(timber, [cx, y0 + 29.8, cz], [cx, y0 + 38, cz], 0.09);
    }
  }

  /* ---------- The Mast House, from the photographs ---------- */
  {
    const b = data.mastHouse,
      f = b.footprint;
    // The two southern corners make the front.
    const [southWest, southEast] = [...f]
        .sort((p, q) => q[1] - p[1])
        .slice(0, 2)
        .sort((p, q) => p[0] - q[0]),
      front = Math.hypot(southEast[0] - southWest[0], southEast[1] - southWest[1]),
      depth = b.localBounds[1][0] - b.localBounds[0][0] - 0.4,
      at = frame(southWest, [southEast[0] - southWest[0], southEast[1] - southWest[1]], b.landscapeLift + b.baseHeight),
      boards = tint(m.wood, '#85796a'),
      eaves = b.height,
      rise = 3.4;
    const wall = (material, a0, d0, a1, d1, y0, y1) => quad(material, at(a0, y0, d0), at(a1, y0, d1), at(a1, y1, d1), at(a0, y1, d0)); // prettier-ignore
    const back = -depth;
    wall(boards, 2.8, 0, front, 0, -0.6, 4.2);
    wall(boards, 0, 0, front, 0, 4.2, eaves);
    wall(boards, front, 0, front, back, -0.6, eaves);
    wall(boards, front, back, 0, back, -0.6, eaves);
    wall(boards, 0, -9, 0, back, -0.6, 4.2);
    wall(boards, 0, 0, 0, back, 4.2, eaves);
    // The open corner where masts were brought in.
    wall(boards, 2.8, 0, 2.8, -9, -0.6, 4.2);
    wall(boards, 0, -9, 2.8, -9, -0.6, 4.2);
    quad(timber, at(0, 4.2, 0), at(2.8, 4.2, 0), at(2.8, 4.2, -9), at(0, 4.2, -9));
    for (const d of [-0.2, -3, -6, -9]) at.block(timber, 0.05, 0.4, -0.6, 4.2, d - 0.18, d + 0.18);
    // A hipped slate roof.
    const o = 0.45,
      ridge = [front / 2, eaves + rise],
      hip = front / 2;
    const e = (a, d) => at(a, eaves - 0.05, d),
      r0 = at(ridge[0], ridge[1], -hip),
      r1 = at(ridge[0], ridge[1], back + hip);
    batch.triangle(slate, e(-o, o), e(front + o, o), r0);
    batch.triangle(slate, e(front + o, back - o), e(-o, back - o), r1);
    quad(slate, e(front + o, o), e(front + o, back - o), r1, r0);
    quad(slate, e(-o, back - o), e(-o, o), r0, r1);
    // Windows with their top-hung shutters, two rows down the side.
    const opening = (a, y, d, w, h, along) => {
      const p = (u, v, out) => (along ? at(front + out, y + v, d + u) : at(a + u, y + v, out));
      quad(glass, p(-w / 2, 0, 0.06), p(w / 2, 0, 0.06), p(w / 2, h, 0.06), p(-w / 2, h, 0.06));
      quad(
        plank,
        p(-w / 2, h * 0.55, 0.08),
        p(w / 2, h * 0.55, 0.08),
        p(w / 2, h * 0.3, 0.75),
        p(-w / 2, h * 0.3, 0.75)
      );
      bar(plank, p(-w / 2, h, 0.08), p(w / 2, h, 0.08), 0.06);
    };
    for (let i = 0; i < 4; i++) opening(front * (0.17 + i * 0.23), 5.6, 0, 1.6, 1.3, false);
    for (let d = -2.6; d > back + 1; d -= 3) {
      opening(0, 5.2, d, 0.95, 1.5, true);
      opening(0, 1.4, d, 0.95, 1.5, true);
    }
    quad(
      dark,
      at(front * 0.62, -0.2, 0.05),
      at(front * 0.9, -0.2, 0.05),
      at(front * 0.9, 2.9, 0.05),
      at(front * 0.62, 2.9, 0.05)
    );
    quad(glass, at(front * 0.42, 1.1, 0.05), at(front * 0.54, 1.1, 0.05), at(front * 0.54, 2.7, 0.05), at(front * 0.42, 2.7, 0.05)); // prettier-ignore
    const white = { ground: '#7b7062', ink: '#efeadb', font: 'Arial', size: 0.86 };
    panel(
      sign(['THAMES IRON WORKS'], [front - 0.4, 1.05], white),
      at,
      0.2,
      7.15,
      0.07,
      front - 0.4,
      1.05,
      'Mast House — name'
    );
    panel(sign(['& SHIPBUILDING Co LIMITED', 'MAST HOUSE'], [front - 0.4, 1.7], white), at, 0.2, 3.75, 0.07, front - 0.4, 1.7, 'Mast House — name'); // prettier-ignore
    const side = frame(southEast, [at(front, 0, back)[0] - southEast[0], at(front, 0, back)[2] - southEast[1]], b.landscapeLift + b.baseHeight); // prettier-ignore
    panel(sign(['THAMES IRON WORKS SHIP BUILDING & ENGINEERING COMPANY'], [depth - 2, 0.95], white), side, 1, 7.2, 0.07, depth - 2, 0.95, 'Mast House — name'); // prettier-ignore
  }

  /* ---------- Battleships in frame, in their staging ---------- */
  const yardAt = (a, ship) => (a > 62 ? ship.yard : -1.6);
  for (const ship of data.ships) {
    const L = ship.length,
      half = ship.beam / 2,
      D = ship.depth,
      keel = (a) => ship.keelAtStern + a * ship.slope,
      at = frame(ship.stern, ship.way);
    const skin = (t, h, s) => at(t * L, keel(t * L) + h * D, s * half * hullBreadth(t, h));
    const stations = lite ? 22 : 40,
      plated = 0.74,
      strakes = [0, 0.03, 0.1, 0.22, 0.4, 0.58, plated];
    for (const s of [-1, 1])
      for (let i = 0; i < stations; i++) {
        const t0 = i / stations,
          t1 = (i + 1) / stations;
        for (let k = 1; k < strakes.length; k++) quad(plate, skin(t0, strakes[k - 1], s), skin(t1, strakes[k - 1], s), skin(t1, strakes[k], s), skin(t0, strakes[k], s)); // prettier-ignore
        // The armoured deck closes the plated hull; above it only the frames stand.
        quad(dark, at(t0 * L, keel(t0 * L) + plated * D - 0.6, 0), at(t1 * L, keel(t1 * L) + plated * D - 0.6, 0), skin(t1, plated - 0.045, s), skin(t0, plated - 0.045, s)); // prettier-ignore
      }
    // The stern is closed by its own plating.
    for (let k = 1; k < strakes.length; k++) quad(plate, skin(0, strakes[k - 1], -1), skin(0, strakes[k - 1], 1), skin(0, strakes[k], 1), skin(0, strakes[k], -1)); // prettier-ignore
    const ribs = lite ? 24 : 49;
    for (let i = 0; i <= ribs; i++) {
      const t = 0.01 + (0.97 * i) / ribs;
      for (const s of [-1, 1]) bar(steel, skin(t, plated - 0.03, s), skin(t, 1, s), 0.09);
      if (i % 2 === 0) bar(steel, skin(t, 0.985, -1), skin(t, 0.985, 1), 0.1);
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 20; i++) bar(steel, skin(0.01 + i * 0.0485, 1, s), skin(0.01 + (i + 1) * 0.0485, 1, s), 0.11);
    // Decking laid amidships and the two barbettes.
    for (let i = 0; i < 8; i++) {
      const a = L * (0.34 + i * 0.04);
      at.block(plank, a, a + L * 0.026, keel(a) + D * 0.99, keel(a) + D * 0.99 + 0.12, -half * 0.72, half * 0.72);
    }
    for (const t of [0.24, 0.74])
      for (let i = 0; i < 20; i++) {
        const a = t * L,
          p = (j, r, y) => at(a + Math.cos((j * Math.PI) / 10) * r, keel(a) + y, Math.sin((j * Math.PI) / 10) * r);
        quad(steel, p(i, 5.7, D * 0.7), p(i + 1, 5.7, D * 0.7), p(i + 1, 5.7, D + 1), p(i, 5.7, D + 1));
        quad(iron, p(i, 5.2, D * 0.7), p(i + 1, 5.2, D * 0.7), p(i + 1, 5.2, D + 1), p(i, 5.2, D + 1));
        quad(steel, p(i, 5.2, D + 1), p(i + 1, 5.2, D + 1), p(i + 1, 5.7, D + 1), p(i, 5.7, D + 1));
      }
    // Blocks under the keel.
    for (let a = 3; a < L - 6; a += lite ? 8 : 4) at.block(timber, a - 0.5, a + 0.5, Math.min(yardAt(a, ship), keel(a) - 0.4) - 0.6, keel(a) + 0.02, -1.1, 1.1); // prettier-ignore
    // Staging: two rows of poles on each side with plank stages between them.
    const step = lite ? 9.8 : 4.9;
    for (const s of [-1, 1]) {
      const reach = (a) => s * (half * Math.max(0.36, hullBreadth(Math.min(1, Math.max(0, a / L)), 1)) + 1.1);
      for (let a = -1; a < L + 1; a += step) {
        const foot = yardAt(a, ship) - 0.4,
          head = keel(a) + D + 1.6;
        bar(timber, at(a, foot, reach(a)), at(a, head, reach(a)), 0.12);
        bar(timber, at(a, foot, reach(a) + s * 1.9), at(a, head + ((a * 7) % 2), reach(a) + s * 1.9), 0.12);
        const b = Math.min(a + step, L + 1);
        for (let k = 0; k < 5; k++) {
          const y = (q) => keel(q) + D * (0.2 + k * 0.2);
          if (y(a) < foot + 2.2) continue;
          bar(timber, at(a, y(a) - 0.12, reach(a) - s * 0.3), at(a, y(a) - 0.12, reach(a) + s * 2.3), 0.08);
          if ((Math.round(a) * 3 + k * 5) % 11 !== 0) {
            quad(plank, at(a, y(a), reach(a) + s * 0.2), at(b, y(b), reach(b) + s * 0.2), at(b, y(b), reach(b) + s * 1.7), at(a, y(a), reach(a) + s * 1.7)); // prettier-ignore
            bar(plank, at(a, y(a) + 1, reach(a) + s * 1.9), at(b, y(b) + 1, reach(b) + s * 1.9), 0.05);
          }
        }
        if (Math.round(a / 4.9) % 3 === 0)
          bar(timber, at(a, foot, reach(a) + s * 1.9), at(b, keel(b) + D * 0.6, reach(b) + s * 1.9), 0.09);
      }
      // Pole derricks along both sides, their jibs over the deck.
      for (let i = 0; i < 5; i++) {
        const a = L * (0.12 + i * 0.19) + (s > 0 ? 5 : 0),
          d = reach(a) + s * 2.6,
          top = keel(a) + D + 9.5,
          heel = keel(a) + D + 1;
        bar(timber, at(a, yardAt(a, ship) - 0.4, d), at(a, top, d), 0.24);
        const tip = at(a + (i % 2 ? 6 : -5), heel + 7.4, d - s * 8);
        bar(timber, at(a, heel, d), tip, 0.14);
        bar(iron, at(a, top - 0.3, d), tip, 0.035);
        bar(iron, tip, [tip[0], tip[1] - 5.5, tip[2]], 0.03);
      }
    }
  }

  /* ---------- Slips, ramps, gangways and bridges ---------- */
  for (const [[ax, az, ay], [bx, bz]] of data.slips) {
    const at = frame([ax, az], [bx - ax, bz - az]),
      n = Math.hypot(bx - ax, bz - az);
    for (const d of [-1.7, 1.7]) bar(timber, at(0, ay + 0.35, d), at(n, -0.9, d), 0.28);
    for (let a = 2; a < n; a += 4) bar(timber, at(a, ay + 0.1 - ((ay + 1.1) * a) / n, -2.6), at(a, ay + 0.1 - ((ay + 1.1) * a) / n, 2.6), 0.2); // prettier-ignore
  }
  for (const [[ax, az, ay], [bx, bz]] of data.ramps) {
    const n = Math.hypot(bx - ax, bz - az),
      at = frame([ax, az], [bx - ax, bz - az], ay),
      y = (a) => 0.1 + (a / n) * 9.2;
    quad(plank, at(0, y(0), -1.2), at(n, y(n), -1.2), at(n, y(n), 1.2), at(0, y(0), 1.2));
    for (let a = 4; a <= n; a += 4.5) {
      for (const d of [-1.1, 1.1]) bar(timber, at(a, -0.3, d), at(a, y(a) + 1, d), 0.11);
      bar(timber, at(a, 0, -1.1), at(a, y(a), 1.1), 0.07);
    }
    for (const d of [-1.1, 1.1]) bar(plank, at(0, 1.1, d), at(n, y(n) + 1, d), 0.05);
  }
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
  for (const [[ax, az, ay], [bx, bz]] of data.footbridges) {
    const n = Math.hypot(bx - ax, bz - az),
      deck = 5.1,
      at = frame([ax, az], [bx - ax, bz - az]);
    quad(plank, at(0, deck, -0.9), at(n, deck, -0.9), at(n, deck, 0.9), at(0, deck, 0.9));
    for (const d of [-0.9, 0.9]) {
      bar(iron, at(0, deck - 0.15, d), at(n, deck - 0.15, d), 0.14);
      bar(iron, at(0, deck + 1.2, d), at(n, deck + 1.2, d), 0.07);
      const k = Math.max(3, Math.round(n / 1.4));
      for (let i = 0; i < k; i++) {
        bar(iron, at((n * i) / k, deck, d), at((n * (i + 1)) / k, deck + 1.2, d), 0.035);
        bar(iron, at((n * i) / k, deck + 1.2, d), at((n * (i + 1)) / k, deck, d), 0.035);
      }
    }
    for (const [a, low] of [
      [0, ay],
      [n, -0.2],
    ])
      for (const s of a ? [-1, 1] : [1]) {
        const run = (deck - low) * 1.35,
          p = (t, y, w) => at(a + w, y, s * (0.9 + t * run)),
          steps = Math.round((deck - low) / 0.36);
        for (let i = 0; i < steps; i++) {
          const y = deck - ((i + 1) * (deck - low)) / steps;
          quad(
            plank,
            p(i / steps, y, -0.8),
            p((i + 1) / steps, y, -0.8),
            p((i + 1) / steps, y, 0.8),
            p(i / steps, y, 0.8)
          );
        }
        for (const w of [-0.8, 0.8]) {
          bar(timber, p(0, deck - 0.1, w), p(1, low - 0.1, w), 0.12);
          bar(iron, p(0, deck + 1.1, w), p(1, low + 1.1, w), 0.04);
          bar(timber, p(0.05, low - 0.4, w), p(0.05, deck, w), 0.13);
        }
      }
  }

  /* ---------- Rails, stacks, sheers and the rest ---------- */
  for (const line of data.rails)
    for (let i = 1; i < line.length; i++) {
      const [ax, az, ay] = line[i - 1],
        [bx, bz, by] = line[i],
        n = Math.hypot(bx - ax, bz - az),
        at = frame([ax, az], [bx - ax, bz - az]);
      if (n < 0.1) continue;
      for (const d of [-0.76, 0.76]) quad(steel, at(0, ay + 0.09, d - 0.07), at(n, by + 0.09, d - 0.07), at(n, by + 0.09, d + 0.07), at(0, ay + 0.09, d + 0.07)); // prettier-ignore
    }
  for (const { kind, x, z, ground, heading, size } of data.stacks) {
    const t = (heading * Math.PI) / 180,
      at = frame([x, z], [Math.cos(t), Math.sin(t)], ground),
      [l, w, h] = size;
    if (kind === 'girders') {
      for (const d of [-w / 2, w / 2]) {
        for (const y of [0.4, h]) bar(steel, at(-l / 2, y, d), at(l / 2, y, d), 0.14);
        const k = Math.round(l / 3.4);
        for (let i = 0; i < k; i++) {
          const a = -l / 2 + (l * i) / k,
            b = -l / 2 + (l * (i + 1)) / k;
          bar(steel, at(a, i % 2 ? h : 0.4, d), at(b, i % 2 ? 0.4 : h, d), 0.08);
          bar(steel, at(a, 0.4, d), at(a, h, d), 0.07);
          if (d > 0) bar(steel, at(a, h, -d), at(a, h, d), 0.06);
        }
      }
      continue;
    }
    // Uneven tiers, so that a pile does not read as a building.
    const rows = Math.max(2, Math.round(w / 1.3)),
      material = kind === 'plates' ? steel : plank;
    for (let i = 0; i < rows; i++) {
      const d = -w / 2 + (w * i) / rows,
        high = h * (0.55 + 0.45 * Math.abs(Math.sin(i * 2.3 + x))),
        trimEnds = 1.4 * Math.abs(Math.sin(i * 4.1 + z));
      at.block(material, -l / 2 + trimEnds, l / 2 - trimEnds * 0.6, 0, high, d, d + (w / rows) * 0.93);
    }
  }
  for (const { feet, back, head } of data.sheers) {
    const top = [head[0], feet[0][2] + 31, head[1]];
    for (const [x, z, y] of [...feet, back]) bar(iron, [x, y, z], top, 0.36);
    bar(iron, [top[0], top[1], top[2]], [top[0], top[1] - 21, top[2]], 0.05);
    box(scene, top[0], top[1] - 22, top[2], 0.8, 1.3, 0.8, iron);
  }
  wharfCranes({
    THREE,
    scene,
    materials: m,
    data: { wharfCranes: { cranes: data.cranes, form: data.craneForm, deferred: [] } },
    level: (x, z) => data.cranes.find((c) => c.x === x && c.z === z).ground,
  });
  // The ferry stairs on each bank.
  {
    const { from, to, level: top } = data.ferry,
      at = frame(from, [to[0] - from[0], to[1] - from[1]]),
      n = Math.hypot(to[0] - from[0], to[1] - from[1]);
    for (const [a, way] of [[0, 1], [n, -1]])
      for (let i = 0; i < 14; i++) at.block(plank, a + way * i * 0.8, a + way * (i + 1) * 0.8, top - 0.6 - i * 0.36, top - 0.35 - i * 0.36, -1.5, 1.5); // prettier-ignore
  }
  // Orchard Place, the road down the peninsula.
  {
    const road = tint(m.plot, '#77736a'),
      route = [[421, 2425.2], [433, 2427.6], [480, 2438], [532, 2449.2], [560, 2455], [590, 2462]]; // prettier-ignore
    for (let i = 1; i < route.length; i++) {
      const [a, b] = [route[i - 1], route[i]],
        n = Math.hypot(b[0] - a[0], b[1] - a[1]),
        at = frame(a, [b[0] - a[0], b[1] - a[1]]),
        k = Math.ceil(n / 6);
      const on = (t, d) => {
        const [x, , z] = at(t, 0, d);
        return [x, level(x, z) + 0.12, z];
      };
      for (let j = 0; j < k; j++)
        for (const [d0, d1] of [[-2.7, 0], [0, 2.7]]) quad(road, on((n * j) / k, d0), on((n * (j + 1)) / k, d0), on((n * (j + 1)) / k, d1), on((n * j) / k, d1)); // prettier-ignore
    }
  }
  // Trinity House's experimental lighthouse, on the corner of the buoy store.
  {
    const { x, z, ground } = data.lighthouse;
    cylinder(scene, x, ground - 0.3, z, 2.6, 2.7, 11.5, brick, 8);
    cylinder(scene, x, ground + 11.2, z, 3, 3, 0.35, trim, 8);
    cylinder(scene, x, ground + 11.5, z, 1.7, 1.7, 2.6, glass, 12);
    cylinder(scene, x, ground + 14.1, z, 0.15, 2, 1.5, slate, 12);
  }
  batch.build(THREE, scene, { name: 'Thames Ironworks — yards, ships and staging' });
  return { buildings: ranges + 1, chimneys, ships: data.ships.map((s) => s.name) };
}
