// One tree one metre tall, of leaf sprays about a solid heart, to be set at many places in many sizes.
import { foliage } from '../mapped-trees.js';

export function growTree(THREE, rnd, sprays) {
  const { leaves, bark } = foliage(THREE, rnd),
    leaf = leaves[1],
    parts = { position: [], uv: [], index: [], normal: [] },
    at = new THREE.Object3D(),
    corner = new THREE.Vector3();
  leaves.forEach((m) => m !== leaf && m.dispose());
  leaf.color.set('#707850');
  for (let i = 0; i < sprays; i++) {
    const a = rnd() * Math.PI * 2,
      v = rnd() * 2 - 1,
      r = Math.cbrt(0.25 + 0.75 * rnd()),
      across = Math.sqrt(1 - v * v) * (1 + 0.15 * Math.sin(a * 5 + v * 3)) * r * 0.36,
      size = (0.2 + rnd() * 0.12) * Math.sqrt(90 / sprays);
    at.position.set(Math.cos(a) * across, 0.66 + v * r * 0.3, Math.sin(a) * across);
    at.rotation.set(rnd() * 3.14, rnd() * 3.14, rnd() * 3.14);
    at.updateMatrix();
    for (const [x, y] of [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ]) {
      corner.set(x * size, y * size, 0).applyMatrix4(at.matrix);
      parts.position.push(...corner);
      parts.uv.push(x + 0.5, y + 0.5);
      parts.normal.push(...corner.sub(new THREE.Vector3(0, 0.5, 0)).normalize()); // lit as one round crown
    }
    parts.index.push(...[0, 1, 2, 0, 2, 3].map((k) => k + i * 4));
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(parts.position, 3));
  crown.setAttribute('normal', new THREE.Float32BufferAttribute(parts.normal, 3));
  crown.setAttribute('uv', new THREE.Float32BufferAttribute(parts.uv, 2));
  crown.setIndex(parts.index);
  // A solid heart, so that the crown keeps its shape when the leaves are too far off to see.
  const heart = new THREE.IcosahedronGeometry(1, 1),
    lump = heart.attributes.position;
  for (let i = 0; i < lump.count; i++) {
    const [x, y, z] = [lump.getX(i), lump.getY(i), lump.getZ(i)],
      k = 1 + 0.16 * Math.sin(x * 5 + y * 3) * Math.cos(z * 4 - y * 2);
    lump.setXYZ(i, x * k * 0.27, 0.66 + y * k * 0.24, z * k * 0.27);
  }
  heart.computeVertexNormals();
  const trunk = new THREE.CylinderGeometry(0.012, 0.026, 0.6, 5, 1, true).translate(0, 0.3, 0);
  return {
    crown,
    heart,
    trunk,
    leaf,
    bark,
    dispose: () => [crown, heart, trunk, leaf.map, leaf, bark].forEach((o) => o.dispose()),
  };
}
