// The baked groups' materials, made from the same surfaces and shaders as the assembled scene (../realism.js).
// Tiles carry no colours of their own: each vertex holds an index into one shared palette, so buildings that differ only
// in colour share a material and a draw call.
import * as THREE from '../vendor/three/three.module.js';

function railwayEarth(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 railGround;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nrailGround=(modelMatrix*vec4(position,1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 railGround;
      float railHash(vec2 p) { vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float railNoise(vec2 p) {
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(railHash(i),railHash(i+vec2(1,0)),f.x),mix(railHash(i+vec2(0,1)),railHash(i+vec2(1,1)),f.x),f.y);
      }`
    )
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      diffuseColor.rgb*=.73+.20*railNoise(railGround.xz*.12)+.12*railNoise(railGround.xz*.73)+.05*railNoise(railGround.xz*3.1);`
    );
}

// Ditches, streets and railways stand a little too high in distant tiles (scripts/bake_tiles.mjs), high enough to come up
// through a shallow flood. While one is on, they are hidden wherever their true height lies under its water.
export const floodCover = {
  floodOn: { value: 0 },
  floodMap: { value: null }, // red: height of the water, green: its depth, in the packed units of the flood
  floodPlace: { value: new THREE.Vector4() }, // west and north edge, 1 / width, 1 / height
  floodHeight: { value: new THREE.Vector2() }, // scene height of zero, metres for a full byte
};
// Wanstead Flats (wanstead.js) brings its own ground. While it is there, the plain ground stops at its edge.
export const landCut = { value: 0 };
function cutLand(land) {
  const before = land.onBeforeCompile,
    key = land.customProgramCacheKey();
  land.onBeforeCompile = (shader, renderer) => {
    before?.call(land, shader, renderer);
    shader.uniforms.landCut = landCut;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLandCut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLandCut=(modelMatrix*vec4(position,1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLandCut; uniform float landCut;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (landCut > .5 && vLandCut.x > 860. && vLandCut.x < 3300. && vLandCut.z > -4460. && vLandCut.z <
          mix(mix(-3240.,-2890.,clamp((vLandCut.x-880.)/360.,0.,1.)),-2815.,clamp((vLandCut.x-1240.)/380.,0.,1.))) discard;`
      );
  };
  land.customProgramCacheKey = () => `cut-${key}`;
}
function hideUnderFlood(material, lift) {
  const before = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    Object.assign(shader.uniforms, floodCover, { lift: { value: lift } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vUnderFlood;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUnderFlood=(modelMatrix*vec4(position,1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vUnderFlood; uniform sampler2D floodMap; uniform vec4 floodPlace; uniform vec2 floodHeight;
        uniform float floodOn; uniform float lift;`
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (floodOn > .5) {
          vec2 at=(vUnderFlood.xz-floodPlace.xy)*floodPlace.zw;
          if (all(greaterThan(at,vec2(0.))) && all(lessThan(at,vec2(1.)))) {
            vec2 water=texture2D(floodMap,at).rg;
            if (water.g > .003 && vUnderFlood.y-lift < floodHeight.x+water.r*floodHeight.y) discard;
          }
        }`
      );
  };
  material.customProgramCacheKey = () => `under-flood-${key}`;
  return material;
}

export function worldMaterials({ world, surfaces, loadPicture, yardAtlas, anisotropy }) {
  const colours = { value: world.palette.map((c) => new THREE.Vector3(...c)) };
  const textures = new Map(),
    painted = new Map(); // texture -> name of the picture it is waiting for
  const texture = (spec, relief) => {
    if (!spec) return null;
    const key = JSON.stringify(spec);
    if (!textures.has(key)) {
      const pair =
        spec.kind === 'sediment'
          ? [surfaces.materials.bed.map, surfaces.materials.bed.bumpMap]
          : spec.kind && surfaces.textures[spec.kind];
      // Clones share the uploaded image and differ only in how it repeats.
      const t = pair ? pair[relief ? 1 : 0].clone() : new THREE.Texture();
      if (!pair) {
        t.flipY = spec.flipY;
        painted.set(t, spec.file.replace('.png', ''));
      }
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.setScalar(spec.repeat);
      t.colorSpace = spec.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = anisotropy;
      if (pair) t.needsUpdate = true;
      textures.set(key, t);
    }
    return textures.get(key);
  };
  const paint = (material) => {
    const before = material.onBeforeCompile,
      key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      before?.call(material, shader, renderer);
      shader.uniforms.palette = colours;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nattribute float paint; uniform vec3 palette[${world.palette.length}]; varying vec3 paintColour;`
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\npaintColour=palette[int(paint+.5)];');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 paintColour;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=paintColour;');
    };
    material.customProgramCacheKey = () => `painted-${key}`;
    return material;
  };

  const land = surfaces.materials.land;
  land.userData.yardAtlas = yardAtlas;
  land.userData.yardBounds = new THREE.Vector4(...world.yardBounds);
  surfaces.weather(land);
  cutLand(land);

  const materials = world.groups.map((g) => {
    if (g.shared) return surfaces.materials[g.shared];
    const material = new THREE.MeshStandardMaterial({
      roughness: g.roughness,
      metalness: g.metalness,
      side: g.side,
      alphaTest: g.alphaTest,
      map: texture(g.map, false),
      bumpMap: texture(g.bump, true),
      bumpScale: g.bumpScale || 1,
    });
    if (g.polygonOffset) {
      material.polygonOffset = true;
      [material.polygonOffsetFactor, material.polygonOffsetUnits] = g.polygonOffset;
    }
    if (g.weathered) {
      Object.assign(material.userData, { surface: g.wall ? 'brick' : 'stone', wetBed: g.wet, gardenSoil: g.soil });
      surfaces.weather(material);
    } else if (g.program === 'railway-earth') {
      material.onBeforeCompile = railwayEarth;
      material.customProgramCacheKey = () => 'railway-earth';
    }
    return g.lift ? hideUnderFlood(paint(material), g.lift) : paint(material);
  });

  // Shop signs, windows and the like: hundreds of small pictures, each fetched when something that wears it comes near.
  const arriving = new Map(),
    plain = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
  Object.assign(plain.getContext('2d'), { fillStyle: '#8a857c' }).fillRect(0, 0, 1, 1);
  const put = (name, image) => {
    for (const [t, wanted] of painted)
      if (wanted === name) {
        t.dispose();
        Object.assign(t, { image, needsUpdate: true });
      }
  };
  const picture = (name) => {
    if (!arriving.has(name))
      arriving.set(
        name,
        loadPicture(name).then(
          (image) => put(name, image),
          () => {
            put(name, plain); // a flat surface; the next tile to need the picture asks again
            arriving.delete(name);
          }
        )
      );
    return arriving.get(name);
  };
  return {
    materials,
    pictures: {
      fetch: (groups) =>
        Promise.all(
          groups
            .flatMap((i) => [materials[i]?.map, materials[i]?.bumpMap])
            .filter((t) => painted.has(t))
            .map((t) => picture(painted.get(t)))
        ),
    },
  };
}
