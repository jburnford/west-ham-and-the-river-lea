// The historic maps page: dated maps from the National Library of Scotland laid over one another, with the streets,
// works, churches, stories and sources of this site on top. scripts/build_maps_data.py and build_street_pages.py write the data.
/* global L */
const $ = (s, from = document) => from.querySelector(s);
const $$ = (s, from = document) => [...from.querySelectorAll(s)];
const get = async (f) => (await fetch(f)).json();
const [cfg, data, streetLines] = await Promise.all([get('./layers.json'), get('./data/places.json'), get('./data/streets.json')]);
const tileBase = cfg.tileBase[cfg.source];
const editions = [...cfg.layers].sort((a, b) => a.year - b.year);
const byId = Object.fromEntries(editions.map((e) => [e.id, e]));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const phone = matchMedia('(max-width: 820px)');
const touch = matchMedia('(pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const app = $('.app'), panel = $('#panel');
let settled = false; // the address is written only once the page has read it

/* ---------- Map ---------- */
const map = L.map('map', { zoomControl: false, minZoom: 9, maxZoom: 20, attributionControl: false, zoomSnap: 0.5 });
const pane = (name, z) => { map.createPane(name).style.zIndex = z; return map.getPane(name); };
pane('base', 150);
pane('stack', 200);
pane('cmpLeft', 210);
pane('cmpRight', 211);
// One canvas for everything that can be chosen: canvases lying on one another would catch each other's clicks.
const pen = L.canvas({ tolerance: touch ? 12 : 6, padding: 0.3 });
L.control.attribution({ position: 'bottomright', prefix: false }).addAttribution(cfg.credit).addTo(map);
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.control.scale({ position: 'bottomright', imperial: true, maxWidth: 160 }).addTo(map);

function tileLayer(path, edition, pane) {
  // An edition with its own `url` is hosted with the site; the others come from the library's tile store.
  const options = {
    pane,
    minZoom: 6,
    maxZoom: 20,
    maxNativeZoom: edition.maxNative,
    minNativeZoom: edition.minZoom,
    className: 'edition',
    updateWhenIdle: true,
    keepBuffer: 2,
  };
  if (edition.bounds) options.bounds = L.latLngBounds([edition.bounds[1], edition.bounds[0]], [edition.bounds[3], edition.bounds[2]]);
  return L.tileLayer(edition.url || `${tileBase}/${path}/{z}/{x}/{y}.png`, options);
}
function makeEdition(edition, pane) {
  const layers = (edition.paths || [edition.path || edition.id]).map((p) => tileLayer(p, edition, pane));
  const group = L.layerGroup(layers);
  group.setOpacity = (o) => layers.forEach((l) => l.setOpacity(o));
  group.tileLayers = layers;
  return group;
}
const stackLayers = Object.fromEntries(editions.map((e) => [e.id, makeEdition(e, 'stack')]));
const state = { mode: 'stack', on: new Set(), opacity: {}, active: null, cmpLeft: null, cmpRight: null };
for (const e of editions) state.opacity[e.id] = 1;

/* ---------- Old maps ---------- */
const list = $('#layer-list');
for (const e of editions) {
  const li = document.createElement('li');
  li.className = 'layer';
  li.dataset.id = e.id;
  li.innerHTML = `<label><input type="checkbox"><span><span class="year">${esc(e.label)}</span><span class="title">${esc(e.title)}</span></span></label>
    <div class="more"><div class="fade"><span>Faint</span><input type="range" min="0" max="100" value="100" aria-label="How strongly to show the map of ${esc(e.label)}"><span>Full</span></div><p class="small">${esc(e.note)}</p></div>`;
  list.append(li);
  $('input[type=checkbox]', li).addEventListener('change', (ev) => setOn(e.id, ev.target.checked, true));
  $('input[type=range]', li).addEventListener('input', (ev) => setOpacity(e.id, ev.target.value / 100));
  $('input[type=range]', li).addEventListener('change', writeHash);
}
const row = (id) => $(`[data-id="${id}"]`, list);
function setOn(id, on, fromUser) {
  const layer = stackLayers[id];
  $('input[type=checkbox]', row(id)).checked = on;
  row(id).classList.toggle('is-on', on);
  if (on) {
    state.on.add(id);
    if (state.mode === 'stack' && !map.hasLayer(layer)) layer.addTo(map);
    layer.setOpacity(state.opacity[id]);
  } else {
    state.on.delete(id);
    if (map.hasLayer(layer)) map.removeLayer(layer);
  }
  if (on || fromUser) setActive(editions.filter((e) => state.on.has(e.id)).at(-1)?.id || null); // the map that lies on top
  syncOrder();
  writeHash();
}
function setOpacity(id, o) {
  state.opacity[id] = o;
  stackLayers[id].setOpacity(o);
  $('input[type=range]', row(id)).value = Math.round(o * 100);
}
function syncOrder() {
  // Later maps lie above earlier ones, so the pile reads as time.
  for (const e of editions) if (map.hasLayer(stackLayers[e.id])) stackLayers[e.id].tileLayers.forEach((l) => l.bringToFront());
}
function setActive(id) {
  state.active = id;
  if (id) time.value = editions.findIndex((e) => e.id === id);
  paintTimeline();
}
// One map alone, or the right-hand map when two are compared.
function only(id) {
  if (state.mode === 'compare') return setCompare('right', id);
  for (const other of [...state.on]) if (other !== id) setOn(other, false, false);
  setOpacity(id, 1);
  setOn(id, true, false);
}

/* ---------- The dates ---------- */
const time = $('#time'), ticks = $('#ticks'), timeLabel = $('#time-label');
time.max = editions.length - 1;
ticks.innerHTML = editions.map((e) => `<button type="button" tabindex="-1" aria-label="${esc(e.label)}, ${esc(e.title)}">${e.year}</button>`).join('');
$$('button', ticks).forEach((b, i) => b.addEventListener('click', () => only(editions[i].id)));
const showing = () => (state.mode === 'compare' ? state.cmpRight : state.active);
function paintTimeline() {
  const i = Number(time.value), e = editions[i];
  $$('button', ticks).forEach((s, k) => s.classList.toggle('is-active', k === i));
  timeLabel.innerHTML = `<b>${esc(e.label)}</b> ${esc(e.title)}`;
  time.setAttribute('aria-valuetext', `${e.label}, ${e.title}`);
  $$('[data-year]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.year === showing())));
}
time.addEventListener('input', () => only(editions[Number(time.value)].id));

/* ---------- Side by side ---------- */
const cmpLayers = { left: null, right: null };
const divider = document.createElement('div');
divider.className = 'divider';
divider.hidden = true;
divider.innerHTML = '<span class="divider-label left"></span><span class="divider-label right"></span>';
divider.tabIndex = 0;
divider.setAttribute('role', 'slider');
divider.setAttribute('aria-label', 'Line between the two maps');
divider.setAttribute('aria-valuemin', '0');
divider.setAttribute('aria-valuemax', '100');
map.getContainer().append(divider);
L.DomEvent.disableClickPropagation(divider);
let split = 0.5;
const selLeft = $('#cmp-left'), selRight = $('#cmp-right');
for (const [sel, side] of [[selLeft, 'left'], [selRight, 'right']]) {
  sel.innerHTML = editions.map((e) => `<option value="${e.id}">${esc(e.label)} · ${esc(e.title)}</option>`).join('');
  sel.addEventListener('change', () => setCompare(side, sel.value));
}
function setCompare(side, id) {
  if (cmpLayers[side]) map.removeLayer(cmpLayers[side]);
  cmpLayers[side] = makeEdition(byId[id], side === 'left' ? 'cmpLeft' : 'cmpRight').addTo(map);
  state[side === 'left' ? 'cmpLeft' : 'cmpRight'] = id;
  (side === 'left' ? selLeft : selRight).value = id;
  $(`.divider-label.${side}`, divider).textContent = byId[id].label;
  if (side === 'right') {
    time.value = editions.findIndex((e) => e.id === id);
    paintTimeline();
  }
  applyClip();
  writeHash();
}
function applyClip() {
  if (state.mode !== 'compare') return;
  const width = map.getSize().x, x = Math.max(24, Math.min(width - 24, Math.round(width * split)));
  divider.style.left = `${x}px`;
  divider.setAttribute('aria-valuenow', Math.round(split * 100));
  // Tile containers are boxes without a size at the layer's origin, so the clip is given in layer points: inset() with
  // negative values reaches past the box.
  const nw = map.containerPointToLayerPoint([0, 0]), se = map.containerPointToLayerPoint(map.getSize());
  const cx = map.containerPointToLayerPoint([x, 0]).x;
  for (const [side, layer] of Object.entries(cmpLayers))
    for (const tl of layer?.tileLayers || []) {
      const c = tl.getContainer();
      if (c) c.style.clipPath = side === 'left' ? `inset(${nw.y}px ${-cx}px ${-se.y}px ${nw.x}px)` : `inset(${nw.y}px ${-se.x}px ${-se.y}px ${cx}px)`;
    }
}
map.on('move zoom moveend zoomend viewreset resize load layeradd', applyClip);
let dragging = false;
divider.addEventListener('pointerdown', (e) => {
  dragging = true;
  divider.setPointerCapture(e.pointerId);
  map.dragging.disable();
  e.preventDefault();
});
divider.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const rect = map.getContainer().getBoundingClientRect();
  split = Math.min(0.98, Math.max(0.02, (e.clientX - rect.left) / rect.width));
  applyClip();
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
  divider.addEventListener(ev, () => {
    dragging = false;
    map.dragging.enable();
  });
divider.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -0.02, ArrowRight: 0.02 }[e.key];
  if (!step) return;
  split = Math.min(0.98, Math.max(0.02, split + step));
  e.preventDefault();
  e.stopPropagation();
  applyClip();
});
function setMode(mode) {
  state.mode = mode;
  $$('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  $('#compare-block').hidden = mode !== 'compare';
  $('#stack-block').hidden = mode === 'compare';
  divider.hidden = mode !== 'compare';
  if (mode === 'compare') {
    for (const id of state.on) map.removeLayer(stackLayers[id]);
    const right = state.cmpRight || state.active || editions.find((e) => e.default).id;
    let left = state.cmpLeft || (byId[right].year > 1880 ? 'five-foot-1860s' : 'five-foot-1893');
    if (left === right) left = editions.find((e) => e.id !== right && e.year !== byId[right].year).id;
    setCompare('left', left);
    setCompare('right', right);
  } else {
    for (const side of ['left', 'right'])
      if (cmpLayers[side]) {
        map.removeLayer(cmpLayers[side]);
        cmpLayers[side] = null;
      }
    for (const id of state.on) stackLayers[id].addTo(map);
    syncOrder();
    setActive(state.active);
  }
  writeHash();
}
$$('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

/* ---------- Coloured from the maps ---------- */
const TYPE_COLORS = {
  Brewing: '#b15928', Distillery: '#d19144', Chemical: '#6a3d9a', 'Varnish Colour and Paint': '#9b6fb0', Tar: '#3d2a5a', Asphalt: '#555555',
  'Oil and Petroleum': '#b2df8a', 'Soap Candle Tallow and Oil': '#33a02c', 'Coal Gas': '#d4b100', Electrical: '#f768a1', Metal: '#e31a1c',
  Engineering: '#fb9a99', 'Arms and Munitions': '#ff3d00', Shipyard: '#67001f', 'Timber Mill': '#8c510a', 'Timber Yard': '#bf812d',
  Cooperage: '#dfc27d', 'Grain Mill': '#ffdd66', Granary: '#e6c200', Food: '#ff7f00', Tobacco: '#9e0142', 'Leather and Skins': '#7f4a1f',
  'Cloth and Clothing': '#fdbf6f', Fiber: '#f4a582', Rope: '#c49a6c', 'Rubber and Gutta-Percha': '#cc4c02', Paper: '#cab2d6',
  Printing: '#6b6b6b', Glass: '#f1b6da', Furnishings: '#bc8f8f', Building: '#a0522d', General: '#999999',
}; // prettier-ignore
const colorFor = (t) => TYPE_COLORS[t] || '#777';
const styles = {
  industry: (f) => ({ color: '#22272b', weight: 0.7, fillColor: colorFor(f.properties.Type), fillOpacity: 0.55 }),
  water: () => ({ color: '#3a7f9c', weight: 0.6, fillColor: '#7fb6cc', fillOpacity: 0.55 }),
  dock: () => ({ color: '#123b6b', weight: 0.9, fillColor: '#2c6aa8', fillOpacity: 0.6 }),
  rail: () => ({ color: '#22272b', weight: 2.2, dashArray: '7 4', opacity: 0.9 }),
  boundary: () => ({ color: '#a8462a', weight: 3, fill: false, dashArray: '2 7', lineCap: 'round' }),
  lcc: () => ({ color: '#22272b', weight: 2, fill: false, dashArray: '10 5 2 5' }),
};
const swatch = { industry: '#6a3d9a', water: '#7fb6cc', dock: '#2c6aa8', rail: '#22272b', boundary: '#a8462a', lcc: '#22272b' };
const said = {
  industry: (p) => [p.Type && p.Type !== 'General' ? p.Type : 'Industrial site', p.Map_Name || p.Full_name || p.Short_name || 'A works with no name on the map', p.Products && `Products: ${p.Products.toLowerCase()}.`],
  dock: (p) => ['Dock', p.Name || 'Dock', p.Year_Built && `Built ${p.Year_Built}${p.Year_End ? `, closed ${p.Year_End}` : ''}.`],
  water: (p) => [p.Type || 'Water', p.Name || p.Type || 'Water'],
  rail: (p) => ['Railway', p.name || 'Railway'],
};
const vectorLayers = {}, vectorsOn = new Set();
for (const v of cfg.vectors) {
  const li = document.createElement('li');
  li.innerHTML = `<label><input type="checkbox" data-vector="${v.id}"><i class="key square" style="--swatch:${swatch[v.kind]}"></i><span>${esc(v.title)}</span></label>`;
  $('#vector-list').append(li);
  $('input', li).addEventListener('change', (ev) => toggleVector(v.id, ev.target.checked));
}
async function toggleVector(id, on) {
  const v = cfg.vectors.find((x) => x.id === id);
  on ? vectorsOn.add(id) : vectorsOn.delete(id);
  $(`[data-vector="${id}"]`).checked = on;
  writeHash();
  if (on && !vectorLayers[id]) {
    const shapes = await get(v.file);
    vectorLayers[id] ??= L.geoJSON(shapes, {
      renderer: pen,
      style: styles[v.kind],
      interactive: Boolean(said[v.kind]),
      onEachFeature: (f, l) => {
        if (!said[v.kind]) return;
        l.on('click', (ev) => {
          L.DomEvent.stop(ev);
          const [kind, name, text] = said[v.kind](f.properties);
          show({ kind, name, words: [text, v.kind === 'industry' && `This site was traced from the Ordnance Survey plans of ${v.title.split(', ')[1]}.`], at: ev.latlng });
        });
      },
    });
    if (v.kind === 'industry') buildLegend(shapes);
  }
  if (!vectorLayers[id]) return;
  if (vectorsOn.has(id)) {
    vectorLayers[id].addTo(map).bringToBack();
  } else map.removeLayer(vectorLayers[id]);
}
const legendTypes = new Set();
function buildLegend(shapes) {
  for (const f of shapes.features) if (f.properties.Type) legendTypes.add(f.properties.Type);
  $('#legend').innerHTML = Object.keys(TYPE_COLORS).filter((t) => legendTypes.has(t))
    .map((t) => `<span><i class="key square" style="--swatch:${colorFor(t)}"></i>${esc(t.replace('Fiber', 'Fibre'))}</span>`).join('');
}

/* ---------- Streets, places, stories and finds ---------- */
const DEFAULT = ['streets', 'works', 'places', 'stories'];
const features = new Set(DEFAULT);
const COLOR = { works: '#a8462a', place: '#1f5f96', water: '#0f766e' };
const groupOf = { works: 'works', place: 'places', water: 'water' };
const KIND = { works: 'Factories and works', place: 'Place', water: 'Water' };
const name = (layer, text) => (touch ? layer : layer.bindTooltip(esc(text), { sticky: true, direction: 'top', offset: [0, -8] }));
const streets = new Map(), places = new Map(data.places.map((p) => [p.id, p])), dots = new Map();
const streetLayer = L.layerGroup();
for (const s of streetLines) {
  s.lines = s.l.map((l) => l.reduce((out, n, i) => (i % 2 ? (out.at(-1)[1] = n / 1e5) : out.push([51.5 + n / 1e5, 0]), out), []));
  s.layer = name(L.polyline(s.lines, { renderer: pen, color: '#2f7fc4', weight: 3, opacity: 0.5 }), s.n);
  s.layer.on('click', (ev) => (L.DomEvent.stop(ev), choose('street', s.id, true)));
  s.layer.addTo(streetLayer);
  streets.set(s.id, s);
}
for (const p of data.places) {
  const dot = name(L.circleMarker(p.ll, { renderer: pen, radius: 6, color: '#fdfcf9', weight: 2, fillColor: COLOR[p.k], fillOpacity: 1 }), p.n);
  dot.on('click', (ev) => (L.DomEvent.stop(ev), choose('place', p.id, true)));
  dots.set(p.id, dot);
}
const pin = (ll, html, cls, act, label) => {
  const m = L.marker(ll, { icon: L.divIcon({ className: 'pin-box', iconSize: [0, 0], html: `<span class="pin ${cls}">${html}</span>` }), keyboard: true, alt: label, title: '' });
  return m.on('click', act).on('add', () => m.getElement().setAttribute('aria-label', label));
};
const storyLayer = L.layerGroup(), markLayer = L.layerGroup(), findLayer = L.layerGroup();
for (const s of data.stories) {
  if (s.ll) pin(s.ll, `<span><span class="long">Story: </span>${esc(s.n)}</span>`, '', () => choose('story', s.id), `Story: ${s.n}`).addTo(storyLayer);
  s.marks.forEach((m, i) => {
    const dot = name(L.circleMarker(m.ll, { renderer: pen, radius: 8, color: '#0f1716', weight: 3, fillColor: '#e9c176', fillOpacity: 1 }), `${m.n}: in the story`);
    dot.on('click', (ev) => (L.DomEvent.stop(ev), choose('mark', `${s.id}.${i}`, true))).addTo(markLayer);
  });
}
for (const f of data.finds) pin(f.ll, `<span>${esc(f.y)}<span class="long"> · ${esc(f.n)}</span></span>`, 'find', () => choose('find', f.id), `${f.y}: ${f.n}`).addTo(findLayer);

let filter = null; // the places of one source
function draw() {
  const z = map.getZoom(), chosen = selected?.kind === 'place' && selected.id;
  const put = (layer, on) => (on ? layer.addTo(map) : map.removeLayer(layer));
  put(streetLayer, features.has('streets') && !filter && z >= 13.5);
  const weight = z < 15 ? 2 : z < 16.5 ? 4 : z < 18 ? 7 : 12;
  for (const s of streets.values()) if (s.layer.options.weight !== weight) s.layer.setStyle({ weight });
  for (const [id, dot] of dots) {
    const p = places.get(id), near = z >= [0, 13.5, 15, 16][p.r];
    put(dot, filter ? filter.has(id) : (features.has(groupOf[p.k]) && near) || id === chosen);
    dot.setRadius(filter ? 9 : z < 15 ? 5 : z < 17 ? 7 : 9);
  }
  put(storyLayer, features.has('stories') && !filter);
  put(markLayer, features.has('stories') && !filter && z >= 15);
  put(findLayer, features.has('finds') && !filter);
  app.classList.toggle('far', z < 14);
  app.classList.toggle('near', z >= 16.5);
  for (const id of vectorsOn) vectorLayers[id]?.bringToBack();
  halo?.bringToFront?.();
}
map.on('zoomend', draw);
$$('#features input').forEach((box) =>
  box.addEventListener('change', () => {
    box.checked ? features.add(box.value) : features.delete(box.value);
    draw();
    writeHash();
  })
);

/* ---------- One street or place ---------- */
const card = $('#card'), browse = $('#browse'), body = $('#panel-body');
let selected = null, halo = null, browseTop = 0, streetWords = null;
const links = (list) => list.filter(Boolean).map(([href, text, first]) => `<a class="go${first ? ' first' : ''}" href="${esc(href)}">${esc(text)}</a>`).join('');
const sourceList = (keys) => keys.map((k) => (Array.isArray(k) ? k : data.sources[k])).filter(Boolean).map(([t, u]) => `<li>${u ? `<a href="${esc(u)}">${esc(t)}</a>` : esc(t)}</li>`).join('');
const YEARS = ['chapman-andre-1777', 'skeleton-1848', 'six-inch-1st', 'five-foot-1893', 'national-grid-early'];
const view3d = (x, z, n) => `../world/?at=${x},55,${z + 110},${x},8,${z}&name=${encodeURIComponent(n)}`;

// `it`: kind, name, words, go (links), sources, at, extra (HTML of our own making)
function show(it) {
  if (card.hidden) browseTop = body.scrollTop;
  halo?.remove();
  halo = null;
  selected = it;
  card.innerHTML = `<button type="button" class="back">Back to the list</button>
    <p class="label">${esc(it.kindName || it.kind)}</p><h1>${esc(it.name)}</h1>
    ${(it.words || []).filter(Boolean).map((t) => `<p>${esc(t)}</p>`).join('')}
    ${it.go ? `<p class="actions">${links(it.go)}</p>` : ''}${it.extra || ''}
    ${it.at ? `<h2>The same spot on other maps</h2><div class="others">${YEARS.map((id) => `<button type="button" data-year="${id}">${esc(byId[id].label)}</button>`).join('')}</div>` : ''}
    ${it.sources?.length ? `<h2>Sources</h2><ul class="src">${sourceList(it.sources)}</ul>` : ''}`;
  card.hidden = false;
  browse.hidden = true;
  body.scrollTop = 0;
  openPanel(true);
  if (it.at) {
    halo = it.lines
      ? L.polyline(it.lines, { renderer: pen, color: '#a8462a', weight: 9, opacity: 0.75, interactive: false })
      : L.circleMarker(it.at, { renderer: pen, radius: 15, color: '#a8462a', weight: 5, fill: false, interactive: false });
    halo.addTo(map);
  }
  paintTimeline();
  draw();
  writeHash();
}
function closeCard(refocus) {
  if (card.hidden) return;
  selected = null;
  filter = null;
  halo?.remove();
  halo = null;
  card.hidden = true;
  browse.hidden = false;
  body.scrollTop = browseTop;
  draw();
  writeHash();
  if (refocus) $('[role=tab][aria-selected=true]').focus({ preventScroll: true });
}
card.addEventListener('click', (e) => {
  if (e.target.closest('.back')) closeCard(true);
  const year = e.target.closest('[data-year]')?.dataset.year;
  if (year) only(year);
  const to = e.target.closest('[data-go]')?.dataset.go;
  if (to) choose('place', to);
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#found').hidden) closeCard(true);
});

// Bring a spot into the part of the map that the list does not cover.
function bring(at, zoom) {
  const z = Math.max(map.getZoom(), zoom);
  const lift = phone.matches && !panel.classList.contains('is-collapsed') ? panel.offsetHeight / 2 : 0;
  const centre = map.unproject(map.project(at, z).add([0, lift]), z);
  if (!settled || calm) map.setView(centre, z, { animate: false });
  else map.flyTo(centre, z, { duration: 0.9 });
}
// The whole of a street, as near as it will go.
function frame(points) {
  const under = phone.matches && !panel.classList.contains('is-collapsed') ? panel.offsetHeight : 0, gap = phone.matches ? 24 : 70;
  map.flyToBounds(L.latLngBounds(points), { maxZoom: 17, paddingTopLeft: [gap, gap], paddingBottomRight: [gap, gap + under], animate: settled && !calm, duration: 0.9 });
}
// `here`: it was chosen on the map, so the map stays where it is unless the list covers the spot
async function choose(kind, id, here) {
  if (kind !== 'source') filter = null;
  if (kind === 'street') {
    const s = streets.get(id);
    if (!s) return false;
    const line = s.lines.reduce((a, b) => (b.length > a.length ? b : a)), at = L.latLng(line[line.length >> 1]);
    const base = { kind, id, kindName: s.p === 'West Ham' ? 'Street in West Ham' : `Street in ${s.p}, West Ham`, name: s.n, at, lines: s.lines };
    show({ ...base, go: [[`../streets/${id}.html`, 'Read about this street', true]] });
    if (!here || phone.matches) frame(s.lines.flat());
    streetWords ??= get('../world/streets.json').then((all) => new Map(all.map((c) => [c.more, c])));
    const c = (await streetWords.catch(() => null))?.get(id);
    if (!c || selected?.id !== id) return true;
    const own = data.streets[c.name], x = c.at[0], z = c.at[2];
    show({ ...base, words: [...(own?.t || []), ...c.words], sources: [...(own?.s || []), ...c.sources],
      go: [[`../streets/${id}.html`, 'Read about this street', true], [view3d(x, z, s.n), 'See it in 3D']] }); // prettier-ignore
    return true;
  }
  if (kind === 'place') {
    const p = places.get(id);
    if (!p) return false;
    show({ kind, id, kindName: KIND[p.k], name: p.n, words: p.t, sources: p.s, at: L.latLng(p.ll), go: [[view3d(...p.at, p.n), 'See it in 3D', true]] });
    if (!here || phone.matches) bring(p.ll, 17);
    return true;
  }
  if (kind === 'story') {
    const s = data.stories.find((x) => x.id === id);
    if (!s) return false;
    show({ kind, id, kindName: s.g === 'Introductions' ? 'Introduction' : 'Deep dive', name: s.n, words: [s.t], at: s.ll && L.latLng(s.ll),
      go: [[`../read/${id}.html`, 'Read the story', true], [`../world/?goods=${id}`, 'Follow it in 3D']] }); // prettier-ignore
    if (s.ll) bring(s.ll, 16);
    return true;
  }
  if (kind === 'mark') {
    const [story, i] = id.split('.'), s = data.stories.find((x) => x.id === story), m = s?.marks[i];
    if (!m) return false;
    show({ kind, id, kindName: 'In a story', name: m.n, words: [`This spot is in the story “${s.n}”`], at: L.latLng(m.ll),
      extra: `<ul class="tales">${m.stops.map(([stop, title]) => `<li><strong>${esc(title)}</strong><span class="links"><a href="../read/${story}.html#${stop}">Read this part</a><a href="../world/?goods=${story}&amp;stop=${stop}">See it in 3D</a></span></li>`).join('')}</ul>` }); // prettier-ignore
    if (!here || phone.matches) bring(m.ll, 17);
    return true;
  }
  if (kind === 'find') {
    const f = data.finds.find((x) => x.id === id);
    if (!f) return false;
    show({ kind, id, kindName: `Seen from 1810: the year ${f.y}`, name: f.n, words: [f.t], sources: [[f.s, null]], at: L.latLng(f.ll), go: [[`../1810/?view=${id}`, 'See it in the West Ham of 1810', true]] });
    bring(f.ll, 15.5);
    return true;
  }
  if (kind === 'source') {
    const src = data.sources[id];
    if (!src) return false;
    const those = data.places.filter((p) => p.s.includes(id) && !/\.\d+$/.test(p.id)).sort((a, b) => a.n.localeCompare(b.n));
    if (!those.length) return false;
    filter = new Set(those.map((p) => p.id));
    show({ kind, id, kindName: 'Source', name: `${those.length} place${those.length > 1 ? 's' : ''} from one source`, words: [src[0]], go: src[1] ? [[src[1], 'Open the source', true]] : null,
      extra: `<h2>Places</h2><ul class="src links-list">${those.map((p) => `<li><button type="button" class="where" style="margin:0" data-go="${esc(p.id)}">${esc(p.n)}</button></li>`).join('')}</ul>` }); // prettier-ignore
    frame(those.map((p) => p.ll));
    return true;
  }
  return false;
}
$('#sources').addEventListener('click', (e) => {
  const b = e.target.closest('[data-source]');
  if (b) choose('source', b.dataset.source);
});

/* ---------- Search ---------- */
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\brd\b/g, 'road').replace(/ st$/, ' street');
const index = [
  ...streetLines.map((s) => ({ kind: 'street', id: s.id, n: s.n, sub: s.p, find: plain(s.n + ' ' + s.p) })),
  ...data.places.filter((p) => !/\.\d+$/.test(p.id)).map((p) => ({ kind: 'place', id: p.id, n: p.n, sub: { works: 'Works', place: 'Place', water: 'Water' }[p.k], find: plain(p.n) })),
  ...data.stories.map((s) => ({ kind: 'story', id: s.id, n: s.n, sub: 'Story', find: plain(s.n + ' ' + s.t) })),
  ...data.finds.map((f) => ({ kind: 'find', id: f.id, n: f.n, sub: f.y, find: plain(f.n + ' ' + f.y) })),
];
const q = $('#q'), found = $('#found'), none = $('#none');
let hits = [];
function search() {
  const words = plain(q.value).split(' ').filter(Boolean), all = words.join(' ');
  hits = !all ? [] : index.filter((x) => words.every((w) => x.find.split(' ').some((t) => t.startsWith(w))))
    .map((x) => [plain(x.n) === all ? 0 : x.find.startsWith(all) ? 1 : 2, x]).sort((a, b) => a[0] - b[0] || a[1].n.localeCompare(b[1].n)).slice(0, 14).map((x) => x[1]);
  found.innerHTML = hits.map((x) => `<li><button type="button">${esc(x.n)}<span>${esc(x.sub)}</span></button></li>`).join('');
  found.hidden = !hits.length;
  none.hidden = !all || hits.length > 0;
}
const pick = (x) => {
  q.value = '';
  search();
  q.blur();
  choose(x.kind, x.id);
  card.focus({ preventScroll: true });
};
q.addEventListener('input', search);
q.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && hits.length) pick(hits[0]);
  if (e.key === 'ArrowDown' && hits.length) (e.preventDefault(), $('button', found).focus());
  if (e.key === 'Escape') ((q.value = ''), search());
});
found.addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (li) pick(hits[[...found.children].indexOf(li)]);
});
found.addEventListener('keydown', (e) => {
  const to = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[e.key];
  if (to) (e.preventDefault(), ($('button', e.target.closest('li')[to] || document.createElement('li')) || q).focus());
  if (e.key === 'Escape') (e.stopPropagation(), (q.value = ''), search(), q.focus());
});

/* ---------- The list beside the map ---------- */
const tabs = $$('[role=tab]');
function openTab(tab, focus) {
  for (const t of tabs) {
    t.setAttribute('aria-selected', String(t === tab));
    t.tabIndex = t === tab ? 0 : -1;
    $('#' + t.getAttribute('aria-controls')).hidden = t !== tab;
  }
  if (focus) tab.focus();
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => openTab(t));
  t.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) openTab(tabs[(i + step + tabs.length) % tabs.length], true);
  });
});
for (const p of cfg.places) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = p.title;
  b.addEventListener('click', () => {
    openPanel(!phone.matches);
    bring(L.latLng(p.center), p.zoom);
    if (map.getZoom() > p.zoom) map.setZoom(p.zoom);
  });
  $('#places').append(b);
}
$('#stories').innerHTML = data.stories.map((s) => `<li><strong>${esc(s.n)}</strong><p class="small">${esc(s.t)}</p><span class="links"><a href="../read/${s.id}.html">Read it</a><a href="../world/?goods=${s.id}">Follow it in 3D</a>${s.ll ? `<button type="button" data-story="${s.id}">Find it on the map</button>` : ''}</span></li>`).join('');
$('#stories').addEventListener('click', (e) => {
  const id = e.target.closest('[data-story]')?.dataset.story;
  if (id) choose('story', id);
});
const grip = $('#grip');
function openPanel(open) {
  panel.classList.toggle('is-collapsed', !open);
  grip.setAttribute('aria-expanded', String(open));
  $('span', grip).textContent = open ? 'Close and see the map' : 'Maps, places and sources';
}
grip.addEventListener('click', () => openPanel(panel.classList.contains('is-collapsed')));
new ResizeObserver(() => app.style.setProperty('--sheet', phone.matches ? `${panel.offsetHeight}px` : '0px')).observe(panel);
new ResizeObserver(() => map.invalidateSize({ pan: false })).observe(map.getContainer());

/* ---------- Streets of today ---------- */
const modern = L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
  pane: 'base',
  maxZoom: 20,
  maxNativeZoom: 16,
  attribution: 'Streets of today: Esri, HERE, Garmin, OpenStreetMap contributors',
});
$('#modern').addEventListener('change', (e) => {
  e.target.checked ? modern.addTo(map) : map.removeLayer(modern);
  writeHash();
});

/* ---------- The address keeps the view, so that it can be shared ---------- */
// #zoom/lat/lon/on:<map[@strength],…> or cmp:<left>|<right>/v:<traced layers>/f:<what is shown>/at:<kind>:<id>/modern
function writeHash() {
  if (!settled) return;
  const c = map.getCenter();
  const parts = [map.getZoom().toFixed(1), c.lat.toFixed(5), c.lng.toFixed(5)];
  if (state.mode === 'compare') parts.push(`cmp:${state.cmpLeft}|${state.cmpRight}`);
  else parts.push(`on:${[...state.on].map((id) => (state.opacity[id] < 1 ? `${id}@${Math.round(state.opacity[id] * 100)}` : id)).join(',')}`);
  parts.push(`v:${[...vectorsOn].join(',')}`);
  if (DEFAULT.length !== features.size || !DEFAULT.every((f) => features.has(f))) parts.push(`f:${[...features].join(',')}`);
  if (selected?.id) parts.push(`at:${selected.kind}:${selected.id}`);
  if (map.hasLayer(modern)) parts.push('modern');
  history.replaceState(null, '', `${location.pathname}#${parts.join('/')}`);
}
function readHash() {
  const h = location.hash.slice(1).split('/'), out = { on: [], vectors: null, features: null, cmp: null, modern: false, view: null, at: null };
  if (h.length >= 3 && h.slice(0, 3).every((n) => n && Number.isFinite(Number(n)))) out.view = { zoom: Number(h[0]), center: [Number(h[1]), Number(h[2])] };
  for (const p of h.slice(3)) {
    const [key, rest] = [p.split(':')[0], p.slice(p.indexOf(':') + 1)], items = rest.split(',').filter(Boolean);
    if (key === 'on') out.on = items.map((s) => s.split('@')).map(([id, op]) => ({ id, op: op ? Number(op) / 100 : 1 }));
    else if (key === 'cmp') out.cmp = rest.replace('%7C', '|').split('|');
    else if (key === 'v') out.vectors = items;
    else if (key === 'f') out.features = items;
    else if (key === 'at') out.at = [rest.split(':')[0], rest.slice(rest.indexOf(':') + 1)];
    else if (p === 'modern') out.modern = true;
  }
  return out;
}

/* ---------- Start ---------- */
const init = readHash(), asked = new URLSearchParams(location.search);
for (const kind of ['street', 'place', 'story', 'find', 'source']) if (asked.get(kind)) init.at = [kind, asked.get(kind)];
openPanel(!phone.matches);
map.setView(init.view?.center || cfg.home.center, init.view?.zoom || (phone.matches ? 14.5 : cfg.home.zoom));
const startOn = init.on.filter((o) => byId[o.id]);
for (const o of startOn.length ? startOn : editions.filter((e) => e.default).map((e) => ({ id: e.id, op: 1 }))) {
  setOpacity(o.id, o.op);
  setOn(o.id, true, false);
}
if (init.features) {
  features.clear();
  init.features.forEach((f) => features.add(f));
  $$('#features input').forEach((box) => (box.checked = features.has(box.value)));
}
draw();
for (const id of init.vectors ?? cfg.vectors.filter((v) => v.default).map((v) => v.id)) if (cfg.vectors.some((v) => v.id === id)) toggleVector(id, true);
if (init.modern) {
  $('#modern').checked = true;
  modern.addTo(map);
}
if (init.cmp && byId[init.cmp[0]] && byId[init.cmp[1]]) {
  [state.cmpLeft, state.cmpRight] = init.cmp;
  setMode('compare');
}
paintTimeline();
$('.top nav').scrollLeft = 1e4; // on a phone the name of this page stands near the end
const shown = init.at && choose(...init.at, Boolean(init.view) && !phone.matches);
settled = true;
if (!(await shown)) writeHash();
map.on('moveend', writeHash);
window.mapsReview = { map, state, choose, features, streets, places };
