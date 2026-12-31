// The houses and the ships of the eastern end, for bake_east_end.mjs.
//
// Both are drawn by the modules that draw the rest of the borough's: docs/house-types.js for the houses, from what the five-foot
// plan shows of each (terraces in build_east_end.py), and docs/coal-vessels.js for the colliers and the sludge steamer. The paddle
// ferry is drawn here, since the landscape has no other. What is known and what is guessed: scenes/east-end/SOURCES.md.
import * as THREE from 'three';
import { houseTypes } from '../docs/house-types.js';
import { coalVessels } from '../docs/coal-vessels.js';
import { box, cylinder, createTriangleBatcher } from '../docs/lib/geometry.js';

// The surfaces these pieces use, seen from both sides as in the rest of the borough.
const both = { side: 2, weathered: true, roughness: 0.9 },
  plain = { side: 2, weathered: false };
export const PIECES = {
  houseBrick: { ...both, wall: true, kind: 'brick' },
  houseRoof: { ...both, kind: 'roof' },
  houseStone: { ...both, kind: 'stone' },
  houseWood: { ...both, kind: 'wood' },
  houseGlass: { ...plain, roughness: 0.34 },
  houseIron: { ...plain, roughness: 0.65, metalness: 0.5 },
  shipIron: { ...both, metalness: 0.12, tidalFloat: true },
  shipWood: { ...both, kind: 'wood', tidalFloat: true },
  shipCloth: { ...both, tidalFloat: true },
  shipCoal: { ...both, roughness: 0.55, file: 'picture-6c07a2968ab8.png', tidalFloat: true },
};
const material = (surface, colour = '#ffffff') => {
  const m = new THREE.MeshStandardMaterial({ color: colour });
  m.userData.surface = surface;
  return m;
};

// Triangles by surface and colour for one tile: place, slope and place on the surface, as in east.bin.
class Pile {
  constructor() {
    this.parts = new Map();
  }
  add(m, a, b, c, turn = 0) {
    const u = b.map((v, k) => v - a[k]),
      w = c.map((v, k) => v - a[k]),
      n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
      size = Math.hypot(...n);
    if (size < 1e-6) return;
    const colour = m.color.toArray(),
      surface = m.userData.surface,
      key = `${surface} ${colour.map((v) => v.toFixed(3))}`;
    if (!this.parts.has(key)) this.parts.set(key, { surface, colour, v: [] });
    // Bricks and slates lie along the wall and up it, or across a flat top, in metres.
    const flat = Math.abs(n[1]) > 0.8 * size,
      [cos, sin] = flat ? [Math.cos(turn), Math.sin(turn)] : [-n[2], n[0]].map((v) => v / Math.hypot(n[0], n[2]));
    const { v } = this.parts.get(key);
    for (const p of [a, b, c]) {
      const along = p[0] * cos + p[2] * sin,
        up = flat ? p[2] * cos - p[0] * sin : (p[1] * size) / Math.hypot(n[0], n[2]);
      v.push(...p, ...n.map((k) => k / size), along % 64, up % 64);
    }
  }
  out(level, x, z) {
    return [...this.parts.values()].map(({ surface, colour, v }) => ({
      level,
      x,
      z,
      surface,
      colour,
      vertices: v.length / 8,
      data: Float32Array.from(v),
    }));
  }
}

function frame([x, z], [ux, uz], base, quad) {
  const at = (a, y, d = 0) => [x + ux * a - uz * d, base + y, z + uz * a + ux * d];
  at.block = (m, a0, a1, y0, y1, d0, d1) => {
    const p = (i, j, k) => at(i ? a1 : a0, j ? y1 : y0, k ? d1 : d0);
    quad(m, p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1));
    quad(m, p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0));
    quad(m, p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0));
    quad(m, p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1));
    quad(m, p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0));
  };
  return at;
}

const cellOf = (x, z, level) => [x, z].map((v) => Math.floor(v / (level === 2 ? 500 : 250)));

// Every house at full detail for the reader who is near, and plainer for phones and the middle distance.
export function housePieces(houses) {
  const base = {
      brick: material('houseBrick'),
      roof: material('houseRoof'),
      stone: material('houseStone'),
      wood: material('houseWood'),
      window: material('houseGlass'),
      iron: material('houseIron'),
      dark: material('houseGlass'),
      ground: material('houseStone'),
    },
    tint = (m, colour) => {
      const c = m.clone();
      c.color.set(colour);
      return c;
    },
    found = [];
  const byCell = new Map();
  houses.forEach((h, n) => {
    const key = cellOf(...h.at, 1).join();
    byCell.set(key, [...(byCell.get(key) ?? []), [h, n]]);
  });
  for (const [key, list] of byCell)
    for (const level of [0, 1]) {
      const pile = new Pile(),
        triangle = (m, a, b, c) => pile.add(m, a, b, c),
        quad = (m, a, b, c, d) => (triangle(m, a, b, c), triangle(m, a, c, d)),
        bar = (m, a, b, r) => {
          // An upright or level square bar, as in yard-layer.js.
          const d = b.map((v, k) => v - a[k]),
            flat = Math.hypot(d[0], d[2]),
            n = Math.hypot(flat, d[1]),
            u = flat > 1e-3 ? [-d[2] / flat, 0, d[0] / flat] : [1, 0, 0],
            v = [(d[1] * u[2] - d[2] * u[1]) / n, (d[2] * u[0] - d[0] * u[2]) / n, (d[0] * u[1] - d[1] * u[0]) / n],
            at = (p, i) => p.map((q, k) => q + u[k] * [r, r, -r, -r][i] + v[k] * [r, -r, -r, r][i]);
          for (let i = 0; i < 4; i++) quad(m, at(a, i), at(b, i), at(b, (i + 1) % 4), at(a, (i + 1) % 4));
        };
      const kit = {
        tint,
        batch: { triangle, quad },
        quad,
        bar,
        frame: (p, u, y) => frame(p, u, y, quad),
        slate: tint(base.roof, '#6c6f72'),
        iron: tint(base.iron, '#454a49'),
        red: tint(base.brick, '#8d5f4e'),
        trim: tint(base.stone, '#cfc9b8'),
        glass: tint(base.window, '#4b5654'),
        dark: tint(base.dark, '#22221f'),
      };
      const { house } = houseTypes({ kit, materials: base, lite: level === 1, name: 'The eastern end' });
      for (const [h, n] of list) house(h, n);
      found.push(...pile.out(level, ...key.split(',').map(Number)));
    }
  return found;
}

// A double-ended paddle boat of the size given for the ferry of 1889: 164 ft long and 60 ft over the paddle boxes.
function ferry(m) {
  const g = new THREE.Group(),
    long = 50,
    half = 6.4,
    deck = 2.2,
    B = (...a) => box(THREE, g, ...a),
    C = (...a) => cylinder(THREE, g, ...a),
    batch = createTriangleBatcher(),
    end = (t) => half * Math.min(1, 0.34 + 0.9 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 1.8))),
    ts = [-1, -0.94, -0.84, -0.66, -0.4, 0, 0.4, 0.66, 0.84, 0.94, 1];
  const ring = (t) => {
    const w = end(t),
      z = (t * long) / 2;
    return [
      [-w, deck + 1, z],
      [-w * 0.96, 0, z * 0.98],
      [-w * 0.55, -1.5, z * 0.93],
      [w * 0.55, -1.5, z * 0.93],
      [w * 0.96, 0, z * 0.98],
      [w, deck + 1, z],
    ];
  };
  for (let i = 1; i < ts.length; i++) {
    const a = ring(ts[i - 1]),
      b = ring(ts[i]);
    for (let j = 0; j < 5; j++) batch.quad(m.hull, a[j], a[j + 1], b[j + 1], b[j]);
    const [p, q] = [a[0], b[0]],
      floor = (s, r) => [s * r[0], deck, r[2]];
    batch.quad(m.deck, floor(1, p), floor(1, q), floor(-1, q), floor(-1, p));
  }
  for (const t of [-1, 1]) {
    const r = ring(t);
    for (let j = 1; j < 5; j++) batch.triangle(m.hull, r[0], r[j], r[j + 1]);
  }
  // The paddle boxes: half drums over the wheels, with a deck fore and aft of them.
  for (const s of [-1, 1]) {
    const x0 = s * half,
      x1 = s * 9.15,
      r = 3.6,
      at = (k) => [Math.sin((k / 10 - 0.5) * Math.PI) * r, 0.9 + Math.cos((k / 10 - 0.5) * Math.PI) * r];
    for (let k = 0; k < 10; k++) {
      const [z0, y0] = at(k),
        [z1, y1] = at(k + 1);
      batch.quad(m.box, [x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]);
      batch.triangle(m.box, [x1, 0.9, 0], [x1, y0, z0], [x1, y1, z1]);
    }
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2; // the floats of the wheel
      B((x0 + x1) / 2, 0.9 + Math.sin(a) * 2.7 - 0.35, Math.cos(a) * 2.7, 2.2, 0.7, 0.1, m.wood);
    }
    for (const e of [-1, 1]) B(s * 7.6, deck - 0.3, e * 6.6, 2.6, 0.3, 6, m.deck);
    B(s * 5.2, deck, 0, 1.8, 2.3, 9, m.cabin);
    B(s * 5.2, deck + 2.3, 0, 2, 0.12, 9.3, m.dark);
    for (const z of [-3, -1, 1, 3]) B(s * 4.29, deck + 1.05, z, 0.04, 0.75, 1, m.glass);
  }
  // The bridge from box to box, a wheelhouse on it, and a tall funnel at each side of it.
  B(0, deck + 4.2, 0, 18.3, 0.18, 2.6, m.deck);
  for (const x of [-6.6, -3.9, 3.9, 6.6]) for (const z of [-1.1, 1.1]) C(x, deck, z, 0.09, 0.09, 4.2, m.dark, 6);
  for (const z of [-1.25, 1.25]) {
    B(0, deck + 5.25, z, 18.3, 0.06, 0.06, m.dark);
    for (let x = -9; x <= 9; x += 1.5) B(x, deck + 4.38, z, 0.05, 0.9, 0.05, m.dark);
  }
  B(0, deck + 4.38, 0, 2.4, 2.2, 2, m.cabin);
  B(0, deck + 6.58, 0, 2.8, 0.12, 2.4, m.dark);
  for (const z of [-1.02, 1.02]) B(0, deck + 5.4, z, 2, 0.8, 0.04, m.glass);
  for (const z of [-7, 7]) {
    C(0, deck, z, 0.62, 0.7, 9.6, m.dark, 12);
    C(0, deck, z, 1.1, 1.2, 0.8, m.cabin, 12);
  }
  for (const s of [-1, 1]) {
    C(0, deck, s * 20.5, 0.07, 0.12, 5, m.wood, 6);
    for (const x of [-2.6, 2.6]) B(x, deck, s * 14, 0.4, 0.5, 5, m.wood); // benches
  }
  batch.build(THREE, g);
  return g;
}

// Ships lie at the places the register gives: their centre, and the way their bows point.
export function shipPieces(ships, spec, tideLow) {
  const found = [],
    materials = { iron: material('shipIron'), wood: material('shipWood'), coal: material('shipCoal') };
  const forms = {
    ...spec.forms,
    // Of the size of the Bazalgette and her sisters as far as it is known; tanks below a plain deck, not holds.
    'sludge-steamer': { ...spec.forms['steam-collier'], length: 72, beam: 11.6, freeboard: 1.7, holds: [] },
  };
  // Cloth and skin go by the name the vessel module gives them.
  const surfaceOf = (m) =>
    ({ 'vessel-iron': 'shipIron', 'vessel-wood': 'shipWood', 'vessel-coal': 'shipCoal' })[m.userData.surface] ??
    (m.userData.surface?.startsWith('vessel-') ? 'shipCloth' : m.userData.surface);
  for (const [n, s] of ships.entries())
    for (const level of [0, 1, 2]) {
      const scene = new THREE.Group();
      if (s.form === 'paddle-ferry') {
        const paint = (surface, colour) => material(surface, colour),
          g = ferry({
            hull: paint('shipIron', '#343731'),
            box: paint('shipWood', '#aca78e'),
            deck: paint('shipWood', '#8b806a'),
            wood: paint('shipWood', '#686049'),
            cabin: paint('shipWood', '#aca78e'),
            dark: paint('shipIron', '#272c29'),
            glass: paint('shipIron', '#344845'),
          });
        g.position.set(s.x, tideLow, s.z);
        g.rotation.y = (s.heading * Math.PI) / 180;
        scene.add(g);
      } else
        coalVessels({
          THREE,
          scene,
          spec: {
            ...spec,
            forms,
            transfers: [],
            tows: [],
            vessels: [
              {
                ...s,
                id: `east-${n}`,
                label: s.form,
                water: 'tidal',
                laden: s.load > 0,
                loadFraction: s.load,
                seed: 300 + n,
              },
            ],
          },
          materials,
          tideLow,
          waterLevel: () => tideLow,
          lite: level > 0,
        });
      scene.updateMatrixWorld(true);
      const pile = new Pile(),
        turn = (-s.heading * Math.PI) / 180,
        least = [0.12, 0.45, 1.6][level]; // smaller things than this are left out
      scene.traverse((o) => {
        if (!o.isMesh) return;
        const size = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
        if (size.length() < least * 2) return;
        const m = { color: o.material.color, userData: { surface: surfaceOf(o.material) } },
          p = o.geometry.attributes.position,
          index = o.geometry.index,
          at = (i) => new THREE.Vector3().fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld).toArray(); // prettier-ignore
        for (let i = 0; i < (index?.count ?? p.count); i += 3) pile.add(m, at(i), at(i + 1), at(i + 2), turn);
      });
      found.push(...pile.out(level, ...cellOf(s.x, s.z, level)));
    }
  return found;
}
