// Routes, nest names, port observations, and crew requests are game-world inventions.
export const ROUTES = {
  local: {
    name: 'Local Ground', fare: 0, searches: 4, chance: 0.75, weights: [90, 9, 1],
    grid: 3, chart: [19, 40], required: 0,
    pearls: [{ amber: 58, cloud: 23, rust: 15, reed: 4 }, { salt: 60, iron: 30, jade: 10 }, { violet: 95, star: 5 }],
    art: 'local', ground: '#85836a', description: 'Sheltered ground within walking distance. A good place to work with an empty purse.',
    empty: 'The exposed roots are dry and flat here. Nothing has put on a shell.',
  },
  flats: {
    name: 'Root Flats', fare: 5, searches: 5, bulkSearches: 7, chance: 0.9, weights: [78, 19, 3],
    grid: 4, chart: [47, 16], required: 0,
    pearls: [{ amber: 24, cloud: 34, rust: 9, reed: 33 }, { salt: 24, jade: 30, opal: 46 }, { violet: 63, star: 31, midnight: 6 }],
    art: 'flats', ground: '#738989', description: 'Nests crowd the old channels. Bring a larger case if you mean to make the fare back in volume.',
    empty: 'Silt filled this channel before the roots could take hold.',
  },
  deep: {
    name: 'Deep Folds', fare: 9, searches: 4, chance: 0.55, weights: [30, 40, 30],
    grid: 4, chart: [76, 81], required: 0,
    pearls: [{ amber: 47, cloud: 11, rust: 34, reed: 8 }, { iron: 52, jade: 28, opal: 20 }, { violet: 65, star: 12, blood: 13, midnight: 10 }],
    art: 'deep', ground: '#987763', description: 'The clefts are far apart. You can come back empty, but deep amber turns up here more often.',
    empty: 'Just a red seam in the rock. The next cleft is up ahead.',
  },
  vermilion: {
    name: 'Vermilion Shelf', fare: 13, searches: 5, chance: 0.68, weights: [22, 39, 39],
    grid: 5, chart: [77, 37], required: 10,
    pearls: [{ amber: 20, rust: 65, reed: 15 }, { iron: 62, jade: 27, opal: 11 }, { violet: 19, blood: 61, midnight: 18, eclipse: 2 }],
    art: 'deep', ground: '#a8735d', description: 'Iron-red shelves above the channels. Red echoes are often Iron rose or Vermilion fire.',
    empty: 'The ridgeline carries the echo onward. Nothing is anchored here.',
  },
  channel: {
    name: 'Black Channel', fare: 58, searches: 6, chance: .56, weights: [6, 18, 76],
    grid: 5, chart: [22, 87], required: 40, refit: 4,
    pearls: [{ cloud: 50, reed: 50 }, { jade: 35, opal: 65 },
      { star: 12, blood: 19, midnight: 48, eclipse: 15, aurora: 6 }],
    art: 'deep', ground: '#5e5a67', description: 'Below the last beacon. Expect double echoes, corrosive wind and frequent raids.',
    empty: 'The signal came from the abandoned tramway.',
  },
  blackridge: {
    name: 'Blackridge', fare: 19, searches: 6, chance: 0.63, weights: [13, 29, 58],
    grid: 5, chart: [51, 60], required: 24,
    pearls: [{ cloud: 59, rust: 15, reed: 26 }, { salt: 35, jade: 17, opal: 48 },
      { violet: 25, star: 20, blood: 13, midnight: 37, eclipse: 4, aurora: 1 }],
    art: 'deep', ground: '#746d70', description: 'An old root bed under a fractured ridge. A double echo may lead to an exceptional pearl.',
    empty: 'Thin stone rings all the way down to the rubble. No nest takes hold.',
  },
};

export function routeSearches(route, capacity, partner) {
  const base = capacity === 6 ? route.bulkSearches ?? route.searches : route.searches;
  return partner === 'cargo' && route.fare ? base + 2 : base;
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
  precision: { chance: .68, name: 'Precision blade', price: 85, wear: 0.60, drag: 0.60 },
  ceramic: { name: 'Ceramic blade', price: 240, wear: .38, drag: .38, chance: .39 },
  glass: { name: 'Volcanic glass blade', price: 595, wear: .16, drag: .16, chance: .18 },
};
export const STONES = {
  basic: { name: 'Basic stone', price: 0, sharpen: 1 },
  fine: { name: 'Fine stone', price: 45, sharpen: 1.5, chance: .8 },
  diamond: { name: 'Diamond hone', price: 150, sharpen: 2.8, chance: .34 },
};

export const CONTRACTS = {
  survey: {
    name: 'Root Line Crew', required: 0, seconds: 120, weights: [45, 40, 15], pay: 5, bonus: 2,
    captain: 'Captain Mara Venn', role: 'harvest', route: 'local', searcher: 'Steady', security: 2, focus: 'Mixed haul',
    rep: { pristine: 3, sound: 2, clouded: 1, ruined: -3 },
    briefs: ['The survey line turned up mixed ground today. There’s a place in the case for every pearl you can save.',
      'Start with the node on the pad. Call for another when you’ve packed it.'],
  },
  freight: {
    name: 'Freight Crew', required: 12, seconds: 180, weights: [65, 25, 10], pay: 6, bonus: 1,
    captain: 'Captain Oren Bell', role: 'harvest', route: 'flats', searcher: 'Fast', security: 2, focus: 'Bulk',
    quota: { count: 3, coins: 10 },
    rep: { pristine: 3, sound: 2, clouded: 1, ruined: -2 },
    briefs: ['We ship when the horn goes. A sound edge is good freight work.', 'More common stock from the flats. Keep the cases moving.'],
  },
  jeweler: {
    name: 'Jeweler’s Commission', required: 25, seconds: 60, weights: [10, 35, 55], pay: 7, bonus: 7,
    captain: 'Ione Senn', role: 'harvest', route: 'deep', searcher: 'Selective', security: 4, focus: 'Pristine work',
    minimum: 'sound',
    rep: { pristine: 5, sound: 2, clouded: 0, ruined: -5 },
    briefs: ['Watch the edge under the light. A clear stone earns the full commission.',
      'A tight lot today. A single pristine edge is worth the time it takes.'],
  },
  scrap: {
    name: 'Channel Salvage', captain: 'Auntie Rusk', role: 'harvest', route: 'flats',
    required: 0, seconds: 115, weights: [83, 15, 2], pay: 7, bonus: 0, security: 1,
    focus: 'Bulk', searcher: 'Fast', quota: { count: 2, coins: 6 },
    rep: { pristine: 2, sound: 2, clouded: 1, ruined: -2 },
    briefs: ['I buy by the case, not by the shine. Bring me two whole ones and I’ll make it worth your gloves.'],
  },
  banks: {
    name: 'Channel Soundings', captain: 'Niko Reed', role: 'scout', route: 'flats',
    required: 0, seconds: 125, weights: [78, 18, 4], scanner: 'dual', security: null,
    focus: 'Nest counts', searcher: 'Twin-coil', pay: 3, bonus: 0, rep: { common: 1, unusual: 2, rare: 3 },
    briefs: ['I need a route the work crews can follow. Flag a live nest and leave the shell closed.'],
  },
  tarn: {
    name: 'Red-Shelf Lease', captain: 'Captain Asa Tarn', role: 'harvest', route: 'vermilion',
    required: 18, seconds: 140, weights: [24, 31, 45], pay: 6, bonus: 3, security: 3,
    focus: 'Rare pearls', searcher: 'Selective', rarePay: 8, minimum: 'sound',
    rep: { pristine: 4, sound: 2, clouded: 0, ruined: -3 },
    briefs: ['The iron shelf throws red echoes after the wind shifts. I pay extra for the rare ones that come out clean.'],
  },
  glass: {
    name: 'Fault-Line Survey', captain: 'Dr. Tamsin Glass', role: 'scout', route: 'blackridge',
    required: 31, seconds: 130, weights: [20, 32, 48], scanner: 'spectral', security: null,
    focus: 'Rare echoes', searcher: 'Spectral', pay: 2, bonus: 0, rep: { common: 0, unusual: 1, rare: 3 }, rarePay: 4,
    briefs: ['Pick out the rare echoes on the ridge. I can use a common trace, but I’m paying for the anomalies.'],
  },
  ledger: {
    name: 'Private Cabinet', captain: 'Meret Vale', role: 'harvest', route: 'vermilion',
    required: 52, seconds: 155, weights: [14, 28, 58], pay: 9, bonus: 8, security: 4,
    focus: 'Pristine work', searcher: 'Expert', minimum: 'sound', rarePay: 5, pads: 2,
    rep: { pristine: 5, sound: 2, clouded: 0, ruined: -4 },
    patron: { count: 2, grade: 'pristine', chance: 0.75, coins: 64 },
    briefs: ['Two untouched edges and I can ask my client to share their commission. I only put my name on work that will last.'],
  },
  crown: {
    name: 'Archive Charter', captain: 'Commodore Kest', role: 'harvest', route: 'blackridge',
    required: 75, seconds: 170, weights: [7, 18, 75], pay: 10, bonus: 5, security: 5,
    focus: 'Rare pearls', searcher: 'Expert', minimum: 'sound', rarePay: 10, pads: 2,
    rep: { pristine: 5, sound: 3, clouded: 0, ruined: -5 },
    patron: { count: 2, family: 2, chance: 0.85, coins: 85 },
    briefs: ['Bring two clean rarities out of the ridge. When an archive stipend clears, I’ll offer you a share in coin or stone.'],
  },
};

export const ORDERS = {
  flats: { slot: 'commission', dealer: 'Hest & Vale', name: 'A matched flats pair', description: 'Two Root Flats pearls, sound or pristine.', count: 2, premium: 0.25, route: 'flats', condition: 'sound' },
  small: { slot: 'commission', dealer: 'Hest & Vale', name: 'A clear small pearl', description: 'One pristine small pearl.', count: 1, premium: 0.30, size: 'Small', condition: 'pristine' },
  deep: { slot: 'commission', dealer: 'Hest & Vale', name: 'Deep amber for the dealer', description: 'One sound or pristine deep amber pearl.', count: 1, premium: 0.20, depth: 'deep', condition: 'sound', grounds: 'deep' },
  star: { slot: 'commission', dealer: 'Hest & Vale', name: 'A star for the cabinet', kind: 'star', count: 1, premium: 0.65, condition: 'sound', grounds: 'flats' },
  jade: { slot: 'bounty', dealer: 'Orra’s Counter', name: 'Jade for a binding', kind: 'jade', count: 1, flat: 57, condition: 'sound', grounds: 'flats' },
  fire: { slot: 'bounty', dealer: 'Orra’s Counter', name: 'A fire for the kiln', kind: 'blood', count: 1, flat: 103, condition: 'sound', grounds: 'vermilion', required: 10 },
  night: { slot: 'bounty', dealer: 'Orra’s Counter', name: 'Midnight centerpiece', kind: 'midnight', count: 1, flat: 118, condition: 'sound', grounds: 'blackridge', required: 24 },
  rust: { slot: 'standing', dealer: 'Port Guild', name: 'Rustseed for the guild', kind: 'rust', count: 1, standing: 5, condition: 'sound', grounds: 'local' },
  iron: { slot: 'standing', dealer: 'Port Guild', name: 'The guild’s iron seal', kind: 'iron', count: 1, standing: 8, condition: 'sound', grounds: 'deep' },
  reed: { slot: 'standing', dealer: 'Port Guild', name: 'Two reeds for the west desk', kind: 'reed', count: 2, standing: 9, condition: 'sound', grounds: 'flats' },
  opal: { slot: 'gear', dealer: 'Survey Stores', name: 'An opal for the forge', kind: 'opal', count: 1, gear: ['scanner', 'dual'], fallback: 54, condition: 'sound', grounds: 'flats' },
  salt: { slot: 'gear', dealer: 'Survey Stores', name: 'Salt lace trade', kind: 'salt', count: 1, gear: ['blade', 'fine'], fallback: 42, condition: 'sound', grounds: 'local' },
  spectral: { slot: 'gear', dealer: 'Survey Stores', name: 'A spectral calibration stone', kind: 'midnight', count: 1, gear: ['scanner', 'spectral'], fallback: 133, condition: 'pristine', grounds: 'vermilion', required: 10 },
  violet: { slot: 'collector', dealer: 'Pell’s Cabinet', name: 'A violet for the cabinet', kind: 'violet', count: 1, flat: 84, condition: 'pristine', grounds: 'deep' },
  midnight: { slot: 'collector', dealer: 'Pell’s Cabinet', name: 'Night glass for the cabinet', kind: 'midnight', count: 1, flat: 98, condition: 'pristine', grounds: 'deep' },
  eclipse: { slot: 'archive', dealer: 'The Green Archive', name: 'Eclipse heart wanted', kind: 'eclipse', count: 1, flat: 225, condition: 'sound', grounds: 'blackridge', required: 24 },
  aurora: { slot: 'archive', dealer: 'The Green Archive', name: 'The crown commission', kind: 'aurora', count: 1, flat: 340, condition: 'sound', grounds: 'blackridge', required: 24 },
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
