// Streets and railways of Canning Town, Custom House and Silvertown, laid over the drawn ground.
// Built by scripts/build_south_transport.py from the OS five-foot plan.
import { roadMaterial } from './infrastructure.js';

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

export function southTransport({ THREE, scene, data, materials: m }) {
  if (!data) return null;
  const mesh = (positions, material, name, indices) => {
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
  const pavement = m.stone.clone();
  pavement.color.set('#c2bdaf');
  pavement.roughness = 0.96;
  const ballast = roadMaterial(THREE, m, 'cinder');
  ballast.color.set('#8d877b');
  const { road, pavement: footway, ballast: bed, plots } = data.surfaces;
  const macadam = roadMaterial(THREE, m, 'macadam');
  macadam.color.set('#97948a');
  mesh(road.positions, macadam, 'Southern streets — carriageways', road.indices);
  mesh(footway.positions, pavement, 'Southern streets — footways', footway.indices);
  mesh(bed.positions, ballast, 'Southern railways — ballast', bed.indices);

  // The footprints of buildings that are still to be modelled.
  const cleared = m.ground.clone();
  cleared.color.set('#c9a78f');
  mesh(plots.positions, cleared, 'Southern plots — building footprints', plots.indices);

  // Banks and bridge sides: ax, az, top, foot, bx, bz, top, foot, on a bridge.
  const earth = m.ground.clone();
  earth.color.set('#777463');
  earth.side = THREE.DoubleSide;
  const girder = m.iron.clone();
  girder.color.set('#4c524f');
  girder.side = THREE.DoubleSide;
  const sides = [[], []],
    k = data.skirtsData;
  for (let i = 0; i < k.length; i += 9) {
    const [ax, az, at, af, bx, bz, bt, bf, bridge] = k.subarray(i, i + 9);
    sides[bridge ? 1 : 0].push(ax, af, az, bx, bf, bz, bx, bt, bz, ax, af, az, bx, bt, bz, ax, at, az);
  }
  mesh(new Float32Array(sides[0]), earth, 'Southern streets and railways — banks');
  mesh(new Float32Array(sides[1]), girder, 'Southern streets and railways — bridge sides');

  const steel = m.iron.clone();
  steel.color.set('#5d605d');
  steel.side = THREE.DoubleSide;
  const timber = m.wood.clone();
  timber.color.set('#5f574a');
  const rails = [],
    r = data.railsData;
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
  mesh(new Float32Array(rails), steel, 'Southern railways — rails');
  const s = data.sleepersData,
    ties = new Float32Array((s.length / 4) * 18);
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
  mesh(ties, timber, 'Southern railways — sleepers');
  return {
    roadAreaM2: data.roadAreaM2,
    trackMetres: data.trackMetres,
    triangles: road.triangles + footway.triangles + bed.triangles,
  };
}
