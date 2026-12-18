import { NESTS } from './career/content.js';

// The tray uses a fixed local coordinate system, independent of screen size and DPR.
export const BOARD = { width: 400, height: 374 };

export const TUNING = {
  seamSegments: 64,
  bladeRadius: 12,
  nickRadius: 20,
  diffuserRadius: 40,
  diffuserEdgeTolerance: 5,
  diffuserFirstContact: 5,
  gripRadius: 46,
  pinRadius: 128,
  contactStep: 3,
  bladeTravel: 4,
  usefulOpening: 0.53,
  minimumWetness: 0.46,
  dryingTime: 10500,
  attachmentsPerSection: 4,
  peelAlignment: 0.72,
  peelThreshold: 18,
  peelPerAttachment: 8,
  peelRate: 0.28,
  elasticLimit: 74,
  wetRecovery: 13,
  tearInput: 120,
  dryTearInput: 29,
  wetYankInput: 57,
  wrongWayTearInput: 76,
};

export function point(x, y) {
  return { x, y };
}

export function mix(start, end, t) {
  return start + (end - start) * t;
}

export function between(a, b, t) {
  return point(mix(a.x, b.x, t), mix(a.y, b.y, t));
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(value, low = 0, high = 1) {
  return Math.min(high, Math.max(low, value));
}

export function seamPoint(t) {
  const left = between(point(86, 146), point(143, 123), t);
  const middle = between(point(143, 123), point(242, 211), t);
  const right = between(point(242, 211), point(319, 231), t);
  return between(between(left, middle, t), between(middle, right, t), t);
}

function seamSample(pointAt, t) {
  const before = pointAt(t - 0.001);
  const after = pointAt(t + 0.001);
  const length = distance(before, after);
  const normal = point((before.y - after.y) / length, (after.x - before.x) / length);
  return { ...pointAt(t), normal, t };
}

export function offset(sample, amount) {
  return point(sample.x + sample.normal.x * amount, sample.y + sample.normal.y * amount);
}

function sampleSeam(pointAt) {
  return Array.from({ length: TUNING.seamSegments + 1 },
    (_, index) => seamSample(pointAt, index / TUNING.seamSegments));
}

const right = point(0.94, 0.342);
const left = point(-0.94, 0.342);

function makeAttachments(pointAt, pieces, first, last) {
  const total = pieces.reduce((sum, { size }) => sum + size, 0);
  let start = 0;
  return pieces.flatMap(({ size, direction }) => {
    const end = start + size;
    const anchors = Array.from({ length: size }, (_, index) => {
      const sample = seamSample(pointAt, mix(first, last, (start + index) / (total - 1)));
      return { ...offset(sample, -6), seamT: sample.t, direction, end, size };
    });
    start = end;
    return anchors;
  });
}

export const SEAM = sampleSeam(seamPoint);
export const ATTACHMENTS = makeAttachments(seamPoint,
  [right, left, right].map((direction) => ({ size: TUNING.attachmentsPerSection, direction })), 0.65, 0.37);

const layouts = new WeakMap();
const originalLayout = { seam: SEAM, anchors: ATTACHMENTS };

// Preserve the curve and peel draws of saved work in progress.
function originalCrease(random, presentation) {
  const startX = mix(96, 102, random()) + (presentation === 'tight' ? 12 : presentation === 'broad' ? -4 : 0);
  const endX = mix(299, 304, random()) + (presentation === 'tight' ? -13 : presentation === 'broad' ? 4 : 0);
  const depth = presentation === 'buried' ? 9 : 0;
  const startY = mix(146, 214, random()) + depth;
  const endY = mix(158, 228, random()) + depth;
  const bow = (random() < 0.5 ? -1 : 1) * mix(17, 40, random()) * (presentation === 'tight' ? 1.25 : 1);
  const skew = mix(-12, 12, random());
  // Sweep smoothly from left to right so the lips stay traceable even when the curve reverses.
  return (t) => point(mix(startX, endX, t),
    mix(startY, endY, t) + 4 * t * (1 - t) * (bow + skew * (2 * t - 1)));
}

const creases = {
  arch: (t) => 4 * t * (1 - t),
  hook: (t) => Math.sin(Math.PI * t) * (1 - 1.45 * t) * 2,
  switchback: (t) => Math.sin(2 * Math.PI * t),
  scallop: (t) => 0.72 * Math.sin(3 * Math.PI * t),
};

function rolledCrease(random, presentation) {
  const angle = mix(-0.76, 0.76, random());
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const normal = point(-dy, dx);
  const span = mix(189, 202, random()) + (presentation === 'tight' ? -6 : presentation === 'broad' ? 14 : 0);
  const y = mix(175, 190, random()) + (presentation === 'buried' ? 8 : 0);
  const names = Object.keys(creases);
  const shape = names[Math.floor(random() * names.length)];
  const amplitude = (random() < 0.5 ? -1 : 1) * mix(20, shape === 'arch' ? 41 : 29, random());
  const reverse = random() < 0.5;
  const skew = mix(-0.22, 0.22, random());
  const pointAt = (t) => {
    const u = t + skew * t * (1 - t);
    const bend = amplitude * creases[shape](reverse ? 1 - u : u);
    const along = span * (t - 0.5);
    return point(200 + along * dx - bend * dy, y + along * dy + bend * dx);
  };
  return { shape, pointAt, normal };
}

function generateLayout({ layoutSeed, presentation, layoutVersion }) {
  const random = randomFrom(layoutSeed);
  const { shape, pointAt, normal } = layoutVersion === 2
    ? rolledCrease(random, presentation) : { pointAt: originalCrease(random, presentation) };
  const rolledCount = 2 + Math.floor(random() * 3);
  const count = NESTS[presentation]?.sections ?? rolledCount;
  const firstFacing = random() < 0.5 ? -1 : 1;
  const reverse = 1 + Math.floor(random() * (count - 1));
  const pieces = Array.from({ length: count }, (_, index) => {
    const facing = index === 0 ? firstFacing : index === reverse ? -firstFacing : random() < 0.5 ? -1 : 1;
    const angle = mix(-0.32, 0.62, random());
    return { size: 3 + Math.floor(random() * 3), direction: point(facing * Math.cos(angle), Math.sin(angle)) };
  });
  const seam = sampleSeam(pointAt);
  // As the lips part, stretch across the whole cut instead of offsetting
  // tight bends along their local normals (which would fold over each other).
  if (normal) for (const sample of seam) sample.across = normal;
  return {
    shape, seam,
    anchors: makeAttachments(pointAt, pieces, mix(0.63, 0.72, random()), mix(0.30, 0.40, random())),
  };
}

// Saved runs carry just the seed. Runs made before generated layouts keep the original geometry.
export function layoutFor(state) {
  if (state.layoutSeed === undefined) return originalLayout;
  if (!layouts.has(state)) layouts.set(state, generateLayout(state));
  return layouts.get(state);
}

export const LOBE_WIDTH = 102;

export function openings(cut) {
  const ranges = [];
  let start = -1;
  for (let index = 0; index <= cut.length; index++) {
    if (cut[index] && start < 0) start = index;
    if (!cut[index] && start >= 0) {
      const fraction = (index - start) / cut.length;
      ranges.push({ start, end: index, fraction, width: fraction * LOBE_WIDTH / TUNING.usefulOpening });
      start = -1;
    }
  }
  return ranges;
}

export function openingAt(cut, seamT) {
  const segment = seamT * cut.length;
  return openings(cut).find(({ start, end }) => start <= segment && segment <= end);
}

export function openingHalfWidth(range, index) {
  const progress = (index - range.start) / (range.end - range.start);
  const taper = Math.sin(progress * Math.PI) ** 0.72;
  return Math.min(range.width / 2, 75) * taper;
}

export function openingLip(seam, range, index, side) {
  const sample = seam[index];
  const width = openingHalfWidth(range, index);
  if (!sample.across) return offset(sample, side * width);
  const spine = between(seam[0], seam.at(-1), sample.t);
  const center = between(sample, spine, Math.min(0.82, width / 70));
  return offset({ ...center, normal: sample.across }, side * width);
}

export function closestSeam(seam, location) {
  let best;
  for (let index = 0; index < seam.length; index++) {
    const sample = seam[index];
    const gap = distance(sample, location);
    if (!best || gap < best.gap) best = { index, sample, gap };
  }
  return best;
}

export function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
