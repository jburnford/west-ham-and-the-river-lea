// The Northern Outfall Sewer corrected to the plan of 1893, its deck, and the walkway along its top.
// Data and evidence: scripts/build_sewer_works.py.
import { plainMesh } from './south-transport.js';
import { roadMaterial } from './infrastructure.js';

export const loadSewerWorks = (load) => load('./data/sewer-works.json');

export function applySewerWorks(data) {
  const w = data.sewerWorks;
  if (!w || !data.boroughRailways) return;
  const drop = new Set(w.drop),
    ends = new Set(w.dropEnds),
    sewer = data.neighbourhood.sewer;
  data.infrastructure.sewerBanks = [...data.infrastructure.sewerBanks.filter((_, i) => !drop.has(i)), ...w.add];
  sewer.bankEnds = [...sewer.bankEnds.filter((_, i) => !ends.has(i)), ...w.ends];
}

// Points along the sewer: chainage, the point, the height of the top, and the way across, lengthened at bends so that
// strips drawn between neighbours meet without a gap.
function stations(route, cover, step) {
  const out = [];
  let from = 0;
  const across = (a, b) => {
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [-(b[1] - a[1]) / n, (b[0] - a[0]) / n];
  };
  for (let i = 1; i < route.length; i++) {
    const [a, b] = [route[i - 1], route[i]],
      length = Math.hypot(b[0] - a[0], b[1] - a[1]),
      here = across(a, b),
      parts = Math.ceil(length / step);
    for (let j = i === 1 ? 0 : 1; j <= parts; j++) {
      const t = j / parts,
        p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      let n = here;
      const other =
        j === parts && i + 1 < route.length
          ? across(b, route[i + 1])
          : j === 0 && i > 1
            ? across(route[i - 2], a)
            : null;
      if (other) {
        const m = [here[0] + other[0], here[1] + other[1]],
          k = 2 / (m[0] * m[0] + m[1] * m[1]);
        n = [m[0] * k, m[1] * k];
      }
      out.push({ s: from + length * t, p, y: cover(...p), n });
    }
    from += length;
  }
  return out;
}

// A bar of any width and depth along the stations: top, bottom, sides and ends.
function bar(out, rows, left, right, low, high) {
  const at = (r, o, h) => [r.p[0] + r.n[0] * o, r.y + h, r.p[1] + r.n[1] * o],
    quad = (a, b, c, d) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 1; i < rows.length; i++) {
    const [a, b] = [rows[i - 1], rows[i]];
    quad(at(a, left, high), at(a, right, high), at(b, right, high), at(b, left, high));
    quad(at(a, left, low), at(b, left, low), at(b, right, low), at(a, right, low));
    quad(at(a, left, low), at(a, left, high), at(b, left, high), at(b, left, low));
    quad(at(a, right, low), at(b, right, low), at(b, right, high), at(a, right, high));
  }
  for (const [r, turn] of [
    [rows[0], false],
    [rows.at(-1), true],
  ]) {
    const q = [at(r, left, low), at(r, right, low), at(r, right, high), at(r, left, high)];
    quad(...(turn ? q.reverse() : q));
  }
}

export function sewerWorks({ THREE, scene, data, sewer, cover, level, materials: m }) {
  const mesh = plainMesh(THREE, scene),
    rows = stations(sewer.route, cover, 3),
    lists = { deck: [], iron: [], brick: [], walk: [], timber: [] };
  // The slab over water, railway and streets, hidden elsewhere under the turf.
  const east = rows.findIndex((r) => r.p[0] > 1100),
    half = sewer.crestWidth / 2;
  bar(lists.deck, rows.slice(0, east + 1), -half, half, -0.5, -0.02);
  bar(lists.deck, rows.slice(east), -4.2, 4.2, -0.5, -0.02);
  if (data) {
    const between = (a, b) => {
      const at = (s) => {
        const i = Math.max(
            1,
            rows.findIndex((r) => r.s >= s)
          ),
          [p, q] = [rows[i - 1], rows[i]],
          t = (s - p.s) / (q.s - p.s),
          mix = (u, v) => u + (v - u) * t;
        return { s, p: p.p.map((v, k) => mix(v, q.p[k])), y: mix(p.y, q.y), n: p.n.map((v, k) => mix(v, q.n[k])) };
      };
      return [at(a), ...rows.filter((r) => r.s > a + 0.05 && r.s < b - 0.05), at(b)];
    };
    const { bridge, walk } = data,
      // Girders under the slab, as deep as leaves the clearance over road and railway.
      span = between(bridge.from - 4, bridge.to + 5),
      depth = Math.min(...span.map((r) => r.y)) - bridge.clearance;
    for (const o of [-half + 0.25, half - 0.25]) {
      bar(lists.iron, span, o - 0.06, o + 0.06, -depth, -0.4);
      for (const h of [-depth, -0.62]) bar(lists.iron, span, o - 0.2, o + 0.2, h, h + 0.1);
      for (let s = bridge.from; s < bridge.to; s += 2)
        bar(lists.iron, between(s, s + 0.1), o - 0.16, o + 0.16, -depth, -0.5);
    }
    bar(lists.iron, span, -half + 0.3, half - 0.3, -depth + 0.25, -depth + 0.4);
    for (const s of bridge.piers) {
      const pier = between(s - 0.75, s + 0.75),
        foot = Math.min(
          ...[-half, 0, half].map((o) => level(pier[0].p[0] + pier[0].n[0] * o, pier[0].p[1] + pier[0].n[1] * o))
        );
      bar(lists.brick, pier, -half, half, foot - 0.8 - pier[0].y, -depth);
    }
    // The walkway: gravel laid on the turf, slightly rounded, with seats beside it by turns.
    const path = between(walk.from, walk.to),
      w = walk.width / 2;
    bar(lists.walk, path, -w, 0, -0.1, 0.06);
    bar(lists.walk, path, 0, w, -0.1, 0.06);
    let k = 0;
    for (let s = walk.from + 30; s < walk.to - 10; s += walk.seatEvery, k++) {
      const side = k % 2 ? 1 : -1,
        seat = between(s, s + 1.9),
        slat = (from, to, low, high) =>
          bar(lists.timber, seat, ...[side * (w + from), side * (w + to)].sort((a, b) => a - b), low, high);
      for (const o of [0.45, 0.6, 0.75]) slat(o, o + 0.12, 0.44, 0.48);
      for (const h of [0.6, 0.76]) slat(0.92, 0.96, h, h + 0.11);
      for (const at of [s + 0.2, s + 1.65])
        for (const [from, to, low, high] of [
          [0.45, 0.5, 0, 0.44],
          [0.9, 0.95, 0, 0.9],
          [0.45, 0.95, 0.39, 0.44],
        ])
          bar(
            lists.iron,
            between(at, at + 0.05),
            ...[side * (w + from), side * (w + to)].sort((a, b) => a - b),
            low,
            high
          );
    }
  }
  const gravel = roadMaterial(THREE, m, 'macadam');
  gravel.color.set('#b3a78f');
  const timber = m.wood.clone();
  timber.color.set('#6b5a45');
  for (const [kind, material] of Object.entries({ deck: m.stone, iron: m.iron, brick: m.brick, walk: gravel, timber }))
    if (lists[kind].length) mesh(new Float32Array(lists[kind]), material, `Outfall sewer — ${kind}`);
  return { bridge: data?.bridge, walk: data?.walk };
}
