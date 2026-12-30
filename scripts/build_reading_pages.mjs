// The stories as plain pages, docs/read/<story>.html: all the words, pictures, figures and sources of docs/goods/<story>.json
// for readers without the 3D view, and for search engines. Run after changing a story:
//   node scripts/build_reading_pages.mjs           write the pages
//   node scripts/build_reading_pages.mjs --check   fail if a page is out of date
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

globalThis.matchMedia = () => ({ matches: false });
const { STARTS } = await import('../docs/world/starts.js');
const docs = new URL('../docs/', import.meta.url),
  SITE = 'https://jimclifford.ca/west-ham-and-the-river-lea/';
const read = (f) => JSON.parse(readFileSync(new URL(f, docs), 'utf8'));
const e = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const count = (n) => Math.round(n).toLocaleString('en-GB');

// Sentences that speak of the 3D view, its buttons or its maps, and what a page says instead. The build stops if a story no
// longer has one of them, so that the page is thought about again.
const ON_A_PAGE = {
  marsh: {
    'You are standing on one of Bazalgette’s great sewers. The Northern': 'The',
    ' Listen here to the whole passage.': ' You can listen to the whole passage below.',
    'The view is the same as before, about ninety years later.': 'It is now about ninety years later.',
    ' on the next map.': ' on the maps of the 1890s.',
    ' Leave this story, open Explore and press Flood.': ' Open the landscape, choose Explore and press Flood.',
  },
  resources: {
    ', so they are not on the map.': ', so they are not among the places listed here.',
    'Each card that follows visits a factory, a dock or a kitchen, and adds the places that supplied Britain to the map.':
      'Each part that follows visits a factory, a dock or a kitchen, and names the places that supplied Britain.',
    'unless the card says': 'unless the text says',
    'The dots have four colours, for fields and orchards, grassland, forests, and mines and deposits. ': '',
    'Stand here in 1900 and look ahead. Soon three': 'Stand beside the Victoria Dock in 1900 and look ahead. Soon three',
    'We have put all three mills into this landscape a few years early. The two on the dock are in front of you.':
      'We have put all three mills into our 3D landscape a few years early.',
    'The map puts Swedish': 'The list of places at the end puts Swedish',
    'at the Anglo-Continental works, in front of you, and': 'at the Anglo-Continental works, and',
    'any other mineral on this map.': 'any other mineral in this story.',
    'This map shows another West Ham': 'The list below shows another West Ham',
    ' Choose a place on the map, or from the list here, to see what came from it.': '',
    'A larger dot means that more of these goods, by value, were shipped from there in 1899. Small amounts, and goods with no figure, share the smallest dot. Some dots mark one region within a larger trading area. They show':
      'Some of these places are one region within a larger trading area. The list shows',
  },
  'imperial-sawmills': {
    'The deals are drawn at true size, in the right number. Their place in the yard is our choice.':
      'In our 3D landscape the deals are drawn at true size, in the right number. Their place in the yard is our choice.',
    'Press the button and you can ride down it too, in a film': 'You can ride down it too, in a film',
    ' Drag the picture to look around.': '',
    'The map shows places, not boundaries.': '',
    'The lines point the way each cargo came. Both are goods that a source places in this yard.': '',
  },
  howards: {
    'The map shows where Britain usually got some of the goods in it.': 'The table shows where Britain usually got some of the goods in it.',
    'The map gives one place for each thing': 'The table gives one place for each thing',
    'Press the marked years to see what was happening in each.': '',
  },
  knight: {
    'Press a bar to see where that year’s tallow came from.': 'The table under the chart shows where each year’s tallow came from.',
    'twelve years after the yard you are standing in.': 'twelve years after the yard in this story.',
  },
  labour: {},
  health: {},
};

const link = ({ citation, url, free }) =>
  `<li>${url ? `<a href="${e(url)}">${e(citation)}</a>` : e(citation)}${free ? ' <b>Free to read</b>' : ''}</li>`;
const paragraphs = (words) =>
  words
    .filter((w) => w.trim())
    .map((w) => `<p>${e(w.trim())}</p>`)
    .join('\n          ');
const table = ({ title, head, rows, note }) =>
  `<div class="sheet" tabindex="0" role="region" aria-label="${e(title)}"><table><caption>${e(title)}</caption>
            <thead><tr>${head.map((h) => `<th scope="col">${e(h)}</th>`).join('')}</tr></thead>
            <tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${e(c)}</td>` : `<th scope="row">${e(c)}</th>`)).join('')}</tr>`).join('\n            ')}</tbody></table>${note ? `<p class="source">${e(note)}</p>` : ''}</div>`;

// Width and height from the file itself, so that the page does not jump as its pictures arrive.
function size(file) {
  const b = readFileSync(new URL(file, docs));
  assert.equal(b.toString('latin1', 8, 12), 'WEBP', file);
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  const n = b.readUInt32LE(21);
  return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1];
}
function figure(id, { file, caption, credit, alt, video }) {
  const [w, h] = size(`goods/${id}/${file}`);
  return `<figure><img src="../goods/${id}/${file}" width="${w}" height="${h}" loading="lazy" alt="${e(alt)}" /><figcaption>${e(caption)} <span class="source">${e(credit)}.</span>${
    video ? ` <a href="https://www.youtube.com/watch?v=${video.id}">Watch the film: ${e(video.title)}</a>.` : ''
  }</figcaption></figure>`;
}

// Bars of a yearly trade, by place of origin, with the figures in a table below: the same rows as the landscape's chart.
function chart(story, { from, to, title }) {
  const { series, origins, marked_years: marks } = story.chart,
    data = read(`goods/${series}`),
    rows = data.rows.filter((r) => r.year >= from && r.year <= to),
    names = Object.keys(origins).filter((o) => rows.some((r) => r.by_origin[o] > 0)),
    parts = (r) => {
      const named = names.map((n) => [n, r.by_origin[n]]);
      return [...named, ['Elsewhere', Math.max(0, r.total - named.reduce((s, [, n]) => s + (n || 0), 0))]];
    },
    highest = Math.max(...rows.map((r) => r.total)),
    power = 10 ** Math.floor(Math.log10(highest / 5)),
    rise = [1, 2, 5, 10].map((n) => n * power).find((n) => highest / n <= 7),
    most = Math.ceil(highest / rise) * rise,
    // Room for the longest figure at the size it has on a phone.
    [W, H, left, top, bottom] = [720, 330, count(most).length * 11.5 + 14, 14, 30],
    first = rows[0].year,
    slot = (W - left) / (rows.at(-1).year - first + 1),
    wide = Math.min(24, Math.max(2, slot - (slot > 6 ? 2 : 0.6))),
    px = (n) => (n / most) * (H - top - bottom),
    base = H - bottom,
    r1 = (n) => +n.toFixed(1),
    colour = (n) => origins[n] || '#8d9893';
  let s = '';
  for (let n = 0; n <= most; n += rise)
    s += `<line x1="${left}" x2="${W}" y1="${r1(base - px(n))}" y2="${r1(base - px(n))}"/><text x="${left - 8}" y="${r1(base - px(n) + 5)}" text-anchor="end">${count(n)}</text>`;
  for (const r of rows) {
    let y = base;
    for (const [name, n] of parts(r)) {
      const h = px(n || 0);
      if (h < 0.4) continue;
      y -= h;
      const gap = slot > 6 && h > 3 ? 1 : 0;
      s += `<rect x="${r1(left + (r.year - first) * slot + (slot - wide) / 2)}" y="${r1(y + gap)}" width="${r1(wide)}" height="${r1(h - gap)}" fill="${colour(name)}"/>`;
    }
  }
  const step = [1, 2, 5, 10, 20, 50].find((n) => n * slot > 52);
  for (let year = Math.ceil(first / step) * step; year <= rows.at(-1).year; year += step)
    s += `<text${(year / step) % 2 ? ' class="alt"' : ''} x="${r1(Math.min(left + (year - first + 0.5) * slot, W - 19))}" y="${H - 6}" text-anchor="middle">${year}</text>`;
  const told = marks.filter((m) => m.year >= from && m.year <= to);
  return `<figure class="yearly"><p class="title">${e(title)}, in ${e(data.measure)}</p>
          <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${e(`Chart: ${title}. The figures are in the table below.`)}">${s}</svg>
          <ul class="key">${[...names, 'Elsewhere'].map((n) => `<li><i style="background:${colour(n)}"></i>${e(n)}</li>`).join('')}</ul>
          <figcaption class="source">${e(data.source)}.</figcaption></figure>
          <details><summary>What happened in some of these years</summary>
          ${told.map((m) => `<p><b>${m.year}. ${e(m.title)}.</b> ${e(m.text)}${m.note ? ` ${e(m.note)}` : ''}</p>`).join('\n          ')}</details>
          <details><summary>The figures</summary>${table({
            title: `${title}, in ${data.measure}`,
            head: ['Year', 'All', ...names, 'Elsewhere'],
            rows: rows.map((r) => [r.year, count(r.total), ...parts(r).map(([, n]) => (n === undefined ? '\u2013' : count(n)))]),
          })}</details>`;
}

const TITLES = Object.fromEntries(STARTS.map((s) => [s.id, s.title]));
const page = ({ title, name, description, path, picture, body, extra = '' }) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${e(name)} · West Ham and the River Lea</title>
    <meta name="description" content="${e(description)}" />
    <link rel="canonical" href="${SITE}read/${path}" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${SITE}read/${path}" />
    <meta property="og:title" content="${e(title)}" />
    <meta property="og:description" content="${e(description)}" />
    <meta property="og:image" content="${SITE}${picture}" />
    <meta name="twitter:card" content="summary_large_image" />${extra}
    <link rel="stylesheet" href="../home/site.css" />
    <link rel="stylesheet" href="read.css" />
    <script src="../home/mode.js"></script>
  </head>
  <body>
    <header class="top wrap">
      <a class="me" href="../">West Ham and the River Lea</a>
      <nav aria-label="Site"><a href="./">All the stories</a><a href="../world/">The landscape</a><a href="../streets/">Find a street</a><a href="../about.html">How do we know?</a><a href="../project.html">About</a></nav>
      <button type="button" class="mode" hidden>Dark mode</button>
    </header>
${body}
    <footer class="foot wrap"><div>
      <p>A public history project by <a href="https://jimclifford.ca/">Jim Clifford</a>, Department of History, University of Saskatchewan, based on his book <cite>West Ham and the River Lea</cite> (UBC Press, 2017) and his research on global commodities.</p>
      <p>This text was drafted with artificial intelligence. <a href="../project.html">Read how the work was done and checked</a>.</p>
    </div></footer>
  </body>
</html>
`;

const out = {};
const told = STARTS.filter((s) => s.href.includes('?goods='));
for (const start of told) {
  const { id } = start,
    story = read(`goods/${id}.json`),
    swaps = Object.entries(ON_A_PAGE[id]),
    used = new Set(),
    say = (words) =>
      words.map((w) => {
        for (const [a, b] of swaps) if (w.includes(a)) used.add(a), (w = w.replace(a, b));
        return w;
      }),
    kind = story.overview ? 'Introduction' : 'Deep dive',
    see = (stop) => `../world/?goods=${id}&amp;stop=${stop.id}`,
    chapters = [];
  for (const s of story.stops) {
    if (chapters.at(-1)?.name !== s.chapter) chapters.push({ name: s.chapter, stops: [] });
    chapters.at(-1).stops.push(s);
  }
  const tell = (s) => {
    const text = say(s.text),
      more = say(s.more).filter((w) => w.trim()),
      { compare: c } = s,
      parts = [`<h3>${e(s.title)}</h3>`];
    if (s.plate) parts.push(figure(id, s.plate));
    parts.push(paragraphs(text));
    if (c)
      parts.push(
        table({
          title: c.title,
          head: ['', c.unit[0].toUpperCase() + c.unit.slice(1)],
          rows: c.rows.map((r) => [r.label, `${r.about ? 'about ' : ''}${count(r.value)}${r.to ? ` to ${count(r.to)}` : ''}`]),
          note: c.note,
        })
      );
    if (s.table) parts.push(table(s.table));
    if (s.chart) parts.push(chart(story, s.chart));
    if (s.map?.places)
      parts.push(table({ title: 'Where Britain usually got them', head: ['Goods', 'Place'], rows: s.map.places.map((m) => [m.goods, story.places[m.place].name]) }));
    if (s.map?.all) {
      const all = new Map();
      for (const t of story.stops)
        for (const w of t.where?.places || []) all.set(w.place, [...(all.get(w.place) || []), `<a href="#${t.id}">${e(w.goods)}</a>`]);
      parts.push(`<ul class="places">${[...all].map(([p, goods]) => `<li><b>${e(story.places[p].name)}</b>: ${goods.join(', ')}</li>`).join('\n            ')}</ul>`);
    }
    if (s.where) parts.push(`<p class="source where">${e(s.where.caption)}${/[.?!]$/.test(s.where.caption) ? '' : '.'}</p>`);
    if (s.audio)
      parts.push(
        `<p><b>${e(s.audio.label)}</b></p><audio controls preload="none" src="../goods/${s.audio.file}" aria-label="${e(s.audio.label)}"></audio>`,
        `<details><summary>Read the recording</summary>${paragraphs(s.audio.transcript)}</details>`
      );
    if (s.picture) parts.push(figure(id, s.picture));
    if (more.length) parts.push(`<div class="more">${paragraphs(more)}</div>`);
    if (s.reading)
      parts.push(...s.reading.map(({ title, items }) => `<h4>${e(title)}</h4><ul class="works">${items.map(link).join('\n            ')}</ul>`));
    const ways = [
      ...(s.doors || []).map((d) => `<a href="${d.story}.html#${d.stop}">${e(d.label)}</a>`),
      ...(s.walk ? [`<a href="${e(new URL(s.walk.url, 'https://x/a/b/').href.replace('https://x/a/', '../'))}">${e(s.walk.label)}</a>`] : []),
      ...(s.reading ? [] : [`<a href="${see(s)}">See this place in 3D</a>`]),
    ];
    if (ways.length) parts.push(`<p class="ways">${ways.join(' ')}</p>`);
    if (s.sources.length)
      parts.push(
        `<details><summary>How do we know?</summary>${s.scope.map((x) => `<p><b>${e(story.scopes[x][0])}:</b> ${e(story.scopes[x][1])}</p>`).join('')}<ul class="works">${s.sources.map((x) => link(story.sources[x])).join('\n            ')}</ul></details>`
      );
    return `        <section class="part" id="${s.id}">\n          ${parts.join('\n          ')}\n        </section>`;
  };
  const slug = (n) => `chapter-${n + 1}`;
  const told_ = chapters.map((c, n) => `        <h2 id="${slug(n)}">${e(c.name)}</h2>\n${c.stops.map(tell).join('\n')}`).join('\n');
  for (const [a] of swaps) assert(used.has(a), `${id} no longer says: ${a}`);
  const others = told.filter((s) => s.id !== id);
  const name = `${start.title}${/West Ham|marsh/.test(start.title) ? '' : ` ${story.name}`}`;
  out[`${id}.html`] = page({
    title: start.title,
    name,
    description: start.text,
    path: `${id}.html`,
    picture: start.picture,
    extra: `\n    <script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: start.title,
      description: start.text,
      image: SITE + start.picture,
      author: { '@type': 'Person', name: 'Jim Clifford', url: 'https://jimclifford.ca/' },
      isPartOf: { '@type': 'WebSite', name: 'West Ham and the River Lea', url: SITE },
    }).replace(/</g, '\\u003c')}</script>`,
    body: `    <main class="wrap">
      <article class="tale">
        <p class="label">${kind} · ${e(story.name)}</p>
        <h1>${e(start.title)}</h1>
        <p class="lead">${e(start.text)}</p>
        <p class="ways"><a class="go" href="../${start.href}">Open this story in the 3D landscape</a></p>
        <nav class="contents" aria-label="Contents"><h2>In this story</h2>
          <ol>${chapters.map((c, n) => `<li><a href="#${slug(n)}">${e(c.name)}</a></li>`).join('')}</ol></nav>
${told_}
        <nav class="contents" aria-label="Other stories"><h2>Other stories</h2>
          <ul>${others.map((s) => `<li><a href="${s.id}.html">${e(s.title)}</a></li>`).join('')}</ul></nav>
      </article>
    </main>`,
  });
}
const card = (s) => {
  const [w, h] = size(s.picture);
  return `        <article><a href="${s.id}.html"><img src="../${s.picture}" width="${w}" height="${h}" loading="lazy" alt="" /><h3>${e(s.title)}</h3></a><p>${e(s.text)}</p></article>`;
};
out['index.html'] = page({
  title: 'The stories, as pages to read',
  name: 'The stories, as pages to read',
  description: 'Seven histories of West Ham and the places that supplied it, as plain pages of words, pictures, figures and sources.',
  path: '',
  picture: 'home/share.jpg',
  body: `    <main class="wrap">
      <p class="label">West Ham and the River Lea</p>
      <h1>The stories, as pages to read</h1>
      <p class="lead">These are the same stories as in the 3D landscape, with all their words, pictures, figures and sources. They work on any device, and you can print them.</p>
${['Introductions', 'Deep dives'].map((g) => `      <h2>${g}</h2>\n      <div class="shelf">\n${told.filter((s) => s.group === g).map(card).join('\n')}\n      </div>`).join('\n')}
    </main>`,
});

// Every way from one page to another leads to something.
for (const [file, html] of Object.entries(out)) {
  assert(!/\u2014|undefined|NaN|\[object/.test(html.replace(/<script[^]*?<\/script>/g, '')), file);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, `${file}: an id is used twice`);
  for (const [, to] of html.matchAll(/(?:href|src)="(?!https?:)([^"]*)"/g)) {
    const [path, hash] = to.split('#'),
      target = path.split('?')[0];
    if (hash) assert((target ? out[target] : html).includes(` id="${hash}"`), `${file}: ${to}`);
    if (target && !(target in out) && target !== './') assert(existsSync(new URL(`read/${target}`, docs)), `${file}: ${to}`);
  }
}
let stale = 0;
for (const [file, html] of Object.entries(out)) {
  const at = new URL(`read/${file}`, docs);
  if (process.argv.includes('--check')) {
    if (!existsSync(at) || readFileSync(at, 'utf8') !== html) stale++, console.log(`out of date: read/${file}`);
  } else writeFileSync(at, html);
}
console.log(`Reading pages: ${told.length} stories${stale ? `, ${stale} out of date` : ''}`);
if (stale) process.exit(1);
