// West Ham's football grounds: the Memorial Grounds of 1897 beside Manor Road, and the Boleyn Ground of 1904 with Boleyn
// Castle. Data: docs/data/football-grounds.json from scripts/build_football_grounds.py.
// What is known and what is guessed: scenes/football-grounds/SOURCES.md.
import { roadMaterial } from './infrastructure.js';
import { dirtMaterial, plainMesh } from './south-transport.js';
import { yardKit } from './yard-layer.js';

export async function loadFootballGrounds(load) {
  const data = await load('./data/football-grounds.json');
  await Promise.all(
    Object.values(data.surfaces).map(async (s) => {
      const [p, i] = await Promise.all([s.positionFile, s.indexFile].map((f) => load(`./data/${f}`, 'buffer')));
      s.positions = new Float32Array(p);
      s.indices = new Uint32Array(i);
    })
  );
  return data;
}

export function footballGrounds({ THREE, scene, data, materials: m, lite }) {
  if (!data) return null;
  const name = 'Football grounds',
    kit = yardKit({ THREE, scene, materials: m, data, name }),
    { tint, batch, quad, bar, frame, timber, plank, slate, iron, red, trim, glass, dark, brick } = kit,
    mesh = plainMesh(THREE, scene),
    tri = (material, a, b, c) => batch.triangle(material, a, b, c),
    { surfaces: s, boleyn, castle, memorial } = data;

  /* ---------- Turf, earth and track ---------- */
  const turf = m.ground.clone(),
    concrete = m.stone.clone(),
    cinder = roadMaterial(THREE, m, 'cinder'),
    white = new THREE.MeshLambertMaterial({ color: '#dcdccf' }),
    paling = tint(m.wood, '#7d725e'),
    pale = tint(m.wood, '#cfc8b4'),
    tin = tint(m.iron, '#8a8d88'),
    tudor = tint(m.brick, '#8f5b48');
  turf.color.set('#7b8763');
  concrete.color.set('#b9b5a8');
  concrete.side = THREE.DoubleSide;
  cinder.color.set('#7d766c');
  const lay = (key, material, title) => mesh(s[key].positions, material, `${name} — ${title}`, s[key].indices);
  lay('streets', dirtMaterial(THREE, m), 'Priory Road and Castle Street');
  lay('boleynEarth', dirtMaterial(THREE, m), 'trodden earth, the Boleyn Ground');
  lay('boleynGrass', turf, 'pitch, the Boleyn Ground');
  lay('boleynLines', white, 'lines, the Boleyn Ground');
  lay('memorialTrack', concrete, 'cycle track, the Memorial Grounds');
  lay('memorialBank', m.ground, 'bank of the cycle track');
  lay('memorialCinder', cinder, 'running track, the Memorial Grounds');
  lay('memorialGrass', turf, 'pitch, the Memorial Grounds');
  lay('memorialLines', white, 'lines, the Memorial Grounds');

  /* ---------- Fences, goals and stands ---------- */
  // Runs of [x, z, ground]: boards on posts, or an open paling where `gap` is set.
  function fence(points, high, material, { step = 2.5, gap = 0 } = {}) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]],
        n = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (n < 0.05) continue;
      const at = frame(a, [b[0] - a[0], b[1] - a[1]], 0),
        y = (t, h) => a[2] + ((b[2] - a[2]) * t) / n + h;
      if (gap && !lite)
        for (let t = 0; t < n - 0.02; t += gap) {
          const e = Math.min(t + gap * 0.6, n);
          quad(material, at(t, y(t, 0.05)), at(e, y(e, 0.05)), at(e, y(e, high)), at(t, y(t, high)));
        }
      else quad(material, at(0, y(0, -0.2)), at(n, y(n, -0.2)), at(n, y(n, high)), at(0, y(0, high)));
      if (!lite)
        for (let t = 0; t < n; t += step) bar(timber, at(t, y(t, -0.2), 0.08), at(t, y(t, high + 0.05), 0.08), 0.05);
    }
  }
  function goal([x, z, ground], out) {
    // Eight yards between the posts, eight feet high; `out` points away from the pitch.
    const at = frame([x, z], [-out[1], out[0]], ground + 0.15),
      w = 3.66,
      h = 2.44;
    for (const a of [-w, w]) {
      bar(white, at(a, 0), at(a, h), 0.06);
      const back = Math.sign(at(0, 0, 1)[0] - x || 1) === Math.sign(out[0] || 1) ? 1 : -1;
      bar(iron, at(a, h), at(a, 0, back * 1.8), 0.025);
    }
    bar(white, at(-w, h), at(w, h), 0.06);
  }
  // A covered stand along a line: open to the pitch on the side `face` (1 or -1 across the frame), steps or seats
  // rising to a boarded back, and a pent roof falling away behind.
  function stand({ at: [x, z, y], length, depth }, along, face, { rows, front, floor, material, roofed = true }) {
    const at = frame([x, z], along, y),
      h = length / 2,
      d = (v) => face * v; // 0 at the front, `depth` at the back
    const rise = (rows - 1) * 0.36,
      deep = depth / rows;
    if (front) quad(pale, at(-h, -0.2, d(0)), at(h, -0.2, d(0)), at(h, floor + 0.75, d(0)), at(-h, floor + 0.75, d(0)));
    for (let k = 0; k < rows; k++) {
      const level = floor + k * 0.36;
      quad(plank, at(-h, level, d(k * deep)), at(h, level, d(k * deep)), at(h, level, d((k + 1) * deep)), at(-h, level, d((k + 1) * deep))); // prettier-ignore
      quad(timber, at(-h, level - 0.36, d(k * deep)), at(h, level - 0.36, d(k * deep)), at(h, level, d(k * deep)), at(-h, level, d(k * deep))); // prettier-ignore
    }
    const top = floor + rise + 2.5,
      lip = top + 0.9;
    quad(material, at(-h, -0.3, d(depth)), at(h, -0.3, d(depth)), at(h, top, d(depth)), at(-h, top, d(depth)));
    for (const a of [-h, h]) {
      quad(
        material,
        at(a, -0.3, d(0)),
        at(a, -0.3, d(depth)),
        at(a, floor + rise + 0.9, d(depth)),
        at(a, floor + 0.9, d(0))
      );
      tri(material, at(a, floor + rise + 0.9, d(depth)), at(a, top, d(depth)), at(a, top + 0.2, d(depth * 0.55)));
    }
    if (!roofed) return at;
    quad(tin, at(-h - 0.3, lip, d(-0.7)), at(h + 0.3, lip, d(-0.7)), at(h + 0.3, top, d(depth + 0.2)), at(-h - 0.3, top, d(depth + 0.2))); // prettier-ignore
    quad(pale, at(-h - 0.3, lip - 0.32, d(-0.7)), at(h + 0.3, lip - 0.32, d(-0.7)), at(h + 0.3, lip + 0.04, d(-0.7)), at(-h - 0.3, lip + 0.04, d(-0.7))); // prettier-ignore
    const posts = Math.round(length / 5);
    for (let k = 0; k <= posts; k++) bar(timber, at(-h + (length * k) / posts, 0, d(0.15)), at(-h + (length * k) / posts, lip, d(0.15)), 0.08); // prettier-ignore
    return at;
  }

  {
    const { long, goals, outer, inner } = boleyn;
    fence(outer, 2.2, paling);
    fence(inner, 1.05, paling, { gap: 0.16 });
    goal(goals[0], [-long[0], -long[1]]);
    goal(goals[1], long);
    // The long low grandstand on the Green Street side: seats under a roof, on boards a little above the ground.
    stand(boleyn.stand, long, 1, { rows: 7, front: true, floor: 0.7, material: timber });
    // Hoardings along the front of the covered terrace that backs on Priory Road.
    stand(boleyn.terrace, long, -1, { rows: 6, front: false, floor: 0.3, material: timber });
    // The raised pavilion for the directors and the press.
    {
      const { at: [x, z, y], length, depth } = boleyn.pavilion, // prettier-ignore
        at = frame([x, z], long, y),
        h = length / 2;
      for (const a of [-h, 0, h]) for (const d of [0.1, depth]) bar(timber, at(a, -0.2, d), at(a, 2.6, d), 0.1);
      at.block(plank, -h, h, 2.5, 2.7, 0, depth);
      at.block(timber, -h, h, 2.7, 3.6, 0, 0.1);
      quad(glass, at(-h, 3.6, 0.05), at(h, 3.6, 0.05), at(h, 4.9, 0.05), at(-h, 4.9, 0.05));
      for (let a = -h; a <= h + 0.01; a += length / 5) bar(pale, at(a, 3.6, 0), at(a, 5, 0), 0.05);
      quad(timber, at(-h, 2.7, depth), at(h, 2.7, depth), at(h, 5, depth), at(-h, 5, depth));
      for (const a of [-h, h]) {
        quad(timber, at(a, 2.7, 0), at(a, 2.7, depth), at(a, 5, depth), at(a, 5, 0));
        tri(timber, at(a, 5, 0), at(a, 5, depth), at(a, 6.2, depth / 2));
      }
      for (const d of [-0.3, depth + 0.3]) quad(slate, at(-h - 0.3, 4.9, d), at(h + 0.3, 4.9, d), at(h + 0.3, 6.2, depth / 2), at(-h - 0.3, 6.2, depth / 2)); // prettier-ignore
      // Its steps go up behind.
      for (let k = 0; k < 9; k++) at.block(plank, -h + 0.3, -h + 1.3, k * 0.29, k * 0.29 + 0.08, depth + 2.6 - k * 0.29, depth + 2.95 - k * 0.29); // prettier-ignore
    }
    // The changing shed in the corner.
    {
      const { at: [x, z, y], length, depth } = boleyn.shed; // prettier-ignore
      hut(frame([x, z], long, y), length, depth, 2.7, timber);
    }
    const flag = frame([boleyn.stand.at[0], boleyn.stand.at[1]], long, boleyn.stand.at[2]);
    bar(pale, flag(0, 3, 7), flag(0, 11, 7), 0.06);
  }
  function hut(at, length, depth, high, wall) {
    const h = length / 2;
    at.block(wall, -h, h, -0.3, high, 0, depth);
    for (const d of [-0.3, depth + 0.3]) quad(slate, at(-h - 0.3, high - 0.1, d), at(h + 0.3, high - 0.1, d), at(h + 0.3, high + 1.5, depth / 2), at(-h - 0.3, high + 1.5, depth / 2)); // prettier-ignore
    for (const a of [-h, h]) tri(wall, at(a, high, 0), at(a, high, depth), at(a, high + 1.4, depth / 2));
    for (let a = -h + 1.5; a < h - 0.8; a += 2.6)
      quad(
        glass,
        at(a - 0.45, 1.1, -0.04),
        at(a + 0.45, 1.1, -0.04),
        at(a + 0.45, 2.1, -0.04),
        at(a - 0.45, 2.1, -0.04)
      );
    quad(dark, at(-0.45, 0, -0.05), at(0.45, 0, -0.05), at(0.45, 2.05, -0.05), at(-0.45, 2.05, -0.05));
  }

  /* ---------- The Memorial Grounds ---------- */
  {
    const { centre: [x, z], level, straight, rim, edge, pitch } = memorial; // prettier-ignore
    for (const side of [-1, 1]) goal([x, z + (side * pitch[0]) / 2, level - 0.12], [0, side]);
    // A rail at the head of the banking, and a low one between the track and the grass.
    const closed = (r) => [...r, r[0]];
    if (!lite) {
      const top = closed(rim);
      for (let i = 1; i < top.length; i++) {
        const [a, b] = [top[i - 1], top[i]];
        for (const h of [0.55, 1.05]) bar(pale, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.04);
        bar(pale, a.map((v, k) => (k === 1 ? v - 0.2 : v)), a.map((v, k) => (k === 1 ? v + 1.1 : v)), 0.05); // prettier-ignore
      }
      fence(closed(edge).map(([a, b]) => [x + (a - x) * 0.985, z + (b - z) * 0.99, level]), 0.7, pale, { gap: 0.22 }); // prettier-ignore
    }
    const st = memorial.stand;
    const at = stand({ ...st, at: [st.at[0], st.at[1], st.at[2]] }, [0, 1], 1, { rows: 8, front: true, floor: 0.6, material: timber }); // prettier-ignore
    // It stands behind the bank, on posts down to the marsh.
    for (let a = -st.length / 2; a <= st.length / 2 + 0.1; a += st.length / 10) for (const d of [2, st.depth]) bar(timber, at(a, st.foot - st.at[2], d), at(a, 0.4, d), 0.1); // prettier-ignore
    quad(timber, at(-st.length / 2, st.foot - st.at[2], st.depth), at(st.length / 2, st.foot - st.at[2], st.depth), at(st.length / 2, 0, st.depth), at(-st.length / 2, 0, st.depth)); // prettier-ignore
    bar(pale, [x, level, z + straight / 2 + memorial.radius - 2], [x, level + 12, z + straight / 2 + memorial.radius - 2], 0.07); // prettier-ignore
  }

  /* ---------- Boleyn Castle ---------- */
  const sash = (at, a, y, d, w = 0.95, h = 1.6) => {
    quad(trim, at(a - w / 2 - 0.1, y - 0.1, d * 0.6), at(a + w / 2 + 0.1, y - 0.1, d * 0.6), at(a + w / 2 + 0.1, y + h + 0.1, d * 0.6), at(a - w / 2 - 0.1, y + h + 0.1, d * 0.6)); // prettier-ignore
    quad(glass, at(a - w / 2, y, d), at(a + w / 2, y, d), at(a + w / 2, y + h, d), at(a - w / 2, y + h, d));
  };
  function walls({ ring, y, foot }, high, material, storeys, crenels) {
    const turn = ring.reduce((t, [ax, az], i) => {
        const [bx, bz] = ring[(i + 1) % ring.length];
        return t + ax * bz - bx * az;
      }, 0),
      out = turn > 0 ? -1 : 1; // which side of each wall is outdoors
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length],
        n = Math.hypot(b[0] - a[0], b[1] - a[1]),
        at = frame(a, [b[0] - a[0], b[1] - a[1]], y);
      quad(material, at(0, foot - y), at(n, foot - y), at(n, high), at(0, high));
      if (n > 2.2)
        for (let k = 0, count = Math.floor(n / 2.7) || 1; k < count; k++)
          for (let f = 0; f < storeys; f++) sash(at, ((k + 0.5) * n) / count, 1 + (f * high) / storeys, out * 0.08);
      if (crenels)
        for (let t = 0.2; t < n - 0.7; t += 1.6) at.block(material, t, t + 0.8, high, high + 0.7, -0.18, 0.18);
    });
  }
  {
    const h = castle.house,
      high = h.height;
    walls(h, high, tudor, 3, false);
    const shape = new THREE.Shape(h.ring.map(([x, z]) => new THREE.Vector2(x, -z))),
      g = new THREE.ShapeGeometry(shape),
      p = g.getAttribute('position'),
      index = g.getIndex(),
      v = (i) => [p.getX(index.getX(i)), h.y + high - 0.7, -p.getY(index.getX(i))];
    for (let i = 0; i < index.count; i += 3) tri(slate, v(i), v(i + 1), v(i + 2));
    g.dispose();
    const c = frame(h.ring[0], [h.ring[6][0] - h.ring[0][0], h.ring[6][1] - h.ring[0][1]], h.y);
    for (const a of [6, 17, 28]) {
      c.block(tudor, a, a + 2.2, high - 0.8, high + 2.4, 0.3, 1.2);
      if (!lite)
        for (const t of [0.4, 1.1, 1.8]) c.block(red, a + t - 0.13, a + t + 0.13, high + 2.4, high + 3, 0.6, 0.9);
    }
    for (const r of castle.ranges) {
      walls(r, r.height, r.name === 'chapel' ? tudor : brick, r.height > 5.5 && r.name !== 'chapel' ? 2 : 1, false);
      // A gabled roof along the longer side.
      const q = r.ring,
        side = (i) => Math.hypot(q[(i + 1) % 4][0] - q[i][0], q[(i + 1) % 4][1] - q[i][1]),
        o = side(0) >= side(1) ? q : [q[1], q[2], q[3], q[0]],
        mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
        [e, f] = [mid(o[0], o[3]), mid(o[1], o[2])],
        ridge = r.y + r.height + Math.min(side(0), side(1)) * (r.name === 'chapel' ? 0.55 : 0.33),
        eaves = r.y + r.height,
        to = ([x, z], y) => [x, y, z];
      quad(slate, to(o[0], eaves), to(o[1], eaves), to(f, ridge), to(e, ridge));
      quad(slate, to(o[3], eaves), to(o[2], eaves), to(f, ridge), to(e, ridge));
      tri(tudor, to(o[0], eaves), to(o[3], eaves), to(e, ridge));
      tri(tudor, to(o[1], eaves), to(o[2], eaves), to(f, ridge));
    }
    // Anne Boleyn's Tower: eight-sided, red brick, four storeys, with a stair turret standing above its battlements.
    const [tx, tz, ty] = castle.tower,
      drum = (cx, cz, r, top, storeys) => {
        const ring = Array.from({ length: 8 }, (_, k) => [cx + r * Math.cos(((k + 0.5) * Math.PI) / 4), cz + r * Math.sin(((k + 0.5) * Math.PI) / 4)]); // prettier-ignore
        walls({ ring, y: ty, foot: ty - 0.5 }, top, tudor, storeys, true);
        for (let k = 0; k < 8; k++) {
          const [a, b] = [ring[k], ring[(k + 1) % 8]];
          tri(slate, [a[0], ty + top - 0.05, a[1]], [b[0], ty + top - 0.05, b[1]], [cx, ty + top - 0.05, cz]);
          for (const y of [top - 0.25, top * 0.5]) quad(trim, [a[0], ty + y, a[1]], [b[0], ty + y, b[1]], [b[0], ty + y + 0.18, b[1]], [a[0], ty + y + 0.18, a[1]]); // prettier-ignore
        }
      };
    drum(tx, tz, 3.1, 14.2, 4);
    drum(tx + 2.6, tz + 1.9, 1.25, 17.2, 0);
    // The garden wall and the pond.
    const w = castle.wall;
    for (let i = 1; i < w.length; i++) {
      const [a, b] = [w[i - 1], w[i]];
      if (a[2] < -90 || b[2] < -90) continue;
      const at = frame(a, [b[0] - a[0], b[1] - a[1]], Math.min(a[2], b[2]));
      at.block(tudor, 0, Math.hypot(b[0] - a[0], b[1] - a[1]), -0.4, 2.3 + Math.abs(a[2] - b[2]), -0.17, 0.17);
    }
    const [a, b, c2, d] = castle.pond.map(([x, z]) => [x, castle.pondLevel, z]),
      water = new Float32Array([...a, ...c2, ...b, ...a, ...d, ...c2]);
    mesh(water, m.tidalWater, `${name} — pond at Boleyn Castle`);
  }
  batch.build(THREE, scene, { name: `${name} — stands, fences and Boleyn Castle` });
  return { grounds: 2, lap: memorial.lap };
}
