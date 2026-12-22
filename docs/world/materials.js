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

export function worldMaterials({ world, surfaces, images, yardAtlas, anisotropy }) {
  const colours = { value: world.palette.map((c) => new THREE.Vector3(...c)) };
  const textures = new Map();
  const texture = (spec, relief) => {
    if (!spec) return null;
    const key = JSON.stringify(spec);
    if (!textures.has(key)) {
      const pair =
        spec.kind === 'sediment'
          ? [surfaces.materials.bed.map, surfaces.materials.bed.bumpMap]
          : spec.kind && surfaces.textures[spec.kind];
      // Clones share the uploaded image and differ only in how it repeats.
      const t = pair ? pair[relief ? 1 : 0].clone() : new THREE.Texture(images[spec.file.replace('.png', '')]);
      if (!pair) t.flipY = spec.flipY;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.setScalar(spec.repeat);
      t.colorSpace = spec.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = anisotropy;
      t.needsUpdate = true;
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

  return world.groups.map((g) => {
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
    return paint(material);
  });
}
