// One active instrument per family. A charged instrument draws from the
// pod's battery for that family, so changing instruments never refills it.
export const WATCHES = {
  wire: { name: 'Wire receiver', price: 28, charges: 2, detail: 'Two sweeps of every return road per drop.' },
  mast: { name: 'Crosswind mast', price: 195, charges: 4, chance: .48, detail: 'Four sweeps per drop. Reads spores and bandits.' },
  beacon: { name: 'Relay beacon', price: 480, charges: 6, chance: .24, detail: 'Six sweeps per drop. Reads spores and bandits.' },
};

export const GUARDS = {
  tender: { name: 'Salvage tender', price: 4950, refit: 7, charges: 1,
    detail: 'One escape from either danger. Recover extra salvage on hazardous roads with three pearls.' },
  wash: { name: 'Alkali wash', price: 95, charges: 1, against: 'spores', chance: .66,
    detail: 'Neutralizes one spore cloud per drop.' },
  decoy: { name: 'False bottom', price: 120, charges: 1, against: 'bandits', chance: .66,
    detail: 'Hides your cargo and purse from one bandit patrol per drop.' },
  shell: { name: 'Sealed panniers', price: 395, charges: 1, chance: .36,
    detail: 'One escape per drop, from either danger.' },
  vault: { name: 'Armored litter', price: 825, charges: 2, chance: .08,
    detail: 'Two escapes per drop, from either danger.' },
};

export const DRIVES = {
  courier: { name: 'Dispatch crawler', price: 2850, refit: 4, saved: 3, crew: 2,
    detail: 'Saves three units on paid solo passages and two on every crew job.' },
  sled: { name: 'Cable sled', price: 160, saved: 1, chance: .56, detail: 'Shaves one unit off paid solo passages.' },
  mule: { name: 'Track mule', price: 460, saved: 2, chance: .30, detail: 'Shaves two units off paid solo passages.' },
  skiff: { name: 'Marsh skiff', price: 960, saved: 3, chance: .08, detail: 'Shaves three units off paid solo passages.' },
};

export const FAMILIES = {
  case: 'Storage case', kit: 'Supply kit', scanner: 'Survey tools', watch: 'Road receivers',
  guard: 'Protection', drive: 'Transport', blade: 'Blades', stone: 'Stones',
};
