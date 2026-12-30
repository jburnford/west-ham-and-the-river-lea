// A visual cycle in the model's local datum, not a historical tide prediction.
export function tideLevel(phase, low, high) {
  return low + ((high - low) * (1 - Math.cos(phase * Math.PI * 2))) / 2;
}

export function tideControls({ config, apply, render }) {
  const slider = document.querySelector('#tide-level');
  const button = document.querySelector('#tide-play');
  const output = document.querySelector('#tide-state');
  let phase = 0,
    playing = false,
    frame = 0,
    last = null,
    drifting = false,
    painted = null;
  const snapshot = () => ({
    phase,
    playing,
    level: tideLevel(phase, config.low, config.high),
    low: config.low,
    high: config.high,
    cycleSeconds: config.cycleSeconds,
    retainedLevel: config.low,
    ditchLevel: config.low,
  });
  function paint() {
    const state = snapshot(),
      fraction = (state.level - config.low) / (config.high - config.low);
    slider.value = String(Math.round(fraction * 100));
    const label =
      fraction < 0.005
        ? 'Low water'
        : fraction > 0.995
          ? 'High water'
          : `${playing || drifting ? (phase < 0.5 ? 'Rising' : 'Falling') : 'Water level'} · ${Math.round(fraction * 100)}%`;
    output.textContent = label;
    slider.setAttribute('aria-valuetext', label);
    button.textContent = playing ? 'Pause tide' : 'Play tide';
    button.setAttribute('aria-pressed', String(playing));
    painted = state.level;
    apply(state);
  }
  function tick(now) {
    if (!playing) return;
    if (document.hidden) {
      last = null;
      frame = requestAnimationFrame(tick);
      return;
    }
    if (last === null) last = now;
    // Keep the expensive panorama/reflection renders to at most 12 per second.
    if (now - last >= 1000 / 12) {
      phase = (phase + (now - last) / (config.cycleSeconds * 1000)) % 1;
      last = now;
      paint();
      render();
    }
    frame = requestAnimationFrame(tick);
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(frame);
    last = null;
    paint();
  }
  slider.addEventListener('input', () => {
    const fraction = Number(slider.value) / 100;
    drifting = false;
    pause();
    phase = Math.acos(1 - 2 * fraction) / (2 * Math.PI);
    paint();
    render();
  });
  button.addEventListener('click', () => {
    if (playing) pause();
    else {
      playing = true;
      last = null;
      paint();
      frame = requestAnimationFrame(tick);
    }
    render();
  });
  document.addEventListener('visibilitychange', () => {
    last = null;
  });
  slider.disabled = button.disabled = false;
  paint();
  // Follows something else, such as a recording: 0 is low water, 1 high.
  const set = (fraction) => {
    drifting = false;
    if (playing) pause();
    phase = Math.acos(1 - 2 * Math.max(0, Math.min(1, fraction))) / (2 * Math.PI);
    paint();
    render();
  };
  // Carries the tide on by a part of its cycle. Says whether the water has moved enough to be worth drawing.
  const drift = (part) => {
    if (playing) return false;
    drifting = true;
    phase = (phase + part) % 1;
    if (Math.abs(tideLevel(phase, config.low, config.high) - painted) < 0.012) return false;
    paint();
    return true;
  };
  return { snapshot, pause, set, drift };
}
