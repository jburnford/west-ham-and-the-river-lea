// Walking on the drawn landscape, with walls that stop you.
//
// The solid world is the light (level 1) version of the tiles, already in the browser's cache on most devices. Only the
// triangles within WINDOW metres of the reader are kept, sorted into 2 m squares. The reader is an upright cylinder:
// walls push it out, so walking at an angle slides along them; the ground is the highest surface within a step's reach,
// which is what lets a path run both over a bridge and under it. Drops and deep water are refused rather than fallen into.
import { MeshoptDecoder } from '../vendor/three/addons/meshopt_decoder.module.js';

export const BODY = { radius: 0.35, eye: 1.65, step: 0.5, head: 1.75, drop: 0.9, wade: 0.45 };
const WINDOW = 45, // metres of solid world kept around the reader
  RENEW = 18, // build it again after moving this far from its middle
  SQUARE = 2,
  STEEP = 0.62; // surfaces whose normal is flatter than this are walls
const GROUND = 0,
  SOLID = 1,
  STILL_WATER = 2,
  TIDAL_WATER = 3;

// Leaves, grass blades and floating vessels are not obstacles.
function kindOf(g) {
  if (g.shared === 'land') return GROUND;
  if (g.shared === 'water' || (g.shared === 'tidalWater' && g.fixedLevel)) return STILL_WATER;
  if (g.shared === 'tidalWater') return TIDAL_WATER;
  if (g.tidalFloat || g.alphaTest || g.polygonOffset) return null;
  if (g.side === 2 && !g.map && !g.weathered && g.roughness === 1) return null;
  return SOLID;
}

// A baked tile's triangles, without three.js.
export function decodeSolid(buffer, groups) {
  const head = new DataView(buffer),
    n = head.getUint32(12, true),
    json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, n))),
    bin = 28 + n;
  const view = (i) => {
    const e = json.bufferViews[i].extensions.EXT_meshopt_compression,
      out = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(
      out,
      e.count,
      e.byteStride,
      new Uint8Array(buffer, bin + e.byteOffset, e.byteLength),
      e.mode,
      e.filter
    );
    return out.buffer;
  };
  return json.nodes.flatMap((node) => {
    const [p] = json.meshes[node.mesh].primitives,
      kind = kindOf(groups[Number(json.materials[p.material].name.slice(1))]);
    if (kind === null) return [];
    const ids = json.accessors[p.indices];
    return {
      kind,
      points: new Uint16Array(view(json.accessors[p.attributes.POSITION].bufferView)), // x y z paint
      index: new (ids.componentType === 5125 ? Uint32Array : Uint16Array)(view(ids.bufferView)),
      origin: node.translation,
      step: node.scale[0],
    };
  });
}

// The solid world around one place: triangles in a grid of squares.
export function buildWindow(parts, cx, cz) {
  const lo = [cx - WINDOW, cz - WINDOW],
    side = Math.ceil((WINDOW * 2) / SQUARE),
    squares = Array.from({ length: side * side }, () => []),
    kinds = [],
    normals = [];
  let corners = new Float32Array(9 * 32768);
  const p = new Float64Array(9);
  for (const { kind, points, index, origin, step } of parts) {
    const x0 = (lo[0] - origin[0]) / step,
      x1 = (lo[0] + WINDOW * 2 - origin[0]) / step,
      z0 = (lo[1] - origin[2]) / step,
      z1 = (lo[1] + WINDOW * 2 - origin[2]) / step;
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t] * 4,
        b = index[t + 1] * 4,
        c = index[t + 2] * 4;
      const ax = points[a],
        bx = points[b],
        dx = points[c],
        az = points[a + 2],
        bz = points[b + 2],
        dz = points[c + 2];
      const minX = Math.min(ax, bx, dx),
        maxX = Math.max(ax, bx, dx),
        minZ = Math.min(az, bz, dz),
        maxZ = Math.max(az, bz, dz);
      if (maxX < x0 || minX > x1 || maxZ < z0 || minZ > z1) continue;
      for (let k = 0; k < 3; k++) {
        p[k] = points[a + k] * step + origin[k];
        p[3 + k] = points[b + k] * step + origin[k];
        p[6 + k] = points[c + k] * step + origin[k];
      }
      const ux = p[3] - p[0],
        uy = p[4] - p[1],
        uz = p[5] - p[2],
        vx = p[6] - p[0],
        vy = p[7] - p[1],
        vz = p[8] - p[2],
        nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx,
        l = Math.hypot(nx, ny, nz);
      if (!l) continue;
      const id = kinds.push(kind) - 1;
      if (id * 9 + 9 > corners.length) {
        const more = new Float32Array(corners.length * 2);
        more.set(corners);
        corners = more;
      }
      corners.set(p, id * 9);
      normals.push(Math.abs(ny / l));
      const i0 = Math.max(0, Math.floor((minX * step + origin[0] - lo[0]) / SQUARE)),
        i1 = Math.min(side - 1, Math.floor((maxX * step + origin[0] - lo[0]) / SQUARE)),
        j0 = Math.max(0, Math.floor((minZ * step + origin[2] - lo[1]) / SQUARE)),
        j1 = Math.min(side - 1, Math.floor((maxZ * step + origin[2] - lo[1]) / SQUARE));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) squares[j * side + i].push(id);
    }
  }
  return { centre: [cx, cz], lo, side, squares, corners, kinds, normals, triangles: kinds.length };
}
const squareAt = (w, x, z) => {
  const i = Math.floor((x - w.lo[0]) / SQUARE),
    j = Math.floor((z - w.lo[1]) / SQUARE);
  return i < 0 || j < 0 || i >= w.side || j >= w.side ? null : w.squares[j * w.side + i];
};
function heightOn(p, o, x, z) {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.subarray(o, o + 9),
    d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(d) < 1e-9) return null;
  const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d,
    v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
  if (u < -1e-5 || v < -1e-5 || u + v > 1.00001) return null;
  return u * ay + v * by + (1 - u - v) * cy;
}

// Highest surface to stand on at or below `ceiling`; the water there; and the land beneath everything.
export function surfaceAt(w, x, z, ceiling = Infinity, lift = 0) {
  let floor = null,
    water = null,
    land = null;
  for (const id of squareAt(w, x, z) || []) {
    const kind = w.kinds[id];
    if (kind < STILL_WATER && w.normals[id] < 0.35) continue;
    const y = heightOn(w.corners, id * 9, x, z);
    if (y === null) continue;
    if (kind >= STILL_WATER) water = Math.max(water ?? -Infinity, y + (kind === TIDAL_WATER ? lift : 0));
    else {
      if (kind === GROUND) land = Math.max(land ?? -Infinity, y);
      if (y <= ceiling) floor = Math.max(floor ?? -Infinity, y);
    }
  }
  return { floor, water, land };
}

// Nearest point, in plan, of the part of a triangle that stands between two heights.
function nearestInBand(p, o, low, high, x, z) {
  let poly = [0, 3, 6].map((k) => [p[o + k], p[o + k + 1], p[o + k + 2]]);
  for (const [level, sign] of [
    [low, 1],
    [high, -1],
  ]) {
    const next = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length],
        da = (a[1] - level) * sign,
        db = (b[1] - level) * sign;
      if (da >= 0) next.push(a);
      if (da >= 0 !== db >= 0) next.push(a.map((v, k) => v + ((b[k] - v) * da) / (da - db)));
    });
    poly = next;
    if (!poly.length) return null;
  }
  let best = null;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length],
      ex = b[0] - a[0],
      ez = b[2] - a[2],
      l = ex * ex + ez * ez,
      t = l ? Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[2]) * ez) / l)) : 0,
      dx = x - a[0] - ex * t,
      dz = z - a[2] - ez * t,
      d = Math.hypot(dx, dz);
    if (!best || d < best[0]) best = [d, dx, dz];
  });
  return best;
}
// Move a body standing at height `feet` out of any wall it touches. Null if it cannot stand clear.
export function pushOut(w, x, z, feet, radius = BODY.radius) {
  for (let round = 0; round < 6; round++) {
    let worst = null;
    const seen = new Set();
    for (const [ox, oz] of [
      [-radius, -radius],
      [radius, -radius],
      [-radius, radius],
      [radius, radius],
    ])
      for (const id of squareAt(w, x + ox, z + oz) || []) {
        if (seen.has(id)) continue;
        seen.add(id);
        if (w.kinds[id] !== SOLID || w.normals[id] > STEEP) continue;
        const near = nearestInBand(w.corners, id * 9, feet + BODY.step, feet + BODY.head, x, z);
        if (near && near[0] < radius - 1e-4 && (!worst || near[0] < worst[0])) worst = near;
      }
    if (!worst) return [x, z];
    const [d, dx, dz] = worst;
    if (d < 1e-6) return null;
    x += (dx / d) * (radius - d + 1e-3);
    z += (dz / d) * (radius - d + 1e-3);
  }
  return null;
}
// One small step. Returns the new [x, feet, z], or null where the way is blocked.
export function tryStep(w, [x, feet, z], dx, dz, lift = 0) {
  const at = pushOut(w, x + dx, z + dz, feet);
  if (!at || Math.hypot(at[0] - x, at[1] - z) > Math.hypot(dx, dz) + BODY.radius) return null;
  const { floor, water } = surfaceAt(w, ...at, feet + BODY.step, lift);
  if (floor === null || floor < feet - BODY.drop) return null;
  if (water !== null && water - floor > BODY.wade) {
    // Caught by a rising tide you may still wade out, never further in.
    const here = surfaceAt(w, x, z, feet + BODY.step, lift).water;
    if (here === null || water - floor >= here - feet) return null;
  }
  // Rising onto a kerb, or stepping down beside a low wall, must not leave the body inside something.
  const clear = pushOut(w, ...at, floor);
  return clear && Math.hypot(clear[0] - x, clear[1] - z) < Math.hypot(dx, dz) + BODY.radius
    ? [clear[0], floor, clear[1]]
    : null;
}
export function walk(w, from, dx, dz, lift = 0) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
  let at = from;
  for (let i = 0; i < steps; i++) {
    const [sx, sz] = [dx / steps, dz / steps],
      next = tryStep(w, at, sx, sz, lift) || tryStep(w, at, sx, 0, lift) || tryStep(w, at, 0, sz, lift);
    if (!next) break;
    at = next;
  }
  return at;
}
// Somewhere open near (x, z) to come down: on the land or a road over it, never on a roof or in the river.
export function landingNear(w, x, z, lift = 0) {
  for (let r = 0; r < WINDOW - 6; r += 1.5)
    for (let k = 0, n = Math.max(1, Math.round(r * 2)); k < n; k++) {
      const px = x + r * Math.cos((k * 2 * Math.PI) / n),
        pz = z + r * Math.sin((k * 2 * Math.PI) / n),
        { floor, water, land } = surfaceAt(w, px, pz, Infinity, lift);
      if (floor === null || land === null || floor - land > 0.6 || (water !== null && water > floor)) continue;
      const clear = pushOut(w, px, pz, floor, BODY.radius + 0.5);
      if (clear && Math.hypot(clear[0] - px, clear[1] - pz) < 0.01) return [px, floor, pz];
    }
  return null;
}

/* ---------- Loading ---------- */
export function createSolidWorld({ world, fetchTile }) {
  const cells = new Map(), // tile -> { parts, promise, used }
    standing = []; // solid parts of buildings that are in no tile
  const tiles = () => [...world.tiles, ...(world.beyond ?? [])].filter((t) => t.level === 1);
  let window = null,
    building = null,
    clock = 0;
  const near = (t, x, z) =>
    t.box[0] <= x + WINDOW && t.box[3] >= x - WINDOW && t.box[2] <= z + WINDOW && t.box[5] >= z - WINDOW;
  function cell(tile) {
    if (!cells.has(tile)) {
      const promise = Promise.all([fetchTile(tile), MeshoptDecoder.ready])
        .then(([buffer]) => decodeSolid(buffer, world.groups))
        .catch((error) => {
          cells.delete(tile);
          throw error;
        });
      cells.set(tile, { promise });
    }
    const c = cells.get(tile);
    c.used = ++clock;
    return c.promise;
  }
  async function around(x, z) {
    const parts = await Promise.all([...tiles().filter((t) => near(t, x, z)), world.water].map(cell));
    for (const [tile] of [...cells].sort((a, b) => b[1].used - a[1].used).slice(16)) cells.delete(tile);
    return buildWindow([...parts.flat(), ...standing], x, z);
  }
  return {
    // `corners`: x y z of one triangle after another
    stand(corners) {
      const points = new Float32Array((corners.length / 3) * 4);
      for (let i = 0; i < corners.length / 3; i++) points.set(corners.slice(i * 3, i * 3 + 3), i * 4);
      standing.push({
        kind: SOLID,
        points,
        index: points.map((_, i) => i).subarray(0, points.length / 4),
        origin: [0, 0, 0],
        step: 1,
      });
    },
    get window() {
      return window;
    },
    async enter(x, z) {
      window = await around(x, z);
      return window;
    },
    // Keeps the window ahead of the reader. The old one serves until the new one is ready.
    follow(x, z) {
      if (building || !window) return;
      if (Math.hypot(x - window.centre[0], z - window.centre[1]) < RENEW) return;
      building = around(x, z)
        .then((w) => (window = w))
        .catch(() => {}) // the edge of the old window stops the reader; the next step tries again
        .finally(() => (building = null));
    },
    clear() {
      window = null;
      cells.clear();
    },
  };
}
