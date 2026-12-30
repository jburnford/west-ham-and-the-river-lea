// Buildings, trees, beasts and vessels of about 1810. Proportions are general, except for Abbey Mill, the House Mill and the East India Dock gate.
import * as THREE from "./vendor/three.module.js";
const lin = (c) => new THREE.Color(c);
// part: 0 roof (takes a tint of its own), 1 wall (takes the wall tint), 2 fixed colour
export class Mesh {
  constructor() { this.p = []; this.c = []; this.k = []; this.n = []; this.uv = []; }
  tri(a, b, c, col, part = 2, n = null) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let m = n || [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...m) || 1; m = m.map((x) => x / l);
    const q = lin(col); for (const w of [a, b, c]) { this.p.push(...w); this.n.push(...m); this.c.push(q.r, q.g, q.b); this.k.push(part); this.uv.push(0.75, 0.5); }
  }
  quad(a, b, c, d, col, part = 2, n = null) { this.tri(a, b, c, col, part, n); this.tri(a, c, d, col, part, n); }
  box(x0, x1, y0, y1, z0, z1, col, part = 2, bottom = false) {
    const P = (x, y, z) => [x, y, z];
    this.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), col, part);
    this.quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), col, part);
    this.quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), col, part);
    this.quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), col, part);
    this.quad(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), col, part);
    if (bottom) this.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), col, part);
  }
  gable(x0, x1, z0, z1, e, r, over, col, wall = '#ffffff', part = 0) { // ridge along x
    const m = (z0 + z1) / 2, s = (r - e) / (m - z0), d = over * s, a = x0 - over * 0.6, b = x1 + over * 0.6, t = 0.16;
    this.quad([a, e - d, z1 + over], [b, e - d, z1 + over], [b, r, m], [a, r, m], col, part);
    this.quad([b, e - d, z0 - over], [a, e - d, z0 - over], [a, r, m], [b, r, m], col, part);
    for (const [x, f] of [[x0, -1], [x1, 1]]) f > 0 ? this.tri([x, e, z1], [x, e, z0], [x, r, m], wall, 1) : this.tri([x, e, z0], [x, e, z1], [x, r, m], wall, 1);
    this.quad([a, e - d - t, z1 + over], [b, e - d - t, z1 + over], [b, e - d, z1 + over], [a, e - d, z1 + over], '#4a3b30'); this.quad([b, e - d - t, z0 - over], [a, e - d - t, z0 - over], [a, e - d, z0 - over], [b, e - d, z0 - over], '#4a3b30');
    for (const x of [a, b]) { const A = [x, e - d - t, z1 + over], B = [x, r - t, m], C = [x, e - d - t, z0 - over]; const up = (q) => [q[0], q[1] + t, q[2]]; if (x === b) { this.quad(A, B, up(B), up(A), '#5b4a3c'); this.quad(B, C, up(C), up(B), '#5b4a3c'); } else { this.quad(B, A, up(A), up(B), '#5b4a3c'); this.quad(C, B, up(B), up(C), '#5b4a3c'); } }
  }
  hip(x0, x1, z0, z1, e, r, over, col, part = 0) {
    const m = (z0 + z1) / 2, h = (z1 - z0) / 2, a = x0 - over, b = x1 + over, c = z0 - over, d = z1 + over, u = x0 + h * 0.95, v = x1 - h * 0.95;
    this.quad([a, e, d], [b, e, d], [v, r, m], [u, r, m], col, part); this.quad([b, e, c], [a, e, c], [u, r, m], [v, r, m], col, part);
    this.tri([b, e, d], [b, e, c], [v, r, m], col, part); this.tri([a, e, c], [a, e, d], [u, r, m], col, part);
  }
  window(x, y, w, h, z, f = 1, glass = '#27313a', frame = '#d9d3c2') { // on a face of constant z, f = 1 faces +z
    const q = (x0, x1, y0, y1, zz, col) => f > 0 ? this.quad([x0, y0, zz], [x1, y0, zz], [x1, y1, zz], [x0, y1, zz], col) : this.quad([x1, y0, zz], [x0, y0, zz], [x0, y1, zz], [x1, y1, zz], col);
    q(x - w / 2 - 0.09, x + w / 2 + 0.09, y - 0.12, y + h + 0.1, z + 0.025 * f, frame); q(x - w / 2, x - 0.03, y, y + h * 0.48, z + 0.05 * f, glass); q(x + 0.03, x + w / 2, y, y + h * 0.48, z + 0.05 * f, glass); q(x - w / 2, x - 0.03, y + h * 0.53, y + h, z + 0.05 * f, glass); q(x + 0.03, x + w / 2, y + h * 0.53, y + h, z + 0.05 * f, glass);
  }
  side(z, y, w, h, x, f = 1, glass = '#27313a', frame = '#d9d3c2') {
    const q = (z0, z1, y0, y1, xx, col) => f > 0 ? this.quad([xx, y0, z1], [xx, y0, z0], [xx, y1, z0], [xx, y1, z1], col) : this.quad([xx, y0, z0], [xx, y0, z1], [xx, y1, z1], [xx, y1, z0], col);
    q(z - w / 2 - 0.09, z + w / 2 + 0.09, y - 0.1, y + h + 0.1, x + 0.025 * f, frame); q(z - w / 2, z + w / 2, y, y + h, x + 0.05 * f, glass);
  }
  door(x, w, h, z, col = '#3d4a3c', f = 1) { this.window(x, 0.1, 0.01, 0.01, z, f, col, col); const q = f > 0 ? [[x - w / 2, 0, z + 0.05], [x + w / 2, 0, z + 0.05], [x + w / 2, h, z + 0.05], [x - w / 2, h, z + 0.05]] : [[x + w / 2, 0, z - 0.05], [x - w / 2, 0, z - 0.05], [x - w / 2, h, z - 0.05], [x + w / 2, h, z - 0.05]]; this.quad(...q, col); }
  chimney(x, z, y0, y1, w = 0.95, d = 0.6) { this.box(x - w / 2, x + w / 2, y0, y1, z - d / 2, z + d / 2, '#8d5a44'); this.box(x - w / 2 - 0.07, x + w / 2 + 0.07, y1 - 0.25, y1, z - d / 2 - 0.07, z + d / 2 + 0.07, '#7a4d3b'); for (const s of [-0.24, 0.24]) this.box(x + s - 0.12, x + s + 0.12, y1, y1 + 0.42, z - 0.12, z + 0.12, '#a5664a'); }
  build() {
    const g = new THREE.BufferGeometry(); const f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('part', this.k, 1); f('uv', this.uv, 2); return g;
  }
}
const TILE = '#8c5b49', W = '#ffffff', F = -1.2; // F: walls run below ground so that a slope shows no gap
export function buildings() {
  const out = {}; let m;
  const def = (name, w, d, fn) => { m = new Mesh(); fn(m); out[name] = { geometry: m.build(), w, d }; };
  def('cottage', 8, 6, (m) => { m.box(-4, 4, F, 2.7, -3, 3, W, 1); m.gable(-4, 4, -3, 3, 2.7, 6, 0.35, TILE); m.chimney(2.6, 0, 4.6, 7.1); m.window(-2.2, 0.95, 1, 1.05, 3); m.window(2.2, 0.95, 1, 1.05, 3); m.door(0, 0.95, 2, 3); m.window(-2, 1, 0.8, 0.9, -3, -1); m.side(0, 3.4, 0.8, 0.9, -4, -1); m.side(0, 3.4, 0.8, 0.9, 4); });
  def('house', 10, 7, (m) => { m.box(-5, 5, F, 5.3, -3.5, 3.5, W, 1); m.gable(-5, 5, -3.5, 3.5, 5.3, 8.9, 0.35, TILE); m.chimney(-4.5, 0, 7.6, 10.2); m.chimney(4.5, 0, 7.6, 10.2); for (const f of [1, -1]) for (const x of [-3.2, 0, 3.2]) { m.window(x, 3.2, 1, 1.45, 3.5 * f, f); if (x) m.window(x, 0.75, 1, 1.5, 3.5 * f, f); } m.door(0, 1, 2.1, 3.5); m.box(-0.85, 0.85, 2.3, 2.42, 3.5, 4.1, '#d9d3c2', 2, true); m.side(0, 5.6, 0.8, 1, -5, -1); m.side(0, 5.6, 0.8, 1, 5); });
  def('villa', 13, 9, (m) => { m.box(-6.5, 6.5, F, 8.5, -4.5, 4.5, W, 1); m.box(-6.65, 6.65, 8.35, 8.75, -4.65, 4.65, '#d8d0bd'); m.box(-6.58, 6.58, 3.75, 3.95, -4.58, 4.58, '#cfc6b2'); m.hip(-6.5, 6.5, -4.5, 4.5, 8.7, 11.4, -0.2, '#74695f'); m.chimney(-5.7, 0, 8.6, 12.6, 0.8, 1.5); m.chimney(5.7, 0, 8.6, 12.6, 0.8, 1.5); for (const f of [1, -1]) for (const x of [-5, -2.5, 0, 2.5, 5]) { m.window(x, 4.4, 1.05, 1.9, 4.5 * f, f); m.window(x, 7, 1, 1, 4.5 * f, f); if (x || f < 0) m.window(x, 1.05, 1.05, 1.95, 4.5 * f, f); } m.door(0, 1.15, 2.4, 4.5, '#2f3b34'); m.box(-0.95, -0.7, 0, 2.7, 4.5, 5.2, '#ddd6c4'); m.box(0.7, 0.95, 0, 2.7, 4.5, 5.2, '#ddd6c4'); m.box(-1.1, 1.1, 2.7, 3.05, 4.5, 5.35, '#ddd6c4', 2, true); });
  def('terrace', 6, 8, (m) => { m.box(-3, 3, F, 5.7, -4, 4, W, 1); m.gable(-3, 3, -4, 4, 5.7, 9, 0.25, TILE); m.chimney(2.55, 0, 7.8, 10.3, 0.8, 1.1); for (const f of [1, -1]) { for (const x of [-1.5, 1.4]) m.window(x, 3.5, 0.95, 1.5, 4 * f, f); m.window(-1.2, 0.75, 1.3, 1.6, 4 * f, f); m.door(1.7, 0.95, 2.15, 4 * f, f > 0 ? '#4b3a2c' : '#3d4a3c', f); } m.box(-0.75, 0.75, 6.2, 7.5, 1.4, 3.1, W, 1); m.window(0, 6.4, 0.8, 0.9, 3.1); m.quad([-0.95, 7.45, 3.3], [0.95, 7.45, 3.3], [0.95, 8.05, 1], [-0.95, 8.05, 1], TILE, 0); });
  def('barn', 18, 7, (m) => { m.box(-9, 9, F, 3.7, -3.5, 3.5, W, 1); m.gable(-9, 9, -3.5, 3.5, 3.7, 8.3, 0.4, TILE); for (const f of [1, -1]) { m.quad(...(f > 0 ? [[-1.7, 0, 3.55], [1.7, 0, 3.55], [1.7, 3.5, 3.55], [-1.7, 3.5, 3.55]] : [[1.7, 0, -3.55], [-1.7, 0, -3.55], [-1.7, 3.5, -3.55], [1.7, 3.5, -3.55]]), '#33291f'); } });
  def('works', 24, 8, (m) => { m.box(-12, 12, F, 5.4, -4, 4, W, 1); m.gable(-12, 12, -4, 4, 5.4, 8.8, 0.3, TILE); for (const f of [1, -1]) for (let x = -10.5; x <= 10.6; x += 3) { m.window(x, 3.4, 1.7, 1.3, 4 * f, f); if (Math.abs(x) > 2) m.window(x, 0.9, 1.5, 1.4, 4 * f, f); } m.door(0, 2.4, 2.9, 4, '#3a3027'); m.chimney(8, -1.5, 7, 11.6, 1.2, 1.2); for (let x = -9; x < 6; x += 5) m.box(x - 1.2, x + 1.2, 8.1, 9.5, -0.9, 0.9, '#6b5a49'); });
  def('warehouse', 60, 18, (m) => { m.box(-30, 30, F, 15, -9, 9, W, 1); m.hip(-30, 30, -9, 9, 15, 19, 0.3, '#7b726a'); for (const f of [1, -1]) for (let x = -27; x <= 27.1; x += 4.5) for (let y = 1; y < 14; y += 3) (Math.round(x / 4.5) % 4 === 0) ? m.window(x, y, 1.7, 2.2, 9 * f, f, '#3b3026', '#6b5a49') : m.window(x, y + 0.3, 1.1, 1.4, 9 * f, f); });
  def('tidemill', 34, 14, (m) => { m.box(-17, 17, -3, 11.5, -7, 7, W, 1); m.gable(-17, 17, -7, 7, 11.5, 17.5, 0.4, TILE); for (const f of [1, -1]) for (let x = -14.5; x <= 14.6; x += 3.6) for (const y of [1.2, 4, 6.7, 9.2]) m.window(x, y, 1.05, 1.35, 7 * f, f); for (const x of [-9, 0, 9]) for (const f of [1, -1]) { m.box(x - 0.9, x + 0.9, 12.3, 14.3, f > 0 ? 3.4 : -5.7, f > 0 ? 5.7 : -3.4, '#c9c2b0'); m.window(x, 12.7, 0.9, 1.1, 5.7 * f, f); } m.box(-1.3, 1.3, 9.4, 14.6, 7, 9.1, '#c9bfa8', 2, true); for (const x of [-11, -5, 5, 11]) for (const f of [1, -1]) { const z = 7.06 * f, a = [x - 1.6, -2.6, z], b = [x + 1.6, -2.6, z], c = [x + 1.6, 0.35, z], d = [x - 1.6, 0.35, z]; f > 0 ? m.quad(a, b, c, d, '#1d1d1a') : m.quad(b, a, d, c, '#1d1d1a'); } });
  def('watermill', 20, 10, (m) => { m.box(-10, 10, -4.6, 7.4, -5, 5, W, 1); m.gable(-10, 10, -5, 5, 7.4, 12.4, 0.35, TILE); for (const f of [1, -1]) for (let x = -8; x <= 8.1; x += 3.2) for (const y of [1, 3.6, 5.8]) m.window(x, y, 0.95, 1.15, 5 * f, f); m.box(-1.1, 1.1, 6.8, 10.6, 5, 6.7, '#cfc7b4', 2, true); m.chimney(8.6, 0, 11, 14); });
  def('church', 36, 17, (m) => {
    const S = '#bdb6a4', S2 = '#aaa392', LEAD = '#81827d';
    m.box(-18, -10.5, F, 21, -3.75, 3.75, S); for (const [x, z] of [[-18, -3.75], [-18, 3.75], [-10.5, -3.75], [-10.5, 3.75]]) m.box(x - 0.55, x + 0.55, F, 17, z - 0.55, z + 0.55, S2);
    for (const y of [9, 15.4]) m.box(-18.15, -10.35, y, y + 0.35, -3.9, 3.9, S2); for (let i = -3; i <= 3; i += 2) { m.box(-14.25 + i * 1.12 - 0.62, -14.25 + i * 1.12 + 0.62, 21, 22.1, 3.25, 3.75, S); m.box(-14.25 + i * 1.12 - 0.62, -14.25 + i * 1.12 + 0.62, 21, 22.1, -3.75, -3.25, S); m.box(-18, -17.5, 21, 22.1, i * 1.12 - 0.62, i * 1.12 + 0.62, S); m.box(-11, -10.5, 21, 22.1, i * 1.12 - 0.62, i * 1.12 + 0.62, S); }
    m.box(-11.6, -9.9, F, 24.6, 2.9, 4.6, S2); m.hip(-11.6, -9.9, 2.9, 4.6, 24.6, 26.4, 0.1, LEAD, 2);
    m.box(-10.5, 10, F, 9.6, -4.2, 4.2, S); m.gable(-10.5, 10, -4.2, 4.2, 9.6, 13.4, 0.25, LEAD, S, 2); m.box(10, 18, F, 8, -3.4, 3.4, S); m.gable(10, 18, -3.4, 3.4, 8, 11.6, 0.25, '#8f5b45', S, 2);
    for (const f of [1, -1]) { m.box(-10.5, 8, F, 5.6, f > 0 ? 4.2 : -8.3, f > 0 ? 8.3 : -4.2, S); const a = [-10.7, 5.55, 8.6 * f], b = [8.2, 5.55, 8.6 * f], c = [8.2, 7.6, 4.1 * f], d = [-10.7, 7.6, 4.1 * f]; f > 0 ? m.quad(a, b, c, d, LEAD) : m.quad(b, a, d, c, LEAD); for (let x = -8.5; x < 8; x += 3.6) { m.window(x, 1.5, 1.5, 2.9, 8.3 * f, f, '#343a3c', '#cfc8b6'); m.window(x, 7.9, 1.3, 1.1, 4.2 * f, f, '#343a3c', '#cfc8b6'); m.box(x + 1.5, x + 2.1, F, 4.6, f > 0 ? 8.3 : -8.9, f > 0 ? 8.9 : -8.3, S2); } m.window(-14.25, 16.6, 1.8, 2.9, 3.75 * f, f, '#3a352e', '#cfc8b6'); m.window(-14.25, 10.4, 1.1, 1.8, 3.75 * f, f, '#3a352e', '#cfc8b6'); }
    m.side(0, 16.6, 1.8, 2.9, -18, -1, '#3a352e', '#cfc8b6'); m.side(0, 4.2, 2.6, 4, -18, -1, '#343a3c', '#cfc8b6'); m.side(0, 16.6, 1.8, 2.9, -10.5, 1, '#3a352e', '#cfc8b6'); m.side(0, 2, 3.2, 4.4, 18, 1, '#343a3c', '#cfc8b6'); m.box(-7.6, -4.4, F, 3.2, 8.3, 11.4, S); m.quad([-7.9, 3.1, 11.6], [-4.1, 3.1, 11.6], [-4.1, 4.2, 8.3], [-7.9, 4.2, 8.3], LEAD);
  });
  def('tower', 8, 8, (m) => { m.box(-4, 4, F, 17, -4, 4, W, 1); for (let i = -3; i <= 3; i += 2) { for (const s of [1, -1]) { m.box(i * 1.14 - 0.6, i * 1.14 + 0.6, 17, 18.1, s > 0 ? 3.5 : -4, s > 0 ? 4 : -3.5, W, 1); m.box(s > 0 ? 3.5 : -4, s > 0 ? 4 : -3.5, 17, 18.1, i * 1.14 - 0.6, i * 1.14 + 0.6, W, 1); } } m.box(2.4, 5, F, 20.6, 2.4, 5, W, 1); m.hip(2.4, 5, 2.4, 5, 20.6, 22.4, 0.1, '#6f6a62', 2); for (const y of [2, 6.4, 11]) { m.window(-0.8, y, 1.7, 2.3, 4); m.window(0, y, 1.7, 2.3, -4, -1); m.side(0, y, 1.7, 2.3, -4, -1); } });
  def('abbeymill', 30, 16, abbeyMill);
  def('housemill', 26, 17, houseMill);
  // The mast house at Blackwall, 120 ft high, brick with a hoist at the top, after Daniell's views.
  def('masthouse', 12, 10, (m) => { const R = '#8f5140'; m.box(-6, 6, F, 32, -5, 5, R); m.gable(-6, 6, -5, 5, 32, 36, 0.3, '#6b4a40', R); for (const f of [1, -1]) for (const y of [6, 13, 20, 27]) for (const x of [-3, 3]) m.window(x, y, 1.2, 1.7, 5 * f, f); for (const y of [9, 17, 25]) m.side(0, y, 1.3, 1.8, -6, -1); m.box(-10.5, -5.5, 31, 31.6, -0.5, 0.5, OAK, 2, true); m.box(-10.5, -5.5, 28.6, 29.1, -0.4, 0.4, OAK, 2, true); m.box(-10.4, -10, 24, 31, -0.06, 0.06, '#3a332b'); m.box(-1.6, 1.6, 35, 37.5, -1.6, 1.6, R); m.box(-6.05, -5.9, 0, 5.5, -2, 2, '#2f2822'); });
  def('saltpetre', 46, 15, (m) => { m.box(-23, 23, F, 4.4, -7.5, 7.5, '#8d6a55'); for (let i = 0; i < 5; i++) { const x = -23 + i * 9.2; m.quad([x, 4.4, 7.5], [x + 9.2, 4.4, 7.5], [x + 4.6, 7.4, 3.6], [x + 4.6, 7.4, 3.6], '#5f6064'); m.quad([x + 9.2, 4.4, -7.5], [x, 4.4, -7.5], [x + 4.6, 7.4, -3.6], [x + 4.6, 7.4, -3.6], '#5f6064'); m.quad([x, 4.4, -7.5], [x, 4.4, 7.5], [x + 4.6, 7.4, 3.6], [x + 4.6, 7.4, -3.6], '#66686d'); m.quad([x + 9.2, 4.4, 7.5], [x + 9.2, 4.4, -7.5], [x + 4.6, 7.4, -3.6], [x + 4.6, 7.4, 3.6], '#595b60'); m.door(x + 4.6, 2.2, 2.9, 7.5, '#3a3027'); } });
  def('longshed', 146, 9.1, (m) => { m.box(-73, 73, F, 3.6, -4.55, -4.2, '#6d5b4a'); m.gable(-73, 73, -4.55, 4.55, 3.6, 6, 0.3, '#565a62', '#6d5b4a'); for (let x = -73; x <= 73.1; x += 4.87) m.box(x - 0.15, x + 0.15, F, 3.6, 4.2, 4.5, OAK); m.box(-73, 73, 3.3, 3.6, 4.2, 4.5, OAK, 2, true); });
  return out;
}
const BLUE = '#8fa0a6', BLUE2 = '#7f9299', OAK = '#8a7a62', STOCK = '#c3a368', TAR = '#5d4a40';
// Weatherboarding: laps drawn as thin darker lines, on a face of constant z (or x), f = the way it faces.
function boards(m, axis, a0, a1, y0, y1, at, f, col, gable = 0) {
  const dark = '#' + lin(col).multiplyScalar(0.62).getHexString(), mid = (a0 + a1) / 2, half = (a1 - a0) / 2, e = at + 0.03 * f;
  for (let y = y0 + 0.38; y < y1 + gable - 0.2; y += 0.38) {
    const k = y > y1 ? 1 - (y - y1) / gable : 1, p = mid - half * k, q = mid + half * k, P = (s, h) => (axis === 'z' ? [s, h, e] : [e, h, s]);
    const c = [P(p, y - 0.045), P(q, y - 0.045), P(q, y), P(p, y)]; m.quad(...(f > 0 === (axis === 'z') ? c : c.reverse()), dark);
  }
}
const boardBox = (m, x0, x1, y0, y1, z0, z1, c, bottom = true) => { m.box(x0, x1, y0, y1, z0, z1, c, 2, bottom); for (const f of [1, -1]) { boards(m, 'z', x0, x1, y0, y1, f > 0 ? z1 : z0, f, c); boards(m, 'x', z0, z1, y0, y1, f > 0 ? x1 : x0, f, c); } };
const strut = (m, a, b, w, col = OAK) => { const g = new THREE.BoxGeometry(w, new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b)), w).toNonIndexed(), A = new THREE.Vector3(...a), B = new THREE.Vector3(...b); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); g.translate(...A.add(B).multiplyScalar(0.5).toArray()); const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) m.tri(...[0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]), col); };
const shutter = (m, x, y, z, f = 1) => { m.window(x, y, 0.75, 0.75, z, f, '#2b2a28', '#a5a69c'); m.window(x + f * 0.75, y, 0.6, 0.72, z, f, '#a59a88', '#a5a69c'); };
function ridgeZ(m, x0, x1, z0, z1, e, r, over, col, wall) { // a gable roof with its ridge along z
  const c = (x0 + x1) / 2, a = z0 - over, b = z1 + over, d = 0.35 * (r - e) / (c - x0);
  m.quad([x0 - 0.35, e - d, a], [x0 - 0.35, e - d, b], [c, r, b], [c, r, a], col, 0); m.quad([x1 + 0.35, e - d, b], [x1 + 0.35, e - d, a], [c, r, a], [c, r, b], col, 0);
  m.tri([x0, e, z1], [x1, e, z1], [c, r, z1], wall, 2); m.tri([x1, e, z0], [x0, e, z0], [c, r, z0], wall, 2);
}
function sails(m, y, z, R, turn, cloth, tilt = 0) {
  for (let k = 0; k < 4; k++) {
    const a = k * 1.5708 + turn, P = (r, s, d) => [r * Math.cos(a) - s * Math.sin(a), y + r * Math.sin(a) + s * Math.cos(a), z + d + r * tilt];
    const both = (r0, r1, s0, s1, d, c) => { m.quad(P(r0, s0, d), P(r1, s0, d), P(r1, s1, d), P(r0, s1, d), c); m.quad(P(r1, s0, d - 0.02), P(r0, s0, d - 0.02), P(r0, s1, d - 0.02), P(r1, s1, d - 0.02), c); };
    both(0, R, -0.13, 0.13, 0.05, '#5a4a3a'); both(R * 0.2, R * 0.99, 0.13, 1.9, 0, cloth);
    for (let r = R * 0.2; r < R; r += 0.8) both(r, r + 0.09, -0.1, 1.95, 0.06, '#5f4f40'); both(R * 0.2, R * 0.99, 1.84, 1.95, 0.06, '#5f4f40');
  }
}
const oct = (r, y, x = 0, z = 0) => [...Array(8)].map((_, i) => [x + r * Math.cos(i * 0.7854 + 0.3927), y, z + r * Math.sin(i * 0.7854 + 0.3927)]);
function smock(m, x, z, y0, y1, r0, r1, col, trim, R, turn, cloth) {
  const n = Math.round((y1 - y0) / 0.42), dark = '#' + lin(col).multiplyScalar(0.66).getHexString();
  for (let k = 0; k < n; k++) { const f = (v) => r0 + (r1 - r0) * v, a = oct(f(k / n), y0 + ((y1 - y0) * k) / n, x, z), b = oct(f((k + 1) / n), y0 + ((y1 - y0) * (k + 1)) / n, x, z), c = oct(f((k + 1) / n) + 0.02, y0 + ((y1 - y0) * (k + 1)) / n - 0.07, x, z); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; m.quad(a[j], a[i], b[i], b[j], col); m.quad(c[j], c[i], b[i], b[j], dark); } }
  // The cap: a boarded gable like an upturned boat, with the brake wheel's chain below it.
  m.box(x - 1.75, x + 1.75, y1 - 0.1, y1 + 1.5, z - 2.5, z + 2.3, trim, 2, true); ridgeZ(m, x - 1.75, x + 1.75, z - 2.5, z + 2.3, y1 + 1.5, y1 + 3.3, 0.25, trim, trim);
  m.window(x, y1 + 0.75, 0.6, 0.6, z + 2.3); m.window(x - r0 * 0.4, y0 + (y1 - y0) * 0.35, 0.7, 0.9, z + r0 * 0.86);
  const c = new Mesh(); sails(c, y1 + 1.7, 3.2, R, turn, cloth); strut(c, [0, y1 + 1.7, 1.5], [0, y1 + 1.7, 3.3], 0.42, '#4a3d30');
  for (let i = 0; i < c.p.length; i += 3) { c.p[i] += x; c.p[i + 2] += z; } for (const k of ['p', 'c', 'k', 'n', 'uv']) for (const v of c[k]) m[k].push(v);
}
export function windmills() {
  // Smock mill, standing alone on a brick base.
  const a = new Mesh(), g0 = oct(4.3, -1.2), g1 = oct(4.15, 2.4); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; a.quad(g0[j], g0[i], g1[i], g1[j], '#a5765a'); } a.door(0, 1, 1.9, 4.02, '#4a3d30');
  smock(a, 0, 0, 2.4, 11.6, 3.95, 2.35, '#b9b2a2', '#a9a293', 9.6, 0.5, '#c3b69a');
  // Post mill, after the one in Harley's view of the marsh: a tall boarded body turning on a post, over a trestle.
  const p = new Mesh(); for (const s of [1, -1]) { strut(p, [s * 3.3, -0.4, 0], [0, 3.9, 0], 0.4, TAR); strut(p, [0, -0.4, s * 3.3], [0, 3.9, 0], 0.4, TAR); strut(p, [s * 3.5, 0, 0], [-s * 3.5, 0, 0], 0.42, TAR); strut(p, [0, 0.3, s * 3.5], [0, 0.3, -s * 3.5], 0.42, TAR); p.box(s * 3.3 - 0.5, s * 3.3 + 0.5, -1, 0, -0.5, 0.5, '#a5765a'); p.box(-0.5, 0.5, -1, 0.1, s * 3.3 - 0.5, s * 3.3 + 0.5, '#a5765a'); }
  strut(p, [0, 0.3, 0], [0, 5, 0], 0.75, TAR); boardBox(p, -1.9, 1.9, 3.7, 10.2, -3, 2.6, TAR); ridgeZ(p, -1.9, 1.9, -3, 2.6, 10.2, 12.2, 0.25, '#7d6d5f', TAR);
  p.window(0, 7.8, 0.6, 0.7, 2.6); p.side(-0.6, 6, 0.7, 0.8, 1.9, 1); p.side(-0.6, 8.3, 0.7, 0.8, -1.9, -1); p.window(0, 4.2, 0.95, 1.9, -3, -1, '#2f2822', '#8a7a62');
  strut(p, [0.65, 4, -3.1], [0.65, 0.1, -7.2], 0.18); strut(p, [-0.65, 4, -3.1], [-0.65, 0.1, -7.2], 0.18); for (let i = 0; i < 13; i++) { const f = i / 12.5; p.box(-0.65, 0.65, 3.9 - f * 3.9, 4 - f * 3.9, -3.3 - f * 4.1, -3 - f * 4.1, OAK, 2, true); } strut(p, [0, 4.2, -2.8], [0, 0.9, -10.5], 0.24);
  sails(p, 9.9, 3.5, 8.8, 0.42, '#b5a78c'); strut(p, [0, 9.9, 2], [0, 9.9, 3.6], 0.42, '#4a3d30');
  return { smockmill: a.build(), postmill: p.build() };
}
// Abbey Mill, after the watercolour "View of West Ham Mills" of about 1800. Front (the tail water) faces +z.
function abbeyMill(m) {
  const BR = '#b9986a', ROOF = '#93775f';
  // main range on oak posts, open below on the right
  boardBox(m, -4, 9, 4.3, 9.6, -4.5, 4, BLUE); m.gable(-4, 9, -4.5, 4, 9.6, 14.2, 0.35, ROOF, BLUE); boards(m, 'x', -4.5, 4, 9.6, 9.61, 9, 1, BLUE, 4.6);
  boardBox(m, -4, -0.6, -2, 4.3, -4.5, 3.4, BLUE2, false); m.box(-0.6, 9, -2, 4.3, -4.5, -1.2, BR);
  for (const x of [-0.4, 2.9, 6, 8.8]) { strut(m, [x, -1, 3.8], [x, 4.4, 3.8], 0.36); for (const s of [-1, 1]) if (x + s > -0.6 && x + s < 9.2) strut(m, [x, 2.9, 3.8], [x + s * 1.1, 4.3, 3.8], 0.24); } for (const z of [1.2, -1]) strut(m, [8.8, -1, z], [8.8, 4.4, z], 0.36); m.box(-0.8, 9.1, 4.1, 4.45, 3.6, 4.05, OAK, 2, true);
  m.door(3.6, 1.1, 2.1, -1.2, '#6b5a49'); m.window(6.6, 1.6, 1, 1.2, -1.2, 1, '#27313a', '#a5a69c'); shutter(m, -2.6, 5.4, 4); shutter(m, -2.6, 1.3, 3.4);
  for (const y of [5.3, 8]) for (const z of [-2, 1.4]) m.side(z, y, 1.1, 0.75, 9, 1, '#3a302a', '#7d6b58'); m.side(-0.25, 11, 1, 0.8, 9, 1, '#3a302a', '#7d6b58');
  // the tall wing with its hoist, carried out over the water on raking struts
  boardBox(m, -9.6, -4, 3.7, 11.6, -1.5, 5.4, BLUE); ridgeZ(m, -9.6, -4, -1.5, 5.4, 11.6, 14.6, 0.3, ROOF, BLUE); boards(m, 'z', -9.6, -4, 11.6, 11.61, 5.4, 1, BLUE, 3); boardBox(m, -8.6, -4, -2, 3.7, -1.5, 3, BLUE2, false); m.box(-9, -8.5, -2, 3.6, -3, 3, BR);
  for (const y of [5.2, 8, 10.7]) shutter(m, -7, y, 5.4); for (const x of [-9.3, -6.9, -4.4]) strut(m, [x, 3.8, 5.2], [x + (x < -9 ? -2.4 : 1.6), -0.9, x < -9 ? 8 : 6.6], 0.3);
  // yellow brick house on the left, brick mill with a boarded gable on the right
  m.box(-15, -8.8, -2, 8.3, -7, -0.6, STOCK); m.hip(-15, -8.8, -7, -0.6, 8.3, 12, 0.3, ROOF); m.chimney(-11.8, -4.6, 10, 13.2, 1.3, 0.8); for (const y of [1.6, 4.1, 6.2]) { m.window(-13.2, y, 1.1, 1.3, -0.6); m.window(-10.8, y, 1.1, 1.3, -0.6); m.window(-12, y, 1.1, 1.3, -7, -1); }
  m.box(6.5, 13.5, -2, 9.4, -11.5, -4.6, BR); ridgeZ(m, 6.5, 13.5, -11.5, -4.6, 9.4, 13.2, 0.3, ROOF, BLUE); boards(m, 'x', -11.5, -4.6, 2.5, 9.4, 13.5, 1, BLUE); m.quad([13.52, 2.5, -4.6], [13.52, 2.5, -11.5], [13.52, 9.4, -11.5], [13.52, 9.4, -4.6], BLUE); for (const y of [2, 5.8]) m.window(11, y, 1, 1.2, -4.6);
  // the smock mill behind, rising through the roofs
  m.box(-4.5, 4.5, -2, 8.6, -13.5, -4.5, BR); smock(m, 0, -9, 8.6, 18.2, 4.7, 3, '#7b6052', '#806657', 10.5, 0.62, '#a08778');
  // timbered bank, weir and footbridge
  m.box(-22, 21.5, -3, 0.1, 3.2, 4.4, '#6b5c49'); for (let x = -22; x < 21; x += 2.1) strut(m, [x, -2.6, 5.3], [x + 0.2, 0.7, 4.3], 0.24, '#7b6b55'); for (const y of [-1.8, -1.1, -0.4]) m.box(-22, 12, y, y + 0.07, 4.38, 4.46, '#4d4133');
  m.box(9, 13.4, -3, 0.5, 1.8, 5.2, '#7a6150'); for (let i = 0; i < 6; i++) { const x = 13.7 + i * 1.25; strut(m, [x, -2.6, 4.6], [x, 1.1, 4.6], 0.26); if (i < 5) { m.quad([x + 0.15, -1.5, 6.1], [x + 1.1, -1.5, 6.1], [x + 1.1, -0.15, 4.75], [x + 0.15, -0.15, 4.75], '#e3e9e6'); m.quad([x + 0.4, -1.5, 6.3], [x + 0.62, -1.5, 6.3], [x + 0.62, -0.1, 4.8], [x + 0.4, -0.1, 4.8], '#ffffff'); } }
  m.box(9, 21.6, 1, 1.18, 3.4, 5.1, OAK, 2, true); for (const z of [3.5, 5]) { strut(m, [9, 2.25, z], [21.6, 2.25, z], 0.12); for (let x = 9; x < 21.8; x += 2.5) strut(m, [x, 1.1, z], [x, 2.35, z], 0.14); }
  for (let x = 13.6; x < 22; x += 0.42) m.box(x, x + 0.36, 0, 2.7, 1.9, 1.98, '#93a1a3', 2, true);
}
// a wall towards +z (f = 1) or -z (f = -1) with open arches: holes [x, width, springing, rise], dark a little way in
function arches(m, x0, x1, y0, y1, z, deep, holes, col, f = 1) {
  const V = (x, y, zz) => [x * f, y, zz * f], N = 10, H = holes.map(([x, w, sp, rise]) => ({ x: x * f, w, sp, rise })).sort((a, b) => a.x - b.x), a0 = f > 0 ? x0 : -x1, a1 = f > 0 ? x1 : -x0; let at = a0;
  const face = (a, b, ya, yb) => m.quad(V(a, ya, z), V(b, yb, z), V(b, y1, z), V(a, y1, z), col);
  for (const h of H) {
    const l = h.x - h.w / 2, r = h.x + h.w / 2, top = (x) => h.sp + h.rise * Math.sqrt(Math.max(0, 1 - ((2 * (x - h.x)) / h.w) ** 2)), b = z - deep; face(at, l, y0, y0); at = r;
    m.quad(V(l, y0, z), V(l, y0, b), V(l, h.sp, b), V(l, h.sp, z), '#5f5141'); m.quad(V(r, y0, b), V(r, y0, z), V(r, h.sp, z), V(r, h.sp, b), '#5f5141');
    for (let i = 0; i < N; i++) { const p = l + (h.w * i) / N, q = l + (h.w * (i + 1)) / N; face(p, q, top(p), top(q)); m.quad(V(p, top(p), z), V(p, top(p), b), V(q, top(q), b), V(q, top(q), z), '#54473a'); m.quad(V(p, y0, b), V(q, y0, b), V(q, top(q), b), V(p, top(p), b), '#14161a'); const k = 0.28, u = (t) => h.x + (t - h.x) * (1 + (2 * k) / h.w), o = (t) => top(t) + k; m.quad(V(p, top(p), z + 0.05), V(q, top(q), z + 0.05), V(u(q), o(q), z + 0.05), V(u(p), o(p), z + 0.05), '#a8553c'); }
  }
  face(at, a1, y0, y0);
}
// The House Mill, 1776, mended after a fire in 1802 (it still stands). South front of stock brick (+z), boarded behind; three floors, two more in a steep roof.
// Size from the survey of the 1890s; three storeys, two lofts, iron wall plates and four wheels from the House Mill Trust and its literature.
// Height 0 is the lane in front of it. The races run from the pond behind, under mill and lane, to arches in the causeway wall; their number there and their form are a guess.
function houseMill(m) {
  const BR = '#b59a6c', TRIM = '#d8d2c2', PALE = '#c9c4b4', SL = '#6d6a68', WALL = '#8f7a5c', race = [[-9.2, 3.2], [-3, 2.5], [3, 2.5], [9, 2.5]];
  m.box(-13, 13, -5.2, 9.6, -8.5, 8.5, BR);
  arches(m, -14.4, 23, -5.2, 0.05, 17.6, 1.2, race.map(([x, w]) => [x, w, -2.1, 0.85]), WALL); m.box(-14.4, 23, 0.05, 0.27, 17.05, 17.7, '#b3a78e', 2, true); m.box(-14.4, 23, -0.1, 0.05, 15.8, 17.1, '#9d927b');
  arches(m, -12, 12, -5.2, -0.45, 10.3, 1.6, race.map(([x, w]) => [x, w, -1.75, 0.75]), WALL, -1); m.box(-12.1, 12.1, -0.45, -0.25, -10.4, -8.5, '#6b5c49'); for (const x of [-12, 12]) m.box(x - 0.15, x + 0.15, -5.2, -0.45, -10.3, -8.5, WALL); boardBox(m, -13.04, 13.04, 2.2, 9.6, -8.62, -7.2, PALE, false);
  m.gable(-13, 13, -8.5, 8.5, 9.6, 17, 0.35, SL, BR);
  for (const f of [1, -1]) {
    for (let i = 0; i < 8; i++) for (const y of [0.9, 3.95, 7]) { const x = -11.4 + i * 3.257; if (f > 0 && y < 1 && (i === 2 || i === 5)) continue; m.window(x, y, 1.2, 1.65, (f > 0 ? 8.5 : 8.68) * f, f, '#27313a', TRIM); }
    // dormers of the two lofts
    for (const [y, z, xs] of [[10.6, 6.6, [-9, -3, 3, 9]], [13.6, 3.2, [-6, 0, 6]]]) for (const x of xs) { m.box(x - 0.95, x + 0.95, y - 0.6, y + 1.5, Math.min(z * f, (z - 2.4) * f), Math.max(z * f, (z - 2.4) * f), PALE); m.window(x, y, 1.15, 1.15, z * f, f); m.box(x - 1.15, x + 1.15, y + 1.5, y + 1.66, Math.min((z + 0.2) * f, (z - 2.8) * f), Math.max((z + 0.2) * f, (z - 2.8) * f), SL); }
  }
  for (const x of [-4.9, 4.9]) m.door(x, 1.5, 2.3, 8.5, '#4b4336');
  // iron plates that tie the floor beams, two rows; date stone in the middle
  for (const y of [3.25, 6.3]) for (let i = 0; i < 20; i++) { const x = -12.4 + i * 1.305; m.quad([x - 0.14, y - 0.14, 8.56], [x + 0.14, y - 0.14, 8.56], [x + 0.14, y + 0.14, 8.56], [x - 0.14, y + 0.14, 8.56], '#39352f'); }
  m.box(-0.75, 0.75, 6.75, 8.6, 8.5, 8.66, TRIM); m.box(-0.5, 0.5, 7, 8.3, 8.6, 8.72, '#b9b09c'); m.box(-13.1, 13.1, 9.35, 9.62, 8.5, 8.75, TRIM);
}
export function cloth() { const m = new Mesh(); m.box(-0.5, 0.5, 0.02, 0.06, -0.55, 0.55, '#ffffff', 1); return m.build(); }
function rnd(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
function blob(m, cx, cy, cz, rx, ry, rz, col, seed, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, r = rnd(seed), map = new Map(), q = lin(col);
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)], h = k.map((v) => v.toFixed(3)).join(); if (!map.has(h)) map.set(h, 0.82 + r() * 0.36); const s = map.get(h), y = k[1]; m.p.push(cx + k[0] * rx * s, cy + y * ry * s, cz + k[2] * rz * s); m.n.push(k[0], y * 0.9 + 0.15, k[2]); const l = 0.62 + 0.38 * (y * 0.5 + 0.5); m.c.push(q.r * l, q.g * l, q.b * l); m.k.push(1); m.uv.push(0.75, 0.5); }
}
function cards(m, n, cx, cy, cz, rx, ry, rz, s, col, seed, up = 0) {
  const r = rnd(seed), q = lin(col);
  for (let i = 0; i < n; i++) {
    const t = r() * 6.283, v = r() * 1.75 - 0.75, h = Math.sqrt(Math.max(0, 1 - v * v)), d = [h * Math.cos(t), v, h * Math.sin(t)], k = 0.78 + r() * 0.28, o = [cx + d[0] * rx * k, cy + d[1] * ry * k, cz + d[2] * rz * k];
    let a = new THREE.Vector3(r() - 0.5, up ? 0 : r() - 0.5, r() - 0.5).normalize(), b = new THREE.Vector3(d[0] * up * 0.5 + (up ? 0 : r() - 0.5), up || r() - 0.5, d[2] * up * 0.5 + (up ? 0 : r() - 0.5)).normalize(); b.sub(a.clone().multiplyScalar(a.dot(b))).normalize(); const w = s * (0.75 + r() * 0.6), hh = w * (up ? 1.7 : 1);
    const V = (x, y) => [o[0] + a.x * x * w + b.x * y * hh, o[1] + a.y * x * w + b.y * y * hh, o[2] + a.z * x * w + b.z * y * hh], l = (0.66 + 0.36 * (v * 0.5 + 0.5)) * (0.85 + r() * 0.3);
    for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { m.p.push(...V(x, y)); m.n.push(d[0], d[1] * 0.8 + 0.3, d[2]); m.c.push(q.r * l, q.g * l, q.b * l); m.k.push(1); m.uv.push(0.015 + (x + 0.5) * 0.44, 0.03 + (y + 0.5) * 0.94); }
  }
}
function trunk(m, r0, r1, h, col, n = 6, lean = 0) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; m.quad([r0 * Math.cos(b), -0.4, r0 * Math.sin(b)], [r0 * Math.cos(a), -0.4, r0 * Math.sin(a)], [r1 * Math.cos(a) + lean, h, r1 * Math.sin(a)], [r1 * Math.cos(b) + lean, h, r1 * Math.sin(b)], col); } }
export function trees() { // unit height 1; [near, far] for: 0 elm or oak, 1 pollard willow, 2 orchard tree, 3 bush, 4 hedge piece 6 m long, 5 clipped garden hedge
  const mk = (f) => { const m = new Mesh(); f(m); return m.build(); };
  return [
    [mk((m) => { trunk(m, 0.034, 0.022, 0.45, '#5c5043'); blob(m, 0, 0.62, 0, 0.25, 0.3, 0.25, '#5d7441', 3); blob(m, 0.13, 0.5, 0.05, 0.19, 0.16, 0.18, '#53693a', 5, 0); blob(m, -0.12, 0.47, -0.08, 0.19, 0.16, 0.18, '#4e6335', 6, 0); cards(m, 120, 0, 0.62, 0, 0.3, 0.33, 0.3, 0.155, '#849a55', 7); }), mk((m) => { trunk(m, 0.035, 0.03, 0.35, '#5c5043', 3); blob(m, 0, 0.62, 0, 0.32, 0.36, 0.32, '#6b8246', 3, 1); })],
    [mk((m) => { trunk(m, 0.085, 0.1, 0.42, '#6a5f50', 7); blob(m, 0, 0.6, 0, 0.2, 0.2, 0.2, '#74865c', 9); cards(m, 44, 0, 0.62, 0, 0.27, 0.27, 0.27, 0.2, '#a9b88c', 11, 1); }), mk((m) => { trunk(m, 0.09, 0.1, 0.42, '#6a5f50', 3); blob(m, 0, 0.66, 0, 0.29, 0.34, 0.29, '#93a476', 9, 0); })],
    [mk((m) => { trunk(m, 0.045, 0.035, 0.4, '#64594c', 5); blob(m, 0, 0.62, 0, 0.32, 0.26, 0.32, '#647b43', 13, 0); cards(m, 30, 0, 0.63, 0, 0.42, 0.33, 0.42, 0.3, '#92a95d', 15); }), mk((m) => { trunk(m, 0.05, 0.04, 0.4, '#64594c', 3); blob(m, 0, 0.63, 0, 0.42, 0.34, 0.42, '#7b924f', 13, 0); })],
    [mk((m) => { blob(m, 0, 0.4, 0, 0.55, 0.5, 0.5, '#607540', 17, 0); cards(m, 16, 0, 0.42, 0, 0.65, 0.52, 0.6, 0.55, '#889c58', 19); }), mk((m) => blob(m, 0, 0.42, 0, 0.62, 0.55, 0.58, '#71864b', 17, 0))],
    ...[[1.9, 1.3, '#5d733d', '#84994f', 21], [1.15, 0.7, '#607a3f', '#89a054', 22]].map(([h, w, a, b, s]) => [
      mk((m) => { const r = rnd(s), n = 4, pr = [[-0.5, -0.1], [-0.62, 0.45], [-0.3, 1], [0.3, 1], [0.62, 0.45], [0.5, -0.1]], X = [...Array(n + 1)].map((_, i) => pr.map(([z, y]) => [(i / n - 0.5) * 6.4, y * h * (0.88 + r() * 0.24), z * w * (0.85 + r() * 0.35)])); for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) m.quad(X[i + 1][j], X[i][j], X[i][j + 1], X[i + 1][j + 1], a, 1); for (let i = 0; i < 6; i++) cards(m, 3, (i / 5 - 0.5) * 5.6, h * 0.62, 0, 0.5, h * 0.42, w * 0.6, 0.95 * (h / 1.9 + 0.2), b, s + i + 1); }),
      mk((m) => { const r = 3.2, y = h * 0.98, z = w * 0.55; m.quad([-r, -0.2, z], [r, -0.2, z], [r, y, z * 0.5], [-r, y, z * 0.5], a, 1); m.quad([r, -0.2, -z], [-r, -0.2, -z], [-r, y, -z * 0.5], [r, y, -z * 0.5], a, 1); m.quad([-r, y, z * 0.5], [r, y, z * 0.5], [r, y, -z * 0.5], [-r, y, -z * 0.5], b, 1); }),
    ]),
  ];
}
export function beasts() {
  const cow = new Mesh(), sheep = new Mesh(); const leg = (m, x, z, h, w, c) => m.box(x - w, x + w, 0, h, z - w, z + w, c);
  cow.box(-0.95, 0.85, 0.62, 1.38, -0.33, 0.33, W, 1); cow.box(0.8, 1.4, 1.0, 1.42, -0.16, 0.16, W, 1); cow.box(1.3, 1.78, 0.72, 1.18, -0.14, 0.14, W, 1); for (const x of [-0.8, 0.68]) for (const z of [-0.2, 0.2]) leg(cow, x, z, 0.66, 0.075, '#5b4334'); cow.box(1.32, 1.4, 1.18, 1.3, -0.34, 0.34, '#d9ceb8');
  sheep.box(-0.48, 0.42, 0.32, 0.8, -0.24, 0.24, '#d9d2c0', 2); sheep.box(0.38, 0.72, 0.5, 0.8, -0.1, 0.1, '#4b433b'); for (const x of [-0.36, 0.3]) for (const z of [-0.13, 0.13]) leg(sheep, x, z, 0.36, 0.045, '#4b433b'); return [cow.build(), sheep.build()];
}
export function vessels() {
  const hull = (m, L, B, H, D, c1, c2) => { const st = [[-0.5, 0.55, 1.25], [-0.38, 0.9, 1.08], [0, 1, 1], [0.3, 0.86, 1.03], [0.44, 0.45, 1.14], [0.52, 0.03, 1.25]], S = st.map(([x, b, h]) => [[x * L * (x > 0.4 ? 0.94 : 1), -D, 0], [x * L * 0.985, 0, (b * B * 0.92) / 2], [x * L, H * h, (b * B) / 2]]); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { const a = S[i][j], b = S[i + 1][j], c = S[i + 1][j + 1], d = S[i][j + 1], r = (v) => [v[0], v[1], -v[2]]; m.quad(a, b, c, d, j ? c1 : c2); m.quad(r(b), r(a), r(d), r(c), j ? c1 : c2); } for (let i = 0; i < 5; i++) { const y = -0.55, a = S[i][2], b = S[i + 1][2]; m.quad([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], [b[0], b[1] + y, -b[2]], [a[0], a[1] + y, -a[2]], '#9b8a6b'); m.quad([b[0], b[1] + y, b[2]], [a[0], a[1] + y, a[2]], a, b, '#6d5c45'); m.quad([a[0], a[1] + y, -a[2]], [b[0], b[1] + y, -b[2]], [b[0], b[1], -b[2]], [a[0], a[1], -a[2]], '#6d5c45'); } const s = S[0]; m.quad([s[0][0], s[0][1], 0], s[1], s[2], [s[2][0], s[2][1], 0], '#6b4d33'); m.quad([s[1][0], s[1][1], -s[1][2]], [s[0][0], s[0][1], 0], [s[2][0], s[2][1], 0], [s[2][0], s[2][1], -s[2][2]], '#6b4d33'); };
  const pole = (m, a, b, r, c) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), u = new THREE.Vector3(0.3, 0.2, 1).cross(d).normalize(), v = d.clone().cross(u); for (let i = 0; i < 4; i++) { const P = (q, t, k) => q.clone().addScaledVector(u, Math.cos(t) * r * k).addScaledVector(v, Math.sin(t) * r * k).toArray(), t = i * 1.5708, w = t + 1.5708; m.quad(P(A, t, 1), P(A, w, 1), P(B, w, 0.55), P(B, t, 0.55), c); } };
  const ship = new Mesh(); hull(ship, 34, 9, 4.6, 2, '#2f2a25', '#6a4a38'); for (const [x, h] of [[-10.5, 20], [0, 28], [10.5, 25]]) { pole(ship, [x, 3, 0], [x - 0.4, h, 0], 0.32, '#7d6547'); for (const [f, w] of [[0.42, 6.6], [0.64, 5.1], [0.83, 3.5]]) { pole(ship, [x + 0.35, h * f, -w], [x + 0.35, h * f, w], 0.15, '#6b5740'); ship.box(x + 0.15, x + 0.75, h * f - 0.02, h * f + 0.42, -w * 0.86, w * 0.86, '#cfc4a8'); } for (const z of [-1, 1]) for (const e of [-1.8, -0.6]) pole(ship, [x + e, 4.4, z * 4.1], [x - 0.3, h * 0.66, 0], 0.045, '#2b2723'); } pole(ship, [16, 4.6, 0], [25, 9, 0], 0.26, '#7d6547'); pole(ship, [24, 8.5, 0], [10, 23, 0], 0.045, '#2b2723'); pole(ship, [10, 24, 0], [0, 26, 0], 0.045, '#2b2723'); pole(ship, [-0.3, 26, 0], [-10.8, 18.5, 0], 0.045, '#2b2723');
  const barge = new Mesh(); hull(barge, 18, 4.6, 1.6, 0.7, '#3a332b', '#54432f'); barge.box(-6, 3, 1, 1.75, -1.6, 1.6, '#a98f5a'); pole(barge, [4, 0.6, 0], [4, 11.5, 0], 0.17, '#7d6547'); pole(barge, [4, 2, 0.1], [-5.5, 11, 0.1], 0.1, '#6b5740'); for (const f of [1, -1]) { const a = [3.8, 2.6, 0.02 * f], b = [3.8, 9.6, 0.02 * f], c = [-5.2, 10.7, 0.5], d = [-4.6, 2.9, 0.9]; f > 0 ? barge.quad(d, a, b, c, '#8a5638') : barge.quad(a, d, c, b, '#8a5638'); }
  return [ship.build(), barge.build()];
}
// Bow Bridge before 1835: the medieval bridge of three arches, the outer two pointed and the middle one rounded to clear barges,
// and in front of it on each side the widening of 1741 to 1743: higher round arches carried on the cutwaters. The sizes are a guess.
function bowBridge(b) {
  const m = new Mesh(), L = b.span + 9, w = b.w / 2, wi = w - 1.1, hump = 1.15, P = 0.95, foot = b.level - b.top - 2, sp = b.level - b.top - 0.15, OLD = '#8b7f66', NEW = '#e2d8bd', RING = '#d0c7b0', DARK = '#5d5344';
  const deck = (x) => hump * (1 - ((2 * x) / L) ** 2), A = [[-10.9, 6.6], [0, 9], [10.9, 6.6]].map(([c, s]) => ({ c, a: s / 2 })), at = (x) => A.find((o) => Math.abs(x - o.c) < o.a);
  const round = (o, x, crown) => { const h = crown - sp, R = (o.a * o.a + h * h) / (2 * h); return h >= o.a ? sp + h * Math.sqrt(Math.max(0, 1 - ((x - o.c) / o.a) ** 2)) : crown - R + Math.sqrt(Math.max(0, R * R - (x - o.c) ** 2)); };
  const outer = (x, o) => round(o, x, deck(o.c) - 0.5), inner = (x, o) => { const crown = deck(o.c) - (o.c ? 1.05 : 0.95); if (!o.c) return round(o, x, crown); const R = o.a * 1.9, q = (t) => Math.sqrt(Math.max(0, R * R - (Math.abs(t) + R - o.a) ** 2)); return sp + ((crown - sp) * q(x - o.c)) / q(0); };
  const X = [-L / 2]; for (const o of A) { const n = 14; for (let i = 0; i <= n; i++) X.push(o.c + o.a * -Math.cos((Math.PI * i) / n)); } X.push(L / 2);
  const wall = (x0, x1, y0, y1, t0, t1, z, col) => (z > 0 ? m.quad([x0, y0, z], [x1, y1, z], [x1, t1, z], [x0, t0, z], col, 1) : m.quad([x1, y1, z], [x0, y0, z], [x0, t0, z], [x1, t1, z], col, 1));
  for (let i = 0; i < X.length - 1; i++) {
    const p = X[i], q = X[i + 1], o = at((p + q) / 2), n = o ? 1 : 8;
    for (let j = 0; j < n; j++) { // short pieces, so that the hump is a curve
      const x0 = p + ((q - p) * j) / n, x1 = p + ((q - p) * (j + 1)) / n, d0 = deck(x0), d1 = deck(x1), u0 = o ? outer(x0, o) : foot, u1 = o ? outer(x1, o) : foot, v0 = o ? inner(x0, o) : foot, v1 = o ? inner(x1, o) : foot;
      for (const s of [1, -1]) {
        wall(x0, x1, u0, u1, d0 + P, d1 + P, s * w, NEW);
        if (o) { wall(x0, x1, v0, v1, u0, u1, s * wi, OLD); m.quad([x0, u0, s * w], [x0, u0, s * wi], [x1, u1, s * wi], [x1, u1, s * w], DARK); wall(x0, x1, u0, u1, u0 + 0.36, u1 + 0.36, s * (w + 0.04), RING); wall(x0, x1, v0, v1, v0 + 0.3, v1 + 0.3, s * (wi + 0.04), '#c2b697'); }
        const a = [x0, d0 + P, s * w], b1 = [x1, d1 + P, s * w], c = [x1, d1 + P, s * (w - 0.35)], e = [x0, d0 + P, s * (w - 0.35)]; s > 0 ? m.quad(a, b1, c, e, '#cbc2ab') : m.quad(e, c, b1, a, '#cbc2ab'); wall(x0, x1, d0, d1, d0 + P, d1 + P, -s * (w - 0.35), NEW);
      }
      if (o) m.quad([x0, v0, -wi], [x1, v1, -wi], [x1, v1, wi], [x0, v0, wi], '#463e33');
      m.quad([x0, d0 + 0.02, w - 0.35], [x1, d1 + 0.02, w - 0.35], [x1, d1 + 0.02, -w + 0.35], [x0, d0 + 0.02, -w + 0.35], '#a89a7e');
    }
  }
  for (const o of A) for (const s of [1, -1]) { const x = o.c + s * o.a; s > 0 ? m.quad([x, foot, w], [x, foot, -w], [x, sp, -w], [x, sp, w], DARK) : m.quad([x, foot, -w], [x, foot, w], [x, sp, w], [x, sp, -w], DARK); }
  for (const x of [-6.05, 6.05]) for (const s of [1, -1]) { // cutwaters with sloping tops
    const h = 1.35, z0 = s * w, z1 = s * (w + 1.5), y = sp + 0.75, l = [x - h, foot, z0], r = [x + h, foot, z0], t = [x, foot, z1], up = (v, k) => [v[0], k, v[2]], peak = [x, y + 0.9, z0];
    if (s > 0) { m.quad(l, t, up(t, y), up(l, y), NEW); m.quad(t, r, up(r, y), up(t, y), NEW); m.tri(up(l, y), up(t, y), peak, RING); m.tri(up(t, y), up(r, y), peak, RING); } else { m.quad(t, l, up(l, y), up(t, y), NEW); m.quad(r, t, up(t, y), up(r, y), NEW); m.tri(up(t, y), up(l, y), peak, RING); m.tri(up(r, y), up(t, y), peak, RING); }
  }
  return m.build();
}
export function bridge(b, bed) { // along local x, water passes under in z
  if (b.name === 'Bow Bridge') return bowBridge(b);
  const m = new Mesh(), L = b.span + 9, w = b.w / 2, col = { iron: '#4d5a5c', stone: '#b3a98f', brick: '#96664f', dam: '#a59a84', culvert: '#96664f' }[b.kind] || '#6b5a46', hump = b.kind === 'iron' ? 0.6 : b.kind === 'stone' ? 0.75 : b.kind === 'brick' ? 0.35 : 0, N = 28, deck = (x) => hump * (1 - (2 * x / L) ** 2);
  const n = b.arches ? b.arches : b.kind === 'iron' ? 5 : b.kind === 'stone' ? 3 : b.kind === 'dam' ? 4 : 1, lv = b.level ?? -1, foot = lv - b.top - 1.6;
  if (b.kind === 'timber') { m.box(-L / 2, L / 2, -0.32, 0, -w, w, '#75644d', 2, true); for (let x = -L / 2; x < L / 2; x += 0.9) m.box(x, x + 0.06, 0, 0.012, -w, w, '#4b3f31'); for (let x = -b.span / 2; x <= b.span / 2 + 0.1; x += b.span / 4) for (const z of [-w + 0.2, w - 0.2]) m.box(x - 0.16, x + 0.16, foot, -0.3, z - 0.16, z + 0.16, '#54483a'); for (const z of [-w, w]) { for (let x = -L / 2; x <= L / 2; x += 2) m.box(x - 0.07, x + 0.07, -0.2, 1.15, z - 0.07, z + 0.07, '#75644d'); m.box(-L / 2, L / 2, 1.02, 1.14, z - 0.05, z + 0.05, '#83725a', 2, true); m.box(-L / 2, L / 2, 0.52, 0.62, z - 0.04, z + 0.04, '#83725a', 2, true); } return m.build(); }
  const pw = b.span / n, half = pw * 0.41, top = (x) => { const k = Math.round((x + b.span / 2) / pw - 0.5); if (k < 0 || k >= n) return null; const c = (k + 0.5) * pw - b.span / 2, u = (x - c) / half; if (Math.abs(u) >= 0.999) return null; const s = Math.max(0.7, -foot - 1.6 - 0.45), h = b.kind === 'dam' ? s * 0.55 : s; return foot + 1.4 + (h + 0.2) * Math.sqrt(1 - u * u); };
  const X = []; for (let i = 0; i <= N * n * 2; i++) X.push(-L / 2 + (L * i) / (N * n * 2));
  for (let i = 0; i < X.length - 1; i++) { const a = X[i], c = X[i + 1], t0 = top((a + c) / 2) === null ? null : [top(a) ?? foot, top(c) ?? foot], y0 = t0 ? t0[0] : foot, y1 = t0 ? t0[1] : foot, P = 0.95; m.quad([a, y0, w], [c, y1, w], [c, deck(c) + P, w], [a, deck(a) + P, w], col); m.quad([c, y1, -w], [a, y0, -w], [a, deck(a) + P, -w], [c, deck(c) + P, -w], col); if (t0) m.quad([a, y0, -w], [c, y1, -w], [c, y1, w], [a, y0, w], '#6d5b4a');
    m.quad([a, deck(a) + 0.02, w - 0.35], [c, deck(c) + 0.02, w - 0.35], [c, deck(c) + 0.02, -w + 0.35], [a, deck(a) + 0.02, -w + 0.35], '#a89a7e'); for (const s of [1, -1]) { const z0 = s * w, z1 = s * (w - 0.35), A = [a, deck(a) + P, z0], B = [c, deck(c) + P, z0], C = [c, deck(c) + P, z1], D = [a, deck(a) + P, z1]; s > 0 ? m.quad(A, B, C, D, '#c1b79f') : m.quad(D, C, B, A, '#c1b79f'); const E = [a, deck(a), z1], G = [c, deck(c), z1]; s > 0 ? m.quad(G, E, D, C, col) : m.quad(E, G, C, D, col); } }
  return m.build();
}

// The East India Dock gate: three arches, giant pilasters, a tall attic and a domed bell turret. Same measures as in the 1900 world.
export function dockGate() {
  const m = new Mesh(), P = '#c9c1ab', C = '#b0a894', w = 9, d = 3.75, cor = 10.2, att = 14.2, ways = [[-6.4, 1.35, 3.4], [0, 2.3, 5.2], [6.4, 1.35, 3.4]], e = [-w, ...ways.flatMap(([c, r]) => [c - r, c + r]), w];
  const two = (a, b, c, q, col) => { m.quad(a, b, c, q, col); m.quad(q, c, b, a, col); };
  for (let k = 0; k < e.length; k += 2) m.box(e[k], e[k + 1], -0.8, cor, -d, d, P);
  for (const [c, r, y] of ways) for (let k = 0; k < 10; k++) { const p = (i) => [c - r * Math.cos((i * Math.PI) / 10), y + r * Math.sin((i * Math.PI) / 10)], [a0, h0] = p(k), [a1, h1] = p(k + 1); two([a0, h0, -d], [a1, h1, -d], [a1, h1, d], [a0, h0, d], C); for (const z of [-d, d]) two([a0, h0, z], [a1, h1, z], [a1, cor, z], [a0, cor, z], P); }
  for (const f of [-1, 1]) for (const a of [-w + 0.6, -4.35, -3.1, 3.1, 4.35, w - 0.6]) m.box(a - 0.42, a + 0.42, -0.4, cor - 0.5, f > 0 ? d : -d - 0.35, f > 0 ? d + 0.35 : -d, P);
  m.box(-w - 0.5, w + 0.5, cor - 0.5, cor, -d - 0.6, d + 0.6, C); m.box(-w + 0.4, w - 0.4, cor, att - 1.6, -d + 0.3, d - 0.3, P); m.box(-4.6, 4.6, att - 1.6, att, -d + 0.3, d - 0.3, P); m.box(-4.9, 4.9, att, att + 0.35, -d, d, C);
  const drum = (r0, y0, r1, y1, col) => { const a = oct(r0, y0), b = oct(r1, y1); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; m.quad(a[j], a[i], b[i], b[j], col); } };
  drum(1.8, att + 0.3, 1.8, att + 2.3, P); drum(1.2, att + 2.3, 1.2, att + 4, '#3b3a38'); for (const [x, , z] of oct(1.5, 0)) m.box(x - 0.13, x + 0.13, att + 2.3, att + 4, z - 0.13, z + 0.13, P);
  let l = [1.85, att + 4]; for (let k = 1; k <= 4; k++) { const a = (k / 4) * 1.54, n = [1.85 * Math.cos(a), att + 4 + 1.7 * Math.sin(a)]; drum(...l, ...n, '#7d8283'); l = n; }
  return m.build();
}
// Brick dock wall with a buttress every few yards; pts = [x, z, ground]
export function dockWall({ h, pts }) {
  const m = new Mesh(), low = h < 3, B = low ? '#6f6250' : '#94826a', C = low ? B : '#aaa18e';
  for (let i = 1; i < pts.length; i++) {
    const [ax, az, ay] = pts[i - 1], [bx, bz, by] = pts[i], n = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(n / 9)), u = [(bx - ax) / n, (bz - az) / n];
    for (let j = 0; j < k; j++) {
      const bar = (s0, s1, y0, y1, w, col) => { const q = (s, o) => [ax + u[0] * s - u[1] * o, az + u[1] * s + u[0] * o], Y = (s) => ay + ((by - ay) * s) / n, V = (s, o, y) => { const [x, z] = q(s, o); return [x, Y(s) + y, z]; }; for (const f of [1, -1]) { const c = [V(s0, w * f, y0), V(s1, w * f, y0), V(s1, w * f, y1), V(s0, w * f, y1)]; m.quad(...(f > 0 ? c : c.reverse()), col); } m.quad(V(s0, w, y1), V(s1, w, y1), V(s1, -w, y1), V(s0, -w, y1), col); m.quad(V(s1, w, y0), V(s1, -w, y0), V(s1, -w, y1), V(s1, w, y1), col); m.quad(V(s0, -w, y0), V(s0, w, y0), V(s0, w, y1), V(s0, -w, y1), col); };
      const s0 = (n * j) / k, s1 = (n * (j + 1)) / k; bar(s0, s1, -0.8, h, low ? 0.06 : 0.3, B); if (low) { bar(s0, s0 + 0.18, -0.8, h + 0.1, 0.1, B); continue; } bar(s0, s1, h, h + 0.18, 0.4, C); bar((s0 + s1) / 2 - 0.4, (s0 + s1) / 2 + 0.4, -0.8, h * 0.8, 0.65, B);
    }
  }
  return m.build();
}
// ---- tide mills: the parts that move with the water. Wheels, gates and gearing are a guess at the common form of the time
// a wheel about local x, of radius r and width w, with boards that meet the water
export function millWheel(r, w) {
  const m = new Mesh(), n = 18, P = (q, a, x) => [x, q * Math.sin(a), q * Math.cos(a)], WOOD = '#6a5641', DARK = '#4a3b2d', two = (a, b, c, d, col) => { m.quad(a, b, c, d, col); m.quad(d, c, b, a, col); };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI;
    for (const x of [-w / 2, w / 2]) { two(P(r - 0.62, a, x), P(r - 0.62, b, x), P(r - 0.2, b, x), P(r - 0.2, a, x), i % 2 ? WOOD : '#735e47'); const y = x * 0.88; m.quad(P(r - 0.2, a, x), P(r - 0.2, b, x), P(r - 0.2, b, y), P(r - 0.2, a, y), DARK); m.quad(P(r - 0.2, a, y), P(r - 0.2, b, y), P(r - 0.2, b, x), P(r - 0.2, a, x), DARK); }
    two(P(r - 0.85, a, -w / 2), P(r - 0.85, a, w / 2), P(r, a, w / 2), P(r, a, -w / 2), i % 3 ? '#8a7356' : '#7c6549');
    if (i % 3 === 0) for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) strut(m, P(0, a, x), P(r - 0.3, a, x), 0.2, WOOD);
  }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI, b = ((i + 1) / 8) * 2 * Math.PI; m.quad(P(0.3, a, -w / 2 - 1.3), P(0.3, b, -w / 2 - 1.3), P(0.3, b, w / 2 + 1.3), P(0.3, a, w / 2 + 1.3), '#54452f'); m.quad(P(0.3, a, w / 2 + 1.3), P(0.3, b, w / 2 + 1.3), P(0.3, b, -w / 2 - 1.3), P(0.3, a, -w / 2 - 1.3), '#54452f'); }
  return m.build();
}
// a toothed gear about local x (turn it upright for a level one)
export function gear(r, teeth, col = '#5d4b36') {
  const m = new Mesh(), P = (q, a, x) => [x, q * Math.sin(a), q * Math.cos(a)], n = 24, t = 0.13; for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI; for (const x of [-t, t]) { m.quad(P(r - 0.3, a, x), P(r - 0.3, b, x), P(r, b, x), P(r, a, x), col); m.quad(P(r, a, x), P(r, b, x), P(r - 0.3, b, x), P(r - 0.3, a, x), col); } m.quad(P(r, a, -t), P(r, b, -t), P(r, b, t), P(r, a, t), col); m.quad(P(r, a, t), P(r, b, t), P(r, b, -t), P(r, a, -t), col); }
  for (let i = 0; i < teeth; i++) { const a = (i / teeth) * 2 * Math.PI; strut(m, P(r - 0.02, a, 0), P(r + 0.14, a, 0), 0.1, '#b49a6c'); } for (let i = 0; i < 4; i++) strut(m, P(0, (i * Math.PI) / 4, 0), P(r - 0.2, (i * Math.PI) / 4, 0), 0.18, col), strut(m, P(0, (i * Math.PI) / 4 + Math.PI, 0), P(r - 0.2, (i * Math.PI) / 4 + Math.PI, 0), 0.18, col); return m.build();
}
export function shaft(h, d) { const m = new Mesh(); strut(m, [0, 0, 0], [0, h, 0], d, '#6b5842'); return m.build(); }
export function gate(w, h) { const m = new Mesh(), n = Math.round(w / 0.4); for (let i = 0; i < n; i++) m.box(-w / 2 + (i * w) / n, -w / 2 + ((i + 0.94) * w) / n, 0, h, -0.07, 0.07, i % 2 ? '#7d6a50' : '#8a765a', 2, true); for (const y of [h * 0.25, h * 0.75]) m.box(-w / 2, w / 2, y, y + 0.16, 0.07, 0.16, '#5b4a37', 2, true); strut(m, [0, h, 0], [0, h + 1.6, 0], 0.14, '#5b4a37'); return m.build(); }
// broken water below a wheel, from the wheel outwards
export function foam(w, l) { const g = new THREE.PlaneGeometry(w, l, 1, 6); g.rotateX(-Math.PI / 2); g.translate(0, 0, l / 2); return g; }
// the dam: boards on piles from bank to bank with a footway along the top, open where the race passes. In world metres; race(x, z) is true inside the race
export function millDam(pts, race) {
  const m = new Mesh(); for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.1)), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [-u[1], u[0]];
    for (let k = 0; k < n; k++) {
      const p = [a[0] + (u[0] * L * k) / n, a[1] + (u[1] * L * k) / n], q = [a[0] + (u[0] * L * (k + 1)) / n, a[1] + (u[1] * L * (k + 1)) / n], c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], at = (o, s, y) => [o[0] + v[0] * s, y, o[1] + v[1] * s], col = k % 2 ? '#75634b' : '#6c5b45';
      for (const y of [1.98]) { m.quad(at(p, -0.7, y), at(p, 0.7, y), at(q, 0.7, y), at(q, -0.7, y), '#8f7c60'); m.quad(at(q, -0.7, y), at(q, 0.7, y), at(p, 0.7, y), at(p, -0.7, y), '#8f7c60'); for (const s of [-0.7, 0.7]) { m.quad(at(p, s, y - 0.18), at(q, s, y - 0.18), at(q, s, y), at(p, s, y), '#5f4f3b'); m.quad(at(q, s, y - 0.18), at(p, s, y - 0.18), at(p, s, y), at(q, s, y), '#5f4f3b'); } }
      if (k % 2 === 0) strut(m, at(p, 0.6, 1.9), at(p, 0.6, 3), 0.1, '#6b5a46'); m.quad(at(p, 0.6, 2.9), at(q, 0.6, 2.9), at(q, 0.6, 3), at(p, 0.6, 3), '#7f6d54'); m.quad(at(q, 0.6, 2.9), at(p, 0.6, 2.9), at(p, 0.6, 3), at(q, 0.6, 3), '#7f6d54');
      if (race(...c)) continue; m.quad(at(p, 0.2, -4), at(q, 0.2, -4), at(q, 0.2, 1.8), at(p, 0.2, 1.8), col); m.quad(at(q, 0.2, -4), at(p, 0.2, -4), at(p, 0.2, 1.8), at(q, 0.2, 1.8), col); if (k % 2 === 0) for (const s of [0.42, -0.1]) strut(m, at(p, s, -4), at(p, s, 1.85), 0.28, '#57482f');
    }
  } return m.build();
}
// the stonework about an outside wheel: a wall on the river side of the race, and the frame of its gate
export function raceWalls() { const m = new Mesh(), C = '#978a72'; m.box(-14, -13.2, -4, 1.75, -9, -2.6, C, 1); m.box(-14.1, -13.1, 1.75, 1.95, -9, -2.6, '#aca189', 2); m.box(-14, -13.2, -4, 0.1, -2.6, 7, C, 1); m.box(-14.1, -13.1, 0.1, 0.3, -2.6, 7, '#aca189', 2); m.box(-13.95, -13.25, 0.3, 1.1, -0.1, 0.9, C, 1); // low beside the wheel, with a pier for its axle
  for (const x of [-13.1, -10.15]) m.box(x - 0.12, x + 0.12, -2.5, 4, -4.15, -3.85, '#5b4a37', 2); m.box(-13.3, -9.95, 3.9, 4.15, -4.2, -3.8, '#5b4a37', 2, true); return m.build(); }
// The House Mill with the building lifted off: four races between stone piers, from the pond (-z) to the tail (+z). y is above the scene's zero, not the lane
export const RACES = [[-9.2, 3.2], [-3, 2.5], [3, 2.5], [9, 2.5]];
export function millPit() {
  const m = new Mesh(), S = '#a2947a', T = '#b8ac92'; let x = -13.1; const pier = (a, b, y) => { m.box(a, b, -4, y - 0.18, -8.5, 16.3, S, 1); m.box(a - 0.05, b + 0.05, y - 0.18, y, -8.5, 16.3, T, 2); };
  for (const [c, w] of RACES) { pier(x, c - w / 2, x < -13 ? 2.75 : 1.75); x = c + w / 2; m.box(c - w / 2, c + w / 2, -4, -2.35, -8.5, 16.3, '#6f6450', 2); for (const s of [-1, 1]) m.box(c + (s * w) / 2 - 0.14, c + (s * w) / 2 + 0.14, -2.4, 4.4, -3.2, -2.8, '#5b4a37', 2); m.box(c - w / 2 - 0.2, c + w / 2 + 0.2, 4.3, 4.6, -3.25, -2.75, '#5b4a37', 2, true); } pier(x, 13.1, 2.75);
  m.box(13.1, 22.6, -4, 2.62, 15.7, 16.5, S, 1); m.box(13.05, 22.7, 2.62, 2.8, 15.6, 16.6, T, 2); m.box(-14, -13.1, -4, 2.62, 15.7, 16.5, S, 1); // the river wall, which comes off with the building
  return m.build();
}
