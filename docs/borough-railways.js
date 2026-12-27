// The railways through Plaistow, Upton Park and Forest Gate, the ground they are cut into, and every main line
// carried on past the edge of the borough. Built by scripts/build_borough_railways.py from the OS five-foot plan.
import { roadMaterial } from './infrastructure.js';
import { dirtMaterial, plainMesh, railMeshes } from './south-transport.js';

export async function loadBoroughRailways(load) {
  const data = await load('./data/borough-railways.json');
  const buffer = async (file, Type) => new Type(await load(`./data/${file}`, 'buffer'));
  await Promise.all([
    ...Object.values(data.surfaces).map(async (s) => {
      [s.positions, s.indices] = await Promise.all([
        buffer(s.positionFile, Float32Array),
        buffer(s.indexFile, Uint32Array),
      ]);
    }),
    ...['rails', 'sleepers'].map(async (k) => {
      data[`${k}Data`] = await buffer(`borough-railways.${k}.f32`, Float32Array);
    }),
  ]);
  return data;
}

// The flat plain gives way to the shaped ground, and the sewer's bank opens over the Tilbury line.
export function applyBoroughRailways(data) {
  const { boroughRailways: r } = data;
  if (!r || !data.yards) return;
  data.riverNetwork.baseGround = r.replacementBaseGround;
  data.riverSystem.regionalGround = r.replacementRegionalGround;
  for (const [name, rows] of Object.entries(r.raised))
    raiseBed(
      data.infrastructure.railways.find((q) => q.name === name),
      rows
    );
  // Where the works at Stratford have taken a line over, the older drawing of it stops (stratford-works.js).
  for (const [name, gone] of Object.entries(r.replaced)) {
    const railway = data.infrastructure.railways.find((q) => q.name === name);
    let from = 0;
    railway.pieces = [];
    for (const [a, b] of [...gone, [railway.length, railway.length]]) {
      if (a - from > 5) railway.pieces.push([from, a]);
      from = b;
    }
  }
  const drop = new Set(r.sewer.drop);
  data.infrastructure.sewerBanks = [...data.infrastructure.sewerBanks.filter((_, i) => !drop.has(i)), ...r.sewer.add];
  // Its crest, line and railings follow the plan too (on_the_plan, scripts/build_borough_railways.py).
  data.infrastructure.sewerCrestTriangles = r.sewer.crest;
  data.infrastructure.sewerRailEdges = r.sewer.railEdges;
  data.neighbourhood.sewer.route = r.sewer.route;
}

// Lift a stretch of an older line, bed, bank and bridge decks together, where the ground was drawn over it.
export function raiseBed(railway, rows) {
  const key = railway.stations ? 'stations' : 'levelStations',
    s = railway.stations ? 5 : 3,
    lift = (d) => {
      const i = rows.findIndex((q) => q[0] >= d);
      if (i < 1) return 0;
      const [a, b] = [rows[i - 1], rows[i]];
      return b[0] - a[0] > 3.1 ? 0 : a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0]);
    },
    old = railway[key],
    fine = [];
  // Stations far apart get others between them, so that the bed can rise and fall.
  old.forEach((q, i) => {
    if (i) {
      const p = old[i - 1],
        n = Math.ceil((q[s] - p[s]) / 9);
      for (let k = 1; k < n; k++) fine.push(p.map((v, j) => v + ((q[j] - v) * k) / n));
    }
    fine.push(q);
  });
  const nearest = (x, z) => {
      let best = [Infinity];
      for (let i = 1; i < fine.length; i++) {
        const [a, b] = [fine[i - 1], fine[i]],
          [dx, dz] = [b[0] - a[0], b[1] - a[1]],
          t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))),
          d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
        if (d < best[0]) best = [d, a[s] + (b[s] - a[s]) * t, a[2] + (b[2] - a[2]) * t];
      }
      return best;
    },
    moved = ([x, y, z]) => {
      const [, d, f] = nearest(x, z),
        up = lift(d);
      return up ? [x, y + up * Math.max(0, Math.min(1, (y + 0.1) / (f + 0.1))), z] : [x, y, z];
    };
  railway.embankment = railway.embankment.map((t) => t.map(moved));
  if (railway.retainingEdges) railway.retainingEdges = railway.retainingEdges.map((e) => e.map(moved));
  railway[key] = (railway.stations ? old : fine).map((q) => q.map((v, j) => (j === 2 ? v + lift(q[s]) : v)));
}

export function boroughRailways({ THREE, scene, data, materials: m, sewerTop, joined = new Set(), parapets = {} }) {
  if (!data) return null;
  const mesh = plainMesh(THREE, scene),
    tint = (material, colour) => {
      const c = material.clone();
      c.color.set(colour);
      c.side = THREE.DoubleSide;
      return c;
    };
  const { ground, banks, ballast } = data.surfaces;
  const land = (s, material, name) => {
    const g = new THREE.BufferGeometry(),
      uv = new Float32Array((s.positions.length / 3) * 2);
    for (let i = 0; i < uv.length / 2; i++) uv.set([s.positions[i * 3], s.positions[i * 3 + 2]], i * 2);
    g.setAttribute('position', new THREE.BufferAttribute(s.positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(s.indices, 1));
    g.computeVertexNormals();
    const o = new THREE.Mesh(g, material);
    o.name = name;
    o.receiveShadow = true;
    scene.add(o);
  };
  const cut = ground.indices.length - ground.steep * 3,
    slope = m.ground.clone();
  slope.color.set('#8b8a6c');
  land({ ...ground, indices: ground.indices.slice(0, cut) }, m.land, 'Ground east of Stratford and west of Bow');
  mesh(ground.positions.slice(), slope, 'Main lines — sides of cuttings and banks', ground.indices.slice(cut));
  land(banks, m.land, 'Main lines — banks');
  const cinder = roadMaterial(THREE, m, 'cinder');
  cinder.color.set('#8d877b');
  cinder.userData.track = 'bed';
  mesh(ballast.positions, cinder, 'Main lines — ballast', ballast.indices);
  railMeshes(THREE, m, mesh, 'Main lines', data.railsData, data.sleepersData);

  const kit = bridgeKit({ THREE, mesh, materials: m }),
    { out, block, brick, iron, stone, timber, slate } = kit;
  kit.roadBridges(data.bridges, 'Main lines — streets over the railway', joined, parapets);
  kit.railBridges(data.openings);

  /* ---------- Stations ---------- */
  for (const { rows, canopy } of data.platforms) {
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]],
        corners = [
          [a[0], a[1]],
          [b[0], b[1]],
          [b[2], b[3]],
          [a[2], a[3]],
        ],
        y = [a[4], b[4], b[4], a[4]],
        lift = (d) => y.map((v) => v + d);
      block(brick, corners, lift(-0.6), lift(0.75));
      block(stone, corners, lift(0.75), lift(0.85));
      // A canopy over the middle of the platform.
      if (!canopy || i < rows.length * 0.25 || i > rows.length * 0.85) continue;
      const inset = corners.map(([x, z], k) => {
        const o = corners[3 - k];
        return [x + (o[0] - x) * 0.06, z + (o[1] - z) * 0.06];
      });
      block(slate, inset, lift(4.1), lift(4.25));
      block(timber, inset, lift(3.75), lift(4.1));
      const mid = [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2],
        s = 0.09;
      block(
        iron,
        [
          [mid[0] - s, mid[1] - s],
          [mid[0] + s, mid[1] - s],
          [mid[0] + s, mid[1] + s],
          [mid[0] - s, mid[1] + s],
        ],
        a[4] + 0.85,
        a[4] + 3.8
      );
    }
  }
  const walls = tint(m.brick, '#b39a7c');
  for (const o of data.offices) {
    const c = o.corners,
      eaves = o.floor + o.height,
      mid = (i, j) => [(c[i][0] + c[j][0]) / 2, (c[i][1] + c[j][1]) / 2],
      long = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) >= Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1]),
      [e, f] = long ? [mid(0, 3), mid(1, 2)] : [mid(0, 1), mid(3, 2)],
      rise = 2;
    block(walls, c, o.foot, eaves);
    const v = out.get(walls);
    const side = long
      ? [
          [c[0], c[1]],
          [c[3], c[2]],
        ]
      : [
          [c[0], c[3]],
          [c[1], c[2]],
        ];
    for (const [g, h] of side)
      block(
        slate,
        [g, h, f, e],
        [eaves, eaves, eaves + rise - 0.15, eaves + rise - 0.15],
        [eaves + 0.15, eaves + 0.15, eaves + rise, eaves + rise]
      );
    for (const [g, h, k] of [
      [side[0][0], side[1][0], e],
      [side[0][1], side[1][1], f],
    ])
      v.push(g[0], eaves, g[1], h[0], eaves, h[1], k[0], eaves + rise, k[1]);
    block(
      walls,
      [-0.4, 0.4].flatMap((s) => [
        [e[0] + (f[0] - e[0]) * 0.8 + s, e[1] + (f[1] - e[1]) * 0.8 - 0.4 * Math.sign(s)],
        [e[0] + (f[0] - e[0]) * 0.8 + s, e[1] + (f[1] - e[1]) * 0.8 + 0.4 * Math.sign(s)],
      ]),
      eaves,
      eaves + rise + 1.4
    );
  }
  // Brick sides where the line passes under the sewer's bank.
  if (sewerTop)
    for (const wall of data.sewer.walls)
      for (let i = 1; i < wall.length; i++) {
        const [a, b] = [wall[i - 1], wall[i]],
          v = out.get(brick),
          top = (q) => sewerTop(q[0], q[1]) - 0.45,
          [p, q, r, s] = [
            [a[0], a[2], a[1]],
            [b[0], b[2], b[1]],
            [b[0], top(b), b[1]],
            [a[0], top(a), a[1]],
          ];
        v.push(...p, ...q, ...r, ...p, ...r, ...s);
      }
  for (const [material, v] of out) mesh(new Float32Array(v), material, 'Main lines — bridges and stations');
  return { trackMetres: data.trackMetres, bridges: data.bridges.length, platforms: data.platforms.length };
}

// Streets over a railway and railways over a street, for every layer that has them.
export function bridgeKit({ THREE, mesh, materials: m }) {
  const tint = (material, colour) => {
    const c = material.clone();
    c.color.set(colour);
    c.side = THREE.DoubleSide;
    return c;
  };
  const brick = tint(m.brick, '#a08775'),
    iron = tint(m.iron, '#4c524f'),
    stone = tint(m.stone, '#a29a8b'),
    timber = tint(m.wood, '#7a7060'),
    slate = tint(m.roof ?? m.iron, '#6b6f70'),
    out = new Map();
  // A block on any four-cornered plan between two heights, or from four feet to four tops.
  const block = (material, corners, low, high) => {
    if (!out.has(material)) out.set(material, []);
    const v = out.get(material),
      at = (h, i) => (Array.isArray(h) ? h[i] : h),
      a = corners.map(([x, z], i) => [x, at(low, i), z]),
      b = corners.map(([x, z], i) => [x, at(high, i), z]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      v.push(...a[i], ...a[j], ...b[j], ...a[i], ...b[j], ...b[i]);
    }
    v.push(...b[0], ...b[1], ...b[2], ...b[0], ...b[2], ...b[3], ...a[0], ...a[2], ...a[1], ...a[0], ...a[3], ...a[2]);
  };

  function roadBridges(bridges, name, joined = new Set(), parapets = {}) {
    const roads = [];
    for (const b of bridges) {
      const [cx, cz] = b.centre,
        [ux, uz] = b.axis,
        p = (t, n) => [cx + ux * t - uz * n, cz + uz * t + ux * n],
        plan = (t0, t1, n0, n1) => [p(t0, n0), p(t1, n0), p(t1, n1), p(t0, n1)],
        [t0, t1] = b.span,
        [left, right] = b.flat,
        w = b.half,
        foot = b.formation - 0.6;
      block(b.foot ? timber : iron, plan(t0, t1, -w, w), b.deck - (b.foot ? 0.35 : 0.8), b.deck - 0.08);
      // Brick from the foot of the cutting to the street, and one pier where the opening is wide.
      if (!b.foot) {
        block(brick, plan(t0, left - 0.3, -w - 0.2, w + 0.2), foot, b.deck - 0.8);
        block(brick, plan(right + 0.3, t1, -w - 0.2, w + 0.2), foot, b.deck - 0.8);
      }
      const tracks = [...b.tracks].sort((x, y) => x - y);
      let gap = [0, 0];
      for (let i = 1; i < tracks.length; i++) {
        const g = tracks[i] - tracks[i - 1];
        if (g > 4.6 && g > gap[0]) gap = [g, (tracks[i] + tracks[i - 1]) / 2];
      }
      if (gap[0]) block(brick, plan(gap[1] - 0.4, gap[1] + 0.4, -w, w), foot, b.deck - (b.foot ? 0.35 : 0.8));
      for (const s of [-1, 1]) {
        if (b.foot) {
          block(iron, plan(t0, t1, s * w - 0.06, s * w + 0.06), b.deck + 1.05, b.deck + 1.15);
          for (let t = t0; t <= t1 + 0.01; t += (t1 - t0) / 12)
            block(iron, plan(t - 0.05, t + 0.05, s * w - 0.05, s * w + 0.05), b.deck, b.deck + 1.1);
          // Steps down to the ground at each end.
        } else {
          const [from, to] = parapets[b.name] ?? [t0 - 1.5, t1 + 1.5];
          block(brick, plan(from, to, s * w - 0.2, s * w + 0.2), b.deck - 0.8, b.deck + 1.3);
        }
      }
      if (b.foot) for (const t of [t0, t1]) block(timber, plan(t - 0.3, t + 0.3, -w, w), foot, b.deck - 0.35);
      // The street lies on the deck and runs down from it; where it is one of the northern streets, they carry it on.
      const along = ([x, , z]) => (x - cx) * ux + (z - cz) * uz,
        rows = b.road.map((row) =>
          row.map((q) => {
            const t = along(q);
            return [q[0], Math.max(q[1], b.deck + 0.04 - Math.max(0, t0 - t, t - t1) / 17), q[2]];
          })
        ),
        laid = joined.has(b.name) ? rows.filter((row) => along(row[1]) > t0 - 0.2 && along(row[1]) < t1 + 0.2) : rows;
      for (let i = 1; i < laid.length; i++)
        for (const k of [0, 1]) {
          const [q, r] = [laid[i - 1], laid[i]];
          roads.push(...q[k], ...q[k + 1], ...r[k + 1], ...q[k], ...r[k + 1], ...r[k]);
        }
    }
    const dirt = dirtMaterial(THREE, m);
    dirt.side = THREE.DoubleSide;
    mesh(new Float32Array(roads), dirt, name);
  }

  // The deck over each opening in a bank, with plate girders at its sides; the brick faces of the bank; and columns.
  function railBridges({ spans, walls = [], columns = [] }) {
    const push = (material, ...points) => {
      if (!out.has(material)) out.set(material, []);
      for (const p of points) out.get(material).push(...p);
    };
    for (const { ring, side, depth } of spans) {
      const cover = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), []); // prettier-ignore
      for (const t of cover) {
        push(iron, ...t.map((i) => [ring[i][0], ring[i][2] - depth, ring[i][1]]));
        push(stone, ...t.map((i) => [ring[i][0], ring[i][2] + 0.02, ring[i][1]]));
      }
      ring.forEach(([ax, az, ay], i) => {
        const [bx, bz, by] = ring[(i + 1) % ring.length],
          up = side[i] ? 0.95 : 0,
          p = [ax, ay - depth, az],
          q = [bx, by - depth, bz],
          r = [bx, by + up, bz],
          s = [ax, ay + up, az];
        push(iron, p, q, r, p, r, s);
      });
    }
    for (const [ax, az, a0, a1, bx, bz, b0, b1] of walls)
      push(brick, [ax, a0, az], [bx, b0, bz], [bx, b1, bz], [ax, a0, az], [bx, b1, bz], [ax, a1, az]);
    for (const [x, z, y0, y1] of columns) {
      const at = (r) => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]]; // prettier-ignore
      block(iron, at(0.24), y0, y1);
      block(iron, at(0.45), y1 - 0.35, y1);
      block(brick, at(0.5), y0, y0 + 0.7);
    }
  }
  return { out, block, brick, iron, stone, timber, slate, roadBridges, railBridges };
}
