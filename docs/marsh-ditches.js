// The marsh ditches: banks and bed cut into the ground, with still water in them. They do not rise with the tide.
// Data: docs/data/marsh-ditches.json from scripts/build_marsh_ditches.py; read from the plan of 1893-96.
import { yardKit } from './yard-layer.js';

export async function loadMarshDitches(load, layer) {
  const buffer = async (file, Type) => new Type(await load(`./data/${file}`, 'buffer'));
  const { water } = layer;
  [water.positions, water.indices] = await Promise.all([
    buffer(water.positionFile, Float32Array),
    buffer(water.indexFile, Uint32Array),
  ]);
  return layer;
}

export function marshDitches({ THREE, scene, data, materials: m }) {
  if (!data) return null;
  const name = 'Marsh ditches',
    { land } = yardKit({ THREE, scene, materials: m, data, name }),
    { bank, bed } = data.surfaces,
    { thames, system } = data.groundCuts;
  land(bank.positions, bank.indices, m.land, `${name} — banks`, null);
  // The bed is hidden under the water; as mud it showed as dark dots where the far ground is simplified.
  land(bed.positions, bed.indices, m.land, `${name} — beds`, null);
  if (thames.edges.length) land(thames.edges, null, m.land, `${name} — ground beside them`, null);
  if (system.edges.length) land(system.edges, null, m.land, `${name} — ground beside them, by the creeks`, null);
  // Standing water, like the mapped drain beside the sewer; not the tidal reflection plane.
  const still = new THREE.MeshStandardMaterial({ color: 0x647d76, roughness: 0.32, metalness: 0.1 });
  land(data.water.positions, data.water.indices, still, `${name} — still water`);
  return { metres: data.metres };
}
