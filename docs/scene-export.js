// Export the assembled scene as glTF, one layer at a time. Loaded only with
// ?export=1, where app.js also keeps the CPU copies of the vertex buffers that
// it would otherwise release after upload. Driven from scripts/export_gltf.py.
import { GLTFExporter } from './vendor/three/GLTFExporter.js';

export function installSceneExport({ THREE, scene, origin, revision, surfaces, data, views }) {
  const meshes = () => {
    const list = [];
    scene.traverse((object) => {
      if (object.isMesh && object.geometry?.getAttribute('position')) list.push(object);
    });
    return list;
  };
  const triangles = (mesh) => {
    const geometry = mesh.geometry,
      count = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
    const range = geometry.drawRange;
    return Math.floor(Math.min(count - range.start, range.count) / 3);
  };
  const layerOf = (mesh) => mesh.userData.layer || 'untagged';

  // Triangle and mesh counts per layer, largest first, so the caller can choose what to export.
  function layers() {
    const totals = new Map();
    for (const mesh of meshes()) {
      const name = layerOf(mesh);
      const entry = totals.get(name) || { layer: name, meshes: 0, triangles: 0 };
      entry.meshes++;
      entry.triangles += triangles(mesh);
      totals.set(name, entry);
    }
    return [...totals.values()].sort((a, b) => b.triangles - a.triangles);
  }

  // The exporter ignores drawRange, so a mesh that draws part of a shared indexed geometry
  // (the canal coping) gets an index slice; attributes stay shared.
  const exportGeometry = (geometry) => {
    const range = geometry.drawRange;
    if (range.count === Infinity || !geometry.index) return geometry;
    const sliced = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) sliced.setAttribute(name, attribute);
    sliced.setIndex(
      new THREE.BufferAttribute(geometry.index.array.subarray(range.start, range.start + range.count), 1)
    );
    return sliced;
  };

  // Binary glTF for one layer. Clones share the live geometries, so nothing is copied
  // until the exporter serialises; world transforms are baked into each clone.
  async function glb(layer) {
    const group = new THREE.Group();
    group.name = `West Ham c1900 — ${layer}`;
    group.userData = {
      layer,
      revision,
      origin,
      axes: 'x east, y up, z south; metres from the origin',
      note: 'Interpretive reconstruction. Evidence and limits are recorded in the repository notes.',
    };
    for (const mesh of meshes()) {
      if (layerOf(mesh) !== layer || !mesh.visible) continue;
      mesh.updateWorldMatrix(true, false);
      const clone = new THREE.Mesh(exportGeometry(mesh.geometry), mesh.material);
      clone.name = mesh.name || layer;
      clone.applyMatrix4(mesh.matrixWorld);
      group.add(clone);
    }
    const exporter = new GLTFExporter();
    return exporter.parseAsync(group, { binary: true, onlyVisible: true });
  }

  // page.evaluate cannot return hundreds of megabytes in one call, so the harness
  // prepares a layer, then pulls it in base64 slices.
  let pending = null;
  // Raw buffers and material records for scripts/bake_world.py, which cuts them into streamed tiles.
  // `post(name, blob)` hands each file to the bake script's own local server.
  async function dump(post) {
    const materials = new Map(),
      images = new Map(),
      records = [],
      points = [];
    const kinds = Object.entries(surfaces.textures).flatMap(([kind, pair]) => pair.map((t) => [t, kind]));
    const kindOf = new Map([
      ...kinds,
      [surfaces.materials.bed.map, 'sediment'],
      [surfaces.materials.bed.bumpMap, 'sediment'],
    ]);
    const imageOf = async (texture) => {
      if (!texture) return null;
      // Clones share their image: garden and wharf materials only change the repeat.
      const known = kindOf.get(texture) || kinds.find(([t]) => t.image === texture.image)?.[1];
      const settings = { repeat: texture.repeat.x, srgb: texture.colorSpace === THREE.SRGBColorSpace };
      if (known) return { ...settings, kind: known };
      if (!images.has(texture.image)) {
        const { image } = texture,
          canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        if (image.data)
          ctx.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
        else ctx.drawImage(image, 0, 0);
        // Named by content: the full and the light scene number their images differently, and copies are kept once.
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png')),
          digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())),
          name = `picture-${Array.from(digest.slice(0, 6), (v) => v.toString(16).padStart(2, '0')).join('')}.png`;
        images.set(image, name);
        await post(name, blob);
      }
      return { ...settings, file: images.get(texture.image), flipY: texture.flipY };
    };
    const materialId = async (material) => {
      if (!materials.has(material)) {
        const flags = {};
        for (const [key, value] of Object.entries(material.userData))
          if (['string', 'boolean', 'number'].includes(typeof value)) flags[key] = value;
        const record = {
          id: materials.size,
          shared: ['land', 'water', 'tidalWater'].find((key) => surfaces.materials[key] === material) || null,
          color: material.color.toArray(),
          roughness: material.roughness,
          metalness: material.metalness,
          side: material.side,
          alphaTest: material.alphaTest,
          vertexColors: material.vertexColors,
          polygonOffset: material.polygonOffset ? [material.polygonOffsetFactor, material.polygonOffsetUnits] : null,
          program: material.customProgramCacheKey() === 'railway-earth' ? 'railway-earth' : null,
          flags,
          bumpScale: material.bumpMap ? material.bumpScale : 0,
        };
        materials.set(material, record);
        record.map = await imageOf(material.map);
        record.bump = await imageOf(material.bumpMap);
      }
      return materials.get(material).id;
    };
    const objects = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      // The regional 1891-96 plan is an overlay the page adds, not part of the landscape.
      if ((o.isMesh || o.isPoints) && o.material.type !== 'MeshBasicMaterial') objects.push(o);
    });
    for (const [i, o] of objects.entries()) {
      const g = o.geometry,
        array = (a) => new Blob([a.array]);
      if (o.isPoints) {
        const p = g.getAttribute('position').clone().applyMatrix4(o.matrixWorld);
        points.push({
          positions: [...p.array],
          size: o.material.size,
          opacity: o.material.opacity,
          color: o.material.color.toArray(),
          tidalFloat: Boolean(o.material.userData.tidalFloat),
          map: await imageOf(o.material.map),
        });
        continue;
      }
      const record = {
        i,
        name: o.name,
        layer: layerOf(o),
        material: await materialId(o.material),
        cast: o.castShadow,
        receive: o.receiveShadow,
        fixedLevel: Boolean(o.userData.fixedLevel),
        matrix: o.matrixWorld.toArray(),
        instances: o.isInstancedMesh ? o.count : 0,
        range: g.drawRange.count === Infinity ? null : [g.drawRange.start, g.drawRange.count],
        attributes: {},
      };
      for (const [name, a] of Object.entries(g.attributes)) {
        record.attributes[name] = { type: a.array.constructor.name, size: a.itemSize, count: a.count };
        await post(`m${i}.${name}`, array(a));
      }
      if (g.index) {
        record.index = { type: g.index.array.constructor.name, count: g.index.count };
        await post(`m${i}.index`, array(g.index));
      }
      if (o.isInstancedMesh) await post(`m${i}.instances`, array(o.instanceMatrix));
      records.push(record);
    }
    const { trackLines } = await import('./south-transport.js');
    await post(
      'track.json',
      new Blob([
        JSON.stringify(trackLines.map((t) => ({ name: t.name, rails: [...t.rails], sleepers: [...t.sleepers] }))),
      ])
    );
    await post('contact.png', await new Promise((resolve) => surfaces.contactMap.image.toBlob(resolve, 'image/png')));
    const yard = surfaces.materials.land.userData.yardBounds;
    return {
      revision,
      origin,
      records,
      points,
      materials: [...materials.values()],
      views,
      sewer: data.neighbourhood.sewer,
      waterLevel: data.riverNetwork.waterLevel,
      tide: { ...data.riverNetwork.tide, polygons: undefined },
      odnMinusSceneY: data.elevation.meta.verticalReference.odnMinusSceneYMetres,
      yardBounds: yard.toArray(),
      contactBounds: surfaces.contactBounds,
      bed: { bounds: data.terrain.bounds, width: data.terrain.width, height: data.terrain.height },
    };
  }

  const api = {
    origin,
    layers,
    dump,
    async prepare(layer) {
      pending = new Uint8Array(await glb(layer));
      return pending.length;
    },
    slice(offset, length) {
      const part = pending.subarray(offset, offset + length);
      let text = '';
      for (let i = 0; i < part.length; i += 0x8000)
        text += String.fromCharCode.apply(null, part.subarray(i, i + 0x8000));
      return btoa(text);
    },
    release() {
      pending = null;
    },
  };
  window.sceneExport = api;
  return api;
}
