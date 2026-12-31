// The flood inside a story: the tide of one night comes in over the landscape while the reader reads, and then stands there.
// Fetched only at a stop that asks for it (goods.js). The flood's own panel (flood-panel.js) is for readers who explore.
// before, after: the hours round high water that are shown. clock: high water by the clock, where a source gives it.
const NIGHTS = {
  1875: { before: 0.53, after: 1.47, seconds: 120, clock: 2 + 12 / 60 },
  1897: { before: 1.7, after: 0.8, seconds: 60 },
  1904: { before: 1.7, after: 0.8, seconds: 60 },
  1928: { before: 1.7, after: 0.8, seconds: 60 },
};

export async function storyFlood({ engine, name, wanted }) {
  const layer = await engine.openTideFlood(`tide-flood-${name}`);
  if (!wanted()) return null;
  const { before, after, seconds, clock } = NIGHTS[name],
    { highWater } = layer.config,
    from = highWater - before,
    to = highWater + after,
    still = matchMedia('(prefers-reduced-motion: reduce)').matches,
    box = Object.assign(document.createElement('div'), { className: 'goods-works' }),
    time = Object.assign(document.createElement('p'), { className: 'goods-hour' }),
    button = Object.assign(document.createElement('button'), { type: 'button', className: 'goods-flood' });
  time.setAttribute('aria-live', 'off'); // it changes every second
  box.append(time, button);
  let timer = 0,
    waiting = 0,
    drawn = 0,
    hour = still ? to : from;
  function words() {
    button.textContent =
      timer || waiting ? 'Hold the water still' : hour >= to ? 'Watch the water come in again' : 'Let the water rise';
    const minutes = Math.round((hour - highWater) * 60);
    if (clock) {
      const now = Math.round(clock * 60) + minutes;
      time.textContent = `${Math.floor(now / 60)}.${String(now % 60).padStart(2, '0')} in the morning. One second here is one minute of that night.`;
    } else
      time.textContent =
        Math.abs(minutes) < 3
          ? 'High water'
          : `${Math.abs(minutes)} minutes ${minutes < 0 ? 'before' : 'after'} high water`;
  }
  function set(h) {
    hour = Math.min(to, h);
    layer.set(hour);
    engine.invalidate();
  }
  function hold() {
    cancelAnimationFrame(timer);
    clearTimeout(waiting);
    timer = waiting = 0;
    words();
  }
  function step(now) {
    // About ten new surfaces a second, as in the flood's own panel.
    if (now - drawn > 90) {
      set(hour + (Math.min(250, now - drawn) / 1000) * ((to - from) / seconds));
      drawn = now;
      words();
    }
    if (hour >= to) return hold();
    timer = requestAnimationFrame(step);
  }
  // The tide waits until the ground it runs over has arrived, or the reader would miss it.
  function play(patience = 80) {
    if (hour >= to) set(from);
    if (patience && engine.stream.stats().waiting) {
      waiting = setTimeout(() => play(patience - 1), 250);
      return words();
    }
    waiting = 0;
    drawn = performance.now();
    timer = requestAnimationFrame(step);
    words();
  }
  button.addEventListener('click', () => (timer || waiting ? hold() : play()));
  layer.show(true);
  set(hour);
  words();
  if (!still) waiting = setTimeout(play, 600); // the view has then begun to ask for its ground
  return {
    button: box,
    end() {
      hold();
      box.remove();
      layer.show(false);
      engine.invalidate();
    },
  };
}
