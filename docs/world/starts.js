// Where the stories start: small round markers over the landscape, seen from the district around them and not from the far side of the borough.
// Closer still, a marker gives the story's name. Explore and the home page list every story, wherever the reader is. Like the names (labels.js) they are ordinary
// text laid over the picture. Add a story here and it appears in the landscape, under Explore and, once its words are
// on the home page too, there (scripts/check_starts.mjs compares them).
import * as THREE from '../vendor/three/three.module.js';

const at = (position, target, fov = 60) => ({ position, target, fov });
// An introduction is about the whole place, so it has no marker (`at`) of its own. `brief` is for the small cards on the home page.
export const STARTS = [
  {
    id: 'marsh',
    kind: 'town',
    group: 'Introductions',
    sort: 'Introduction: the town',
    title: 'How did a marsh industrialize?',
    text: 'How mills, coal and cheap wet ground turned an Essex marsh into the factory district of London, and what it cost to live there.',
    stops: 32,
    picture: 'goods/marsh/arrival.webp',
    href: 'world/?goods=marsh',
  },
  {
    id: 'resources',
    kind: 'world',
    group: 'Introductions',
    sort: 'Introduction: the world',
    title: 'Where did West Ham end?',
    text: 'The fields, grasslands, forests and mines that fed the town and its factories, and the people who lived there.',
    stops: 29,
    picture: 'goods/resources/arrival.webp',
    href: 'world/?goods=resources',
  },
  {
    id: 'knight',
    kind: 'goods',
    group: 'Deep dives',
    sort: 'Deep dive',
    from: 'The world',
    brief: 'Knight’s of Silvertown, and the grasslands and pine woods behind a bar of soap.',
    title: 'Where did the soap come from?',
    text: 'John Knight and Sons boiled soap beside the Thames at Silvertown. Follow the tallow, rosin and cotton seed in the yard back to the grasslands, pine woods and cotton fields they came from.',
    stops: 34,
    place: 'Silvertown',
    at: [1345, 42, 3325],
    near: at([1444, 160, 3386], [1379, 18, 3308], 55),
    picture: 'goods/knight/arrival.webp',
    href: 'world/?goods=knight',
  },
  {
    id: 'howards',
    kind: 'goods',
    group: 'Deep dives',
    sort: 'Deep dive',
    from: 'The world',
    brief: 'Howards of Stratford, the forests of the Andes and the hills of Ceylon.',
    title: 'Where did the quinine come from?',
    text: 'Howards and Sons made quinine beside the Lea at Stratford. Follow the bark back to the forests of the Andes, the hills of Ceylon and the seeds that changed the trade, and see who paid when the price fell.',
    stops: 35,
    place: 'Stratford',
    at: [-700, 40, -330],
    near: at([-775, 14, -130], [-735, 8, -290]),
    picture: 'goods/howards/arrival.webp',
    href: 'world/?goods=howards',
  },
  {
    id: 'imperial-sawmills',
    kind: 'goods',
    group: 'Deep dives',
    sort: 'Deep dive',
    from: 'The world',
    brief: 'A stack of pine on Cook’s Road, and the Algonquin territory where it grew.',
    title: 'Whose wood is this?',
    text: 'In June 1891 a stack of pine from J. R. Booth’s mill at Ottawa was sold at Cook’s Road. Follow it back to the falls that cut it, the camps and rivers it came down, and the Algonquin territory where it grew.',
    stops: 30,
    place: 'Stratford Marsh',
    at: [-1040, 42, -60],
    near: at([-960, 60, 40], [-1080, 4, -90], 62),
    picture: 'goods/imperial-sawmills/arrival.webp',
    href: 'world/?goods=imperial-sawmills',
  },
  {
    id: 'labour',
    kind: 'people',
    group: 'Deep dives',
    sort: 'Deep dive',
    from: 'The town',
    brief: 'Strikes, votes and a water famine, on the road to 1898.',
    title: 'How did working people win a council?',
    text: 'In November 1898 West Ham elected what is often called the first labour municipal government in Britain. Follow the match women, gas workers, dockers and voters behind it, through strikes, elections and a summer when the taps ran dry.',
    stops: 41,
    place: 'Canning Town',
    at: [740, 44, 1452],
    near: at([985, 75, 1490], [830, 6, 1400]),
    picture: 'goods/labour/arrival.webp',
    href: 'world/?goods=labour',
  },
  {
    id: 'health',
    kind: 'health',
    group: 'Deep dives',
    sort: 'Deep dive',
    from: 'The town',
    brief: 'A doctor counted the dead street by street, and changed his mind.',
    title: 'Who died, and where?',
    text: 'In 1900 people in some streets of West Ham died at almost four times the rate of people less than three miles away. Follow Dr Charles Sanders, who counted them, through bad smells, new science, a sick magistrate and the politics of clean streets.',
    stops: 42,
    place: 'Plaistow',
    at: [2153, 40, -19],
    near: at([2060, 62, 120], [2153, 10, -19]),
    picture: 'goods/health/arrival.webp',
    href: 'world/?goods=health',
  },
  {
    id: 'floods',
    kind: 'flood',
    group: 'Deep dives',
    sort: 'Deep dive',
    from: 'The town',
    brief: 'Floods, lost work and a plan of 1908 to cure both at once.',
    title: 'What happened to London’s industrial heart?',
    text: 'In 1900 this was the industrial heart of London. In 2005 the Olympic bid called it one of the city’s poorest places. Follow the water and the people without work, from a flood in 1875 to the new rivers of the 1930s and the closing of the docks.',
    stops: 57,
    place: 'Canning Town',
    at: [-40, 34, 1392],
    near: at([110, 60, 1530], [-40, 4, 1392]),
    picture: 'goods/floods/arrival.webp',
    href: 'world/?goods=floods',
  },
  {
    id: '1810',
    kind: 'time',
    group: 'Look around',
    sort: 'Another time',
    title: 'The same landscape in 1810',
    text: 'Go back ninety years, before the railways, the sewer and the gasworks. Tide mills, calico grounds and open marsh stand where the factories will be.',
    place: 'City Mills',
    at: [-790, 34, -160],
    near: at([-560, 90, -60], [-790, 5, -160]),
    picture: 'home/1810.webp',
    href: '1810/',
  },
];

const ICONS = {
  town: '<path d="M3 20h18M5 20V9l5 3V9l5 3V4h4v16"/>', // a works
  world:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 2.5 4 5.7 4 9s-1 6.5-4 9c-3-2.5-4-5.7-4-9s1-6.5 4-9"/>',
  tour: '<path d="M6 21V4m0 1h11l-3 4 3 4H6"/>',
  goods:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 2.5 4 5.7 4 9s-1 6.5-4 9c-3-2.5-4-5.7-4-9s1-6.5 4-9"/>',
  people: '<path d="M4 12h16v8H4zM8 12V4h8v8M10.5 7.5h3M9 16h6"/>', // a ballot box
  health: '<path d="M9 4h6v5h5v6h-5v5H9v-5H4V9h5z"/>', // a cross
  flood: '<path d="M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>', // water
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l-4 2.5"/>',
};
const REACH = 1500, // metres at which a marker can be seen
  NEAR = 450; // and at which it gives its name
const touch = matchMedia('(pointer: coarse)').matches;

// How far a reader has got in each story, kept on their own device.
const progress = {
  get(id) {
    try {
      return JSON.parse(localStorage.getItem(`story-${id}`)) || {};
    } catch {
      return {};
    }
  },
  set(id, value) {
    try {
      localStorage.setItem(`story-${id}`, JSON.stringify(value));
    } catch {}
  },
};

function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter(Boolean));
  return el;
}
const badge = (kind) => {
  const el = make('span', { className: 'start-badge' });
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[kind]}</svg>`;
  return el;
};

// `begin(id, stop)` opens a story in this page. `travel(view)` moves the reader. `list` is where Explore names them.
export function createStarts({ host, stage, list, avoid, begin, travel, onOpen, onClose }) {
  const layer = make('div', { id: 'starts' });
  layer.setAttribute('aria-hidden', 'true'); // Explore offers the same stories to a screen reader
  host.append(layer);
  let group = null; // Explore lists the introductions first, then the deep dives
  const items = STARTS.map((start) => {
    const note = make('small', { textContent: `${touch ? 'Tap' : 'Press'} to start` }),
      el = make(
        'div',
        { className: `start is-${start.kind}` },
        badge(start.kind),
        make('span', { className: 'start-words' }, make('b', { textContent: start.title }), note)
      ),
      button = make(
        'button',
        { type: 'button', className: `is-${start.kind}` },
        badge(start.kind),
        make('span', { textContent: start.title })
      );
    button.addEventListener('click', () => open(item));
    if (start.group !== group)
      list?.append(make('p', { className: 'stories-group', textContent: (group = start.group) }));
    list?.append(button); // a page kept from before this list has nowhere to put it
    if (start.at) layer.append(el);
    const item = { start, el, note, button, at: start.at && new THREE.Vector3(...start.at), size: {}, box: null };
    return item;
  });
  const mark = () => {
    for (const { start, el, button } of items) {
      const { done } = progress.get(start.id);
      el.classList.toggle('is-done', Boolean(done));
      button.classList.toggle('is-done', Boolean(done));
      button.setAttribute('aria-label', done ? `${start.title}, finished` : start.title);
    }
  };
  mark();
  const placed = items.filter((i) => i.at);

  /* ---------- The card: what the story is, and the way in ---------- */
  const card = make('section', { id: 'start', hidden: true });
  card.setAttribute('aria-labelledby', 'start-title');
  stage.append(card);
  let reading = null;
  function open(item, focus = true) {
    onOpen();
    reading = item;
    const { start } = item,
      { stop = 0 } = progress.get(start.id),
      going = stop > 0 && stop < start.stops - 1,
      enter = (words, n, main) => {
        const b = make('button', { type: 'button', className: main ? 'start-go' : '', textContent: words });
        b.addEventListener('click', () => {
          close();
          begin(start.id, n);
        });
        return b;
      },
      there = make('button', { type: 'button', textContent: 'Go there and look around' }),
      shut = make('button', { type: 'button', id: 'start-close', textContent: '×', ariaLabel: 'Close' }),
      text = make(
        'div',
        { className: 'card-text', tabIndex: -1 },
        make('img', { src: `../${start.picture}`, alt: '' }),
        make('p', {
          className: 'start-sort',
          textContent: [start.sort, start.stops && `${start.stops} stops`, start.place].filter(Boolean).join(' · '),
        }),
        make('h1', { id: 'start-title', textContent: start.title }),
        make('p', { textContent: start.text })
      );
    shut.addEventListener('click', () => close());
    there.addEventListener('click', () => {
      close();
      const [x, , z] = start.at,
        { near } = start; // a narrow screen turns to face the marker, which would be out of the picture
      travel(host.clientWidth < 700 ? { ...near, target: [x, near.target[1], z] } : near);
    });
    card.className = `is-${start.kind}`;
    card.replaceChildren(
      shut,
      text,
      make(
        'div',
        { className: 'card-row' },
        ...(start.stops
          ? [
              going && enter(`Continue from stop ${stop + 1}`, stop, true),
              enter(going ? 'Start again' : 'Start the story', 0, !going),
            ]
          : [make('a', { className: 'start-go', href: `../${start.href}`, textContent: 'Go to 1810' })]),
        ...(start.near ? [there] : [])
      )
    );
    card.hidden = false;
    document.body.classList.add('is-reading');
    for (const i of items) i.el.classList.toggle('is-chosen', i === item);
    if (focus) text.focus({ preventScroll: true });
  }
  function close() {
    if (!reading) return;
    const inside = card.contains(document.activeElement);
    reading = null;
    card.hidden = true;
    document.body.classList.remove('is-reading');
    for (const i of items) i.el.classList.remove('is-chosen');
    onClose(inside);
  }

  /* ---------- The markers ---------- */
  let on = true,
    measured = false,
    hovered = null,
    blocked = [],
    checked = 0;
  const eye = new THREE.Vector3();
  document.fonts?.ready.then(() => (measured = false));
  const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const away = () => document.body.matches('.is-touring, .is-flood-view');
  return {
    open,
    close,
    get reading() {
      return reading;
    },
    show(value) {
      on = value;
      layer.hidden = !on;
    },
    // Called with every picture drawn. Returns the ground the markers take, so that names keep off it.
    place(camera) {
      if (!on || away()) return [];
      const { clientWidth: w, clientHeight: h } = host,
        now = performance.now();
      if (!measured) {
        for (const i of items) i.size = { w: i.el.offsetWidth, h: i.el.offsetHeight };
        measured = true;
      }
      if (now - checked > 400) {
        checked = now;
        const origin = host.getBoundingClientRect();
        blocked = avoid()
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width)
          .map((r) => [r.left - origin.left, r.top - origin.top, r.right - origin.left, r.bottom - origin.top]);
      }
      const taken = [];
      for (const item of placed) item.metres = item.at.distanceTo(camera.position);
      for (const item of [...placed].sort((a, b) => a.metres - b.metres)) {
        const { el } = item,
          near = item.metres < NEAR;
        if (near !== item.near) {
          el.classList.toggle('is-near', (item.near = near));
          item.size = { w: el.offsetWidth, h: el.offsetHeight }; // with its name, or without
        }
        eye.copy(item.at).applyMatrix4(camera.matrixWorldInverse);
        const ahead = eye.z < -1;
        eye.applyMatrix4(camera.projectionMatrix);
        const px = ((eye.x + 1) / 2) * w,
          py = ((1 - eye.y) / 2) * h,
          stem = near ? 40 : 26,
          size = item.size,
          spot = [px - 3, py - 3, px + 3, py + 3];
        let x = Math.max(6, Math.min(w - size.w - 6, px - size.w / 2)),
          y = Math.max(8, py - stem - size.h);
        const box = () => [x, y, x + size.w, y + size.h],
          shown =
            item.metres < REACH && ahead && px > 0 && px < w && py > 0 && py < h && !blocked.some((b) => hits(spot, b));
        el.classList.toggle('is-shown', shown);
        item.box = null;
        if (!shown) continue;
        // The badge slides clear of a panel, and stands higher than a nearer one; its stem stays on the place.
        const panel = blocked.find((b) => hits(box(), b));
        if (panel && panel[2] - panel[0] < w / 2)
          x = Math.max(6, Math.min(w - size.w - 6, px < panel[0] ? panel[0] - size.w - 8 : panel[2] + 8));
        for (let n = 0; n < 4 && y > size.h + 14 && taken.some((t) => hits(box(), t)); n++) y -= size.h + 8;
        item.box = box();
        taken.push([x - 4, y - 4, x + size.w + 4, y + size.h + 4], [px - 6, y, px + 6, py]); // and its stem
        el.style.zIndex = 9999 - Math.round(item.metres); // a nearer one stands in front
        el.style.setProperty('--stem', `${Math.max(0, py - y - size.h).toFixed(1)}px`);
        el.style.setProperty('--pin', `${Math.max(12, Math.min(size.w - 12, px - x)).toFixed(1)}px`);
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      }
      return taken;
    },
    // The marker under a tap or the mouse.
    at(x, y, room = 0) {
      if (!on || away()) return null;
      return (
        items.find(({ box: b }) => b && x > b[0] - room && x < b[2] + room && y > b[1] - room && y < b[3] + room) ||
        null
      );
    },
    hover(item) {
      if (item === hovered) return;
      hovered?.el.classList.remove('is-hovered');
      (hovered = item)?.el.classList.add('is-hovered');
    },
    // The story whose start is close by, for the Enter key.
    nearest: () =>
      (on && !away() && placed.filter((i) => i.box && i.near).sort((a, b) => a.metres - b.metres)[0]) || null,
    reached(id, stop, stops) {
      if (!STARTS.some((s) => s.id === id)) return; // the old twelve stops still open from their own page but are not listed
      progress.set(id, { stop, done: progress.get(id).done || stop === stops - 1 });
      mark();
    },
  };
}
