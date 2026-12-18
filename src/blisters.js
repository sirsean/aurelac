import { SEAM, mix, offset, openingHalfWidth, openingLip, point, randomFrom } from './geometry.js';

// A fixed drill and older saves retain the original positions and metronome.
function fixedFolds(node, seam, opening) {
  return node.blisters.map(({ along, across, angle }) => {
    const i = Math.round(mix(opening.start, opening.end, along));
    const sample = seam[i];
    const center = offset(sample, openingHalfWidth(opening, i) * across);
    const old = SEAM[i].normal;
    const tilt = Math.atan2(sample.normal.y, sample.normal.x) - Math.atan2(old.y, old.x);
    return { center, angle: angle + tilt, timing: node.timing };
  });
}

export function makeBlisters(node, specimen, seam, opening, started) {
  const folds = specimen.layoutVersion === 2
    ? scatter(node, specimen.layoutSeed, seam, opening) : fixedFolds(node, seam, opening);
  return folds.map(({ angle, ...fold }, index) => ({
    ...fold, index, axis: point(Math.cos(angle), Math.sin(angle)), started,
    cut: Array(5).fill(false), acid: 0, removed: false, foldContrast: node.foldContrast,
  }));
}

export function blisterCount(seed) {
  return 4 + Math.floor(randomFrom(Math.imul(seed, 0x9e3779b9))() * 4);
}

function scatter(node, seed, seam, opening) {
  const roll = randomFrom(seed ^ 0x4c312b27);
  const count = blisterCount(seed);
  const first = Math.floor(roll() * count);
  const side = roll() < 0.5 ? -1 : 1;
  let angle = roll() * Math.PI;
  return Array.from({ length: count }, (_, i) => {
    // Opposite banks leave space to approach either end with a fingertip.
    const along = mix(0.18, 0.82, i / (count - 1));
    const index = Math.round(mix(opening.start, opening.end, along));
    // The cavity narrows at the tips. Tuck the two end beads inward so
    // their longest blade traces still clear the lip.
    const bank = i === 0 || i === count - 1 ? mix(0.16, 0.26, roll()) : mix(0.33, 0.46, roll());
    const across = side * (i % 2 ? -bank : bank);
    const center = openingLip(seam, opening, index, across);
    angle += mix(0.58, 2.50, roll());
    const cycle = Math.round(node.timing.cycle * mix(0.78, 1.16, roll()));
    const timing = {
      cycle, slack: node.timing.slack, seed: Math.floor(roll() * 2 ** 32),
      offset: i === first ? 0 : Math.floor(roll() * cycle),
    };
    return { center, angle, length: 19 + Math.floor(roll() * 12), timing };
  });
}

// Compute each beat directly from the seed. A reload or a long pause costs
// two draws, regardless of frame rate or how long the bench was closed.
function beat(timing, index) {
  const roll = randomFrom(timing.seed ^ Math.imul(index, 0x9e3779b9));
  const start = timing.cycle * (index + (index ? 0.28 * roll() : 0));
  const duration = Math.round(Math.max(560, timing.slack * mix(0.78, 1.32, roll())));
  return { start, duration: Math.min(duration, Math.floor(timing.cycle * 0.63)) };
}

export function blisterPose(blister, time) {
  const { timing } = blister;
  const { cycle, slack, stagger } = timing;
  const elapsed = Math.max(0, time - blister.started);
  let phase, duration, interval;
  if (timing.seed === undefined) {
    phase = (elapsed + stagger * blister.index) % cycle;
    duration = slack;
    interval = cycle;
  } else {
    const local = elapsed + timing.offset;
    const index = Math.floor(local / cycle);
    const current = beat(timing, index);
    const [from, to] = local < current.start
      ? [beat(timing, index - 1), current] : [current, beat(timing, index + 1)];
    phase = local - from.start;
    duration = from.duration;
    interval = to.start - from.start;
  }
  const settled = phase < duration;
  const swell = settled ? 0 : Math.sin((phase - duration) * Math.PI / (interval - duration));
  return { settled, swell, slackLeft: settled ? duration - phase : 0, duration, next: interval - phase };
}
