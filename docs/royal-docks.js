// The Royal Docks: water held above the marsh behind raised quays, with the mapped warehouses.
// A separate layer built by scripts/build_royal_docks.py. It is applied after the Thames, whose bank its locks cut.
import { retainTriangles } from './thames-barking.js';
import { factoryBuildings } from './factory-buildings.js';
import { millenniumMills } from './millennium-mills.js';
import { wharfCranes } from './wharf-cranes.js';
import { coalVessels } from './coal-vessels.js';

export async function loadRoyalDocks(load) {
  const data = await load('./data/royal-docks.json');
  const [positions, indices, sediment, background, thames] = await Promise.all(
    [
      data.positionFile,
      data.indexFile,
      data.sedimentFile,
      data.groundCuts.background.edgeFile,
      data.groundCuts.thames.edgeFile,
    ].map((f) => load(`./data/${f}`, 'buffer'))
  );
  data.positions = new Float32Array(positions);
  data.indices = new Uint32Array(indices);
  data.sediment = new Uint8Array(sediment);
  data.backgroundEdges = new Float32Array(background);
  data.thamesEdges = new Float32Array(thames);
  if (data.positions.length !== data.vertices * 3 || data.indices.length !== data.triangles * 3)
    throw Error('Royal Docks geometry dimensions differ');
  return data;
}

export function applyRoyalDocks(data, docks) {
  if (!data.mainLandscape || !data.thamesBarking) return;
  const { background, thames } = docks.groundCuts,
    grids = data.mainLandscape.grids;
  grids.groundMesh = retainTriangles(grids.groundMesh, background, 9, docks.backgroundEdges);
  data.thamesBarking.indices = retainTriangles(data.thamesBarking.indices, thames, 3);
  data.thamesBarking.regionalWaterGround = docks.regionalWaterGround;
  data.riverNetwork.baseGround = docks.replacementBaseGround;
  data.riverSystem.regionalGround = docks.replacementRegionalGround;
  data.royalDocks = docks;
}

export function royalDocks({ THREE, scene, data, coalTraffic, materials, box, cylinder, beam, lite }) {
  if (!data) return null;
  function land(positions, indices, name, sediment) {
    const geometry = new THREE.BufferGeometry(),
      count = positions.length / 3,
      uv = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) uv.set([positions[i * 3], positions[i * 3 + 2]], i * 2);
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('sediment', new THREE.BufferAttribute(sediment ?? new Uint8Array(count), 1, true));
    geometry.setAttribute('landCover', new THREE.BufferAttribute(new Uint8Array(count * 2), 2, true));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    // Always indexed: the page's batching keeps only plain attributes, and would lose which ground is mud.
    geometry.setIndex(new THREE.BufferAttribute(indices ?? Uint32Array.from({ length: count }, (_, i) => i), 1));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, materials.land);
    mesh.name = name;
    mesh.userData.keepIndexed = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  land(data.positions, data.indices, 'Royal Docks — raised quays', data.sediment);
  const shore = data.thamesEdges;
  land(
    shore,
    null,
    'Royal Docks — Thames bank beside the locks',
    Uint8Array.from({ length: shore.length / 3 }, (_, i) => (shore[i * 3 + 1] < 1.7 ? 255 : 0))
  );
  for (const rings of data.waterPolygons) {
    const shape = new THREE.Shape(rings[0].map(([x, z]) => new THREE.Vector2(x, -z)));
    for (const ring of rings.slice(1)) shape.holes.push(new THREE.Path(ring.map(([x, z]) => new THREE.Vector2(x, -z))));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), materials.water);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = data.waterLevel;
    mesh.name = 'Royal Docks — water held in the docks';
    scene.add(mesh);
  }
  // The channels outside the lock gates rise and fall with the Thames.
  const tidal = new THREE.Group();
  tidal.position.y = data.tideLow;
  tidal.name = 'Royal Docks — lock entrances';
  for (const [outer] of data.entrancePolygons) {
    const shape = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), materials.tidalWater);
    mesh.rotation.x = -Math.PI / 2;
    tidal.add(mesh);
  }
  scene.add(tidal);
  // Hard standing on the quays, just above the ground it covers.
  const setts = materials.plot.clone();
  setts.color.set('#9a9585');
  const paved = [];
  for (const [start, count] of data.paving)
    for (let i = start * 3; i < (start + count) * 3; i++) {
      const v = data.indices[i] * 3;
      paved.push(data.positions[v], data.positions[v + 1] + 0.1, data.positions[v + 2]);
    }
  const floor = new THREE.BufferGeometry();
  floor.setAttribute('position', new THREE.Float32BufferAttribute(paved, 3));
  floor.computeVertexNormals();
  const quay = new THREE.Mesh(floor, setts);
  quay.name = 'Royal Docks — paved quays';
  quay.receiveShadow = true;
  scene.add(quay);
  const masonry = materials.stone.clone();
  masonry.color.set('#77766b');
  masonry.side = THREE.DoubleSide;
  const face = [],
    uv = [];
  for (const wall of data.walls) {
    let along = 0;
    for (let i = 1; i < wall.length; i++) {
      const [ax, az, at] = wall[i - 1],
        [bx, bz, bt] = wall[i],
        next = along + Math.hypot(bx - ax, bz - az),
        y = data.wallFoot;
      face.push(ax, y, az, bx, y, bz, bx, bt, bz, ax, y, az, bx, bt, bz, ax, at, az);
      for (const [u, v] of [
        [along, y],
        [next, y],
        [next, bt],
        [along, y],
        [next, bt],
        [along, at],
      ])
        uv.push(u / 4, v / 4);
      along = next;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(face, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, masonry);
  mesh.name = 'Royal Docks — quay walls';
  mesh.receiveShadow = true;
  scene.add(mesh);
  // Dry docks: a stone floor well below the quay.
  const floorStone = materials.stone.clone();
  floorStone.color.set('#8a8779');
  floorStone.side = THREE.DoubleSide;
  const slab = (ring, y, material, name) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))));
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, material);
    m.position.y = y;
    m.name = name;
    m.receiveShadow = m.castShadow = true;
    scene.add(m);
  };
  for (const [outer] of data.dryDocks) slab(outer, data.dryDockFloor, floorStone, 'Royal Docks — dry dock floor');
  // Coal stages stand in the water on timber piles.
  const timber = materials.wood.clone();
  timber.color.set('#6d6251');
  const deck = data.estates[0].level;
  for (const ring of data.stages) {
    slab(ring, deck, timber, 'Coal stage');
    slab(ring, deck - 0.6, timber, 'Coal stage');
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, az] = ring[i],
        [bx, bz] = ring[i + 1],
        n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 4));
      beam(scene, [ax, deck - 0.3, az], [bx, deck - 0.3, bz], 0.32, timber);
      for (let k = 0; k < n; k++)
        cylinder(
          scene,
          ax + ((bx - ax) * k) / n,
          data.waterLevel - 0.8,
          az + ((bz - az) * k) / n,
          0.18,
          0.2,
          deck - data.waterLevel + 0.8,
          timber,
          6
        );
    }
  }
  for (const gate of data.gates)
    for (let i = 1; i < gate.length; i++) {
      const [ax, az] = gate[i - 1],
        [bx, bz] = gate[i],
        g = new THREE.Group();
      g.position.set((ax + bx) / 2, data.wallFoot, (az + bz) / 2);
      g.rotation.y = -Math.atan2(bz - az, bx - ax);
      scene.add(g);
      box(g, 0, 0, 0, Math.hypot(bx - ax, bz - az), deck - data.wallFoot - 0.3, 0.7, timber);
    }
  const { heaps, wagons, vessels } = data.coalDepot;
  const coal = materials.dark.clone();
  coal.color.set('#1d1d1c');
  coal.roughness = 1;
  for (const [x, z, radius, height] of heaps) cylinder(scene, x, deck, z, radius * 0.22, radius, height, coal, 11);
  for (const [x, z, heading] of wagons) {
    const g = new THREE.Group();
    g.position.set(x, deck + 0.2, z);
    g.rotation.y = (-heading * Math.PI) / 180;
    scene.add(g);
    box(g, 0, 0.75, 0, 4.9, 1.15, 2.2, timber);
    box(g, 0, 1.75, 0, 4.5, 0.32, 1.85, coal);
    for (const dx of [-1.45, 1.45]) box(g, dx, 0, 0, 0.92, 0.75, 1.6, materials.iron);
  }
  wharfCranes({
    THREE,
    scene,
    materials,
    data: { wharfCranes: { cranes: data.cranes, form: data.craneForm, deferred: [] } },
    level: (x, z) => data.cranes.find((c) => c.x === x && c.z === z).ground,
  });
  coalVessels({
    THREE,
    scene,
    materials,
    lite,
    tideLow: data.tideLow,
    waterLevel: () => data.waterLevel,
    spec: {
      ...coalTraffic,
      vessels,
      transfers: [],
      tows: [],
    },
  });
  const { ranges } = factoryBuildings({ THREE, scene, materials, data, box, cylinder, beam });
  millenniumMills({ THREE, scene, materials, mill: data.mill, buildings: data.buildings, cylinder });
  return { waterAreaM2: data.waterAreaM2, waterLevel: data.waterLevel, triangles: data.triangles, buildings: ranges };
}
