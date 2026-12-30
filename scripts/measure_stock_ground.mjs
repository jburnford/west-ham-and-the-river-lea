// The height of the finished world's ground under each stack in docs/goods/knight/stock.json, written to
// scripts/knight_stock_ground.json for build_knight_stock.py:  node scripts/measure_stock_ground.mjs WORLD_DATA_FOLDER
import { readFileSync, writeFileSync } from 'node:fs';
import { createSolidWorld, surfaceAt } from '../docs/world/walk.js';

const folder = process.argv[2],
  world = JSON.parse(readFileSync(`${folder}/world.json`, 'utf8')),
  stock = JSON.parse(readFileSync(new URL('../docs/goods/knight/stock.json', import.meta.url), 'utf8')),
  solid = createSolidWorld({
    world,
    fetchTile: async (t) => {
      const b = readFileSync(`${folder}/${t.file}`);
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    },
  });
const ground = {},
  [c, s] = stock.turn;
for (const item of [...stock.stacks, ...stock.heaps]) {
  const kind = stock.kinds[item.kind];
  let a = item.size ? item.size[0] / 2 : (item.across * kind.diameter) / 2,
    b = item.size ? item.size[2] / 2 : (item.deep * kind.length) / 2;
  if (item.points === 'x') [a, b] = [b, a];
  const heights = [],
    clash = [];
  const w = await solid.enter(...item.at);
  for (let i = -1; i <= 1; i += 0.25)
    for (let j = -1; j <= 1; j += 0.25) {
      const at = [item.at[0] + c * i * a - s * j * b, item.at[1] + s * i * a + c * j * b],
        { floor, land } = surfaceAt(w, ...at, 40);
      if (floor === null || floor - (land ?? floor) > 1.2) clash.push([i, j, +(floor - land).toFixed(1)]);
      heights.push(land ?? floor);
    }
  heights.sort((x, y) => x - y);
  ground[item.id] = +heights[0].toFixed(2);
  console.log(
    item.id,
    'ground',
    heights[0].toFixed(2),
    'to',
    heights.at(-1).toFixed(2),
    clash.length ? `under something: ${JSON.stringify(clash.slice(0, 6))} (${clash.length} of 81)` : ''
  );
}
writeFileSync(new URL('./knight_stock_ground.json', import.meta.url), JSON.stringify(ground, null, 1) + '\n');
