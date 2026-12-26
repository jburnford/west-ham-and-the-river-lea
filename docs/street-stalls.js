// Costers' barrows and stalls in Angel Lane and Victoria Dock Road.
// Data: docs/data/street-stalls.json from scripts/build_street_stalls.py. Sources: scenes/street-stalls/SOURCES.md.
import { createRandom } from './lib/prng.js';
import { yardKit } from './yard-layer.js';

// Fruit, greens, roots, crockery, and old clothes and tools.
const GOODS = [['#a5542f', '#b98a3c', '#8c3b2c'], ['#5f7a3c', '#7d9150', '#4c6433'], ['#8a6b47', '#a5814f', '#74593d'], ['#c9c4b4', '#9fb0b6', '#b9ad93'], ['#4d4a52', '#6e5a4a', '#39424c']]; // prettier-ignore

export function streetStalls({ THREE, scene, data, materials: m, lite }) {
  if (!data) return null;
  const name = 'Street stalls',
    { batch, quad, bar, frame, tint, plank, iron, timber } = yardKit({ THREE, scene, materials: m, data, name }),
    tri = (material, a, b, c) => batch.triangle(material, a, b, c),
    rnd = createRandom(1907),
    colours = GOODS.map((g) => g.map((c) => tint(m.wood, c))),
    paint = ['#5a3a2c', '#33473d', '#6b5a38'].map((c) => tint(m.wood, c)),
    canvas = ['#b3aa92', '#9f977f', '#a89a86'].map((c) => tint(m.wood, c)),
    basket = tint(m.wood, '#94784d');
  data.stalls.forEach(({ at: place, y, turn, goods, awning }, n) => {
    const at = frame(place, [Math.cos(turn), Math.sin(turn)], y),
      [L, W, H] = [1.15, 0.6, 0.82],
      body = paint[n % 3];
    // The barrow: a shallow tray on two wheels, legs and shafts at one end.
    at.block(plank, -L, L, H - 0.05, H, -W, W);
    for (const s of [-1, 1]) {
      at.block(body, -L, L, H, H + 0.2, s * W - 0.03, s * W + 0.03);
      at.block(body, s * L - 0.03, s * L + 0.03, H, H + 0.2, -W, W);
      bar(timber, at(L, H, s * 0.42), at(L + 0.85, H + 0.08, s * 0.36), 0.03);
      bar(timber, at(L - 0.12, 0, s * 0.45), at(L - 0.12, H, s * 0.45), 0.035);
      const rim = lite ? 6 : 12,
        p = (k, q) => at(-0.25 + Math.cos((k * 2 * Math.PI) / rim) * q, 0.46 + Math.sin((k * 2 * Math.PI) / rim) * q, s * (W + 0.12)); // prettier-ignore
      for (let k = 0; k < rim; k++) {
        bar(body, p(k, 0.45), p(k + 1, 0.45), 0.032);
        if (!lite && k % 2) bar(body, at(-0.25, 0.46, s * (W + 0.12)), p(k, 0.45), 0.018);
      }
    }
    bar(iron, at(-0.25, 0.46, -W - 0.14), at(-0.25, 0.46, W + 0.14), 0.03);
    // Goods in small heaps.
    const heaps = lite ? 3 : 8;
    for (let k = 0; k < heaps; k++) {
      const c = colours[goods][k % 3],
        [a, d] = lite ? [-0.7 + k * 0.7, 0] : [-0.84 + (k % 4) * 0.56, k < 4 ? -0.29 : 0.29],
        [q, w, h] = [lite ? 0.33 : 0.26, lite ? 0.5 : 0.25, 0.18 + rnd() * 0.16],
        ring = [[a - q, d - w], [a + q, d - w], [a + q, d + w], [a - q, d + w]].map(([u, v]) => at(u, H + 0.04, v)); // prettier-ignore
      ring.forEach((r, i) => tri(c, r, ring[(i + 1) % 4], at(a, H + 0.04 + h, d)));
    }
    if (awning) {
      // A canvas sheet on four poles, sagging a little to the front.
      for (const [a, d, h] of [[-L, -W, 2.25], [L, -W, 2.25], [-L, W, 1.95], [L, W, 1.95]]) bar(timber, at(a, H, d), at(a, h, d), 0.025); // prettier-ignore
      const c = canvas[n % 3];
      quad(c, at(-L - 0.15, 2.28, -W - 0.2), at(L + 0.15, 2.28, -W - 0.2), at(L + 0.15, 2.1, 0), at(-L - 0.15, 2.1, 0));
      quad(c, at(-L - 0.15, 2.1, 0), at(L + 0.15, 2.1, 0), at(L + 0.15, 1.94, W + 0.35), at(-L - 0.15, 1.94, W + 0.35));
      if (!lite) quad(c, at(-L - 0.15, 1.94, W + 0.35), at(L + 0.15, 1.94, W + 0.35), at(L + 0.15, 1.76, W + 0.35), at(-L - 0.15, 1.76, W + 0.35)); // prettier-ignore
    }
    if (n % 3 === 0 && !lite)
      // Empty baskets under or beside the barrow, as in the photograph of Bidder Street.
      for (let k = 0; k < 3; k++) {
        const c = [-L - 0.5 + (k % 2) * 0.1, k === 2 ? 0.36 : 0, k === 1 ? 0.35 : -0.2],
          p = (i, q, h) => at(c[0] + Math.cos((i * Math.PI) / 4) * q, c[1] + h, c[2] + Math.sin((i * Math.PI) / 4) * q);
        for (let i = 0; i < 8; i++)
          quad(basket, p(i, 0.18, 0), p(i + 1, 0.18, 0), p(i + 1, 0.26, 0.36), p(i, 0.26, 0.36));
      }
  });
  batch.build(THREE, scene, { name: `${name} — barrows` });
  return { stalls: data.stalls.length };
}
