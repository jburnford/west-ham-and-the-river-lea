// Little stories: small dots at street level. Each opens a few sentences about one thing that happened at that spot, with a
// quiet way into the longer story it was cut from. None is drawn from higher up or further off, so they never crowd the view.
// The words come from scripts/build_little_stories.py.
import * as THREE from '../vendor/three/three.module.js';

const REACH = 700, // metres at which a dot is drawn from 70 metres up or lower
  LOW = 70,
  HIGH = 220, // the reach shrinks as the reader climbs, and from here up there are none
  NEAR = 160, // metres at which a dot gives its title
  MOST = 5; // at one time
const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

export function createLittle({ host, list, avoid }) {
  const layer = document.createElement('div');
  layer.id = 'little';
  layer.setAttribute('aria-hidden', 'true'); // the "Go to" list offers the same stories to a screen reader
  host.append(layer);
  const items = list.map((tale) => {
    const el = document.createElement('span'),
      words = document.createElement('b');
    el.className = 'little';
    words.textContent = tale.title;
    el.append(words);
    layer.append(el);
    return { ...tale, little: tale, text: tale.title, el, spot: new THREE.Vector3(...tale.at), shown: false, near: false, box: null };
  });
  const eye = new THREE.Vector3(),
    away = () => document.body.matches('.is-touring, .is-flood-view, .is-elsewhere');
  let on = true,
    blocked = [],
    checked = 0;
  document.fonts?.ready.then(() => items.forEach((i) => (i.size = null)));
  const hide = (item) => {
    item.box = null;
    if (item.shown) item.el.classList.toggle('is-shown', (item.shown = false));
  };
  return {
    show(value) {
      on = value;
      layer.hidden = !on;
    },
    find: (id) => items.find((i) => i.id === id),
    // `kept` is ground taken by the markers of the long stories. Returns that and the dots' own, so that names keep off both.
    place(camera, walking, kept = []) {
      if (!on || away()) {
        items.forEach(hide);
        return kept;
      }
      const { clientWidth: w, clientHeight: h } = host,
        now = performance.now(),
        scale = walking ? 0.6 : 1,
        reach = REACH * (walking ? 0.3 : Math.max(0, Math.min(1, (HIGH - camera.position.y) / (HIGH - LOW)))),
        taken = [...kept],
        close = [];
      for (const item of items) {
        item.metres = item.spot.distanceTo(camera.position);
        if (item.metres < reach * (item.shown ? 1.08 : 1)) close.push(item);
        else hide(item);
      }
      if (!close.length) return kept;
      if (now - checked > 400) {
        checked = now;
        const o = host.getBoundingClientRect();
        blocked = avoid()
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width)
          .map((r) => [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top]);
      }
      let left = MOST;
      for (const item of close.sort((a, b) => a.metres - b.metres)) {
        const { el } = item,
          near = item.metres < NEAR * scale * (item.near ? 1.08 : 1);
        if (near !== item.near) {
          el.classList.toggle('is-near', (item.near = near));
          item.size = null;
        }
        item.size ||= [el.offsetWidth, el.offsetHeight];
        eye.copy(item.spot).applyMatrix4(camera.matrixWorldInverse);
        const ahead = eye.z < -1;
        eye.applyMatrix4(camera.projectionMatrix);
        const px = ((eye.x + 1) / 2) * w,
          py = ((1 - eye.y) / 2) * h,
          [wide, high] = item.size,
          x = Math.max(4, Math.min(w - wide - 4, px - 9)),
          y = py - high - 12,
          box = [x, y, x + wide, y + high];
        if (!left || !ahead || px < 0 || px > w || y < 0 || py > h || [...blocked, ...taken].some((t) => hits(box, t))) {
          hide(item);
          continue;
        }
        left--;
        item.box = box;
        taken.push([x - 4, y - 4, x + wide + 4, py + 2]);
        el.style.setProperty('--pin', `${(px - x).toFixed(1)}px`);
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        if (!item.shown) el.classList.toggle('is-shown', (item.shown = true));
      }
      return taken;
    },
    at(x, y, room = 0) {
      if (!on) return null;
      return items.find(({ box: b }) => b && x > b[0] - room && x < b[2] + room && y > b[1] - room && y < b[3] + room) || null;
    },
    shown: () => items.filter((i) => i.shown).map((i) => i.id),
  };
}
