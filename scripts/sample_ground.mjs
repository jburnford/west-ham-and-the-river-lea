// Ground heights read from the published landscape, on a square grid, for scripts that lay things out on it.
// node scripts/sample_ground.mjs <x from> <x to> <z from> <z to> <spacing> <below>  -> float32 pairs on stdout, row by row:
// the highest surface at or below the height `below`, and the highest of all. -9 where there is none.
import { readFileSync, writeSync } from 'node:fs';
import { createSolidWorld, surfaceAt } from '../docs/world/walk.js';

const dir = new URL('../docs/world/data/', import.meta.url),
  world = JSON.parse(readFileSync(new URL('world.json', dir))),
  solid = createSolidWorld({
    world,
    fetchTile: async (t) => {
      const b = readFileSync(new URL(t.file, dir));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
    },
  }),
  [x0, x1, z0, z1, step, below] = process.argv.slice(2).map(Number),
  wide = Math.round((x1 - x0) / step),
  deep = Math.round((z1 - z0) / step),
  out = new Float32Array(wide * deep * 2).fill(-9),
  block = Math.round(40 / step);
for (let j = 0; j < deep; j += block)
  for (let i = 0; i < wide; i += block) {
    const w = await solid.enter(x0 + (i + block / 2) * step, z0 + (j + block / 2) * step);
    for (let b = j; b < Math.min(deep, j + block); b++)
      for (let a = i; a < Math.min(wide, i + block); a++) {
        const [x, z] = [x0 + a * step + 0.01, z0 + b * step + 0.01],
          at = 2 * (b * wide + a);
        out[at] = surfaceAt(w, x, z, below).floor ?? -9;
        out[at + 1] = surfaceAt(w, x, z).floor ?? -9;
      }
  }
const bytes = Buffer.from(out.buffer);
for (let at = 0; at < bytes.length;) at += writeSync(1, bytes, at);
