// Trains and barges on the move. Routes come from traffic.json (scripts/build_traffic.py): the trains keep to the drawn
// track, the barges to the middle of the creeks, where they float when there is water enough and otherwise lie on the mud.
// What is known: Great Eastern passenger tanks were blue lined in vermilion and goods engines black, both with vermilion
// buffer beams and coupling rods (Great Eastern Railway Society); an M15 tank's length and wheels. What is illustrative:
// how many trains there are, their speeds, their make-up, and which barges went where.
import { fetchRetry } from './stream.js';

const SPEED = { passenger: 13, goods: 9, barge: 3.2 },
  PUSH = 0.35, // how fast trains gather and lose speed, m/s2
  APART = 0.9, // between vehicles, buffer to buffer
  KINDS = {
    tank: { length: 10.6, wheels: 5.2 },
    goods: { length: 9.1, wheels: 4.9 },
    tender: { length: 6.2, wheels: 3.7 },
    coach: { length: 8.2, wheels: 4.9 },
    wagon: { length: 4.9, wheels: 2.7 },
    van: { length: 5.2, wheels: 3 },
    brake: { length: 5.6, wheels: 3.2 },
  };

/* ---------- Shapes: boxes and cylinders in flat colours, joined into one geometry for each kind of vehicle ---------- */
function shaper(THREE) {
  const position = [],
    normal = [],
    colour = [],
    tint = new THREE.Color();
  const add = (geometry, c) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    position.push(...g.getAttribute('position').array);
    normal.push(...g.getAttribute('normal').array);
    tint.set(c);
    for (let i = 0; i < g.getAttribute('position').count; i++) colour.push(tint.r, tint.g, tint.b);
    g.dispose();
    if (g !== geometry) geometry.dispose();
  };
  return {
    add,
    // Middle, then size: x along the vehicle, y up from the rail, z across.
    box: (c, x, y, z, l, h, w) => add(new THREE.BoxGeometry(l, h, w).translate(x, y, z), c),
    // Lying along x, or standing.
    drum: (c, x, y, z, r, l, sides = 14) =>
      add(new THREE.CylinderGeometry(r, r, l, sides).rotateZ(Math.PI / 2).translate(x, y, z), c),
    stack: (c, x, y, z, low, high, h, sides = 12) =>
      add(new THREE.CylinderGeometry(high, low, h, sides).translate(x, y, z), c),
    wheel: (c, x, z, r, sides = 14) =>
      add(new THREE.CylinderGeometry(r, r, 0.12, sides).rotateX(Math.PI / 2).translate(x, r, z), c),
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
      return g;
    },
  };
}
const VERMILION = '#b5341f',
  BLUE = '#1d3463',
  BLACK = '#1d1d1f',
  IRON = '#262423',
  BRASS = '#b08d45',
  GLASS = '#2a3338';

function buffers(s, half, y = 1.05) {
  for (const e of [-1, 1])
    for (const z of [-0.86, 0.86]) {
      s.drum(IRON, e * (half - 0.18), y, z, 0.1, 0.36, 8);
      s.drum(IRON, e * (half - 0.03), y, z, 0.2, 0.06, 10);
    }
}
// Forward is +x.
function tankEngine(THREE, fine) {
  const s = shaper(THREE),
    n = fine ? 18 : 10;
  s.box(IRON, 0, 0.95, 0, 9.6, 0.3, 1.5);
  s.box(BLACK, 0, 1.25, 0, 9.8, 0.09, 2.5); // footplate
  for (const e of [-1, 1]) s.box(VERMILION, e * 4.85, 1.05, 0, 0.12, 0.42, 2.45);
  buffers(s, 5.3);
  s.drum(BLUE, 1.15, 2.2, 0, 0.67, 4.1, n);
  s.drum(BLACK, 3.75, 2.2, 0, 0.7, 1.15, n); // smokebox
  s.box(BLACK, 3.75, 1.6, 0, 1.1, 0.7, 1.2);
  s.drum('#33302e', 4.36, 2.2, 0, 0.6, 0.08, n);
  s.stack(BLACK, 3.7, 3.25, 0, 0.2, 0.25, 0.85);
  s.stack(BRASS, 3.7, 3.7, 0, 0.27, 0.23, 0.09);
  s.stack(BLUE, 1.5, 3.03, 0, 0.32, 0.26, 0.55);
  s.stack(BRASS, -0.3, 3.02, 0, 0.14, 0.12, 0.5, 8);
  for (const e of [-1, 1]) {
    s.box(BLUE, 0.35, 1.85, e * 1.06, 3.9, 1.15, 0.36); // side tanks
    // Lining: a vermilion panel edge on tank, cab and bunker.
    const z = e * 1.247;
    for (const [x, w, y, h] of [
      [0.35, 3.6, 1.87, 0.92],
      [-3.85, 1.35, 1.95, 1.05],
    ]) {
      for (const o of [-1, 1]) {
        s.box(VERMILION, x, y + (o * h) / 2, z, w, 0.028, 0.02);
        s.box(VERMILION, x + (o * w) / 2, y, z, 0.028, h, 0.02);
      }
    }
    s.box('#c9b36a', 0.35, 1.9, z, 0.95, 0.2, 0.02); // the company's initials, a gilt patch at this size
    s.box(BLUE, -2.35, 1.95, e * 1.2, 1.6, 1.35, 0.08); // cab side below its opening
    for (const x of [-1.62, -3.08]) s.box(BLUE, x, 2.95, e * 1.2, 0.16, 0.75, 0.08);
    s.box(BLUE, -3.85, 1.95, e * 1.2, 1.5, 1.35, 0.08);
  }
  s.box(BLUE, -1.6, 2.6, 0, 0.08, 1.45, 2.4); // cab front
  for (const z of [-0.6, 0.6]) s.box(GLASS, -1.55, 2.98, z, 0.03, 0.4, 0.42);
  s.box(BLUE, -3.1, 2.6, 0, 0.08, 1.45, 2.4);
  s.box(BLUE, -4.6, 1.95, 0, 0.08, 1.35, 2.4);
  s.box('#1b1a1a', -3.85, 2.55, 0, 1.35, 0.3, 2.1); // coal
  s.box('#d8d3c6', -2.35, 3.38, 0, 1.95, 0.08, 2.5); // cab roof
  for (const z of [-0.72, 0.72]) for (const x of [3.5, -3.5]) s.wheel('#1b2c50', x, z, 0.57);
  return s.done();
}
function goodsEngine(THREE, fine) {
  const s = shaper(THREE),
    n = fine ? 18 : 10;
  s.box(IRON, 0, 0.95, 0, 8.3, 0.3, 1.4);
  s.box(BLACK, 0, 1.3, 0, 8.4, 0.09, 2.4);
  s.box(VERMILION, 4.2, 1.05, 0, 0.12, 0.42, 2.4);
  for (const z of [-0.86, 0.86]) s.drum(IRON, 4.42, 1.05, z, 0.17, 0.34, 10);
  s.drum(BLACK, 0.9, 2.2, 0, 0.7, 3.9, n);
  s.drum('#151516', 3.3, 2.2, 0, 0.73, 1, n);
  s.box('#151516', 3.3, 1.6, 0, 1, 0.7, 1.2);
  s.drum('#3a3634', 3.84, 2.2, 0, 0.6, 0.08, n);
  s.stack('#151516', 3.25, 3.35, 0, 0.2, 0.26, 1);
  s.stack(BLACK, 1.2, 3.1, 0, 0.33, 0.27, 0.6);
  s.stack(BRASS, -0.7, 3.05, 0, 0.14, 0.12, 0.5, 8);
  for (const e of [-1, 1]) {
    for (const x of [2.45, 0, -2.45])
      s.add(
        new THREE.CylinderGeometry(0.84, 0.84, 0.32, 14, 1, false, Math.PI / 2, Math.PI)
          .rotateX(Math.PI / 2)
          .translate(x, 0.75, e * 0.78),
        BLACK
      ); // splashers over the wheels
    s.box(BLACK, -2.35, 1.85, e * 1.14, 1.8, 1.1, 0.08);
    s.box(BLACK, -1.75, 2.75, e * 1.14, 0.6, 0.9, 0.08);
  }
  s.box(BLACK, -1.45, 2.5, 0, 0.08, 1.5, 2.3);
  s.box('#2a2828', -2.1, 3.3, 0, 1.7, 0.08, 2.4);
  s.box(BRASS, 3.83, 1.42, 0, 0.03, 0.1, 0.5);
  return s.done();
}
function tender(THREE) {
  const s = shaper(THREE);
  s.box(IRON, 0, 0.98, 0, 5.8, 0.3, 1.5);
  s.box(BLACK, 0, 1.75, 0, 5.6, 1.15, 2.3);
  s.box('#171616', 0.3, 2.42, 0, 4.2, 0.35, 1.8);
  s.box(VERMILION, -2.9, 1.05, 0, 0.1, 0.42, 2.35);
  for (const z of [-0.72, 0.72]) for (const x of [-1.85, 0, 1.85]) s.wheel('#201f1f', x, z, 0.6);
  return s.done();
}
// A four-wheeled coach of five compartments, in varnished wood.
function coach(THREE, fine) {
  const s = shaper(THREE),
    half = 4.1;
  s.box(IRON, 0, 0.9, 0, 7.8, 0.28, 1.7);
  s.box('#4c2f1f', 0, 1.62, 0, 8.1, 1.05, 2.44);
  s.box('#593927', 0, 2.62, 0, 8.1, 0.95, 2.4);
  s.box('#77726a', 0, 3.16, 0, 8.2, 0.14, 2.5);
  s.box('#6d6961', 0, 3.27, 0, 8.2, 0.1, 1.7);
  for (const e of [-1, 1]) {
    s.box('#86652f', 0, 2.13, e * 1.225, 8.1, 0.035, 0.02);
    for (let i = -2; i <= 2; i++) {
      const x = i * 1.6;
      s.box(GLASS, x, 2.62, e * 1.205, 0.46, 0.62, 0.03);
      for (const o of [-0.5, 0.5]) s.box(GLASS, x + o, 2.62, e * 1.205, 0.34, 0.58, 0.03);
      if (fine) {
        for (const o of [-0.29, 0.29]) s.box('#3c2114', x + o, 2.05, e * 1.222, 0.025, 1.85, 0.02); // the doors
        s.box(BRASS, x + 0.2, 1.95, e * 1.25, 0.1, 0.04, 0.05);
      }
    }
    s.box('#33251b', 0, 0.72, e * 1.2, 7.4, 0.06, 0.3); // step
    for (const x of [-2.45, 2.45]) s.wheel(IRON, x, e * 0.72, 0.52);
  }
  if (fine) for (const x of [-3, -1.5, 0, 1.5, 3]) s.stack('#4b4741', x, 3.4, 0, 0.12, 0.14, 0.2, 8);
  buffers(s, half + 0.42);
  return s.done();
}
// Pale planks, coloured by the wagon each one is.
function openWagon(THREE, load) {
  const s = shaper(THREE);
  s.box(IRON, 0, 0.88, 0, 4.7, 0.26, 1.7);
  s.box('#ffffff', 0, 1.1, 0, 4.9, 0.16, 2.35);
  for (const e of [-1, 1]) {
    s.box('#ffffff', 0, 1.62, e * 1.13, 4.9, 0.9, 0.08);
    s.box('#ffffff', e * 2.41, 1.62, 0, 0.08, 0.9, 2.3);
    for (const x of [-0.75, 0.75]) s.box('#6b6866', x, 1.62, e * 1.18, 0.09, 0.9, 0.03);
    for (const x of [-1.35, 1.35]) s.wheel(IRON, x, e * 0.72, 0.47);
  }
  if (load) {
    const heap = new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(),
      p = heap.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const lump = 0.9 + 0.2 * chance(Math.round(p.getX(i) * 40) + 9 * Math.round(p.getZ(i) * 40));
      p.setXYZ(i, p.getX(i) * 2.36, 1.85 + p.getY(i) * 0.5 * lump, p.getZ(i) * 1.08);
    }
    heap.computeVertexNormals();
    s.add(heap, '#191818');
  } else s.box('#7c776f', 0, 1.2, 0, 4.7, 0.04, 2.15);
  buffers(s, 2.45 + 0.4);
  return s.done();
}
function closedVan(THREE, brake) {
  const s = shaper(THREE),
    l = brake ? 5.6 : 5.2;
  s.box(IRON, 0, 0.88, 0, l - 0.2, 0.26, 1.7);
  s.box('#ffffff', brake ? 0.5 : 0, 2, 0, brake ? l - 1 : l, 1.9, 2.35);
  if (brake) {
    s.box('#ffffff', -2.3, 1.55, 0, 1, 0.95, 2.35);
    for (const z of [-1.1, 1.1]) s.box(IRON, -2.72, 2.4, z, 0.08, 1.1, 0.08);
    s.box(VERMILION, -2.82, 1.6, 0.8, 0.08, 0.22, 0.2); // tail lamp
    s.stack(IRON, 1.2, 3.3, 0.5, 0.07, 0.07, 0.7, 6);
  }
  s.box('#c8c4b8', 0, 3.02, 0, l + 0.1, 0.12, 2.45);
  for (const e of [-1, 1]) {
    s.box('#55524f', brake ? 0.5 : 0, 2, e * 1.19, 0.05, 1.8, 0.03);
    for (const x of [-1.5, 1.5]) s.wheel(IRON, x, e * 0.72, 0.47);
  }
  buffers(s, l / 2 + 0.4);
  return s.done();
}
// Driving wheels with spokes, so that they can be seen to turn; a crank pin's throw from the middle drives the rods.
function drivingWheel(THREE, r, colour) {
  const s = shaper(THREE);
  s.add(new THREE.TorusGeometry(r - 0.06, 0.06, 5, 20), colour);
  for (let i = 0; i < 6; i++) s.add(new THREE.BoxGeometry(2 * r - 0.1, 0.05, 0.05).rotateZ((i * Math.PI) / 6), colour);
  s.add(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 10).rotateX(Math.PI / 2), colour);
  return s.done();
}
const chance = (n) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

// Straight sides and square, slightly narrower ends, like a Thames lighter: flat-bottomed and open.
function lighter(THREE, length, width, load) {
  const s = shaper(THREE),
    HIGH = load ? 2 : 1.75;
  const outline = (inset) => {
    const o = new THREE.Shape(),
      l = length / 2 - inset,
      w = width / 2 - inset;
    o.moveTo(-l + 3, -w);
    for (const [u, v] of [
      [l - 3, -w],
      [l, -w * 0.68],
      [l, w * 0.68],
      [l - 3, w],
      [-l + 3, w],
      [-l, w * 0.68],
      [-l, -w * 0.68],
    ])
      o.lineTo(u, v);
    o.closePath();
    return o;
  };
  const side = outline(0);
  side.holes.push(outline(0.3));
  const flat = (shape, depth, y) =>
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0);
  s.add(flat(side, HIGH, 0), '#2b2723');
  const strake = outline(-0.05);
  strake.holes.push(outline(0.02));
  s.add(flat(strake, 0.16, HIGH - 0.35), '#6e3b2a');
  const floor = load ? 1.2 : 0.7;
  s.add(new THREE.ShapeGeometry(outline(0.28)).rotateX(-Math.PI / 2).translate(0, floor, 0), '#57493a');
  for (const e of [-1, 1]) {
    s.box('#4a3d30', e * (length / 2 - 1.3), HIGH - 0.08, 0, 2, 0.1, width * 0.72); // the end decks
    s.stack(IRON, e * (length / 2 - 0.9), HIGH + 0.16, 0.5, 0.09, 0.09, 0.4, 6);
  }
  if (load) {
    const l = length - 6.4,
      heap = new THREE.PlaneGeometry(l, width - 0.9, 26, 8).rotateX(-Math.PI / 2).toNonIndexed(),
      p = heap.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = Math.abs(p.getX(i)) / (l / 2),
        v = Math.abs(p.getZ(i)) / ((width - 0.9) / 2),
        lump = chance(Math.round(p.getX(i) * 20) + 31 * Math.round(p.getZ(i) * 20));
      p.setY(i, floor + (1 - u ** 4) * (1 - v ** 2) * 1.25 + lump * 0.18);
    }
    heap.computeVertexNormals();
    s.add(heap, load === 'coal' ? '#1b1a1a' : '#8a7a5c');
  }
  return { geometry: s.done(), deck: HIGH };
}
// A lighterman standing to a long oar, as they worked these craft up and down on the tide.
function lighterman(THREE) {
  const s = shaper(THREE);
  for (const z of [-0.11, 0.11]) s.box('#3a3733', 0, 0.42, z, 0.17, 0.84, 0.16);
  s.box('#59503f', 0, 1.12, 0, 0.27, 0.6, 0.46);
  s.add(new THREE.SphereGeometry(0.12, 8, 6).translate(0, 1.58, 0), '#a9836a');
  s.stack('#2d2a28', 0, 1.69, 0, 0.14, 0.12, 0.08, 8);
  s.box('#59503f', 0.24, 1.22, 0.2, 0.45, 0.11, 0.11);
  s.box('#59503f', 0.24, 1.22, -0.2, 0.45, 0.11, 0.11);
  return s.done();
}
function sweep(THREE) {
  const s = shaper(THREE);
  s.add(new THREE.CylinderGeometry(0.045, 0.055, 6.6, 6).rotateX(Math.PI / 2), '#8a6f4a');
  s.box('#8a6f4a', 0, 0, 3.6, 0.2, 0.05, 1.2);
  return s.done();
}

/* ---------- Steam ---------- */
function steam(THREE, scene, room) {
  const g = new THREE.InstancedBufferGeometry(),
    from = new THREE.InstancedBufferAttribute(new Float32Array(room * 4).fill(-99), 4),
    kind = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('from', from); // place and moment of leaving the chimney
  g.setAttribute('kind', kind); // strength, chance, darkness
  g.instanceCount = room;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), clock: { value: 0 } },
    transparent: true,
    depthWrite: false,
    fog: true,
    vertexShader: `
      attribute vec4 from; attribute vec3 kind; uniform float clock;
      varying vec2 vAt; varying vec4 vPuff;
      #include <fog_pars_vertex>
      void main() {
        float age=(clock-from.w)/7.0, on=step(0.0,age)*step(age,1.0);
        age=clamp(age,0.0,1.0);
        vec3 centre=from.xyz+vec3(5.0*age*age+kind.y-.5,5.5*(1.0-exp(-3.0*age))+1.2*age,-2.4*age*age+kind.y*.6-.3);
        float size=.32+3.1*sqrt(age)*(.7+.5*kind.y);
        vAt=position.xy; vPuff=vec4(age,kind);
        vec4 mvPosition=viewMatrix*vec4(centre,1.0);
        mvPosition.xy+=position.xy*size*on;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec2 vAt; varying vec4 vPuff;
      #include <common>
      #include <fog_pars_fragment>
      float h(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p) {
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);
      }
      void main() {
        float cloud=n(vAt*1.8+vPuff.z*40.)*.6+n(vAt*4.3+vPuff.z*70.)*.4;
        float edge=1.0-smoothstep(.1,1.0,length(vAt)+(cloud-.5)*.7);
        float thick=edge*(.45+.55*cloud)*vPuff.y*pow(1.0-vPuff.x,1.4)*.8;
        if (thick<.005) discard;
        vec3 c=mix(vec3(.62,.61,.58),vec3(.16,.155,.15),vPuff.w)*(.8+.25*vAt.y);
        gl_FragColor=vec4(c,thick);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  scene.add(mesh);
  let next = 0;
  return {
    mesh,
    puff(x, y, z, strength, dark, now) {
      from.setXYZW(next, x, y, z, now);
      kind.setXYZ(next, strength, chance(now * 7 + next), dark);
      from.needsUpdate = kind.needsUpdate = true;
      next = (next + 1) % room;
    },
    at: (now) => (material.uniforms.clock.value = now),
    dispose() {
      scene.remove(mesh);
      g.dispose();
      material.dispose();
    },
  };
}

/* ---------- Routes ---------- */
function route({ points, step }) {
  const n = points.length / 3,
    p = new Float32Array(points.length);
  let at = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    at = at.map((v, k) => v + points[i * 3 + k]);
    p.set(
      at.map((v) => v / 100),
      i * 3
    );
  }
  return {
    length: (n - 1) * step,
    at(s, out) {
      const t = Math.max(0, Math.min(n - 1.0001, s / step)),
        i = Math.floor(t),
        f = t - i;
      for (let k = 0; k < 3; k++) out[k] = p[i * 3 + k] + (p[i * 3 + 3 + k] - p[i * 3 + k]) * f;
      return out;
    },
  };
}

function makeUp(kind, number) {
  if (kind === 'passenger') return ['tank', ...Array(9).fill('coach')];
  const wagons = Array.from({ length: 21 }, (_, i) =>
    chance(number * 50 + i * 3.7) < 0.28 ? 'van' : number % 2 ? 'coal' : 'wagon'
  );
  return ['goods', 'tender', ...wagons, 'brake'];
}

/* ---------- The traffic ---------- */
// water(): the level of the tide now. raise: how much the lighter tiles lift the track, m.
export async function createTraffic({ THREE, scene, tier, raise, water }) {
  const data = await (await fetchRetry(new URL('./traffic.json', import.meta.url).href)).json(),
    fine = tier === 'full',
    reach = { full: 1900, phone: 1100, light: 700 }[tier],
    owned = [],
    own = (o) => (owned.push(o), o),
    group = new THREE.Group(),
    paint = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, envMapIntensity: 0.85 })),
    dull = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  group.name = 'traffic';
  scene.add(group);

  const lines = Object.fromEntries(
      Object.entries(data.lines).map(([name, l]) => [name, { ...route(l), stops: l.stops }])
    ),
    trains = [];
  const lay = (line, kind, count, first) => {
    const each = lines[line].length / count;
    for (let i = 0; i < count; i++) {
      const cars = [];
      let back = 0;
      for (const car of makeUp(kind, trains.length)) {
        const k = KINDS[car] || KINDS.wagon;
        cars.push({ car, middle: back + k.length / 2, wheels: k.wheels });
        back += k.length + APART;
      }
      trains.push({
        line: lines[line],
        kind,
        cars,
        long: back,
        s: (first + i * each) % lines[line].length,
        v: SPEED[kind],
        wait: 0,
        turn: 0,
        next: 0,
        puffed: 0,
      });
    }
  };
  // How often they run is illustrative. The first of each stands where a reader opening the page may soon see it pass.
  lay('woolwich-down', 'passenger', 3, 5300);
  lay('woolwich-up', 'passenger', 3, 6300);
  lay('main-down', 'goods', 2, 3300);
  lay('main-up', 'goods', 2, 5200);
  for (const t of trains) t.stop = nextStop(t);
  function nextStop(t) {
    const i = t.line.stops.findIndex(([, at]) => at + t.long / 2 > t.s + 5);
    return t.kind === 'passenger' && i >= 0 ? t.line.stops[i] : null;
  }

  const crowd = (geometry, material, count) => {
    const mesh = own(new THREE.InstancedMesh(own(geometry), material, count));
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  };
  const tally = (car) => trains.reduce((n, t) => n + t.cars.filter((c) => c.car === car).length, 0),
    fleet = {
      tank: crowd(tankEngine(THREE, fine), paint, tally('tank')),
      goods: crowd(goodsEngine(THREE, fine), paint, tally('goods')),
      tender: crowd(tender(THREE), paint, tally('tender')),
      coach: crowd(coach(THREE, fine), paint, tally('coach')),
      wagon: crowd(openWagon(THREE, false), dull, tally('wagon')),
      coal: crowd(openWagon(THREE, true), dull, tally('coal')),
      van: crowd(closedVan(THREE, false), dull, tally('van')),
      brake: crowd(closedVan(THREE, true), dull, tally('brake')),
    },
    DRIVERS = {
      tank: { r: 0.81, at: [1.22, -1.22] },
      goods: { r: 0.75, at: [2.45, 0, -2.45] },
    },
    wheels = {
      tank: crowd(drivingWheel(THREE, 0.81, '#1b2c50'), paint, 4 * tally('tank')),
      goods: crowd(drivingWheel(THREE, 0.75, '#232222'), paint, 6 * tally('goods')),
    },
    rodShape = (l) => {
      const s = shaper(THREE);
      s.box(VERMILION, 0, 0, 0, l, 0.1, 0.05);
      return s.done();
    },
    rods = {
      tank: crowd(rodShape(2.6), paint, 2 * tally('tank')),
      goods: crowd(rodShape(5.05), paint, 2 * tally('goods')),
    },
    GREY = ['#8d8c88', '#7f7e7a', '#6a4a3a', '#8b8983', '#4c4744', '#7a6a58'].map((c) => new THREE.Color(c));
  for (const k of ['wagon', 'coal', 'van', 'brake']) fleet[k].setColorAt(0, GREY[0]);
  const clouds = steam(THREE, scene, fine ? 240 : 120);

  /* Barges */
  const boats = [];
  const man = own(lighterman(THREE)),
    oar = own(sweep(THREE)),
    hulls = {};
  const float = (name, load, delay) => {
    const r = data.rivers[name],
      key = `${r.length}-${r.width}-${load}`,
      hull = (hulls[key] ||= lighter(THREE, r.length, r.width, load));
    own(hull.geometry);
    const boat = new THREE.Group(),
      crew = new THREE.Group(),
      oarMesh = new THREE.Mesh(oar, dull),
      m = new THREE.Mesh(hull.geometry, dull);
    m.receiveShadow = true;
    oarMesh.position.set(0.5, 1.25, 1.9);
    crew.add(new THREE.Mesh(man, dull), oarMesh);
    crew.position.set(-(r.length / 2 - 1.5), hull.deck, 0);
    boat.add(m, crew);
    group.add(boat);
    boats.push({
      boat,
      crew,
      oar: oarMesh,
      line: route(r),
      long: r.length,
      draught: load ? 1 : 0.45,
      s: 0,
      v: 0,
      delay,
      way: 1,
      held: delay,
      stroke: delay,
    });
  };
  float('abbey-creek', 'coal', 4);
  float('ironworks', '', 20);
  float('canning-town', 'coal', 9);
  float('gasworks', 'coal', 14);

  /* Moving */
  let clock = 0,
    level = water(),
    trend = 0;
  const a = [0, 0, 0],
    b = [0, 0, 0];
  const seen = { eye: null, frustum: new THREE.Frustum(), ball: new THREE.Sphere() };
  // Is anything at this place in front of the reader, and near enough to make out?
  const visible = (x, y, z, r) => {
    if (!seen.eye || Math.hypot(x - seen.eye[0], z - seen.eye[2]) > reach + r) return false;
    seen.ball.center.set(x, y, z);
    seen.ball.radius = r;
    return seen.frustum.intersectsSphere(seen.ball);
  };
  const near = (s, line) => {
    line.at(s, a);
    return seen.eye && Math.hypot(a[0] - seen.eye[0], a[2] - seen.eye[2]) < reach && visible(...a, 90);
  };
  function runTrain(t, dt) {
    const top = SPEED[t.kind],
      brakes = (d) => Math.sqrt(2 * PUSH * Math.max(0, d));
    if (t.wait > 0) {
      t.wait -= dt;
      if (t.wait <= 0) t.stop = nextStop(t);
      return;
    }
    let want = top;
    if (t.stop) {
      const to = t.stop[1] + t.long / 2 - t.s;
      want = Math.min(want, Math.max(0.4, brakes(to)));
      if (to < 0.5) {
        t.v = 0;
        t.wait = t.stop[2];
        t.stop = null;
        return;
      }
    }
    // Never into the back of the train ahead.
    for (const o of trains)
      if (o !== t && o.line === t.line && o.s > t.s) want = Math.min(want, brakes(o.s - o.long - t.s - 60));
    const end = t.line.length - 1 - t.s;
    want = Math.min(want, brakes(end));
    t.v += Math.max(-PUSH * 1.6 * dt, Math.min(PUSH * dt, want - t.v));
    t.v = Math.max(0, t.v);
    t.s += t.v * dt;
    t.turn += (t.v * dt) / (t.kind === 'passenger' ? 0.81 : 0.75);
    // At the end of its line it goes back to the beginning, but never before the reader's eyes.
    if (end < 3) {
      const clear = trains.every((o) => o === t || o.line !== t.line || o.s - o.long > t.long + 80);
      if (clear && !near(t.line.length - t.long / 2, t.line) && !near(t.long / 2, t.line)) {
        t.s = t.long;
        t.v = 0;
        t.stop = nextStop(t);
      }
    }
  }
  function runBoat(o, dt) {
    o.line.at(o.s, a);
    const afloat = level - o.draught > a[1] + 0.05;
    o.held = trend === o.way ? Math.max(0, o.held - dt) : o.delay;
    if (trend) o.way = trend;
    const left = o.way > 0 ? o.line.length - o.s : o.s,
      want = afloat && !o.held && trend ? Math.min(SPEED.barge, Math.sqrt(0.16 * Math.max(0, left - 0.2))) : 0;
    o.v += Math.max(-0.2 * dt, Math.min(0.08 * dt, want - o.v));
    if (!afloat) o.v = 0;
    o.s = Math.max(0, Math.min(o.line.length, o.s + o.way * o.v * dt));
    if (o.v > 0.2) o.stroke += dt;
  }

  const m4 = new THREE.Matrix4(),
    m5 = new THREE.Matrix4(),
    e = m4.elements;
  // Stands a vehicle on two points of the line, its wheels; true if it can be seen.
  function stand(line, s, wheels) {
    line.at(s + wheels / 2, a);
    line.at(s - wheels / 2, b);
    const dx = a[0] - b[0],
      dy = a[1] - b[1],
      dz = a[2] - b[2],
      l = Math.hypot(dx, dy, dz) || 1,
      flat = Math.hypot(dx, dz) || 1,
      [ux, uy, uz] = [dx / l, dy / l, dz / l],
      [sx, sz] = [-dz / flat, dx / flat];
    e[0] = ux;
    e[1] = uy;
    e[2] = uz;
    // up = side x forward
    e[4] = -sz * uy;
    e[5] = sz * ux - sx * uz;
    e[6] = sx * uy;
    e[8] = sx;
    e[9] = 0;
    e[10] = sz;
    e[12] = (a[0] + b[0]) / 2;
    e[13] = (a[1] + b[1]) / 2 + raise;
    e[14] = (a[2] + b[2]) / 2;
  }
  function place() {
    let inSight = 0;
    for (const mesh of [...Object.values(fleet), ...Object.values(wheels), ...Object.values(rods)]) mesh.count = 0;
    trains.forEach((t, number) => {
      t.cars.forEach((c, i) => {
        const s = t.s - c.middle;
        if (s < 0) return;
        stand(t.line, s, c.wheels);
        const seenNow = visible(e[12], e[13], e[14], 9);
        if (!seenNow) return;
        if (t.v > 0.02) inSight++;
        const mesh = fleet[c.car];
        if (mesh.instanceColor)
          mesh.setColorAt(mesh.count, GREY[c.car === 'brake' ? 0 : Math.floor(chance(number * 31 + i) * GREY.length)]);
        mesh.setMatrixAt(mesh.count++, m4);
        const d = DRIVERS[c.car];
        if (!d) return;
        const across = 0.72,
          [cos, sin] = [Math.cos(-t.turn), Math.sin(-t.turn)];
        for (const side of [-1, 1]) {
          for (const x of d.at) {
            m5.makeRotationZ(-t.turn + (side > 0 ? 0 : Math.PI / 2)).setPosition(x, d.r, side * across);
            wheels[c.car].setMatrixAt(wheels[c.car].count++, m5.premultiply(m4));
          }
          const [x, y] = side > 0 ? [cos, sin] : [-sin, cos];
          m5.makeTranslation(x * 0.3, d.r + y * 0.3, side * (across + 0.12));
          rods[c.car].setMatrixAt(rods[c.car].count++, m5.premultiply(m4));
        }
      });
    });
    for (const mesh of [...Object.values(fleet), ...Object.values(wheels), ...Object.values(rods)]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    for (const o of boats) {
      o.line.at(o.s, a);
      const [x, mud, z] = a,
        s = Math.max(3, Math.min(o.line.length - 3, o.s));
      o.line.at(s + 3, a);
      o.line.at(s - 3, b);
      o.boat.position.set(x, Math.max(level - o.draught, mud), z);
      o.boat.rotation.y = Math.atan2(-(a[2] - b[2]), a[0] - b[0]);
      // These craft are the same at both ends: on the ebb the lighterman works from the other.
      o.crew.position.x = -o.way * (o.long / 2 - 1.5);
      o.crew.rotation.y = o.way > 0 ? 0 : Math.PI;
      const pull = Math.sin(o.stroke * 1.5);
      o.oar.rotation.set(0.33 + 0.1 * Math.cos(o.stroke * 1.5), pull * 0.4, 0);
      o.boat.visible = visible(x, level, z, 14);
      if (o.boat.visible && o.v > 0.02) inSight++;
    }
    return inSight;
  }
  function chuff() {
    for (const t of trains) {
      t.line.at(t.s - (t.kind === 'passenger' ? 1.6 : 1.3), a);
      if (!visible(...a, 40)) continue;
      const standing = t.v < 0.3,
        every = standing ? 1.1 : 0.42 - 0.012 * t.v;
      if (clock - t.puffed < every) continue;
      t.puffed = clock;
      clouds.puff(
        a[0],
        a[1] + (t.kind === 'passenger' ? 3.75 : 3.9),
        a[2],
        standing ? 0.25 : 0.85,
        t.kind === 'passenger' ? 0.25 : 0.6,
        clock
      );
    }
  }

  const view = new THREE.Matrix4();
  let on = true,
    moving = 0;
  const api = {
    // Moves everything on by dt seconds. Says how many things in motion can be seen.
    advance(dt, eye, camera) {
      if (!on) return 0;
      if (eye) {
        seen.eye = eye;
        seen.frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      }
      const now = water();
      if (Math.abs(now - level) > 1e-4) trend = Math.sign(now - level);
      if (Math.abs(now - level) > 0.5) for (const o of boats) o.v = 0; // the reader moved the water
      level = now;
      // After a pause the traffic takes up where it was, in short steps.
      for (let left = Math.min(dt, 2); left > 0; left -= 0.25) {
        const step = Math.min(left, 0.25);
        clock += step;
        for (const t of trains) runTrain(t, step);
        for (const o of boats) runBoat(o, step);
      }
      clouds.at(clock);
      moving = place();
      if (moving) chuff();
      return moving;
    },
    show(yes) {
      on = yes;
      group.visible = clouds.mesh.visible = yes;
      moving = 0;
    },
    // A place from which to see a train go by, or a barge at work, and where that vehicle is from then on.
    vantage(what) {
      const point = (line, s) => line.at(s, [0, 0, 0]),
        from = (p) => (seen.eye ? Math.hypot(p[0] - seen.eye[0], p[2] - seen.eye[2]) : 0),
        beside = (line, s, ahead, aside, up) => {
          const p = point(line, s + ahead),
            q = point(line, s + ahead - 8 * Math.sign(ahead)),
            l = Math.hypot(p[0] - q[0], p[2] - q[2]) || 1;
          return [p[0] - ((p[2] - q[2]) / l) * aside, p[1] + up, p[2] + ((p[0] - q[0]) / l) * aside];
        };
      if (what === 'barge') {
        const o = boats.reduce((p, q) => (q.v > p.v + 0.1 ? q : p)),
          along = o.way > 0 ? Math.min(60, o.line.length - o.s) || -60 : -Math.min(60, o.s) || 60;
        return {
          position: beside(o.line, o.s, along, 14, 0).map((v, k) => (k === 1 ? 13 : v)),
          at: () => [o.boat.position.x, o.boat.position.y + 1.5, o.boat.position.z],
          fov: 55,
        };
      }
      const score = (t) =>
          (t.kind === 'passenger' && t.v > 8 && !(t.stop && t.stop[1] - t.s < 350) ? 0 : 5000) +
          (t.line.length - t.s < 900 || t.s < 500 ? 9000 : 0) +
          from(point(t.line, t.s)),
        t = trains.reduce((p, q) => (score(q) < score(p) ? q : p)),
        started = t.s;
      return {
        position: beside(t.line, t.s, 150, 20, 11),
        // Its engine as it comes, its middle as it goes by, and then no more once it is well past.
        at: () => {
          if (t.s < started || t.s - t.long > started + 420) return null;
          const p = point(t.line, t.s - Math.max(0, Math.min(t.long / 2, t.s - started - 100)));
          return [p[0], p[1] + 2, p[2]];
        },
        fov: 60,
      };
    },
    stats: () => ({
      clock,
      moving,
      trains: trains.map((t) => ({
        kind: t.kind,
        s: Math.round(t.s),
        v: +t.v.toFixed(2),
        long: t.long,
        at: t.line.at(t.s, [0, 0, 0]),
      })),
      boats: boats.map((o) => ({ s: Math.round(o.s), v: +o.v.toFixed(2), at: o.boat.position.toArray() })),
    }),
    cars: () => trains.map((t) => t.cars.map((c) => t.line.at(t.s - c.middle, [0, 0, 0]))),
    dispose() {
      scene.remove(group);
      clouds.dispose();
      for (const o of owned) o.dispose();
    },
  };
  return api;
}
