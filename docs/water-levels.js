// The water that the locks, flood gates and Abbey Mill held above the tide: a level for each stretch, and the canal
// walls and banks that hold it where the drawn ground is too low. Data: docs/data/water-levels.json from
// scripts/build_water_levels.py. What is known and what is estimated: scenes/lea-locks/SOURCES.md.
import { flatSurface } from './lib/geometry.js';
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

// The still water's level at a place.
export const stillLevel = (data, x, z) =>
  data.waterLevels?.pounds.find((p) => p.polygons.some(([ring]) => inside(ring, x, z)))?.level ??
  data.riverNetwork.waterLevel;

// Before the locks are dug: the Bow Back River above its lock is taken from the tide.
export function holdWater(data) {
  if (data.waterLevels) data.riverNetwork.tide.polygons = data.waterLevels.tidePolygons;
}

export function waterLevels({ THREE, scene, data, materials: m }) {
  if (!data) return null;
  const { quad, tint, land } = yardKit({ THREE, scene, materials: m, data, name: 'Canal banks' }),
    brick = tint(m.brick, '#6f5d50'),
    stone = tint(m.stone, '#a8a294'),
    earth = [];
  // Two triangles facing up.
  const slope = (a, b, c, d) => {
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
    earth.push(...(up ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat());
  };
  let metres = 0;
  for (const { level, polygons, banks } of data.pounds) {
    flatSurface(THREE, scene, polygons, m.water, level);
    for (const { crest, top, wall, rows } of banks)
      for (let i = 1; i < rows.length; i++) {
        const at = ([x, z, nx, nz], out, y) => [x + nx * out, y, z + nz * out],
          [a, b] = [rows[i - 1], rows[i]];
        metres += Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (wall) {
          quad(brick, at(a, 0, level - 1.6), at(b, 0, level - 1.6), at(b, 0, crest - 0.2), at(a, 0, crest - 0.2));
          quad(stone, at(a, -0.05, crest - 0.2), at(b, -0.05, crest - 0.2), at(b, -0.05, crest), at(a, -0.05, crest));
          quad(stone, at(a, -0.05, crest), at(b, -0.05, crest), at(b, 0.4, crest), at(a, 0.4, crest));
        }
        const from = wall ? 0.4 : 0;
        slope(at(a, from, crest), at(b, from, crest), at(b, top, crest), at(a, top, crest));
        slope(at(a, top, crest), at(b, top, crest), at(b, b[4], b[5]), at(a, a[4], a[5]));
      }
  }
  land(new Float32Array(earth), null, m.land, 'Canal banks — earth');
  return { pounds: data.pounds.length, bankMetres: Math.round(metres) };
}
