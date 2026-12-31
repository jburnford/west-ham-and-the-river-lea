// People at work, for scenes rebuilt from old photographs: a few plain figures in caps and jackets, each pose one
// geometry with its own colours, drawn many times over. They stand still, as they do in a photograph.
const TROUSERS = '#35322e',
  JACKET = '#38352f',
  SKIN = '#b48a6c',
  CAP = '#3b362f',
  WOOD = '#85704f',
  IRON = '#54585a';

// joints in metres; the figure faces +z. s: each side takes the sign of its x.
const POSES = {
  stand: { hip: [0, 0.92, 0], neck: [0, 1.42, 0.02], feet: [[0.13, 0.04], [0.14, -0.08]], elbows: [[0.27, 1.13, -0.03], [0.27, 1.13, -0.05]], hands: [[0.22, 0.9, 0.12], [0.25, 0.86, 0.02]] },
  watch: { hip: [0, 0.92, 0], neck: [0.02, 1.43, -0.02], feet: [[0.19, 0.08], [0.15, -0.06]], elbows: [[0.33, 1.14, -0.08], [0.33, 1.14, -0.08]], hands: [[0.18, 0.96, 0.08], [0.18, 0.96, 0.08]] },
  dig: { hip: [0, 0.84, -0.12], neck: [0.03, 1.24, 0.27], feet: [[0.16, 0.3], [0.15, -0.28]], elbows: [[0.26, 0.96, 0.44], [0.3, 1.02, 0.1]], hands: [[0.06, 0.66, 0.62], [0.1, 0.92, 0.22]], tool: [[-0.12, 1.02, 0.08], [0.1, 0.12, 1.12]] },
  bend: { hip: [0, 0.84, -0.22], neck: [0, 1.0, 0.3], feet: [[0.17, 0.12], [0.16, -0.14]], elbows: [[0.25, 0.7, 0.42], [0.25, 0.68, 0.38]], hands: [[0.16, 0.36, 0.55], [0.18, 0.3, 0.5]] },
  push: { hip: [0, 0.88, -0.12], neck: [0, 1.36, 0.1], feet: [[0.12, 0.26], [0.12, -0.34]], elbows: [[0.31, 1.04, 0.02], [0.31, 1.04, 0.02]], hands: [[0.29, 0.74, 0.28], [0.29, 0.74, 0.28]], barrow: true },
  carry: { hip: [0, 0.92, 0], neck: [0, 1.41, 0.02], feet: [[0.12, 0.3], [0.12, -0.24]], elbows: [[0.34, 1.24, 0.2], [0.29, 1.1, -0.1]], hands: [[0.2, 1.5, 0.26], [0.22, 0.88, 0.1]], plank: true },
  fork: { hip: [0, 0.92, 0], neck: [0, 1.41, 0.04], feet: [[0.2, 0.14], [0.17, -0.14]], elbows: [[0.32, 1.12, 0.1], [0.32, 1.1, -0.06]], hands: [[0.12, 1.12, 0.34], [0.2, 0.9, 0.14]], tool: [[-0.3, 0.72, -0.05], [0.42, 1.62, 1.0]], head: 'fork' },
  shoulder: { hip: [0, 0.92, 0], neck: [0, 1.42, 0.02], feet: [[0.15, 0.1], [0.14, -0.1]], elbows: [[0.31, 1.16, 0.12], [0.28, 1.13, 0.02]], hands: [[0.22, 1.36, 0.2], [0.24, 0.9, 0.12]], tool: [[0.2, 1.1, 0.42], [0.25, 1.72, -0.2]], head: 'pick' },
  lead: { hip: [0, 0.92, 0], neck: [0, 1.42, 0], feet: [[0.13, 0.03], [0.14, -0.05]], elbows: [[0.33, 1.16, 0.06], [0.27, 1.13, -0.04]], hands: [[0.48, 1.12, 0.26], [0.24, 0.88, 0.04]] },
}; // prettier-ignore

// sleeves and body: for summer, when jackets are off
export function makeMen(THREE, { fine = true, sleeves = JACKET, body = JACKET } = {}) {
  const sides = fine ? 7 : 5,
    up = new THREE.Vector3(0, 1, 0);
  function kit() {
    const parts = { position: [], normal: [], color: [] },
      colour = new THREE.Color(),
      put = (geometry, matrix, hue) => {
        const g = geometry.toNonIndexed().applyMatrix4(matrix);
        colour.set(hue);
        parts.position.push(...g.attributes.position.array);
        parts.normal.push(...g.attributes.normal.array);
        for (let i = 0; i < g.attributes.position.count; i++) parts.color.push(colour.r, colour.g, colour.b);
        g.dispose();
        geometry.dispose();
      },
      m = () => new THREE.Matrix4();
    return {
      ball: (at, [x, y, z], hue) =>
        put(
          new THREE.SphereGeometry(1, sides + 1, fine ? 6 : 4),
          m().compose(new THREE.Vector3(...at), new THREE.Quaternion(), new THREE.Vector3(x, y, z)),
          hue
        ),
      limb(a, b, ra, rb, hue, flat = 1) {
        const from = new THREE.Vector3(...a),
          along = new THREE.Vector3(...b).sub(from),
          q = new THREE.Quaternion().setFromUnitVectors(up, along.clone().normalize());
        put(
          new THREE.CylinderGeometry(rb, ra, along.length(), sides).scale(1, 1, flat),
          m().compose(from.addScaledVector(along, 0.5), q, new THREE.Vector3(1, 1, 1)),
          hue
        );
      },
      box(at, size, hue, turn = [0, 0, 0]) {
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn));
        put(new THREE.BoxGeometry(...size), m().compose(new THREE.Vector3(...at), q, new THREE.Vector3(1, 1, 1)), hue);
      },
      wheel: (at, r, hue) =>
        put(new THREE.TorusGeometry(r, 0.025, 4, 12).rotateY(Math.PI / 2), m().setPosition(...at), hue),
      done() {
        const g = new THREE.BufferGeometry();
        for (const [name, list] of Object.entries(parts))
          g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
        return g;
      },
    };
  }
  function barrow(k, z = 0) {
    for (const s of [-1, 1]) {
      k.limb([s * 0.29, 0.74, z + 0.2], [s * 0.12, 0.3, z + 1.62], 0.025, 0.03, WOOD);
      k.box([s * 0.27, 0.28, z + 0.72], [0.05, 0.52, 0.05], WOOD);
      k.box([s * 0.3, 0.66, z + 1.02], [0.03, 0.28, 0.78], '#6d5b42', [0, 0, -s * 0.25]);
    }
    k.box([0, 0.54, z + 1.0], [0.5, 0.03, 0.76], '#6d5b42');
    k.box([0, 0.66, z + 1.42], [0.56, 0.3, 0.03], '#6d5b42', [0.4, 0, 0]);
    k.wheel([0, 0.21, z + 1.62], 0.2, IRON);
  }
  const made = {
    barrow() {
      const k = kit();
      barrow(k, -0.9);
      return k.done();
    },
  };
  for (const [name, p] of Object.entries(POSES))
    made[name] = () => {
      const k = kit(),
        side = [1, -1];
      side.forEach((s, i) => {
        const [fx, fz] = p.feet[i],
          foot = [s * fx, 0.1, fz],
          hip = [p.hip[0] + s * 0.09, p.hip[1], p.hip[2]],
          knee = [
            (foot[0] + hip[0]) / 2,
            0.5,
            (foot[2] + hip[2]) / 2 + (name === 'stand' || name === 'watch' ? 0.02 : 0.1),
          ],
          shoulder = [p.neck[0] + s * 0.19, p.neck[1] - 0.05, p.neck[2]],
          elbow = [p.neck[0] + s * p.elbows[i][0], p.elbows[i][1], p.elbows[i][2]],
          hand = [p.neck[0] + s * p.hands[i][0], p.hands[i][1], p.hands[i][2]];
        k.ball([foot[0], 0.055, foot[2] + 0.06], [0.055, 0.055, 0.14], '#211f1d');
        k.limb(foot, knee, 0.062, 0.078, TROUSERS);
        k.limb(knee, hip, 0.078, 0.1, TROUSERS);
        k.limb(shoulder, elbow, 0.068, 0.056, sleeves);
        k.limb(elbow, hand, 0.056, 0.042, sleeves);
        k.ball(hand, [0.045, 0.05, 0.045], SKIN);
        k.ball(shoulder, sleeves === JACKET ? [0.085, 0.075, 0.08] : [0.072, 0.066, 0.07], sleeves);
      });
      k.limb([p.hip[0], p.hip[1] - 0.1, p.hip[2] - 0.01], p.neck, 0.19, 0.18, body, 0.62);
      const head = [p.neck[0], p.neck[1] + 0.2, p.neck[2] + 0.04];
      k.limb(p.neck, head, 0.055, 0.055, SKIN);
      k.ball(head, [0.088, 0.115, 0.1], SKIN);
      k.ball([head[0], head[1] + 0.065, head[2] - 0.012], [0.122, 0.055, 0.128], CAP);
      k.box([head[0], head[1] + 0.045, head[2] + 0.12], [0.14, 0.015, 0.09], CAP, [0.25, 0, 0]);
      if (p.tool) {
        k.limb(...p.tool, 0.018, 0.018, WOOD);
        const [x, y, z] = p.tool[1];
        if (p.head === 'fork') {
          for (const d of [-0.1, 0, 0.1]) k.limb([x + d * 0.4, y, z], [x + d + 0.06, y + 0.15, z + 0.24], 0.008, 0.005, IRON);
        } else if (p.head === 'pick') {
          k.limb([x, y, z], [x + 0.33, y - 0.06, z - 0.06], 0.026, 0.008, IRON);
          k.limb([x, y, z], [x - 0.33, y - 0.06, z - 0.06], 0.026, 0.012, IRON);
        } else k.box([x, y - 0.04, z + 0.08], [0.24, 0.02, 0.32], IRON, [0.75, 0, 0]);
      }
      if (p.barrow) {
        barrow(k);
        k.ball([0, 0.72, 1.02], [0.27, 0.16, 0.34], '#5d4d38');
      }
      if (p.plank) k.box([0.22, 1.54, 0.1], [0.23, 0.05, 4.2], WOOD);
      return k.done();
    };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
    built = [];
  return {
    // places: { pose: [[x, y, z, way, height], ...] }; way 0 faces +z
    crowd(places, parent, rnd, shadow = true) {
      const at = new THREE.Object3D(),
        tint = new THREE.Color();
      for (const [pose, list] of Object.entries(places)) {
        if (!list.length) continue;
        const mesh = new THREE.InstancedMesh(made[pose](), material, list.length);
        list.forEach(([x, y, z, way, tall = 1], i) => {
          at.position.set(x, y, z);
          at.rotation.set(0, way, 0);
          at.scale.setScalar(tall);
          at.updateMatrix();
          mesh.setMatrixAt(i, at.matrix);
          const v = pose === 'barrow' ? 1 : 0.75 + rnd() * 0.75;
          mesh.setColorAt(i, tint.setRGB(v * (0.97 + rnd() * 0.12), v, v * (0.88 + rnd() * 0.14)));
        });
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        built.push(mesh);
        parent.add(mesh);
      }
    },
    dispose() {
      built.forEach((m) => (m.geometry.dispose(), m.dispose()));
      material.dispose();
    },
  };
}
