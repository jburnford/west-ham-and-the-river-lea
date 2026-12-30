// The tide and the tide mills on one repeating cycle of 12.42 hours. Hours are counted from high water.
// The tide is a plain curve between the levels used elsewhere on this map; when each mill starts and stops is a guess at how such mills were worked.
import * as THREE from './vendor/three.module.js';
import { millWheel, gear, shaft, gate, foam, millDam, raceWalls, millPit, RACES } from './models.js';
export const CYCLE = 12.42, SECONDS = 150; // one tide, and how long it lasts on the page
const HIGH = 1.55, LOW = -2, N = 1242, height = (h) => (HIGH + LOW) / 2 + ((HIGH - LOW) / 2) * Math.cos((2 * Math.PI * h) / CYCLE), ABBEY = 0.75;
export const ebbHour = (y) => (Math.acos(Math.max(-1, Math.min(1, (y - (HIGH + LOW) / 2) / ((HIGH - LOW) / 2)))) * CYCLE) / (2 * Math.PI);
// one tide worked out in steps: the level outside, the lower pond (Three Mills), the upper ponds (Stratford), and how hard each group of mills is running, 0 to 1
const table = (() => {
  const keys = ['tide', 'low', 'up', 'lowRun', 'upRun', 'abbeyRun'], t = Object.fromEntries(keys.map((k) => [k, new Float32Array(N + 1)])), dt = CYCLE / N; let low = HIGH, up = HIGH, on = [false, false], ready = true, run = [0, 0, 0];
  for (let c = 0; c < 4; c++) for (let i = 0; i <= N; i++) { // a few tides over, until the last repeats the one before
    const h = i * dt, T = height(h), ease = (k, to) => (run[k] += Math.max(-dt / 0.12, Math.min(dt / 0.12, to - run[k])));
    if (T >= low) { low = T; on[0] = false; ready = true; } else { if (!on[0] && ready && h < CYCLE / 2 && low - T > 1.1) on[0] = true; if (on[0] && (low < -0.5 || low - T < 0.6)) { on[0] = false; ready = false; } if (on[0]) low -= 0.3 * dt; }
    if (low >= up) { up = low; on[1] = false; } else { if (!on[1] && up - low > 0.9) on[1] = true; if (up - low < 0.5) on[1] = false; if (on[1]) up -= 0.22 * dt; }
    ease(0, +on[0]); ease(1, +on[1]); ease(2, +(ABBEY - T > 1.1)); t.tide[i] = T; t.low[i] = low; t.up[i] = up; t.lowRun[i] = run[0]; t.upRun[i] = run[1]; t.abbeyRun[i] = run[2];
  } return t;
})();
export function stateAt(h) { const u = ((((h % CYCLE) + CYCLE) % CYCLE) / CYCLE) * N, i = Math.min(N - 1, Math.floor(u)), k = u - i, o = {}; for (const n in table) o[n] = table[n][i] * (1 - k) + table[n][i + 1] * k; return o; }
export function words(h, s) { // the state of the water and the mills in a few words
  const q = ((h % CYCLE) + CYCLE) % CYCLE, a = q < 0.6 || q > CYCLE - 0.6 ? 'High tide' : Math.abs(q - CYCLE / 2) < 0.6 ? 'Low tide' : q < CYCLE / 2 ? 'Tide falling' : 'Tide rising', l = s.lowRun > 0.5, u = s.upRun > 0.5;
  return `${a}. ${l && u ? 'All the mills at work' : l ? 'Three Mills at work' : u ? 'Stratford mills at work' : q < CYCLE / 2 ? 'Mills waiting' : 'Ponds filling'}`;
}
export function mills({ W, scene, mat, wmat, U, waters, ground, water, abbey }) { // ground: the uniform that opens the floor of the House Mill
  const parts = [], add = (g, to = scene) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; to.add(m); return m; }, frames = W.mills.map((m) => { const g = new THREE.Group(); g.position.set(m.x, 0, m.z); g.rotation.y = -m.a; scene.add(g); return g; });
  const FOAM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uRun: { value: 0 }, uN: { value: null }, uT: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) } }]), vertexShader: '#include <fog_pars_vertex>\nvarying vec2 q; void main(){ q=uv; vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}', fragmentShader: '#include <fog_pars_fragment>\nuniform sampler2D uN; uniform float uT,uRun; uniform vec2 uSize; varying vec2 q; void main(){ vec2 m=q*uSize; m.y+=uT*2.2; float n=texture2D(uN,m/vec2(5.1,9.)).r*.6+texture2D(uN,(m+3.)/vec2(1.9,3.3)).g*.4; float a=smoothstep(.36,.72,n)*smoothstep(0.,.55,q.y)*smoothstep(0.,.18,q.x)*smoothstep(1.,.82,q.x)*uRun; gl_FragColor=vec4(vec3(.80,.80,.74),a*.85);\n#include <colorspace_fragment>\n#include <fog_fragment>\n}' });
  const spray = (to, x, z, w, l, level, run) => { const f = new THREE.Mesh(foam(w, l), FOAM.clone()); f.material.uniforms.uN = U.noise; f.material.uniforms.uT = U.time; f.material.uniforms.uSize.value.set(w, l); f.position.set(x, 0, z); f.renderOrder = 2; to.add(f); parts.push((s) => { f.position.y = Math.max(level(s), f.userData.floor ?? -9) + 0.05; f.material.uniforms.uRun.value = run(s); f.visible = run(s) > 0.02; }); return f; };
  const wheels = [], turn = (g, to, x, y, z, rate, run) => { const m = add(g, to); m.position.set(x, y, z); wheels.push({ m, rate, run }); return m; }, WHEEL = millWheel(2.4, 1.7), inRace = (x, z) => W.mills.some((m) => { if (!m.wheel) return false; const a = x - m.x, b = z - m.z, c = Math.cos(m.a), s = Math.sin(m.a), u = a * c + b * s, v = b * c - a * s; return u > -13.4 && u < -9.7 && Math.abs(v) < 12; });
  const lowPond = W.mills.find((m) => m.kind === 'housemill').pond;
  W.mills.forEach((m, i) => { if (!m.wheel) return; const f = frames[i]; add(millDam(m.dam, inRace)); add(raceWalls(), f); const g = add(gate(2.8, 3.7), f); g.position.set(-11.55, -1.9, -4); parts.push((s) => (g.position.y = -1.9 + s.upRun * 1.1)); turn(WHEEL, f, -11.55, 0.9, 0.4, 1.2, (s) => s.upRun); spray(f, -11.55, 1.6, 3, 17, (s) => s.low, (s) => s.upRun); });
  // the House Mill: broken water where the four races come out, and the pit that is seen when the building is lifted off
  const hi = W.mills.findIndex((m) => m.kind === 'housemill'), hf = frames[hi], pit = new THREE.Group(); pit.visible = false; hf.add(pit); add(millPit(), pit);
  const sheet = (z0, z1, level) => { const g = new THREE.PlaneGeometry(26, z1 - z0); g.rotateX(-Math.PI / 2); g.translate(0, 0, (z0 + z1) / 2); const m = new THREE.Mesh(g, wmat); pit.add(m); parts.push((s) => (m.position.y = level(s))); }; sheet(-8.5, -3, (s) => s.low); sheet(-3, 16.4, (s) => s.tide);
  RACES.forEach(([x, w], k) => {
    turn(millWheel(3, w - 0.5), pit, x, 0.75, 2, 1, (s) => s.lowRun); const g = add(gate(w, 4.3), pit); g.position.set(x, -2.35, -3); parts.push((s) => (g.position.y = -2.35 + s.lowRun * 1.3)); spray(hf, x, 16.6, w + 0.6, 13, (s) => s.tide, (s) => s.lowRun); spray(pit, x, 4.2, w - 0.3, 12, (s) => s.tide, (s) => s.lowRun);
    const side = k ? 1 : -1, px = x + side * (w / 2 + 0.85); if (k) { turn(gear(1.75, 40), pit, px, 0.75, 2, 1, (s) => s.lowRun); const up = new THREE.Group(); up.position.set(px, 2.72, 3.75); pit.add(up); add(shaft(4, 0.36), up); const wal = add(gear(0.62, 14, '#4a4038'), up), spur = add(gear(1.5, 36), up); wal.rotation.z = spur.rotation.z = Math.PI / 2; spur.position.y = 3.4; wheels.push({ m: up, rate: 2.7, run: (s) => s.lowRun, axis: 'y' }); }
  });
  const ci = W.mills.findIndex((m) => m.kind === 'watermill' && !m.wheel); if (ci >= 0) spray(frames[ci], 0, 6.4, 6, 11, (s) => s.tide, (s) => s.lowRun);
  if (abbey) { const g = new THREE.Group(); g.position.set(abbey[0], 0, abbey[1]); g.rotation.y = -abbey[2]; scene.add(g); spray(g, 4.4, 1.2, 7.5, 13, (s) => s.tide, (s) => s.abbeyRun); } // Abbey Mill: its pond is the upper Channelsea, and the water comes out between the posts
  const seated = waters.map((k, i) => [k, i]).filter(([k]) => k === 'pond').map(([, i]) => i), tides = waters.map((k, i) => [k, i]).filter(([k]) => k === 'tide').map(([, i]) => i);
  return {
    pit, frame: hf, set(s) { for (const i of tides) water[i].position.y = s.tide; seated.forEach((i, k) => (water[i].position.y = k === lowPond ? s.low : s.up)); for (const f of parts) f(s); },
    turn(s, dt) { for (const w of wheels) { const v = w.run(s); if (v > 0.01) w.m.rotation[w.axis || 'x'] -= w.rate * v * dt; } },
    open(on) { pit.visible = on; ground.value = on ? 1 : 0; }, levelOf: (i, s) => (waters[i] === 'pond' ? (seated.indexOf(i) === lowPond ? s.low : s.up) : s.tide)
  };
}
