// Locks and flood gates on the Lea Navigation, the back rivers and the canals, about 1895: gates, walls, islands, footbridges.
// Data: docs/data/lea-locks.json from scripts/build_lea_locks.py (register: data/maps/lea-locks-1893.txt).
// What is known and what is guessed: scenes/lea-locks/SOURCES.md.
import { flatSurface, polygonShape } from './lib/geometry.js';
import { yardKit } from './yard-layer.js';

const inside = (ring, x, z) => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i],
      [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};

// The chambers that the drawn ground had covered are dug out of it. Only the picture changes: the flood model keeps its own ground.
export function digLocks(data) {
  if (!data.leaLocks) return;
  // The short passage that stood for Bow Locks before they were drawn: now part of the tidal creek at the foot of the overfall.
  for (const c of data.riverNetwork.reviewedConnections.connections)
    if (c.id === 'bow-locks') {
      data.riverNetwork.tide.polygons = [...data.riverNetwork.tide.polygons, ...c.polygons];
      c.polygons = [];
    }
  for (const { chambers, aprons } of data.leaLocks.locks)
    for (const { ring, bed } of [...chambers, ...aprons.map((a) => ({ ring: a.dig, bed: -2.4 }))]) {
      const xs = ring.map((q) => q[0]),
        zs = ring.map((q) => q[1]),
        [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      for (const { positions: p } of [data.riverNetwork, data.riverNetwork.liteMesh, data.riverSystem].filter(Boolean))
        for (let i = 0; i < p.length; i += 3)
          if (p[i] > x0 && p[i] < x1 && p[i + 2] > z0 && p[i + 2] < z1 && inside(ring, p[i], p[i + 2]))
            p[i + 1] = Math.min(p[i + 1], bed);
    }
}

const name = 'Lea locks',
  FOOT = -2.7;

export function leaLocks({ THREE, scene, data, materials: m, lite }) {
  if (!data) return null;
  const { batch, quad, bar, frame, tint, stone, timber, plank, iron } = yardKit({
      THREE,
      scene,
      materials: m,
      data,
      name,
    }),
    brick = tint(m.brick, '#6f5d50'),
    black = tint(m.wood, '#38352f'),
    white = tint(m.wood, '#d9d5c8');
  const run = (line, step) => {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      step(frame(a, [b[0] - a[0], b[1] - a[1]]), Math.hypot(b[0] - a[0], b[1] - a[1]), i);
    }
  };
  for (const lock of data.locks) {
    const top = lock.coping;

    /* Walls: brick, with a stone coping. */
    for (const { width, line } of lock.walls)
      run(line, (at, n) => {
        at.block(brick, -0.1, n + 0.1, FOOT, top - 0.3, 0, width);
        at.block(stone, -0.15, n + 0.15, top - 0.3, top, -0.06, width + 0.1);
      });
    for (const ring of lock.islands) {
      const lid = new THREE.Mesh(new THREE.ShapeGeometry(polygonShape(THREE, [ring])), stone);
      lid.rotation.x = -Math.PI / 2;
      lid.position.y = top;
      lid.name = `${name} — island`;
      scene.add(lid);
      run([...ring, ring[0]], (at, n) => {
        quad(brick, at(0, FOOT), at(n, FOOT), at(n, top - 0.3), at(0, top - 0.3));
        quad(stone, at(0, top - 0.3), at(n, top - 0.3), at(n, top), at(0, top));
      });
    }
    for (const { ring, water } of lock.chambers) flatSurface(THREE, scene, [[ring]], m.water, water);

    /* Gates: two leaves meeting in a point towards the higher water, each with its balance beam. */
    for (const {
      line: [a, apex, b],
      beam,
    } of lock.gates)
      // prettier-ignore
      for (const heel of [a, b]) {
        const d = [apex[0] - heel[0], apex[1] - heel[1]],
          n = Math.hypot(...d),
          at = frame(heel, d),
          high = top + 0.1;
        at.block(black, 0, n, FOOT + 0.3, high, -0.13, 0.13);
        // Heel and mitre posts, rails across the face, and the top rail a man could walk on.
        for (const p of [0.12, n - 0.12]) at.block(black, p - 0.16, p + 0.16, FOOT + 0.3, high + 0.12, -0.2, 0.2);
        at.block(timber, 0, n, high - 0.05, high + 0.07, -0.24, 0.24);
        if (!lite) for (let y = high - 0.7; y > -1.6; y -= 0.75) at.block(timber, 0.2, n - 0.2, y, y + 0.2, -0.21, 0.21);
        if (beam) {
          at.block(black, -beam, n * 0.92, high + 0.62, high + 0.92, -0.16, 0.16);
          at.block(white, -beam - 0.03, -beam + 0.45, high + 0.6, high + 0.94, -0.18, 0.18);
          for (const p of [0.12, n * 0.86]) at.block(black, p - 0.1, p + 0.1, high, high + 0.65, -0.12, 0.12);
        } else {
          // Flood gates: a rack post to wind each leaf's sluice.
          bar(iron, at(n * 0.5, high, 0), at(n * 0.5, high + 0.95, 0), 0.05);
          bar(iron, at(n * 0.5 - 0.25, high + 0.9, 0), at(n * 0.5 + 0.25, high + 0.9, 0), 0.035);
        }
      }

    /* Footbridges: planks on two beams, a handrail each side, steps at the ends. */
    for (const { width, rise, line } of lock.bridges) {
      const y = top + rise,
        half = width / 2;
      run(line, (at, n, i) => {
        at.block(plank, -0.05, n + 0.05, y - 0.08, y, -half, half);
        for (const s of [-1, 1]) {
          at.block(timber, 0, n, y - 0.36, y - 0.08, s * half - 0.12, s * half + 0.12);
          for (const h of [0.55, 1.05]) bar(white, at(0, y + h, s * half), at(n, y + h, s * half), 0.035);
          const posts = Math.max(1, Math.round(n / 2));
          for (let k = 0; k <= posts; k++)
            bar(white, at((n * k) / posts, y - 0.2, s * half), at((n * k) / posts, y + 1.05, s * half), 0.045);
        }
        const steps = Math.ceil(rise / 0.2);
        for (const end of [i === 1 && -1, i === line.length - 1 && 1])
          for (let k = 1; end && k <= steps; k++) {
            const p = [end < 0 ? -0.28 * k : n + 0.28 * (k - 1), end < 0 ? -0.28 * (k - 1) : n + 0.28 * k];
            at.block(plank, ...p, top - 0.5, y - (rise * k) / steps, -half, half);
          }
      });
    }

    /* The stepped stone overfall, in broad courses falling to the creek. */
    for (const { brink, toe } of lock.aprons) {
      const courses = 7,
        p = (i, k, drop) => {
          const [ax, az, ay] = brink[i],
            [bx, bz] = toe[i],
            t = k / courses;
          return [ax + (bx - ax) * t, ay + (-2.1 - ay) * (drop / courses), az + (bz - az) * t];
        };
      for (let i = 1; i < brink.length; i++)
        for (let k = -1; k < courses; k++) {
          if (k < 0) {
            // A kerb along the brink, reaching back over the edge of the digging.
            quad(stone, p(i - 1, -0.9, 0), p(i, -0.9, 0), p(i, 0, 0), p(i - 1, 0, 0));
            continue;
          }
          quad(stone, p(i - 1, k, k), p(i, k, k), p(i, k + 1, k), p(i - 1, k + 1, k));
          quad(brick, p(i - 1, k + 1, k), p(i, k + 1, k), p(i, k + 1, k + 1), p(i - 1, k + 1, k + 1));
        }
    }
  }
  batch.build(THREE, scene, { name: `${name} — gates, walls and footbridges` });
  return { locks: data.locks.length };
}
