// The Olympic stadium of 2012 on the marsh of about 1900: the flood and work story opens with it (goods.js).
// Place, outline (301 by 261 metres) and height: OpenStreetMap. Its parts are drawn by eye from photographs of the stadium
// as it has been since 2016, with the wide roof added after the Games. No lettering or badges.
const AT = [-1250.5, -851.8], // the middle, in scene metres
  HALF = [130.5, 150.5], // half its width, west to east and north to south
  GROUND = 2.2;

export function raiseStadium({ engine }) {
  const { THREE, scene } = engine,
    // The water's reflections leave out this name, and show it again afterwards (world.js). So hiding works on the inside.
    outer = Object.assign(new THREE.Group(), { name: 'explanation' }),
    group = new THREE.Group();
  outer.position.set(AT[0], GROUND, AT[1]);
  outer.add(group);

  const at = (turn, r, y) => [
      Math.cos(turn * 2 * Math.PI) * HALF[0] * r,
      y,
      Math.sin(turn * 2 * Math.PI) * HALF[1] * r,
    ],
    chance = (n) => Math.abs(Math.sin(n * 127.1 + 3.7) * 43758.5453) % 1,
    sheet = () => ({ position: [], color: [] }),
    tint = new THREE.Color(),
    triangle = (to, a, b, c, colour) => {
      to.position.push(...a, ...b, ...c);
      tint.set(colour);
      for (let i = 0; i < 3; i++) to.color.push(tint.r, tint.g, tint.b);
    },
    quad = (to, a, b, c, d, colour) => (triangle(to, a, b, c, colour), triangle(to, a, c, d, colour)),
    // A band round the stadium from one ring to another
    band = (to, n, r0, y0, r1, y1, colour) => {
      for (let i = 0; i < n; i++)
        quad(to, at(i / n, r0, y0), at((i + 1) / n, r0, y0), at((i + 1) / n, r1, y1), at(i / n, r1, y1), colour(i));
    },
    from = new THREE.Vector3(),
    along = new THREE.Vector3(),
    side = new THREE.Vector3(),
    up = new THREE.Vector3(),
    tube = (to, a, b, thick, colour) => {
      from.set(...a);
      along
        .set(...b)
        .sub(from)
        .normalize();
      side.set(0, 1, 0);
      if (Math.abs(along.y) > 0.95) side.set(1, 0, 0);
      side.cross(along).normalize();
      up.crossVectors(along, side);
      const ring = (p) =>
        [0, 1, 2, 3, 4].map((i) => {
          const t = (i / 5) * 2 * Math.PI,
            s = Math.cos(t) * thick,
            u = Math.sin(t) * thick;
          return [p[0] + side.x * s + up.x * u, p[1] + side.y * s + up.y * u, p[2] + side.z * s + up.z * u];
        });
      const A = ring(a),
        B = ring(b);
      for (let i = 0; i < 5; i++) quad(to, A[i], A[(i + 1) % 5], B[(i + 1) % 5], B[i], colour);
    },
    solid = sheet(),
    clear = sheet(),
    WHITE = '#c9cdcc';

  // Paving, and the outer wall with its gates
  band(solid, 112, 0.98, 0.9, 1.07, 0.7, () => '#85817a');
  band(solid, 112, 1.07, 0.7, 1.08, -3, () => '#6e6a64');
  band(solid, 168, 0.985, 0, 0.985, 6.5, (i) => (i % 6 < 3 ? '#46505a' : WHITE));
  // The skirt of silver cushions
  for (let i = 0, n = 84; i < n; i++) {
    const a = at(i / n, 1, 6.5),
      b = at((i + 1) / n, 1, 6.5),
      c = at((i + 1) / n, 0.89, 13),
      d = at(i / n, 0.89, 13),
      m = at((i + 0.5) / n, 0.95, 11.6);
    [
      [a, b],
      [b, c],
      [c, d],
      [d, a],
    ].forEach(([p, q], k) => triangle(solid, p, q, m, ['#949ca0', '#868f94', '#a5acae', '#7a8389'][k]));
  }
  // The dark wall of the bowl leans outwards, with a frieze of coloured triangles
  band(solid, 112, 0.885, 12.5, 0.925, 37, () => '#1f2226');
  for (let i = 0, n = 112; i < n; i++) {
    const a = at(i / n, 0.902, 18),
      b = at((i + 1) / n, 0.902, 18),
      c = at((i + 1) / n, 0.924, 30),
      d = at(i / n, 0.924, 30),
      shade = (k) => ['#c4c8c8', '#5f2030', '#6a94ad', '#1f2226', '#aeb4b6'][Math.floor(chance(i * 2 + k) * 5)];
    triangle(solid, a, b, i % 2 ? c : d, shade(0));
    triangle(solid, ...(i % 2 ? [a, c, d] : [b, c, d]), shade(1));
  }
  // Pitch, and two tiers of seats with their gangways
  band(solid, 56, 0, 1.6, 0.45, 1.6, () => '#38602a');
  const line = (x0, z0, x1, z1) =>
    quad(solid, [x0, 1.75, z0], [x1, 1.75, z0], [x1, 1.75, z1], [x0, 1.75, z1], '#e8eee2');
  for (const s of [-1, 1]) (line(-34, s * 52 - 0.3, 34, s * 52 + 0.3), line(s * 34 - 0.3, -52, s * 34 + 0.3, 52));
  line(-34, -0.3, 34, 0.3);
  const seats = (i) => (i % 8 === 0 ? '#5b5f63' : Math.floor(i / 8) % 3 ? '#a3a8aa' : '#54202c');
  band(solid, 224, 0.45, 2.6, 0.66, 14, seats);
  band(solid, 112, 0.66, 14, 0.67, 18, () => '#24272b');
  band(solid, 224, 0.67, 18, 0.925, 37, seats);
  // The roof: dark metal outside, clear panels within, and an opening over the pitch
  band(solid, 112, 0.955, 41, 0.67, 45, (i) => (i % 14 ? '#4c5257' : '#34393e'));
  band(clear, 112, 0.67, 45.4, 0.42, 48.5, () => '#a9b0b2');
  const steel = (n, r0, y0, r1, y1, thick, shift = 0) => {
    for (let i = 0; i < n; i++) tube(solid, at(i / n, r0, y0), at((i + shift) / n, r1, y1), thick, WHITE);
  };
  steel(56, 0.67, 45.7, 0.42, 48.8, 0.35);
  steel(112, 0.67, 45.7, 0.67, 45.7, 0.6, 1);
  steel(112, 0.42, 48.8, 0.42, 48.8, 0.7, 1);
  steel(56, 0.47, 40.5, 0.47, 40.5, 0.5, 1);
  steel(56, 0.42, 48.8, 0.47, 40.5, 0.3, 0.5);
  steel(56, 0.47, 40.5, 0.42, 48.8, 0.3, 0.5);
  // The white ring of steel that holds the roof, on leaning columns
  steel(112, 1, 52.4, 1, 52.4, 0.75, 1);
  steel(112, 0.955, 40, 0.955, 40, 0.75, 1);
  steel(56, 1, 52.4, 0.955, 40, 0.42, 0.5);
  steel(56, 0.955, 40, 1, 52.4, 0.42, 0.5);
  steel(28, 0.955, 40, 0.9, 12, 0.6, 0.5);
  steel(28, 0.9, 12, 0.955, 40, 0.6, 0.5);

  for (const [parts, more] of [
    [solid, {}],
    [clear, { transparent: true, opacity: 0.6, depthWrite: false }],
  ]) {
    const g = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(parts))
      g.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, ...more })
    );
    mesh.castShadow = parts === solid;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  scene.add(outer);
  const redraw = () => {
      engine.renderer.shadowMap.needsUpdate = true;
      engine.invalidate();
    },
    button = document.createElement('button');
  button.type = 'button';
  button.className = 'goods-flood';
  const words = () => (button.textContent = group.visible ? 'Take the stadium away' : 'Put the stadium back');
  button.addEventListener('click', () => {
    group.visible = !group.visible;
    words();
    redraw();
  });
  words();
  redraw();
  return {
    button,
    end() {
      button.remove();
      scene.remove(outer);
      for (const m of group.children) (m.geometry.dispose(), m.material.dispose());
      redraw();
    },
  };
}
