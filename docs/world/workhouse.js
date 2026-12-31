// The West Ham Union workhouse at Leytonstone, on the ground where it stood: world.js raises it as the reader comes near.
// Plan from the Ordnance Survey of the 1890s, front after a later photograph. Data and what is guessed: scripts/build_workhouse.py.
import { fetchRetry } from './stream.js';

let data;

export async function raiseWorkhouse({ engine, wanted }) {
  data ??= fetchRetry(new URL('../data/workhouse.json', import.meta.url)).then((r) => r.json());
  const plan = await data.catch((error) => ((data = null), Promise.reject(error)));
  if (!wanted()) return null;
  const { THREE, scene } = engine,
    solid = [], // the walls, for a walker
    group = Object.assign(new THREE.Group(), { name: 'workhouse' }),
    made = [],
    keep = (o) => (made.push(o), o),
    chance = (n) => Math.abs(Math.sin(n * 127.1 + 3.7) * 43758.5453) % 1,
    picture = (w, h, draw, repeat) => {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      draw(c.getContext('2d'));
      const t = keep(new THREE.CanvasTexture(c));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    },
    plain = (color, more) => keep(new THREE.MeshStandardMaterial({ color, roughness: 0.95, ...more })),
    add = (geometry, material, shadow = true) => {
      const mesh = new THREE.Mesh(keep(geometry), material);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    },
    shape = (position, uv) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      return g;
    };

  // Stock brick: 24 courses of 75 mm, 8 bricks of 225 mm across, darkened by smoke
  const brick = picture(
    256,
    256,
    (g) => {
      g.fillStyle = '#6d675d';
      g.fillRect(0, 0, 256, 256);
      const h = 256 / 24;
      for (let r = 0; r < 24; r++)
        for (let i = 0; i < 9; i++) {
          const v = chance(r * 31 + (i % 8) * 7),
            x = (i - (r % 2) / 2) * 32;
          g.fillStyle = `hsl(${24 + v * 14} ${11 + v * 9}% ${25 + chance(r * 17 + (i % 8) * 3) * 11}%)`;
          g.fillRect(x + 1, r * h + 1, 30, h - 2);
        }
    },
    true
  );
  const slate = picture(
    256,
    256,
    (g) => {
      for (let r = 0; r < 16; r++)
        for (let i = 0; i < 9; i++) {
          g.fillStyle = `hsl(215 7% ${29 + chance(r * 13 + (i % 8) * 5) * 8}%)`;
          g.fillRect((i - (r % 2) / 2) * 32, r * 16, 31, 15);
        }
    },
    true
  );
  const sash = picture(64, 116, (g) => {
    g.fillStyle = '#cfcabb';
    g.fillRect(0, 0, 64, 116);
    for (let r = 0; r < 4; r++)
      for (let i = 0; i < 3; i++) {
        g.fillStyle = ['#20262a', '#2a3134', '#1b2124'][(r * 2 + i) % 3];
        g.fillRect(5 + i * 19, 5 + r * 27 + (r > 1 ? 2 : 0), 16, 24);
      }
  });

  // Walls
  {
    const p = [],
      uv = [];
    const side = (x0, z0, x1, z1, a0, a1, b0, b1, flip) => {
      const long = Math.hypot(x1 - x0, z1 - z0) / 1.8,
        A = [x0, a0, z0, 0, a0 / 1.8],
        B = [x1, b0, z1, long, b0 / 1.8],
        C = [x1, b1, z1, long, b1 / 1.8],
        D = [x0, a1, z0, 0, a1 / 1.8];
      for (const v of flip ? [A, C, B, A, D, C] : [A, B, C, A, C, D]) (p.push(v[0], v[1], v[2]), uv.push(v[3], v[4]));
    };
    for (const [x0, z0, x1, z1, y0, y1, nx, nz] of plan.walls)
      side(x0, z0, x1, z1, y0, y1, y0, y1, (z1 - z0) * nx - (x1 - x0) * nz > 0);
    // The walls round the grounds and between the yards, with a coping
    const coping = [];
    for (const row of [...plan.boundary, ...plan.yards]) {
      const high = row.at(-1);
      for (let i = 0; i < row.length - 2; i++) {
        const [a, b] = [row[i], row[i + 1]],
          k = 0.17 / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1),
          [ox, oz] = [(b[1] - a[1]) * k, -(b[0] - a[0]) * k];
        side(a[0] + ox, a[1] + oz, b[0] + ox, b[1] + oz, a[2] - 0.4, a[2] + high, b[2] - 0.4, b[2] + high, true);
        side(a[0] - ox, a[1] - oz, b[0] - ox, b[1] - oz, a[2] - 0.4, a[2] + high, b[2] - 0.4, b[2] + high, false);
        const top = (q, s, m = 1.35) => [q[0] + s * ox * m, q[2] + high + 0.04, q[1] + s * oz * m];
        coping.push(...top(a, 1), ...top(b, -1), ...top(b, 1), ...top(a, 1), ...top(a, -1), ...top(b, -1));
      }
    }
    solid.push(...p);
    add(shape(p, uv), keep(new THREE.MeshStandardMaterial({ map: brick, roughness: 0.95, side: THREE.DoubleSide })));
    add(shape(coping), plain('#8a857a', { side: THREE.DoubleSide }), false);
  }
  // Roofs
  {
    const p = plan.roofs,
      uv = [];
    for (let i = 0; i < p.length; i += 9) {
      const n = new THREE.Vector3(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2])
          .cross(new THREE.Vector3(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]))
          .normalize(),
        flat = Math.hypot(n.x, n.z) || 1;
      if (flat < 0.05 || flat === 1) n.set(0, n.y, 1); // the flat strip along a ridge
      for (let k = 0; k < 9; k += 3) {
        const [x, z] = [p[i + k], p[i + k + 2]];
        uv.push((x * n.z - z * n.x) / (flat || 1) / 3, -(x * n.x + z * n.z) / flat / 3);
      }
    }
    add(
      shape(p, uv),
      keep(new THREE.MeshStandardMaterial({ map: slate, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }))
    );
  }
  const over = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide };
  add(shape(plan.gravel), plain('#6a6356', over), false);
  add(shape(plan.road), plain('#5a544a', over), false);

  // Windows, each with a pale sill
  const at = new THREE.Object3D(),
    many = (geometry, material, list, place, shadow = false) => {
      const mesh = keep(new THREE.InstancedMesh(keep(geometry), material, list.length));
      list.forEach((item, i) => {
        at.rotation.set(0, 0, 0);
        at.scale.set(1, 1, 1);
        place(item, i);
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
      });
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
      return mesh;
    },
    white = plain('#c9c4b6'),
    pale = plain('#c9c4b6', { side: THREE.DoubleSide }),
    [bx0, bz0, bx1, bz1, nx, nz, , floor] = plan.bay,
    middle = [(bx0 + bx1) / 2, (bz0 + bz1) / 2],
    turn = Math.atan2(nx, nz),
    // the middle of the bay is dressed by hand below
    panes = plan.windows.filter(([x, , z]) => Math.hypot(x - middle[0], z - middle[1]) > 2.6);
  many(
    new THREE.PlaneGeometry(1, 1),
    keep(new THREE.MeshStandardMaterial({ map: sash, roughness: 0.4 })),
    panes,
    ([x, y, z, a, w, h]) => {
      at.position.set(x, y, z);
      at.rotation.y = a;
      at.scale.set(w, h, 1);
    }
  );
  many(new THREE.BoxGeometry(1.25, 0.12, 0.2), white, panes, ([x, y, z, a, , h]) => {
    at.position.set(x, y - h / 2 - 0.06, z);
    at.rotation.y = a;
  });
  const stack = keep(new THREE.MeshStandardMaterial({ map: brick, roughness: 0.95 }));
  many(new THREE.BoxGeometry(0.75, 1, 1.9), stack, plan.chimneys, ([x, y, z, a, h]) => {
    at.position.set(x, y + h / 2, z);
    at.rotation.y = a;
    at.scale.y = h;
  }, true); // prettier-ignore
  many(
    new THREE.CylinderGeometry(0.13, 0.17, 0.75, 7),
    plain('#8d5b43'),
    plan.chimneys.flatMap((c) => [-0.62, -0.2, 0.22, 0.64].map((o) => [c, o])),
    ([[x, y, z, a, h], o]) => at.position.set(x + Math.sin(a) * o, y + h + 0.35, z + Math.cos(a) * o)
  );

  // The middle bay of the front, turned to face as it did: doorway, bands, tall window, round window and pediment
  const front = new THREE.Group(),
    box = (w, h, d, x, y, z, material = white) => {
      const mesh = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      front.add(mesh);
    },
    glass = plain('#22282b', { roughness: 0.4 }),
    gable = (wide, high, x, y, z, turned, to) => {
      const s = new THREE.Shape([
          new THREE.Vector2(-wide / 2, 0),
          new THREE.Vector2(wide / 2, 0),
          new THREE.Vector2(0, high),
        ]),
        face = new THREE.Mesh(keep(new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false })), stack),
        rim = [
          [0, 0, wide + 0.5, 0],
          [-wide / 4, high / 2, Math.hypot(wide / 2, high) + 0.3, Math.atan2(high, wide / 2)],
          [wide / 4, high / 2, Math.hypot(wide / 2, high) + 0.3, -Math.atan2(high, wide / 2)],
        ],
        whole = new THREE.Group();
      face.castShadow = true;
      whole.add(face);
      for (const [px, py, long, tilt] of rim) {
        const bar = new THREE.Mesh(keep(new THREE.BoxGeometry(long, 0.3, 1.1)), white);
        bar.position.set(px, py + 0.05, 0.42);
        bar.rotation.z = tilt;
        bar.castShadow = true;
        whole.add(bar);
      }
      whole.position.set(x, y, z);
      whole.rotation.y = turned;
      to.add(whole);
    };
  front.position.set(middle[0], floor, middle[1]);
  front.rotation.y = turn;
  box(3.3, 3.3, 0.5, 0, 1.65, 0.2);
  box(1.3, 2.6, 0.1, 0, 1.3, 0.47, glass);
  for (const x of [-1.35, -0.9, 0.9, 1.35]) box(0.3, 3, 0.3, x, 1.5, 0.6);
  box(3.7, 0.4, 0.95, 0, 3.4, 0.35);
  box(5.9, 0.35, 0.3, 0, 3.75, 0.05);
  box(2.4, 2.9, 0.25, 0, 5.6, 0.05);
  box(1.5, 2.2, 0.1, 0, 5.45, 0.16, glass);
  for (const x of [-0.3, 0.3]) box(0.08, 2.2, 0.06, x, 5.45, 0.22);
  box(1.5, 0.08, 0.06, 0, 5.6, 0.22);
  box(2.8, 0.25, 0.5, 0, 7.1, 0.1);
  {
    const ring = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 20)), white),
      eye = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.5, 0.5, 0.24, 20)), glass);
    for (const m of [ring, eye]) {
      m.position.set(0, 8.7, 0.05);
      m.rotation.x = Math.PI / 2;
      m.scale.z = 1.25;
      front.add(m);
    }
  }
  box(6.1, 0.35, 0.5, 0, 10.75, 0);
  gable(6.2, 1.9, 0, 10.9, -0.35, 0, front);
  group.add(front);
  for (const [x, z] of plan.ends)
    gable(6, 1.8, x - Math.sin(turn) * 0.2, floor + 10.9, z - Math.cos(turn) * 0.2, turn, group);

  // The turret: eight sides, white, with slats and a weather vane
  {
    const top = new THREE.Group(),
      drum = (r0, r1, h, y, material) => {
        const mesh = new THREE.Mesh(keep(new THREE.CylinderGeometry(r0, r1, h, 8)), material);
        mesh.position.y = y;
        mesh.rotation.y = Math.PI / 8;
        mesh.castShadow = true;
        top.add(mesh);
      };
    drum(1.75, 1.85, 1.6, 0.8, white);
    drum(1.5, 1.5, 2.1, 2.6, plain('#4b4e4c'));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2,
        post = new THREE.Mesh(keep(new THREE.BoxGeometry(0.34, 2.1, 0.34)), white);
      post.position.set(Math.sin(a) * 1.52, 2.6, Math.cos(a) * 1.52);
      post.rotation.y = a;
      top.add(post);
    }
    for (let i = 0; i < 6; i++) drum(1.6, 1.6, 0.07, 1.8 + i * 0.32, pale);
    drum(1.95, 1.95, 0.25, 3.75, white);
    drum(0.05, 1.9, 0.8, 4.25, plain('#5b6064'));
    drum(0.04, 0.04, 2.2, 5.6, plain('#33363a'));
    top.position.set(plan.cupola[0], floor + 11.6, plan.cupola[1]);
    group.add(top);
  }
  scene.add(group);
  return {
    group,
    solid,
    dispose() {
      scene.remove(group);
      made.forEach((o) => o.dispose());
    },
  };
}
