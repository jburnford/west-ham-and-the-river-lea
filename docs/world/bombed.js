// Canning Town as the bombs left it. A stop of the flood and work story takes away the buildings of 1900 that had gone by
// May 1946. Data and evidence: scripts/build_bombed_streets.py. The baked tiles are not changed: a small map of the ground
// says where to leave things out, and up to what height the ground stays.
import { fetchRetry } from './stream.js';

const PLACE = [250, 650, 1250, 1350]; // west and north edge, width and depth, in metres

export async function clearStreets({ THREE, scene }) {
  const picture = await createImageBitmap(await (await fetchRetry('../data/bombed-1946.png')).blob(), {
      colorSpaceConversion: 'none',
    }),
    map = Object.assign(new THREE.Texture(picture), {
      format: THREE.RedFormat,
      flipY: false,
      generateMipmaps: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      unpackAlignment: 1,
      needsUpdate: true,
    }),
    shared = { bombMap: { value: map }, bombOn: { value: 1 } },
    LOST = `
      float bombLost=0.;
      if (bombOn>.5) {
        vec2 bombAt=(vBomb.xz-vec2(${PLACE[0]}.,${PLACE[1]}.))/vec2(${PLACE[2]}.,${PLACE[3]}.);
        if (all(greaterThan(bombAt,vec2(0.))) && all(lessThan(bombAt,vec2(1.)))) {
          bombLost=texture2D(bombMap,bombAt).r*255.;
          float over=vBomb.y-bombLost/16.+8.;
          // level ground a little above the floor of the house is a yard or a bank, and stays
          float level=abs(normalize(cross(dFdx(vBomb),dFdy(vBomb))).y);
          if (bombLost>.5 && over>0. && (over>2.2 || level<.9)) discard;
        }
      }`,
    cut = (material, paint) => {
      const compile = material.onBeforeCompile,
        key = material.customProgramCacheKey();
      material.onBeforeCompile = (shader, renderer) => {
        compile?.call(material, shader, renderer);
        Object.assign(shader.uniforms, shared);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vBomb;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvBomb=(modelMatrix*vec4(transformed,1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            varying vec3 vBomb; uniform sampler2D bombMap; uniform float bombOn;
            float bombHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
            float bombNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
              return mix(mix(bombHash(i),bombHash(i+vec2(1,0)),f.x),mix(bombHash(i+vec2(0,1)),bombHash(i+vec2(1,1)),f.x),f.y);}`
          )
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${LOST}`);
        // Cleared ground: trodden earth, brick dust and weeds, over whatever lay under the house
        if (paint)
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <roughnessmap_fragment>',
            `if (bombLost>.5) {
              float dust=bombNoise(vBomb.xz*.09)*.5+bombNoise(vBomb.xz*.6)*.3+bombNoise(vBomb.xz*3.7)*.2;
              vec3 waste=mix(vec3(.07,.075,.036),vec3(.205,.168,.122),smoothstep(.25,.75,dust));
              diffuseColor.rgb=mix(diffuseColor.rgb,waste,.88);
            }
            #include <roughnessmap_fragment>`
          );
      };
      material.customProgramCacheKey = () => `bombed-${key}`;
      material.needsUpdate = true;
    };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  cut(depth, false);
  // Only the surfaces found in these streets are changed, for each one has to be made ready anew.
  const done = new Set(),
    veiled = [],
    box = new THREE.Box3(),
    streets = new THREE.Box3(
      new THREE.Vector3(PLACE[0], -20, PLACE[1]),
      new THREE.Vector3(PLACE[0] + PLACE[2], 80, PLACE[1] + PLACE[3])
    );
  return {
    // True if surfaces were changed. Called again as tiles arrive. The shadow of a house goes with it.
    dress() {
      let fresh = false;
      if (shared.bombOn.value)
        scene.traverse((o) => {
          if (!o.isMesh || o.isInstancedMesh || !o.material?.isMeshStandardMaterial) return;
          if (o.userData.inStreets === undefined) {
            o.geometry.boundingBox ?? o.geometry.computeBoundingBox();
            o.updateWorldMatrix(true, false);
            o.userData.inStreets = box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(streets);
          }
          if (!o.userData.inStreets) return;
          if (o.castShadow) o.customDepthMaterial ??= depth;
          if (done.has(o.material)) return;
          done.add(o.material);
          cut(o.material, true);
          fresh = true;
        });
      return fresh;
    },
    // Leaves the changed surfaces out of a drawing, and puts them back
    hide(on) {
      if (!on) {
        for (const o of veiled) o.visible = true;
        veiled.length = 0;
      } else
        scene.traverse((o) => {
          if (o.visible && o.isMesh && done.has(o.material)) {
            o.visible = false;
            veiled.push(o);
          }
        });
    },
    show(on) {
      shared.bombOn.value = +on;
    },
    dispose() {
      map.dispose();
      picture.close();
      depth.dispose();
    },
  };
}
