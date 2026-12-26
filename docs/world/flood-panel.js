// The flood's own panel: what happened, a way to play the tide in and out, and the places to watch it from.
const PLACES = [
  { name: 'Old Canning Town', position: [420, 26, 1730], target: [300, 1, 1560], fov: 60 },
  { name: 'Stratford back rivers', position: [-420, 60, 330], target: [-420, 2, -60], fov: 60 },
  { name: 'The whole marsh', position: [60, 420, 2350], target: [900, 0, 1350], fov: 60 },
];
const SECONDS = 45; // one play through, start to end

export function floodPanel({ layer, travel, render, close }) {
  const { hours, highWater } = layer.config,
    first = hours[0],
    last = hours.at(-1);
  const panel = document.createElement('section');
  panel.className = 'panel flood-panel';
  panel.setAttribute('aria-labelledby', 'flood-title');
  panel.innerHTML = `<button type="button" class="flood-close">Close</button>
    <h2 id="flood-title">The tide of 29 November 1897</h2>
    <p>A North Sea storm drove the afternoon tide up the Thames and over the river walls. In Old Canning Town the water
      reached the window ledges of some houses.</p>
    <button type="button" class="flood-play">Play</button>
    <label>Time <input type="range" min="0" max="1000" step="1" aria-describedby="flood-time" /></label>
    <output id="flood-time"></output>
    <div class="flood-places" role="group" aria-label="Places to watch from"></div>
    <details><summary>How sure is this?</summary>
      <p>The date, the cause and the depths in some streets come from newspapers of the time. Nobody recorded the exact edge
      of the water. It is worked out here from the shape of the ground and the height of the tide, so read it as a likely
      picture.</p>
      <p>Green does not always mean high ground. Parts of the London bank and of the marshes north of Stratford High Street lay
      lower than this tide. They stay dry here because their river walls are assumed to have held. No report has been found
      that says whether they did.</p></details>`;
  document.body.append(panel);
  const $ = (s) => panel.querySelector(s),
    slider = $('input'),
    play = $('.flood-play');
  let timer = 0,
    before = 0,
    hour = highWater - 1.5;
  function words(h) {
    const minutes = Math.round((h - highWater) * 12) * 5;
    if (!minutes) return 'High water';
    const a = Math.abs(minutes),
      text = [a >= 60 && `${Math.floor(a / 60)} h`, a % 60 && `${a % 60} min`].filter(Boolean).join(' ');
    return `${text} ${minutes < 0 ? 'before' : 'after'} high water`;
  }
  function set(h) {
    hour = Math.max(first, Math.min(last, h));
    layer.set(hour);
    slider.value = String(Math.round(((hour - first) / (last - first)) * 1000));
    slider.setAttribute('aria-valuetext', ($('#flood-time').value = words(hour)));
    render();
  }
  function stop() {
    cancelAnimationFrame(timer);
    timer = 0;
    play.textContent = 'Play';
  }
  function step(now) {
    // A dozen new water surfaces a second is smooth enough, and leaves a phone time to draw them.
    if (now - before > 80) {
      set(hour + (Math.min(200, now - before) / 1000) * ((last - first) / SECONDS));
      before = now;
    }
    if (hour >= last) return stop();
    timer = requestAnimationFrame(step);
  }
  play.addEventListener('click', () => {
    if (timer) return stop();
    if (hour >= last) hour = first;
    play.textContent = 'Pause';
    before = performance.now();
    timer = requestAnimationFrame(step);
  });
  slider.addEventListener('input', () => {
    stop();
    set(first + (Number(slider.value) / 1000) * (last - first));
  });
  $('.flood-close').addEventListener('click', close);
  for (const place of PLACES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = place.name;
    b.addEventListener('click', () => travel(place));
    $('.flood-places').append(b);
  }
  return {
    set,
    layer,
    show(open) {
      panel.hidden = !open;
      document.body.classList.toggle('is-flood-view', open);
      if (!open) stop();
      layer.show(open);
      if (open) set(hour);
      render();
    },
  };
}
