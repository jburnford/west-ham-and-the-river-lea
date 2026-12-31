// The Heronry Pond in the winter of 1906 to 1907, while men out of work dug and lined the new lake. Rebuilt after a
// photograph by W. E. Wright and Sons in the Distress Committee's second report ("Forming new island, excavating and
// concreting at New Heronry Lake"). The lake and island are from the engineer's plan; where each man and plank lies is ours.
import { createRandom } from '../lib/prng.js';
import { makeMen } from './men.js';

const O = [2336, -4000]; // the middle of the works, on the bed east of the new island
const F = [-0.985, -0.17]; // forward, towards the island; right is (-F.z, F.x)

export function digTheLake({ THREE, group, bed, shore, isle, brim, trees, tier }) {
  const works = Object.assign(new THREE.Group(), { name: 'digging the lake' }),
    rnd = createRandom(61000),
    owned = [],
    keep = (o) => (owned.push(o), o),
    fine = tier === 'full',
    world = (u, v) => [O[0] - F[1] * u + F[0] * v, O[1] + F[0] * u + F[1] * v],
    CELL = 4,
    cells = new Map(),
    // the height of the ground at a place in the works, from the triangles sorted into squares
    level = (x, z) => {
      for (const t of cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = t,
          d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz),
          u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d,
          v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
        if (u > -1e-4 && v > -1e-4 && u + v < 1.0001) return u * ay + v * by + (1 - u - v) * cy;
      }
      return brim - 1.4;
    },
    way = (du, dv) => Math.atan2(-F[1] * du + F[0] * dv, F[0] * du + F[1] * dv);

  for (const { geometry } of bed) {
    const p = geometry.attributes.position,
      index = geometry.index.array;
    for (let i = 0; i < index.length; i += 3) {
      const t = [0, 1, 2].flatMap((j) => [p.getX(index[i + j]), p.getY(index[i + j]), p.getZ(index[i + j])]),
        [x, z] = [
          [t[0], t[3], t[6]],
          [t[2], t[5], t[8]],
        ];
      for (let a = Math.floor(Math.min(...x) / CELL); a <= Math.floor(Math.max(...x) / CELL); a++)
        for (let b = Math.floor(Math.min(...z) / CELL); b <= Math.floor(Math.max(...z) / CELL); b++) {
          const key = `${a},${b}`;
          cells.get(key)?.push(t) ?? cells.set(key, [t]);
        }
    }
  }

  // Raw earth, and pale new concrete where the lining is done.
  const NOISE = `
    float dugHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float dugNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(dugHash(i),dugHash(i+vec2(1,0)),f.x),mix(dugHash(i+vec2(0,1)),dugHash(i+vec2(1,1)),f.x),f.y);}`,
    earth = (lined) => {
      const m = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }));
      m.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 dugAt;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ndugAt=(modelMatrix*vec4(position,1.0)).xyz;');
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying vec3 dugAt;${NOISE}`)
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float clod=dugNoise(dugAt.xz*.35)*.5+dugNoise(dugAt.xz*1.7)*.3+dugNoise(dugAt.xz*7.)*.2;
            vec3 soil=mix(vec3(.055,.040,.024),vec3(.165,.125,.080),clod);
            ${
              lined
                ? `vec2 d=dugAt.xz-vec2(${O[0].toFixed(1)},${O[1].toFixed(1)});
            float u=dot(d,vec2(${(-F[1]).toFixed(3)},${F[0].toFixed(3)})),v=dot(d,vec2(${F[0].toFixed(3)},${F[1].toFixed(3)}));
            float edge=-9.-5.*sin(v*.055+.5)+(dugNoise(dugAt.xz*.9)-.5)*1.1;
            float done=1.-smoothstep(edge-.25,edge+.25,u);
            vec2 bay=abs(fract(vec2(u,v)/vec2(3.1,3.1))-.5);
            float joint=smoothstep(.478,.492,max(bay.x,bay.y));
            vec3 slab=mix(vec3(.21,.20,.17),vec3(.31,.30,.26),clod)*(1.-.28*joint);
            soil=mix(soil,slab,done);`
                : ''
            }
            diffuseColor.rgb=soil;`
          );
      };
      m.customProgramCacheKey = () => `dug-${lined}`;
      return m;
    },
    lining = earth(true),
    soil = earth(false);

  // The new island, still a long heap of what came out of the lake.
  {
    const xs = isle.map((p) => p[0]),
      zs = isle.map((p) => p[1]),
      spread = 9,
      [x0, x1, z0, z1] = [
        Math.min(...xs) - spread,
        Math.max(...xs) + spread,
        Math.min(...zs) - spread,
        Math.max(...zs) + spread,
      ],
      g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, fine ? 90 : 50, fine ? 44 : 24)
        .rotateX(-Math.PI / 2)
        .translate((x0 + x1) / 2, 0, (z0 + z1) / 2),
      p = g.attributes.position,
      bump = (x, z) =>
        Math.sin(x * 0.17 + 1.3) * Math.cos(z * 0.21 + x * 0.05) +
        0.5 * Math.sin(x * 0.43 + z * 0.37) +
        0.22 * Math.sin(x * 1.3 - z * 1.1);
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)];
      let inside = false,
        near = 1e9;
      isle.forEach(([ax, az], j) => {
        const [bx, bz] = isle[(j + 1) % isle.length],
          t = Math.max(
            0,
            Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))
          );
        near = Math.min(near, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)));
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
      });
      const deep = spread * 0.8 + (inside ? near : -near),
        rise = Math.max(0, Math.min(1, deep / 17));
      p.setY(i, brim - 1.75 + 6.6 * Math.pow(rise, 0.8) + bump(x, z) * 0.75 * rise);
    }
    g.computeVertexNormals();
    const heap = new THREE.Mesh(keep(g), soil);
    heap.receiveShadow = true;
    heap.castShadow = fine;
    works.add(heap);
  }

  // The cut edge of the lake, trodden earth
  {
    const position = [],
      index = [],
      n = shore.length;
    shore.forEach(([x, z], i) => {
      const [ax, az] = shore[(i + n - 1) % n],
        [bx, bz] = shore[(i + 1) % n],
        k = Math.hypot(bx - ax, bz - az) || 1,
        [nx, nz] = [(bz - az) / k, -(bx - ax) / k];
      [-1.7, -0.6, 0.6, 1.9].forEach((off, j) => {
        const w = off + (rnd() - 0.5) * 0.5,
          y = Math.max(...[-0.5, 0, 0.5].map((d) => level(x + nx * (w + d), z + nz * (w + d))));
        position.push(x + nx * w, y + (j % 3 ? 0.16 : -0.05), z + nz * w);
        if (j < 3) {
          const [p, q] = [i * 4 + j, ((i + 1) % n) * 4 + j];
          index.push(p, q, p + 1, q, q + 1, p + 1);
        }
      });
    });
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    if (g.attributes.normal.getY(1) < 0) {
      index.reverse();
      g.setIndex(index);
      g.computeVertexNormals();
    }
    const edge = new THREE.Mesh(g, soil);
    edge.receiveShadow = true;
    works.add(edge);
  }

  // Timber: every board is one box laid from one point to another.
  const boards = [],
    board = (a, b, wide, thick, shade = 0.8 + rnd() * 0.5) => boards.push([a, b, wide, thick, shade]),
    on = (u, v, lift = 0) => {
      const [x, z] = world(u, v);
      return [x, level(x, z) + lift, z];
    };
  // Long wooden moulds for the concrete, two boards and a tie every few feet
  const moulds = [
    [[13, -27], [9, -14], [6, -4], [5, 6], [8, 15]],
    [[5, 6], [12, 9], [20, 10]],
    [[-3, 12], [2, 19], [10, 24]],
  ]; // prettier-ignore
  for (const line of moulds)
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]],
        k = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = [-(b[1] - a[1]) / k, (b[0] - a[0]) / k],
        bays = Math.max(1, Math.round(k / 2.6));
      for (let j = 0; j < bays; j++) {
        const p = (t, s) =>
          on(
            a[0] + ((b[0] - a[0]) * (j + t)) / bays + n[0] * s,
            a[1] + ((b[1] - a[1]) * (j + t)) / bays + n[1] * s,
            0.21
          );
        for (const s of [-0.32, 0.32]) board(p(0, s), p(1.02, s), 0.05, 0.44);
        const [c, d] = [p(0.05, -0.36), p(0.05, 0.36)];
        c[1] += 0.2;
        d[1] += 0.2;
        board(c, d, 0.09, 0.06);
      }
    }
  // Plank ways for the barrows, on low trestles, and boards lying about
  const runs = [
    [[24, -13], [7, -5.5], 0.5], [[24, -14], [8, -6.6], 0.46], [[7, -5.5], [-5, 9], 0.42], [[-5, 9], [-13, 24], 0.5], [[18, 2], [4, 10], 0.4], [[-20, 13], [-9, 27], 0.7], [[4, 27], [-7, 33], 0.9],
  ]; // prettier-ignore
  for (const [a, b, lift] of runs) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4.5);
    for (let i = 0; i < n; i++) {
      const p = (t) => on(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, lift + rnd() * 0.05);
      const [c, d] = [p(i / n), p((i + 1.04) / n)];
      board(c, d, 0.28, 0.06);
      board([c[0], c[1] - lift, c[2]], [c[0] + 0.01, c[1], c[2]], 0.1, 0.1, 0.7);
      board([c[0] - 0.3, c[1] - 0.06, c[2] - 0.3], [c[0] + 0.3, c[1] - 0.06, c[2] + 0.3], 0.09, 0.09, 0.7);
    }
  }
  for (let i = 0; i < 26; i++) {
    const [u, v, a] = [-2 + rnd() * 22, -16 + rnd() * 42, rnd() * 6.3],
      l = 1 + rnd() * 1.4,
      q = on(u, v, 0.05 + rnd() * 0.12);
    board(
      [q[0] - Math.cos(a) * l, q[1], q[2] - Math.sin(a) * l],
      [q[0] + Math.cos(a) * l, q[1] + rnd() * 0.15, q[2] + Math.sin(a) * l],
      0.23,
      0.05
    );
  }
  {
    const wood = new THREE.InstancedMesh(
        keep(new THREE.BoxGeometry(1, 1, 1)),
        keep(new THREE.MeshStandardMaterial({ color: '#86724f', roughness: 0.95 })),
        boards.length
      ),
      at = new THREE.Object3D(),
      tint = new THREE.Color();
    boards.forEach(([a, b, wide, thick, shade], i) => {
      at.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      at.lookAt(b[0], b[1], b[2]);
      at.scale.set(wide, thick, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
      at.updateMatrix();
      wood.setMatrixAt(i, at.matrix);
      wood.setColorAt(i, tint.setScalar(shade));
    });
    wood.castShadow = fine;
    wood.receiveShadow = true;
    owned.push(wood);
    works.add(wood);
  }

  // Heaps of ballast, sacks of cement, and canvas over the wet concrete
  const lump = keep(new THREE.IcosahedronGeometry(1, 2));
  for (const [u, v, r, h] of [
    [-6, 8, 3.4, 1.5],
    [-14, 15, 1.6, 0.9],
    [15, -3, 2.2, 1],
    [0, 26, 2.8, 1.3],
    [14, 18, 2.4, 1.1],
  ]) {
    const m = new THREE.Mesh(lump, soil);
    m.position.set(...on(u, v, -0.15));
    m.scale.set(r, h, r * 0.85);
    m.rotation.y = u;
    m.castShadow = fine;
    m.receiveShadow = true;
    works.add(m);
  }
  {
    const sack = new THREE.InstancedMesh(
        keep(new THREE.SphereGeometry(1, 8, 5)),
        keep(new THREE.MeshStandardMaterial({ color: '#8c826b', roughness: 1 })),
        34
      ),
      at = new THREE.Object3D();
    for (let i = 0; i < 34; i++) {
      at.position.set(
        ...on(
          11.5 + (i % 9) * 0.62 + rnd() * 0.2,
          -9.5 + Math.floor((i % 18) / 9) * 0.75,
          0.16 + Math.floor(i / 18) * 0.27
        )
      );
      at.rotation.set(0, rnd() * 0.7, 0);
      at.scale.set(0.4, 0.17, 0.27);
      at.updateMatrix();
      sack.setMatrixAt(i, at.matrix);
    }
    sack.castShadow = fine;
    owned.push(sack);
    works.add(sack);
  }
  const canvas = keep(new THREE.MeshStandardMaterial({ color: '#a39d8c', roughness: 0.95, side: THREE.DoubleSide }));
  for (const [u, v, a, b] of [
    [21, 5, 9, 6],
    [17, 25, 11, 6],
    [-1, 36, 8, 5],
  ]) {
    const g = keep(new THREE.PlaneGeometry(a, b, 14, 9).rotateX(-Math.PI / 2)),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = on(
        u + p.getX(i),
        v + p.getZ(i),
        0.2 + 0.09 * Math.sin(p.getX(i) * 2.1 + v) * Math.cos(p.getZ(i) * 1.7)
      );
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, canvas);
    m.receiveShadow = true;
    works.add(m);
  }

  // The men, in gangs
  const places = { stand: [], watch: [], dig: [], bend: [], push: [], carry: [], barrow: [] },
    man = (pose, u, v, facing, lift = 0) => {
      const [x, y, z] = on(u, v, lift);
      places[pose].push([x, y, z, facing, 0.95 + rnd() * 0.1]);
    },
    towards = (u, v, a, b) => way(a - u, b - v);
  for (const [u, v, a, b] of [
    [-5.5, -3, -3.6, -2.4],
    [-4.2, -2.2, -5.5, -3],
    [22.5, -6, 14, -2],
    [21, 14.5, 12, 12],
    [22, 15.8, 14, 14],
    [-9.5, 21, -4, 24],
    [-8.3, 21.8, -9, 20],
  ])
    man(rnd() < 0.5 ? 'stand' : 'watch', u, v, towards(u, v, a, b));
  const gangs = [[7.5, 1.5, 9, 'dig'], [12, 7, 10, 'bend'], [7, 14, 9, 'dig'], [3, 21, 10, 'dig'], [12, 23, 8, 'bend'], [-14, 27, 7, 'dig'], [18, 28, 7, 'dig']]; // prettier-ignore
  for (const [u, v, n, pose] of gangs)
    for (let i = 0; i < (fine ? n : Math.ceil(n * 0.7)); i++) {
      const a = (i / n) * 6.28 + rnd() * 0.5,
        r = 1.6 + rnd() * 2.1,
        [p, q] = [u + Math.cos(a) * r * 1.4, v + Math.sin(a) * r];
      man(
        rnd() < 0.62 ? pose : ['stand', 'watch', 'bend'][Math.floor(rnd() * 3)],
        p,
        q,
        towards(p, q, u + rnd() - 0.5, v + rnd() - 0.5)
      );
    }
  const along = (run, t, turned) => {
    const [a, b, lift] = runs[run],
      [u, v] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    man('push', u, v, turned ? towards(u, v, ...a) : towards(u, v, ...b), lift + 0.03);
  };
  along(0, 0.55);
  along(2, 0.4);
  along(2, 0.85);
  along(3, 0.6, true);
  along(4, 0.5, true);
  along(5, 0.35);
  along(6, 0.4);
  man('carry', 1, -9, way(0.9, 0.5));
  man('carry', -17, 8, way(0.4, 0.9));
  for (const [u, v, a] of [
    [2.5, -9.5, 1],
    [-11, 11, 2.4],
    [16, -7, 4],
    [-17, 19, 0.6],
  ])
    man('barrow', u, v, a);
  const men = makeMen(THREE, { fine });
  men.crowd(places, works, rnd, fine);

  // Bare winter trees near the lake
  {
    const position = [],
      index = [],
      a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      branch = (from, dir, long, thick, deep) => {
        const to = from.clone().addScaledVector(dir, long),
          s = deep > 2 ? 5 : 3,
          base = position.length / 3;
        a.set(dir.y, dir.z, -dir.x).cross(dir).normalize();
        b.crossVectors(dir, a);
        for (const [p, r] of [
          [from, thick],
          [to, thick * 0.62],
        ])
          for (let i = 0; i < s; i++) {
            const t = (i / s) * 6.283;
            position.push(
              p.x + (a.x * Math.cos(t) + b.x * Math.sin(t)) * r,
              p.y + (a.y * Math.cos(t) + b.y * Math.sin(t)) * r,
              p.z + (a.z * Math.cos(t) + b.z * Math.sin(t)) * r
            );
          }
        for (let i = 0; i < s; i++)
          index.push(
            base + i,
            base + ((i + 1) % s),
            base + s + i,
            base + ((i + 1) % s),
            base + s + ((i + 1) % s),
            base + s + i
          );
        if (!deep) return;
        const n = deep > 3 ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const spin = (i / n) * 6.283 + rnd() * 1.2,
            open = 0.35 + rnd() * 0.5,
            next = dir
              .clone()
              .multiplyScalar(Math.cos(open))
              .addScaledVector(a.set(Math.cos(spin), 0.12, Math.sin(spin)), Math.sin(open))
              .normalize();
          branch(
            from.clone().addScaledVector(dir, long * (0.62 + 0.38 * ((i + 1) / n))),
            next,
            long * (0.62 + rnd() * 0.2),
            thick * 0.56,
            deep - 1
          );
        }
      };
    branch(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.32, 0.028, fine ? 5 : 3);
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const [p, q] = [on(26, 9), on(29, 17)], // the two trees in the photograph
      all = [[p[0], p[1], p[2], 15], [q[0], q[1], q[2], 13], ...trees],
      wood = new THREE.InstancedMesh(
        g,
        keep(new THREE.MeshStandardMaterial({ color: '#4b4238', roughness: 1 })),
        all.length
      ),
      at = new THREE.Object3D();
    all.forEach(([x, y, z, h], i) => {
      at.position.set(x, y - 0.1, z);
      at.rotation.y = rnd() * 6.3;
      at.scale.setScalar(h);
      at.updateMatrix();
      wood.setMatrixAt(i, at.matrix);
    });
    wood.computeBoundingSphere();
    wood.castShadow = fine;
    owned.push(wood);
    works.add(wood);
  }
  works.visible = false;
  group.add(works);
  return {
    works,
    lining,
    dispose() {
      men.dispose();
      owned.forEach((o) => o.dispose());
    },
  };
}
