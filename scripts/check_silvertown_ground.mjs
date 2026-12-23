import assert from 'node:assert/strict';
import * as THREE from '../docs/vendor/three/three.module.js';
import { drapeYard, withRegionalGround } from '../docs/silvertown-factories.js';

// A concave yard crossing a bank crest: corner-only triangulation misses this
// ridge and buries the surface. Test clearance, winding and footprint area.
const footprint = [
  [100, 200],
  [112, 200],
  [112, 208],
  [107, 208],
  [107, 214],
  [100, 214],
];
const level = (x, z) => 0.03 * (z - 200) + Math.max(0, 1.4 - Math.abs(x - 104.7) * 0.8);
const result = drapeYard(THREE, footprint, level, 0.035);
const p = result.geometry.attributes.position;
let area = 0;
for (let i = 0; i < p.count; i += 3) {
  const a = new THREE.Vector3().fromBufferAttribute(p, i);
  const b = new THREE.Vector3().fromBufferAttribute(p, i + 1);
  const c = new THREE.Vector3().fromBufferAttribute(p, i + 2);
  const normal = b.clone().sub(a).cross(c.clone().sub(a));
  assert(normal.y > 0, 'Yard triangle faces downward');
  area += normal.y / 2;
  for (const point of [
    a,
    b,
    c,
    a.clone().add(b).multiplyScalar(0.5),
    b.clone().add(c).multiplyScalar(0.5),
    c.clone().add(a).multiplyScalar(0.5),
    a
      .clone()
      .add(b)
      .add(c)
      .multiplyScalar(1 / 3),
  ]) {
    assert(point.y - level(point.x, point.z) > 0.019, 'Yard cuts through the bank crest');
  }
}
assert(Math.abs(area - 138) < 0.001, `Draping changed the concave yard outline: ${area}`);
assert(result.triangles > 100);
assert(result.minimumClearance > 0.019);
result.geometry.dispose();
const regionalLevel = withRegionalGround(
  () => -2,
  [
    [
      [
        [0, 0],
        [20, 0],
        [20, 20],
        [0, 20],
      ],
      [
        [5, 5],
        [15, 5],
        [15, 15],
        [5, 15],
      ],
    ],
  ]
);
assert.equal(regionalLevel(2, 2), -0.1, 'Yard ignores the visible regional plane');
assert.equal(regionalLevel(10, 10), -2, 'Regional ground filled the water cut');
assert.equal(regionalLevel(25, 25), -2, 'Regional ground extended outside its outline');
console.log('Silvertown yard clears a bank crest, preserves its concave footprint and faces upward.');
