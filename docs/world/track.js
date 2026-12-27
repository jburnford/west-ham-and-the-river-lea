// Railway track close to the reader: shaped rails in iron chairs on timber sleepers, bedded in ash. The tiles carry only
// flat strips, enough from a distance; inside `reach` those are left out and this is drawn in their place.
// Data: scripts/build_track.py, which records what is measured and what is estimated.
import * as THREE from '../vendor/three/three.module.js';
import { fetchRetry } from './stream.js';

export const trackCover = { trackReach: { value: 0 } };
const REACH = `
  uniform float trackReach; varying vec3 vTrack;
  bool trackNear() {
    float mix_=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    return distance(cameraPosition,vTrack)<trackReach*(.86+.14*mix_);
  }`;
// Drawn only inside the reach (inside = true), or only outside it.
export function byReach(material, inside) {
  const before = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    Object.assign(shader.uniforms, trackCover);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTrack;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 trackAt=vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          trackAt=instanceMatrix*trackAt;
        #endif
        vTrack=(modelMatrix*trackAt).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${REACH}`)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\nif (${inside ? '!' : ''}trackNear()) discard;`
      );
  };
  material.customProgramCacheKey = () => `reach-${inside}-${key}`;
  return material;
}

const RAIL = 0.7495, // from the middle of the track to the middle of a rail
  SLEEPER_TOP = -0.185, // below the top of the rail
  ASH_TOP = -0.225;
// Half of a bullhead rail, 139 mm high: distance from its middle, and height from its top.
const PROFILE = [
  [0.032, -0.004],
  [0.032, -0.04],
  [0.0095, -0.055],
  [0.0095, -0.1],
  [0.03, -0.112],
  [0.03, -0.139],
];

// Timber boards in the road, level with the rails, and the road made up to them.
const BOARDS = [
  [-1.75, -0.13, -1.25, -0.014],
  [-1.25, -0.014, -0.8, -0.014],
  [-0.655, -0.014, 0.655, -0.014],
  [0.8, -0.014, 1.25, -0.014],
  [1.25, -0.014, 1.75, -0.13],
];

function buildRails(rows, boarded, lift) {
  const top = [],
    side = [],
    bed = [],
    planks = [];
  // One face from a row of points at one end of the length to the same points at the other.
  const face = (out, a, b, c, d) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  const ends = ([ax, az, ay, bx, bz, by, ha, hb, laid]) => {
    const up = laid ? lift : 0;
    return [
      (o, y) => [ax - Math.sin(ha) * o, ay + y + up, az + Math.cos(ha) * o],
      (o, y) => [bx - Math.sin(hb) * o, by + y + up, bz + Math.cos(hb) * o],
    ];
  };
  for (const row of boarded) {
    const [A, B] = ends(row);
    for (const [a, ya, b, yb] of BOARDS) face(planks, A(a, ya), A(b, yb), B(b, yb), B(a, ya));
  }
  for (const row of rows) {
    const [A, B] = ends(row);
    for (const middle of [-RAIL, RAIL]) {
      face(top, A(middle - 0.032, 0), A(middle + 0.032, 0), B(middle + 0.032, 0), B(middle - 0.032, 0));
      for (const s of [-1, 1])
        for (let i = 1; i < PROFILE.length; i++) {
          const [o0, y0] = PROFILE[i - 1],
            [o1, y1] = PROFILE[i],
            q = [A(middle + s * o0, y0), A(middle + s * o1, y1), B(middle + s * o1, y1), B(middle + s * o0, y0)];
          face(side, ...(s > 0 ? q : q.reverse()));
        }
    }
    face(bed, A(-1.45, ASH_TOP), A(1.45, ASH_TOP), B(1.45, ASH_TOP), B(-1.45, ASH_TOP));
    face(bed, A(1.45, ASH_TOP), A(2.2, ASH_TOP - 0.05), B(2.2, ASH_TOP - 0.05), B(1.45, ASH_TOP));
    face(bed, A(-2.2, ASH_TOP - 0.05), A(-1.45, ASH_TOP), B(-1.45, ASH_TOP), B(-2.2, ASH_TOP - 0.05));
  }
  return [top, side, bed, planks].map((list) => {
    const g = new THREE.BufferGeometry(),
      position = new Float32Array(list),
      uv = new Float32Array((list.length / 3) * 2);
    for (let i = 0; i < uv.length / 2; i++) uv.set([position[i * 3], position[i * 3 + 2]], i * 2);
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  });
}

// A cast-iron chair and its oak key, seen from the rail it holds: x along the rail, z away from the middle of the track.
function chairShape() {
  const parts = [
    // x, y, z of the middle, then the size
    [0, 0.022, 0, 0.19, 0.045, 0.36, '#3b2f27'],
    [0, 0.075, -0.052, 0.11, 0.075, 0.04, '#46362b'],
    [0, 0.075, 0.098, 0.11, 0.085, 0.034, '#46362b'],
    [0, 0.088, 0.052, 0.17, 0.05, 0.05, '#6d5a43'],
  ];
  const position = [],
    normal = [],
    colour = [];
  for (const [x, y, z, w, h, d, c] of parts) {
    const box = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(),
      tint = new THREE.Color(c);
    position.push(...box.getAttribute('position').array);
    normal.push(...box.getAttribute('normal').array);
    for (let i = 0; i < box.getAttribute('position').count; i++) colour.push(tint.r, tint.g, tint.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  return g;
}

function read(buffer, x, z, size) {
  const all = new Int16Array(buffer),
    turn = (v) => (v / 32767) * Math.PI;
  let from = 4;
  const take = (n, width, row) => {
    const at = from;
    from += n * width;
    return Array.from({ length: n }, (_, i) => row((k) => all[at + k * n + i]));
  };
  const X = (v) => x * size + v / 100,
    Z = (v) => z * size + v / 100,
    Y = (v) => v / 500;
  const length = (v) => [X(v(0)), Z(v(1)), Y(v(2)), X(v(3)), Z(v(4)), Y(v(5)), turn(v(6)), turn(v(7)), v(8)];
  return {
    rails: take(all[0], 9, length),
    timbers: take(all[1], 6, (v) => [X(v(0)), Z(v(1)), Y(v(2)), turn(v(3)), v(4) / 100, v(5)]),
    chairs: take(all[2], 5, (v) => [X(v(0)), Z(v(1)), Y(v(2)), turn(v(3)), v(4)]),
    boards: take(all[3], 9, length),
  };
}

// reach: how far this track is drawn, m; lift: how much the lighter tiles raise the ground laid under some of it.
export function createTrack({ scene, look, reach, lift, onChange }) {
  const set = (maps, across, along) => {
    const place = (t) => {
      const c = t.clone();
      c.repeat.set(across, along);
      return c;
    };
    return { map: place(maps.map), normalMap: place(maps.normal) };
  };
  const steel = new THREE.MeshStandardMaterial({ color: '#8b857b', metalness: 0.75, roughness: 0.36 }),
    rust = new THREE.MeshStandardMaterial({ color: '#4a3526', roughness: 0.88 }),
    ash = new THREE.MeshStandardMaterial({
      ...set(look.sets.ash, 0.4, 0.4),
      color: '#97918a',
      envMapIntensity: 0.7,
      roughness: 0.97,
    }),
    timber = new THREE.MeshStandardMaterial({ ...set(look.sets.planks, 0.13, 1), color: '#6a5d50', roughness: 0.92 }),
    decking = new THREE.MeshStandardMaterial({ ...set(look.sets.planks, 0.5, 0.5), color: '#6a5e50', roughness: 0.93 }),
    iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  for (const m of [steel, rust, ash, timber, decking, iron]) byReach(m, true);

  const instanced = (geometry, material, room) => {
    const mesh = new THREE.InstancedMesh(geometry, material, room);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  // 10 in by 5 in, one metre long until each is stretched to its own length.
  const sleepers = instanced(new THREE.BoxGeometry(0.254, 0.127, 1).translate(0, -0.0635, 0), timber, 14000),
    chairs = instanced(chairShape(), iron, 9000),
    chairReach = Math.min(48, reach * 0.5);
  const shade = new THREE.Color();
  sleepers.setColorAt(0, shade);

  const squares = new Map(); // key -> { data, meshes } once loaded, null while loading
  let index = null,
    eye = null,
    filled = null,
    dead = false;
  fetchRetry('./track/index.json')
    .then((r) => r.json())
    .then((v) => {
      index = { size: v.tile, all: new Set(v.squares) };
      if (eye) api.look(eye);
    })
    .catch((e) => console.warn('Track not loaded:', e.message));

  const m4 = new THREE.Matrix4();
  // Turns x to run along the line, stands at a height below the rail top, and stretches along z.
  const put = (mesh, x, y, z, turn, length) => {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    const c = Math.cos(turn),
      s = Math.sin(turn);
    m4.set(c, 0, -s * length, x, 0, 1, 0, y, s, 0, c * length, z, 0, 0, 0, 1);
    mesh.setMatrixAt(mesh.count++, m4);
  };
  function fill() {
    filled = eye;
    sleepers.count = chairs.count = 0;
    const far = reach + 10;
    for (const square of squares.values()) {
      if (!square) continue;
      for (const [x, z, y, turn, length, flags] of square.data.timbers) {
        const d = Math.hypot(x - eye[0], z - eye[2], y - eye[1]);
        if (d > far) continue;
        const high = y + SLEEPER_TOP + (flags & 2 ? lift : 0),
          chance = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
        shade.setScalar(0.62 + 0.55 * chance);
        if (sleepers.count < 14000) sleepers.setColorAt(sleepers.count, shade);
        put(sleepers, x, high - 0.008 * chance, z, turn + (chance - 0.5) * 0.03, length);
        if (!(flags & 1) && d < chairReach + 8)
          for (const o of [RAIL, -RAIL])
            put(chairs, x - Math.sin(turn) * o, high, z + Math.cos(turn) * o, o > 0 ? turn : turn + Math.PI, 1);
      }
      for (const [x, z, y, turn, laid] of square.data.chairs)
        if (Math.hypot(x - eye[0], z - eye[2], y - eye[1]) < chairReach + 8)
          put(chairs, x, y + SLEEPER_TOP + (laid ? lift : 0), z, turn, 1);
    }
    sleepers.instanceMatrix.needsUpdate = chairs.instanceMatrix.needsUpdate = true;
    sleepers.instanceColor.needsUpdate = true;
  }
  const settle = () => {
    // The flat strips stay until everything that replaces them has come.
    trackCover.trackReach.value = [...squares.values()].every(Boolean) ? reach : 0;
    fill();
    onChange();
  };
  async function load(key) {
    squares.set(key, null);
    const [x, z] = key.split(',').map(Number);
    try {
      const data = read(await (await fetchRetry(`./track/${x}_${z}.bin`)).arrayBuffer(), x, z, index.size);
      if (dead || !squares.has(key)) return;
      const meshes = buildRails(data.rails, data.boards, lift).map((g, i) => {
        const mesh = new THREE.Mesh(g, [steel, rust, ash, decking][i]);
        mesh.receiveShadow = true;
        scene.add(mesh);
        return mesh;
      });
      squares.set(key, { data, meshes });
    } catch (e) {
      squares.delete(key);
      console.warn('Track not loaded:', e.message);
    }
    if (!dead) settle();
  }
  const drop = (key) => {
    for (const mesh of squares.get(key)?.meshes ?? []) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    squares.delete(key);
  };
  const api = {
    look(position) {
      eye = position;
      if (!index) return;
      const n = index.size,
        near = (key, margin) => {
          const [x, z] = key.split(',').map(Number);
          return (
            Math.hypot(
              Math.max(x * n - eye[0], 0, eye[0] - (x + 1) * n),
              Math.max(z * n - eye[2], 0, eye[2] - (z + 1) * n),
              Math.max(0, eye[1] - 25)
            ) <
            reach + margin
          );
        };
      let changed = false;
      for (const key of [...squares.keys()])
        if (!near(key, 90)) {
          drop(key);
          changed = true;
        }
      const [cx, cz] = [Math.floor(eye[0] / n), Math.floor(eye[2] / n)];
      for (let x = cx - 1; x <= cx + 1; x++)
        for (let z = cz - 1; z <= cz + 1; z++) {
          const key = `${x},${z}`;
          if (index.all.has(key) && !squares.has(key) && near(key, 20)) load(key);
        }
      if (changed) settle();
      else if (!filled || Math.hypot(...eye.map((v, i) => v - filled[i])) > 7) fill();
    },
    stats: () => ({ squares: squares.size, sleepers: sleepers.count, chairs: chairs.count }),
    dispose() {
      dead = true;
      trackCover.trackReach.value = 0;
      for (const key of [...squares.keys()]) drop(key);
    },
  };
  return api;
}
