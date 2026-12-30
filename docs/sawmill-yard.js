// The New Imperial Saw Mills: stacks of deals over the ground marked as timber on the 1893 plan, and the waterside as the
// Timber Trades Journal showed it in 1895, with walls of logs, steam cranes on rails, open barges and rafts. Data: docs/data/factory-yards.json, from data/maps/sawmill-wharf.json, which
// says what is mapped and what is estimated.
import { createRandom } from './lib/prng.js';

// Width and thickness of one piece, and the courses between laths, in metres.
export const PIECES = {
  deals: { wide: 0.2794, thick: 0.0762 },
  battens: { wide: 0.1778, thick: 0.0635 },
  boards: { wide: 0.2286, thick: 0.0318 },
};
const ACROSS = 8, // pieces and courses in one repeat of the drawn ends
  COURSES = 16,
  GAP = 0.004; // between courses
const TINTS = ['#d9cfbd', '#c6b595', '#a8a397', '#b39a73']; // fresh, yellowing, weathered grey, resinous

function canvasTexture(THREE, width, height, draw) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
const wood = (random) => `hsl(${35 + random() * 6},${19 + random() * 12}%,${60 + random() * 12}%)`;
// The ends of 8 by 16 pieces, with a dark line where air passes between them.
function drawEnds(random) {
  return (g) => {
    g.fillStyle = '#33291d';
    g.fillRect(0, 0, 512, 256);
    for (let course = 0; course < COURSES; course++)
      for (let i = 0; i < ACROSS; i++) {
        const x = i * 64 + 2 + random() * 2,
          y = course * 16 + 1.5,
          w = 59 + random() * 2,
          h = 13;
        g.fillStyle = wood(random);
        g.fillRect(x, y, w, h);
        g.save();
        g.beginPath();
        g.rect(x, y, w, h);
        g.clip();
        g.strokeStyle = 'rgba(96,62,30,.3)';
        g.lineWidth = 0.9;
        const heart = [x + w * random(), y + (random() < 0.5 ? -14 : 28)];
        for (let r = 12; r < 60; r += 4.5) {
          g.beginPath();
          g.arc(...heart, r, 0, Math.PI * 2);
          g.stroke();
        }
        if (random() < 0.12) {
          g.fillStyle = 'rgba(40,34,28,.22)'; // stained
          g.fillRect(x, y, w, h);
        }
        g.restore();
      }
  };
}
// The long edges of 16 courses; a repeat is one piece's length.
function drawEdges(random) {
  return (g) => {
    g.fillStyle = '#33291d';
    g.fillRect(0, 0, 512, 256);
    for (let course = 0; course < COURSES; course++) {
      const y = course * 16 + 1.5,
        from = 1 + random() * 9;
      g.fillStyle = wood(random);
      g.fillRect(from, y, 511 - from - random() * 9, 13);
      g.strokeStyle = 'rgba(96,62,30,.22)';
      g.lineWidth = 0.8;
      for (let k = 0; k < 3; k++) {
        const v = y + 2 + random() * 9;
        g.beginPath();
        g.moveTo(from, v);
        g.bezierCurveTo(170, v + random() * 4 - 2, 340, v + random() * 4 - 2, 505, v);
        g.stroke();
      }
    }
  };
}

const LOGS = ['#e6c8b4', '#e2d2bc', '#d3d0c8']; // mahogany, brown and weathered grey
// Four sawn log ends, side by side.
function drawLogEnds(random) {
  return (g) => {
    for (let i = 0; i < 4; i++) {
      const x = i * 128 + 64;
      g.fillStyle = '#6d5644';
      g.fillRect(i * 128, 0, 128, 128);
      g.fillStyle = `hsl(${22 + random() * 10},${18 + random() * 9}%,${54 + random() * 12}%)`;
      g.beginPath();
      g.arc(x, 64, 56, 0, 7);
      g.fill();
      const [u, v] = [x + random() * 14 - 7, 64 + random() * 14 - 7];
      for (let ring = 5; ring < 56; ring += 5 + random() * 3) {
        g.strokeStyle = `rgba(70,40,24,${0.2 + random() * 0.2})`;
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(u + (x - u) * (ring / 56), v + (64 - v) * (ring / 56), ring, 0, 7);
        g.stroke();
      }
      g.strokeStyle = 'rgba(50,30,20,.45)'; // splits from drying
      for (let k = 0; k < 3; k++) {
        const a = random() * 7;
        g.beginPath();
        g.moveTo(u, v);
        g.lineTo(u + Math.cos(a) * 44, v + Math.sin(a) * 44);
        g.stroke();
      }
    }
  };
}
function drawLogSides(random) {
  return (g) => {
    g.fillStyle = '#978169';
    g.fillRect(0, 0, 256, 128);
    for (let k = 0; k < 150; k++) {
      const y = random() * 128,
        x = random() * 220;
      g.strokeStyle = random() < 0.6 ? `rgba(70,46,30,${random() * 0.4})` : `rgba(230,215,190,${random() * 0.3})`;
      g.lineWidth = 0.6 + random() * 1.6;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 30 + random() * 120, y + random() * 4 - 2);
      g.stroke();
    }
  };
}
// One log along u. Logs buried in a stack show only their ends.
function log({ out }, { ends, sides }, { at, way }, [u, y, v], length, radius, random, buried, lite) {
  const n = lite ? 6 : 8,
    into = (material) => {
      if (!out.has(material)) out.set(material, { position: [], normal: [], uv: [] });
      return out.get(material);
    },
    corner = (k) => [Math.cos(((k + 0.5) / n) * Math.PI * 2), Math.sin(((k + 0.5) / n) * Math.PI * 2)],
    turn = random(),
    face = Math.floor(random() * 4);
  const put = (m, position, normal, uv) => {
    m.position.push(...position);
    m.normal.push(...normal);
    m.uv.push(...uv);
  };
  if (!buried)
    for (let k = 0; k < n; k++) {
      const m = into(sides),
        [a, b] = [corner(k), corner(k + 1)];
      for (const [e, c, s] of [
        [-1, a, 0],
        [1, b, 1],
        [-1, b, 1],
        [-1, a, 0],
        [1, a, 0],
        [1, b, 1],
      ]) {
        const [nx, , nz] = way(0, c[0]);
        put(m, at(u + (e * length) / 2, y + c[1] * radius, v + c[0] * radius), [nx, c[1], nz], [(e + 1) / 2, turn + (k + s) / n]); // prettier-ignore
      }
    }
  for (const e of [-1, 1])
    for (let k = 1; k < n - 1; k++) {
      const m = into(ends);
      for (const j of e < 0 ? [0, k + 1, k] : [0, k, k + 1]) {
        const c = corner(j);
        put(m, at(u + (e * length) / 2, y + c[1] * radius, v - c[0] * radius), way(e, 0), [(face + 0.5 + c[0] * 0.43) / 4, 0.5 + c[1] * 0.43]); // prettier-ignore
      }
    }
}

// Collects boxes into one mesh per material. A box is given in a turned frame: u along the deals, v across them.
function pile() {
  const out = new Map();
  const quad = (material, corners, normal, uv) => {
    if (!out.has(material)) out.set(material, { position: [], normal: [], uv: [] });
    const m = out.get(material);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      m.position.push(...corners[k]);
      m.normal.push(...normal);
      m.uv.push(...uv[k]);
    }
  };
  return { out, quad };
}
const frame = (x, z, angle) => {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return {
    at: (u, y, v) => [x + c * u + s * v, y, z - s * u + c * v],
    way: (u, v) => [c * u + s * v, 0, -s * u + c * v],
  };
};
// One block of timber, `long` by `wide` by `high`, with pieces of the given kind drawn on its faces.
function block({ quad }, { ends, edges }, { at, way }, kind, [u, y, v], [long, high, wide], shift = 0) {
  const { wide: pw, thick } = PIECES[kind],
    across = wide / ((pw + 0.02) * ACROSS),
    // Whole courses, so that no piece is cut through by the top of the block.
    up = Math.max(1, Math.round(high / (thick + GAP))) / COURSES,
    base = Math.floor(shift * COURSES) / COURSES,
    a = Math.floor(shift * 5 * ACROSS) / ACROSS,
    [l, w] = [long / 2, wide / 2],
    top = y + high;
  for (const e of [-1, 1]) {
    // Ends of the pieces.
    quad(
      ends,
      [
        at(u + e * l, y, v + e * w),
        at(u + e * l, y, v - e * w),
        at(u + e * l, top, v - e * w),
        at(u + e * l, top, v + e * w),
      ],
      way(e, 0),
      [
        [a, base],
        [a + across, base],
        [a + across, base + up],
        [a, base + up],
      ]
    );
    // Their edges.
    quad(
      edges,
      [
        at(u - e * l, y, v + e * w),
        at(u + e * l, y, v + e * w),
        at(u + e * l, top, v + e * w),
        at(u - e * l, top, v + e * w),
      ],
      way(0, e),
      [
        [0, base],
        [1, base],
        [1, base + up],
        [0, base + up],
      ]
    );
  }
  // The top course, seen on its face: each strip of the drawing is one piece.
  const pieces = Math.round(wide / (pw + 0.02)) / COURSES;
  quad(
    edges,
    [at(u - l, top, v + w), at(u + l, top, v + w), at(u + l, top, v - w), at(u - l, top, v - w)],
    [0, 1, 0],
    [
      [0, base],
      [1, base],
      [1, base + pieces],
      [0, base + pieces],
    ]
  );
}
function toMeshes(THREE, scene, { out }) {
  for (const [material, m] of out) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(m.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

export function sawmillYard({ THREE, scene, yards, level, materials: m, box, lite }) {
  const wharf = yards.sawmillWharf,
    random = createRandom(797),
    ends = canvasTexture(THREE, 512, 256, drawEnds(random)),
    edges = canvasTexture(THREE, 512, 256, drawEdges(random)),
    timber = (map, color, floats) => {
      const material = new THREE.MeshStandardMaterial({ map, color, roughness: 0.94 });
      material.userData.preserveUV = true;
      if (floats) Object.assign(material.userData, floats);
      return material;
    },
    looks = TINTS.map((c) => ({ ends: timber(ends, c), edges: timber(edges, c) })),
    built = pile();
  const logEnds = canvasTexture(THREE, 512, 128, drawLogEnds(random)),
    logSides = canvasTexture(THREE, 256, 128, drawLogSides(random)),
    logLooks = LOGS.map((c) => ({ ends: timber(logEnds, c), sides: timber(logSides, c) }));
  const shadow = m.wood.clone();
  shadow.color.set('#42342a');
  let stacks = 0;
  for (const site of yards.sites)
    for (const item of site.stock) {
      if (item.kind !== 'logs') continue;
      stacks++;
      const place = frame(item.x, item.z, item.angle),
        ground = level(item.x, item.z),
        radius = item.log / 2;
      const edge = item.lay === 'sides' ? 2 : 1;
      for (let row = 0; row < item.high; row++) {
        // A stack seen lengthwise leans back a little as it rises; one seen end on is chocked upright.
        const drop = item.lay === 'sides' ? Math.floor(row * 0.3) : 0,
          count = item.across - 2 * drop - (row === item.high - 1 && item.high > 2 ? Math.floor(random() * 3) : 0);
        for (let k = 0; k < count; k++) {
          const buried = row < item.high - 2 && k >= edge && k < count - edge,
            size = radius * (0.88 + random() * 0.12);
          log(
            built,
            logLooks[(item.shade + (random() < 0.15 ? 1 : 0)) % 3],
            place,
            [(random() - 0.5) * 0.1, ground + 0.12 + radius + row * item.log * 0.97, (k + drop + 0.5 - item.across / 2) * (item.log + 0.02)],
            item.length - 0.3 - random() * 0.2,
            size,
            random,
            buried && random() < 0.97,
            lite
          ); // prettier-ignore
        }
      }
      const group = new THREE.Group();
      group.position.set(item.x, ground, item.z);
      group.rotation.y = item.angle;
      scene.add(group);
      // Shadow between the logs, so that daylight does not show through a stack.
      if (item.high > 2) {
        const lean = item.lay === 'sides' ? Math.floor((item.high - 1) * 0.3) : 0;
        box(group, 0, 0.3, 0, item.length - 0.62, (item.high - 2.3) * item.log * 0.97, (item.across - 2 * lean - 3) * item.log, shadow).userData.liteKeep = true; // prettier-ignore
      }
      for (const u of lite ? [0] : [-0.34, 0.34])
        box(group, u * item.length, -0.06, 0, lite ? item.length * 0.7 : 0.24, 0.2, item.width - 0.1, m.wood);
    }
  for (const site of yards.sites)
    for (const item of site.stock) {
      if (!PIECES[item.kind]) continue;
      stacks++;
      const { at, way } = frame(item.x, item.z, item.angle),
        ground = level(item.x, item.z),
        look = looks[item.shade],
        course = PIECES[item.kind].thick + GAP,
        bearer = 0.22,
        total = Math.max(8, Math.round((item.height - bearer) / course));
      // Built up in lifts that do not quite line up, the last course or two only partly laid.
      const lifts = lite ? 1 : Math.min(5, Math.max(2, Math.round(item.height / 0.95)));
      let y = ground + bearer,
        left = total;
      for (let k = 0; k < lifts; k++) {
        const n = k === lifts - 1 ? left : Math.round(total / lifts + (random() - 0.5) * 3),
          jitter = lite ? 0 : 0.045;
        left -= n;
        block(
          built,
          look,
          { at, way },
          item.kind,
          [(random() - 0.5) * jitter * 2, y, (random() - 0.5) * jitter],
          [item.length - 0.1 - random() * jitter * 2, n * course, item.width - 0.06],
          random()
        );
        y += n * course;
      }
      // The nine lots of June 1891 keep a level top: their own deals are drawn over them when the story is told.
      if (!item.lot && random() < 0.7) {
        const piece = PIECES[item.kind].wide + 0.02,
          count = 2 + Math.floor(random() * (item.width / piece - 3)),
          wide = count * piece,
          side = random() < 0.5 ? -1 : 1;
        block(
          built,
          look,
          { at, way },
          item.kind,
          [(random() - 0.5) * 0.14, y, side * ((item.width - 0.06) / 2 - wide / 2)],
          [item.length - 0.16, course * (random() < 0.4 ? 2 : 1), wide],
          random()
        );
      }
      const group = new THREE.Group();
      group.position.set(item.x, ground, item.z);
      group.rotation.y = item.angle;
      scene.add(group);
      for (const u of lite ? [0] : [-0.38, 0, 0.38])
        box(group, u * item.length, -0.06, 0, lite ? item.length * 0.8 : 0.22, 0.3, item.width - 0.1, m.wood);
    }

  // Open barges, pointed at the bow and square at the stern, with the timber low in the hold. They float in the held river
  // and lift when the tide rises above it (userData.tidalRest: metres above low water).
  const form = wharf.bargeForm,
    low = form.bed,
    afloat = { tidalFloat: true, tidalRest: form.bed + form.draught - wharf.lowWater },
    painted = (color) => {
      const material = m.wood.clone();
      material.color.set(color);
      Object.assign(material.userData, afloat);
      return material;
    },
    [hull, deck, hold] = ['#332c28', '#8f8576', '#2b241e'].map(painted),
    cargo = { ends: timber(ends, TINTS[1], afloat), edges: timber(edges, TINTS[1], afloat) },
    cargoLogs = { ends: timber(logEnds, LOGS[0], afloat), sides: timber(logSides, LOGS[1], afloat) };
  wharf.barges.forEach((b, n) => {
    const g = new THREE.Group(),
      [l, w] = [form.length / 2, form.width / 2],
      high = 1.5,
      turned = n % 2 ? Math.PI : 0;
    g.position.set(b.x, low, b.z);
    g.rotation.y = b.angle + turned;
    scene.add(g);
    const outline = (grow) => {
      const p = new THREE.Shape(),
        [x, z] = [l + grow, w + grow];
      p.moveTo(-x, -z * 0.82);
      p.quadraticCurveTo(-x + 2, -z, -x + 5, -z);
      p.lineTo(x - 6.5, -z);
      p.quadraticCurveTo(x - 1.5, -z * 0.86, x, 0);
      p.quadraticCurveTo(x - 1.5, z * 0.86, x - 6.5, z);
      p.lineTo(-x + 5, z);
      p.quadraticCurveTo(-x + 2, z, -x, z * 0.82);
      p.closePath();
      return p;
    };
    const solid = (shape, depth, y, material) => {
      const mesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: lite ? 3 : 8 }),
        material
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = y;
      g.add(mesh);
    };
    solid(outline(0), high, 0, hull);
    solid(outline(0.05), 0.1, high, deck);
    // The hold, inside a low coaming.
    const [from, to, side] = [-l + 3, l - 5.6, w - 0.62],
      long = to - from,
      mid = (from + to) / 2,
      top = high + 0.1;
    box(g, mid, top, 0, long, 0.03, side * 2, hold).userData.liteKeep = true;
    for (const e of [-1, 1]) {
      box(g, mid, top, e * side, long + 0.2, 0.42, 0.1, deck).userData.liteKeep = true;
      box(g, mid + (e * long) / 2, top, 0, 0.1, 0.42, side * 2, deck).userData.liteKeep = true;
      box(g, e < 0 ? -l + 0.7 : l - 1.6, top, 0, 0.22, 0.5, 0.22, hull).userData.liteKeep = true;
    }
    box(g, -l - 0.14, 0.1, 0, 0.22, high + 0.7, 0.12, hull).userData.liteKeep = true; // the rudder
    const place = frame(b.x, b.z, b.angle + turned),
      { thick } = PIECES.deals;
    if (b.load === 'deals')
      for (let bay = 0; bay < 3; bay++)
        block(built, cargo, place, 'deals', [mid + (bay - 1) * 3.95 + (random() - 0.5) * 0.15, low + top, (random() - 0.5) * 0.1], [3.81, (3 + Math.floor(random() * 6)) * (thick + GAP), side * 1.8], random()); // prettier-ignore
    if (b.load === 'logs')
      for (let k = 0; k < 6; k++)
        log(built, cargoLogs, place, [mid + (random() - 0.5) * 1.6, low + top + 0.2, (k - 2.5) * 0.57], 8.6 + random() * 1.4, 0.26, random, false, lite); // prettier-ignore
  });
  // Rafts of logs across the water, held by chains laid over them.
  const floating = { tidalFloat: true, tidalRest: wharf.raftForm.heldWater - wharf.lowWater },
    raftLogs = { ends: timber(logEnds, LOGS[1], floating), sides: timber(logSides, LOGS[2], floating) },
    chain = m.iron.clone();
  Object.assign(chain.userData, floating);
  for (const f of wharf.rafts) {
    const place = frame(f.x, f.z, f.angle),
      size = wharf.raftForm.log,
      y = wharf.raftForm.heldWater - size * 0.1; // a little more than half under
    for (let k = 0; k < f.logs; k++)
      log(built, raftLogs, place, [(random() - 0.5) * 1.1, y, (k - (f.logs - 1) / 2) * (size + 0.03)], wharf.raftForm.length - random() * 1.2, (size / 2) * (0.85 + random() * 0.15), random, false, lite); // prettier-ignore
    const g = new THREE.Group();
    g.position.set(f.x, wharf.raftForm.heldWater - size * 0.6, f.z);
    g.rotation.y = f.angle;
    scene.add(g);
    for (const e of [-0.32, 0.32])
      box(g, e * wharf.raftForm.length, size, 0, 0.07, 0.06, f.logs * (size + 0.03), chain);
  }
  toMeshes(THREE, scene, built);

  // The steam cranes: a truck on the wharf rails, an upright boiler behind the post and a braced jib over the water. The
  // farther one has a wooden house, as in the view of 1895.
  for (const c of wharf.cranes) {
    const ground = level(c.x, c.z) + 0.1,
      truck = new THREE.Group(),
      crane = new THREE.Group();
    for (const [g, angle] of [
      [truck, c.road],
      [crane, c.heading],
    ]) {
      g.position.set(c.x, ground, c.z);
      g.rotation.y = angle;
      scene.add(g);
    }
    const add = (parent, geometry, material, x, y, z) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        mesh.userData.liteKeep = true;
        parent.add(mesh);
        return mesh;
      },
      beam = (a, b, radius) => {
        const from = new THREE.Vector3(...a),
          to = new THREE.Vector3(...b),
          mesh = add(
            crane,
            new THREE.CylinderGeometry(radius, radius, from.distanceTo(to), lite ? 5 : 8),
            m.iron,
            0,
            0,
            0
          );
        mesh.position.copy(from).add(to).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
      };
    add(truck, new THREE.BoxGeometry(3.3, 0.3, 1.9), m.iron, 0, 0.75, 0);
    for (const x of [-1, 1])
      for (const z of [-0.72, 0.72])
        add(truck, new THREE.CylinderGeometry(0.36, 0.36, 0.12, lite ? 8 : 16), m.iron, x, 0.42, z).rotation.x =
          Math.PI / 2;
    add(crane, new THREE.CylinderGeometry(0.8, 0.8, 0.14, 16), m.iron, 0, 0.97, 0);
    add(crane, new THREE.BoxGeometry(3, 0.2, 1.8), m.iron, -0.5, 1.12, 0);
    const [reach, tip] = [c.jibReach, c.jibTipHeight];
    if (c.house) {
      box(crane, -0.85, 1.22, 0, 2.1, 2.1, 1.9, m.wood).userData.liteKeep = true;
      box(crane, -0.85, 3.32, 0, 2.5, 0.12, 2.2, m.dark).userData.liteKeep = true;
      for (const s of [-1, 1]) box(crane, -0.6, 2.2, s * 0.96, 0.8, 0.7, 0.03, m.dark);
      add(crane, new THREE.CylinderGeometry(0.13, 0.13, 1, 10), m.iron, -1.5, 3.9, 0);
    } else {
      add(crane, new THREE.CylinderGeometry(0.5, 0.5, 1.7, 14), m.iron, -1.4, 2.05, 0);
      add(crane, new THREE.CylinderGeometry(0.12, 0.12, 1.3, 10), m.iron, -1.4, 3.5, 0);
      add(crane, new THREE.CylinderGeometry(0.28, 0.28, 1.2, 14), m.wood, 0.1, 1.7, 0).rotation.x = Math.PI / 2; // the drum
    }
    for (const s of [-0.5, 0.5]) {
      beam([0.7, 1.2, s], [reach, tip, s * 0.25], 0.09);
      beam([-0.1, 3.4, s * 0.8], [reach, tip, s * 0.25], 0.03);
      if (c.house) continue;
      beam([-0.1, 1.2, s], [-0.1, 3.4, s * 0.8], 0.08);
      beam([-0.1, 3.4, s * 0.8], [-1.8, 1.2, s], 0.05);
    }
    for (const t of [0.25, 0.5, 0.75]) {
      const x = 0.7 + (reach - 0.7) * t,
        y = 1.2 + (tip - 1.2) * t,
        s = 0.5 * (1 - 0.75 * t);
      beam([x, y, -s], [x, y, s], 0.045);
    }
    beam([reach, tip, 0], [reach, 2.6, 0], 0.03);
    add(crane, new THREE.BoxGeometry(0.16, 0.3, 0.12), m.iron, reach, 2.5, 0);
  }

  // The board over the mill roofs.
  const sign = wharf.nameBoard,
    board = new THREE.Group(),
    lettering = canvasTexture(THREE, 768, 256, (g) => {
      g.fillStyle = '#e9e2d0';
      g.fillRect(0, 0, 768, 256);
      g.strokeStyle = g.fillStyle = '#2b2620';
      g.lineWidth = 10;
      g.strokeRect(8, 8, 752, 240);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      sign.lines.forEach((line, k) => {
        g.font = `bold ${[50, 104, 64][k]}px serif`;
        g.fillText(line, 384, [46, 124, 210][k], 700);
      });
    }),
    face = new THREE.Mesh(new THREE.PlaneGeometry(sign.width, sign.height), timber(lettering, '#ffffff'));
  board.position.set(sign.x, 0.12, sign.z);
  board.rotation.y = sign.angle;
  scene.add(board);
  face.position.set(0, sign.bottom + sign.height / 2, 0.09);
  face.userData.liteKeep = true;
  board.add(face);
  box(board, 0, sign.bottom, 0, sign.width + 0.2, sign.height, 0.12, m.wood).userData.liteKeep = true;
  for (const e of [-1, 1]) box(board, e * (sign.width / 2 - 0.4), 3, -0.12, 0.16, sign.bottom - 2, 0.16, m.wood);

  // Square brick chimneys with a stepped cap, on the gable of the kilns.
  for (const k of wharf.kilns) {
    const g = new THREE.Group(),
      foot = level(k.x, k.z),
      w = k.width;
    g.position.set(k.x, foot, k.z);
    g.rotation.y = k.angle;
    scene.add(g);
    for (const [y, high, wide] of [
      [0, k.top - 0.75, w],
      [k.top - 0.75, 0.16, w + 0.14],
      [k.top - 0.59, 0.16, w + 0.28],
      [k.top - 0.43, 0.28, w + 0.12],
    ])
      box(g, 0, y, 0, wide, high, wide, m.brick).userData.liteKeep = true;
  }
  return {
    stacks,
    barges: wharf.barges.length,
    chimneys: wharf.kilns.length,
    rafts: wharf.rafts.length,
    cranes: wharf.cranes.length,
  };
}
