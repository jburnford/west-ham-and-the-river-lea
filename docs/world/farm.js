// The farm at South Ockendon, 16 km east of this landscape, where men out of work were sent from 1906. A place of its own,
// shown in place of the landscape. Rebuilt after two photographs in the Distress Committee's third report ("Water-service
// trenching" and "Hay and pea-bine stacking at the farm colony") and, for the sheds, one in its second. The trench, the
// stack, the loads and the horse follow them. How far apart they stood, and where each man is, are ours.
import { createRandom } from '../lib/prng.js';
import { growTree } from './trees.js';
import { makeMen } from './men.js';

export const FARM = [1830, 10, -3330]; // where the reader stands meanwhile, in the landscape's own metres
const SUN = [0.62, 0.62, 0.48],
  RICK = [31, -33, 0.42], // x, z and the way its near end points
  TRENCH_END = -37;

export function layOutFarm({ THREE, tier, environment, shadowSize }) {
  const scene = new THREE.Scene(),
    farm = new THREE.Group(),
    fine = tier === 'full',
    rnd = createRandom(1906),
    owned = [],
    keep = (o) => (owned.push(o), o),
    mix = (a, b, t) => a + (b - a) * t,
    step = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    },
    rough = (x, z) =>
      Math.sin(x * 1.7 + z * 0.9) * Math.cos(z * 1.3 - x * 0.6) + 0.6 * Math.sin(x * 4.1 - z * 3.3) + 0.35 * Math.sin(x * 9.2 + z * 7.7); // prettier-ignore
  farm.position.set(...FARM);
  scene.add(farm);

  /* ---------- Air: a bright day in early summer ---------- */
  const NOISE = `
    float fHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float fNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(fHash(i),fHash(i+vec2(1,0)),f.x),mix(fHash(i+vec2(0,1)),fHash(i+vec2(1,1)),f.x),f.y);}
    float fCloud(vec2 p){return fNoise(p)*.5+fNoise(p*2.1+3.)*.26+fNoise(p*4.3+7.)*.14+fNoise(p*8.9)*.1;}`,
    HAZE = 'vec3(.60,.66,.69)';
  const dome = new THREE.Mesh(
    keep(new THREE.BoxGeometry(2, 2, 2)),
    keep(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        vertexShader: `varying vec3 vTo;
        void main() { vTo=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*100.0,1.0); }`,
        fragmentShader: `varying vec3 vTo; ${NOISE}
        void main() {
          vec3 to=normalize(vTo);
          float up=max(to.y,0.);
          vec3 sky=mix(${HAZE},vec3(.20,.34,.56),1.-exp(-up*3.4));
          vec2 at=to.xz/(up+.16);
          float cloud=smoothstep(.47,.72,fCloud(at*1.25+2.))*smoothstep(.015,.2,up);
          sky=mix(sky,vec3(.80,.81,.80)-.16*fCloud(at*2.6+5.),cloud*.82);
          gl_FragColor=vec4(sky,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      })
    )
  );
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);
  scene.environment = environment;
  scene.environmentIntensity = 0.4;
  scene.add(new THREE.HemisphereLight('#cfe0f2', '#6f6a4c', 1.5));
  const key = new THREE.DirectionalLight('#fff0d6', 3.9);
  key.target.position.set(FARM[0] + 12, FARM[1], FARM[2] - 15);
  key.position.copy(key.target.position).add(new THREE.Vector3(...SUN).normalize().multiplyScalar(150));
  key.castShadow = shadowSize > 0;
  key.shadow.mapSize.set(shadowSize || 256, shadowSize || 256);
  Object.assign(key.shadow.camera, { left: -48, right: 48, top: 42, bottom: -42, near: 1, far: 320 });
  key.shadow.normalBias = 0.05;
  key.shadow.bias = -0.0004;
  scene.add(key, key.target);

  // Every surface here fades into this sky, not into London's smoke. `paint` may set diffuseColor from `spot`, in farm metres.
  const surface = (options, paint = '', tag = '') => {
    const m = options.isMaterial ? options : new THREE.MeshStandardMaterial({ roughness: 1, ...options });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 spot;').replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 spotted=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          spotted=instanceMatrix*spotted;
        #endif
        spot=(modelMatrix*spotted).xyz-vec3(${FARM.map((n) => n.toFixed(1))});`
      );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 spot;${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${paint}`)
        // small leaves and stalks are lit from above whichever way they face
        .replace('#include <normal_fragment_maps>', /tuft|stalk/.test(tag) ? 'normal=normalize((viewMatrix*vec4(.1,1.,.1,0.)).xyz);' : '#include <normal_fragment_maps>')
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          float gone=length(spot+vec3(${FARM.map((n) => n.toFixed(1))})-cameraPosition);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,${HAZE},1.-exp(-pow(gone/620.,1.25)));`
        );
    };
    m.customProgramCacheKey = () => `farm-${tag}`;
    return keep(m);
  };
  const show = (geometry, material, shadow = true) => {
    const mesh = new THREE.Mesh(keep(geometry), material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    farm.add(mesh);
    return mesh;
  };

  /* ---------- The field, with the trench cut through it ---------- */
  const spoil = (x, z) => {
      const along = step(TRENCH_END - 1, TRENCH_END + 3, z);
      return (
        along *
        (0.34 * step(-3.6, -1.5, x) * (1 - step(-0.85, -0.42, x)) + 0.3 * step(0.42, 0.9, x) * (1 - step(1.3, 2.4, x)))
      );
    },
    top = (x, z) => {
      const heap = spoil(x, z),
        far = step(60, 300, Math.hypot(x, z));
      return heap * (1 + 0.33 * rough(x, z)) + 0.035 * rough(x * 0.7, z * 0.7) + far * 1.6 * Math.sin(x * 0.008 + 1) * Math.sin(z * 0.009);
    },
    // Freshly begun at the far end, and deep enough behind to stand in to the waist
    depth = (z) => 1.12 * step(TRENCH_END, TRENCH_END + 2.5, z);
  {
    const spread = (from, to, first, grow) => {
        const out = [];
        for (let v = from, d = first; v < to; v += d, d *= grow) out.push(v);
        return [...out, to];
      },
      side = [0.5, 0.62, 0.8, 1.0, 1.25, 1.5, 1.8, 2.1, 2.5, 2.9, 3.3, 3.8, ...spread(4.4, 1100, 0.9, 1.17)],
      xs = [...side.map((v) => -v).reverse(), -0.44, -0.37, 0, 0.37, 0.44, ...side],
      zs = [...spread(48, 1100, 2, 1.25).map((v) => -v).reverse()];
    for (let z = -47.6; z < 16; z += fine ? 0.4 : 0.7) zs.push(z);
    zs.push(...spread(16.5, 1100, 1.5, 1.3));
    const position = [],
      index = [];
    for (const z of zs)
      xs.forEach((x, i) => {
        const cut = Math.abs(x) < 0.4,
          lip = Math.abs(x) < 0.6 && Math.abs(x) > 0.3 ? 0.05 * rough(z * 0.8, x > 0 ? 4 : 9) : 0;
        position.push(x + lip, cut ? top(Math.sign(x) * 0.46, z) - depth(z) + 0.03 * rough(z, x * 5) : top(x, z), z);
      });
    for (let j = 0; j + 1 < zs.length; j++)
      for (let i = 0; i + 1 < xs.length; i++) {
        const a = j * xs.length + i,
          b = a + xs.length;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const [rx, rz] = RICK;
    show(
      g,
      surface(
        {},
        `
      vec2 p=spot.xz;
      float clod=fNoise(p*.5)*.2+fNoise(p*3.3)*.2+smoothstep(.25,.75,fNoise(p*11.))*.35+fNoise(p*27.)*.25;
      float wide=fCloud(p*.03);
      vec3 soil=mix(vec3(.07,.050,.032),vec3(.30,.235,.155),clod*clod*1.35);
      vec3 crop=mix(vec3(.07,.078,.032),vec3(.215,.205,.105),fNoise(p*1.4)*.3+fNoise(p*7.)*.35+fNoise(p*29.)*.35);
      crop=mix(crop,soil,.42*smoothstep(.45,.7,fNoise(p*3.1+9.)));
      vec3 far=mix(vec3(.115,.13,.058),vec3(.27,.245,.13),smoothstep(.35,.65,wide));
      float away=length(p-vec2(8.,-12.));
      vec3 land=mix(crop,far,smoothstep(45.,130.,away));
      // grass, and the worn track past the stack
      float grass=smoothstep(8.5,11.5,p.x+1.4*fNoise(p*.4)+.12*(p.y+20.));
      vec3 turf=mix(vec3(.075,.092,.034),vec3(.25,.235,.115),fNoise(p*1.3)*.3+fNoise(p*7.)*.3+fNoise(p*vec2(31.,23.))*.4);
      land=mix(land,turf,grass*(1.-smoothstep(70.,150.,away)));
      vec2 way=p-vec2(${(rx - 8).toFixed(1)},${(rz + 14).toFixed(1)});
      float track=abs(way.y-way.x*.18-1.8*sin(way.x*.06))+1.2*(fNoise(p*.7)-.5);
      vec3 worn=mix(vec3(.27,.225,.15),vec3(.42,.36,.255),clod);
      land=mix(land,worn,(1.-smoothstep(1.7,3.1,track))*(1.-smoothstep(90.,170.,away))*smoothstep(5.,9.,p.x));
      // litter of straw round the stack
      float near=length((p-vec2(${rx.toFixed(1)},${rz.toFixed(1)}))*vec2(1.,.75));
      land=mix(land,vec3(.44,.37,.21)*(.7+.5*fNoise(p*vec2(14.,5.))),.85*(1.-smoothstep(9.,13.5,near+2.5*fNoise(p*1.1))));
      // what came out of the trench
      float along=smoothstep(${(TRENCH_END - 1).toFixed(1)},${(TRENCH_END + 3).toFixed(1)},p.y);
      float heap=along*(smoothstep(-4.4,-2.6,p.x+.9*(fNoise(p*1.3)-.5))*(1.-smoothstep(1.9,3.,p.x+.9*(fNoise(p*1.1)-.5))));
      land=mix(land,soil*(p.x>0.?.78:1.12),heap);
      land=mix(land,vec3(.07,.05,.033)*(.7+.6*clod),smoothstep(-.12,-.5,spot.y)*(1.-smoothstep(.6,.8,abs(p.x))));
      diffuseColor.rgb=land;`,
        'field'
      ),
      false
    );
  }

  // Clods along the trench
  {
    const n = { full: 6000, phone: 1800, light: 800 }[tier],
      clods = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 1)), surface({ flatShading: true }, '', 'clod'), n),
      at = new THREE.Object3D(),
      tint = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const left = rnd() < 0.62,
        x = left ? -0.5 - Math.pow(rnd(), 1.3) * 3.2 : 0.5 + Math.pow(rnd(), 1.2) * 2.2,
        z = 11 - Math.pow(rnd(), 1.25) * 48,
        r = 0.014 + Math.pow(rnd(), 4) * 0.055;
      at.position.set(x, top(x, z) + r * 0.25, z);
      at.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      at.scale.set(r * (1 + rnd() * 0.7), r * 0.8, r * (1 + rnd() * 0.5));
      at.updateMatrix();
      clods.setMatrixAt(i, at.matrix);
      const v = (left ? 0.15 : 0.1) * (0.55 + rnd() * 0.9);
      clods.setColorAt(i, tint.setRGB(v * 1.25, v, v * 0.68));
    }
    clods.castShadow = fine;
    clods.receiveShadow = true;
    owned.push(clods);
    farm.add(clods);
  }

  /* ---------- Shapes: tubes, boards and wheels, gathered with their colours ---------- */
  function gather() {
    const position = [],
      normal = [],
      color = [],
      tint = new THREE.Color(),
      v = new THREE.Vector3(),
      put = (g, m, hue) => {
        const flat = g.index ? g.toNonIndexed() : g;
        if (m) flat.applyMatrix4(m);
        tint.set(hue);
        position.push(...flat.attributes.position.array);
        normal.push(...flat.attributes.normal.array);
        for (let i = 0; i < flat.attributes.position.count; i++) color.push(tint.r, tint.g, tint.b);
      };
    return {
      put,
      // rings along a path in the plane of y and z: [z, y, half width, half depth]
      tube(rings, hue, x = 0, round = 12) {
        const p = [],
          index = [];
        rings.forEach(([z, y, rx, ry], i) => {
          const a = rings[Math.max(0, i - 1)],
            b = rings[Math.min(rings.length - 1, i + 1)],
            k = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
            [tz, ty] = [(b[0] - a[0]) / k, (b[1] - a[1]) / k];
          for (let j = 0; j < round; j++) {
            const t = (j / round) * Math.PI * 2;
            p.push(x + Math.cos(t) * rx, y + Math.sin(t) * ry * tz, z - Math.sin(t) * ry * ty);
          }
        });
        for (let i = 0; i + 1 < rings.length; i++)
          for (let j = 0; j < round; j++) {
            const a = i * round + j,
              b = i * round + ((j + 1) % round);
            index.push(a, b, a + round, b, b + round, a + round);
          }
        for (const [end, turned] of [
          [0, true],
          [rings.length - 1, false],
        ])
          for (let j = 1; j + 1 < round; j++) {
            const o = end * round;
            turned ? index.push(o, o + j + 1, o + j) : index.push(o, o + j, o + j + 1);
          }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setIndex(index);
        g.computeVertexNormals();
        put(g, null, hue);
      },
      bar(a, b, wide, thick, hue) {
        const at = new THREE.Object3D();
        at.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
        at.lookAt(...b);
        at.scale.set(wide, thick, v.set(...b).sub(new THREE.Vector3(...a)).length());
        at.updateMatrix();
        put(new THREE.BoxGeometry(1, 1, 1), at.matrix, hue);
      },
      wheel(x, r, z, hue) {
        const m = () => new THREE.Matrix4().setPosition(x, r, z);
        put(new THREE.TorusGeometry(r - 0.05, 0.05, 5, 24).rotateY(Math.PI / 2), m(), hue);
        put(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 9).rotateZ(Math.PI / 2), m(), hue);
        for (let i = 0; i < 6; i++) put(new THREE.BoxGeometry(0.05, r * 1.9, 0.06).rotateX((i / 6) * Math.PI), m(), hue);
      },
      done() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
        return g;
      },
    };
  }
  const painted = surface({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }, '', 'painted'),
    yard = new THREE.Group(); // the stack and all that stands about it; its near end faces +z
  yard.position.set(RICK[0], 0, RICK[1]);
  yard.rotation.y = -RICK[2];
  farm.add(yard);
  const inYard = (geometry, material) => {
    const m = show(geometry, material);
    yard.add(m);
    return m;
  };

  /* ---------- Hay ---------- */
  const straw = (tag, dark, pale) =>
      surface(
        { side: THREE.DoubleSide },
        `vec2 lie=vec2((spot.x*.8+spot.z*.6)+.25*spot.y,spot.y)+.35*fNoise(spot.xz*1.7+spot.y);
        float wisp=fNoise(lie*vec2(21.,3.2))*.42+fNoise(lie*vec2(47.,8.)+4.)*.28+fNoise(vec2(spot.x-spot.z,spot.y)*1.3)*.3;
        diffuseColor.rgb=mix(vec3(${dark}),vec3(${pale}),smoothstep(.2,.8,wisp));`,
        tag
      ),
    hay = straw('hay', '.17,.135,.065', '.52,.435,.25'),
    bine = straw('bine', '.085,.075,.034', '.33,.29,.145'),
    heaps = [];
  const rumple = (x, y, z) =>
    0.55 * Math.sin(x * 1.1 + y * 0.7) * Math.cos(z * 0.9 - y * 0.5) + 0.3 * Math.sin(x * 2.7 - z * 2.2 + y * 1.9) + 0.18 * Math.sin(x * 6.1 + y * 5.3) * Math.cos(z * 5.7); // prettier-ignore
  // The stack: rings from end to end, each a wall, an eave and a roof. Its near end is a steep gable.
  {
    const L = 17,
      W = 8.4,
      EAVE = 3.5,
      RIDGE = 8.1,
      round = [];
    for (let i = 0; i <= 26; i++) {
      const t = (i / 26) * 2 - 1, // from one foot over the ridge to the other
        a = Math.abs(t),
        s = Math.sign(t);
      round.push(
        a > 0.62
          ? [s * mix(0.5, 0.43, (a - 0.62) / 0.38), 1 - (a - 0.62) / 0.38, 0]
          : [s * 0.5 * Math.pow(a / 0.62, 0.95), 1, 1 - Math.pow(a / 0.62, 1.55)]
      );
    }
    const position = [],
      index = [],
      rings = [];
    for (let i = 0; i <= 44; i++) rings.push([mix(-L / 2, L / 2, i / 44), 1]);
    rings.unshift([-L / 2 - 0.15, 0.55], [-L / 2 - 0.2, 0.02]);
    rings.sort((a, b) => a[0] - b[0]);
    rings.push([L / 2 + 0.3, 0.9], [L / 2 + 0.42, 0.55], [L / 2 + 0.45, 0.02]);
    for (const [z, size] of rings) {
      const roof = step(0, 4.4, z + L / 2 + 0.4) * mix(0.82, 1, step(-0.4, 1.6, L / 2 - z)),
        wide = W * mix(0.9, 1, step(0, 1.4, L / 2 - Math.abs(z)));
      for (const [x, wall, up] of round) {
        const y = wall * EAVE + up * (RIDGE - EAVE) * roof,
          px = x * wide,
          k = 1 + 0.045 * rumple(px, y, z);
        position.push(px * size * k, Math.max(-0.1, mix(EAVE * 0.8, y * k, size)), z + 0.1 * rumple(z, px, y));
      }
    }
    const n = round.length;
    for (let i = 0; i + 1 < rings.length; i++)
      for (let j = 0; j + 1 < n; j++) index.push(i * n + j, i * n + j + 1, (i + 1) * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j); // prettier-ignore
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    inYard(g, hay);
    heaps.push([g, 1, [0, 0, 0]]);
  }
  // A load or a loose heap: a ball drawn out towards a box
  const heap = ([x, y, z], [a, b, c], square, material, share, turn = 0) => {
    const g = new THREE.SphereGeometry(1, fine ? 64 : 36, fine ? 40 : 24),
      p = g.attributes.position,
      power = (v) => Math.sign(v) * Math.pow(Math.abs(v), square);
    for (let i = 0; i < p.count; i++) {
      const [u, v, w] = [p.getX(i), p.getY(i), p.getZ(i)].map(power),
        k = 1 + 0.09 * rumple(u * a + x, v * b * 1.4, w * c + z),
        [s, t] = [Math.cos(turn), Math.sin(turn)];
      p.setXYZ(i, x + (u * a * s + w * c * t) * k, y + v * b * k, z + (w * c * s - u * a * t) * k);
    }
    g.computeVertexNormals();
    inYard(g, material);
    heaps.push([g, share, material === bine]);
  };
  const FRONT = 8.5; // where the near end of the stack stands
  heap([3.3, 2.75, FRONT + 2.4], [3.9, 1.65, 1.75], 0.62, bine, 0.8, 0.12); // the big load, on a wagon
  heap([-3.2, 2.0, FRONT + 2.0], [2.2, 1.45, 1.5], 0.66, bine, 0.55, -0.2); // the smaller load, on a cart
  heap([0, 1.9, FRONT + 0.6], [3.6, 1.7, 1.3], 0.7, hay, 0.4); // the open edge of the stack, where the men stand
  heap([6.7, 0.25, FRONT + 4.6], [2.5, 0.85, 1.7], 0.9, hay, 0.35, 0.3); // pitched off on to the ground
  heap([-5.9, 0.2, FRONT + 1.5], [1.8, 1.35, 2.3], 0.9, hay, 0.35);

  // Loose stalks, standing off every heap
  {
    const blade = keep(new THREE.BufferGeometry()),
      n = { full: 22000, phone: 7000, light: 3000 }[tier];
    blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.012, 0, 0, 0.012, 0, 0, 0.03, 0.42, 0.05, -0.005, 0.3, 0.02], 3)); // prettier-ignore
    blade.setIndex([0, 1, 2, 0, 2, 3]);
    blade.computeVertexNormals();
    const areas = heaps.map(([, share]) => share),
      whole = areas.reduce((a, b) => a + b),
      stalks = new THREE.InstancedMesh(blade, surface({ color: '#ffffff', side: THREE.DoubleSide }, '', 'stalk'), n),
      at = new THREE.Object3D(),
      way = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0),
      tint = new THREE.Color();
    let i = 0;
    heaps.forEach(([g, share, green]) => {
      const p = g.attributes.position,
        m = g.attributes.normal,
        end = Math.min(n, i + Math.round((n * share) / whole));
      for (; i < end; i++) {
        let k = 0;
        do k = Math.floor(rnd() * p.count);
        while (p.getY(k) < 0.05 && rnd() < 0.95);
        const j = Math.min(p.count - 1, k + 1),
          t = rnd();
        at.position.set(mix(p.getX(k), p.getX(j), t), mix(p.getY(k), p.getY(j), t), mix(p.getZ(k), p.getZ(j), t));
        if (Math.hypot(p.getX(k) - p.getX(j), p.getZ(k) - p.getZ(j)) > 1.5) at.position.set(p.getX(k), p.getY(k), p.getZ(k)); // prettier-ignore
        way.set(m.getX(k), m.getY(k), m.getZ(k));
        if (way.y < -0.2) way.y = -0.2;
        way.multiplyScalar(0.75).add(new THREE.Vector3(rnd() * 2 - 1, rnd() * 1.4 - 1, rnd() * 2 - 1)).normalize();
        at.quaternion.setFromUnitVectors(up, way);
        at.scale.setScalar(0.32 + rnd() * 0.55);
        at.updateMatrix();
        stalks.setMatrixAt(i, at.matrix);
        const v = 0.45 + rnd() * 0.75;
        stalks.setColorAt(i, green === true ? tint.setRGB(0.36 * v, 0.31 * v, 0.15 * v) : tint.setRGB(0.56 * v, 0.47 * v, 0.27 * v)); // prettier-ignore
      }
    });
    stalks.count = i;
    stalks.receiveShadow = true;
    owned.push(stalks);
    yard.add(stalks);
  }

  /* ---------- The wagon, the cart, the ladder and the horse ---------- */
  {
    const k = gather(),
      paint = '#4c4a35',
      iron = '#3a352e',
      z = FRONT + 2.4;
    // the wagon lies along x: wheels are turned to match
    const turned = (x, r, d) => {
      const m = new THREE.Matrix4().setPosition(x, r, z + d);
      k.put(new THREE.TorusGeometry(r - 0.05, 0.055, 5, 24), m, iron);
      k.put(new THREE.CylinderGeometry(0.12, 0.12, 0.28, 9).rotateX(Math.PI / 2), m, iron);
      for (let i = 0; i < 6; i++) k.put(new THREE.BoxGeometry(0.05, r * 1.9, 0.06).rotateZ((i / 6) * Math.PI), m, iron);
    };
    for (const d of [-0.95, 0.95]) {
      turned(1.6, 0.5, d);
      turned(5.0, 0.66, d);
    }
    k.bar([0.3, 1.02, z], [6.4, 1.02, z], 1.9, 0.12, paint);
    for (const d of [-0.95, 0.95]) k.bar([0.3, 1.2, z + d], [6.4, 1.2, z + d], 0.05, 0.34, paint);
    k.bar([1.6, 0.5, z - 0.95], [1.6, 0.5, z + 0.95], 0.12, 0.12, iron);
    k.bar([5, 0.66, z - 0.95], [5, 0.66, z + 0.95], 0.12, 0.12, iron);
    // the cart, tipped on its shafts
    const c = [-3.6, FRONT + 2.2];
    for (const d of [-0.95, 0.95]) {
      const m = new THREE.Matrix4().setPosition(c[0], 0.72, c[1] + d);
      k.put(new THREE.TorusGeometry(0.67, 0.055, 5, 26), m, iron);
      k.put(new THREE.CylinderGeometry(0.12, 0.12, 0.28, 9).rotateX(Math.PI / 2), m, iron);
      for (let i = 0; i < 6; i++) k.put(new THREE.BoxGeometry(0.05, 1.36, 0.06).rotateZ((i / 6) * Math.PI), m, iron);
      k.bar([c[0] + 1.3, 1.0, c[1] + d * 0.8], [c[0] - 3.4, 0.62, c[1] + d * 0.62], 0.09, 0.1, '#6b5f45');
      k.bar([c[0] + 1.3, 1.25, c[1] + d * 0.85], [c[0] - 1.2, 1.1, c[1] + d * 0.85], 0.05, 0.45, paint);
    }
    k.bar([c[0] - 3.1, 0, c[1]], [c[0] - 3.1, 0.66, c[1]], 0.1, 0.1, '#6b5f45');
    k.bar([c[0] - 3.1, 0.62, c[1] - 0.7], [c[0] - 3.1, 0.62, c[1] + 0.7], 0.1, 0.08, '#6b5f45');
    k.bar([c[0] + 1.3, 1.0, c[1]], [c[0] - 1.2, 0.86, c[1]], 1.6, 0.08, paint);
    // the ladder, up the gable to the ridge
    const foot = [0.9, 3.3, FRONT + 1.15],
      head = [0.55, 8.0, FRONT - 0.15];
    for (const d of [-0.2, 0.2]) k.bar([foot[0] + d, foot[1], foot[2]], [head[0] + d, head[1], head[2]], 0.05, 0.07, '#a08d68'); // prettier-ignore
    for (let i = 1; i < 17; i++) {
      const p = foot.map((v, j) => mix(v, head[j], i / 17));
      k.bar([p[0] - 0.2, p[1], p[2]], [p[0] + 0.2, p[1], p[2]], 0.035, 0.035, '#a08d68');
    }
    inYard(k.done(), painted);
  }
  {
    const k = gather(),
      coat = '#33261d',
      dark = '#1f1814',
      strap = '#b9ad95',
      n = fine ? 16 : 10;
    k.tube([[-1.08, 1.2, 0.06, 0.1], [-1.03, 1.22, 0.2, 0.24], [-0.88, 1.25, 0.31, 0.35], [-0.62, 1.27, 0.355, 0.39], [-0.25, 1.2, 0.35, 0.37], [0.12, 1.16, 0.355, 0.37], [0.42, 1.2, 0.34, 0.39], [0.66, 1.22, 0.29, 0.37], [0.82, 1.2, 0.2, 0.26], [0.9, 1.18, 0.07, 0.12]], coat, 0, n); // prettier-ignore
    k.tube([[0.5, 1.28, 0.19, 0.36], [0.72, 1.48, 0.15, 0.3], [0.92, 1.67, 0.115, 0.23], [1.06, 1.82, 0.1, 0.18], [1.14, 1.9, 0.07, 0.1]], coat, 0, n); // prettier-ignore
    k.tube([[1.02, 1.9, 0.08, 0.1], [1.13, 1.83, 0.115, 0.155], [1.25, 1.71, 0.1, 0.14], [1.38, 1.56, 0.072, 0.1], [1.47, 1.45, 0.072, 0.088], [1.52, 1.39, 0.045, 0.055]], coat, 0, n); // prettier-ignore
    for (const s of [-1, 1]) {
      k.tube([[1.03, 1.95, 0.03, 0.035], [1.05, 2.03, 0.034, 0.03], [1.07, 2.11, 0.006, 0.006]], coat, s * 0.065, 6); // ears
      const f = s > 0 ? 0 : 0.14;
      k.tube([[0.5, 1.15, 0.1, 0.17], [0.52 + f * 0.4, 0.86, 0.088, 0.115], [0.54 + f * 0.8, 0.62, 0.066, 0.075], [0.545 + f * 0.8, 0.54, 0.068, 0.075], [0.53 + f, 0.42, 0.045, 0.052], [0.53 + f, 0.24, 0.05, 0.062], [0.56 + f, 0.13, 0.082, 0.092], [0.6 + f, 0.07, 0.088, 0.1], [0.62 + f, 0, 0.092, 0.115]], coat, s * 0.17, 9); // prettier-ignore
      const b = s > 0 ? -0.12 : 0.06;
      k.tube([[-0.72, 1.25, 0.13, 0.29], [-0.72, 0.98, 0.125, 0.235], [-0.7 + b * 0.4, 0.78, 0.09, 0.14], [-0.8 + b * 0.8, 0.62, 0.062, 0.085], [-0.86 + b, 0.54, 0.058, 0.078], [-0.83 + b, 0.4, 0.045, 0.055], [-0.8 + b, 0.24, 0.05, 0.065], [-0.77 + b, 0.13, 0.085, 0.095], [-0.73 + b, 0.07, 0.09, 0.1], [-0.71 + b, 0, 0.094, 0.115]], coat, s * 0.18, 9); // prettier-ignore
      k.bar([s * 0.36, 1.12, 0.45], [s * 0.36, 0.98, -0.9], 0.02, 0.05, strap); // traces
    }
    k.tube([[-1.03, 1.42, 0.05, 0.05], [-1.14, 1.34, 0.075, 0.075], [-1.2, 1.1, 0.095, 0.09], [-1.2, 0.82, 0.085, 0.08], [-1.17, 0.6, 0.03, 0.03]], dark, 0, 8); // prettier-ignore
    k.tube([[0.48, 1.62, 0.03, 0.05], [0.68, 1.78, 0.03, 0.08], [0.88, 1.93, 0.028, 0.08], [1.03, 2.0, 0.02, 0.05]], dark, 0, 6); // the mane
    // collar, saddle and breeching
    const band = (at, y, rx, ry, tilt, r, hue) =>
      k.put(new THREE.TorusGeometry(1, r, 6, 26), new THREE.Matrix4().compose(new THREE.Vector3(0, y, at), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0)), new THREE.Vector3(rx, ry, 1)), hue); // prettier-ignore
    band(0.64, 1.36, 0.24, 0.4, 0.5, 0.075, '#4a3527');
    band(0.69, 1.38, 0.23, 0.39, 0.5, 0.03, strap);
    band(0.05, 1.17, 0.365, 0.385, 0, 0.028, strap);
    band(-0.62, 1.27, 0.365, 0.4, 0.15, 0.022, strap);
    k.bar([0, 1.6, 0.4], [0, 1.67, -0.7], 0.05, 0.015, strap);
    const horse = inYard(k.done(), painted);
    horse.position.set(1.6, 0, FRONT + 8.6);
    horse.rotation.y = -2.2;
    horse.scale.setScalar(1.04);
  }

  /* ---------- The sheds, after the photograph of the midday rest ---------- */
  {
    const k = gather(),
      wall = '#a9a69a',
      roof = '#8d8f8b',
      brick = '#8a6450',
      board = '#4b4038',
      tile = '#6e5145',
      gable = (x, w, l, eave, ridge, side, over, from = 0) => {
        const hw = w / 2,
          face = (z, y0, y1, hue) => {
            const s = new THREE.Shape([[-hw, y0], [hw, y0], [hw, Math.max(y0, eave)], [0, y1], [-hw, Math.max(y0, eave)]].map((p) => new THREE.Vector2(...p))); // prettier-ignore
            k.put(new THREE.ShapeGeometry(s), new THREE.Matrix4().setPosition(x, 0, z), hue);
          };
        for (const z of [0, -l]) face(z, from, ridge, side);
        for (const s of [-1, 1]) {
          k.bar([x + s * hw, (from + eave) / 2, 0], [x + s * hw, (from + eave) / 2, -l], 0.1, eave - from, side);
          const a = Math.atan2(ridge - eave, hw),
            m = new THREE.Matrix4().makeRotationZ(-s * a).setPosition(x + (s * hw) / 2, (eave + ridge) / 2 + 0.08, -l / 2); // prettier-ignore
          k.put(new THREE.BoxGeometry(Math.hypot(hw, ridge - eave) + 0.5, 0.12, l + 0.6), m, over);
        }
      };
    gable(0, 12, 22, 3, 6, wall, roof);
    gable(0, 3.4, 20, 6.3, 7.2, wall, roof, 5); // the raised vents along its ridge
    gable(12.5, 9, 16, 2.8, 4.6, wall, roof);
    gable(21, 8, 10, 3.6, 7, brick, tile);
    k.bar([21, 5, 0.06], [21, 5, 0.12], 5.2, 1.6, board);
    for (const x of [-3, 0, 3]) k.bar([x, 1.7, 0.05], [x, 1.7, 0.1], 2.4, 1.5, '#3c3d3a');
    k.bar([21, 1.5, 0.05], [21, 1.5, 0.12], 2, 2.8, board);
    const sheds = show(k.done(), painted);
    sheds.position.set(-6, 0, -112);
    sheds.rotation.y = 0.35;
  }

  /* ---------- Trees and hedges ---------- */
  {
    const tree = keep(growTree(THREE, rnd, { full: 150, phone: 60, light: 34 }[tier])),
      places = []; // x, z, width, height, how much is sunk in the ground
    places.push([-15, -84, 13, 19, 0], [-13.5, -86, 10, 11, 0.25], [9, -102, 12, 15, 0.04], [-52, -96, 14, 15, 0], [68, -74, 14, 14, 0], [72, -60, 11, 9, 0.3]); // prettier-ignore
    const row = (a, b, n, hedge, tall) => {
      for (let i = 0; i < n; i++) {
        const t = (i + rnd() * 0.7) / n,
          h = (hedge ? 3.4 : tall) * (0.75 + rnd() * 0.5);
        places.push([mix(a[0], b[0], t) + rnd() * 3, mix(a[1], b[1], t) + rnd() * 3, hedge ? 7.5 : h * (0.6 + rnd() * 0.25), h, hedge ? 0.42 : 0.06]); // prettier-ignore
      }
    };
    const thin = fine ? 1 : 0.6;
    row([-230, -118], [240, -190], 120 * thin, true);
    row([-230, -122], [240, -194], 44 * thin, false, 12);
    row([-140, 60], [-110, -118], 50 * thin, true);
    row([-140, 60], [-110, -118], 11, false, 13);
    row([64, -52], [150, -100], 26, true);
    row([150, 60], [150, -120], 40 * thin, true);
    row([150, 60], [150, -120], 12, false, 12);
    row([-150, 90], [150, 80], 60 * thin, true);
    row([-420, -330], [430, -360], 60 * thin, false, 16);
    const at = new THREE.Object3D(),
      tint = new THREE.Color(),
      sets = [
        [tree.crown, surface(tree.leaf, '', 'leaf')],
        [tree.heart, surface({ color: '#2c3a18' }, '', 'heart')],
        [tree.trunk, surface(tree.bark, '', 'bark')],
      ].map(([g, m]) => new THREE.InstancedMesh(g, m, places.length));
    tree.leaf.color.set('#76874a');
    places.forEach(([x, z, w, h, sunk], i) => {
      at.position.set(x, top(x, z) - h * sunk, z);
      at.rotation.y = rnd() * 6.3;
      at.scale.set(w, h, w);
      at.updateMatrix();
      sets.forEach((m) => m.setMatrixAt(i, at.matrix));
      sets[0].setColorAt(i, tint.setHSL(0.2 + rnd() * 0.06, 0.2 + rnd() * 0.2, 0.55 + rnd() * 0.3));
    });
    for (const m of sets) {
      m.computeBoundingSphere();
      m.castShadow = fine;
      m.receiveShadow = true;
      owned.push(m);
      farm.add(m);
    }

    // Low plants in the field and rough grass by the track, near enough to see
    const n = { full: 17000, phone: 5500, light: 2200 }[tier],
      leafy = keep(new THREE.BufferGeometry()),
      v = [],
      uv = [],
      up = [],
      index = [];
    for (let i = 0; i < 3; i++) {
      const [c, s] = [Math.cos(i * 1.05), Math.sin(i * 1.05)];
      for (const [x, y] of [[-0.5, -0.12], [0.5, -0.12], [0.5, 0.75], [-0.5, 0.75]]) v.push(x * c, y, x * s), uv.push(x + 0.5, y / 0.9 + 0.14), up.push(0, 1, 0); // prettier-ignore
      index.push(...[0, 1, 2, 0, 2, 3].map((k) => k + i * 4));
    }
    leafy.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    leafy.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    leafy.setAttribute('normal', new THREE.Float32BufferAttribute(up, 3));
    leafy.setIndex(index);
    const tufts = new THREE.InstancedMesh(
      leafy,
      surface({ map: tree.leaf.map, alphaTest: 0.4, side: THREE.DoubleSide }, '', 'tuft'),
      n
    );
    let i = 0;
    for (let tries = 0; i < n && tries < n * 4; tries++) {
      const near = rnd() < 0.62,
        x = near ? -14 + rnd() * 30 : 8 + rnd() * 48,
        z = near ? 12 - Math.pow(rnd(), 1.4) * 52 : 6 - rnd() * 36,
        heap = spoil(x, z),
        way = [x - RICK[0] + 8, z - RICK[1] - 14],
        lane = Math.abs(way[1] - way[0] * 0.18 - 1.8 * Math.sin(way[0] * 0.06));
      if (Math.abs(x) < 0.62 || (heap > 0.05 && rnd() < 0.93)) continue;
      if (x > 6 && lane < 2.3) continue;
      if (Math.hypot(x - RICK[0], z - RICK[1]) < 13 && x > 14) continue;
      const wild = x > 10,
        size = wild ? 0.08 + rnd() * 0.13 : 0.09 + rnd() * 0.17;
      at.position.set(x, top(x, z), z);
      at.rotation.y = rnd() * 6.3;
      at.scale.set(size * 1.3, size * (wild ? 1.1 : 0.8), size * 1.3);
      at.updateMatrix();
      tufts.setMatrixAt(i, at.matrix);
      tufts.setColorAt(i++, tint.setHSL(0.17 + rnd() * 0.07, 0.24 + rnd() * 0.2, 0.17 + rnd() * 0.17));
    }
    tufts.count = i;
    tufts.computeBoundingSphere();
    tufts.receiveShadow = true;
    owned.push(tufts);
    farm.add(tufts);
  }

  /* ---------- The men ---------- */
  const crews = [
      makeMen(THREE, { fine, sleeves: '#aaa594', body: '#3a3630' }), // waistcoats
      makeMen(THREE, { fine, sleeves: '#aaa594', body: '#a39d8b' }), // shirts
    ],
    fields = crews.map(() => ({ stand: [], watch: [], dig: [], bend: [], shoulder: [], fork: [], lead: [] })),
    yards = crews.map(() => ({ stand: [], watch: [], dig: [], bend: [], shoulder: [], fork: [], lead: [] })),
    man = (to, crew, pose, x, y, z, way) => to[crew][pose].push([x, y, z, way, 0.95 + rnd() * 0.1]),
    inTrench = (pose, z, way, crew = 1) => man(fields, crew, pose, (rnd() - 0.5) * 0.12, top(0.5, z) - depth(z), z, way),
    onBank = (pose, x, z, way, crew = 0) => man(fields, crew, pose, x, top(x, z), z, way);
  inTrench('shoulder', -1.6, 0.35);
  inTrench('bend', -4.6, 0.1);
  inTrench('dig', -6.2, 0.15, 0);
  inTrench('bend', -9.4, 3.0);
  inTrench('stand', -11.4, 0.4, 0);
  inTrench('dig', -14.6, 3.2);
  inTrench('dig', -19, 0.1, 0);
  inTrench('bend', -22.8, 3.1);
  inTrench('dig', -27.5, 0.1);
  onBank('dig', 2.1, -3.6, -1.9, 1);
  onBank('dig', 1.7, -12.2, -2.2);
  onBank('dig', -1.9, -17.5, 1.7);
  onBank('watch', -2.6, -19.4, 1.4);
  onBank('dig', 1.6, -24.5, -1.7);
  onBank('stand', 2.4, -28.4, -1.4);
  onBank('dig', -1.6, -31.5, 1.6, 1);
  onBank('watch', 1.8, -34.5, -2.4);
  onBank('stand', -7.4, -15.6, 1.2);
  onBank('watch', -5.2, -19.8, 0.4);
  onBank('stand', -4.1, -21.4, 0.9);
  // Sight rails, for keeping the bottom of the trench to a true fall
  {
    const k = gather(),
      pale = '#b7a47c';
    for (const [x, z] of [[-6.6, -14.4], [-5.1, -17.6]]) k.bar([x, -0.1, z], [x, 1.75, z], 0.09, 0.05, pale); // prettier-ignore
    k.bar([-6.6, 1.5, -14.4], [-5.1, 1.5, -17.6], 0.04, 0.16, pale);
    k.bar([-7.0, 0, -15.0], [-6.75, 1.35, -14.7], 0.04, 0.05, pale);
    show(k.done(), painted);
  }
  man(yards, 0, 'watch', -2.5, 3.35, FRONT + 1.0, 0.6);
  man(yards, 0, 'fork', -0.9, 3.2, FRONT + 1.3, 1.2);
  man(yards, 1, 'fork', 0.35, 2.9, FRONT + 1.4, 1.0);
  man(yards, 0, 'fork', 2.4, 3.75, FRONT + 1.6, -1.3);
  man(yards, 1, 'stand', 5.1, 4.05, FRONT + 2.2, -1.2);
  man(yards, 1, 'lead', -0.7, 0, FRONT + 8.0, 2.5);
  crews.forEach((crew, i) => {
    crew.crowd(fields[i], farm, rnd, fine);
    crew.crowd(yards[i], yard, rnd, fine);
  });

  return {
    scene,
    // The reader may move about the farm, and no further: beyond its hedges there is nothing.
    within: ([x, y, z]) => [
      Math.max(FARM[0] - 40, Math.min(FARM[0] + 75, x)),
      Math.max(FARM[1] + 1.5, Math.min(FARM[1] + 45, y)),
      Math.max(FARM[2] - 75, Math.min(FARM[2] + 35, z)),
    ],
    dispose() {
      crews.forEach((c) => c.dispose());
      key.shadow.map?.dispose();
      owned.forEach((o) => o.dispose());
    },
  };
}
