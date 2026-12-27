// Streets and railways of Canning Town, Custom House and Silvertown, laid over the drawn ground.
// Built by scripts/build_south_transport.py from the OS five-foot plan.
import { roadMaterial } from './infrastructure.js';

export function dirtMaterial(THREE, m) {
  const dirt = roadMaterial(THREE, m, 'dirt');
  dirt.color.set('#a09c92');
  return dirt;
}

export async function loadSouthTransport(load) {
  const data = await load('./data/south-transport.json');
  const buffer = async (file, Type) => new Type(await load(`./data/${file}`, 'buffer'));
  await Promise.all([
    ...Object.values(data.surfaces).map(async (s) => {
      [s.positions, s.indices] = await Promise.all([
        buffer(s.positionFile, Float32Array),
        buffer(s.indexFile, Uint32Array),
      ]);
    }),
    ...['skirts', 'rails', 'sleepers'].map(async (k) => {
      data[`${k}Data`] = await buffer(`south-transport.${k}.f32`, Float32Array);
    }),
  ]);
  return data;
}

// Rails and sleepers as flat strips; also used by borough-railways.js.
// Every length of track in the scene, for the track drawn close to the reader (scripts/build_track.py, world/track.js).
export const trackLines = [];
export function railMeshes(THREE, m, mesh, name, r, s) {
  trackLines.push({ name, rails: r, sleepers: s });
  const steel = m.iron.clone();
  steel.color.set('#5d605d');
  steel.side = THREE.DoubleSide;
  const timber = m.wood.clone();
  timber.color.set('#5f574a');
  steel.userData.track = 'rail';
  timber.userData.track = 'sleeper';
  const rails = [];
  for (let i = 0; i < r.length; i += 6) {
    const [ax, az, ay, bx, bz, by] = r.subarray(i, i + 6),
      l = Math.hypot(bx - ax, bz - az),
      nx = -(bz - az) / l,
      nz = (bx - ax) / l;
    for (const side of [-0.72, 0.72]) {
      const p = (x, y, z, o) => [x + nx * (side + o), y, z + nz * (side + o)],
        a = p(ax, ay, az, -0.045),
        b = p(bx, by, bz, -0.045),
        c = p(bx, by, bz, 0.045),
        d = p(ax, ay, az, 0.045);
      rails.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
  }
  mesh(new Float32Array(rails), steel, `${name} — rails`);
  const ties = new Float32Array((s.length / 4) * 18);
  for (let i = 0, w = 0; i < s.length; i += 4, w += 18) {
    const [x, z, y, heading] = s.subarray(i, i + 4),
      c = Math.cos(heading),
      n = Math.sin(heading),
      p = (u, v) => [x + c * u - n * v, y, z + n * u + c * v],
      a = p(-0.13, -1.3),
      b = p(0.13, -1.3),
      e = p(0.13, 1.3),
      d = p(-0.13, 1.3);
    ties.set([...a, ...e, ...b, ...a, ...d, ...e], w);
  }
  mesh(ties, timber, `${name} — sleepers`);
}

export function plainMesh(THREE, scene) {
  return (positions, material, name, indices) => {
    const g = new THREE.BufferGeometry(),
      uv = new Float32Array((positions.length / 3) * 2);
    for (let i = 0; i < uv.length / 2; i++) uv.set([positions[i * 3], positions[i * 3 + 2]], i * 2);
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (indices) g.setIndex(new THREE.BufferAttribute(indices, 1));
    g.computeVertexNormals();
    const o = new THREE.Mesh(g, material);
    o.name = name;
    o.receiveShadow = true;
    scene.add(o);
  };
}

// Boards in the road between and beside the rails, and white gates standing across the railway.
function levelCrossings(THREE, m, mesh, crossings) {
  const wood = m.wood.clone();
  wood.color.set('#6e6455');
  const white = m.wood.clone();
  white.color.set('#d9d6cb');
  white.side = THREE.DoubleSide;
  const red = m.iron.clone();
  red.color.set('#a5372c');
  red.side = THREE.DoubleSide;
  const steel = m.iron.clone();
  steel.color.set('#5d605d');
  steel.side = THREE.DoubleSide;
  const boards = [],
    rails = [],
    timber = [],
    discs = [];
  const flat = (out, [ax, az], [bx, bz], y, left, right) => {
    const l = Math.hypot(bx - ax, bz - az),
      nx = -(bz - az) / l,
      nz = (bx - ax) / l,
      p = (x, z, o) => [x + nx * o, y, z + nz * o],
      [a, b, c, d] = [p(ax, az, left), p(bx, bz, left), p(bx, bz, right), p(ax, az, right)];
    out.push(...a, ...c, ...b, ...a, ...d, ...c);
  };
  // A thin upright bar between two points in plan, between two heights.
  const bar = (out, [ax, az], [bx, bz], low, high, thick = 0.08) => {
    const l = Math.hypot(bx - ax, bz - az) || 1,
      nx = (-(bz - az) / l) * (thick / 2),
      nz = ((bx - ax) / l) * (thick / 2);
    for (const k of [-1, 1]) {
      const a = [ax + nx * k, low, az + nz * k],
        b = [bx + nx * k, low, bz + nz * k],
        c = [bx + nx * k, high, bz + nz * k],
        d = [ax + nx * k, high, az + nz * k];
      out.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    const y = high,
      a = [ax - nx, y, az - nz],
      b = [bx - nx, y, bz - nz],
      c = [bx + nx, y, bz + nz],
      d = [ax + nx, y, az + nz];
    out.push(...a, ...c, ...b, ...a, ...d, ...c);
  };
  for (const { level, gates, tracks } of crossings) {
    for (const line of tracks)
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]];
        for (const [l, r] of [
          [-1.2, -0.79],
          [-0.62, 0.62],
          [0.79, 1.2],
        ])
          flat(boards, a, b, level + 0.05, l, r);
        for (const side of [-0.72, 0.72]) flat(rails, a, b, level + 0.08, side - 0.045, side + 0.045);
      }
    if (!gates) continue;
    // Corners run along the track, then across it: a gate of two leaves closes each side of the road's opening on to the line.
    for (const [a, b] of [
      [gates[0], gates[3]],
      [gates[1], gates[2]],
    ]) {
      const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      for (const [from, to] of [
        [0, 0.48],
        [1, 0.52],
      ]) {
        const post = at(from),
          reach = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.48,
          u = [(b[0] - a[0]) / reach, (b[1] - a[1]) / reach].map((v) => v * 0.48 * 0.15),
          end = at(to);
        bar(timber, [post[0] - u[0], post[1] - u[1]], [post[0] + u[0], post[1] + u[1]], level - 0.3, level + 1.9, 0.3);
        for (const y of [0.35, 0.8, 1.3]) bar(timber, post, end, level + y, level + y + 0.1);
        for (let k = 0; k <= 6; k++) {
          const q = at(from + ((to - from) * k) / 6),
            w = [u[0] * 0.22, u[1] * 0.22];
          bar(timber, [q[0] - w[0], q[1] - w[1]], [q[0] + w[0], q[1] + w[1]], level + 0.35, level + 1.4, 0.06);
        }
        const c = at(from + (to - from) * 0.62),
          e = [u[0] / 0.15, u[1] / 0.15].map((v) => v * 0.32);
        for (let k = 0; k < 10; k++) {
          const v = (n) => {
            const t = (n * Math.PI) / 5;
            return [c[0] + e[0] * Math.cos(t), level + 0.95 + 0.32 * Math.sin(t), c[1] + e[1] * Math.cos(t)];
          };
          for (const o of [-0.06, 0.06]) {
            const n = [(-e[1] / 0.32) * o, (e[0] / 0.32) * o],
              move = ([x, y, z]) => [x + n[0], y, z + n[1]];
            discs.push(...move([c[0], level + 0.95, c[1]]), ...move(v(k)), ...move(v(k + 1)));
          }
        }
      }
    }
  }
  mesh(new Float32Array(boards), wood, 'Level crossings — boards');
  mesh(new Float32Array(rails), steel, 'Level crossings — rails');
  mesh(new Float32Array(timber), white, 'Level crossings — gates');
  mesh(new Float32Array(discs), red, 'Level crossings — gate discs');
}

export function southTransport({ THREE, scene, data, materials: m }) {
  if (!data) return null;
  const mesh = plainMesh(THREE, scene);
  const ballast = roadMaterial(THREE, m, 'cinder');
  ballast.color.set('#8d877b');
  ballast.userData.track = 'bed';
  const { road, ballast: bed, plots } = data.surfaces;
  // Unmade roads: bare earth from one house front to the other, with no paved footway.
  const dirt = dirtMaterial(THREE, m);
  mesh(road.positions, dirt, 'Southern streets — roadways', road.indices);
  mesh(bed.positions, ballast, 'Southern railways — ballast', bed.indices);

  // The footprints of buildings that are still to be modelled.
  const cleared = m.ground.clone();
  cleared.color.set('#c9a78f');
  mesh(plots.positions, cleared, 'Southern plots — building footprints', plots.indices);

  // Sloping banks, the sides and undersides of bridges, and the brick faces below them: three runs of triangles.
  const tint = (material, colour) => {
    const c = material.clone();
    c.color.set(colour);
    c.side = THREE.DoubleSide;
    return c;
  };
  let from = 0;
  for (const [kind, material] of [
    ['earth', tint(m.ground, '#777463')],
    ['girder', tint(m.iron, '#4c524f')],
    ['brick', tint(m.brick, '#a08775')],
  ]) {
    const count = data.skirts[kind] * 3;
    if (count)
      mesh(data.skirtsData.slice(from, from + count), material, `Southern streets and railways — banks, ${kind}`);
    from += count;
  }

  railMeshes(THREE, m, mesh, 'Southern railways', data.railsData, data.sleepersData);
  levelCrossings(THREE, m, mesh, data.crossings);
  return {
    roadAreaM2: data.roadAreaM2,
    trackMetres: data.trackMetres,
    triangles: road.triangles + bed.triangles,
  };
}
