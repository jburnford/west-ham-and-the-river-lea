// The nine lots of Booth's deals sold at the Imperial Saw Mills in June 1891, every deal at true size, drawn over nine of
// the yard's ordinary stacks while their story is open. Which stacks they were is not known, and the landscape is of about
// 1900, so nothing here is shown otherwise. Data: ../data/sawmill-lots.json (scripts/build_sawmill_lots.py).
import { fetchRetry } from './stream.js';

const chance = (n) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};
function picture(THREE, width, height, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
// Shade along the edges, so that each deal reads as one piece.
const rim = (g, width) => {
  g.strokeStyle = 'rgba(40,28,18,.6)';
  g.lineWidth = 9;
  g.strokeRect(0, 0, width, 64);
};
// The end of a deal with B in a diamond, J. R. Booth's brand in the shippers' directory of 1882.
const drawEnd = (g) => {
  g.fillStyle = '#e6dcc8';
  g.fillRect(0, 0, 234, 64);
  g.strokeStyle = 'rgba(120,80,40,.2)';
  for (let r = 72; r < 190; r += 8) {
    g.beginPath();
    g.arc(117, 134, r, 0, 7);
    g.stroke();
  }
  g.strokeStyle = g.fillStyle = '#6b1c14';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(117, 4);
  g.lineTo(162, 32);
  g.lineTo(117, 60);
  g.lineTo(72, 32);
  g.closePath();
  g.stroke();
  g.font = 'bold 40px serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('B', 117, 34);
  rim(g, 234);
};
const drawSide = (g) => {
  g.fillStyle = '#efe6d4';
  g.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 40; i++) {
    const y = chance(i) * 64;
    g.strokeStyle = `rgba(120,85,45,${0.05 + chance(i + 99) * 0.12})`;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(170, y + 4, 340, y - 4, 512, y);
    g.stroke();
  }
  rim(g, 512);
};

export default async function layOutLots({ THREE, scene, invalidate }) {
  const data = await (await fetchRetry(new URL('../data/sawmill-lots.json', import.meta.url).href)).json(),
    { length, thick, wide } = data.deal,
    shape = new THREE.BoxGeometry(length, thick, wide), // faces in order: two ends, top and bottom, two sides
    maps = [picture(THREE, 234, 64, drawEnd), picture(THREE, 512, 64, drawSide)],
    looks = maps.map((map) => new THREE.MeshStandardMaterial({ map, roughness: 0.93 })),
    shade = new THREE.MeshStandardMaterial({ color: '#241c14', roughness: 1 }),
    cores = [],
    group = new THREE.Group(),
    place = new THREE.Object3D(),
    colour = new THREE.Color();
  shape.clearGroups();
  shape.addGroup(0, 12, 0);
  shape.addGroup(12, 24, 1);
  group.name = 'lots';
  let deals = 0;
  for (const lot of data.lots) {
    const mesh = new THREE.InstancedMesh(shape, looks, lot.deals),
      pitch = wide + 0.022,
      high = Math.floor(lot.deals / data.dealsWide) * (thick + 0.004) - 0.03,
      core = new THREE.Mesh(new THREE.BoxGeometry(length - 0.066, high, pitch * data.dealsWide - 0.036), shade);
    // The dark between the deals, which also hides the ordinary stack that stands here. It stops at the last full course.
    core.position.set(lot.x, lot.ground + 0.23 + high / 2 - 0.02, lot.z);
    core.rotation.y = lot.angle;
    group.add(core);
    cores.push(core.geometry);
    mesh.position.set(lot.x, lot.ground, lot.z);
    mesh.rotation.y = lot.angle;
    for (let i = 0; i < lot.deals; i++) {
      const course = Math.floor(i / data.dealsWide),
        k = lot.lot * 1000 + i;
      place.position.set(
        (chance(k) - 0.5) * 0.036,
        0.23 + course * (thick + 0.004) + thick / 2,
        ((i % data.dealsWide) - (data.dealsWide - 1) / 2) * pitch
      );
      place.updateMatrix();
      mesh.setMatrixAt(i, place.matrix);
      mesh.setColorAt(i, colour.setHSL(0.1 + chance(k + 0.3) * 0.02, 0.3 + chance(k + 0.6) * 0.14, 0.36 + chance(k + 0.9) * 0.14)); // prettier-ignore
    }
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.userData.lot = lot.lot;
    group.add(mesh);
    deals += lot.deals;
  }
  scene.add(group);
  invalidate();
  return {
    group,
    deals,
    dispose() {
      scene.remove(group);
      for (const mesh of group.children) mesh.dispose?.();
      for (const o of [shape, shade, ...cores, ...maps, ...looks]) o.dispose();
      invalidate();
    },
  };
}
