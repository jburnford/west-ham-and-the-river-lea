// What stood about a works' yard: stacks of barrels, heaps, and laden lighters at the wharf, from
// ../goods/<works>/stock.json. Fetched when the reader comes near. Only the barrels that can be seen are drawn: the ends,
// the sloping sides and the top of each stack.
import { fetchRetry } from './stream.js';

const LOOK = {
  resin: { wood: '#7d6547', head: '#b9a684' }, // heads dusted with resin
  empties: { wood: '#75654f', head: '#7a6850' },
  petroleum: { wood: '#4a5054', head: '#d6d0c2' }, // painted barrels with white heads
  oil: { wood: '#4c3d2e', head: '#5d4b38' },
  tallow: { wood: '#8a7352', head: '#a3906d' },
};

// A barrel lying along z, one metre across and one long: staves, hoops and heads in a small drawn picture.
function barrel(THREE, sides, full) {
  const profile = full
      ? [
          [0.41, -0.5],
          [0.5, -0.17],
          [0.5, 0.17],
          [0.41, 0.5],
        ]
      : [
          [0.43, -0.5],
          [0.5, 0],
          [0.43, 0.5],
        ],
    position = [],
    normal = [],
    uv = [],
    index = [];
  profile.forEach(([r, z], k) => {
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      position.push(Math.cos(a) * r, Math.sin(a) * r, z);
      normal.push(Math.cos(a), Math.sin(a), 0);
      uv.push((i / sides) * 2, ((z + 0.5) / 1) * 0.5);
      if (k && i) {
        const b = k * (sides + 1) + i,
          c = b - sides - 1;
        index.push(c - 1, c, b, c - 1, b, b - 1);
      }
    }
  });
  for (const end of [-1, 1]) {
    const at = position.length / 3;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      position.push(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.47 * end);
      normal.push(0, 0, end);
      uv.push(0.5 + Math.cos(a) * 0.24, 0.75 + Math.sin(a) * 0.24);
      if (i > 1) index.push(...(end > 0 ? [at, at + i - 1, at + i] : [at, at + i, at + i - 1]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
function picture(THREE, { wood, head }) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = wood;
  g.fillRect(0, 64, 128, 64);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = `rgba(0,0,0,${0.05 + 0.16 * ((i * 7) % 5) * 0.25})`;
    g.fillRect(i * 8, 64, 8, 64);
    g.fillStyle = 'rgba(0,0,0,.45)';
    g.fillRect(i * 8, 64, 1, 64);
  }
  g.fillStyle = '#2b2825';
  for (const y of [65, 78, 109, 122]) g.fillRect(0, y, 128, 5);
  g.fillStyle = '#2b2825';
  g.fillRect(0, 0, 128, 64);
  g.save();
  g.beginPath();
  g.ellipse(64, 32, 29, 14.5, 0, 0, 7);
  g.clip();
  g.fillStyle = head;
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = 'rgba(0,0,0,.4)';
  for (let i = 0; i < 9; i++) g.fillRect(32 + i * 8, 0, 1, 64);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
const chance = (n) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

export async function layOutStock({ THREE, scene, invalidate, lift }, id, tier) {
  const data = await (await fetchRetry(new URL(`../goods/${id}/stock.json`, import.meta.url).href)).json(),
    group = new THREE.Group(),
    floating = new THREE.Group(),
    turn = Math.atan2(-data.turn[1], data.turn[0]), // the plan's own axes, as a turn about y
    shape = barrel(THREE, tier === 'full' ? 12 : 7, tier === 'full'),
    owned = [shape],
    places = {}; // kind -> [x, y, z, turn, shade]
  group.name = 'stock';
  group.add(floating);
  const put = (kind, ...place) => (places[kind] ||= []).push(place);

  let seed = 1;
  for (const s of data.stacks) {
    const { diameter: d, length } = data.kinds[s.kind],
      way = turn + (s.points === 'x' ? Math.PI / 2 : 0),
      [c, n] = [Math.cos(way), Math.sin(way)];
    for (let t = 0; t < s.tiers && t < s.across; t++)
      for (let i = 0; i < s.across - t; i++)
        for (let j = 0; j < s.deep; j++) {
          const seen = j === 0 || j === s.deep - 1 || t >= s.tiers - 3 || i === 0 || i === s.across - t - 1;
          seed++;
          if (!seen) continue;
          // The top of a stack in use is broken: some barrels have gone.
          if (t >= s.tiers - 2 && chance(Math.floor(i / 4) + j * 31 + s.at[0] + t) < (t === s.tiers - 1 ? 0.45 : 0.15))
            continue;
          const u = (i - (s.across - t - 1) / 2) * d,
            v = (j - (s.deep - 1) / 2) * (length + 0.04) + (chance(seed) - 0.5) * 0.07,
            // Low barrels stand in the shade of those above.
            shade = 0.62 + 0.38 * Math.min(1, (t + 1) / Math.min(5, s.tiers)) - 0.16 * chance(seed * 1.7);
          put(s.kind, s.at[0] + c * u + n * v, s.ground + d / 2 + t * d * 0.866, s.at[1] - n * u + c * v, way, shade);
        }
  }

  /* Lighters: open iron or timber craft, about 24 m by 6, lying at the wharf and rising with the tide. */
  const hull = new THREE.MeshStandardMaterial({ color: '#2f2a26', roughness: 0.95 }),
    inside = new THREE.MeshStandardMaterial({ color: '#5b4c3b', roughness: 1 }),
    sack = new THREE.MeshStandardMaterial({ color: '#6f5f45', roughness: 1 });
  owned.push(hull, inside, sack);
  const outline = (grow) => {
    const s = new THREE.Shape(),
      l = 12 + grow,
      w = 2.9 + grow;
    // Straight sides and square, slightly narrower ends, like a Thames lighter.
    s.moveTo(-l + 3, -w);
    for (const [u, v] of [
      [l - 3, -w],
      [l, -w * 0.72],
      [l, w * 0.72],
      [l - 3, w],
      [-l + 3, w],
      [-l, w * 0.72],
      [-l, -w * 0.72],
    ])
      s.lineTo(u, v);
    s.closePath();
    return s;
  };
  const side = outline(0);
  side.holes.push(outline(-0.32));
  const sides = new THREE.ExtrudeGeometry(side, { depth: 1.9, bevelEnabled: false, curveSegments: 5 }).rotateX(
      -Math.PI / 2
    ),
    floor = new THREE.ShapeGeometry(outline(-0.3), 5).rotateX(-Math.PI / 2),
    bags = new THREE.BoxGeometry(1, 0.42, 0.62);
  owned.push(sides, floor, bags);
  const sacks = [];
  const afloat = {};
  for (const l of data.lighters) {
    const way = Math.atan2(-l.along[1], l.along[0]),
      [c, n] = [Math.cos(way), Math.sin(way)],
      low = l.load === 'empty' ? 0.25 : -0.55, // a laden craft lies deep
      boat = new THREE.Group();
    boat.position.set(l.at[0], low, l.at[1]);
    boat.rotation.y = way;
    const deck = new THREE.Mesh(floor, inside);
    deck.position.y = 0.68;
    boat.add(new THREE.Mesh(sides, hull), deck);
    floating.add(boat);
    const at = (u, y, v) => [l.at[0] + c * u + n * v, low + y, l.at[1] - n * u + c * v];
    if (l.load === 'seed')
      for (let i = 0; i < 17; i++)
        for (let j = 0; j < 6; j++)
          for (let k = 0; k < 5 - Math.abs(j - 2.5) * 0.8; k++)
            if (k > 2 || i % 16 === 0 || j % 5 === 0)
              sacks.push([
                ...at((i - 8) * 1.06, 0.66 + k * 0.4, (j - 2.5) * 0.72),
                way + (chance(i + j * 9 + k) - 0.5) * 0.2,
                0.75 + 0.25 * chance(i * 3 + j + k),
              ]);
    if (data.kinds[l.load]) {
      const { diameter: d, length } = data.kinds[l.load],
        rows = Math.floor(18 / (length + 0.05)),
        wide = Math.floor(5 / d);
      for (let t = 0; t < 3; t++)
        for (let i = 0; i < wide - t; i++)
          for (let j = 0; j < rows; j++)
            (afloat[l.load] ||= []).push([
              ...at((j - (rows - 1) / 2) * (length + 0.05), 0.68 + d / 2 + t * d * 0.866, (i - (wide - t - 1) / 2) * d),
              way + Math.PI / 2,
              0.8 + 0.2 * chance(i + j * 5 + t),
            ]);
    }
  }

  for (const w of data.wagons) {
    if (!data.kinds[w.load]) continue;
    const { diameter: d, length } = data.kinds[w.load],
      way = Math.atan2(-w.along[1], w.along[0]),
      [c, n] = [Math.cos(way), Math.sin(way)];
    for (let i = 0; i < Math.floor(4.7 / d); i++)
      for (const v of [-0.52, 0.52]) {
        const u = (i - (Math.floor(4.7 / d) - 1) / 2) * d,
          across = v * (length > 1 ? 1.05 : 0.9);
        put(w.load, w.at[0] + c * u + n * across, w.ground + 1.17 + d / 2, w.at[1] - n * u + c * across, way, 0.9);
      }
  }

  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    roll = new THREE.Quaternion(),
    along = new THREE.Vector3(0, 0, 1),
    colour = new THREE.Color();
  function crowd(geometry, material, list, scale, parent) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach(([x, y, z, way, shade], i) => {
      q.setFromAxisAngle(up, way).multiply(roll.setFromAxisAngle(along, geometry === shape ? chance(i) * 6.3 : 0));
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, scale));
      mesh.setColorAt(i, colour.setScalar(shade));
    });
    mesh.castShadow = tier === 'full';
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    owned.push(mesh);
    parent.add(mesh);
    return list.length;
  }
  let drawn = 0;
  for (const kind of new Set([...Object.keys(places), ...Object.keys(afloat)])) {
    const map = picture(THREE, LOOK[kind]),
      material = new THREE.MeshStandardMaterial({ map, roughness: 0.95 }),
      { diameter: d, length } = data.kinds[kind],
      scale = new THREE.Vector3(d, d, length);
    owned.push(map, material);
    if (places[kind]) drawn += crowd(shape, material, places[kind], scale, group);
    if (afloat[kind]) drawn += crowd(shape, material, afloat[kind], scale, floating);
  }
  if (sacks.length) crowd(bags, sack, sacks, new THREE.Vector3(1, 1, 1), floating);

  for (const h of data.heaps) {
    const geometry = new THREE.SphereGeometry(0.5, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2),
      p = geometry.attributes.position,
      material = new THREE.MeshStandardMaterial({
        color: h.kind === 'coal' ? '#1d1c1c' : '#4a3a28',
        roughness: 1,
        flatShading: true,
      });
    for (let i = 0; i < p.count; i++) {
      const lump = 0.86 + 0.28 * chance(Math.round(p.getX(i) * 50) + Math.round(p.getZ(i) * 50) * 7);
      p.setXYZ(
        i,
        p.getX(i) * lump,
        p.getY(i) * 2 * lump * (1 - 0.25 * Math.hypot(p.getX(i), p.getZ(i))),
        p.getZ(i) * lump
      );
    }
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(h.at[0], h.ground, h.at[1]);
    mesh.rotation.y = turn;
    mesh.scale.set(...h.size);
    mesh.receiveShadow = true;
    owned.push(geometry, material);
    group.add(mesh);
  }
  /* Railway trucks on the works' siding, some with casks in them. */
  const bed = new THREE.BoxGeometry(4.9, 0.16, 2.3),
    plank = new THREE.BoxGeometry(4.9, 0.75, 0.08),
    end = new THREE.BoxGeometry(0.08, 0.75, 2.3),
    wheel = new THREE.CylinderGeometry(0.46, 0.46, 0.12, 12).rotateX(Math.PI / 2),
    paint = new THREE.MeshStandardMaterial({ color: '#4f4740', roughness: 1 }),
    iron = new THREE.MeshStandardMaterial({ color: '#211f1e', roughness: 0.9 }),
    parts = { side: [], end: [], bed: [], wheel: [] };
  owned.push(bed, plank, end, wheel, paint, iron);
  for (const w of data.wagons) {
    const way = Math.atan2(-w.along[1], w.along[0]),
      [c, n] = [Math.cos(way), Math.sin(way)],
      at = (u, y, v) => [w.at[0] + c * u + n * v, w.ground + y, w.at[1] - n * u + c * v];
    parts.bed.push([...at(0, 1.08, 0), way, 1]);
    for (const e of [-1, 1]) {
      parts.side.push([...at(0, 1.5, e * 1.12), way, 1]);
      parts.end.push([...at(e * 2.42, 1.5, 0), way, 1]);
      for (const v of [-0.75, 0.75]) parts.wheel.push([...at(e * 1.35, 0.6, v), way, 1]);
    }
  }
  const same = new THREE.Vector3(1, 1, 1);
  if (data.wagons.length) {
    crowd(plank, paint, parts.side, same, group);
    crowd(end, paint, parts.end, same, group);
    crowd(bed, iron, parts.bed, same, group);
    crowd(wheel, iron, parts.wheel, same, group);
  }
  const ride = () => (floating.position.y = lift() + data.water);
  ride();
  scene.add(group);
  invalidate();
  return {
    group,
    ride,
    drawn,
    dispose() {
      scene.remove(group);
      for (const o of owned) o.dispose();
    },
  };
}
