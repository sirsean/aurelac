export const SCANNERS = {
  hand: { name: 'Hand resonator', price: 0, boost: 0, rare: 1, echoes: 1, detail: 'One nest per scan. Identifies the echo.' },
  dual: { name: 'Twin-coil resonator', price: 42, boost: 0.10, rare: 1.5, echoes: 2, detail: 'Stronger detection, more rare signals, up to two nests.' },
  spectral: { name: 'Spectral array', price: 110, boost: 0.18, rare: 2.15, echoes: 3, detail: 'Up to three nests. Estimates the pearl kind from its echo.' },
};

const recoveryInterval = 4;
const detectionByWear = [1, 0.86, 0.68, 0.47, 0.30];
const terrain = [
  { name: 'Plain', key: 'plain', boost: 0, rare: 1 },
  { name: 'Roots', key: 'roots', boost: 0.08, rare: 1 },
  { name: 'Ridge', key: 'ridge', boost: -0.07, rare: 1.28 },
];

export function terrainAt(size, cell) {
  return terrain[(cell + Math.floor(cell / size)) % terrain.length];
}

export function scannerFor(state) {
  return SCANNERS[state.gear.scanner] ?? SCANNERS.hand;
}

export function cellWear(state, route, cell) {
  const ground = state.grounds?.[route];
  const mark = ground?.cells[cell];
  if (!mark) return 0;
  const outside = state.surveyCount - ground.scans;
  return Math.max(0, mark.wear - Math.floor((outside - mark.outside) / recoveryInterval));
}

export function surveyChance(base, scanner, wear, ground = terrain[0]) {
  return Math.min(1, Math.max(0, base + scanner.boost + ground.boost)) * detectionByWear[wear];
}

export function markCell(state, route, cell, wear) {
  const ground = state.grounds[route] ??= { scans: 0, cells: {} };
  state.surveyCount++;
  ground.scans++;
  ground.cells[cell] = { wear: Math.min(4, wear + 2), outside: state.surveyCount - ground.scans };
}

export function surveyFamilies(weights, scanner, ground = terrain[0]) {
  const weighted = [weights[0], weights[1], weights[2] * scanner.rare * ground.rare];
  const sum = weighted.reduce((total, weight) => total + weight, 0);
  return weighted.map((weight) => weight * 100 / sum);
}

export function visibleCandidates(activity) {
  return activity?.candidate ? [activity.candidate, ...(activity.alternates ?? [])] : [];
}

export function cellName(size, cell) {
  return `${String.fromCharCode(65 + Math.floor(cell / size))}${cell % size + 1}`;
}
