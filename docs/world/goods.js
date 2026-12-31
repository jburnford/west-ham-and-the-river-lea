// Reading a story in the landscape, one stop at a time: a factory's goods, with a chart of where they came from and
// the way back, or a history told from place to place. Fetched only when a reader asks. Nothing here names a factory,
// a commodity or a person: that is all in ../goods/<story>.json.
import { fetchRetry } from './stream.js';
import { feedback, WORDS } from './feedback.js';

const $ = (s) => document.querySelector(s);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};
const svg = (tag, attributes, parent, text) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
  if (text) el.textContent = text;
  parent?.append(el);
  return el;
};
const json = async (file) => (await fetchRetry(new URL(`../goods/${file}`, import.meta.url).href)).json();
const count = (n) => Math.round(n).toLocaleString('en-GB');

const styles = () =>
  new Promise((resolve, reject) => {
    const link = make('link', { rel: 'stylesheet', href: new URL('./goods.css', import.meta.url).href });
    link.onload = resolve;
    link.onerror = () => {
      link.remove();
      reject(Error('goods.css did not load'));
    };
    document.head.append(link);
  });

export async function createGoods({ stage, travel, labels, engine, onVisit, onClose }) {
  await styles();
  const pageTitle = document.title;
  let story = null,
    stop = -1,
    lines = null,
    dressed = null,
    scenery = null, // a model of the story's own, standing in the yard while it is open
    water = null, // a flood that this stop has let in (story-flood.js)
    waters = 0;

  /* ---------- The panel ---------- */
  const panel = make('section', { id: 'goods', hidden: true });
  panel.setAttribute('aria-labelledby', 'goods-title');
  const text = make('div', { className: 'goods-text', tabIndex: -1 }),
    back = make('button', { type: 'button', id: 'goods-back', textContent: 'Back' }),
    next = make('button', { type: 'button', id: 'goods-next' }),
    jump = make('select', { id: 'goods-jump', ariaLabel: 'Go to a stop' }),
    leave = make('button', { type: 'button', id: 'goods-close', textContent: 'Explore by myself' }),
    home = make('button', { type: 'button', id: 'goods-return', hidden: true });
  let came = null; // the story and stop a reader left by one of its doors
  panel.append(text, make('div', { className: 'goods-row' }, back, next, jump, home, leave));
  const enlarged = make('dialog', { id: 'goods-enlarged', ariaLabel: 'Picture' });
  stage.append(panel, enlarged);
  enlarged.addEventListener('click', (e) => {
    if (e.target === enlarged) enlarged.close();
  });
  back.addEventListener('click', () => visit(stop - 1));
  next.addEventListener('click', () => (stop + 1 < story.stops.length ? visit(stop + 1) : close()));
  jump.addEventListener('change', () => visit(jump.selectedIndex, false));
  leave.addEventListener('click', close);
  home.addEventListener('click', () => go(came.id, came.stop));
  // To a stop in another story, keeping the way back; or back again.
  async function go(id, at) {
    const from = came ? null : { id: story.id, stop: story.stops[stop].id, title: story.title };
    try {
      await open(id, at);
      came = from;
    } catch (error) {
      console.warn('Story not loaded:', error);
      $('#goods-note')?.replaceChildren(make('p', { textContent: 'That story did not load. Try again in a moment.' }));
    }
    home.hidden = !came;
    if (came) home.textContent = `Back to “${came.title}”`;
  }
  const doorway = ({ story: id, stop: at, label }) => {
    const b = make('button', { type: 'button', className: 'goods-door', textContent: label });
    b.addEventListener('click', () => go(id, at));
    return b;
  };

  // To the same place in another of the site's pages. The browser's Back button returns to this stop.
  const wayTo = ({ url, label }) =>
    make('a', { className: 'goods-walk', href: new URL(url, new URL('./', import.meta.url)).href, textContent: label });
  function recording({ file, label, transcript }) {
    const player = make('audio', {
      controls: true,
      preload: 'none',
      src: new URL(`../goods/${file}`, import.meta.url).href,
    });
    player.setAttribute('aria-label', label);
    return make(
      'div',
      { className: 'goods-recording' },
      make('p', { textContent: label }),
      player,
      make('details', {}, make('summary', { textContent: 'Read the recording' }), ...paragraphs(transcript))
    );
  }

  const paragraphs = (words) => words.map((textContent) => make('p', { textContent }));
  const cited = ({ citation, url, free }) =>
    make(
      'li',
      {},
      url ? make('a', { href: url, target: '_blank', rel: 'noopener' }, citation) : citation,
      ...(free ? [' ', make('b', { textContent: 'Free to read' })] : [])
    );
  const sourceList = (ids) => make('ul', {}, ...ids.map((id) => cited(story.sources[id])));
  // Books and articles to go on to, in groups, in plain view.
  const readingList = (groups) =>
    make(
      'div',
      { className: 'goods-reading' },
      ...groups.flatMap(({ title, items }) => [
        make('h2', { textContent: title }),
        make('ul', {}, ...items.map((item) => cited(item))),
      ])
    );
  function picture({ file, caption, credit, alt }) {
    const src = new URL(`../goods/${story.id}/${file}`, import.meta.url).href,
      open = make('button', { type: 'button', className: 'goods-picture' }, make('img', { src, alt }));
    open.setAttribute('aria-label', `Enlarge: ${caption}`);
    open.addEventListener('click', () => {
      const shut = make('button', { type: 'button', textContent: 'Close' });
      shut.addEventListener('click', () => enlarged.close());
      enlarged.replaceChildren(make('img', { src, alt }), make('p', { textContent: `${caption} ${credit}.` }), shut);
      enlarged.showModal();
    });
    return make('figure', {}, open, make('figcaption', { textContent: caption }));
  }
  // A few quantities side by side. `to` makes a range: the bar is paler from `value` up to it.
  function comparison({ title, unit, rows, note }) {
    const most = Math.max(...rows.map((r) => r.to ?? r.value));
    return make(
      'figure',
      { className: 'goods-compare' },
      make('figcaption', { textContent: title }),
      ...rows.map(({ label, value, to, about }) => {
        const bar = make('span', { className: 'goods-size' });
        bar.style.setProperty('--sure', `${(100 * value) / most}%`);
        bar.style.setProperty('--upto', `${(100 * (to ?? value)) / most}%`);
        const figure = `${about ? 'about ' : ''}${count(value)}${to ? ` to ${count(to)}` : ''} ${unit}`;
        return make('div', {}, make('span', { textContent: label }), make('b', { textContent: figure }), bar);
      }),
      ...(note ? [make('small', { textContent: note })] : [])
    );
  }
  // A few names or figures in columns.
  function grid({ title, head, rows }) {
    const cells = (tag, words) => words.map((textContent) => make(tag, { textContent }));
    return make(
      'table',
      { className: 'goods-grid-table' },
      make('caption', { textContent: title }),
      make('tr', {}, ...cells('th', head)),
      ...rows.map((r) => make('tr', {}, ...cells('td', r)))
    );
  }
  // One photograph in place of the view.
  const plate = make('figure', { id: 'goods-plate', hidden: true });
  stage.append(plate);
  function showPlate(wanted) {
    plate.hidden = !wanted;
    if (!wanted) return plate.replaceChildren();
    const { file, caption, credit, alt, video } = wanted;
    const still = make('img', { src: new URL(`../goods/${story.id}/${file}`, import.meta.url).href, alt });
    const play = video && make('button', { type: 'button', className: 'goods-play', textContent: video.button });
    // Nothing is fetched from the video's own site until the reader asks for it.
    play?.addEventListener('click', () => {
      const frame = make('iframe', {
        src: `https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0&playsinline=1`,
        title: video.title,
        allow: 'autoplay; encrypted-media; fullscreen; gyroscope; accelerometer; xr-spatial-tracking',
        allowFullscreen: true,
        referrerPolicy: 'strict-origin-when-cross-origin',
      });
      still.replaceWith(frame);
      play.remove();
      plate.querySelector('figcaption').textContent = `${video.title}.`;
      frame.focus();
    });
    plate.replaceChildren(still, ...(play ? [play] : []), make('figcaption', { textContent: `${caption} ${credit}.` }));
    document.body.classList.add('has-goods-map');
  }
  // A stop can let in a flood, raise the stadium of 2012, or lay a plan of the rivers over the ground. Either goes when the reader moves on.
  async function flood(wanted) {
    const mine = ++waters;
    water?.end();
    water = null;
    if (!wanted || !engine()) return;
    if (wanted.fog) {
      const e = engine();
      water = { end: () => e.showFog() };
      return e.showFog(wanted.fog);
    }
    if (wanted.bombed) {
      const e = engine(), // Canning Town with and without the buildings lost by 1946 (bombed.js)
        button = make('button', { type: 'button', className: 'goods-flood' }),
        show = (gone) => {
          button.textContent = gone ? 'Put back the houses of 1900' : 'See what was left in 1946';
          button.onclick = () => show(!gone);
          return e.showBombed(gone).catch((error) => console.warn('Bombed streets not loaded:', error));
        };
      water = { end: () => (button.remove(), e.showBombed(false)) };
      $('#goods-note')?.replaceChildren(button);
      return show(true);
    }
    if (wanted.farm) {
      const e = engine(), // the farm at South Ockendon (farm.js), seen from two places
        first = story.stops[stop].view,
        button = make('button', { type: 'button', className: 'goods-flood' }),
        face = (there) => {
          button.textContent = there ? 'Go back to the trench' : 'See the haystack';
          button.onclick = () => (face(!there), travel(there ? first : wanted.after));
        };
      face(false);
      water = { end: () => (button.remove(), e.showFarm(false)) };
      $('#goods-note')?.replaceChildren(button);
      return e.showFarm(true);
    }
    if (wanted.flats) {
      const e = engine(); // the drain or the lake at Wanstead (wanstead.js)
      const button = make('button', { type: 'button', className: 'goods-flood' }),
        show = (state) => {
          button.textContent = state === 'dig' ? 'Fill the finished lake' : 'Go back to the digging';
          button.onclick = () => (
            show(state === 'dig' ? 'lake' : 'dig'),
            travel(state === 'dig' ? wanted.after : now.view)
          );
          return e.showFlats(state);
        },
        now = story.stops[stop];
      water = { end: () => (button.remove(), e.showFlats()) };
      if (wanted.after) $('#goods-note')?.replaceChildren(button);
      return show(wanted.flats);
    }
    try {
      const show = wanted.stadium
        ? await import('./stadium.js').then((m) => (o) => (o.wanted() ? m.raiseStadium(o) : null))
        : wanted.camp
          ? (await import('./camp.js')).raiseCamp
          : wanted.plan
            ? (await import('./story-works.js')).storyWorks
            : (await import('./story-flood.js')).storyFlood;
      const came = await show({ engine: engine(), name: wanted.plan || wanted.name, wanted: () => mine === waters });
      if (!came) return;
      water = came;
      if (came.button) $('#goods-note')?.replaceChildren(came.button);
    } catch (error) {
      console.warn('Flood or plan not loaded:', error); // the words stand without it
    }
  }

  function visit(n, focus = true) {
    stop = Math.max(0, Math.min(story.stops.length - 1, n));
    const now = story.stops[stop],
      scopes = make('ul', { className: 'goods-scope' });
    for (const id of now.scope) {
      const chip = make('li', { textContent: story.scopes[id][0], title: story.scopes[id][1] });
      chip.dataset.scope = id;
      scopes.append(chip);
    }
    const known = make('details', {}, make('summary', { textContent: 'How do we know?' }));
    known.append(
      ...now.scope.map((id) =>
        make('p', {}, make('b', { textContent: `${story.scopes[id][0]}: ` }), story.scopes[id][1])
      ),
      sourceList(now.sources)
    );
    text.replaceChildren(
      make('p', {
        id: 'goods-stop',
        textContent: `${story.overview ? 'Introduction' : 'Deep dive'} · ${stop + 1} of ${story.stops.length} · ${now.chapter}`,
      }),
      make('h1', { id: 'goods-title', textContent: now.title }),
      scopes,
      ...((now.chart || now.map || now.doors || now.flood) && !now.map?.all ? [make('div', { id: 'goods-note' })] : []),
      ...paragraphs(now.text.slice(0, 1)),
      ...(now.compare ? [comparison(now.compare)] : []),
      ...(now.table ? [grid(now.table)] : []),
      ...paragraphs(now.text.slice(1)),
      ...(now.map?.all ? [make('div', { id: 'goods-note' })] : []), // the places to choose from follow the words
      ...(now.audio ? [recording(now.audio)] : []),
      ...(now.walk ? [wayTo(now.walk)] : []),
      ...(stop ? [] : [wayTo({ url: `../read/${story.id}.html`, label: 'Read this story as a page' })]),
      ...(now.doors ? now.doors.map(doorway) : []),
      ...(now.picture ? [picture(now.picture)] : []),
      ...(now.more.length
        ? [make('details', {}, make('summary', { textContent: 'Read more' }), ...paragraphs(now.more))]
        : []),
      ...(now.reading ? [readingList(now.reading)] : []),
      ...(now.sources.length ? [known] : []),
      make('p', { className: 'tell' }, make('a', { textContent: WORDS, href: feedback(`${story.title}, card ${stop + 1}, ${now.title}`), target: '_blank', rel: 'noopener' }))
    );
    $('#goods-note')?.setAttribute('aria-live', 'polite');
    text.scrollTop = 0;
    back.disabled = stop === 0;
    next.textContent = now.next || (stop + 1 < story.stops.length ? 'Next' : 'Finish');
    jump.selectedIndex = stop;
    travel(now.view);
    flood(now.flood);
    showDrawing(now.chart ? 'chart' : 'map', now.chart || now.map);
    showInset(now.where);
    showPlate(now.plate);
    drawLines(now.lines);
    names();
    const address = new URL(location.href);
    for (const old of ['view', 'story', 'at', 'name']) address.searchParams.delete(old);
    address.searchParams.set('goods', story.id);
    address.searchParams.set('stop', now.id);
    history.replaceState(history.state, '', address);
    onVisit?.(story.id, stop, story.stops.length);
    if (focus) text.focus({ preventScroll: true });
  }

  /* ---------- Names in the yard: press one to go to its stop ---------- */
  function names() {
    const now = story?.stops[stop];
    if (!now || !labels()) return;
    // A story told from place to place marks the one it has reached, among the ordinary names.
    const marks = (story.places_named ? [now] : story.stops)
      .filter((s) => s.mark)
      .map((s) => ({ id: `goods-${s.id}`, kind: 'goods', rank: 1, ...s.mark }));
    const ends = trails().map((t) => ({
      id: `goods-line-${t.id}`,
      kind: 'goods',
      rank: 1,
      text: t.label,
      at: along(bearing(t), t.name_at ?? 0.08), // part of the way along
    }));
    labels().add([...marks, ...ends]);
    labels().only(
      new Set(now.lines ? now.lines.map((id) => `goods-line-${id}`) : marks.map((m) => m.id)),
      story.places_named && !now.mark?.alone // between high walls the names of far places stay away
    );
  }
  function press(id) {
    const line = trails().find((t) => id === `goods-line-${t.id}`),
      wanted = line ? line.stop : id.replace('goods-', '');
    const n = story.stops.findIndex((s) => s.id === wanted);
    if (n >= 0) visit(n);
  }

  /* ---------- The way each cargo came: lines from the yard to the horizon ---------- */
  const trails = () => story.trails || [];
  const certain = (trail) => trail.links.every((l) => l.applies_to !== 'the-trade');
  function bearing(trail) {
    const rad = Math.PI / 180,
      ends = [trail.links[0].from, trail.links.at(-1).to],
      // The works is at one end, whether the goods came in or went out.
      [a, b] = (trail.out ? ends : ends.reverse()).map((id) => story.places[id]),
      d = (b.lon - a.lon) * rad;
    return Math.atan2(
      Math.sin(d) * Math.cos(b.lat * rad),
      Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos(d)
    );
  }
  const REACH = 1300;
  const along = (angle, t) => {
    const [x, y, z] = story.yard;
    return [x + Math.sin(angle) * REACH * t, y + 95 * t ** 0.7, z - Math.cos(angle) * REACH * t];
  };
  function drawLines(ids) {
    lines?.remove();
    lines = null;
    const e = engine();
    if (!ids || !e) return;
    const { THREE, scene } = e,
      group = Object.assign(new THREE.Group(), { name: 'explanation' }),
      material = new THREE.MeshBasicMaterial({ color: '#e9c176', fog: false, toneMapped: false });
    for (const trail of trails().filter((t) => ids.includes(t.id))) {
      const angle = bearing(trail),
        // What a source places at the works is a solid line; what only the national figures show is broken.
        parts = certain(trail) ? [[0, 1]] : [];
      if (!parts.length) for (let t = 0; t < 1; t += 0.05) parts.push([t, t + 0.028]);
      for (const [from, to] of parts) {
        const steps = to - from > 0.5 ? 39 : 3,
          points = Array.from(
            { length: steps + 1 },
            (_, i) => new THREE.Vector3(...along(angle, from + (to - from) * (i / steps) ** 1.5))
          );
        group.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 2, 1.5, 6),
            material
          )
        );
      }
    }
    scene.add(group);
    e.invalidate();
    lines = {
      remove() {
        scene.remove(group);
        for (const m of group.children) m.geometry.dispose();
        material.dispose();
        engine()?.invalidate();
      },
    };
  }

  /* ---------- Where a place is ---------- */
  async function loadAtlas() {
    const land = await json('land.json'),
      { places } = story,
      sheet = make('section', { id: 'goods-map', hidden: true }),
      at = ({ lon, lat }) => [
        ((lon - land.west) * land.width) / land.lon,
        ((land.north - lat) * land.height) / land.lat,
      ],
      [lx, ly] = at(places[story.map.to]),
      sheetOfLand = () => {
        const s = svg('svg', { viewBox: `0 0 ${land.width} ${land.height}`, 'aria-hidden': 'true' });
        svg('path', { class: 'goods-land', d: land.path }, s);
        return s;
      },
      drawing = sheetOfLand();
    const spot = svg('g', { class: 'goods-place' }, drawing);
    svg('circle', { cx: lx, cy: ly, r: 5, fill: '#f2ede1' }, drawing);
    sheet.append(drawing);
    stage.append(sheet);
    /* A story of many goods keeps its places as it goes. Each stop's `where` names a few; `kinds` gives the colours. */
    const kinds = story.map.kinds || {},
      gathered = (upto) => {
        const all = new Map();
        for (const s of story.stops.slice(0, upto))
          for (const w of s.where?.places || [])
            all.set(w.place, [...(all.get(w.place) || []), { ...w, title: s.title, stop: s.id }]);
        return all;
      },
      // One dot for each kind of land at a place, side by side. `size` gives the radius.
      dots = (into, place, goods, size) => {
        const [x, y] = at(places[place]),
          sum = {};
        for (const g of goods) sum[g.kind] = (sum[g.kind] || 0) + (g.sent || 0);
        const each = Object.entries(sum).map(([kind, sent]) => [kind, size(sent)]);
        let left = x - each.reduce((w, [, n]) => w + n * 1.2, 0) + (each[0][1] + each.at(-1)[1]) * 0.1;
        for (const [kind, n] of each) {
          svg('circle', { cx: left + n, cy: y, r: n, style: `fill:${kinds[kind][1]}` }, into);
          left += n * 2.4;
        }
        // Where it is, how tall the dots are, and how far they reach to each side.
        return [x, y, Math.max(...each.map(([, n]) => n)), each.reduce((w, [, n]) => w + n * 1.2, 0)];
      },
      name = (into, place, [x, y, n, wide], side = places[place].side) => {
        const flat = side === 'left' || side === 'right';
        svg(
          'text',
          {
            x: x + (side === 'right' ? wide + 8 : side === 'left' ? -wide - 8 : 0),
            y: y + (flat ? 8 : side === 'below' ? n + 28 : -n - 10),
            'text-anchor': side === 'right' ? 'start' : side === 'left' ? 'end' : 'middle',
          },
          into,
          places[place].name
        );
      };
    const small = make('figure', { id: 'goods-inset', hidden: true });
    if (story.map.kinds) stage.append(small);
    // The map in the corner: the places of this stop named, those of earlier stops as dots.
    function inset(where) {
      const map = sheetOfLand(),
        now = new Map(where.places.map((w) => [w.place, w])),
        used = [...new Set(where.places.map((w) => w.kind))];
      for (const [place, goods] of gathered(stop)) {
        const g = svg('g', { class: 'goods-before' }, map);
        if (!now.has(place)) dots(g, place, goods, () => 5);
      }
      for (const [place, w] of now) {
        const [x, y] = at(places[place]);
        svg('path', { class: 'goods-tie', d: `M${x} ${y}L${lx} ${ly}`, style: `stroke:${kinds[w.kind][1]}` }, map);
      }
      svg('circle', { cx: lx, cy: ly, r: 7, fill: '#f2ede1' }, map);
      for (const [place, w] of now)
        name(
          map,
          place,
          dots(map, place, [w], () => 11),
          w.side
        );
      small.replaceChildren(
        map,
        make(
          'figcaption',
          {},
          ...used.map((k) => Object.assign(make('i'), { style: `background:${kinds[k][1]}`, title: kinds[k][0] })),
          where.caption
        )
      );
      small.setAttribute('role', 'group');
      small.setAttribute('aria-label', `Map: ${where.places.map((w) => places[w.place].name).join(', ')}`);
    }
    // The last map: every place so far, sized by what it sent. Choose one, on the map or from the list.
    function showAll() {
      sheet.setAttribute('aria-label', 'Map: every place in this story');
      spot.replaceChildren();
      const all = gathered(story.stops.length),
        told = make('div', { className: 'goods-told' }),
        list = make('div', { className: 'goods-choices' }),
        size = (sent) => Math.max(5, 4.4 * Math.sqrt(sent)),
        marks = {};
      told.setAttribute('aria-live', 'polite');
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', 'Places');
      const choose = (place, asked = true) => {
        for (const [id, g] of Object.entries(marks)) g.classList.toggle('is-chosen', id === place);
        for (const b of list.children) b.setAttribute('aria-pressed', String(b.dataset.place === place));
        marks[place].parentNode.append(marks[place]); // in front of its neighbours
        told.replaceChildren(
          make('h2', { textContent: places[place].name }),
          make(
            'ul',
            {},
            ...all.get(place).map(({ goods, stop: id, title, kind }) => {
              const b = make('button', { type: 'button', textContent: `${goods}: ${title}` });
              b.prepend(Object.assign(make('i'), { style: `background:${kinds[kind][1]}` }));
              b.addEventListener('click', () => visit(story.stops.findIndex((s) => s.id === id)));
              return make('li', {}, b);
            })
          )
        );
        if (asked) told.scrollIntoView({ block: 'start' });
      };
      for (const [place, goods] of all) {
        const g = svg('g', { class: 'goods-all' }, spot),
          [x, y] = at(places[place]);
        svg('path', { class: 'goods-tie', d: `M${x} ${y}L${lx} ${ly}` }, g);
        const drawn = dots(g, place, goods, size);
        svg('circle', { class: 'goods-touch', cx: x, cy: y, r: Math.max(24, drawn[2]) }, g);
        name(g, place, drawn);
        g.addEventListener('click', () => choose(place));
        marks[place] = g;
        const b = make('button', { type: 'button', textContent: places[place].name });
        b.dataset.place = place;
        b.addEventListener('click', () => choose(place));
        list.append(b);
      }
      sheet.querySelector('.goods-key')?.remove();
      sheet.append(
        make(
          'ul',
          { className: 'goods-key' },
          ...Object.values(kinds).map(([label, colour]) =>
            make('li', {}, Object.assign(make('i'), { style: `background:${colour}` }), label)
          )
        )
      );
      $('#goods-note')?.replaceChildren(told, list);
      choose([...all].sort((a, b) => b[1].length - a[1].length)[0][0], false);
    }
    // One place, or several, each with the goods that came from it.
    function show({ place, places: many = [{ place }], all }) {
      if (all) return showAll();
      sheet.setAttribute(
        'aria-label',
        `Map: ${many.map((m) => [m.goods, places[m.place].name].filter(Boolean).join(', ')).join('; ')}`
      );
      spot.replaceChildren();
      const each = many.map((m) => ({ ...m, spot: at(places[m.place]) }));
      for (const {
        spot: [x, y],
      } of each)
        svg('path', { class: 'goods-tie', d: `M${x} ${y}L${lx} ${ly}` }, spot);
      for (const {
        place,
        goods,
        side,
        spot: [x, y],
      } of each) {
        svg('circle', { cx: x, cy: y, r: goods ? 7 : 9 }, spot);
        // The name goes to the left, unless London or the edge of the map is there.
        const right = side ? side !== 'left' : x < 280 || (x > lx && x - lx < 120 && Math.abs(y - ly) < 60),
          where = { x: x + (right ? 20 : -16), 'text-anchor': right ? 'start' : 'end' };
        if (!goods) svg('text', { ...where, y: y + 34 }, spot, places[place].name);
        else {
          const label = svg('text', { ...where, y: side === 'below' ? y + 14 : y - 8 }, spot);
          svg('tspan', { x: where.x, dy: side === 'below' ? '0.8em' : 0 }, label, goods);
          svg('tspan', { class: 'goods-from', x: where.x, dy: '1.05em' }, label, places[place].name);
        }
      }
    }
    return { sheet, small, show, inset, story: story.id };
  }

  /* ---------- What came in each year, and from where: one bar a year ---------- */
  async function loadChart() {
    const { origins, marked_years: marks, series } = story.chart,
      { rows: all, measure: unit } = await json(series),
      sheet = make('section', { id: 'goods-chart', hidden: true }),
      title = make('h2'),
      years = make('div', { className: 'goods-years' }),
      readout = make('p', { className: 'goods-readout' }),
      key = make('ul', { className: 'goods-key' }),
      box = make('div', { className: 'goods-plot' }),
      slider = make('input', { type: 'range', min: 0, step: 1, ariaLabel: 'Year' });
    years.setAttribute('role', 'group');
    years.setAttribute('aria-label', 'Marked years');
    sheet.append(title, years, readout, key, box, slider);
    stage.append(sheet);
    // A place the return does not name may still be in its total: that part is drawn as "Elsewhere".
    const parts = (row) => {
      const named = names.map((n) => [n, row.by_origin[n]]);
      return [...named, ['Elsewhere', Math.max(0, row.total - named.reduce((sum, [, n]) => sum + (n || 0), 0))]];
    };
    const colour = (name) => origins[name] || '#8d9893',
      figure = (n) => (n === undefined ? '\u2013' : count(n));
    let rows = all,
      names = Object.keys(origins), // the places with any figures in the years shown
      now = all[0],
      place = null;

    function draw() {
      const { clientWidth: W, clientHeight: H } = box;
      if (!W || !H) return;
      const [left, top, bottom] = [rows.some((r) => r.total >= 1e6) ? 74 : 54, 8, 24],
        first = rows[0].year,
        slot = (W - left) / (rows.at(-1).year - first + 1),
        wide = Math.min(24, Math.max(2, slot - (slot > 6 ? 2 : 0.6))),
        highest = Math.max(...rows.map((r) => r.total)),
        // A round step that gives five to ten lines, or half as many where there is little height.
        power = 10 ** Math.floor(Math.log10(highest / 5)),
        rise = [1, 2, 5, 10].map((n) => n * power).find((n) => highest / n <= 10),
        most = Math.ceil(highest / rise) * rise,
        px = (n) => (n / most) * (H - top - bottom),
        x = (year) => left + (year - first) * slot,
        base = H - bottom,
        drawing = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
      const band = svg('rect', { class: 'goods-band', y: top, height: base - top, width: Math.max(slot, 5) }, drawing);
      for (let n = 0; n <= most; n += H < 200 ? rise * 2 : rise) {
        svg('line', { class: 'goods-grid', x1: left, x2: W, y1: base - px(n), y2: base - px(n) }, drawing);
        svg('text', { x: left - 7, y: base - px(n) + 4, 'text-anchor': 'end' }, drawing, count(n));
      }
      for (const row of rows) {
        let y = base;
        for (const [name, n] of parts(row)) {
          const h = px(n || 0);
          if (h < 0.4) continue;
          y -= h;
          const gap = slot > 6 && h > 3 ? 1 : 0;
          svg(
            'rect',
            { x: x(row.year) + (slot - wide) / 2, y: y + gap, width: wide, height: h - gap, fill: colour(name) },
            drawing
          );
        }
      }
      const step = [1, 2, 5, 10, 20, 50].find((s) => s * slot > 44);
      for (let year = Math.ceil(first / step) * step; year <= rows.at(-1).year; year += step) {
        const middle = x(year) + slot / 2;
        svg('text', { x: Math.min(middle, W - 17), y: H - 6, 'text-anchor': 'middle' }, drawing, year);
      }
      box.replaceChildren(drawing);
      place = (year) => band.setAttribute('x', x(year) + slot / 2 - Math.max(slot, 5) / 2);
      place(now.year);
      box.yearAt = (px) => first + Math.floor((px - left) / slot);
    }
    new ResizeObserver(draw).observe(box);

    function point(year) {
      now = rows.reduce((a, b) => (Math.abs(b.year - year) < Math.abs(a.year - year) ? b : a));
      place?.(now.year);
      readout.replaceChildren(make('b', { textContent: now.year }), ` ${count(now.total)} ${unit}`);
      key.replaceChildren(
        ...parts(now).map(([name, n]) => {
          const swatch = make('i');
          swatch.style.background = colour(name);
          return make('li', {}, swatch, make('span', { textContent: name }), make('b', { textContent: figure(n) }));
        })
      );
      slider.value = rows.indexOf(now);
      slider.setAttribute(
        'aria-valuetext',
        `${now.year}: ${count(now.total)} ${unit}. ${parts(now)
          .filter(([, n]) => n)
          .map(([name, n]) => `${name} ${count(n)}`)
          .join(', ')}`
      );
      for (const b of years.children) b.setAttribute('aria-pressed', String(Number(b.dataset.year) === now.year));
    }
    const under = (e) => box.yearAt?.(e.clientX - box.getBoundingClientRect().left);
    box.addEventListener('pointermove', (e) => box.yearAt && point(under(e)));
    box.addEventListener('pointerdown', (e) => box.yearAt && point(under(e)));
    slider.addEventListener('input', () => point(rows[slider.value].year));

    function table() {
      const cells = (tag, words) => words.map((textContent) => make(tag, { textContent }));
      return make(
        'details',
        { id: 'goods-table' },
        make('summary', { textContent: 'The figures' }),
        make(
          'div',
          { tabIndex: 0, role: 'region', ariaLabel: `Table: ${title.textContent}` },
          make(
            'table',
            {},
            make('tr', {}, ...cells('th', ['Year', 'All', ...names, 'Elsewhere'])),
            ...rows.map((r) =>
              make(
                'tr',
                {},
                ...cells('th', [r.year]),
                ...cells('td', [count(r.total), ...parts(r).map(([, n]) => figure(n))])
              )
            )
          )
        )
      );
    }
    function show({ from, to, year, title: words }) {
      rows = all.filter((r) => r.year >= from && r.year <= to);
      names = Object.keys(origins).filter((o) => rows.some((r) => r.by_origin[o] > 0));
      title.textContent = words;
      sheet.setAttribute('aria-label', `Chart: ${words}`);
      slider.max = rows.length - 1;
      years.replaceChildren(
        ...marks
          .filter((m) => m.year >= from && m.year <= to)
          .map((m) => {
            const b = make('button', { type: 'button', textContent: m.year, title: m.title });
            b.dataset.year = m.year;
            b.addEventListener('click', () => {
              point(m.year);
              $('#goods-note')?.replaceChildren(
                make('h2', { textContent: `${m.year}: ${m.title}` }),
                make('p', { textContent: m.text })
              );
              text.scrollTop = 0;
            });
            return b;
          })
      );
      point(year);
      draw();
    }
    return { sheet, show, table, story: story.id };
  }

  const drawn = { map: null, chart: null };
  let asked = 0;
  async function ready(kind) {
    const wanted = story.id;
    if (drawn[kind]?.story === wanted) return;
    const loaded = await (kind === 'map' ? loadAtlas() : loadChart()),
      drop = (d) => (d?.sheet.remove(), d?.small?.remove());
    if (story.id !== wanted || drawn[kind]?.story === wanted) return drop(loaded);
    drop(drawn[kind]);
    drawn[kind] = loaded;
  }
  // The small map is an extra: if it does not load, the words still name the place.
  async function showInset(where) {
    if (drawn.map) drawn.map.small.hidden = true;
    if (!where) return;
    const turn = asked;
    try {
      await ready('map');
      if (turn !== asked || !drawn.map) return;
      drawn.map.inset(where);
      drawn.map.small.hidden = false;
      engine()?.invalidate();
    } catch (error) {
      console.warn('Map not loaded:', error);
    }
  }
  async function showDrawing(kind, wanted) {
    const turn = ++asked;
    hideDrawings();
    if (!wanted) return;
    // The view goes at once, so a slow line does not show the wrong picture.
    document.body.classList.add('has-goods-map');
    try {
      await ready(kind);
      if (turn !== asked) return;
      drawn[kind].sheet.hidden = false;
      drawn[kind].show(wanted);
      if (kind === 'chart') known().before(drawn.chart.table());
    } catch (error) {
      console.warn('Drawing not loaded:', error);
      if (turn !== asked) return;
      hideDrawings();
      $('#goods-note')?.replaceChildren(make('p', { textContent: `The ${kind} did not load. Go back and try again.` }));
    }
  }
  const known = () => text.lastElementChild;
  function hideDrawings() {
    document.body.classList.remove('has-goods-map');
    for (const d of Object.values(drawn)) if (d) d.sheet.hidden = true;
    if (drawn.map) drawn.map.small.hidden = true;
    engine()?.invalidate();
  }

  /* ---------- Things that stand in the yard only while the story is open ---------- */
  async function dress() {
    const wanted = story?.scenery,
      e = engine();
    if (!wanted || !e || panel.hidden || (scenery && dressed === e)) return;
    dressed = e; // a rebuilt picture needs its scenery again
    const mine = (scenery = { dispose() {} });
    try {
      const made = await (await import(`./${wanted}.js`)).default(e);
      if (scenery === mine) scenery = made;
      else made.dispose();
    } catch (error) {
      if (scenery === mine) scenery = null;
      console.warn('Scenery not loaded:', error); // the story is told without it
    }
  }
  function undress() {
    scenery?.dispose();
    scenery = null;
  }

  /* ---------- Opening and leaving ---------- */
  async function open(id, at) {
    if (story?.id !== id) {
      story = await json(`${id}.json`);
      undress();
    }
    jump.replaceChildren();
    story.stops.forEach((s, i) => {
      if (jump.lastChild?.label !== s.chapter) jump.append(make('optgroup', { label: s.chapter }));
      jump.lastChild.append(new Option(`${i + 1}. ${s.title}`));
    });
    panel.hidden = false;
    document.title = `${story.title} ${story.name} · West Ham and the River Lea`;
    document.body.classList.add('is-touring', 'has-goods');
    visit(
      typeof at === 'number'
        ? Math.min(at, story.stops.length - 1)
        : Math.max(
            0,
            story.stops.findIndex((s) => s.id === at)
          )
    );
    dress();
  }
  function close() {
    if (panel.hidden) return;
    asked++;
    const inside = panel.contains(document.activeElement);
    panel.hidden = true;
    document.title = pageTitle;
    came = null;
    home.hidden = true;
    stop = -1;
    hideDrawings();
    flood(null);
    showPlate(null);
    drawLines(null);
    undress();
    labels()?.only(null);
    document.body.classList.remove('is-touring', 'has-goods');
    const address = new URL(location.href);
    address.searchParams.delete('goods');
    address.searchParams.delete('stop');
    history.replaceState(history.state, '', address);
    engine()?.invalidate();
    onClose(inside);
  }
  return {
    open(id, at) {
      came = null; // from a marker or a card, not by a door
      home.hidden = true;
      return open(id, at);
    },
    close,
    press,
    get active() {
      return !panel.hidden;
    },
    // The picture was torn down and built again, or the names have only now arrived.
    restore() {
      if (panel.hidden) return;
      drawLines(story.stops[stop].lines);
      try {
        water?.end(); // the names may have arrived in a picture that still stands
      } catch {
        // it went with the old picture
      }
      water = null;
      flood(story.stops[stop].flood);
      names();
      dress();
    },
  };
}
