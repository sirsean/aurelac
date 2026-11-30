import { button, escape as e } from './dom.js';
import {
  createLift, lampBeams, liftPocket, LIFT_HEIGHT, LIFT_LIMIT, LIFT_TICK, LIFT_WIDTH, LIFT_WINDOW, stepLift,
} from './lift.js';

export function liftView(attempt, practice, verdict) {
  const title = practice ? 'Rehearse the lift' : 'Under the tally lamp';
  return `<header class="career-heading"><div><p class="eyebrow">${practice ? 'Rehearsal' : 'Tally room'} · Security ${attempt.security} / 5</p>
    <h1>${title}</h1></div></header>
    ${verdict ? `<section class="career-card lift-rehearsal-result"><h2>${verdict === 'lifted' ? 'Clean lift' : 'The tally keeper saw it'}</h2>
      <p>${verdict === 'lifted' ? 'You reached the coat pocket before anyone noticed.' : 'Wait below each lamp, then move with the shadow as it crosses the desk.'}</p>
      <div class="career-actions">${button('Rehearse again', 'lift-again', { primary: true })}${button('Back to tally', 'exit-lift')}</div></section>`
      : `<section class="lift-room">
      <div class="lift-readout"><label>Attention <meter data-lift-meter min="0" max="100" low="40" high="77" optimum="0" value="0">0</meter></label>
        <output data-lift-clock aria-label="Seconds remaining">18 s</output></div>
      <div class="lift-table" aria-label="Tally lamp game" data-lift-table tabindex="0" aria-describedby="lift-instructions">
        <span class="lift-pocket">Coat pocket</span><span class="lift-tray">Counted pearls</span>
        ${[0, 1].map(() => '<div class="lift-beam" aria-hidden="true"><i></i><i></i></div>').join('')}
        <div class="lift-piece" aria-hidden="true" style="--pearl-size:${attempt.radius * 2.9 / LIFT_WIDTH * 100}%"><canvas width="112" height="104" data-pearl="${e(attempt.pearl)}"></canvas></div>
      </div>
      <p id="lift-instructions">Drag the pearl to your coat pocket through the moving shadows. You can let go to wait. Arrow keys also move the pearl.</p>
      ${button(practice ? 'Back to tally' : 'Drop the attempt', 'exit-lift')}</section>`}`;
}

export function mountLift(root, attempt, feedback, onFinish) {
  const table = root.querySelector('[data-lift-table]');
  const piece = table.querySelector('.lift-piece');
  const meter = root.querySelector('[data-lift-meter]');
  const clock = root.querySelector('[data-lift-clock]');
  const beams = [...table.querySelectorAll('.lift-beam')];
  const controller = new AbortController();
  const { signal } = controller;
  const game = createLift(attempt);
  const keys = new Set();
  const directions = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  const trace = [];
  let target = null;
  let recorded = null;
  let pointer = null;
  let last = performance.now();
  let elapsed = 0;
  let running = false;
  let frame;
  let verdictTimer;
  let wasLit = false;
  let offset = { x: 0, y: 0 };

  function pickPoint(event) {
    const box = table.getBoundingClientRect();
    return {
      x: Math.round((event.clientX - box.left) * LIFT_WIDTH / box.width),
      y: Math.round((event.clientY - box.top) * LIFT_HEIGHT / box.height),
    };
  }

  function draw() {
    table.style.setProperty('--pearl-x', `${game.x / LIFT_WIDTH * 100}%`);
    table.style.setProperty('--pearl-y', `${game.y / LIFT_HEIGHT * 100}%`);
    table.toggleAttribute('data-lit', game.lit);
    table.toggleAttribute('data-grabbed', pointer !== null);
    table.toggleAttribute('data-suspicious', game.alert >= 65);
    for (const [index, { y, half, gap, x }] of lampBeams(game).entries()) {
      const beam = beams[index];
      beam.style.top = `${(y - half) / LIFT_HEIGHT * 100}%`;
      beam.style.height = `${half * 2 / LIFT_HEIGHT * 100}%`;
      beam.style.setProperty('--left-light', `${(x - gap) / LIFT_WIDTH * 100}%`);
      beam.style.setProperty('--right-light', `${(LIFT_WIDTH - x - gap) / LIFT_WIDTH * 100}%`);
    }
    meter.value = game.alert;
    const seconds = `${Math.ceil((LIFT_LIMIT - game.tick) * LIFT_TICK / 1000)} s`;
    if (clock.textContent !== seconds) clock.textContent = seconds;
  }

  function finish() {
    stop();
    table.dataset.liftOutcome = game.outcome;
    feedback.play(game.outcome === 'lifted' ? 'lift-clear' : 'lift-caught');
    verdictTimer = setTimeout(() => onFinish(game.outcome, trace, game.tick), 420);
  }

  function advance(time) {
    if (attempt.started !== undefined && Date.now() - attempt.started > LIFT_WINDOW) {
      game.outcome = 'caught';
      finish();
      return;
    }
    if (running) elapsed += Math.min(time - last, 100);
    last = time;
    while (elapsed >= LIFT_TICK) {
      elapsed -= LIFT_TICK;
      let input = target;
      if (keys.size) {
        let x = game.x;
        let y = game.y;
        for (const key of keys) {
          x += directions[key][0] * 22;
          y += directions[key][1] * 22;
        }
        input = {
          x: Math.min(LIFT_WIDTH, Math.max(0, Math.round(x))),
          y: Math.min(LIFT_HEIGHT, Math.max(0, Math.round(y))),
        };
      }
      if (input?.x !== recorded?.x || input?.y !== recorded?.y) {
        trace.push([game.tick + 1, input?.x ?? null, input?.y ?? null]);
        recorded = input;
      }
      stepLift(game, input);
      if (game.outcome) break;
    }
    draw();
    if (game.lit && !wasLit) feedback.play('lift-spot');
    wasLit = game.lit;
    if (game.outcome) finish();
    else frame = requestAnimationFrame(advance);
  }

  table.style.setProperty('--pocket-y', `${liftPocket.y / LIFT_HEIGHT * 100}%`);
  table.addEventListener('pointerdown', (event) => {
    if (pointer !== null || event.button !== 0) return;
    const point = pickPoint(event);
    if (Math.hypot(point.x - game.x, point.y - game.y) > game.radius + 22) return;
    event.preventDefault();
    table.focus({ preventScroll: true });
    feedback.activate();
    running = true;
    pointer = event.pointerId;
    offset = { x: game.x - point.x, y: game.y - point.y };
    piece.classList.add('lift-held');
    table.setPointerCapture(pointer);
  }, { signal });
  table.addEventListener('pointermove', (event) => {
    if (pointer !== event.pointerId) return;
    const point = pickPoint(event);
    target = {
      x: Math.min(LIFT_WIDTH, Math.max(0, Math.round(point.x + offset.x))),
      y: Math.min(LIFT_HEIGHT, Math.max(0, Math.round(point.y + offset.y))),
    };
  }, { signal });
  function release(event) {
    if (pointer !== event.pointerId) return;
    target = null;
    pointer = null;
    piece.classList.remove('lift-held');
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    table.addEventListener(name, release, { signal });
  }
  table.addEventListener('keydown', (event) => {
    if (!Object.hasOwn(directions, event.key)) return;
    event.preventDefault();
    feedback.activate();
    running = true;
    keys.add(event.key);
  }, { signal });
  table.addEventListener('keyup', (event) => keys.delete(event.key), { signal });
  table.addEventListener('blur', () => keys.clear(), { signal });

  function stop() {
    controller.abort();
    cancelAnimationFrame(frame);
    clearTimeout(verdictTimer);
  }

  draw();
  frame = requestAnimationFrame(advance);
  return stop;
}
