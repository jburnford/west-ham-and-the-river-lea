// Wanstead Flats and the ponds of Wanstead Park, beyond the edge of the baked landscape: fetched as the reader comes near.
// About 1900 the Heronry Pond had sunk to a swampy hollow. A stop of the flood and work story shows the drain laid by
// men out of work in 1905 and 1906, or the lake they dug there in 1906 and 1907. Data: scripts/build_wanstead.py.
import { createRandom } from '../lib/prng.js';
import { fetchRetry } from './stream.js';
import { landCut } from './materials.js';
import { growTree } from './trees.js';

const FILL = 7; // seconds for the new lake to fill

export async function layOutWanstead({ THREE, scene, invalidate, reshade = invalidate, land, tier, still }) {
  const data = await (await fetchRetry('../data/wanstead.json')).json(),
    group = Object.assign(new THREE.Group(), { name: 'wanstead' }),
    made = [],
    keep = (o) => (made.push(o), o),
    plain = (color, more) => keep(new THREE.MeshStandardMaterial({ color, roughness: 0.96, ...more })),
    solid = ({ position, index }, flat = false) => {
      let g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setIndex(index);
      if (flat) g = g.toNonIndexed();
      g.computeVertexNormals();
      return keep(g);
    },
    add = (geometry, material, to = group, shadow = false) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      mesh.castShadow = shadow;
      to.add(mesh);
      return mesh;
    };

  // The ground is the same turf as the rest, without the hole that is cut in the rest to make room for it.
  const turf = keep(land.clone());
  turf.userData = land.userData;
  turf.defaultAttributeValues = land.defaultAttributeValues;
  turf.onBeforeCompile = (shader, renderer) => {
    land.onBeforeCompile(shader, renderer);
    shader.uniforms.landCut = { value: 0 };
  };
  turf.customProgramCacheKey = () => land.customProgramCacheKey();
  const mud = plain('#4f4736'),
    newLake = {}, // its land and its bed
    lakes = { before: new THREE.Group(), after: new THREE.Group() };
  for (const [name, { position, land: dry, bed }] of Object.entries(data.ground)) {
    const to = lakes[name] ?? group,
      whole = solid({ position, index: [...dry, ...bed] });
    for (const [index, material] of [
      [dry, turf],
      [bed, mud],
    ]) {
      if (!index.length) continue;
      const part = keep(new THREE.BufferGeometry());
      part.attributes = whole.attributes;
      part.setIndex(index);
      const mesh = add(part, material, to);
      if (name === 'after') dry.length && index === dry ? (newLake.land = mesh) : (newLake.bed = mesh);
    }
  }
  group.add(lakes.before, lakes.after);

  // Still water: dark from above, and the colour of the sky at a low angle.
  const water = plain('#38382c', { roughness: 0.32 });
  water.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 pondAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\npondAt=(modelMatrix*vec4(position,1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 pondAt;')
      .replace(
        '#include <opaque_fragment>',
        `vec3 pondEye=normalize(cameraPosition-pondAt);
        float pondSky=.10+.72*pow(1.0-abs(pondEye.y),2.6);
        float breath=sin(pondAt.x*.11+sin(pondAt.z*.05)*2.0)*sin(pondAt.z*.17+pondAt.x*.03);
        outgoingLight=mix(outgoingLight,vec3(.42,.44,.43),pondSky*(.93+.07*breath));
        #include <opaque_fragment>`
      );
  };
  water.customProgramCacheKey = () => 'still-pond';
  const sheet = ({ level, rings: [rim, ...isles] }, to) => {
    const v = (r) => r.map(([x, z]) => new THREE.Vector2(x, z)),
      shape = new THREE.Shape(v(rim));
    shape.holes = isles.map((r) => new THREE.Path(v(r)));
    const mesh = add(keep(new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2)), water, to);
    mesh.geometry.index.array.reverse(); // facing up
    mesh.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(mesh.geometry.attributes.position.array.map((_, i) => +(i % 3 === 1)), 3)); // prettier-ignore
    mesh.position.y = level;
    return mesh;
  };
  data.water.ponds.forEach((w) => sheet(w, group));
  sheet(data.water.before, lakes.before);
  const lake = sheet(data.water.after, lakes.after);
  // The trimmed edge of the new lake.
  {
    const position = [],
      index = [];
    for (const r of data.water.after.rings.slice(0, 1))
      r.forEach(([x, z], i) => {
        const [u, w] = r[(i + 1) % r.length],
          [s, t] = r[(i + r.length - 1) % r.length],
          k = Math.hypot(u - s, w - t),
          [ox, oz] = [((w - t) / k) * 0.2, (-(u - s) / k) * 0.2],
          y = data.water.after.brim + 0.12,
          b = i * 4,
          n = ((i + 1) % r.length) * 4;
        position.push(x + ox, y - 0.7, z + oz, x + ox, y, z + oz, x - ox, y, z - oz, x - ox, y - 0.7, z - oz);
        for (let j = 0; j < 3; j++) index.push(b + j, n + j, b + j + 1, n + j, n + j + 1, b + j + 1);
      });
    add(solid({ position, index }), plain('#57513f', { side: THREE.DoubleSide }), lakes.after);
  }

  const over = { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
  add(solid(data.roads), plain('#756b58', over));
  add(solid(data.paths), plain('#7d735c', over));
  add(solid(data.wall, true), plain('#6b5a49', { side: THREE.DoubleSide }), group, true);
  add(solid(data.roof, true), plain('#45464a', { side: THREE.DoubleSide }), group, true);

  // One tree of leaf sprays and boughs, set at every place in many sizes.
  const rnd = createRandom(1907),
    tree = growTree(THREE, rnd, { full: 90, phone: 44, light: 26 }[tier]),
    { leaf } = tree,
    at = new THREE.Object3D();
  made.push(tree);
  const colour = new THREE.Color(),
    n = data.trees.length,
    standing = [
      new THREE.InstancedMesh(tree.crown, leaf, n),
      new THREE.InstancedMesh(tree.trunk, tree.bark, n),
      new THREE.InstancedMesh(tree.heart, plain('#3d4527'), n),
    ];
  at.rotation.set(0, 0, 0);
  // Those by the new lake come last, so that they can be left out when it is drawn in winter.
  const fromLake = ([x, , z]) => Math.hypot(x - 2336, z + 4000),
    beside = { full: 170, phone: 110, light: 80 }[tier];
  data.trees.sort((a, b) => fromLake(b) - fromLake(a));
  const far = data.trees.filter((t) => fromLake(t) > beside).length;
  data.trees.forEach(([x, y, z, h], i) => {
    at.position.set(x, y, z);
    at.rotation.y = rnd() * 6.28;
    at.scale.set(h * (0.85 + rnd() * 0.3), h, h * (0.85 + rnd() * 0.3));
    at.updateMatrix();
    standing.forEach((m) => m.setMatrixAt(i, at.matrix));
    standing[0].setColorAt(i, colour.setHSL(0.17 + rnd() * 0.07, 0.12 + rnd() * 0.14, 0.62 + rnd() * 0.3));
  });
  for (const m of standing) {
    m.castShadow = tier === 'full';
    m.computeBoundingSphere();
    group.add(m);
  }

  // The drain: a low mound of fresh earth over the pipes, and a line drawn above it to show the way it went.
  const works = new THREE.Group();
  add(solid(data.mound), plain('#5f4c36', { ...over, polygonOffsetFactor: -4 }), works);
  add(solid(data.drain), keep(new THREE.MeshBasicMaterial({ color: '#4fb4ff', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })), works).receiveShadow = false; // prettier-ignore
  works.children[1].renderOrder = 5;
  group.add(works);

  let frame = 0,
    dig = null,
    asked = 0;
  async function show(state) {
    const mine = ++asked;
    cancelAnimationFrame(frame);
    if (state === 'dig' && !dig) {
      const { digTheLake } = await import('./wanstead-dig.js');
      if (mine !== asked) return;
      dig ??= digTheLake({
        THREE,
        group,
        bed: [newLake.bed, newLake.land],
        shore: data.water.after.rings[0],
        isle: data.water.after.rings[1],
        brim: data.water.after.brim,
        trees: data.trees.slice(far),
        tier,
      });
    }
    const winter = state === 'dig';
    if (dig) {
      dig.works.visible = winter;
      newLake.bed.material = winter ? dig.lining : mud;
    }
    lake.visible = !winter;
    standing.forEach((m, i) => {
      m.count = winter ? far : n;
      if (i === 2) m.visible = !winter;
    });
    leaf.color.set(winter ? '#5d5345' : '#707850');
    works.visible = state === 'drain';
    lakes.after.visible = state === 'lake' || winter;
    lakes.before.visible = !lakes.after.visible;
    lake.position.y = data.water.after.brim;
    if (state === 'lake' && !still?.()) {
      const began = performance.now(),
        rise = (now) => {
          const k = Math.min(1, (now - began) / 1000 / FILL);
          lake.position.y = data.water.after.brim - 1.38 * (1 - k * (2 - k));
          invalidate();
          if (k < 1) frame = requestAnimationFrame(rise);
        };
      rise(began);
    }
    reshade();
    invalidate();
  }
  show();
  scene.add(group);
  landCut.value = 1;
  return {
    group,
    show,
    dispose() {
      cancelAnimationFrame(frame);
      asked++;
      dig?.dispose();
      landCut.value = 0;
      scene.remove(group);
      standing.forEach((m) => m.dispose());
      for (const o of made) o.dispose();
      invalidate();
    },
  };
}
