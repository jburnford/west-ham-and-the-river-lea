// The streets of Silvertown: terraced houses with their bays and yards, shops, pubs, St Mark's Church and the station.
// Data: docs/data/silvertown-town.json from scripts/build_silvertown_town.py. The house front follows a photograph of
// Wilton Street in 1888. Sources: scenes/silvertown-town/SOURCES.md.
import { factoryBuildings } from './factory-buildings.js';
import { yardKit } from './yard-layer.js';
import { createRandom } from './lib/prng.js';
import { foliage } from './mapped-trees.js';
import { dirtMaterial } from './south-transport.js';
import { houseTypes } from './house-types.js';
import { blackwallLandmarks } from './blackwall-landmarks.js';

// The same drawing serves Canning Town and Custom House (scripts/build_canning_town.py): older houses with
// flat fronts, round-arched doors and party walls standing above the slates.
export async function loadSilvertownTown(load, file = 'silvertown-town') {
  const data = await load(`./data/${file}.json`);
  const { earth } = data.surfaces;
  earth.positions = new Float32Array(await load(`./data/${earth.positionFile}`, 'buffer'));
  earth.indices = new Uint32Array(await load(`./data/${earth.indexFile}`, 'buffer'));
  return data;
}

// Bare trodden earth around the houses: no lawns. Laid with the streets, so that distant ground does not come through it.
export function silvertownGround({ THREE, scene, data, materials: m }) {
  if (!data) return;
  const { positions, indices } = data.surfaces.earth,
    g = new THREE.BufferGeometry(),
    uv = new Float32Array((positions.length / 3) * 2);
  for (let i = 0; i < uv.length / 2; i++) uv.set([positions[i * 3], positions[i * 3 + 2]], i * 2);
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, dirtMaterial(THREE, m));
  mesh.name = `${data.sites[0].name} — bare earth around the houses`;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function silvertownTown({ THREE, scene, data, materials: m, box, cylinder, beam, lite }) {
  if (!data) return null;
  const name = `${data.sites[0].name} streets`;
  const kit = yardKit({ THREE, scene, materials: m, data, name });
  const { tint, batch, quad, bar, frame, timber, plank, slate, iron, red, trim, glass, dark, steel } = kit;
  const stock = ['#9a8a70', '#8f7f68', '#a19077'].map((c) => tint(m.brick, c)),
    curtain = tint(m.window, '#8d938c'),
    cement = tint(m.stone, '#a49d8e'),
    gauged = tint(m.brick, '#7d5f4c'),
    copings = tint(m.stone, '#8d8778'),
    doors = ['#3d4a3b', '#4a3329', '#2f3a45', '#5a4632'].map((c) => tint(m.wood, c)),
    fence = tint(m.wood, '#94866f'),
    paint = ['#3b2f2a', '#2c3a33', '#4a2b28'].map((c) => tint(m.wood, c)),
    awning = tint(m.wood, '#a9a08a'),
    terracotta = tint(m.brick, '#b09a78'),
    banded = tint(m.roof, '#5f5c68'),
    clad = tint(m.iron, '#83857f');
  const tri = (material, a, b, c) => batch.triangle(material, a, b, c);

  /* ---------- Houses ---------- */
  const north = data.towers && houseTypes({ kit, materials: m, lite, name });
  data.houses.forEach((h, n) => {
    if (north) return north.house(h, n);
    const at = frame(h.at, [Math.cos(h.turn), Math.sin(h.turn)], h.y),
      parapet = h.front === 'parapet',
      render = h.front === 'render',
      wall = render ? cement : stock[Math.abs(Math.round(h.at[0] / 41) + Math.round(h.at[1] / 67)) % 3],
      [u0, u1] = h.u,
      [f, b] = h.v,
      w = u1 - u0,
      low = h.foot - h.y,
      eaves = 5.5,
      mid = (f + b) / 2,
      ridge = eaves + (b - f) * (parapet ? 0.13 : 0.3);
    // Openings lie just proud of the wall. d is the wall, s which way it faces (-1 the street).
    const pane = (material, a0, a1, y0, y1, d, s) => quad(material, at(a0, y0, d + s * 0.04), at(a1, y0, d + s * 0.04), at(a1, y1, d + s * 0.04), at(a0, y1, d + s * 0.04)); // prettier-ignore
    const sash = (a, y, d, s, wide = 0.95, tall = 1.55) => {
      pane(n % 3 ? glass : curtain, a - wide / 2, a + wide / 2, y, y + tall, d, s);
      if (lite) return;
      pane(trim, a - wide / 2 - 0.08, a + wide / 2 + 0.08, y - 0.14, y, d, s * 1.6);
      if (parapet && s < 0) pane(gauged, a - wide / 2 - 0.12, a + wide / 2 + 0.12, y + tall, y + tall + 0.24, d, s);
      pane(trim, a - wide / 2, a + wide / 2, y + tall * 0.48, y + tall * 0.54, d, s * 1.5);
    };
    quad(wall, at(u0, low, f), at(u1, low, f), at(u1, eaves, f), at(u0, eaves, f));
    quad(wall, at(u0, low, b), at(u1, low, b), at(u1, eaves, b), at(u0, eaves, b));
    const o = 0.22,
      hips = h.open.map((open, k) => (k ? u1 : u0) + (render && open ? (k ? -1 : 1) * Math.min(w * 0.8, mid - f) : 0));
    h.open.forEach((open, k) => {
      if (!open) return;
      const u = k ? u1 : u0;
      quad(wall, at(u, low, f), at(u, low, b), at(u, eaves, b), at(u, eaves, f));
      if (render)
        tri(slate, at(u + (k ? o : -o), eaves - 0.1, f - o), at(u + (k ? o : -o), eaves - 0.1, b + o), at(hips[k], ridge, mid)); // prettier-ignore
      else tri(wall, at(u, eaves, f), at(u, eaves, b), at(u, ridge, mid));
    });
    // A roof of slate; behind a parapet it is low, and starts at the back of the wall.
    for (const e of [parapet ? f + 0.2 : f - o, b + o]) quad(slate, at(u0 - (render && h.open[0] ? o : 0), eaves - 0.1, e), at(u1 + (render && h.open[1] ? o : 0), eaves - 0.1, e), at(hips[1], ridge, mid), at(hips[0], ridge, mid)); // prettier-ignore
    if (parapet) {
      const top = eaves + 0.95;
      at.block(wall, u0, u1, eaves - 0.05, top, f, f + 0.24);
      at.block(copings, u0, u1, top, top + 0.09, f - 0.06, f + 0.3);
      if (!lite) for (const [y, out] of [[top - 0.32, 0.05], [top - 0.2, 0.1]]) at.block(gauged, u0, u1, y, y + 0.12, f - out, f); // prettier-ignore
    }

    if (data.partyWalls && !h.bay && !h.front && !lite)
      for (const [k, u] of [u0, u1].entries()) {
        if (k && !h.open[1]) continue; // each house builds the wall on its left, the last its right too
        const [p, q] = [u - 0.12, u + 0.12];
        for (const e of [f - o, b + o]) {
          for (const v of [p, q]) quad(wall, at(v, eaves - 0.15, e), at(v, ridge - 0.05, mid), at(v, ridge + 0.32, mid), at(v, eaves + 0.22, e)); // prettier-ignore
          quad(
            trim,
            at(p, eaves + 0.22, e),
            at(q, eaves + 0.22, e),
            at(q, ridge + 0.32, mid),
            at(p, ridge + 0.32, mid)
          );
          quad(wall, at(p, eaves - 0.15, e), at(q, eaves - 0.15, e), at(q, eaves + 0.22, e), at(p, eaves + 0.22, e));
        }
      }

    // The chimney stands on the party wall over the back addition, its other half built by the neighbour.
    const back = h.rear ? (h.rear[0] + h.rear[1]) / 2 : n % 2 ? 1 : -1,
      side = back > (u0 + u1) / 2 ? 1 : -1,
      stack = side > 0 ? u1 : u0;
    const c0 = Math.min(stack, stack - side * 0.42),
      c1 = Math.max(stack, stack - side * 0.42);
    at.block(wall, c0, c1, ridge - 0.9, ridge + 1.15, mid - 0.55, mid + 0.55);
    if (!lite) for (const d of h.front ? [-0.39, -0.13, 0.13, 0.39] : [-0.3, 0.3]) at.block(red, (c0 + c1) / 2 - 0.1, (c0 + c1) / 2 + 0.1, ridge + 1.15, ridge + 1.6, mid + d - 0.1, mid + d + 0.1); // prettier-ignore

    // The street front.
    const doorAt = h.bay ? ((h.bay[0] + h.bay[1]) / 2 > (u0 + u1) / 2 ? -1 : 1) : -side,
      door = doorAt < 0 ? u0 + 0.75 : u1 - 0.75,
      room = h.bay ? (h.bay[0] + h.bay[1]) / 2 : (u0 + u1) / 2 - doorAt * w * 0.2;
    if (h.shop) {
      const p = paint[n % 3];
      pane(p, u0 + 0.05, u1 - 0.05, 0, 3.1, f, -2);
      pane(glass, u0 + 0.35, u1 - 1.4, 0.75, 2.45, f, -3);
      pane(doors[n % 4], u1 - 1.2, u1 - 0.35, 0.05, 2.3, f, -3);
      pane(trim, u0 + 0.2, u1 - 0.2, 2.62, 2.98, f, -3);
      quad(awning, at(u0 + 0.2, 2.6, f - 0.1), at(u1 - 0.2, 2.6, f - 0.1), at(u1 - 0.2, 2.05, f - 1.5), at(u0 + 0.2, 2.05, f - 1.5)); // prettier-ignore
    } else {
      pane(doors[n % 4], door - 0.43, door + 0.43, 0.05, 2.15, f, -1);
      pane(glass, door - 0.43, door + 0.43, 2.2, 2.55, f, -1);
      if (parapet) pane(gauged, door - 0.53, door + 0.53, 2.55, 2.79, f, -1);
      else if (data.partyWalls && !h.bay) {
        // A round arch of brick over the door, its fanlight inside it.
        const arch = (q, y, k, a) => at(door + Math.cos(a) * q, y + Math.sin(a) * q, f - 0.04 * k);
        const steps = lite ? 0 : 6;
        for (let i = 0; i < steps; i++) {
          const [p, q] = [(i * Math.PI) / steps, ((i + 1) * Math.PI) / steps];
          tri(glass, at(door, 2.54, f - 0.04), arch(0.43, 2.54, 1, p), arch(0.43, 2.54, 1, q));
          if (!render) quad(red, arch(0.45, 2.54, 1.6, p), arch(0.62, 2.54, 1.6, p), arch(0.62, 2.54, 1.6, q), arch(0.45, 2.54, 1.6, q)); // prettier-ignore
        }
      } else if (!lite) pane(red, door - 0.52, door + 0.52, 2.58, 2.74, f, -1);
      if (h.bay) {
        const [a, z, front] = h.bay,
          depth = Math.max(front, f - 1),
          in0 = a + 0.45,
          in1 = z - 0.45;
        const plan = [[a, f], [in0, depth], [in1, depth], [z, f]]; // prettier-ignore
        for (let i = 0; i < 3; i++) {
          const [[pa, pd], [qa, qd]] = [plan[i], plan[i + 1]];
          quad(wall, at(pa, low, pd), at(qa, low, qd), at(qa, 2.75, qd), at(pa, 2.75, pd));
          const mix = (t, y) => at(pa + (qa - pa) * t, y, pd + (qd - pd) * t - 0.05);
          if (i === 1 || !lite) quad(glass, mix(0.14, 0.85), mix(0.86, 0.85), mix(0.86, 2.4), mix(0.14, 2.4));
        }
        const e = 0.18,
          lid = [[a - e, f], [in0 - e, depth - e], [in1 + e, depth - e], [z + e, f]]; // prettier-ignore
        const top = [[a + 0.5, f], [z - 0.5, f]]; // prettier-ignore
        quad(slate, at(lid[1][0], 2.75, lid[1][1]), at(lid[2][0], 2.75, lid[2][1]), at(top[1][0], 3.35, f), at(top[0][0], 3.35, f)); // prettier-ignore
        tri(slate, at(lid[0][0], 2.75, f), at(lid[1][0], 2.75, lid[1][1]), at(top[0][0], 3.35, f));
        tri(slate, at(lid[2][0], 2.75, lid[2][1]), at(lid[3][0], 2.75, f), at(top[1][0], 3.35, f));
      } else sash(room, 0.9, f, -1);
    }
    sash(room, 3.7, f, -1);
    if (w > 4.4) sash(door, 3.7, f, -1, 0.8);
    sash((u0 + u1) / 2 - side * w * 0.22, 3.6, b, 1, 0.85);

    if (h.rear) {
      const [r0, r1, end] = h.rear,
        tall = (r1 - r0) * (end - b) > 9 ? 4.7 : 2.5,
        far = end;
      const s = side > 0 ? [r0, r1] : [r1, r0]; // open side first, then the party side
      quad(wall, at(r0, low, far), at(r1, low, far), at(r1, tall, far), at(r0, tall, far));
      for (const u of [r0, r1]) quad(wall, at(u, low, b), at(u, low, far), at(u, tall, far), at(u, tall, b));
      tri(wall, at(s[0], tall, far), at(s[1], tall, far), at(s[1], tall + 0.9, far));
      quad(slate, at(s[0], tall - 0.05, b), at(s[0], tall - 0.05, far + 0.1), at(s[1], tall + 0.95, far + 0.1), at(s[1], tall + 0.95, b)); // prettier-ignore
      if (!lite && r1 - r0 > 1.5) sash((r0 + r1) / 2, tall > 4 ? 3.1 : 1, far, 1, 0.75, 1.2);
    }
    // Yard fences, each house building the one on its left and the last in a row its right.
    if (h.yard > 1.5 && !lite) {
      const y = 1.55,
        run = (a0, d0, a1, d1) => quad(fence, at(a0, low, d0), at(a1, low, d1), at(a1, y, d1), at(a0, y, d0));
      const start = b + 0.05,
        stop = b + h.yard;
      run(u0, start, u0, stop);
      if (h.open[1]) run(u1, start, u1, stop);
      run(u0, stop, u1, stop);
    }
    if (h.forecourt && !lite) {
      const d = f - h.forecourt;
      if (h.bay && d > h.bay[2] - 0.25) return;
      const gate = door + 0.5 < u1 ? [door - 0.45, door + 0.45] : [u1 - 0.95, u1];
      for (const [a, z] of [
        [u0, gate[0]],
        [gate[1], u1],
      ]) {
        // prettier-ignore
        if (z - a < 0.2) continue;
        at.block(stock[0], a, z, low, 0.35, d - 0.1, d + 0.1);
        bar(iron, at(a, 0.95, d), at(z, 0.95, d), 0.025);
        for (let k = a + 0.1; k < z; k += 0.32) bar(iron, at(k, 0.35, d), at(k, 0.95, d), 0.014);
      }
      for (const u of h.open[1] ? [u0, u1] : [u0]) bar(iron, at(u, 0.95, d), at(u, 0.95, f), 0.025);
    }
  });
  for (const { ring, y } of data.sheds) {
    ring.forEach(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length];
      quad(stock[1], [ax, y - 0.3, az], [bx, y - 0.3, bz], [bx, y + 2.2, bz], [ax, y + 2.2, az]);
    });
    for (let i = 1; i < ring.length - 1; i++) tri(slate, [ring[0][0], y + 2.35, ring[0][1]], [ring[i][0], y + 2.2, ring[i][1]], [ring[i + 1][0], y + 2.2, ring[i + 1][1]]); // prettier-ignore
  }

  /* ---------- Schools, chapels, pubs and works ---------- */
  const { ranges } = factoryBuildings({ THREE, scene, materials: m, data, box, cylinder, beam });
  for (const p of data.pubs)
    for (const [i, wall] of p.walls.entries()) {
      let [a, z] = wall;
      const mid = [(a[0] + z[0]) / 2 - p.centre[0], (a[1] + z[1]) / 2 - p.centre[1]];
      // Draw every wall left to right as seen from the street, so the lettering reads the right way.
      if ((z[0] - a[0]) * mid[1] - (z[1] - a[1]) * mid[0] < 0) [a, z] = [z, a];
      const n = Math.hypot(z[0] - a[0], z[1] - a[1]),
        at = frame(a, [z[0] - a[0], z[1] - a[1]], p.y);
      quad(paint[2], at(0, 0, 0.24), at(n, 0, 0.24), at(n, 3.5, 0.24), at(0, 3.5, 0.24));
      const bays = Math.max(1, Math.round(n / 2.8));
      for (let k = 0; k < bays; k++) {
        const c = ((k + 0.5) * n) / bays,
          half = Math.min(1, n / bays / 2 - 0.25),
          isDoor = k % 3 === 1;
        quad(isDoor ? dark : glass, at(c - half, isDoor ? 0.05 : 0.9, 0.28), at(c + half, isDoor ? 0.05 : 0.9, 0.28), at(c + half, 2.75, 0.28), at(c - half, 2.75, 0.28)); // prettier-ignore
      }
      at.block(trim, 0, n, 3.5, 3.72, 0, 0.42);
      if (n > 5 && !lite) kit.panel(kit.sign([p.name ? p.name.split(', ')[0].toUpperCase() : 'WINES, ALES & SPIRITS'], [n - 0.6, 0.55], { ground: '#241f1b', ink: '#d9b45a', size: 0.7 }), at, 0.3, 2.88, 0.3, n - 0.6, 0.55, `${name} — pub name`); // prettier-ignore
      if (i === 0) {
        bar(iron, at(n / 2, 4.3, 0.1), at(n / 2, 4.3, 1.1), 0.04);
        at.block(glass, n / 2 - 0.22, n / 2 + 0.22, 3.6, 4.2, 0.75, 1.2);
      }
    }

  /* ---------- The grain elevators: timber silos clad in iron ---------- */
  for (const { x, z, side, turn, faces, reach, y } of data.silos ?? []) {
    const a = (turn * Math.PI) / 180,
      at = frame([x, z], [Math.cos(a), Math.sin(a)], y),
      r = side / 2,
      w = faces === 'south' ? 1 : -1, // towards the water
      out = (d) => w * (r + d);
    at.block(clad, -r, r, -0.5, 24.4, -r, r);
    for (const s of [-1, 1]) quad(slate, at(-r - 0.3, 24.3, s * (r + 0.3)), at(r + 0.3, 24.3, s * (r + 0.3)), at(r + 0.3, 30.5, 0), at(-r - 0.3, 30.5, 0)); // prettier-ignore
    for (const a of [-r, r]) tri(clad, at(a, 24.4, -r), at(a, 24.4, r), at(a, 30.4, 0));
    for (let h = 4; h < 24; h += 4) for (const s of [-1, 1]) bar(iron, at(-r, h, s * (r + 0.04)), at(r, h, s * (r + 0.04)), 0.07); // prettier-ignore
    // The elevator: a tower where the quay has room for one, otherwise hung from the wall, with its arm out over the barges.
    const depth = reach > 1 ? reach - 0.3 : 0.9;
    at.block(clad, -1.2, 1.2, reach > 1 ? 0 : 9, 26, Math.min(out(0), out(depth)), Math.max(out(0), out(depth)));
    for (const s of [-0.5, 0.5]) bar(iron, at(s, 13, out(depth)), at(s, 4, out(reach + 4)), 0.14);
    bar(iron, at(0, 22, out(depth)), at(0, 4, out(reach + 4)), 0.05);
  }

  /* ---------- School walls, and the young trees of a recreation ground ---------- */
  for (const line of data.schoolWalls ?? [])
    for (let i = 1; i < line.length; i++) {
      const [ax, az, ay] = line[i - 1],
        [bx, bz, by] = line[i],
        n = Math.hypot(bx - ax, bz - az),
        at = frame([ax, az], [bx - ax, bz - az], (ay + by) / 2);
      at.block(stock[0], 0, n, -0.5, 1.9, -0.12, 0.12);
      at.block(trim, 0, n, 1.9, 2, -0.17, 0.17);
    }
  for (const t of data.towers ?? []) north.tower(t);
  if (data.dockWalls) blackwallLandmarks({ THREE, scene, materials: m, data, kit, name });
  if (data.trees?.length) trees(data.trees);
  if (data.limes?.length) trees(data.limes, 'street limes');

  if (data.church) church(data.church);
  for (const s of data.stations ?? [{ name: 'Silvertown', ...data.station }]) station(s);

  function trees(places, what = 'trees of the recreation ground') {
    const rnd = createRandom(1893),
      { leaves, bark } = foliage(THREE, rnd),
      sprays = lite ? 26 : 70,
      soup = leaves.map(() => ({ position: [], uv: [] }));
    for (const [x, z, y] of places) {
      const h = 5 + rnd() * 1.6,
        r = 1.4 + rnd() * 0.5;
      bar(bark, [x, y - 0.3, z], [x + (rnd() - 0.5) * 0.3, y + h * 0.6, z], 0.08);
      for (let j = 0; j < sprays; j++) {
        const a = rnd() * Math.PI * 2,
          v = rnd() * 2 - 1,
          q = Math.cbrt(rnd()),
          ring = Math.sqrt(1 - v * v) * r * q,
          c = [x + Math.cos(a) * ring, y + h * 0.68 + v * h * 0.3 * q, z + Math.sin(a) * ring],
          half = (lite ? 0.75 : 0.5) + rnd() * 0.3,
          spin = rnd() * Math.PI,
          lean = (rnd() - 0.5) * 2;
        const u = [Math.cos(spin) * half, 0, Math.sin(spin) * half],
          w = [-Math.sin(spin) * Math.sin(lean) * half, Math.cos(lean) * half, Math.cos(spin) * Math.sin(lean) * half],
          p = (s, t) => c.map((k, i) => k + u[i] * s + w[i] * t),
          { position, uv } = soup[j % leaves.length];
        position.push(...p(-1, -1), ...p(1, -1), ...p(1, 1), ...p(-1, -1), ...p(1, 1), ...p(-1, 1));
        uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
      }
    }
    soup.forEach(({ position, uv }, i) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, leaves[i]);
      mesh.name = `${name} — ${what}`;
      scene.add(mesh);
    });
  }

  // St Mark's, 1862, by S. S. Teulon: buff terracotta in bands, tall clerestory, a heavy tower with a pyramid roof over the
  // chancel, and a round apse.
  function church({ axis: [west, east], half, tower, side, apse, radius, y }) {
    const n = Math.hypot(east[0] - west[0], east[1] - west[1]),
      dir = [east[0] - west[0], east[1] - west[1]],
      at = frame(west, dir, y),
      along = ([x, z]) => ((x - west[0]) * dir[0] + (z - west[1]) * dir[1]) / n,
      nave = half * 0.5,
      top = 14.6;
    const window = (a0, a1, y0, y1, d, s) => {
      quad(
        glass,
        at(a0, y0, d + s * 0.05),
        at(a1, y0, d + s * 0.05),
        at(a1, y1, d + s * 0.05),
        at(a0, y1, d + s * 0.05)
      );
      tri(
        glass,
        at(a0, y1, d + s * 0.05),
        at(a1, y1, d + s * 0.05),
        at((a0 + a1) / 2, y1 + (a1 - a0) * 0.8, d + s * 0.05)
      );
    };
    const course = (a0, a1, d, s, ys) => { for (const h of ys) quad(red, at(a0, h, d + s * 0.03), at(a1, h, d + s * 0.03), at(a1, h + 0.16, d + s * 0.03), at(a0, h + 0.16, d + s * 0.03)); }; // prettier-ignore
    for (const s of [-1, 1]) {
      // Aisle, lean-to roof, clerestory and nave roof.
      quad(terracotta, at(0, -0.6, s * half), at(n, -0.6, s * half), at(n, 4.6, s * half), at(0, 4.6, s * half));
      course(0, n, s * half, s, [0.7, 1.9, 3.1, 4.3]);
      quad(banded, at(-0.2, 4.5, s * (half + 0.3)), at(n, 4.5, s * (half + 0.3)), at(n, 7.2, s * nave), at(-0.2, 7.2, s * nave)); // prettier-ignore
      quad(terracotta, at(0, 7.1, s * nave), at(n, 7.1, s * nave), at(n, 9.6, s * nave), at(0, 9.6, s * nave));
      quad(banded, at(-0.2, 9.5, s * (nave + 0.3)), at(n, 9.5, s * (nave + 0.3)), at(n, top, 0), at(-0.2, top, 0));
      for (let k = 0; k < 5; k++) {
        const a = ((k + 0.5) * (n - side / 2)) / 5;
        window(a - 1.1, a + 1.1, 1.5, 3, s * half, s);
        window(a - 0.65, a + 0.65, 7.6, 10, s * nave, s);
        at.block(stock[0], a + 2.2, a + 2.7, -0.6, 3.6, s > 0 ? half : -half - 0.7, s > 0 ? half + 0.7 : -half);
      }
      for (const a of [0, n]) quad(terracotta, at(a, -0.6, s * nave), at(a, -0.6, s * half), at(a, 4.6, s * half), at(a, 7.2, s * nave)); // prettier-ignore
    }
    for (const a of [0, n]) {
      quad(terracotta, at(a, -0.6, -nave), at(a, -0.6, nave), at(a, 9.6, nave), at(a, 9.6, -nave));
      tri(terracotta, at(a, 9.6, -nave), at(a, 9.6, nave), at(a, top, 0));
    }
    for (const d of [-1.5, 1.5]) quad(glass, at(-0.06, 4, d - 0.55), at(-0.06, 4, d + 0.55), at(-0.06, 8, d + 0.55), at(-0.06, 8, d - 0.55)); // prettier-ignore
    for (let i = 0; i < 12; i++) {
      const p = (k) => at(-0.06, 10.4 + Math.sin((k / 12) * Math.PI * 2) * 1.2, Math.cos((k / 12) * Math.PI * 2) * 1.2);
      tri(glass, p(i), p(i + 1), at(-0.06, 10.4, 0));
    }
    // South porch.
    at.block(terracotta, 3, 6.6, -0.6, 3.2, half, half + 3.4);
    for (const s of [-1, 1]) quad(banded, at(4.8 + s * 2, 3.1, half), at(4.8 + s * 2, 3.1, half + 3.6), at(4.8, 5, half + 3.6), at(4.8, 5, half)); // prettier-ignore
    tri(terracotta, at(3, 3.2, half + 3.4), at(6.6, 3.2, half + 3.4), at(4.8, 5, half + 3.4));
    quad(dark, at(4, 0, half + 3.46), at(5.6, 0, half + 3.46), at(5.6, 2.6, half + 3.46), at(4, 2.6, half + 3.46));
    // Tower.
    const t = along(tower),
      r = side / 2,
      high = 19.5,
      tip = 30;
    at.block(terracotta, t - r, t + r, 5, high, -r, r);
    for (let h = 11; h < high - 1; h += 1.2) for (const s of [-1, 1]) course(t - r, t + r, s * r, s, [h]);
    at.block(red, t - r - 0.35, t + r + 0.35, high - 1, high, -r - 0.35, r + 0.35);
    for (const s of [-1, 1])
      for (const a of [-1.7, 1.7]) {
        window(t + a - 0.7, t + a + 0.7, 14.2, 17, s * r, s);
        const e = t + s * (r + 0.05);
        quad(glass, at(e, 14.2, a - 0.7), at(e, 14.2, a + 0.7), at(e, 17.4, a + 0.7), at(e, 17.4, a - 0.7));
      }
    const o = r + 0.6,
      c = [[-o, -o], [o, -o], [o, o], [-o, o]].map(([a, d]) => at(t + a, high, d)); // prettier-ignore
    c.forEach((p, i) => tri(banded, p, c[(i + 1) % 4], at(t, tip, 0)));
    bar(iron, at(t, tip, 0), at(t, tip + 1.6, 0), 0.05);
    // Stair turret with its cone.
    const cone = (a, d, q, base, eave, peak, material) => {
      for (let i = 0; i < 10; i++) {
        const p = (k, y0) => at(a + Math.cos((k / 10) * Math.PI * 2) * q, y0, d + Math.sin((k / 10) * Math.PI * 2) * q);
        quad(material, p(i, base), p(i + 1, base), p(i + 1, eave), p(i, eave));
        tri(banded, p(i, eave), p(i + 1, eave), at(a, peak, d));
      }
    };
    cone(t + r, r, 1.1, -0.6, 21, 25.5, stock[0]);
    // Apse.
    const e = along(apse);
    for (let i = 0; i < 10; i++) {
      const p = (k, y0, g = 0) => { const v = -Math.PI / 2 + (k / 10) * Math.PI; return at(e + Math.cos(v) * (radius + g), y0, Math.sin(v) * (radius + g)); }; // prettier-ignore
      quad(terracotta, p(i, -0.6), p(i + 1, -0.6), p(i + 1, 8), p(i, 8));
      for (const h of [1, 2.4, 6.6]) quad(red, p(i, h, 0.03), p(i + 1, h, 0.03), p(i + 1, h + 0.16, 0.03), p(i, h + 0.16, 0.03)); // prettier-ignore
      if (i === 1 || i === 4 || i === 5 || i === 8) quad(glass, p(i + 0.2, 3, 0.05), p(i + 0.8, 3, 0.05), p(i + 0.8, 6.2, 0.05), p(i + 0.2, 6.2, 0.05)); // prettier-ignore
      tri(banded, p(i, 7.9, 0.3), p(i + 1, 7.9, 0.3), at(e, 12.5, 0));
    }
    for (const s of [-1, 1]) quad(terracotta, at(n, -0.6, s * radius), at(e, -0.6, s * radius), at(e, 8, s * radius), at(n, 8, s * radius)); // prettier-ignore
    for (const s of [-1, 1]) quad(banded, at(n, 7.9, s * (radius + 0.3)), at(e, 7.9, s * (radius + 0.3)), at(e, 12.5, 0), at(n, 12.5, 0)); // prettier-ignore
  }

  function station({ name: place, platforms, huts, bridges }) {
    const high = 0.95;
    for (const { ring, which, board } of platforms) {
      const y = Math.max(...ring.map((p) => p[2])) + 0;
      // A platform follows the ground along its length.
      const top = ring.map(([x, z, g]) => [x, g + high, z]);
      ring.forEach(([ax, az, ag], i) => {
        const [bx, bz, bg] = ring[(i + 1) % ring.length];
        quad(timber, [ax, ag - 0.5, az], [bx, bg - 0.5, bz], [bx, bg + high, bz], [ax, ag + high, az]);
      });
      const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))),
        g = new THREE.ShapeGeometry(shape),
        p = g.getAttribute('position');
      const heights = new Map(top.map(([x, h, z]) => [`${x.toFixed(2)},${z.toFixed(2)}`, h]));
      const flat = [];
      const idx = g.getIndex();
      for (let i = 0; i < idx.count; i++) {
        const k = idx.getX(i),
          x = p.getX(k),
          z = -p.getY(k);
        flat.push([x, heights.get(`${x.toFixed(2)},${z.toFixed(2)}`) ?? y + high, z]);
      }
      for (let i = 0; i < flat.length; i += 3) tri(plank, flat[i], flat[i + 1], flat[i + 2]);
      g.dispose();
      // Lamps and a name board.
      const long = [...ring].sort((a, b) => a[0] - b[0]);
      for (let i = 2; i < long.length - 1; i += 3) {
        const [x, z, h] = long[i];
        bar(iron, [x, h + high, z], [x, h + high + 3, z], 0.05);
        kitLamp(x, h + high + 3, z);
      }
      if (lite) continue;
      const far = long[long.length - 4],
        near = long[long.length - 6] ?? long[0];
      const u = [far[0] - near[0], far[1] - near[1]],
        l = Math.hypot(...u) || 1,
        s = board ? frame(board.slice(0, 2), board.slice(2, 4), board[4] + high) : frame([far[0] - (u[0] / l) * 8, far[1] - (u[1] / l) * 8], u, far[2] + high); // prettier-ignore
      const shift = which === 'up' ? 0.4 : -0.4;
      for (const a of [0, 4.4]) bar(timber, s(a, 0, shift), s(a, 2.5, shift), 0.07);
      kit.panel(kit.sign([place.toUpperCase()], [4.4, 0.8], { ground: '#e8e2d0', ink: '#24303f', font: 'Arial' }), s, 0, 1.6, shift, 4.4, 0.8, `${name} — station name`); // prettier-ignore
    }
    for (const { ring, material, height, y, raised = ring.some(([x]) => x > 3150) && height < 5 ? high : 0 } of huts) {
      const wall = material === 'brick' ? red : timber,
        base = y + raised,
        at = frame(ring[0], [ring[1][0] - ring[0][0], ring[1][1] - ring[0][1]], base),
        n = Math.hypot(ring[1][0] - ring[0][0], ring[1][1] - ring[0][1]),
        w = Math.hypot(ring[3][0] - ring[0][0], ring[3][1] - ring[0][1]);
      at.block(wall, 0, n, -1.4, height, 0, w);
      for (const s of [0, 1]) quad(slate, at(-0.25, height - 0.05, s ? w + 0.3 : -0.3), at(n + 0.25, height - 0.05, s ? w + 0.3 : -0.3), at(n + 0.25, height + w * 0.3, w / 2), at(-0.25, height + w * 0.3, w / 2)); // prettier-ignore
      for (const a of [0, n]) tri(wall, at(a, height, 0), at(a, height, w), at(a, height + w * 0.3, w / 2));
      // The signal box has windows all round; the others a door and sashes.
      for (let a = 0.9; a < n - 0.5; a += 1.7)
        for (const d of [-0.05, w + 0.05]) {
          const isDoor = height < 5 && Math.abs(a - 2.6) < 0.1,
            y0 = isDoor ? 0.05 : height > 5 ? 3.4 : 1;
          quad(isDoor ? doors[0] : glass, at(a - 0.5, y0, d), at(a + 0.5, y0, d), at(a + 0.5, height > 5 ? 5 : 2.4, d), at(a - 0.5, height > 5 ? 5 : 2.4, d)); // prettier-ignore
        }
    }
    for (const { covered, way, stairs } of bridges) {
      const [a, b] = way,
        deck = Math.max(a[2], b[2]) + 5.2,
        n = Math.hypot(b[0] - a[0], b[1] - a[1]),
        at = frame(a, [b[0] - a[0], b[1] - a[1]], deck);
      const walk = (f, l, y0, y1) => {
        // A flight or span: deck, boarded sides, and a roof when covered.
        quad(plank, f(0, y0, -1), f(l, y1, -1), f(l, y1, 1), f(0, y0, 1));
        for (const d of [-1, 1]) {
          quad(timber, f(0, y0 - 0.3, d), f(l, y1 - 0.3, d), f(l, y1 + 1.3, d), f(0, y0 + 1.3, d));
          if (covered) {
            quad(glass, f(0, y0 + 1.3, d), f(l, y1 + 1.3, d), f(l, y1 + 2.2, d), f(0, y0 + 2.2, d));
            quad(slate, f(0, y0 + 2.2, d * 1.25), f(l, y1 + 2.2, d * 1.25), f(l, y1 + 2.8, 0), f(0, y0 + 2.8, 0));
          }
        }
      };
      walk(at, n, 0, 0);
      const feet = Math.max(2, Math.round(n / 9));
      for (let k = 0; k <= feet; k++)
        for (const d of [-0.95, 0.95]) bar(steel, at((k * n) / feet, Math.min(a[2], b[2]) - deck - 0.4, d), at((k * n) / feet, 0, d), 0.13); // prettier-ignore
      for (const [p, q] of stairs) {
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]),
          s = frame(p, [q[0] - p[0], q[1] - p[1]], 0);
        const foot = q[2] + (covered ? 0.95 : 0);
        walk(s, l, deck, foot);
        for (const d of [-0.95, 0.95]) bar(timber, s(l * 0.45, p[2] - 0.4, d), s(l * 0.45, deck * 0.55 + foot * 0.45, d), 0.13); // prettier-ignore
      }
    }
  }
  function kitLamp(x, y, z) {
    const f = frame([x, z], [1, 0], y);
    f.block(glass, -0.16, 0.16, 0, 0.42, -0.16, 0.16);
    const c = [[-0.22, -0.22], [0.22, -0.22], [0.22, 0.22], [-0.22, 0.22]].map(([a, d]) => f(a, 0.42, d)); // prettier-ignore
    c.forEach((p, i) => tri(iron, p, c[(i + 1) % 4], f(0, 0.66, 0)));
  }
  batch.build(THREE, scene, { name: `${name} — houses, church and station` });
  return { houses: data.houses.length, buildings: ranges, pubs: data.pubs.length };
}
