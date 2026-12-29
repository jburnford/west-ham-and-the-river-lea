// The New Imperial Saw Mills: stacks of deals over the ground marked as timber on the 1893 plan, the steam crane at the
// wharf, laden boats and the kiln chimneys. Data: docs/data/factory-yards.json, from data/maps/sawmill-wharf.json, which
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
  let stacks = 0;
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

  // Boats: a low timber hull with the deals stacked above it in four bays. They lie on the mud and lift when the
  // tide passes their draught (userData.tidalRest: metres above low water).
  const form = wharf.bargeForm,
    low = form.bed,
    afloat = { tidalFloat: true, tidalRest: form.bed + form.draught - wharf.lowWater };
  const hull = m.wood.clone();
  hull.color.set('#3b3029');
  Object.assign(hull.userData, afloat);
  const rail = hull.clone();
  rail.color.set('#6b3a2c');
  const float = { ends: timber(ends, TINTS[1], afloat), edges: timber(edges, TINTS[1], afloat) };
  for (const b of wharf.barges) {
    const g = new THREE.Group(),
      [l, w] = [form.length / 2, form.width / 2],
      s = new THREE.Shape();
    g.position.set(b.x, low, b.z);
    g.rotation.y = b.angle;
    scene.add(g);
    const outline = (grow) => {
      const p = new THREE.Shape();
      p.moveTo(-l + 3, -w - grow);
      p.lineTo(l - 3, -w - grow);
      p.quadraticCurveTo(l + grow, -w - grow, l + grow, 0);
      p.quadraticCurveTo(l + grow, w + grow, l - 3, w + grow);
      p.lineTo(-l + 3, w + grow);
      p.quadraticCurveTo(-l - grow, w + grow, -l - grow, 0);
      p.quadraticCurveTo(-l - grow, -w - grow, -l + 3, -w - grow);
      return p;
    };
    s.copy(outline(0));
    const solid = (shape, depth, y, material) => {
      const mesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: lite ? 3 : 8 }),
        material
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = y;
      g.add(mesh);
    };
    solid(s, 0.98, 0, hull);
    solid(outline(0.06), 0.12, 0.8, rail);
    for (const e of [-1, 1]) {
      box(g, e * (l - 1), 0.98, 0, 0.24, 0.42, 0.24, hull).userData.liteKeep = true;
      box(g, e * (l - 2.2), 0.98, 0, 0.9, 0.07, 1.5, rail);
    }
    if (!b.laden) continue;
    const { at, way } = frame(b.x, b.z, b.angle),
      { thick, wide } = PIECES.deals,
      across = form.dealsWide * (wide + 0.02);
    for (let bay = 0; bay < 4; bay++) {
      const courses = form.courses + Math.round((random() - 0.5) * 4),
        lower = courses - 4;
      block(
        built,
        float,
        { at, way },
        'deals',
        [(bay - 1.5) * 3.95, low + 0.98, 0],
        [3.81, lower * (thick + GAP), across],
        random()
      );
      // The last courses, laid less carefully.
      for (let k = 0; k < (lite ? 1 : 2); k++)
        block(
          built,
          float,
          frame(b.x + (random() - 0.5) * 0.2, b.z + (random() - 0.5) * 0.2, b.angle + (random() - 0.5) * 0.02),
          'deals',
          [(bay - 1.5) * 3.95 + (random() - 0.5) * 0.4, low + 0.98 + (lower + k * 2) * (thick + GAP), 0],
          [3.7, 2 * (thick + GAP), across * (0.92 - k * 0.2 * random())],
          random()
        );
    }
  }
  toMeshes(THREE, scene, built);

  // The steam crane: a turntable on a round base, an upright boiler behind the post and a braced jib over the water.
  const c = wharf.crane,
    ground = level(c.x, c.z),
    crane = new THREE.Group(),
    add = (geometry, material, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.userData.liteKeep = true;
      crane.add(mesh);
      return mesh;
    },
    beam = (a, b, radius) => {
      const from = new THREE.Vector3(...a),
        to = new THREE.Vector3(...b),
        mesh = add(new THREE.CylinderGeometry(radius, radius, from.distanceTo(to), lite ? 5 : 8), m.iron, 0, 0, 0);
      mesh.position.copy(from).add(to).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
    };
  crane.position.set(c.x, ground, c.z);
  crane.rotation.y = c.heading;
  scene.add(crane);
  add(new THREE.CylinderGeometry(c.baseRadius, c.baseRadius + 0.1, 0.55, 20), m.stone, 0, 0.25, 0);
  add(new THREE.CylinderGeometry(1.25, 1.25, 0.16, 20), m.iron, 0, 0.6, 0);
  add(new THREE.BoxGeometry(3.2, 0.24, 1.8), m.iron, -0.5, 0.8, 0);
  add(new THREE.CylinderGeometry(0.52, 0.52, 1.9, 16), m.iron, -1.45, 1.85, 0);
  add(new THREE.CylinderGeometry(0.12, 0.12, 1.5, 10), m.iron, -1.45, 3.5, 0);
  add(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 14), m.wood, 0.1, 1.45, 0).rotation.x = Math.PI / 2; // the drum
  const [reach, tip] = [c.jibReach, c.jibTipHeight];
  for (const s of [-0.55, 0.55]) {
    beam([0.9, 0.95, s], [reach, tip, s * 0.2], 0.1);
    beam([-0.2, 0.9, s], [-0.2, 3.7, s * 0.8], 0.09);
    beam([-0.2, 3.7, s * 0.8], [reach, tip, s * 0.2], 0.03);
    beam([-0.2, 3.7, s * 0.8], [-1.95, 0.9, s], 0.05);
  }
  for (const t of [0.25, 0.5, 0.75])
    beam([0.9 + (reach - 0.9) * t, 0.95 + (tip - 0.95) * t, -0.55 * (1 - 0.8 * t)], [0.9 + (reach - 0.9) * t, 0.95 + (tip - 0.95) * t, 0.55 * (1 - 0.8 * t)], 0.05); // prettier-ignore
  beam([reach, tip, 0], [reach, 3.4, 0], 0.025);
  add(new THREE.BoxGeometry(0.16, 0.3, 0.12), m.iron, reach, 3.3, 0);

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
  return { stacks, barges: wharf.barges.length, chimneys: wharf.kilns.length, crane: [c.x, c.z] };
}
