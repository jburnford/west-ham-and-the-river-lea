// Fronts of factories: iron windows under brick arches, cart doors, loading doors, piers, rooflights and ventilators.
// The maps give outlines, storeys and materials; everything drawn here is of a common type, not a record of one building.
const cache = new WeakMap();
function painted(THREE, name, width, height, paint) {
  if (!cache.has(THREE)) cache.set(THREE, {});
  const kept = cache.get(THREE);
  if (kept[name]) return kept[name];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return (kept[name] = map);
}

// Small panes in iron bars; a few are dull, painted over or mended.
const windowMap = (THREE) =>
  painted(THREE, 'window', 128, 192, (c) => {
    const tones = ['#39474a', '#3e4d4f', '#364447', '#435153', '#3a4747', '#4a5857', '#39474a', '#323e41'];
    c.fillStyle = '#6a695f';
    c.fillRect(0, 0, 128, 192);
    for (let row = 0; row < 6; row++)
      for (let k = 0; k < 4; k++) {
        c.fillStyle = tones[(row * 5 + k * 3 + ((row * k) % 4)) % tones.length];
        c.fillRect(5 + k * 30, 5 + row * 31, 27, 28);
      }
  });

// Two boarded leaves with ledges, strap hinges and a worn foot.
const doorMap = (THREE) =>
  painted(THREE, 'door', 128, 128, (c) => {
    c.fillStyle = '#4d5147';
    c.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 8) {
      c.fillStyle = (x / 8) % 3 ? 'rgba(20,20,16,.34)' : 'rgba(150,146,124,.20)';
      c.fillRect(x, 0, 2, 128);
    }
    c.fillStyle = '#383b34';
    for (const y of [18, 62, 104]) c.fillRect(0, y, 128, 7);
    c.fillStyle = '#1d1e1a';
    c.fillRect(62, 0, 4, 128);
    for (const y of [20, 106]) for (const x of [2, 90]) c.fillRect(x, y, 36, 3);
    c.fillStyle = 'rgba(108,92,68,.42)';
    c.fillRect(0, 114, 128, 14);
  });

const hash = (text) => {
  let n = 2166136261;
  for (const ch of String(text)) n = Math.imul(n ^ ch.charCodeAt(0), 16777619);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
};
const inside = ([x, z], ring) => {
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    if (
      ring[i][1] > z !== ring[j][1] > z &&
      x < ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]
    )
      yes = !yes;
  return yes;
};

/** Which buildings are plain works, for which nothing better is known. */
export const isWorks = (b) =>
  !b.landmarkDetails &&
  !b.facadeBays &&
  !b.streetFrontage &&
  !b.openGroundStoreyHeight &&
  b.siteId !== 419 && // Three Mills is modelled from its surviving buildings
  (b.style === 'works' || (!b.style && typeof b.siteId === 'number'));

export function worksFronts({ THREE, materials: m, buildings, walls, roofs, tri, quad, panel }) {
  const tinted = (from, colour) => {
    const c = from.clone();
    c.color.set(colour);
    c.userData = { ...from.userData };
    return c;
  };
  const picture = (from, map) => {
    const c = tinted(from, '#ffffff');
    c.map = map;
    c.bumpMap = c.normalMap = c.roughnessMap = null;
    return c;
  };
  const glass = picture(m.window, windowMap(THREE)),
    doors = picture(m.wood, doorMap(THREE)),
    sooty = tinted(m.brick, '#716a5f'),
    warm = tinted(m.brick, '#a59070'),
    arch = tinted(m.brick, '#7c5142'),
    darkSlate = tinted(m.roof, '#7b7f82'),
    tile = tinted(m.roof, '#775f55');
  const cells = new Map(),
    size = 25;
  for (const b of buildings) {
    if (!b.footprint) continue;
    const xs = b.footprint.map((p) => p[0]),
      zs = b.footprint.map((p) => p[1]),
      box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    for (let x = Math.floor(box[0] / size); x <= box[2] / size; x++)
      for (let z = Math.floor(box[1] / size); z <= box[3] / size; z++) {
        const k = `${x},${z}`;
        cells.has(k) ? cells.get(k).push(b) : cells.set(k, [b]);
      }
  }
  const covered = (p, self, top) =>
    (cells.get(`${Math.floor(p[0] / size)},${Math.floor(p[1] / size)}`) ?? []).some(
      (b) => b !== self && (b.landscapeLift ?? 0) + (b.baseHeight ?? 0) + b.height > top && inside(p, b.footprint)
    );

  // One works is mostly of one brick; its roofs vary more.
  const look = (b) => {
    const site = hash(`${b.siteId}`.length > 4 || b.style ? b.id : b.siteId),
      own = hash(`${b.id}roof`);
    let wall = null,
      roof = null;
    if (b.material === 'brick' && !b.finish)
      wall = site < 0.42 ? walls.brick : site < 0.66 ? sooty : site < 0.84 ? warm : walls.redbrick;
    if (!b.roofMaterial)
      roof =
        b.material === 'wood'
          ? own < 0.35
            ? roofs.iron
            : own < 0.6
              ? tile
              : darkSlate
          : b.storeys < 2 && own < 0.16
            ? roofs.iron
            : own < 0.24
              ? tile
              : own < 0.5
                ? darkSlate
                : roofs.slate;
    return { wall, roof };
  };

  // The outside of one building: rings are in its own frame, wound so that the normal points out.
  function dress(b, ring, { world, base, h, wall, roofHeight, axis, lo, bay, signed }) {
    const floors = Math.max(1, Math.floor(b.storeys)),
      storey = h / floors,
      brick = b.material !== 'wood' && b.material !== 'metal',
      lift = b.landscapeLift ?? 0,
      area = Math.abs(signed) / 2;
    if (area < 14) return 0;
    const sides = ring.map((a, i) => {
      const z = ring[(i + 1) % ring.length],
        length = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1,
        n = [(z[1] - a[1]) / length, -(z[0] - a[0]) / length],
        e = [(z[0] - a[0]) / length, (z[1] - a[1]) / length];
      // Metres along the wall, height above the floor, metres out from the face.
      const at = (s, y, out) => world([a[0] + e[0] * s + n[0] * out, a[1] + e[1] * s + n[1] * out], base + y);
      const free = (s, y) => {
        const p = at(s, 0, 0.9);
        return !covered([p[0], p[2]], b, lift + base + y);
      };
      return { length, at, free };
    });
    const rect = (side, material, s0, s1, y0, y1, out, face = quad) =>
      face(material, side.at(s0, y0, out), side.at(s0, y1, out), side.at(s1, y1, out), side.at(s1, y0, out));
    const block = (side, material, s0, s1, y0, y1, out) => {
      rect(side, material, s0, s1, y0, y1, out);
      quad(material, side.at(s0, y0, 0), side.at(s0, y1, 0), side.at(s0, y1, out), side.at(s0, y0, out));
      quad(material, side.at(s1, y0, out), side.at(s1, y1, out), side.at(s1, y1, 0), side.at(s1, y0, 0));
      quad(material, side.at(s0, y1, out), side.at(s0, y1, 0), side.at(s1, y1, 0), side.at(s1, y1, out));
    };
    const step = area > 90 ? 3.7 : 3.1;
    let door = null;
    for (const side of sides) {
      side.bays = Math.max(1, Math.floor(side.length / step));
      side.step = side.length / side.bays;
      if (side.length > 3.4 && (!door || side.length > door.side.length))
        for (const k of [side.bays >> 1, 0, side.bays - 1])
          if (side.free((k + 0.5) * side.step, 1)) {
            door = { side, k };
            break;
          }
    }
    let windows = 0;
    const wide = area > 60 && storey > 3 && door?.side.length > 5;
    for (const side of sides) {
      if (side.length < 2.2) continue;
      const long = side.length > 11 && brick;
      for (let k = 0; k < side.bays; k++) {
        const mid = (k + 0.5) * side.step;
        for (let floor = 0; floor < floors; floor++) {
          const y = floor * storey;
          if (!side.free(mid, y + 1.4)) continue;
          if (door && door.side === side && door.k === k) {
            if (floor === 0) {
              const half = Math.min(wide ? 1.45 : 0.55, side.step * 0.42),
                top = Math.min(wide ? 3.1 : 2.1, storey - 0.35);
              rect(side, doors, mid - half, mid + half, 0.02, top, 0.05, panel);
              block(side, brick ? arch : m.wood, mid - half - 0.2, mid + half + 0.2, top, top + 0.26, 0.09);
              continue;
            }
            if (floors > 2 && area > 80) {
              // A tier of loading doors under a hoist beam.
              rect(side, doors, mid - 0.65, mid + 0.65, y + 0.1, y + Math.min(2.2, storey - 0.4), 0.05, panel);
              block(side, m.wood, mid - 0.8, mid + 0.8, y - 0.08, y + 0.06, 0.4);
              if (floor === floors - 1) block(side, m.wood, mid - 0.1, mid + 0.1, h - 0.42, h - 0.18, 1.3);
              continue;
            }
          }
          const half = brick ? Math.min(0.85, side.step * 0.23) : 0.5,
            y0 = y + (brick ? 1.05 : 1.2),
            y1 = Math.min(y0 + (brick ? (floors === 1 ? 2.3 : 1.95) : 1), y + storey - (brick ? 0.75 : 0.4));
          if (y1 - y0 < 0.6 || half < 0.28) continue;
          windows++;
          rect(side, glass, mid - half, mid + half, y0, y1, 0.035, panel);
          if (!brick) {
            block(side, m.wood, mid - half - 0.08, mid + half + 0.08, y0 - 0.1, y0, 0.09);
            continue;
          }
          // A flat brick arch rising a little to the middle, and a stone sill.
          const rise = 0.17,
            head = 0.24;
          tri(
            walls.dark,
            side.at(mid - half, y1, 0.035),
            side.at(mid, y1 + rise, 0.035),
            side.at(mid + half, y1, 0.035)
          );
          quad(arch, side.at(mid - half - 0.1, y1, 0.05), side.at(mid - half - 0.1, y1 + head, 0.05), side.at(mid, y1 + rise + head, 0.05), side.at(mid, y1 + rise, 0.05)); // prettier-ignore
          quad(arch, side.at(mid, y1 + rise, 0.05), side.at(mid, y1 + rise + head, 0.05), side.at(mid + half + 0.1, y1 + head, 0.05), side.at(mid + half + 0.1, y1, 0.05)); // prettier-ignore
          rect(side, m.stone, mid - half - 0.12, mid + half + 0.12, y0 - 0.13, y0, 0.09);
          quad(m.stone, side.at(mid - half - 0.12, y0, 0.09), side.at(mid - half - 0.12, y0, 0), side.at(mid + half + 0.12, y0, 0), side.at(mid + half + 0.12, y0, 0.09)); // prettier-ignore
        }
      }
      if (long) {
        for (let k = 0; k <= side.bays; k++) {
          const s = Math.min(side.length - 0.24, Math.max(0.24, k * side.step));
          if (side.free(s, 1)) block(side, wall, s - 0.22, s + 0.22, 0, h - 0.4, 0.12);
        }
        if (side.free(side.length / 2, h - 0.5)) block(side, wall, 0, side.length, h - 0.4, h - 0.02, 0.15);
      }
    }
    // Rooflights and ridge ventilators on the bigger sheds.
    const pick = hash(`${b.id}light`);
    if (b.roof === 'gable' && area > 170 && !b.roofGlazing && pick < 0.6) {
      const other = 1 - axis,
        along = ring.map((p) => p[other]),
        [from, to] = [Math.min(...along), Math.max(...along)],
        p = (across, run) => (axis ? [run, across] : [across, run]);
      const fits = (c0, c1, r0, r1) =>
        [[c0, r0], [c1, r0], [c0, r1], [c1, r1], [(c0 + c1) / 2, (r0 + r1) / 2]].every(([c, r]) => inside(p(c, r), ring)); // prettier-ignore
      const face = (material, points, draw = quad) => {
        // Whichever way the building lies, the roof is seen from above.
        const [u, v, w] = points,
          up = (v[2] - u[2]) * (w[0] - u[0]) - (v[0] - u[0]) * (w[2] - u[2]);
        up > 0 ? draw(material, ...points) : draw(material, points[3], points[2], points[1], points[0]);
      };
      for (let k = 0; k < b.roofBays; k++) {
        const ridge = lo + (k + 0.5) * bay;
        for (let r = from + 1.6; r + 3 < to; r += 5.4)
          for (const sign of [-1, 1]) {
            const [c0, c1] = [ridge + sign * bay * 0.16, ridge + sign * bay * 0.34];
            if (!fits(c0, c1, r, r + 3)) continue;
            const q = (c, run) => world(p(c, run), roofHeight(p(c, run)) + 0.07);
            face(glass, [q(c0, r), q(c0, r + 3), q(c1, r + 3), q(c1, r)], panel);
          }
        if (pick < 0.25 && bay > 6) {
          const half = 0.75,
            [r0, r1] = [from + (to - from) * 0.16, to - (to - from) * 0.16];
          if (r1 - r0 < 5 || !fits(ridge - half, ridge + half, r0, r1)) continue;
          const y = roofHeight(p(ridge, r0)),
            q = (c, run, up) => world(p(c, run), y + up),
            foot = -(b.roofRise * 2 * half) / bay;
          for (const s of [-half, half]) {
            const wallOf = [
              q(ridge + s, r0, foot),
              q(ridge + s, r0, 0.8),
              q(ridge + s, r1, 0.8),
              q(ridge + s, r1, foot),
            ];
            const out = axis ? s < 0 : s > 0;
            out ? quad(m.wood, wallOf[3], wallOf[2], wallOf[1], wallOf[0]) : quad(m.wood, ...wallOf);
            face(darkSlate, [q(ridge, r0 - 0.2, 1.3), q(ridge, r1 + 0.2, 1.3), q(ridge + s * 1.3, r1 + 0.2, 0.72), q(ridge + s * 1.3, r0 - 0.2, 0.72)]); // prettier-ignore
          }
          for (const run of [r0, r1]) {
            const end = [
              q(ridge - half, run, foot),
              q(ridge - half, run, 0.8),
              q(ridge + half, run, 0.8),
              q(ridge + half, run, foot),
            ];
            quad(m.wood, ...end);
            quad(m.wood, end[3], end[2], end[1], end[0]);
          }
        }
      }
    }
    return windows;
  }
  return { look, dress };
}
