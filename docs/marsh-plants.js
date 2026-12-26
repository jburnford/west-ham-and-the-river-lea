// Reeds along the marsh ditches and on the saltings, sedge and rough grass between them.
// Places: docs/data/marsh-plants.json from scripts/build_marsh_plants.py. The kinds of plant are a guess.
import { createRandom } from './lib/prng.js';

const STRIDE = 6;

export async function loadMarshPlants(load) {
  const data = await load('./data/marsh-plants.json');
  data.plants = new Float32Array(await load(`./data/${data.file}`, 'buffer'));
  if (data.plants.length !== data.count * STRIDE) throw new Error('Marsh plants do not match their count');
  return data;
}

// Blades drawn on one image: reeds with their seed heads on the left half, grass on the right.
function blades(THREE) {
  const canvas = document.createElement('canvas'),
    rnd = createRandom(1896);
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const blade = (x, height, lean, width, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x - width, 128);
    ctx.quadraticCurveTo(x + lean * 0.3, 128 - height * 0.6, x + lean, 128 - height);
    ctx.quadraticCurveTo(x + lean * 0.3 + width, 128 - height * 0.6, x + width, 128);
    ctx.fill();
  };
  const reeds = ['#8d8a58', '#7d8250', '#9a925f', '#6f7848'],
    grass = ['#77804d', '#858a55', '#6b7645', '#918f5d'];
  for (let i = 0; i < 26; i++) {
    const x = 14 + rnd() * 100,
      height = 70 + rnd() * 48,
      lean = (rnd() - 0.5) * 20;
    blade(x, height, lean, 2.2 + rnd() * 1.4, reeds[i % 4]);
    if (i % 3) continue;
    ctx.fillStyle = '#75604a';
    ctx.beginPath();
    ctx.ellipse(x + lean, 128 - height + 5, 2.6, 8, lean * 0.02, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 44; i++)
    blade(150 + rnd() * 84, 45 + rnd() * 75, (rnd() - 0.5) * 44, 2.4 + rnd() * 1.6, grass[i % 4]);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// The highest ground drawn at each plant. Every ground mesh is looked at once.
function levels(scene, plants, land) {
  const CELL = 4,
    count = plants.length / STRIDE,
    out = new Float32Array(count).fill(-Infinity),
    cells = new Map(),
    key = (i, j) => i * 100003 + j;
  for (let n = 0; n < count; n++) {
    const k = key(Math.floor(plants[n * STRIDE] / CELL), Math.floor(plants[n * STRIDE + 1] / CELL));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(n);
  }
  scene.updateMatrixWorld(true);
  scene.traverse((mesh) => {
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.material !== land) return;
    const P = mesh.geometry.getAttribute('position'),
      I = mesh.geometry.index,
      e = mesh.matrixWorld.elements,
      corners = I ? I.count : P.count;
    for (let t = 0; t + 2 < corners; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => (I ? I.getX(t + k) : t + k)),
        ax = P.getX(a) + e[12],
        az = P.getZ(a) + e[14],
        bx = P.getX(b) + e[12],
        bz = P.getZ(b) + e[14],
        cx = P.getX(c) + e[12],
        cz = P.getZ(c) + e[14],
        d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const i1 = Math.floor(Math.max(ax, bx, cx) / CELL),
        j0 = Math.floor(Math.min(az, bz, cz) / CELL),
        j1 = Math.floor(Math.max(az, bz, cz) / CELL);
      for (let i = Math.floor(Math.min(ax, bx, cx) / CELL); i <= i1; i++)
        for (let j = j0; j <= j1; j++)
          for (const n of cells.get(key(i, j)) ?? []) {
            const x = plants[n * STRIDE],
              z = plants[n * STRIDE + 1],
              u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d,
              v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
            if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
            out[n] = Math.max(out[n], u * P.getY(a) + v * P.getY(b) + (1 - u - v) * P.getY(c) + e[13]);
          }
    }
  });
  return out;
}

export function marshPlants({ THREE, scene, data, materials, lite }) {
  if (!data) return null;
  const { plants } = data,
    ground = levels(scene, plants, materials.land),
    position = [],
    normal = [],
    uv = [];
  let drawn = 0;
  for (let n = 0; n < data.count; n++) {
    // From further off half of them, drawn wider, look the same.
    if (lite && n % 2) continue;
    const [x, z, kind, height, turn, where] = plants.subarray(n * STRIDE, n * STRIDE + STRIDE),
      y = ground[n];
    if (!Number.isFinite(y)) continue;
    // On the saltings, not down on the bare mud nor up on the river wall.
    if (where === 1 && (y < 0.5 || y > 2.1)) continue;
    const half = (kind ? 0.55 : 0.6) * (lite ? 1.6 : 1),
      [u0, u1] = kind ? [0.56, 0.97] : [0.03, 0.47];
    for (const angle of lite ? [turn] : [turn, turn + Math.PI / 2]) {
      const dx = Math.cos(angle) * half,
        dz = Math.sin(angle) * half,
        foot = y - 0.08,
        top = y + height;
      const corners = [
        [x - dx, foot, z - dz, u0, 0],
        [x + dx, foot, z + dz, u1, 0],
        [x + dx, top, z + dz, u1, 1],
        [x - dx, top, z - dz, u0, 1],
      ];
      // Both faces are drawn, each lit as the ground is: a two-sided material would turn the light round on the back.
      for (const c of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) {
        position.push(...corners[c].slice(0, 3));
        uv.push(...corners[c].slice(3));
        normal.push(0, 1, 0);
      }
    }
    drawn++;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const material = new THREE.MeshStandardMaterial({
    map: blades(THREE),
    color: '#a3a591',
    alphaTest: 0.4,
    roughness: 1,
  });
  material.userData.preserveUV = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Marsh plants — reeds, sedge and rough grass';
  scene.add(mesh);
  return { drawn, places: data.places.length };
}
