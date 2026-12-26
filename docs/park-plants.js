// Trees, evergreens and bushes for parks and cemeteries, drawn as sprays of leaves.
// rows: x, z, ground, height, radius, kind (0 broad-leaved, 1 fir, 2 bush). The seed fixes every leaf.
import { createRandom } from './lib/prng.js';
import { foliage } from './mapped-trees.js';

export function plantTrees({ THREE, scene, bar, name, rows, seed, lite }) {
  const rnd = createRandom(seed),
    { leaves, bark } = foliage(THREE, rnd);
  const fir = leaves[0].clone(),
    bush = leaves[1].clone();
  fir.color.set('#465841');
  bush.color.set('#5d7047');
  for (const material of [fir, bush]) material.userData.preserveUV = true;
  const palette = [...leaves, fir, bush],
    soup = palette.map(() => ({ position: [], uv: [] }));
  const spray = (k, c, half) => {
    const spin = rnd() * Math.PI,
      lean = (rnd() - 0.5) * 2,
      u = [Math.cos(spin) * half, 0, Math.sin(spin) * half],
      w = [-Math.sin(spin) * Math.sin(lean) * half, Math.cos(lean) * half, Math.cos(spin) * Math.sin(lean) * half],
      p = (a, b) => c.map((q, i) => q + u[i] * a + w[i] * b);
    soup[k].position.push(...p(-1, -1), ...p(1, -1), ...p(1, 1), ...p(-1, -1), ...p(1, 1), ...p(-1, 1));
    soup[k].uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };
  for (let n = 0; n < rows.length / 6; n++) {
    const [x, z, y, h, r, kind] = rows.subarray(n * 6, n * 6 + 6);
    if (kind !== 2) bar(bark, [x, y - 0.3, z], [x + (rnd() - 0.5) * 0.4, y + h * 0.62, z], (kind ? 0.012 : 0.016) * h);
    const count = kind === 2 ? (lite ? 7 : 16) : Math.round((lite ? 30 : 74) * Math.min(1.3, h / 10));
    for (let j = 0; j < count; j++) {
      const a = rnd() * Math.PI * 2;
      let ring, up, k;
      if (kind === 1) {
        // A cone: wide low down, thin at the top.
        const t = 1 - Math.sqrt(rnd());
        ring = r * (1 - t) * Math.sqrt(rnd());
        up = h * (0.14 + 0.86 * t);
        k = 4;
      } else {
        const v = rnd() * 2 - 1,
          q = Math.cbrt(rnd());
        ring = Math.sqrt(1 - v * v) * r * q * (1 + 0.14 * Math.sin(a * 5 + n));
        up = kind === 2 ? h * (0.5 + 0.42 * v * q) : h * (0.66 + 0.33 * v * q);
        k = kind === 2 ? 5 : (n + (j % 2)) % 4;
      }
      const size = kind === 2 ? 0.55 : 0.5 + 0.042 * h;
      spray(
        k,
        [x + Math.cos(a) * ring, y + up, z + Math.sin(a) * ring],
        (lite ? 1.5 : 1) * size * (0.8 + rnd() * 0.45)
      );
    }
  }
  soup.forEach(({ position, uv }, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const o = new THREE.Mesh(g, palette[i]);
    o.name = `${name} — trees and bushes ${i}`;
    scene.add(o);
  });
}
