import * as THREE from './vendor/three.module.js';
import { buildings, windmills, cloth, trees, beasts, vessels, bridge, dockGate, dockWall, Mesh } from './models.js';
import { mills, stateAt, words, ebbHour, CYCLE, SECONDS } from './tide.js';
import { railway, flood } from './later.js';
const $ = (s) => document.querySelector(s), Q = new URLSearchParams(location.search);
const small = Q.get('quality') === 'low' || (Q.get('quality') !== 'high' && (matchMedia('(pointer: coarse)').matches || innerWidth < 700));
const [W, VJ, bin, LINE] = await Promise.all([fetch('data/world.json').then((r) => r.json()), fetch('views.json').then((r) => r.json()), fetch('data/world.bin').then((r) => r.arrayBuffer()), fetch('railway-1839.json').then((r) => r.json())]);
const T = { uint16: Uint16Array, int16: Int16Array, int8: Int8Array, uint8: Uint8Array, uint32: Uint32Array, float32: Float32Array };
const arr = (n) => { const [o, l, t] = W.arrays[n]; return new T[t](bin, o, l); };
const SKY = new THREE.Color('#b9cbd6'), SUN = new THREE.Vector3(-0.62, 0.56, 0.55).normalize();
const renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(SKY, 0.00021);
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 14000); camera.rotation.order = 'YXZ';
const hemi = new THREE.HemisphereLight('#cfe0ea', '#8a8866', 1.75), sun = new THREE.DirectionalLight('#ffeccd', 3.0); scene.add(hemi, sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.35;

// ---- a small tiling noise picture, made here
const noise = (() => {
  let s = 1805; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), N = 256, d = new Uint8Array(N * N * 4);
  const layer = (n) => { const v = Float32Array.from({ length: n * n }, r); return (x, y) => { const a = (x / N) * n, b = (y / N) * n, i = Math.floor(a), j = Math.floor(b), u = a - i, w = b - j, S = (t) => t * t * (3 - 2 * t), g = (p, q) => v[((j + q) % n) * n + ((i + p) % n)]; return (g(0, 0) * (1 - S(u)) + g(1, 0) * S(u)) * (1 - S(w)) + (g(0, 1) * (1 - S(u)) + g(1, 1) * S(u)) * S(w); }; };
  const L = [0, 1, 2, 3].map((c) => [[5, 0.45], [11, 0.27], [29, 0.17], [83, 0.11]].map(([n, k]) => [layer(n + c), k]));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 4; c++) d[(y * N + x) * 4 + c] = 255 * Math.min(1, Math.max(0, L[c].reduce((t, [f, k]) => t + f(x, y) * k, 0) * 1.7 - 0.35));
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
})();
const U = { noise: { value: noise }, time: { value: 0 }, sun: { value: SUN }, tide: { value: 0.35 }, cut: { value: 0 } }; // cut: 1 opens the ground under the House Mill

// ---- ground
const PAL = { // two ground colours, speck colour, row spacing m, row strength
  marsh: ['#75824f', '#8d8a58', '#626d42', 0, 0], pasture: ['#768a4c', '#8b9756', '#657a42', 0, 0], plough: ['#86694c', '#937556', '#6d533c', 2.6, 0.4], corn: ['#8d9b4a', '#a0a355', '#75853f', 1.3, 0.14], hay: ['#97a052', '#aca85f', '#7f8c46', 7, 0.12], potato: ['#5f7a3b', '#6d8542', '#7b6146', 0.9, 0.55], garden: ['#6f8547', '#7f8a50', '#776a4a', 1.5, 0.3], orchard: ['#6d8a40', '#7f9549', '#5d773a', 0, 0], heath: ['#7f8649', '#94884f', '#5f6c3a', 0, 0], road: ['#b3a283', '#a39274', '#8d7e64', 0, 0], lane: ['#a3916f', '#8f8a5c', '#7f7558', 0, 0], bank: ['#74874a', '#8c8b55', '#5f6e3d', 0, 0], mud: ['#6f6654', '#7d7460', '#5a5345', 0, 0], yard: ['#918a63', '#87894f', '#a3947a', 0, 0], wood: ['#5c6634', '#6e6a40', '#4c4f2c', 0, 0], quay: ['#a39a86', '#958c79', '#837a69', 0, 0] };
function groundMaterial(k) {
  const [a, b, c, sp, st] = PAL[k], m = new THREE.MeshLambertMaterial({ color: '#ffffff' }), lin = (h) => { const q = new THREE.Color(h); return `vec3(${q.r.toFixed(4)},${q.g.toFixed(4)},${q.b.toFixed(4)})`; };
  m.customProgramCacheKey = () => 'g' + k;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uN: U.noise, uTide: U.tide, uCut: U.cut });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 field; varying vec3 vW; varying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vF=field;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uN; uniform float uTide,uCut; varying vec3 vW; varying vec2 vF;').replace('#include <color_fragment>', `
      if(uCut>.5){ vec2 c=vW.xz-vec2(-609.,383.); c=vec2(c.x*.99255-c.y*.12187,c.x*.12187+c.y*.99255); if(abs(c.x)<13.1&&c.y>-8.5&&c.y<17.4) discard; }
      mat2 ro=mat2(.80,.60,-.60,.80); vec2 q1=ro*vW.xz; vec4 n1=texture2D(uN,vW.xz/430.), n2=.5*(texture2D(uN,q1/83.+.31)+texture2D(uN,vW.zx/197.)), n3=.5*(texture2D(uN,q1/11.3)+texture2D(uN,vW.xz/29.7)), n4=texture2D(uN,vW.xz/1.27);
      float dist=length(cameraPosition-vW), nearK=exp(-dist/38.), midK=exp(-dist/260.);
      vec3 g=mix(${lin(a)},${lin(b)},clamp(n1.r*.75+n2.g*.55-.12,0.,1.));
      g=mix(g,${lin(c)},smoothstep(.5,.85,n3.b)*(.18+.4*midK)); g*=.86+.28*n2.b; g*=1.+(n4.r-.5)*.75*nearK+(n3.r-.5)*.26*midK;
      ${/marsh|pasture|corn|hay|plough|potato/.test(k) ? 'g*=mix(vec3(.88,.9,.84),vec3(1.13,1.08,1.04),fract(vF.y*7.3));' : ''}
      ${k === 'marsh' ? 'g=mix(g,vec3(.115,.13,.045),smoothstep(.52,.8,n2.r)*.4); g=mix(g,vec3(.30,.27,.12),smoothstep(.62,.9,n1.b)*.4);' : ''}
      ${sp ? `float an=vF.x*3.14159; vec2 d=vec2(-sin(an),cos(an)); float q=dot(vW.xz,d)+(n2.r-.5)*.7, w=fwidth(q)/${sp.toFixed(2)}; float row=.5+.5*sin(q*6.2832/${sp.toFixed(2)}); g=mix(g,${lin(c)},row*${st}*clamp(1.-w*1.4,0.,1.)); ${k === 'garden' ? `vec2 e=vec2(d.y,-d.x); float pl=step(.5,fract(dot(vW.xz,e)/11.)); g=mix(g,g*vec3(.82,1.06,.8),pl*.6);` : ''} ${k === 'plough' ? 'float land=.5+.5*sin(q*6.2832/11.); g*=.9+.2*land;' : ''}` : ''}
      ${k === 'road' || k === 'lane' ? 'g*=.9+.22*n3.g; g=mix(g,vec3(.19,.21,.09),smoothstep(.55,.8,n3.r)*' + (k === 'lane' ? '.55' : '.12') + ');' : ''}
      ${k === 'mud' ? 'float wet=smoothstep(uTide+.55,uTide-.1,vW.y)*step(vW.y,1.9); g=mix(g,vec3(.115,.10,.075),wet*.75);' : ''}
      diffuseColor.rgb*=g;`);
  };
  return m;
}
const gxz = arr('gxz'), gy = arr('gy'), gn = arr('gn'), gi = ((b) => { const o = new Uint32Array(b.length / 3); for (let i = 0, j = 0; i < o.length; i++, j += 3) o[i] = b[j] | (b[j + 1] << 8) | (b[j + 2] << 16); return o; })(arr('gi')), pos = new Float32Array(gy.length * 3);
for (let i = 0; i < gy.length; i++) { pos[i * 3] = W.gorigin[0] + gxz[i * 2] * W.gstep; pos[i * 3 + 1] = gy[i] * W.ystep; pos[i * 3 + 2] = W.gorigin[1] + gxz[i * 2 + 1] * W.gstep; }
{
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(gn, 3, true)); g.setAttribute('field', new THREE.BufferAttribute(arr('ga'), 2, true)); g.setIndex(new THREE.BufferAttribute(gi, 1));
  const mats = []; for (const [k, s, n] of W.groups) { g.addGroup(s, n, mats.length); mats.push(groundMaterial(k)); } const m = new THREE.Mesh(g, mats); m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
}
// height of the drawn ground, from its own triangles
const CELL = 24, GX = W.gorigin[0], GZ = W.gorigin[1], NX = 276, NZ = 339, start = new Uint32Array(NX * NZ + 1); let items;
{
  const each = (f) => { for (let t = 0; t < gi.length; t += 3) { const a = gi[t] * 3, b = gi[t + 1] * 3, c = gi[t + 2] * 3, x0 = Math.min(pos[a], pos[b], pos[c]), x1 = Math.max(pos[a], pos[b], pos[c]), z0 = Math.min(pos[a + 2], pos[b + 2], pos[c + 2]), z1 = Math.max(pos[a + 2], pos[b + 2], pos[c + 2]); for (let j = Math.max(0, Math.floor((z0 - GZ) / CELL)); j <= Math.min(NZ - 1, Math.floor((z1 - GZ) / CELL)); j++) for (let i = Math.max(0, Math.floor((x0 - GX) / CELL)); i <= Math.min(NX - 1, Math.floor((x1 - GX) / CELL)); i++) f(j * NX + i, t); } };
  each((k) => start[k + 1]++); for (let i = 0; i < NX * NZ; i++) start[i + 1] += start[i]; items = new Uint32Array(start[NX * NZ]); const at = start.slice(); each((k, t) => (items[at[k]++] = t));
}
function groundAt(x, z) {
  const i = Math.floor((x - GX) / CELL), j = Math.floor((z - GZ) / CELL); if (i < 0 || j < 0 || i >= NX || j >= NZ) return 0; const k = j * NX + i;
  for (let q = start[k]; q < start[k + 1]; q++) { const t = items[q], a = gi[t] * 3, b = gi[t + 1] * 3, c = gi[t + 2] * 3, ax = pos[a], az = pos[a + 2], d = (pos[b + 2] - pos[c + 2]) * (ax - pos[c]) + (pos[c] - pos[b]) * (az - pos[c + 2]); if (!d) continue; const u = ((pos[b + 2] - pos[c + 2]) * (x - pos[c]) + (pos[c] - pos[b]) * (z - pos[c + 2])) / d, v = ((pos[c + 2] - az) * (x - pos[c]) + (ax - pos[c]) * (z - pos[c + 2])) / d; if (u > -1e-3 && v > -1e-3 && u + v < 1.001) return u * pos[a + 1] + v * pos[b + 1] + (1 - u - v) * pos[c + 1]; }
  return 0;
}
{ // plain country beyond the sheet, so that the edge does not end in air
  const X0 = GX, X1 = 3450, Z0 = GZ, Z1 = 4150, R = 9000, p = [], c = [], col = new THREE.Color('#6f8147'), ring = []; for (let x = X0; x < X1; x += 50) ring.push([x, Z0]); for (let z = Z0; z < Z1; z += 50) ring.push([X1, z]); for (let x = X1; x > X0; x -= 50) ring.push([x, Z1]); for (let z = Z1; z > Z0; z -= 50) ring.push([X0, z]);
  const o = ring.map(([x, z]) => { const y = Math.max(-0.9, groundAt(Math.min(X1 - 0.5, Math.max(X0 + 0.5, x)), Math.min(Z1 - 0.5, Math.max(Z0 + 0.5, z)))), dx = x - 150, dz = z - 100, k = R / Math.max(Math.abs(dx), Math.abs(dz)); return [[x, y, z], [150 + dx * k, Math.max(y, 0) + 6, 100 + dz * k]]; });
  o.forEach((a, i) => { const b = o[(i + 1) % o.length]; for (const v of [a[0], a[1], b[1], a[0], b[1], b[0]]) p.push(...v); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#75844f', side: THREE.DoubleSide })); m.frustumCulled = false; const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0); scene.add(m);
}
// ---- sky and water share one sky
const SKYF = `vec3 skyCol(vec3 d){ float h=max(d.y,0.); vec3 c=mix(vec3(.60,.70,.76),vec3(.17,.33,.56),pow(h,.55)); float s=max(dot(d,uSun),0.); c+=vec3(1.,.82,.55)*(pow(s,9.)*.12+pow(s,420.)*2.); vec2 p=d.xz/(h+.12); float n=texture2D(uN,p*.055+uT*.0004).r*.62+texture2D(uN,p*.17+uT*.0007).g*.28+texture2D(uN,p*.5).b*.1; float k=smoothstep(.47,.72,n)*smoothstep(.02,.16,h); vec3 cl=mix(vec3(.62,.66,.70),vec3(1.05,1.02,.97),smoothstep(.85,.5,n)); return mix(c,cl,k*.86); }`;
{
  const m = new THREE.Mesh(new THREE.SphereGeometry(12000, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uN: U.noise, uT: U.time, uSun: U.sun, uF: { value: new THREE.Vector3(185 / 255, 203 / 255, 214 / 255) } }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform sampler2D uN; uniform float uT; uniform vec3 uSun,uF; varying vec3 d; ${SKYF} void main(){ vec3 v=normalize(d); vec3 c=skyCol(v); gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n gl_FragColor.rgb=mix(uF,gl_FragColor.rgb,smoothstep(-.005,.13,v.y)); }` })); m.frustumCulled = false; m.onBeforeRender = () => { m.position.copy(camera.position); m.updateMatrixWorld(); }; scene.add(m);
}
const water = [], wmat = new THREE.ShaderMaterial({ fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uN: { value: null }, uT: { value: 0 }, uSun: { value: SUN } }]), vertexShader: '#include <fog_pars_vertex>\nvarying vec3 w; void main(){ vec4 q=modelMatrix*vec4(position,1.); w=q.xyz; vec4 mvPosition=viewMatrix*q; gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}', fragmentShader: `#include <fog_pars_fragment>\nuniform sampler2D uN; uniform float uT; uniform vec3 uSun; varying vec3 w; ${SKYF}
 void main(){ vec3 v=normalize(w-cameraPosition); float dist=length(w-cameraPosition), k=1./(1.+dist*.006); vec2 a=(texture2D(uN,w.xz/9.+uT*vec2(.012,.007)).rg-.5)+(texture2D(uN,w.xz/3.1-uT*vec2(.015,.02)).ba-.5)*.6+(texture2D(uN,w.xz/71.+uT*.002).rg-.5)*.5; vec3 n=normalize(vec3(a.x*.16*k,1.,a.y*.16*k)); vec3 r=reflect(v,n); r.y=abs(r.y); float f=.035+.965*pow(1.-max(dot(-v,n),0.),4.2); vec3 deep=mix(vec3(.105,.115,.08),vec3(.16,.155,.105),texture2D(uN,w.xz/190.).r); vec3 c=mix(deep,skyCol(r),clamp(f,0.,.82)); c+=vec3(1.,.85,.6)*pow(max(dot(r,uSun),0.),220.)*.7; gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
wmat.uniforms.uN = U.noise; wmat.uniforms.uT = U.time; wmat.uniforms.uSun = U.sun;
W.water.forEach((k, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr(`w${i}p`), 3)); g.setIndex(new THREE.BufferAttribute(arr(`w${i}i`), 1)); const m = new THREE.Mesh(g, wmat); m.frustumCulled = false; scene.add(m); water.push(m); });

// ---- instanced things, in square chunks with a near and a far form
const chunks = [], M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), CL = new THREE.Color();
function scatter(items, near, far, mat, size, reach, limit, cast = true) { // item: x,y,z,rot,sx,sy,sz,color
  const by = new Map(); for (const t of items) { const k = Math.floor(t[0] / size) + ',' + Math.floor(t[2] / size); by.has(k) ? by.get(k).push(t) : by.set(k, [t]); }
  for (const [k, list] of by) { const [i, j] = k.split(',').map(Number), forms = [near, far].map((g, f) => { if (!g) return null; const m = new THREE.InstancedMesh(g, mat, list.length); list.forEach((t, n) => { M4.compose(V3.set(t[0], t[1], t[2]), QT.setFromAxisAngle(UP, -t[3]), S3.set(t[4], t[5], t[6])); m.setMatrixAt(n, M4); m.setColorAt(n, t[7]); }); m.castShadow = cast && !f; m.receiveShadow = !f; m.computeBoundingSphere(); m.visible = false; scene.add(m); return m; }); chunks.push({ x: (i + 0.5) * size, z: (j + 0.5) * size, h: size * 0.71, near: forms[0], far: forms[1], reach, limit, list, size }); }
}
const patch = (m, key, frag = '', vert = '') => { m.customProgramCacheKey = () => key; m.onBeforeCompile = (s) => { s.uniforms.uN = U.noise; s.uniforms.uT = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; varying float vP; varying vec3 vO; varying vec3 vNO; uniform float uT;').replace('#include <color_vertex>', '#ifdef USE_INSTANCING\n vec3 ic=instanceColor; float tr=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*43758.5);\n#else\n vec3 ic=vec3(1.); float tr=.5;\n#endif\n vColor=color*(part>.5&&part<1.5?ic:(part<.5?mix(vec3(.60,.68,.74),vec3(1.16,1.06,.98),tr):vec3(1.))); vP=part; vO=position; vNO=normal;\n#ifdef USE_INSTANCING\n vO*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vert); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uN; varying float vP; varying vec3 vO; varying vec3 vNO;').replace('#include <color_fragment>', '#include <color_fragment>\n' + frag); }; return m; };
const flatLight = (f) => (s) => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);'); };
const houseMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'house', `
  vec2 h=abs(vNO.x)>.6?vO.zy:vO.xy; float far=clamp(1.-fwidth(h.y)*9.,0.,1.); vec4 nn=texture2D(uN,h/3.7+vO.xz*.01);
  if(vP>.5&&vP<1.5){ float c=smoothstep(.0,.16,fract(h.y/.19))*smoothstep(1.,.84,fract(h.y/.19)); diffuseColor.rgb*=mix(1.,.80+.24*c,far)*(.84+.32*nn.r); diffuseColor.rgb*=.80+.2*smoothstep(-.2,1.4,vO.y); }
  if(vP<.5){ float s=length(vO.yz); float c=smoothstep(0.,.35,fract(vO.y/.17)); diffuseColor.rgb*=mix(1.,.76+.3*c,far)*(.72+.52*nn.g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.17,.085),smoothstep(.62,.95,texture2D(uN,vO.xz/5.+.4).b)*.45); }`);
const SOLID = [], BLD = buildings(), WALL = { cottage: ['#e6dfcd', '#d8cfb8', '#39342e', '#b98c72', '#e9e4d6'], house: ['#a9654c', '#b4745a', '#9b5f49', '#e3dccb', '#bd9a72'], villa: ['#a86a52', '#b78d68', '#9f6049', '#c9b48c'], terrace: ['#a5634c', '#b27a5d', '#96604b', '#b8986f', '#d9d1bf', '#a06a54'], barn: ['#332e29', '#3d362e', '#4a4035'], works: ['#a9705a', '#5a5046', '#d9d2c0'], warehouse: ['#a8785d'], tidemill: ['#b98f6d', '#dcd5c3', '#cfc6b0', '#c9ae88'], watermill: ['#ddd7c7'], church: ['#ffffff'], windmill: ['#ffffff'], abbeymill: ['#ffffff'], housemill: ['#b98f6d'], tower: ['#a4573f'], masthouse: ['#ffffff'], saltpetre: ['#ffffff'], longshed: ['#ffffff'] };
{
  const h = arr('house'), by = {}; for (let i = 0; i < h.length; i += 8) { const k = W.kinds[h[i]], B = BLD[k], r = h[i + 6], pal = WALL[k], c = new THREE.Color(pal[Math.floor(r * pal.length)]); c.multiplyScalar(0.9 + ((r * 97) % 1) * 0.2); let s = h[i + 5] / B.d, sy = { cottage: 0.92, house: 0.95, terrace: 1 }[k] ? 0.9 + ((r * 31) % 1) * 0.2 : 1; if (k === 'warehouse') { s = 1; sy = h[i + 5] > 15 ? 0.95 : 0.42; } if (k === 'tidemill') sy = 0.82 + ((r * 13) % 1) * 0.22; (by[k] ||= []).push([h[i + 1], h[i + 7], h[i + 2], h[i + 3], h[i + 4] / B.w, sy, k === 'warehouse' ? h[i + 5] / B.d : s, c]); }
  for (const k in by) { const g = BLD[k].geometry; g.computeBoundingBox(); for (const t of by[k]) SOLID.push({ x: t[0], z: t[2], c: Math.cos(t[3]), s: Math.sin(t[3]), w: (BLD[k].w * t[4]) / 2, d: (BLD[k].d * t[6]) / 2, top: t[1] + g.boundingBox.max.y * t[5] * 0.92 }); const from = chunks.length; scatter(by[k], g, null, houseMat, 700, 1e9, small ? 3800 : 6500); if (k === 'housemill') chunks.slice(from).forEach((c) => (c.lift = true)); }
}
const leaf = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(256, 0, 256, 256); let s = 77; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 210; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 108, v = 150 + r() * 105; x.save(); x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); x.rotate(r() * 6.28); x.fillStyle = `rgb(${v},${v},${v * 0.92})`; x.beginPath(); x.ellipse(0, 0, 13 + r() * 7, 5 + r() * 4, 0, 0, 7); x.fill(); x.restore(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
const leafMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: leaf, alphaTest: 0.42, side: THREE.DoubleSide }), 'leaf', 'diffuseColor.rgb*=.80+.45*texture2D(uN,vO.xy/2.3+vO.z*.2).r;', '#ifdef USE_INSTANCING\n if(part<1.5){ float ph=instanceMatrix[3].x*.13+instanceMatrix[3].z*.09; transformed.x+=sin(uT*1.1+ph+position.y*3.)*.008*max(position.y,0.); }\n#endif');
leafMat.shadowSide = THREE.DoubleSide;
leafMat.onBeforeCompile = flatLight(leafMat.onBeforeCompile); // light both sides of a leaf alike
const TR = trees(); {
  const t = arr('tree'), by = [[], [], [], []], tone = [['#ffffff', '#e2efc9', '#d6dfae', '#f3efc4', '#c9dcb4'], ['#ffffff', '#eef3dd', '#dfe8cf'], ['#ffffff', '#e8f2c8', '#f6efd0'], ['#ffffff', '#e5e8bd', '#d5dfae']]; let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < t.length; i += 5) { const k = t[i], h = t[i + 3], w = h * (0.88 + r() * 0.3); CL.set(tone[k][Math.floor(r() * tone[k].length)]); by[k].push([t[i + 1], t[i + 4] - 0.1, t[i + 2], r() * 6.28, w, h, w, CL.clone().multiplyScalar(0.85 + r() * 0.25)]); }
  const reach = small ? 230 : 420; [[0, 400, 6500], [1, 400, 3800], [2, 400, 2600], [3, 400, 1400]].forEach(([k, z, l]) => scatter(by[k], TR[k][0], TR[k][1], leafMat, z, reach * (k > 1 ? 0.6 : 1), small ? l * 0.6 : l));
  const hq = arr('hedge'), h = new Float32Array(hq.length); for (let i = 0; i < h.length; i += 5) { h[i] = hq[i] / 9 - 3300; h[i + 1] = hq[i + 1] / 7.5 - 4100; h[i + 2] = hq[i + 2] / 10000; h[i + 3] = hq[i + 3]; h[i + 4] = hq[i + 4] / 1000 - 10; } const hb = [[], []]; for (let i = 0; i < h.length; i += 5) hb[h[i + 3]].push([h[i], h[i + 4] - 0.05, h[i + 1], h[i + 2], 1, 0.75 + r() * 0.5, 0.8 + r() * 0.5, CL.set(r() < 0.5 ? '#ffffff' : '#e9ecc4').clone().multiplyScalar(0.82 + r() * 0.3)]);
  hb.forEach((l, i) => l.length && scatter(l, TR[4 + i][0], TR[4 + i][1], leafMat, 300, small ? 110 : 210, (small ? 2300 : 4300) * (i ? 0.6 : 1)));
  const b = arr('beast'), bb = [[], []], hide = ['#6e4a33', '#8a5a3a', '#efe7d8', '#3b322b', '#a06b45']; for (let i = 0; i < b.length; i += 5) bb[b[i]].push([b[i + 1], b[i + 4], b[i + 2], b[i + 3], 1, 1, 1, new THREE.Color(hide[Math.floor(r() * 5)])]); beasts().forEach((g, i) => scatter(bb[i], g, null, houseMat, 600, 1e9, 1300));
}
const afloat = []; { const v = arr('ship'), G = vessels(); for (let i = 0; i < v.length; i += 5) { const m = new THREE.Mesh(G[v[i]], houseMat); m.position.set(v[i + 1], 1.45, v[i + 2]); m.rotation.y = -v[i + 3]; m.castShadow = true; scene.add(m); if (v[i + 4]) { let b = 1e9; W.water.forEach((k, w) => { if (k === 'fixed') return; const a = arr(`w${w}p`); for (let j = 0; j < a.length; j += 3) { const d = (a[j] - v[i + 1]) ** 2 + (a[j + 2] - v[i + 2]) ** 2; if (d < b) { b = d; m.userData.water = w; } } }); afloat.push(m); } } } // each floats on the water it lies in: the tide, or a mill pond
{ const add = (g, x, y, z, a) => { const m = new THREE.Mesh(g, houseMat); m.position.set(x, y, z); m.rotation.y = a; m.castShadow = m.receiveShadow = true; scene.add(m); }; for (const w of W.dockwalls) add(dockWall(w), 0, 0, 0, 0); const [x, z, y] = W.gate; add(dockGate(), x, y, z, Math.PI / 2); }
for (const b of W.bridges) if (b.kind !== 'culvert') { if (b.kind !== 'timber') SOLID.push({ x: b.x, z: b.z, c: Math.cos(b.dir), s: Math.sin(b.dir), w: b.span / 2 + 4, d: b.w / 2, top: b.top + 1.7 }); const m = new THREE.Mesh(bridge(b), houseMat); m.position.set(b.x, b.top, b.z); m.rotation.y = -b.dir; m.castShadow = m.receiveShadow = true; scene.add(m); }
{
  const G = windmills(); for (const [x, z, y, , kind, turn] of W.windmills) { const m = new THREE.Mesh(G[kind], houseMat); m.position.set(x, y, z); m.rotation.y = 0.35 - turn; m.castShadow = m.receiveShadow = true; scene.add(m); }
  const c = arr('cloth'), l = [], tone = ['#f4f1e6', '#ece6d4', '#e2dac2', '#f7f5ee']; for (let i = 0; i < c.length; i += 5) l.push([c[i], c[i + 4] + 0.12, c[i + 1], c[i + 2], c[i + 3], 1, 1, new THREE.Color(tone[i % 4])]); scatter(l, cloth(), null, houseMat, 500, 1e9, l.length);
}
// ---- grass and rushes about your feet
const TUFT = small ? 2600 : 6500, tuft = (() => { const m = new Mesh(); let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 7; i++) { const a = r() * 6.28, x = (r() - 0.5) * 0.5, z = (r() - 0.5) * 0.5, w = 0.02 + r() * 0.02, h = 0.5 + r() * 0.5, l = 0.25 * (r() - 0.3), c = Math.cos(a), t = Math.sin(a); m.tri([x - c * w, -0.05, z - t * w], [x + c * w, -0.05, z + t * w], [x + t * l, h, z + c * l], '#ffffff', 1, [0, 1, 0]); } const g = new THREE.InstancedMesh(m.build(), patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'tuft', 'diffuseColor.rgb*=.82+.45*vO.y;'), TUFT); g.material.onBeforeCompile = flatLight(g.material.onBeforeCompile); g.frustumCulled = false; g.count = 0; g.setColorAt(0, CL.set('#fff')); scene.add(g); return g; })();
const cls = new Uint8Array(gi.length / 3); { const ok = { marsh: 1, pasture: 2, hay: 3, bank: 1, heath: 1, orchard: 2, corn: 3 }; for (const [k, s, n] of W.groups) cls.fill(ok[k] || 0, s / 3, (s + n) / 3); }
function classAt(x, z) { const i = Math.floor((x - GX) / CELL), j = Math.floor((z - GZ) / CELL); if (i < 0 || j < 0 || i >= NX || j >= NZ) return [0, 0]; const k = j * NX + i; for (let q = start[k]; q < start[k + 1]; q++) { const t = items[q], a = gi[t] * 3, b = gi[t + 1] * 3, c = gi[t + 2] * 3, d = (pos[b + 2] - pos[c + 2]) * (pos[a] - pos[c]) + (pos[c] - pos[b]) * (pos[a + 2] - pos[c + 2]); if (!d) continue; const u = ((pos[b + 2] - pos[c + 2]) * (x - pos[c]) + (pos[c] - pos[b]) * (z - pos[c + 2])) / d, v = ((pos[c + 2] - pos[a + 2]) * (x - pos[c]) + (pos[a] - pos[c]) * (z - pos[c + 2])) / d; if (u >= 0 && v >= 0 && u + v <= 1) return [cls[t / 3], u * pos[a + 1] + v * pos[b + 1] + (1 - u - v) * pos[c + 1]]; } return [0, 0]; }
const TC = [0, '#7c8a45', '#7d9947', '#a5a555'].map((c) => new THREE.Color(c || 0)), tuftAt = new THREE.Vector3(1e9, 0, 0);
function plant() {
  if (camera.position.y - groundAt(camera.position.x, camera.position.z) > 22) { tuft.visible = false; return; } tuft.visible = true; if (tuftAt.distanceTo(camera.position) < 7) return; tuftAt.copy(camera.position);
  const st = small ? 0.95 : 0.72, R = Math.sqrt(TUFT / 3.1) * st, cx = Math.round(camera.position.x / st), cz = Math.round(camera.position.z / st), n = Math.floor(R / st); let k = 0; const hsh = (a, b, c) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { if (i * i + j * j > n * n || k >= TUFT) continue; const a = cx + i, b = cz + j, x = (a + hsh(a, b, 1)) * st, z = (b + hsh(a, b, 2)) * st, [c, y] = classAt(x, z); if (!c || y < U.tide.value - 0.2 && y < -1.6) continue; const e = 1 - Math.sqrt(i * i + j * j) / n, h = (c === 3 ? 0.75 : c === 1 ? 0.5 + 0.55 * (hsh(a, b, 5) > 0.86) : 0.3) * (0.6 + hsh(a, b, 3) * 0.7) * Math.min(1, e * 4); M4.compose(V3.set(x, y, z), QT.setFromAxisAngle(UP, hsh(a, b, 4) * 6.28), S3.set(1.1, h, 1.1)); tuft.setMatrixAt(k, M4); tuft.setColorAt(k, CL.copy(TC[c]).multiplyScalar(0.8 + hsh(a, b, 6) * 0.5)); k++; }
  tuft.count = k; tuft.instanceMatrix.needsUpdate = true; tuft.instanceColor.needsUpdate = true;
}
// ---- names as engraved: whole on the screen, clear of the panels, and not across a building that stands in front
const labels = W.names.filter((n) => n[1] !== 'milestone').map(([n, k, x, z]) => {
  const e = document.createElement('span'); e.textContent = n; e.className = 'n ' + k; $('#names').append(e);
  const g = Math.max(groundAt(x, z), 0), roof = k === 'works' ? SOLID.reduce((t, b) => (Math.hypot(b.x - x, b.z - z) < 25 ? Math.max(t, b.top + 1.5) : t), 0) : 0;
  return { e, k, w: e.offsetWidth, p: new THREE.Vector3(x, Math.max(g + (k === 'village' ? 24 : 13), roof), z) };
});
let showNames = !Q.has('nonames'), panels = [], near = []; if (Q.has('bare')) document.querySelectorAll('.p').forEach((e) => (e.style.display = 'none'));
function survey() { // what the names must keep clear of: the open panels, and the buildings close by
  panels = [...document.querySelectorAll('.p')].map((e) => e.getBoundingClientRect()).filter((r) => r.width); const c = camera.position; near = SOLID.filter((b) => Math.hypot(b.x - c.x, b.z - c.z) < 170);
}
function hidden(p) { // does a building near by stand between the eye and the name?
  const o = camera.position; for (const b of near) {
    if (Math.hypot(b.x - p.x, b.z - p.z) < 25) continue; let t0 = 0, t1 = 1; const ox = o.x - b.x, oz = o.z - b.z, dx = p.x - o.x, dz = p.z - o.z;
    for (const [a, d, h] of [[ox * b.c + oz * b.s, dx * b.c + dz * b.s, b.w], [oz * b.c - ox * b.s, dz * b.c - dx * b.s, b.d]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(a) > h) t1 = -1; continue; } const u = (-h - a) / d, v = (h - a) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
    if (t0 < t1 && o.y + (p.y - o.y) * t0 < b.top) return true;
  } return false;
}
const first = (l) => (cur?.first?.includes(l.e.textContent) ? 1 : 0); // names that matter most to a view are placed before the rest
// ---- stories to find: a small tab stands over each place, with its year, and its title when you come near
const pins = VJ.finds.map((f) => { const e = document.createElement('button'), y = document.createElement('b'), s = document.createElement('span'); y.textContent = f.year; s.textContent = f.title; e.append(y, s); e.className = 'pin'; e.tabIndex = -1; $('#pins').append(e); const wide = e.offsetWidth; s.hidden = true; const slim = e.offsetWidth; e.onclick = () => { go(f); $('#c').focus({ preventScroll: true }); }; const [x, z, up = 12] = f.at; return { f, e, s, wide, slim, p: new THREE.Vector3(x, Math.max(groundAt(x, z), 0) + up, z) }; }); // the list of viewpoints holds the same stories for the keyboard
function drawPins(w, h, used) {
  const on = showNames && !fly && (tour === null || moved); for (const [q, d] of pins.map((q) => [q, q.p.distanceTo(camera.position)]).sort((a, b) => a[1] - b[1])) {
    V3.copy(q.p).project(camera); const long = d < 650 && w > 700, half = (long ? q.wide : q.slim) / 2 + 3, x = (V3.x * 0.5 + 0.5) * w, y = (0.5 - V3.y * 0.5) * h, box = { left: x - half, right: x + half, top: y - 40, bottom: y + 3 }, meets = (r) => r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
    const ok = on && q.f !== cur && V3.z < 1 && d < 3200 && d > 12 && x > half && x < w - half && y > 46 && y < h - 6 && !panels.some(meets) && !used.some(meets); if (ok) { used.push(box); q.s.hidden = !long; q.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; } q.e.style.display = ok ? '' : 'none';
  }
}
let seen = ''; // names and tabs are placed again only when the eye, the page or the panels have changed
function drawNames() {
  const c = camera.position, now = [c.x, c.y, c.z, st.yaw, st.pitch, camera.fov, camera.view?.enabled && camera.view.offsetY, innerWidth, innerHeight, showNames, cur?.id, tour, moved, !!fly, ...panels.map((r) => `${r.left},${r.top},${r.right},${r.bottom}`)].join(); if (now === seen) return; seen = now;
  const w = innerWidth, h = innerHeight, used = [], up = camera.position.y - groundAt(camera.position.x, camera.position.z), reach = Math.min(1, 0.3 + up / 70); drawPins(w, h, used); // near the ground only near names
  for (const [l, d] of labels.map((l) => [l, l.p.distanceTo(camera.position)]).sort((a, b) => first(b[0]) - first(a[0]) || a[1] - b[1])) {
    V3.copy(l.p).project(camera); const max = ({ village: 4200, river: 3800, marsh: 3200, forest: 3500 }[l.k] || 1500) * (l.k === 'village' ? Math.max(reach, 0.6) : reach), half = l.w / 2 + 5, tall = l.k === 'village' ? 29 : 23, px = (V3.x * 0.5 + 0.5) * w, y = (0.5 - V3.y * 0.5) * h, x = Math.max(half, Math.min(w - half, px));
    let ok = showNames && V3.z < 1 && d < max && d > 25 && px > 0 && px < w && Math.abs(x - px) < half * 0.7 && y > tall + 4 && y < h - 6;
    const box = { left: x - half, right: x + half, top: y - tall, bottom: y + 2 }, meets = (r) => r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
    ok = ok && !panels.some(meets) && !used.some(meets) && !hidden(l.p); if (ok) { used.push(box); l.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; l.e.style.opacity = Math.min(1, 1.6 - (1.3 * d) / max); } l.e.style.display = ok ? '' : 'none';
  }
}
// ---- moving about
const st = { yaw: 0, pitch: 0, walk: false, v: new THREE.Vector3() }, keys = new Set(); let fly = null, dirty = 0;
const look = (p, t) => { const d = new THREE.Vector3(...t).sub(new THREE.Vector3(...p)); return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]; };
// An upright screen is widened to about 40 degrees across, and the subject is centred in the space the panels leave free
const fovFor = (v) => { const a = innerWidth / innerHeight; return a < 1 ? Math.min(80, Math.max(v.fov, 114.6 * Math.atan(0.364 / a))) : v.fov; };
function frame() { const w = innerWidth, h = innerHeight, t = $('#top').getBoundingClientRect(), b = $('#bar').getBoundingClientRect(); if (w < 700 && h > w && b.top > t.bottom) camera.setViewOffset(w, h, 0, Math.round(h / 2 - (t.bottom + b.top) / 2), w, h); else camera.clearViewOffset(); }
let cur = null, moved = false, tour = null, last5 = null; let shutStory = false; const pose = { p: new THREE.Vector3(), y: 0, t: 0 };
function go(v, quick, stop = null) { // stop: the number of an early story, or null when the reader chooses places freely
  cur = v; shutStory = false; tour = stop; if (stop !== null) last5 = stop; panel(); fold(true);
  const T = stop === null ? v.hour : VJ.tour[stop].hour; if (T !== undefined) setHour(T); later(v.show || null, quick); lift(!!v.lift);
  $('#later').href = '../world/' + (v.later ? '?story=' + v.later : v.shared ? '?view=' + v.id : ''); $('#later').textContent = v.later ? 'See this place about 1900' : v.shared ? 'See this same view about 1900' : 'See the landscape about 1900';
  st.walk = false; $('#walk').setAttribute('aria-pressed', 'false'); const aim = innerWidth < innerHeight && v.upright ? { ...v, ...v.upright } : v, [y, p] = look(aim.position, aim.target), P = new THREE.Vector3(...aim.position), f = fovFor(v); P.y = Math.max(P.y, groundAt(P.x, P.z) + 1.65); pose.p.copy(P); pose.y = y; pose.t = p; frame();
  address();
  if (quick || matchMedia('(prefers-reduced-motion: reduce)').matches) { camera.position.copy(P); st.yaw = y; st.pitch = p; camera.fov = f; camera.updateProjectionMatrix(); fly = null; }
  else { let dy = y - st.yaw; dy -= Math.round(dy / 6.28318) * 6.28318; fly = { t: 0, a: camera.position.clone(), b: P, y0: st.yaw, dy, p0: st.pitch, p1: p, f0: camera.fov, f1: f, lift: Math.min(260, camera.position.distanceTo(P) * 0.09) }; }
}
function address() { if (!cur.id) return; const u = new URL(location); u.searchParams.delete('view'); u.searchParams.delete('stop'); tour === null ? u.searchParams.set('view', cur.id) : u.searchParams.set('stop', tour + 1); history.replaceState(0, '', u); }
// ---- five early stories, and the panel that shows either a story or a place
function panel() {
  const s = telling(), on = !!s, five = tour !== null; $('#top').classList.toggle('on', on); for (const e of ['#tour', '#bread', '#steps']) $(e).hidden = !on; for (const e of ['#view', '#start']) $(e).hidden = on; $('#prev').hidden = $('#next').hidden = !five; $('#show').hidden = !on || !LAYERS[cur.show];
  $('#hint').hidden = moved || on; $('#note').textContent = (s ? s.text : cur.note) || ''; $('#view').value = cur.id; $('#start').textContent = last5 === null ? 'Five early stories' : `Return to story ${last5 + 1} of ${VJ.tour.length}`;
  if (s) { $('#count').textContent = five ? `Early stories, ${tour + 1} of ${VJ.tour.length}` : `Found on the map: ${s.year}`; $('#stop').textContent = s.title; $('#prev').disabled = !tour; $('#next').textContent = tour === VJ.tour.length - 1 ? 'Explore' : 'Next'; }
}
const telling = () => (tour !== null ? VJ.tour[tour] : cur?.title && !shutStory ? cur : null), place = (id) => VJ.views.find((v) => v.id === id) || VJ.finds.find((v) => v.id === id), story = (i, quick) => go(place(VJ.tour[i].view), quick, i), leave = () => { tour = null; shutStory = true; later(null); lift(false); panel(); fold(true); address(); };
$('#prev').onclick = () => { if (tour) story(tour - 1); if (!tour) $('#next').focus(); }; $('#next').onclick = () => { if (tour < VJ.tour.length - 1) return story(tour + 1); last5 = null; leave(); $('#view').focus(); }; $('#leave').onclick = () => { leave(); $('#view').focus(); }; $('#start').onclick = () => { story(last5 ?? 0); $('#next').focus(); };
$('#bread').onclick = () => {
  const s = telling(), add = (to, tag, text) => { const e = document.createElement(tag); e.textContent = text; $(to).append(e); return e; }; $('#rtitle').textContent = s.title; $('#rtext').replaceChildren(); $('#near').replaceChildren(); for (const p of s.more) add('#rtext', 'p', p); $('#sources').textContent = s.sources;
  $('#rnear').hidden = !s.also; for (const id of s.also || []) add('#near', 'button', place(id).name || place(id).title).onclick = () => { shut(); go(place(id)); $(telling() ? '#bread' : '#start').focus(); }; keys.clear(); $('#read').hidden = false; $('#read').scrollTop = 0; $('#rtitle').focus();
};
const shut = () => { $('#read').hidden = true; $('#bread').focus(); }; $('#rclose').onclick = shut;
const dialog = () => !$('#about').hidden || !$('#read').hidden;
// the introduction: open at each new place, folded away on a small screen once the reader sets off
function fold(open) { $('#more').hidden = !open; $('#intro').hidden = !open || !!telling() || (moved && innerWidth < 700); const b = $('#fold'); b.setAttribute('aria-expanded', open); b.textContent = open ? 'Hide' : 'Show'; b.setAttribute('aria-label', (open ? 'Hide' : 'Show') + ' the note on this place'); }
$('#fold').onclick = () => fold($('#more').hidden);
function setOff() { fly = null; if (!moved) { moved = true; $('#hint').hidden = true; fold(!$('#more').hidden); } if (innerWidth < 700 && !$('#more').hidden) fold(false); }
$('#back').onclick = () => { go(cur, false, tour); $('#c').focus({ preventScroll: true }); };
for (const v of [...VJ.views, ...VJ.finds]) { const o = document.createElement('option'); o.value = v.id; o.textContent = v.year ? `${v.title}, ${v.year}` : v.name; $(v.year ? '#found' : v.shared ? '#shared' : '#own').append(o); }
$('#view').onchange = (e) => { go(place(e.target.value)); if (telling()) $('#bread').focus(); };
const toggle = (id, f) => ($(id).onclick = (e) => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); f(on); });
toggle('#bnames', (on) => (showNames = on));
toggle('#walk', (on) => { st.walk = on; setOff(); }); toggle('#bsheet', (on) => { const i = $('#sheet img'); if (!i.src) i.src = i.dataset.src; $('#sheet').hidden = !on; });
toggle('#babout', (on) => { $('#read').hidden = true; $('#about').hidden = !on; keys.clear(); (on ? $('#about h2') : $('#babout')).focus(); }); $('#about button').onclick = () => $('#babout').click();
// ---- the tide and its mills, on one cycle; the railway and the flood, which stories bring in
const M = mills({ W, scene, mat: houseMat, wmat, U, waters: W.water, water, ground: U.cut, abbey: ((h) => { const k = W.kinds.indexOf('abbeymill'); for (let i = 0; i < h.length; i += 8) if (h[i] === k) return [h[i + 1], h[i + 2], h[i + 3]]; })(arr('house')) }); let hour = 0, now6 = null, running = !Q.has('shot') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
function setHour(h) { hour = ((h % CYCLE) + CYCLE) % CYCLE; now6 = stateAt(hour); U.tide.value = now6.tide; M.set(now6); for (const m of afloat) m.position.y = Math.max(M.levelOf(m.userData.water, now6), -1.1); }
const setTide = (y) => { setHour(ebbHour(y)); dirty = 0; }, tell = () => { const s = words(hour, now6), e = $('#state'); if (e.textContent !== s) { e.textContent = s; $('#tide').setAttribute('aria-valuetext', s); } if (document.activeElement !== $('#tide') || running) $('#tide').value = hour; };
const run = (on) => { running = on; $('#run').textContent = on ? 'Stop the tide' : 'Run the tide'; $('#run').setAttribute('aria-pressed', on); }; run(running); $('#run').onclick = () => run(!running); $('#tide').max = CYCLE; $('#tide').oninput = (e) => { run(false); setHour(+e.target.value); dirty = 0; tell(); };
const LAYERS = { railway: ['Hide the railway', 'Show the railway'], flood: ['Hide the flood', 'Show the flood'] }; let R = null, F = null, layer = null;
function clearLine(on) { // the houses, trees and hedges that stood in the way of the railway
  for (const c of chunks) { if (!(c.reached ??= R.covers(c.x, c.z) || c.list.some((t) => R.covers(t[0], t[2], t[4] > 1.5 ? 7 : 3)))) continue; c.list.forEach((t, n) => { if (!(t.way ??= R.covers(t[0], t[2], 7) ? 1 : 2) || t.way === 2) return; for (const m of [c.near, c.far]) if (m) { M4.compose(V3.set(t[0], t[1], t[2]), QT.setFromAxisAngle(UP, -t[3]), on ? S3.set(0, 0, 0) : S3.set(t[4], t[5], t[6])); m.setMatrixAt(n, M4); m.instanceMatrix.needsUpdate = true; } }); }
}
function later(name, quick) {
  if (name === 'railway' && !R) { R = railway(LINE.line, groundAt, houseMat); scene.add(R.group); } if (name === 'flood' && !F) { F = flood(wmat); scene.add(F.mesh); } if (name === layer) return;
  if (R) { R.group.visible = name === 'railway'; if (R.group.visible) R.start(); if (R.group.visible || layer === 'railway') clearLine(R.group.visible); } if (F) { F.mesh.visible = name === 'flood'; quick || matchMedia('(prefers-reduced-motion: reduce)').matches ? F.settle() : F.start(); } layer = name; dirty = 0; if (cur?.show) { $('#show').textContent = LAYERS[cur.show][name ? 0 : 1]; }
}
$('#show').onclick = () => later(layer ? null : cur.show); const lift = (on) => { if (!!U.cut.value !== on) { M.open(on); dirty = 0; tick = 0; } };
const cv = $('#c'), ptr = new Map(); let pinch = 0;
cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); fly = null; pinch = 0; }; cv.onpointerup = cv.onpointercancel = (e) => { ptr.delete(e.pointerId); pinch = 0; };
const ahead = (d) => { const c = camera.getWorldDirection(V3); if (st.walk) { c.y = 0; c.normalize(); } camera.position.addScaledVector(c, d); }, pace = () => (st.walk ? 5 : Math.max(9, (camera.position.y - groundAt(camera.position.x, camera.position.z)) * 0.9));
cv.onpointermove = (e) => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); setOff(); if (ptr.size === 1) { const k = (camera.fov / 57.3 / innerHeight) * 1.15; st.yaw += dx * k; st.pitch = Math.max(-1.5, Math.min(1.2, st.pitch + dy * k)); } else { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) ahead(((d - pinch) / innerHeight) * pace() * 4); pinch = d; } };
cv.addEventListener('wheel', (e) => { e.preventDefault(); setOff(); ahead(-Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100) * pace() * 0.35); }, { passive: false });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && dialog()) return $('#read').hidden ? $('#babout').click() : shut(); if (e.target.matches('select,input') || dialog()) return; keys.add(e.key.toLowerCase()); if (e.key.startsWith('Arrow')) e.preventDefault(); }); addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
document.querySelectorAll('[data-k]').forEach((b) => { b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); keys.add(b.dataset.k); }; b.onpointerup = b.onpointercancel = () => keys.delete(b.dataset.k); b.onkeydown = (e) => e.key === 'Enter' && keys.add(b.dataset.k); b.onkeyup = () => keys.delete(b.dataset.k); });
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; if (cur) { frame(); if (!fly) camera.fov = fovFor(cur); } camera.updateProjectionMatrix(); } addEventListener('resize', resize); resize();
const SG = W.sheetgrid; function sheetPx(x, z) { const g = SG.px, u = Math.max(0, Math.min(g[0].length - 1.001, (x - SG.x0) / SG.step)), v = Math.max(0, Math.min(g.length - 1.001, (z - SG.z0) / SG.step)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return [0, 1].map((k) => (g[j][i][k] * (1 - a) + g[j][i + 1][k] * a) * (1 - b) + (g[j + 1][i][k] * (1 - a) + g[j + 1][i + 1][k] * a) * b); }
function lod() { const p = camera.position, hi = p.y - 5; for (const c of chunks) { const d = Math.max(0, Math.hypot(Math.max(0, Math.hypot(p.x - c.x, p.z - c.z) - c.h), hi * 0.8)), n = d < c.reach || !c.far, on = d < c.limit && !(c.lift && U.cut.value); if (c.near) c.near.visible = on && n; if (c.far) c.far.visible = on && !n; } }
const lastS = new THREE.Vector3(1e9, 0, 0); function shade() { const c = camera.getWorldDirection(V3), g = groundAt(camera.position.x, camera.position.z), h = camera.position.y - g, R = Math.min(900, 110 + h * 1.6), t = new THREE.Vector3(camera.position.x + c.x * R * 0.72, g, camera.position.z + c.z * R * 0.72); if (dirty && lastS.distanceTo(t) < R * 0.1) return; dirty = 1; lastS.copy(t); const s = sun.shadow.camera; s.left = s.bottom = -R; s.right = s.top = R; s.near = 10; s.far = R * 2 + 900; s.updateProjectionMatrix(); sun.target.position.copy(t); sun.position.copy(t).addScaledVector(SUN, R + 400); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true; }
let last = performance.now(), tick = 0;
function step(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; U.time.value += dt; if (running) setHour(hour + (dt * CYCLE) / SECONDS); M.turn(now6, dt); if (layer === 'railway') R.run(dt); if (layer === 'flood') F.run(dt);
  if (fly) { fly.t = Math.min(1, fly.t + dt / 2.4); const k = fly.t * fly.t * (3 - 2 * fly.t); camera.position.lerpVectors(fly.a, fly.b, k); camera.position.y += Math.sin(k * 3.1416) * fly.lift; st.yaw = fly.y0 + fly.dy * k; st.pitch = fly.p0 + (fly.p1 - fly.p0) * k; camera.fov = fly.f0 + (fly.f1 - fly.f0) * k; camera.updateProjectionMatrix(); if (fly.t === 1) fly = null; }
  const f = (keys.has('w') || keys.has('arrowup') || keys.has('fwd')) - (keys.has('s') || keys.has('arrowdown') || keys.has('back')), r = keys.has('d') - keys.has('a'), y = keys.has('e') - keys.has('q'), sp = pace() * dt * (keys.has('shift') ? 3 : 1); st.yaw += (keys.has('arrowleft') - keys.has('arrowright')) * dt * 1.1; if (f || r || y) { setOff(); if (f) ahead(f * sp); camera.position.x += Math.cos(st.yaw) * r * sp; camera.position.z -= Math.sin(st.yaw) * r * sp; camera.position.y += y * sp; }
  camera.position.x = Math.max(-3100, Math.min(3400, camera.position.x)); camera.position.z = Math.max(-3900, Math.min(4100, camera.position.z)); const g = groundAt(camera.position.x, camera.position.z); if (st.walk) { const e = Math.max(g, U.tide.value - 0.4) + 1.65; camera.position.y += (e - camera.position.y) * Math.min(1, dt * 6); } camera.position.y = Math.min(2600, Math.max(Math.max(g, -0.5) + 1.2, camera.position.y));
  camera.rotation.set(st.pitch, st.yaw, 0); camera.updateMatrixWorld(); if (tick++ % 6 === 0) { lod(); plant(); survey(); tell(); const away = cur && !fly && (camera.position.distanceTo(pose.p) > 1 || Math.abs(st.yaw - pose.y) % 6.28318 > 0.12 || Math.abs(st.pitch - pose.t) > 0.12); if ($('#back').hidden === !!away) $('#back').hidden = !away; $('#where').textContent = `${Math.round(camera.position.y - g)} m above the ground`; if (!$('#sheet').hidden) { const [x, z] = sheetPx(camera.position.x, camera.position.z), k = 100 / 1020; $('#dot').style.left = (x - 440) * k + '%'; $('#dot').style.top = ((z - 3440) / 1260) * 100 + '%'; $('#dot').style.transform = `rotate(${-st.yaw}rad)`; } } if (innerWidth < 700 && dialog() && tick % 10 !== 1) return; shade(); renderer.render(scene, camera); drawNames(); // a dialog fills a phone: six drawings a second are enough behind it
}
setTide(0.35); if (running) setHour(0.2); place(Q.get('view')) ? go(place(Q.get('view')), true) : story(Math.max(0, Math.min(VJ.tour.length, Math.floor(+Q.get('stop')) || 1) - 1), true);
const named = (id) => (id.startsWith('stop-') ? story(+id.slice(5) - 1, true) : go(place(id), true)); $('#load').remove();
window.world1805 = { draw: () => { tick = 0; dirty = 0; step(performance.now()); step(performance.now()); }, go: (id) => { named(id); dirty = 0; tick = 0; tuftAt.x = 1e9; step(performance.now()); }, names: (id) => { named(id); camera.rotation.set(st.pitch, st.yaw, 0); camera.updateMatrixWorld(); survey(); drawNames(); }, at: (p, t, fov = 62) => { go({ position: p, target: t, fov, id: '' }, true); dirty = 0; tick = 0; tuftAt.x = 1e9; step(performance.now()); step(performance.now()); }, setTide, setHour: (h) => { run(false); setHour(h); dirty = 0; tell(); }, later: (n, q) => { later(n, q); }, lift, place, tide: () => now6.tide, water: () => stateAt(hour), layer: () => layer, info: () => renderer.info.render, ids: [...[...VJ.views, ...VJ.finds].map((v) => v.id), ...VJ.tour.map((s, i) => `stop-${i + 1}`)], groundAt, camera, stop: () => renderer.setAnimationLoop(null) };
if (!Q.has('shot')) renderer.setAnimationLoop(step); else step(performance.now());
document.documentElement.dataset.ready = '1';
