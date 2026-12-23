// Map-traced display geometry. This extension uses the existing tide stage;
// it does not extend the local inundation solver or claim measured bathymetry.
export async function loadThamesBarking(load) {
  const data = await load('./data/thames-barking.json');
  const files = [
    data.positionFile,
    data.indexFile,
    data.sedimentFile,
    data.groundCuts.background.edgeFile,
    data.groundCuts.system.edgeFile,
  ];
  const buffers = await Promise.all(files.map((file) => load(`./data/${file}`, 'buffer')));
  data.positions = new Float32Array(buffers[0]);
  data.indices = new Uint32Array(buffers[1]);
  data.sediment = new Uint8Array(buffers[2]);
  data.backgroundEdges = new Float32Array(buffers[3]);
  data.systemEdges = new Float32Array(buffers[4]);
  if (
    data.positions.length !== data.vertices * 3 ||
    data.indices.length !== data.triangles * 3 ||
    data.sediment.length !== data.vertices ||
    data.backgroundEdges.length !== data.groundCuts.background.edgeVertices * 3 ||
    data.systemEdges.length !== data.groundCuts.system.edgeVertices * 3
  )
    throw Error('Thames geometry dimensions differ');
  return data;
}

export function retainTriangles(source, cut, stride, edges = new source.constructor()) {
  if (source.length !== cut.sourceTriangles * stride) throw Error('Ground cut topology differs');
  const kept = new source.constructor(source.length - cut.removedTriangles * stride + edges.length);
  let read = 0,
    write = 0;
  for (const [start, count] of cut.dropTriangleRanges) {
    const end = start * stride;
    kept.set(source.subarray(read, end), write);
    write += end - read;
    read = (start + count) * stride;
  }
  kept.set(source.subarray(read), write);
  kept.set(edges, kept.length - edges.length);
  return kept;
}

export function applyThamesBarking(data, thames) {
  // The clipped edge heights were built against the default historical ground.
  // Baseline comparison mode retains its original geometry throughout.
  if (!data.mainLandscape) return;
  data.mainLandscape.grids.groundMesh = retainTriangles(
    data.mainLandscape.grids.groundMesh,
    thames.groundCuts.background,
    9,
    thames.backgroundEdges
  );
  const system = data.riverSystem;
  system.indices = retainTriangles(system.indices, thames.groundCuts.system, 3);
  const removed = thames.groundCuts.system.removedTriangles * 3;
  system.bankSections.materialGroups = system.bankSections.materialGroups.map((g, i) =>
    i === 0 ? { ...g, count: g.count - removed } : { ...g, start: g.start - removed }
  );
  system.triangles = system.indices.length / 3;
  system.tidalWaterPolygons = thames.remainingSystemTidalPolygons;
  data.riverNetwork.baseGround = thames.replacementBaseGround;
  system.regionalGround = thames.replacementRegionalGround;
  data.thamesBarking = thames;
}

export function thamesBarking({ THREE, scene, data, materials }) {
  if (!data) return null;
  function land(positions, indices, sediment, name) {
    const geometry = new THREE.BufferGeometry();
    const count = positions.length / 3;
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('sediment', new THREE.BufferAttribute(sediment ?? new Uint8Array(count), 1, true));
    geometry.setAttribute('landCover', new THREE.BufferAttribute(new Uint8Array(count * 2), 2, true));
    const uv = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) uv.set([positions[i * 3], positions[i * 3 + 2]], i * 2);
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (indices) geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, materials.land);
    mesh.name = name;
    mesh.userData.keepIndexed = Boolean(indices);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  land(data.positions, data.indices, data.sediment, 'Thames to Barking — estimated bed, foreshore and banks');
  land(data.systemEdges, null, null, 'Thames — retained ground at the former river crop');
  const tidal = new THREE.Group();
  tidal.name = 'Thames to Barking — mapped tidal water';
  tidal.position.y = data.tideLow;
  for (const rings of data.tidalSheets) {
    const shape = new THREE.Shape(rings[0].map(([x, z]) => new THREE.Vector2(x, -z)));
    for (const ring of rings.slice(1)) shape.holes.push(new THREE.Path(ring.map(([x, z]) => new THREE.Vector2(x, -z))));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), materials.tidalWater);
    mesh.rotation.x = -Math.PI / 2;
    tidal.add(mesh);
  }
  scene.add(tidal);
  const masonry = materials.stone.clone();
  masonry.color.set('#77766b');
  masonry.side = THREE.DoubleSide;
  const facePositions = [];
  for (const quay of data.quays) {
    for (let i = 1; i < quay.route.length; i++) {
      const [ax, az] = quay.route[i - 1],
        [bx, bz] = quay.route[i];
      facePositions.push(
        ax,
        quay.toe,
        az,
        bx,
        quay.toe,
        bz,
        bx,
        quay.crest,
        bz,
        ax,
        quay.toe,
        az,
        bx,
        quay.crest,
        bz,
        ax,
        quay.crest,
        az
      );
    }
  }
  const faces = new THREE.BufferGeometry();
  faces.setAttribute('position', new THREE.Float32BufferAttribute(facePositions, 3));
  faces.computeVertexNormals();
  const quayMesh = new THREE.Mesh(faces, masonry);
  quayMesh.name = 'Silvertown and Woolwich — interpreted quay faces';
  quayMesh.receiveShadow = true;
  scene.add(quayMesh);
  return {
    epoch: data.epoch,
    sourceLayer: data.sourceLayer,
    bounds: data.bounds,
    waterAreaM2: data.waterAreaM2,
    foreshoreAreaM2: data.foreshoreAreaM2,
    triangles: data.triangles,
    oldMouthOverlapM2: data.oldMouthOverlapM2,
    openCuts: data.openCuts.length,
    quays: data.quays.length,
    sharedTide: true,
    floodDomainChanged: false,
    groundCuts: Object.fromEntries(Object.entries(data.groundCuts).map(([k, v]) => [k, v.removedTriangles])),
  };
}
