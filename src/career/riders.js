// Each manifest advances independently. A missed rider stays on offer.
const objectives = {
  cargo: [
    ['soloPearls', 3], ['productiveGrounds', 2], ['fullLoads', 1], ['rareSolo', 3],
    ['soloPearls', 7], ['productiveGrounds', 4], ['fullLoads', 2], ['rareSolo', 5],
    ['soloPearls', 10], ['channel', 3], ['rareSolo', 8], ['soloPearls', 14],
  ],
  trade: [
    ['orderKinds', 1], ['rewardKinds', 2], ['sales', 160], ['orderKinds', 3],
    ['bounties', 1], ['rewardKinds', 3], ['sales', 320], ['orderKinds', 4],
    ['bounties', 2], ['sales', 450], ['orderKinds', 5], ['sales', 600],
  ],
  collection: [
    ['ownedKinds', 4], ['rareKinds', 2], ['keptPristine', 3], ['ownedKinds', 5],
    ['rareKinds', 3], ['exceptional', 1], ['keptPristine', 5], ['ownedKinds', 7],
    ['rareKinds', 4], ['exceptional', 2], ['ownedKinds', 9], ['ownedKinds', 11],
  ],
  crew: [
    ['fixers', 2], ['traces', 5], ['deliveries', 6], ['standing', 24],
    ['fixers', 4], ['shares', 1], ['traces', 12], ['deliveries', 9],
    ['shares', 2], ['fixers', 6], ['deliveries', 12], ['shares', 3],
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
  const saved = hold?.jobs?.[manifest];
  const relief = Math.min(3, Math.floor(attempts / 3));
  return { number: index + 1, total: list.length, master,
    attempts, relief, tasks: tasks.map(([key, target]) => ({
      key, target: Math.max(1, target - Math.round(target * relief * .1)), label: labels[key],
      progress: saved?.[key]?.progress ?? 0, seen: saved?.[key]?.seen,
    })) };
}

export function checkRider(rider, stats) {
  const tasks = rider.tasks.map((task) => {
    const { key, progress = 0 } = task;
    const ids = stats.distinct?.[key];
    if (ids) {
      const seen = [...new Set([...(task.seen ?? []), ...ids])];
      return { ...task, seen, progress: seen.length };
    }
    return { ...task, progress: key === 'standing' ? stats[key] : progress + stats[key] };
  });
  // Starting standing or a reduced target alone cannot pay out on an empty drop.
  const worked = !stats.distinct || stats.soloPearls + stats.fixers + stats.sales + stats.ownedKinds > 0;
  return { ...rider, tasks, met: worked && tasks.every(({ progress, target }) => progress >= target) };
}

// Keep only the current job. Progress counts landed cargo once, even if
// the player changes manifests or tries several different weigh tickets.
export function jobProgress(rider) {
  return Object.fromEntries(rider.tasks.filter(({ key, progress }) => key !== 'standing' && progress)
    .map(({ key, progress, seen }) => [key, seen ? { progress, seen } : { progress }]));
}
