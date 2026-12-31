// The Triangle Camp of July 1906 at Plaistow: a stop of the flood and work story shows it (goods.js). It stands in the field
// where it stood, between Northern Road and Western Road. Rebuilt after a photograph of 24 July 1906 and the newspapers: the
// stones that spell the name, the painted fence, the shelter of poles and canvas, the dug ground. Where in the field each of
// them stood, which fence it was, the size of the shelter and where each man stands are our guess. No likenesses.
import { createRandom } from '../lib/prng.js';
import { makeMen } from './men.js';

const AT = [1998, 5.13, -205], // the foot of the fence, in scene metres
  TURN = 1.71; // the camp faces east, away from the backs of Northern Road

export function raiseCamp({ engine, wanted }) {
  if (!wanted()) return null;
  const { THREE, scene } = engine,
    rnd = createRandom(1906),
    // The water's reflections leave out this name, and show it again afterwards (world.js).
    camp = Object.assign(new THREE.Group(), { name: 'explanation' }),
    made = [],
    keep = (o) => (made.push(o), o),
    picture = (w, h, draw) => {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      draw(c.getContext('2d'), c);
      const t = keep(new THREE.CanvasTexture(c));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    },
    stuff = (more) => keep(new THREE.MeshStandardMaterial({ roughness: 0.95, ...more })),
    add = (geometry, material, [x, y, z] = [0, 0, 0], shadow = true) => {
      const mesh = new THREE.Mesh(keep(geometry), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      camp.add(mesh);
      return mesh;
    },
    many = (geometry, material, list, set, shadow = true) => {
      const mesh = keep(new THREE.InstancedMesh(keep(geometry), material, list.length)),
        at = new THREE.Object3D(),
        tint = new THREE.Color();
      list.forEach((item, i) => {
        at.rotation.set(0, 0, 0);
        at.scale.set(1, 1, 1);
        set(at, item);
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
        const v = 0.8 + rnd() * 0.35;
        mesh.setColorAt(i, tint.setRGB(v, v, v));
      });
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      camp.add(mesh);
    };
  camp.position.set(...AT);
  camp.rotation.y = TURN;

  // The ground: trodden gravel and dry grass, and a square dug in four triangles (x 12 to 36, z 8 to 32), here in 64 by 44 metres
  const WIDE = 64,
    DEEP = 44,
    PLOT = [12, 8, 24]; // its near corner and its side
  const ground = picture(1536, 1056, (g, c) => {
    const s = 24, // pixels to a metre
      X = (x) => (x + 24) * s,
      Z = (z) => z * s;
    for (let i = 0; i < 60000; i++) {
      const x = rnd() * c.width,
        y = rnd() * c.height,
        edge = Math.min(x, c.width - x, c.height - y) / 170;
      if (edge < rnd()) continue;
      const v = rnd();
      g.fillStyle = `hsla(${32 + v * 18} ${12 + v * 10}% ${20 + rnd() * 17}% / ${0.3 + rnd() * 0.45})`;
      g.beginPath();
      g.ellipse(x, y, 1 + rnd() ** 3 * 13, 1 + rnd() ** 3 * 7, rnd() * 3, 0, 7);
      g.fill();
    }
    const [px, pz, side] = PLOT,
      mid = [px + side / 2, pz + side / 2],
      corners = [
        [px, pz],
        [px + side, pz],
        [px + side, pz + side],
        [px, pz + side],
      ];
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % 4],
        inward = (p) => [p[0] + (px + side / 2 - p[0]) * 0.05, p[1] + (pz + side / 2 - p[1]) * 0.05],
        shift = [(a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1]].map((v) => v * 0.07),
        three = [inward(a), inward(b), mid].map(([x, z]) => [X(x + shift[0]), Z(z + shift[1])]);
      g.save();
      g.beginPath();
      three.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.clip();
      g.fillStyle = '#40342a';
      g.fillRect(0, 0, c.width, c.height);
      for (let k = 0; k < 9000; k++) {
        g.fillStyle = `hsl(28 ${14 + rnd() * 12}% ${11 + rnd() * 17}%)`;
        g.fillRect(X(px) + rnd() * side * s, Z(pz) + rnd() * side * s, 2 + rnd() * 8, 2 + rnd() * 5);
      }
      g.restore();
    });
  });
  add(
    new THREE.PlaneGeometry(WIDE, DEEP).rotateX(-Math.PI / 2),
    stuff({
      map: ground,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -6,
    }),
    [8, 0.1, DEEP / 2],
    false
  );

  // Young cabbages in rows, in the two triangles planted first
  {
    const [px, pz, side] = PLOT,
      plants = [];
    for (let z = pz + 1; z < pz + side - 1; z += 0.95)
      for (let x = px + 1; x < px + side - 1; x += 0.7) {
        const u = x - px - side / 2,
          v = z - pz - side / 2;
        if (Math.abs(u) < Math.abs(v) + 1 || rnd() < 0.08) continue;
        plants.push([x + rnd() * 0.12, z + rnd() * 0.12]);
      }
    many(
      new THREE.IcosahedronGeometry(0.15, 0),
      stuff({ color: '#4d6646', flatShading: true }),
      plants,
      (o, [x, z]) => {
        o.position.set(x, 0.17, z);
        o.rotation.y = rnd() * 6;
        o.scale.set(1.1, 0.6 + rnd() * 0.3, 1.1);
      }
    );
  }

  // TRIANGLE CAMP in whitewashed stones, to be read from in front
  {
    const stones = [],
      word = (text, left, z, wide, deep) => {
        const c = Object.assign(document.createElement('canvas'), { width: 400, height: 60 }),
          g = c.getContext('2d', { willReadFrequently: true });
        g.font = 'bold 60px Arial, sans-serif';
        g.textBaseline = 'alphabetic';
        const w = g.measureText(text).width;
        g.setTransform(400 / w, 0, 0, 1.3, 0, 0);
        g.fillText(text, 0, 45);
        const { data } = g.getImageData(0, 0, 400, 60),
          step = 0.17;
        for (let a = 0; a < wide; a += step)
          for (let b = 0; b < deep; b += step)
            if (data[(Math.min(59, Math.floor((b / deep) * 60)) * 400 + Math.floor((a / wide) * 400)) * 4 + 3] > 120)
              stones.push([left + a + rnd() * 0.05, z + b + rnd() * 0.05]);
      };
    word('TRIANGLE', -5.5, 9.4, 13.5, 1.9);
    word('CAMP', -5.5, 12.6, 8.4, 2.1);
    many(
      new THREE.IcosahedronGeometry(0.115, 0),
      stuff({ color: '#dcd9cf', flatShading: true }),
      stones,
      (o, [x, z]) => {
        o.position.set(x, 0.13, z);
        o.rotation.set(rnd() * 3, rnd() * 3, 0);
        o.scale.set(1.1, 0.7, 1);
      }
    );
  }

  // The fence of tarred boards with the painted question, and a length of old brick wall
  {
    const boards = picture(1024, 128, (g) => {
      for (let i = 0; i < 64; i++) {
        g.fillStyle = `hsl(28 8% ${11 + rnd() * 8}%)`;
        g.fillRect(i * 16, 0, 15, 128);
      }
    });
    boards.wrapS = THREE.RepeatWrapping;
    boards.repeat.x = 3;
    const wood = stuff({ map: boards });
    add(new THREE.BoxGeometry(29, 1.9, 0.08), wood, [-7.5, 0.95, 0]);
    add(new THREE.BoxGeometry(26, 1.9, 0.08), wood, [27, 0.95, 0]);
    const paint = picture(2048, 160, (g, c) => {
      g.font = 'bold 118px Arial, sans-serif';
      g.fillStyle = '#e4e1d6';
      let x = 20;
      for (const letter of 'WHAT WILL THE HARVEST BE ?') {
        g.save();
        g.translate(x, 122 + (rnd() - 0.5) * 12);
        g.rotate((rnd() - 0.5) * 0.06);
        g.fillText(letter, 0, 0);
        g.restore();
        x += g.measureText(letter).width + 3;
      }
      g.globalCompositeOperation = 'destination-out'; // worn along the joints of the boards
      for (let i = 0; i < c.width; i += 34) g.fillRect(i, 0, 1.5, 160);
    });
    add(new THREE.PlaneGeometry(13, 1.02), stuff({ map: paint, transparent: true }), [-0.2, 1.12, 0.06], false);
    const bricks = picture(512, 192, (g) => {
      g.fillStyle = '#57514a';
      g.fillRect(0, 0, 512, 192);
      for (let r = 0; r < 32; r++)
        for (let i = -1; i < 27; i++) {
          g.fillStyle = `hsl(${20 + rnd() * 16} ${12 + rnd() * 10}% ${17 + rnd() * 11}%)`;
          g.fillRect(i * 20 + (r % 2) * 10, r * 6, 19, 5);
        }
    });
    add(new THREE.BoxGeometry(7, 2.5, 0.25), stuff({ map: bricks }), [10.5, 1.25, 0]);
  }

  // The “Triangle Hotel”: canvas over poles, open in front
  {
    const [x0, x1, back, front] = [14.5, 21, 1.2, 5.2],
      sail = new THREE.PlaneGeometry(x1 - x0 + 0.8, 4.7, 14, 8),
      p = sail.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = p.getY(i) / 4.7 + 0.5; // 0 at the back
      const post = Math.abs(Math.cos(((u + 3.25) / 6.5) * Math.PI * 3));
      p.setXYZ(
        i,
        u,
        1.35 + v * 1.05 - 0.16 * (1 - post) * Math.sin(v * Math.PI) + (rnd() - 0.5) * 0.04,
        back - 0.3 + v * 4.6
      );
    }
    sail.computeVertexNormals();
    const canvas = stuff({ color: '#8f8874', side: THREE.DoubleSide });
    add(sail, canvas, [(x0 + x1) / 2, 0, 0]);
    add(new THREE.PlaneGeometry(x1 - x0, 1.4, 1, 1), canvas, [(x0 + x1) / 2, 0.7, back]);
    for (const x of [x0, x1]) {
      const side = new THREE.BufferGeometry();
      side.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [x, 0, back, x, 0, front, x, 2.3, front, x, 0, back, x, 2.3, front, x, 1.4, back],
          3
        )
      );
      side.computeVertexNormals();
      add(side, canvas);
    }
    const pole = stuff({ color: '#6b5a42' });
    for (const x of [x0, x0 + 2.17, x0 + 4.33, x1])
      add(new THREE.CylinderGeometry(0.045, 0.055, 2.5, 6), pole, [x, 1.25, front]);
    // straw to sleep on, and a box or two to sit on
    add(new THREE.BoxGeometry(5.6, 0.22, 1.8), stuff({ color: '#8d7c4f' }), [(x0 + x1) / 2, 0.11, back + 1.1]);
    for (const [x, z] of [
      [15.4, 5.9],
      [18.2, 6.3],
    ])
      add(new THREE.BoxGeometry(0.6, 0.42, 0.42), pole, [x, 0.21, z]).rotation.y = x;
  }

  // The men: jackets, waistcoats and shirts
  const crews = [
      makeMen(THREE),
      makeMen(THREE, { sleeves: '#a8a393', body: '#3a3630' }),
      makeMen(THREE, { sleeves: '#a8a393', body: '#a09a88' }),
    ],
    size = () => 0.95 + rnd() * 0.09,
    turned = () => (rnd() - 0.5) * 0.5;
  [
    { stand: [[-3.6, 8], [-0.4, 7.7], [5.6, 7.9], [16.6, 6.6, 0.6]], watch: [[2.4, 7.8], [8.4, 7.6]], shoulder: [[10.1, 8.1]] },
    { stand: [[-2, 7.8], [3.9, 8]], watch: [[-5.1, 7.7], [19.6, 6.3, -0.5]], dig: [[25.5, 13, 1.2], [21.5, 25, -2]] },
    { stand: [[1.1, 8]], fork: [[7, 8, 0.1]], dig: [[27.5, 11, 2.6]], bend: [[17.2, 21, 1.4]], push: [[13.5, 12.6, 0.9]] },
  ].forEach((places, i) => {
    const set = {};
    for (const [pose, list] of Object.entries(places))
      set[pose] = list.map(([x, z, way = turned()]) => [x, 0.1, z, way, size()]);
    crews[i].crowd(set, camp, rnd);
  }); // prettier-ignore

  scene.add(camp);
  const redraw = () => {
    engine.renderer.shadowMap.needsUpdate = true;
    engine.invalidate();
  };
  redraw();
  return {
    end() {
      scene.remove(camp);
      crews.forEach((c) => c.dispose());
      made.forEach((o) => o.dispose());
      redraw();
    },
  };
}
