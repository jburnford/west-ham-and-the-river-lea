import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadThamesBarking, applyThamesBarking } from '../docs/thames-barking.js';
import { createGroundSampler } from '../docs/lib/ground-sampler.js';

const load = async (path, type) => {
  const bytes = await readFile(new URL(`../docs/${path}`, import.meta.url));
  return type === 'buffer'
    ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    : JSON.parse(bytes);
};
const floats = async (file) => new Float32Array(await load(`./data/${file}`, 'buffer'));
const main = await load('./data/main-landscape-1900.json');
const system = await load('./data/river-system-1900.json');
system.positions = await floats(system.positionFile);
const heights = await floats(main.files.system);
for (let i = 0; i < heights.length; i++) system.positions[i * 3 + 1] = heights[i];
system.indices = new Uint32Array(await load(`./data/${system.indexFile}`, 'buffer'));
const background = await floats(main.files.groundMesh);
const originalIndices = system.indices;
const thames = await loadThamesBarking(load);
const data = { mainLandscape: { grids: { groundMesh: background } }, riverSystem: system, riverNetwork: {} };
applyThamesBarking(data, thames);
assert.equal(system.indices.length, originalIndices.length - thames.groundCuts.system.removedTriangles * 3);
// The entire upstream prefix is preserved; clipping is confined to the new reach.
const upstream = (indices) => {
  const kept = [];
  for (let i = 0; i < indices.length; i += 3) {
    const tri = indices.subarray(i, i + 3);
    if (tri.every((v) => system.positions[v * 3 + 2] < 1800)) kept.push(...tri);
  }
  return new Uint32Array(kept);
};
assert.deepEqual(upstream(system.indices), upstream(originalIndices));
assert.deepEqual(data.mainLandscape.grids.groundMesh.subarray(0, 50000 * 9), background.subarray(0, 50000 * 9));
const sampler = createGroundSampler([
  { positions: data.mainLandscape.grids.groundMesh },
  { positions: system.positions, indices: system.indices },
  { positions: thames.systemEdges },
  { positions: thames.positions, indices: thames.indices },
]);
// Representative low-water channel points from five separate mapped reaches.
for (const point of [
  [720, 3186],
  [850, 3182],
  [1000, 3178],
  [950, 3415.316],
  [1750, 3763.278],
  [3750, 3690.172],
  [5750, 2793.103],
  [7750, 1813.044],
]) {
  const level = sampler.sample(...point);
  assert(level !== null && level < -2, `Flat ground covers the Thames at ${point}: ${level}`);
}
// Four independently chosen mapped mud-flat points must emerge at low water
// and submerge at high water in the existing tide's scene datum.
for (const point of [
  [1774.427, 3517.898],
  [3750, 3895.24],
  [5612.1, 2304.5], // between the mapped lines at Gallions; the point used before lies in the river on the plan
  [7557.261, 1590.622],
]) {
  const level = sampler.sample(...point);
  assert(level > -2 && level < 1.578, `Foreshore does not follow the tide at ${point}: ${level}`);
}
const baseline = { riverSystem: {} };
applyThamesBarking(baseline, thames);
assert.equal(baseline.thamesBarking, undefined);
console.log('Thames channel and foreshore heights, local ground cuts and upstream preservation passed.');
