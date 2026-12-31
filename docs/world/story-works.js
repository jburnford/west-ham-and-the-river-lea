// The river plan of 1908, or the rivers made in the 1930s, laid over the landscape of 1900 as a drawing.
// Fetched only at a stop that asks for it (goods.js). Shapes: scripts/build_river_works.py.
const COLOUR = { canal: '#ffd257', built: '#4fb4ff', gone: '#ff7d66' },
  HEIGHT = 3.4; // over the marsh, and under the railways and the roofs, which show what stood in the way
let data;

export async function storyWorks({ engine, name, wanted }) {
  data ??= fetch(new URL('../goods/floods/works.json', import.meta.url)).then((r) => {
    if (!r.ok) throw new Error(`works.json: ${r.status}`);
    return r.json();
  });
  const layers = (await data.catch((error) => ((data = null), Promise.reject(error)))).drawings[name];
  if (!wanted()) return null;
  const { THREE, scene } = engine,
    // The water's reflections leave out this name, and show it again afterwards (world.js). So hiding works on the inside.
    outer = Object.assign(new THREE.Group(), { name: 'explanation' }),
    group = new THREE.Group();
  outer.add(group);
  for (const { key, shapes } of layers) {
    const color = COLOUR[key],
      fill = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false,
      }),
      edge = new THREE.LineBasicMaterial({ color, fog: false, toneMapped: false });
    for (const [edgeRing, ...holes] of shapes) {
      const points = (ring) => ring.map(([x, z]) => new THREE.Vector2(x, z)),
        shape = new THREE.Shape(points(edgeRing));
      shape.holes = holes.map((ring) => new THREE.Path(points(ring)));
      const face = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2), fill);
      face.position.y = HEIGHT;
      face.renderOrder = 5;
      group.add(face);
      for (const ring of [edgeRing, ...holes])
        group.add(
          new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints(ring.map(([x, z]) => new THREE.Vector3(x, HEIGHT + 0.1, z))),
            edge
          )
        );
    }
  }
  scene.add(outer);
  engine.invalidate();

  const box = Object.assign(document.createElement('div'), { className: 'goods-works' }),
    list = document.createElement('ul'),
    button = Object.assign(document.createElement('button'), { type: 'button', className: 'goods-flood' });
  for (const { key, label } of layers) {
    const item = document.createElement('li'),
      swatch = document.createElement('i');
    swatch.style.background = COLOUR[key];
    item.append(swatch, label);
    list.append(item);
  }
  const words = () => (button.textContent = group.visible ? 'Hide the drawing' : 'Show the drawing');
  button.addEventListener('click', () => {
    group.visible = !group.visible;
    words();
    engine.invalidate();
  });
  words();
  box.append(list, button);
  return {
    button: box,
    end() {
      box.remove();
      scene.remove(outer);
      const used = new Set();
      for (const m of group.children) (m.geometry.dispose(), used.add(m.material));
      for (const m of used) m.dispose();
      engine.invalidate();
    },
  };
}
