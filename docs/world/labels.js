// Names that float over the landscape. They are ordinary text laid over the picture, so they stay sharp and cost
// the graphics card nothing. Nearer and more important names win when two would overlap.
import * as THREE from '../vendor/three/three.module.js';

const REACH = { 1: 1900, 2: 800, 3: 380 }; // metres at which each rank can be read

export function createLabels({ host, list, avoid, horizon }) {
  const layer = document.createElement('div');
  layer.id = 'labels';
  layer.setAttribute('aria-hidden', 'true'); // the "Go to" list offers the same places to a screen reader
  host.append(layer);
  const items = [];
  const add = ({ id, text, kind, at, rank }) => {
    const el = document.createElement('span');
    el.className = `label is-${kind}`;
    el.textContent = text;
    layer.append(el);
    items.push({
      el,
      id,
      text,
      kind,
      rank,
      flat: kind === 'water' || kind === 'street',
      at: new THREE.Vector3(...at),
      shown: false,
      width: 0,
      height: 0,
    });
  };
  list.forEach(add);
  const point = new THREE.Vector3();
  let on = true,
    chosen = null, // the name whose card is open keeps its place
    hovered = null,
    chosenFew = null, // while a story is followed, its own names
    others = false, // and whether the ordinary ones stay up beside them
    measured = false,
    blocked = [],
    checked = 0;
  const measure = () => {
    for (const item of items) [item.width, item.height] = [item.el.offsetWidth, item.el.offsetHeight];
    measured = true;
  };
  document.fonts?.ready.then(() => (measured = false));
  return {
    show(value) {
      on = value;
      layer.hidden = !on;
    },
    // `kept` is ground already taken, by the markers where stories start.
    place(camera, walking, kept = []) {
      if (!on) return;
      if (!measured) measure();
      const { clientWidth: w, clientHeight: h } = host,
        now = performance.now(),
        small = w < 700,
        clear = horizon() * 0.65; // beyond this the place itself is lost in the haze
      if (now - checked > 400) {
        checked = now;
        const origin = host.getBoundingClientRect();
        blocked = avoid()
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width)
          .map((r) => [r.left - origin.left, r.top - origin.top, r.right - origin.left, r.bottom - origin.top]);
      }
      const ready = [];
      for (const item of items) {
        const metres = item.at.distanceTo(camera.position),
          // A name already up stays a little longer, so names do not flicker at the edge of their range.
          reach =
            Math.min(REACH[item.rank], item.kind === 'goods' ? Infinity : clear) *
            (walking ? 0.4 : 1) *
            (item.shown ? 1.08 : 1);
        item.want = false;
        if (item.kind === 'goods' ? !chosenFew?.has(item.id) : chosenFew && !others) continue;
        if (metres > reach || metres < 6) continue;
        // From low down, a river or street further off is hidden by its own banks and by whatever stands on them.
        if (item.flat && metres > 60 && camera.position.y - item.at.y < metres * (item.shown ? 0.05 : 0.06)) continue;
        point.copy(item.at).project(camera);
        if (point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) continue;
        item.x = ((point.x + 1) / 2) * w;
        item.y = ((1 - point.y) / 2) * h;
        item.order =
          item === chosen || (others && item.kind === 'goods') ? 0 : metres * item.rank ** 1.6 * (item.shown ? 0.8 : 1);
        ready.push(item);
      }
      ready.sort((a, b) => a.order - b.order);
      const taken = [...blocked, ...kept],
        names = new Set();
      let left = small ? 7 : 14;
      for (const item of ready) {
        if (!left) break;
        if (names.has(item.text)) continue; // one of each river is enough in a single view
        // Near the side of the screen the name slides inwards; its pin stays on the place.
        const x = Math.max(4, Math.min(w - item.width - 4, item.x - item.width / 2)),
          box = [x - 5, item.y - item.height - 14, x + item.width + 5, item.y + 3];
        if (box[1] < 0) continue;
        if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
        taken.push(box);
        names.add(item.text);
        item.want = true;
        item.box = box;
        left--;
        item.el.style.setProperty('--pin', `${Math.max(5, Math.min(item.width - 5, item.x - x)).toFixed(1)}px`);
        item.el.style.transform = `translate(${x.toFixed(1)}px, ${(item.y - item.height - 10).toFixed(1)}px)`;
      }
      for (const item of items)
        if (item.want !== item.shown) item.el.classList.toggle('is-shown', (item.shown = item.want));
    },
    // The name under a tap or the mouse, with a little room for a fingertip. The nearest one wins.
    at(x, y, room = 0) {
      if (!on) return null;
      let best = null,
        least = room + 1;
      for (const item of items) {
        if (!item.shown) continue;
        const [l, t, r, b] = item.box,
          away = Math.max(l + 5 - x, x - (r - 5), t + 4 - y, y - (b - 13), 0);
        if (away < least) [best, least] = [item, away];
      }
      return best;
    },
    hover(item) {
      if (item === hovered) return;
      hovered?.el.classList.remove('is-hovered');
      (hovered = item)?.el.classList.add('is-hovered');
    },
    choose(item) {
      chosen?.el.classList.remove('is-chosen');
      (chosen = item)?.el.classList.add('is-chosen');
    },
    add(more) {
      for (const item of more) if (!items.some((i) => i.id === item.id)) add(item);
      measured = false;
    },
    only(ids, withOthers = false) {
      chosenFew = ids;
      others = withOthers;
    },
    find: (id) => items.find((i) => i.id === id),
    shown: () => items.filter((i) => i.shown).map((i) => i.text),
  };
}
