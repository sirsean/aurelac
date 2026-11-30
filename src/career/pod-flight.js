// Each waypoint describes the view at a different altitude on the same flight path.
// Reverse the path for liftoff, with a harder burn while leaving the clearing.
const path = [
  { at: 0, size: 0.52, moonY: 5, ground: 0, shake: 0.12 },
  { at: 0.26, size: 1.18, moonY: 3, ground: 0, shake: 0.34 },
  { at: 0.48, size: 2.65, moonY: 8, ground: 0.04, shake: 0.89 },
  { at: 0.69, size: 4.2, moonY: 12, ground: 1, shake: 0.62 },
  { at: 0.94, size: 4.6, moonY: 12, ground: 1, shake: 0.46 },
  { at: 1, size: 4.6, moonY: 12, ground: 1, shake: 0 },
];
const flights = {
  drop: {
    seconds: 12,
    signals: [
      [0, 'Freighter release confirmed. Stand by for entry.', 'pod-release'],
      [0.27, 'Coming through the upper air. Hold the straps.', 'pod-rattle'],
      [0.46, '', 'pod-rattle'],
      [0.64, 'Clearing ahead. Keep the filters sealed.', 'pod-rattle'],
      [0.78, '', 'pod-rattle'],
      [0.84, 'Brace for ground contact.'],
      [0.91, 'Down on the Green.', 'pod-impact'],
    ],
  },
  ascent: {
    seconds: 11,
    signals: [
      [0, 'Ground clamps free. Stand by for lift.', 'pod-release'],
      [0.09, 'Burn confirmed. Hold the case down.', 'pod-ignition'],
      [0.33, '', 'pod-rattle'],
      [0.48, 'Climbing out of the Green. Keep those straps on.', 'pod-rattle'],
      [0.68, 'Clear of the air. Central has us in the latch queue.'],
      [0.89, 'Latch captured. Stand by to file your freight.', 'pod-dock'],
    ],
  },
};

export function preloadPodFlight() {
  for (const name of ['cockpit', 'moon', 'landing']) new Image().src = `/art/pod-${name}.webp`;
}

export function mountPodFlight(figure, effects, settings, finish) {
  const ascent = figure.dataset.flight === 'ascent';
  const { seconds, signals } = flights[figure.dataset.flight];
  const status = figure.querySelector('[role="status"]');
  const audio = figure.querySelector('[data-pod-audio]');
  const guide = document.querySelector('#guide');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let alive = true;
  let frame;
  let cabin;
  let previous;
  let elapsed = 0;
  let signal = 0;
  let paused = false;

  function refreshAudio() {
    audio.hidden = !settings.sound || !globalThis.AudioContext || Boolean(cabin);
  }

  function startAudio() {
    effects.activate();
    cabin ??= effects.cabin();
    refreshAudio();
  }

  function draw(progress) {
    // Keep the clearing in view for the first beat as the ascent engine catches.
    const distance = ascent ? 1 - Math.max(0, (progress - 0.06) / 0.94) : progress;
    const end = path.findIndex(({ at }, index) => index > 0 && at >= distance);
    const low = path[end - 1];
    const high = path[end];
    const mix = (distance - low.at) / (high.at - low.at);
    const sample = (key) => low[key] + (high[key] - low[key]) * mix;
    const ground = sample('ground');
    const jolts = ascent ? 0.54 * Math.exp(-((progress - 0.14) ** 2) / 0.0035)
      : 0.78 * Math.exp(-((progress - 0.912) ** 2) / 0.00024);
    const shake = sample('shake') + jolts;
    const movement = reducedMotion.matches ? 0 : shake;
    const moonScale = reducedMotion.matches ? 0.84 : sample('size');
    const set = (key, value) => figure.style.setProperty(`--${key}`, value);
    set('moon-size', moonScale);
    set('moon-y', `${reducedMotion.matches ? 0 : sample('moonY')}%`);
    set('ground-opacity', ground);
    set('ground-scale', reducedMotion.matches ? 1.11 : 1.04 + 0.32 * distance);
    set('ground-y', `${reducedMotion.matches ? 0 : (1 - distance) * -9}%`);
    set('haze', 0.53 * Math.sin(Math.PI * ground));
    set('shake-x', `${movement * (Math.sin(elapsed * 37) * 3 + Math.sin(elapsed * 15) * 5)}px`);
    set('shake-y', `${movement * (Math.cos(elapsed * 30) * 4 + Math.sin(elapsed * 11) * 5)}px`);
    set('shake-roll', `${movement * (Math.sin(elapsed * 18) * 0.6 + Math.sin(elapsed * 6) * 0.5)}deg`);
    cabin?.load(shake);
  }

  function pauseIfObscured() {
    const obscured = document.hidden || guide?.open;
    if (obscured) {
      previous = undefined;
      if (!paused) cabin?.quiet();
    }
    paused = obscured;
    return obscured;
  }

  function tick(time) {
    if (pauseIfObscured()) {
      frame = requestAnimationFrame(tick);
      return;
    }
    elapsed += Math.min((time - (previous ?? time)) / 1000, 0.07);
    previous = time;
    const progress = Math.min(1, elapsed / seconds);
    while (signal < signals.length && progress >= signals[signal][0]) {
      const [, message, cue] = signals[signal++];
      if (message) status.textContent = message;
      if (cue) effects.play(cue);
    }
    draw(progress);
    if (progress < 1) frame = requestAnimationFrame(tick);
    else {
      cabin?.stop();
      cabin = null;
      audio.hidden = true;
      finish();
    }
  }

  draw(0);
  if (navigator.userActivation?.hasBeenActive) startAudio();
  else refreshAudio();
  audio.addEventListener('click', startAudio);
  document.addEventListener('visibilitychange', pauseIfObscured);
  Promise.allSettled([...figure.querySelectorAll('img')].map((img) => img.decode())).then(() => {
    if (alive) frame = requestAnimationFrame(tick);
  });
  return {
    refreshAudio() {
      if (elapsed >= seconds) return;
      if (!cabin && settings.sound && navigator.userActivation?.hasBeenActive) startAudio();
      else refreshAudio();
    },
    stop() {
      alive = false;
      cancelAnimationFrame(frame);
      cabin?.stop();
      audio.removeEventListener('click', startAudio);
      document.removeEventListener('visibilitychange', pauseIfObscured);
    },
  };
}
