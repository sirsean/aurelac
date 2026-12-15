// Each manifest advances independently. A missed rider stays on offer.
const objectives = {
  cargo: [
    ['soloPearls', 10], ['productiveGrounds', 3], ['fullLoads', 2], ['rareSolo', 4],
    ['soloPearls', 24], ['productiveGrounds', 5], ['fullLoads', 4], ['rareSolo', 12],
    ['soloPearls', 32], ['channel', 6], ['rareSolo', 19], ['soloPearls', 37],
  ],
  trade: [
    ['orderKinds', 3], ['rewardKinds', 3], ['sales', 425], ['orderKinds', 6],
    ['bounties', 3], ['rewardKinds', 4], ['sales', 950], ['orderKinds', 9],
    ['bounties', 6], ['sales', 1500], ['orderKinds', 11], ['sales', 1800],
  ],
  collection: [
    ['ownedKinds', 4], ['rareKinds', 2], ['keptPristine', 4], ['ownedKinds', 8],
    ['rareKinds', 4], ['exceptional', 1], ['keptPristine', 9], ['ownedKinds', 11],
    ['rareKinds', 6], ['exceptional', 5], ['ownedKinds', 13], ['ownedKinds', 14],
  ],
  crew: [
    ['fixers', 3], ['traces', 9], ['deliveries', 18], ['standing', 48],
    ['fixers', 6], ['shares', 1], ['traces', 22], ['deliveries', 29],
    ['shares', 3], ['fixers', 8], ['deliveries', 34], ['shares', 5],
  ],
};
const labels = {
  soloPearls: 'solo pearls landed', productiveGrounds: 'different grounds yielding pearls',
  fullLoads: 'full cases of at least four', rareSolo: 'rare or exceptional solo pearls landed',
  channel: 'Black Channel pearls landed', orderKinds: 'different orders filled', rewardKinds: 'different reward types',
  sales: 'coins in dealer sales', bounties: 'flat-price orders filled',
  ownedKinds: 'different kinds brought aboard', rareKinds: 'rare or exceptional kinds aboard',
  keptPristine: 'pristine pearls aboard', exceptional: 'exceptional pearls aboard',
  fixers: 'different fixers served', traces: 'nests reported', shares: 'patron shares',
  deliveries: 'pearls accepted by crews', standing: 'standing at pickup',
};

// After the twelve individual jobs the line pairs two of the earlier
// requirements. The next pair only replaces this one once both are met.
const masterPairs = [[3, 8], [5, 7], [4, 9], [2, 10], [6, 8], [1, 11]];
const crewPairs = [[3, 8], [5, 7], [4, 8], [1, 10], [6, 8], [2, 11]];

export function riderFor(hold, manifest) {
  const index = hold?.ranks?.[manifest] ?? 0;
  const list = objectives[manifest];
  const master = index >= list.length;
  const pairs = manifest === 'crew' ? crewPairs : masterPairs;
  const tasks = master ? pairs[(index - list.length) % pairs.length].map((slot) => list[slot]) : [list[index]];
  const attempts = hold?.attempts?.[manifest] ?? 0;
  // The clerk relaxes a quota only after three scored attempts. Casting off
  // empty never lowers the bar, and a single specimen is always required.
  const relief = Math.min(3, Math.floor(attempts / 3));
  return { number: index + 1, total: list.length, master,
    attempts, relief, tasks: tasks.map(([key, target]) => ({
      key, target: Math.max(1, target - Math.round(target * relief * .1)), label: labels[key],
    })) };
}

export function checkRider(rider, stats) {
  const tasks = rider.tasks.map((task) => ({ ...task, progress: stats[task.key] }));
  return { ...rider, tasks, met: tasks.every(({ progress, target }) => progress >= target) };
}
