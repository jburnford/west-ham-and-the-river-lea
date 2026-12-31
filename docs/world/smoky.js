// A hazy, smoky working day: low sun through cloud, photographed surfaces, soot, and windows with frames.
// The world's usual look; ?look=plain turns it off. The weather and the soot are interpretation, not measurement.
// Sky and textures are made by scripts/build_smoky_surfaces.py, which must use the same HAZE, GLOW and SUN.
import * as THREE from '../vendor/three/three.module.js';
import { byReach } from './track.js';

const SUN = new THREE.Vector3(0.68, 0.375, 0.63).normalize(); // a winter morning: low in the south-east
const HAZE = [0.395, 0.385, 0.36],
  GLOW = [0.7, 0.635, 0.52];
const FOLDER = '../assets/smoky/';
const vec = (v) => `vec3(${v.map((n) => n.toFixed(4)).join(',')})`;

// Smoke lies thickest near the ground, and is brightest towards the sun. The shared fog shader is replaced as a whole,
// so every material, old or new, sinks into the same air.
function smokeAir() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vAir;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\nvFogDepth=-mvPosition.z; vAir=mvPosition.xyz*mat3(viewMatrix);\n#endif';
  C.fog_pars_fragment =
    '#ifdef USE_FOG\nuniform vec3 fogColor; uniform float fogDensity; varying float vFogDepth; varying vec3 vAir;\n#endif';
  // three.js mixes fog in after tone mapping. Mixed in before it, the distance meets the sky without a seam.
  const air = `
    float airWay=length(vAir);
    vec3 airTo=vAir/max(airWay,.001);
    float airFall=vAir.y/38.0;
    float airLow=exp(-max(cameraPosition.y,0.0)/38.0)*(abs(airFall)<.01?1.0:(1.0-exp(-airFall))/airFall);
    float airDepth=fogDensity*airWay*(.72+.75*min(airLow,1.6));
    float airSun=max(dot(airTo,${vec(SUN.toArray())}),0.0);
    vec3 airColour=${vec(HAZE)}+(${vec(GLOW)}-${vec(HAZE)})*(.6*pow(airSun,6.0)+.25*airSun*airSun);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,airColour,1.0-exp(-pow(airDepth,1.45)));`;
  C.opaque_fragment += `\n#ifdef USE_FOG\n#define AIR_MIXED\n${air}\n#endif`;
  C.fog_fragment = `#if defined(USE_FOG) && !defined(AIR_MIXED)\n${air}\n#endif`;
}

const picture = (name, colour) =>
  new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      `${FOLDER}${name}.webp`,
      (t) => {
        if (colour) t.colorSpace = THREE.SRGBColorSpace;
        resolve(t);
      },
      undefined,
      () => reject(Error(`Not loaded: ${name}`))
    );
  });

export async function smokyLook({ full }) {
  const tag = full ? '' : '-half',
    names = ['brick', 'slate', 'planks', 'grass', 'earth', 'ash'];
  const [chimneys, sky, light, ...maps] = await Promise.all([
    fetch(`${FOLDER}chimneys.json`).then((r) => (r.ok ? r.json() : [])),
    picture(`sky${tag}`, true),
    picture('sky-light', true),
    ...names.flatMap((n) => [picture(n + tag, true), picture(`${n}-normal${tag}`, false)]),
  ]);
  for (const t of maps) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  for (const t of [sky, light]) t.mapping = THREE.EquirectangularReflectionMapping;
  const sets = Object.fromEntries(names.map((n, i) => [n, { map: maps[i * 2], normal: maps[i * 2 + 1] }]));
  smokeAir();
  return { sky, light, sets, chimneys };
}

// Drawn as an object, not as scene.background: three.js leaves an sRGB background out of tone mapping, and the sky would
// then not match the haze in front of it.
function skyDome(sky) {
  sky.generateMipmaps = false;
  sky.minFilter = THREE.LinearFilter;
  const dome = new THREE.Mesh(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.ShaderMaterial({
      uniforms: { sky: { value: sky } },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec3 vTo;
        void main() { vTo=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*100.0,1.0); }`,
      fragmentShader: `varying vec3 vTo; uniform sampler2D sky;
        #include <common>
        void main() {
          gl_FragColor=vec4(texture2D(sky,equirectUv(normalize(vTo))).rgb,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}

export function smokyLight(renderer, scene, look, { shadowMapSize, softShadows }) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.type = softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene.add(skyDome(look.sky));
  scene.environment = look.light;
  scene.environmentIntensity = 0.95;
  scene.fog = new THREE.FogExp2(new THREE.Color(...HAZE), 0.0007);
  scene.add(new THREE.HemisphereLight('#dfe4ea', '#85786a', 1.15));
  const key = new THREE.DirectionalLight('#ffedd2', 3.7);
  key.target.position.set(0, 0, 40);
  key.position.copy(key.target.position).addScaledVector(SUN, 620);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  Object.assign(key.shadow.camera, { left: -300, right: 300, top: 220, bottom: -220, near: 1, far: 1300 });
  key.shadow.normalBias = 0.25;
  key.shadow.bias = -0.0003;
  key.shadow.radius = 2.2;
  scene.add(key, key.target);
}

const chain = (material, tag, edit) => {
  const before = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    edit(shader);
  };
  material.customProgramCacheKey = () => `${tag}-${key}`;
};
// After the palette colour and the older weathering, before lighting.
const surface = (shader, code) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <roughnessmap_fragment>',
    `${code}\n#include <roughnessmap_fragment>`
  );
};

const SOOT = `
  float sootDistrict=grainNoise(surfacePosition.xz*.021+7.0);
  float sootPatch=grainNoise(surfacePosition.xz*.31+surfacePosition.y*vec2(.23,.31));
  float sootRun=grainNoise(vec2((surfacePosition.x+surfacePosition.z)*1.9,surfacePosition.y*.16));`;

export function dressMaterials({ materials, world, surfaces, look, anisotropy }) {
  const { sets } = look;
  for (const { map, normal } of Object.values(sets)) map.anisotropy = normal.anisotropy = anisotropy;
  const use = (material, set, width, height, strength) => {
    const place = (t) => {
      const c = t.clone();
      c.repeat.set(1 / width, 1 / height);
      return c;
    };
    material.map = place(set.map);
    material.normalMap = place(set.normal);
    material.normalScale.set(strength, strength);
    material.bumpMap = null;
  };
  world.groups.forEach((g, i) => {
    const material = materials[i],
      kind = g.map?.kind;
    if (g.shared) return;
    // Rails and sleepers in the tiles are flat strips: near by, track.js draws the real thing.
    if (g.track === 'rail' || g.track === 'sleeper') byReach(material, false);
    if (g.track === 'bed') {
      use(material, sets.ash, 2.5, 2.5, 0.9);
      material.color.set('#a8a29a');
      material.envMapIntensity = 0.7;
      chain(material, 'smoky-ash', (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('diffuseColor.rgb*=paintColour;', '');
        if (g.weathered) surface(shader, `${SOOT} diffuseColor.rgb*=.74+.42*sootPatch+.18*sootDistrict;`);
      });
      return;
    }
    if (kind === 'brick') {
      use(material, sets.brick, 2, 2, 0.9);
      chain(material, 'smoky-brick', (shader) =>
        surface(
          shader,
          `${SOOT}
          float wallGrey=dot(diffuseColor.rgb,vec3(.3,.6,.1));
          float soot=clamp(.10+.40*sootDistrict*sootPatch+.26*smoothstep(.45,.95,sootRun)+.012*surfacePosition.y,0.0,.72);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.58,.54)*wallGrey,soot)*(1.32-.50*soot);
          diffuseColor.rgb*=mix(.72,1.0,smoothstep(.0,.9+.6*sootRun,surfacePosition.y-.3));`
        )
      );
    } else if (kind === 'roof') {
      use(material, sets.slate, 3, 2.0508, 0.8);
      material.roughness = 0.74; // slate has a dull shine under a bright sky
      chain(material, 'smoky-slate', (shader) =>
        surface(
          shader,
          `${SOOT}
          diffuseColor.rgb*=.70+.34*sootPatch+.16*sootRun-.16*sootDistrict;
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.04,1.05,.82),smoothstep(.62,.9,sootPatch)*.5);`
        )
      );
    } else if (kind === 'wood') {
      use(material, sets.planks, 2, 2, 0.8);
      chain(material, 'smoky-wood', (shader) =>
        surface(shader, `${SOOT} diffuseColor.rgb*=.78+.34*sootPatch-.18*sootRun*sootDistrict;`)
      );
    } else if (kind === 'stone' || kind === 'mud') {
      use(material, sets.earth, 2, 2, kind === 'mud' ? 1 : 0.6);
      if (g.weathered)
        chain(material, 'smoky-stone', (shader) =>
          surface(
            shader,
            `${SOOT} diffuseColor.rgb*=.80+.30*sootPatch-.14*sootDistrict;
            diffuseColor.rgb*=mix(vec3(1.0),vec3(.97,.93,.86),.8);`
          )
        );
    } else if (kind === 'grass' && g.weathered) {
      use(material, sets.earth, 2, 2, 0.6);
      chain(material, 'smoky-verge', (shader) => {
        shader.uniforms.turf = { value: sets.grass.map };
        shader.fragmentShader = `uniform sampler2D turf;\n${shader.fragmentShader}`;
        surface(shader, `${TURF} diffuseColor.rgb=mix(diffuseColor.rgb,turfColour,.72);`);
      });
    } else if (g.roughness === 0.32 && g.metalness === 0.1 && !g.map) {
      // Still water in the ditches: peaty, and dark unless seen at a low angle.
      material.color.set('#4a4a3c');
      material.metalness = 0;
      material.roughness = 0.16;
    } else if (g.roughness === 0.34 && g.map) {
      // Works windows already have their bars painted on: only dull the glass.
      material.color.set('#a39c8c');
      material.roughness = 0.22;
    } else if (g.roughness === 0.34 && !g.map) {
      // Glass: dark inside, with the sky in it. The frame is drawn from each pane's own size (paneSizes).
      material.roughness = 0.12;
      material.metalness = 0;
      material.envMapIntensity = 1.5;
      material.defaultAttributeValues = { ...material.defaultAttributeValues, pane: [0, 0, 0, 0] };
      chain(material, 'smoky-glass', glazing);
    }
  });

  const land = surfaces.materials.land;
  chain(land, 'smoky-land', (shader) => {
    Object.assign(shader.uniforms, { turf: { value: sets.grass.map }, turfNormal: { value: sets.grass.normal } });
    shader.fragmentShader = `uniform sampler2D turf; uniform sampler2D turfNormal;\n${shader.fragmentShader}`;
    surface(
      shader,
      `${TURF}
      float turfCover=(1.0-smoothstep(.15,.75,bankSediment+.35*(turfNear.g*6.0-.5)))*(1.0-.6*groundCover.y);
      #ifdef USE_YARD
        turfCover*=1.0-yard.a*atlasCoverage(yardUv);
      #endif
      diffuseColor.rgb=mix(diffuseColor.rgb*.82,turfColour*(1.0-(1.0-contact)*atlasCoverage(contactUv)*.6),turfCover);`
    );
    if (land.userData.yardAtlas) shader.fragmentShader = `#define USE_YARD\n${shader.fragmentShader}`;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      vec3 turfBump=texture2D(turfNormal,surfacePosition.xz/2.5).xyz*2.0-1.0;
      normal=normalize(normal+mat3(viewMatrix)*vec3(turfBump.x,0.0,-turfBump.y)*(.25+.55*turfCover));`
    );
  });

  // Working rivers: brown and opaque, a mirror only at a glancing angle, and never quite still.
  for (const material of [surfaces.materials.water, surfaces.materials.tidalWater]) {
    material.color.set('#4c493d');
    chain(material, 'smoky-water', (shader) => {
      const swap = (from, to) => {
        if (!shader.fragmentShader.includes(from)) throw Error(`smoky water: ${from}`);
        shader.fragmentShader = shader.fragmentShader.replace(from, to);
      };
      swap(
        'ripple *= .0012 + .001*grainNoise(riverPosition.xz*.8);',
        `float riverWay=length(cameraPosition-riverPosition);
        vec2 wave=vec2(grainNoise(riverPosition.xz*vec2(1.7,3.1))-grainNoise(riverPosition.xz*vec2(1.7,3.1)+vec2(.35,0.0)),
          grainNoise(riverPosition.zx*vec2(2.3,1.3)+9.0)-grainNoise(riverPosition.zx*vec2(2.3,1.3)+vec2(9.35,9.0)));
        wave+=.5*vec2(grainNoise(riverPosition.xz*7.0)-.5,grainNoise(riverPosition.zx*7.0+3.0)-.5);
        float stir=.35+.65*smoothstep(.35,.7,grainNoise(riverPosition.xz*.045));
        ripple=ripple*.001+wave*stir*vec2(.02,.055)*clamp(14.0/riverWay,.03,1.0);`
      );
      swap('float fresnel=.12+.65*pow(1.0-facing,3.0);', 'float fresnel=.05+.80*pow(1.0-facing,3.4);');
      swap(
        'mix(vec3(.15,.14,.115),vec3(.044,.058,.054),smoothstep(.0,.65,depth))',
        'mix(vec3(.115,.098,.068),vec3(.050,.047,.034),smoothstep(.0,.65,depth))'
      );
      swap('outgoingLight=mix(mix(outgoingLight,sediment,.58)', 'outgoingLight=mix(mix(outgoingLight*.6,sediment,.72)');
    });
  }
}

// Rough grazed marsh: greener where it is low and wet, yellower and worn where it is high and dry.
const TURF = `
  vec3 turfNear=texture2D(turf,surfacePosition.xz/2.5).rgb;
  vec3 turfFar=texture2D(turf,surfacePosition.zx/17.3+.37).rgb;
  float turfWide=grainNoise(surfacePosition.xz*.013+3.0)*.6+grainNoise(surfacePosition.xz*.057)*.4;
  float turfTuft=grainNoise(surfacePosition.xz*.55)*.6+grainNoise(surfacePosition.xz*1.7)*.4;
  vec3 turfColour=turfNear*(.45+.55*turfFar/vec3(.075));
  turfColour*=mix(vec3(.62,.90,.72),vec3(.92,1.06,.98),smoothstep(.28,.72,turfWide))*(.62+.72*turfTuft);
  turfColour=mix(turfColour,turfColour*vec3(.62,.72,.60),1.0-smoothstep(1.0,2.6,surfacePosition.y));
  turfColour=mix(vec3(dot(turfColour,vec3(.3,.6,.1))),turfColour,.74)*vec3(.80,1.0,1.02);`;

function glazing(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 pane; varying vec4 vPane; varying vec3 vGlass;')
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvPane=pane; vGlass=(modelMatrix*vec4(position,1.0)).xyz;'
    );
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <common>',
    `#include <common>
    varying vec4 vPane; varying vec3 vGlass;
    float paneHash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float paneBar(float at,float half_) { float e=fwidth(at); return 1.0-smoothstep(half_-e*.5,half_+e*.7,abs(at)); }`
  );
  surface(
    shader,
    `float woodwork=0.0;
    if (vPane.z>.25 && vPane.w>.25) {
      vec2 at=vPane.xy, size=vPane.zw;
      bool house=size.x<1.6 && size.y<2.4;
      vec2 cells=house?vec2(2.0,size.y>1.1?4.0:2.0):max(vec2(1.0),floor(size/vec2(.42,.55)+.5));
      vec2 cell=size/cells, edge=min(at,size-at);
      float frame=max(paneBar(edge.x,.055),paneBar(edge.y,.06));
      vec2 toBar=abs(fract(at/cell+.5)-.5)*cell;
      float bars=max(paneBar(toBar.x,.013),paneBar(toBar.y,.013));
      if (house) bars=max(bars,paneBar(at.y-size.y*.5,.03));
      woodwork=max(frame,bars);
      vec2 one=floor(at/cell);
      float each=paneHash(one+floor(vGlass.xz*.5));
      // The room is dark; the lintel and one side of the opening keep the light off the glass.
      float reveal=mix(.45,1.0,smoothstep(.0,.22,size.y-at.y))*mix(.7,1.0,smoothstep(.0,.12,at.x));
      float blind=dot(diffuseColor.rgb,vec3(.33));
      vec3 inside=blind>.16?diffuseColor.rgb*.75:vec3(.020,.022,.022)+.018*each;
      inside+=vec3(.045,.040,.030)*(.4+.6*paneHash(one*3.1+7.0))*smoothstep(size.y*.35,.0,at.y); // grime
      vec3 paintwork=mix(vec3(.30,.27,.22),vec3(.085,.075,.060),step(.55,paneHash(floor(vGlass.xz*.11))));
      diffuseColor.rgb=mix(inside,paintwork,woodwork)*reveal;
    } else diffuseColor.rgb*=.35;`
  );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.85,woodwork);'
    )
    .replace(
      '#include <normal_fragment_maps>',
      // Old glass is not flat: every pane tilts the sky a little differently.
      `#include <normal_fragment_maps>
      if (vPane.z>.25) {
        vec2 lean=floor(vPane.xy/.45)+floor(vGlass.xz);
        normal=normalize(normal+(vec3(paneHash(lean),paneHash(lean+5.0),paneHash(lean+11.0))-.5)*.09*(1.0-woodwork));
      }`
    );
}

// The tiles hold each window as bare rectangles. This finds them again and writes, at every corner, the place on the
// pane and its size in metres, so the shader can draw frames and bars at true scale.
export function paneSizes(mesh, group) {
  if (group.shared || group.map || group.roughness !== 0.34) return;
  const g = mesh.geometry,
    P = g.getAttribute('position'),
    N = g.getAttribute('normal'),
    index = g.index.array,
    root = new Uint32Array(P.count).map((_, i) => i);
  const find = (i) => {
    while (root[i] !== i) i = root[i] = root[root[i]];
    return i;
  };
  for (let t = 0; t < index.length; t += 3) {
    const a = find(index[t]);
    root[find(index[t + 1])] = a;
    root[find(index[t + 2])] = a;
  }
  const scale = mesh.scale.x,
    boxes = new Map(),
    out = new Float32Array(P.count * 4);
  for (let i = 0; i < P.count; i++) {
    const r = find(i),
      ny = N.getY(i);
    if (Math.abs(ny) > 0.95) continue; // sills and other level faces
    let b = boxes.get(r);
    if (!b) {
      const nx = N.getX(i),
        nz = N.getZ(i),
        l = Math.hypot(nx, nz);
      boxes.set(r, (b = { ux: nz / l, uz: -nx / l, s: 1 / l, lo: [1e9, 1e9], hi: [-1e9, -1e9] }));
    }
    out[i * 4] = (P.getX(i) * b.ux + P.getZ(i) * b.uz) * scale;
    out[i * 4 + 1] = P.getY(i) * scale * b.s;
    for (const k of [0, 1]) {
      b.lo[k] = Math.min(b.lo[k], out[i * 4 + k]);
      b.hi[k] = Math.max(b.hi[k], out[i * 4 + k]);
    }
  }
  for (let i = 0; i < P.count; i++) {
    const b = boxes.get(find(i));
    if (!b) continue;
    for (const k of [0, 1]) {
      out[i * 4 + k] -= b.lo[k];
      out[i * 4 + 2 + k] = b.hi[k] - b.lo[k];
    }
  }
  g.setAttribute('pane', new THREE.BufferAttribute(out, 4));
}

// Smoke from the works chimneys, all carried one way by a light west-south-west wind. Which chimneys are smoking, and
// how thickly, is invented. One draw call; it drifts only while the picture is being redrawn anyway.
export function chimneySmoke(scene, look, puffs) {
  const n = look.chimneys.length,
    from = new Float32Array(n * puffs * 4),
    kind = new Float32Array(n * puffs * 3),
    chance = (x, k) => {
      const v = Math.sin(x * 12.9898 + k * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
  look.chimneys.forEach(([x, y, z, r], i) => {
    const strength = chance(x + z, 1) < 0.3 ? 0 : 0.4 + 0.6 * chance(x + z, 2);
    for (let k = 0; k < puffs; k++) {
      from.set([x, y, z, r], (i * puffs + k) * 4);
      kind.set([(k + 0.5) / puffs, strength, chance(x + z + k, 3)], (i * puffs + k) * 3);
    }
  });
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('from', new THREE.InstancedBufferAttribute(from, 4));
  g.setAttribute('kind', new THREE.InstancedBufferAttribute(kind, 3));
  g.instanceCount = n * puffs;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), clock: { value: 0 }, steps: { value: puffs } },
    transparent: true,
    depthWrite: false,
    fog: true,
    vertexShader: `
      attribute vec4 from; attribute vec3 kind; uniform float clock; uniform float steps;
      varying vec2 vAt; varying vec4 vPuff;
      #include <fog_pars_vertex>
      void main() {
        float age=fract(kind.x+clock/70.0), way=pow(age,1.7);
        float reach=120.0+140.0*kind.y;
        vec3 centre=from.xyz+vec3(.90,0.0,-.43)*reach*way;
        centre.y+=(10.0+16.0*kind.y)*(1.0-exp(-7.0*way));
        centre+=(vec3(kind.z,fract(kind.z*7.3),fract(kind.z*3.7))-.5)*vec3(9.0,6.0,9.0)*age;
        float size=from.w*1.5+way*(20.0+16.0*kind.y)+age*3.0;
        vAt=position.xy;
        vPuff=vec4(age,kind.y,kind.z*40.0+from.x,smoothstep(0.0,1.0/steps,age));
        vec4 mvPosition=viewMatrix*vec4(centre,1.0);
        mvPosition.xy+=position.xy*size*(kind.y>0.0?1.0:0.0);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec2 vAt; varying vec4 vPuff;
      #include <common>
      #include <fog_pars_fragment>
      float puffHash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float puffNoise(vec2 p) {
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(puffHash(i),puffHash(i+vec2(1,0)),f.x),mix(puffHash(i+vec2(0,1)),puffHash(i+vec2(1,1)),f.x),f.y);
      }
      void main() {
        float cloud=puffNoise(vAt*1.7+vPuff.z)*.6+puffNoise(vAt*4.1+vPuff.z*1.7)*.4;
        float edge=1.0-smoothstep(.05,1.0,length(vAt)+(cloud-.5)*.75);
        float thick=edge*(.35+.65*cloud)*vPuff.y*vPuff.w*pow(1.0-vPuff.x,1.3)*.62;
        if (thick<.004) discard;
        vec3 smoke=mix(vec3(.050,.046,.041),vec3(.20,.19,.175),clamp(vPuff.x*1.5+.25*vAt.y+.2*cloud,0.0,1.0));
        gl_FragColor=vec4(smoke,thick);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  scene.add(mesh);
  let last = 0;
  return (now) => {
    material.uniforms.clock.value += Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
  };
}

// Darkness where surfaces meet: under eaves, in corners, at the foot of walls. For the full tier only. The picture is
// drawn once to a buffer, the nearness of surfaces is read back from its depth, and both are put on the screen.
export function cornerShade(renderer) {
  const size = new THREE.Vector2(),
    drawn = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }),
    shade = new THREE.WebGLRenderTarget(4, 4);
  drawn.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    stage = new THREE.Scene(),
    sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  sheet.frustumCulled = false;
  stage.add(sheet);
  const uniforms = {
    picture: { value: drawn.texture },
    depth: { value: drawn.depthTexture },
    shade: { value: shade.texture },
    pixel: { value: new THREE.Vector2() },
    planes: { value: new THREE.Vector2() },
    spread: { value: new THREE.Vector2() },
  };
  const make = (fragmentShader) =>
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D picture,depth,shade; uniform vec2 pixel,planes,spread;
        float away(vec2 uv) { float d=texture2D(depth,uv).r; return planes.x*planes.y/(planes.y-d*(planes.y-planes.x)); }
        ${fragmentShader}`,
    });
  const find = make(`
    // Snapped to one texel of the full picture: at half size each point falls between four, and rounding drew bands.
    vec3 place(vec2 uv) { uv=(floor(uv/pixel+.01)+.5)*pixel; float z=away(uv); return vec3((uv*2.0-1.0)*spread*z,-z); }
    void main() {
      vec3 here=place(vUv);
      if (-here.z>420.0) { gl_FragColor=vec4(1.0); return; }
      vec3 r=place(vUv+vec2(pixel.x,0.0))-here, l=here-place(vUv-vec2(pixel.x,0.0));
      vec3 u=place(vUv+vec2(0.0,pixel.y))-here, d=here-place(vUv-vec2(0.0,pixel.y));
      vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
      float turn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;
      float shut=0.0;
      for (int i=0;i<14;i++) {
        float k=(float(i)+.5)/14.0, a=turn+float(i)*2.39996, metres=2.6*k*k+.12;
        vec2 step_=vec2(cos(a),sin(a))*metres/(-here.z*spread)*.5;
        step_*=min(1.0,.09/max(length(step_),1e-5));
        vec3 to=place(vUv+step_)-here;
        float far_=length(to);
        shut+=max(0.0,dot(n,to)/max(far_,.02)-.10-.0006*-here.z/max(far_,.1))*(1.0-smoothstep(1.4,4.5,far_));
      }
      float open=1.0-clamp(shut/14.0*2.3,0.0,.85);
      gl_FragColor=vec4(vec3(mix(open,1.0,smoothstep(120.0,420.0,-here.z))),1.0);
    }`);
  const join = make(`
    void main() {
      float z=away(vUv), sum=0.0, weight=1e-4;
      for (int y=-2;y<2;y++) for (int x=-2;x<2;x++) {
        vec2 at=vUv+(vec2(float(x),float(y))+.5)*pixel*2.0;
        float w=exp(-abs(away(at)-z)/(.04*z+.02));
        sum+=texture2D(shade,at).r*w; weight+=w;
      }
      vec3 c=texture2D(picture,vUv).rgb*mix(vec3(.10,.085,.07),vec3(1.0),weight>.01?sum/weight:1.0);
      gl_FragColor=vec4(c,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;
    }`);
  return {
    render(scene, camera) {
      renderer.getDrawingBufferSize(size);
      if (drawn.width !== size.x || drawn.height !== size.y) {
        drawn.setSize(size.x, size.y);
        shade.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
        uniforms.pixel.value.set(1 / size.x, 1 / size.y);
      }
      uniforms.planes.value.set(camera.near, camera.far);
      const up = Math.tan((camera.fov * Math.PI) / 360);
      uniforms.spread.value.set(up * camera.aspect, up);
      renderer.setRenderTarget(drawn);
      renderer.render(scene, camera);
      sheet.material = find;
      renderer.setRenderTarget(shade);
      renderer.render(stage, flat);
      sheet.material = join;
      renderer.setRenderTarget(null);
      renderer.render(stage, flat);
    },
    // Makes the scene's shaders ready for the picture they are drawn into here
    prepare(scene, camera) {
      renderer.setRenderTarget(drawn);
      const ready = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      return ready;
    },
    dispose() {
      for (const t of [drawn.depthTexture, drawn, shade, find, join, sheet.geometry]) t.dispose();
    },
  };
}
