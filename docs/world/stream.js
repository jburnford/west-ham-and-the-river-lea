// Which tiles are in memory, and which are drawn.
//
// Level 2 (500 m tiles, large objects only) covers the visible distance. Where the reader is
// close, a level-2 tile gives way to its 250 m tiles, at level 1 or, closer still, level 0. A replacement is only shown
// once every piece of it has arrived; a tile that fails to load leaves the coarser one in place.
import { GLTFLoader } from '../vendor/three/addons/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/three/addons/meshopt_decoder.module.js';

const RELEASE = 1.25; // keep a tile until the reader is this much further than the distance that called for it

export function distanceToBox([x0, y0, z0, x1, y1, z1], [x, y, z]) {
  return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1), Math.max(z0 - z, 0, z - z1));
}

// Pure choice of level for every tile, given what is already loaded. Kept apart from loading so it can be checked in Node.
//   parents: [{ far: tile|null, cells: [{ 0: tile, 1: tile }] }], loaded(tile) -> boolean
export function plan(parents, eye, { near0, near1, horizon: clear = 2900 }, loaded) {
  const wanted = new Map(), // tile -> priority, lower first
    shown = new Set();
  // Follow the haze in world.js. Use actual geometry bounds as well as the
  // square: the background plane has triangles that span several kilometres.
  const horizon = clear * (1 + Math.max(0, eye[1] - 400) / 260);
  for (const p of parents) {
    const d = distanceToBox(p.box, eye);
    if (d > horizon && p.far && distanceToBox(p.far.box, eye) > horizon) {
      p.close = false;
      continue;
    }
    p.close = d < near1 * (p.close ? RELEASE : 1);
    // Bare gaps show more than coarse ground does. So the ground beyond comes soon after what stands around the reader,
    // and before the finer tiles further off. Under the reader the coarse tile is only a reserve, and comes last.
    if (p.far) wanted.set(p.far, p.close ? 5000 + d : 200 + 0.15 * d);
    let ready = p.close;
    const pick = [];
    if (p.close)
      for (const cell of p.cells) {
        const c = distanceToBox(cell.box, eye);
        cell.close = c < near0 * (cell.close ? RELEASE : 1);
        const best = cell.close ? (cell[0] ?? cell[1]) : (cell[1] ?? cell[0]),
          other = best === cell[0] ? cell[1] : cell[0];
        // The lighter version first: it is on screen sooner, and the full one replaces it.
        if (cell[1]) wanted.set(cell[1], c);
        if (best !== cell[1]) wanted.set(best, 3000 + c);
        const drawn = loaded(best) ? best : other && loaded(other) ? other : null;
        if (drawn) pick.push(drawn);
        else ready = false;
      }
    if (ready) {
      for (const t of pick) shown.add(t);
      // Once the full version of a cell is up, the lighter one is dead weight.
      for (const cell of p.cells) if (cell[0] && shown.has(cell[0]) && cell.close && cell[1]) wanted.delete(cell[1]);
    } else if (p.far && loaded(p.far)) shown.add(p.far);
    else for (const t of pick) shown.add(t);
  }
  return { wanted, shown };
}

// Nearness is measured to a tile's own square, not to everything that overhangs it.
export function buildParents(world) {
  const parents = new Map(),
    n = world.parentTiles;
  const parentOf = (x, z) => {
    const key = `${x},${z}`;
    if (!parents.has(key)) parents.set(key, { far: null, cells: new Map(), box: null });
    return parents.get(key);
  };
  const m = world.tileMetres,
    square = (x, z, size) => [x * size, -5, z * size, (x + 1) * size, 15, (z + 1) * size];
  for (const t of world.tiles) {
    const p = t.level === 2 ? parentOf(t.x, t.z) : parentOf(Math.floor(t.x / n), Math.floor(t.z / n));
    p.box ??= t.level === 2 ? square(t.x, t.z, m * n) : square(Math.floor(t.x / n), Math.floor(t.z / n), m * n);
    if (t.level === 2) p.far = t;
    else {
      const key = `${t.x},${t.z}`;
      if (!p.cells.has(key)) p.cells.set(key, { box: square(t.x, t.z, m) });
      const cell = p.cells.get(key);
      cell[t.level] = t;
    }
  }
  return [...parents.values()].map((p) => ({ ...p, cells: [...p.cells.values()] }));
}

// North Woolwich, Beckton and the mouth of Barking Creek (scripts/bake_east_end.mjs): is the reader near, or on the way there?
const EAST = [3000, -5, 560, 7100, 15, 3530];
export function nearEast(eye, facing) {
  const d = distanceToBox(EAST, eye);
  if (d < 1400) return true;
  if (d > 2600 || !facing) return false;
  const x = Math.max(EAST[0], Math.min(EAST[3], eye[0])) - eye[0],
    z = Math.max(EAST[2], Math.min(EAST[5], eye[2])) - eye[2];
  return x * facing[0] + z * facing[1] > 0.75 * Math.hypot(x, z);
}

export async function fetchRetry(url, { tries = 4, signal } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal });
      if (response.ok) return response;
      if (response.status === 404 || attempt >= tries)
        throw Object.assign(Error(`${url}: ${response.status}`), { final: true });
    } catch (error) {
      if (error.final || signal?.aborted || attempt >= tries) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt * (0.7 + Math.random() * 0.6)));
  }
}

export function createStream({
  scene,
  world,
  materials,
  pictures,
  settings,
  onChange,
  onMesh,
  base = './data/',
  beyond = './distance/index.json', // the country outside the landscape proper: scripts/bake_north_east_distance.mjs
  east = './east/index.json', // and its eastern end by the Thames
}) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const parents = buildParents(world),
    loaded = new Map(), // tile -> Object3D
    pending = new Map(), // tile -> AbortController
    failed = new Map(), // tile -> time to try again
    floating = new Set(),
    waterMeshes = new Set(),
    abortAll = new AbortController();
  let wanted = new Map(),
    shown = new Set(),
    eye = [0, 0, 0],
    facing = null, // the way the reader looks over the ground, as a unit [x, z]
    disposed = false,
    lift = 0,
    floodMaterial = null,
    received = 0,
    settled = false, // the first view is complete
    askEast = 0,
    askBeyond = 0; // when to ask for the country beyond; never once it is here

  const release = function () {
    this.array = null;
  };
  // Swap in the shared materials and drop each buffer's copy in ordinary memory once the graphics card has it.
  function prepare(root) {
    root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const index = Number(mesh.material.name.slice(1)),
        group = world.groups[index],
        g = mesh.geometry;
      mesh.material.dispose();
      mesh.material = materials[index];
      for (const [from, to] of [
        ['_paint', 'paint'],
        ['_sediment', 'sediment'],
        ['_landcover', 'landCover'],
      ]) {
        const a = g.getAttribute(from);
        if (a) {
          g.setAttribute(to, a);
          g.deleteAttribute(from);
        }
      }
      onMesh?.(mesh, group);
      for (const a of [...Object.values(g.attributes), g.index])
        if (a.isInterleavedBufferAttribute) a.data.onUpload(release);
        else a.onUpload(release);
      mesh.castShadow = group.cast && !group.shared;
      mesh.receiveShadow = true;
      mesh.userData.group = group;
      if (group.shared === 'water' || group.shared === 'tidalWater') {
        mesh.userData.materialIndex = index;
        waterMeshes.add(mesh);
        if (floodMaterial) mesh.material = floodMaterial;
      }
      if (group.tidalFloat || (group.shared === 'tidalWater' && !group.fixedLevel)) {
        mesh.userData.still = mesh.position.y;
        mesh.position.y += afloat(mesh);
        floating.add(mesh);
      }
    });
    root.updateMatrixWorld(true);
    return root;
  }
  // Most things on the tide rise all the way with it; a craft lying on the mud waits until the water can carry it.
  const afloat = (mesh) => Math.max(0, lift - (mesh.userData.group.tidalRest ?? 0));
  const uses = (root) => {
    const list = new Set();
    root.traverse((o) => o.isMesh && list.add(world.groups.indexOf(o.userData.group)));
    return [...list];
  };
  function drop(root) {
    scene.remove(root);
    root.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
        floating.delete(o);
        waterMeshes.delete(o);
      }
    });
  }
  async function fetchTile(tile, signal) {
    const response = await fetchRetry(base + tile.file, { signal }),
      buffer = await response.arrayBuffer();
    received += tile.bytes;
    const root = prepare((await loader.parseAsync(buffer, base)).scene);
    await pictures.fetch(uses(root));
    return root;
  }
  async function start(tile) {
    const control = new AbortController();
    pending.set(tile, control);
    try {
      const root = await fetchTile(tile, control.signal);
      if (disposed || !wanted.has(tile)) return drop(root);
      root.visible = false;
      scene.add(root);
      loaded.set(tile, root);
      failed.delete(tile);
    } catch (error) {
      if (!control.signal.aborted) {
        failed.set(tile, performance.now() + 15000);
        console.warn('Tile not loaded:', error.message);
      }
    } finally {
      pending.delete(tile);
      if (!disposed) refresh();
    }
  }
  // The country beyond the borough is no part of the opening: its list is asked for once everything nearer has come,
  // or at once by a reader who is already out there.
  async function fetchBeyond() {
    askBeyond = Infinity;
    try {
      const { tiles } = await (await fetchRetry(beyond, { signal: abortAll.signal })).json();
      if (disposed) return;
      world.beyond = [...(world.beyond ?? []), ...tiles]; // walk.js reads the same list, so that these houses stop a walker too
      parents.push(...buildParents({ ...world, tiles }));
      refresh();
    } catch (error) {
      askBeyond = error.final ? Infinity : performance.now() + 30000;
      if (!disposed) console.warn('The country beyond is not drawn:', error.message);
    }
  }
  async function fetchEast() {
    askEast = Infinity;
    try {
      const { tiles } = await (await fetchRetry(east, { signal: abortAll.signal })).json();
      if (disposed) return;
      world.beyond = [...(world.beyond ?? []), ...tiles];
      parents.push(...buildParents({ ...world, tiles }));
      refresh();
    } catch (error) {
      askEast = error.final ? Infinity : performance.now() + 30000;
      if (!disposed) console.warn('The eastern end is not drawn:', error.message);
    }
  }
  // What lies well behind the reader can wait until what they are looking at is there.
  function behind({ box }) {
    if (!facing) return false;
    const x = (box[0] + box[3]) / 2 - eye[0],
      z = (box[2] + box[5]) / 2 - eye[2];
    return distanceToBox(box, eye) > 150 && x * facing[0] + z * facing[1] < -0.1 * Math.hypot(x, z);
  }
  function refresh() {
    if (disposed) return;
    const next = plan(parents, eye, settings, (t) => loaded.has(t));
    wanted = next.wanted;
    let changed = false;
    for (const [tile, root] of loaded) {
      const visible = next.shown.has(tile);
      if (!visible && !wanted.has(tile)) {
        drop(root);
        loaded.delete(tile);
        changed ||= root.visible;
      } else if (root.visible !== visible) {
        root.visible = visible;
        changed = true;
      }
    }
    shown = next.shown;
    for (const [tile, control] of pending) if (!wanted.has(tile)) control.abort();
    const now = performance.now();
    const queue = [...wanted]
      .filter(([t]) => !loaded.has(t) && !pending.has(t) && !(failed.get(t) > now))
      .map(([t, order]) => [t, order + (behind(t) ? 500 : 0)])
      .sort((a, b) => a[1] - b[1]);
    for (const [tile] of queue.slice(0, Math.max(0, settings.loads - pending.size))) start(tile);
    const outThere = eye[0] > 2000 || eye[2] < -1700;
    if ((outThere || (!queue.length && !pending.size && loaded.size)) && now >= askBeyond) fetchBeyond();
    settled ||= !queue.length && !pending.size && loaded.size > 0;
    if (settled && now >= askEast && nearEast(eye, facing)) fetchEast();
    if (changed) onChange();
  }
  const timer = setInterval(() => failed.size && refresh(), 5000);

  return {
    async loadWater() {
      const root = prepare(
        (
          await loader.parseAsync(
            await (await fetchRetry(base + world.water.file, { signal: abortAll.signal })).arrayBuffer(),
            base
          )
        ).scene
      );
      if (disposed) return null;
      scene.add(root);
      return root;
    },
    look(position, direction = null) {
      eye = position;
      facing = direction;
      refresh();
    },
    // Both the common waterways and any tidal sheets streamed during a flood.
    setFloodMaterial(material) {
      floodMaterial = material;
      for (const mesh of waterMeshes) mesh.material = material ?? materials[mesh.userData.materialIndex];
    },
    waterMeshes: () => [...waterMeshes],
    // Moves everything that rides on the tide, including tiles still to come.
    setLift(value) {
      lift = value;
      for (const mesh of floating) {
        mesh.position.y = mesh.userData.still + afloat(mesh);
        mesh.updateMatrixWorld(true);
      }
    },
    // Reflections only need what stands near the water's edge or on the skyline.
    whileReflecting(position, reach, draw) {
      const hidden = [];
      for (const [tile, root] of loaded)
        if (root.visible && tile.level !== 2 && distanceToBox(tile.box, position) > reach) {
          root.visible = false;
          hidden.push(root);
        }
      draw();
      for (const root of hidden) root.visible = true;
    },
    // How much of the first view has arrived: the light tiles within `reach` and not behind
    // the reader, by download size.
    progress(reach) {
      let total = 0,
        done = 0;
      for (const p of parents)
        for (const cell of p.cells) {
          if (distanceToBox(cell.box, eye) > reach) continue;
          const t = cell[1] ?? cell[0];
          if (behind(t)) continue;
          total += t.bytes;
          if (loaded.has(t) || (cell[0] && loaded.has(cell[0])) || failed.has(t)) done += t.bytes;
        }
      return total ? done / total : 1;
    },
    stats() {
      let gpu = world.water.gpu,
        triangles = 0;
      for (const tile of loaded.keys()) gpu += tile.gpu;
      for (const tile of shown) if (loaded.has(tile)) triangles += tile.triangles;
      return {
        loaded: loaded.size,
        shown: shown.size,
        pending: pending.size,
        waiting: [...wanted.keys()].filter((t) => !loaded.has(t)).length,
        failed: failed.size,
        geometryMB: Math.round(gpu / 1e6),
        downloadedMB: Math.round(received / 1e5) / 10,
        triangles,
      };
    },
    dispose() {
      disposed = true;
      clearInterval(timer);
      abortAll.abort();
      for (const control of pending.values()) control.abort();
      for (const root of loaded.values()) drop(root);
      loaded.clear();
    },
  };
}
