// Routes, nest names, port observations, and crew requests are game-world inventions.
export const ROUTES = {
  local: {
    name: 'Local Ground', fare: 0, searches: 4, chance: 0.75, weights: [90, 9, 1],
    art: 'local', ground: '#85836a', description: 'Sheltered ground within walking distance. A good place to work with an empty purse.',
    empty: 'The exposed roots are dry and flat here. Nothing has put on a shell.',
  },
  flats: {
    name: 'Root Flats', fare: 5, searches: 5, bulkSearches: 7, chance: 0.9, weights: [78, 19, 3],
    art: 'flats', ground: '#738989', description: 'Nests crowd the old channels. Bring a larger case if you mean to make the fare back in volume.',
    empty: 'Silt filled this channel before the roots could take hold.',
  },
  deep: {
    name: 'Deep Folds', fare: 9, searches: 4, chance: 0.55, weights: [30, 40, 30],
    art: 'deep', ground: '#987763', description: 'The clefts are far apart. You can come back empty, but deep amber turns up here more often.',
    empty: 'Just a red seam in the rock. The next cleft is up ahead.',
  },
};

export function routeSearches(route, capacity) {
  return capacity === 6 ? route.bulkSearches ?? route.searches : route.searches;
}

export const CONDITIONS = {
  ordinary: { name: 'Ordinary ground', description: 'Expect the usual spread and adhesion.', spread: 1, adhesion: 1, gloss: 1 },
  damp: { name: 'Damp ground', description: 'Diffuser spreads farther. Look closely for the sheen on damp tissue.', spread: 1.15, adhesion: 1, gloss: 0.82 },
  dry: { name: 'Dry ground', description: 'Folds stand out. Dry edges hold more tightly.', spread: 1, adhesion: 1.15, gloss: 1.05 },
};

export const NESTS = {
  broad: { name: 'Open plates', clue: 'Pale overlapping plates leave room for a long blade stroke.', sections: 2, art: 'broad' },
  tight: { name: 'Deep-set whorl', clue: 'The tight whorl turns in under the lip. Watch for a fold underneath.', sections: 3, art: 'small' },
  buried: { name: 'Short tether', clue: 'Only the whorl and a short tether show above the ground. The size is hard to judge.', sections: 2, art: 'broad' },
};

export const FAMILIES = [
  { name: 'Common', seeds: [107, 154], deep: 0.10 },
  { name: 'Unusual', seeds: [263], deep: 0.35 },
  { name: 'Rare', seeds: [391], deep: 0.70 },
];

export const CHEMICALS = { diffuser: 'Diffuser', fazer: 'Fazer' };
export const GRADES = {
  basic: {
    name: 'Basic', price: 0,
    spread: 1, diffuserBudget: 105, retention: 1,
    sprayReach: 1.18, sprayBudget: 1450, rollFilm: 0.16,
    traits: { diffuser: 'Focused wetting', fazer: 'Focused spray' },
  },
  standard: {
    name: 'Standard', price: 2,
    spread: 1.65, diffuserBudget: 150, retention: 1.35,
    sprayReach: 1.65, sprayBudget: 1850, rollFilm: 0.43,
    traits: { diffuser: 'Wider wetting, slower drying', fazer: 'Wider, longer spray' },
  },
  premium: {
    name: 'Premium', price: 4,
    spread: 2.1, diffuserBudget: 185, retention: 1.7,
    sprayReach: 1.95, sprayBudget: 2100, rollFilm: 0.50,
    traits: { diffuser: 'Widest wetting, slowest drying', fazer: 'Widest, longest spray' },
  },
};

export const SUPPLY_KITS = [
  { limit: 4, free: 3, price: 0 },
  { limit: 8, free: 6, price: 12 },
  { limit: 12, free: 9, price: 32 },
  { limit: 18, free: 12, price: 65 },
];
export const CASE_PRICES = [18, 40, 75, 120, 180];

export function supplyKit({ kitTier = 0 }) {
  return SUPPLY_KITS[kitTier];
}

export const BLADES = {
  basic: { name: 'Basic blade', price: 0, wear: 1, drag: 1 },
  fine: { name: 'Fine blade', price: 30, wear: 0.75, drag: 0.75 },
  precision: { name: 'Precision blade', price: 85, wear: 0.60, drag: 0.60 },
};
export const STONES = {
  basic: { name: 'Basic stone', price: 0, sharpen: 1 },
  fine: { name: 'Fine stone', price: 45, sharpen: 1.5 },
};

export const CONTRACTS = {
  survey: {
    name: 'Survey Crew', required: 0, seconds: 120, weights: [45, 40, 15], pay: 5, bonus: 2,
    rep: { pristine: 3, sound: 2, clouded: 1, ruined: -3 },
    briefs: ['The survey line turned up mixed ground today. There’s a place in the case for every pearl you can save.',
      'Start with the node on the pad. Call for another when you’ve packed it.'],
  },
  freight: {
    name: 'Freight Crew', required: 12, seconds: 180, weights: [65, 25, 10], pay: 6, bonus: 1,
    rep: { pristine: 3, sound: 2, clouded: 1, ruined: -2 },
    briefs: ['We ship when the horn goes. A sound edge is good freight work.', 'More common stock from the flats. Keep the cases moving.'],
  },
  jeweler: {
    name: 'Jeweler’s Commission', required: 25, seconds: 60, weights: [10, 35, 55], pay: 7, bonus: 7,
    rep: { pristine: 5, sound: 2, clouded: 0, ruined: -5 },
    briefs: ['Watch the edge under the light. A clear stone earns the full commission.',
      'A tight lot today. A single pristine edge is worth the time it takes.'],
  },
};

export const ORDERS = {
  flats: { name: 'A matched flats pair', description: 'Two solo Root Flats pearls, sound or pristine.', count: 2, premium: 0.25, route: 'flats', condition: 'sound' },
  small: { name: 'A clear small pearl', description: 'One pristine small pearl from a solo trip.', count: 1, premium: 0.3, size: 'Small', condition: 'pristine' },
  deep: { name: 'Deep amber for the dealer', description: 'One sound or pristine deep amber pearl from a solo trip.', count: 1, premium: 0.2, depth: 'deep', condition: 'sound' },
};

export const OBSERVATIONS = {
  passage: {
    ordinary: ['No change in the ground since the last report.', 'You can count on the usual ground today.'],
    damp: ['Moisture is holding low between the roots.', 'The morning crew came back with wet boots.'],
    dry: ['The wind dried the upper folds overnight.', 'The roots are dusty at the surface today.'],
  },
  dealer: {
    chipped: ['That fracture is on the case side. The rest of the stone held.'],
    clouded: ['Under the lamp, the cloud follows the edge where the acid reached it.'],
    residue: ['There’s still coating caught on the surface.'],
    deep: ['Turn it under the lamp. The amber runs well below the surface.'],
    clear: ['The internal pattern is especially clear under the work light.', 'The edge held its clarity. You can see right into the stone.'],
    ordinary: ['The grade follows the clarity that’s left after handling.'],
  },
};
