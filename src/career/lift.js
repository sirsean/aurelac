import { clamp } from '../geometry.js';
import { crewRoll } from './contracts.js';

export const LIFT_TICK = 20;
export const LIFT_WIDTH = 400;
export const LIFT_HEIGHT = 460;
export const LIFT_LIMIT = 900;
export const LIFT_WINDOW = 45000;
export const liftTray = { x: 200, y: 406 };
export const liftPocket = { x: 200, y: 34 };
const lanes = [278, 151];

export function liftRadius(diameter) {
  return Number.isFinite(diameter) ? Math.round(clamp(diameter * 0.43, 7, 15)) : 10;
}

export function createLift({ seed, security, radius }) {
  return {
    seed, security, radius, tick: 0, ...liftTray, alert: 0, lit: false, outcome: null,
    phases: [crewRoll(seed + 1) * Math.PI * 2, crewRoll(seed + 2) * Math.PI * 2],
  };
}

export function lampBeams(game) {
  const { tick, phases, security } = game;
  return lanes.map((y, index) => ({
    y, half: 19 + security * 1.8,
    gap: 69 - security * 4.7,
    x: 200 + Math.sin(phases[index] + tick * (0.008 + 0.00145 * security + index * 0.0027)) * 108,
  }));
}

export function stepLift(game, target) {
  if (game.outcome) return;
  game.tick++;
  if (target) {
    const x = clamp(target.x, game.radius, LIFT_WIDTH - game.radius);
    const y = clamp(target.y, game.radius, LIFT_HEIGHT - game.radius);
    const dx = x - game.x;
    const dy = y - game.y;
    const distance = Math.hypot(dx, dy);
    const fraction = distance ? Math.min(1, 2.65 / distance) : 0;
    game.x += dx * fraction;
    game.y += dy * fraction;
  }
  game.lit = lampBeams(game).some((beam) => Math.abs(beam.y - game.y) <= beam.half + game.radius
    && Math.abs(beam.x - game.x) + game.radius > beam.gap);
  game.alert = clamp(game.alert + (game.lit ? 2.25 + game.security * 0.39 : -0.5), 0, 100);
  if (game.alert >= 100 || game.tick >= LIFT_LIMIT) game.outcome = 'caught';
  else if (Math.abs(game.x - liftPocket.x) <= 43 && Math.abs(game.y - liftPocket.y) <= 9) game.outcome = 'lifted';
}

export function replayLift(attempt, trace, ticks) {
  if (!Number.isInteger(ticks) || ticks < 1 || ticks > LIFT_LIMIT || !Array.isArray(trace) || trace.length > ticks) return null;
  let last = 0;
  for (const point of trace) {
    if (!Array.isArray(point) || point.length !== 3) return null;
    const [tick, x, y] = point;
    if (!Number.isInteger(tick) || tick <= last || tick > ticks) return null;
    const released = x === null && y === null;
    if (!released && (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > LIFT_WIDTH || y < 0 || y > LIFT_HEIGHT)) return null;
    last = tick;
  }
  const game = createLift(attempt);
  let index = 0;
  let target;
  while (!game.outcome && game.tick < ticks) {
    const point = trace[index];
    if (point?.[0] === game.tick + 1) {
      target = point[1] === null ? null : { x: point[1], y: point[2] };
      index++;
    }
    stepLift(game, target);
  }
  return game.outcome;
}
