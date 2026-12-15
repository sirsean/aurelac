import { CASE_PRICES, SUPPLY_KITS } from './content.js';
import { GEAR, gearList, ownsGear } from './economy.js';
import { crewRoll } from './contracts.js';
import { checkRider, riderFor } from './riders.js';
import { requireRule } from './rules.js';

export const REFITS = [
  { name: 'Parcel pod', mounts: 3, limit: 90, standing: 0, cost: 0, seals: 0 },
  { name: 'Cargo rails', mounts: 4, limit: 150, standing: 0, cost: 350, seals: 2 },
  { name: 'Guild registry', mounts: 4, limit: 220, standing: 6, cost: 950, seals: 5 },
  { name: 'Belly rack', mounts: 5, limit: 300, standing: 10, cost: 1700, seals: 9 },
  { name: 'Channel permit', mounts: 5, limit: 390, standing: 16, cost: 2600, seals: 15 },
  { name: 'Freight cradle', mounts: 6, limit: 480, standing: 20, cost: 3400, seals: 22 },
  { name: 'Ridge charter', mounts: 6, limit: 600, standing: 25, cost: 4600, seals: 30 },
  { name: 'Long-haul frame', mounts: 7, limit: 750, standing: 32, cost: 5900, seals: 40 },
  { name: 'Independent berth', mounts: 8, limit: 980, standing: 40, cost: 7400, seals: 52 },
];

export const PARTNERSHIPS = {
  cargo: { name: 'Channel cartage', detail: 'Two extra searches per paid solo passage.' },
  trade: { name: 'Guild counter', detail: 'Every completed order adds two standing.' },
  collection: { name: 'Survey station', detail: 'One extra chance at an echo on every solo scan.' },
  crew: { name: 'Archive seat', detail: 'Start with 75 standing and access to every fixer.' },
};
export const SHARE_PRICE = 6200;

function canSpendAboard(state, price) {
  return !state.slingback?.run && holdFor(state).coins - (state.slingback?.plan?.coins ?? 0) >= price;
}

export function buyShare(state, manifest) {
  const hold = holdFor(state);
  const shares = hold.shares ?? [];
  requireRule(hold.refit === REFITS.length - 1 && Object.hasOwn(PARTNERSHIPS, manifest)
    && !shares.includes(manifest) && canSpendAboard(state, SHARE_PRICE),
    'You need an independent berth and enough uncommitted coins to buy this share.');
  state.slingback.hold = { ...hold, shares: [...shares, manifest], coins: hold.coins - SHARE_PRICE };
}

export const emptyHold = () => ({ coins: 0, gear: [], refit: 0, seals: 0, ranks: {}, attempts: {} });
export const holdFor = (state) => state.slingback?.hold ?? emptyHold();
export const podFor = (state) => REFITS[holdFor(state).refit];
export const emptyLoad = () => ({ coins: 0, gear: [] });

export const CATALOG = Object.fromEntries([
  ...CASE_PRICES.map((price, i) => [`case/${i + 2}`, { name: `${i + 2}-slot case`, price }]),
  ...SUPPLY_KITS.map(({ limit, free, price }, i) => [`kit/${i}`,
    { name: `${limit}-dose kit`, price, detail: `${free} free doses of each chemical.` }]).slice(1),
  ...Object.entries(GEAR).flatMap(([family, list]) => Object.entries(list)
    .filter(([, item]) => item.price).map(([id, item]) => [`${family}/${id}`, item])),
]);

const hardware = Object.keys(CATALOG).filter((key) => Object.hasOwn(GEAR, key.split('/')[0]));
export const shipyard = hardware.filter((key) => CATALOG[key].refit);

export function commission(state, key) {
  const hold = holdFor(state);
  const item = CATALOG[key];
  requireRule(shipyard.includes(key) && !hold.gear.includes(key)
    && hold.refit >= item.refit && canSpendAboard(state, item.price),
    'Check the shipyard terms before commissioning this tool.');
  state.slingback.hold = { ...hold, coins: hold.coins - item.price, gear: [...hold.gear, key] };
}

export function market(seed) {
  return hardware.filter((key, i) => !CATALOG[key].refit && crewRoll(seed ^ Math.imul(i + 1, 0x7d1b493b)) < (CATALOG[key].chance ?? 1));
}

export function inStock(state, kind, id) {
  const stock = state.slingback?.run?.stock;
  return !CATALOG[kind + '/' + id]?.refit && (!stock || stock.includes(`${kind}/${id}`));
}

export function gearFind(seed, grade) {
  // Upper shelves can turn up in wrecks even when the port didn't receive a shipment.
  const [min, max] = [[0, 165], [95, 400], [220, 650], [395, Infinity]][grade];
  const pool = hardware.filter((key) => !CATALOG[key].refit && CATALOG[key].price >= min && CATALOG[key].price <= max);
  return pool[Math.floor(crewRoll(seed) * pool.length)];
}

export function grantGear(state, kind, id) {
  if (kind === 'blade') state.gear.blades[id] = 0;
  else (state.gear[gearList(kind)] ??= []).push(id);
}

export function carriedGear(state) {
  const frames = state.slingback.run.frames ?? [];
  return [...frames, ...hardware.filter((key) => {
    const [kind, id] = key.split('/');
    return ownsGear(state, kind, id);
  })];
}

export function refitPod(state) {
  const hold = holdFor(state);
  const next = REFITS[hold.refit + 1];
  requireRule(next && hold.seals >= next.seals && canSpendAboard(state, next.cost),
    'Check the refit cost and the seals on your freight license.');
  state.slingback.hold = { ...hold, coins: hold.coins - next.cost, refit: hold.refit + 1 };
}

export function validateLoad(state, load) {
  const hold = holdFor(state);
  const pod = podFor(state);
  requireRule(Number.isInteger(load?.coins) && load.coins >= 0 && load.coins <= Math.min(pod.limit, hold.coins),
    'Choose a stake within the pod limit and ship balance.');
  requireRule(Array.isArray(load.gear) && load.gear.length <= pod.mounts
    && load.gear.every((key) => hold.gear.includes(key) && Object.hasOwn(CATALOG, key))
    && new Set(load.gear.map((key) => key.split('/')[0])).size === load.gear.length,
    'Load one owned item per family, within your pod’s rack space.');
}

export function validateFreight(state) {
  const ship = state.slingback;
  if (!ship?.hold) return; // Pre-locker saves still have a valid flight log.
  const { coins, gear, refit, seals, ranks, attempts = {}, shares = [] } = ship.hold;
  const count = (n) => Number.isSafeInteger(n) && n >= 0;
  const validProgress = (map) => map && Object.entries(map).every(([id, n]) => Object.hasOwn(PARTNERSHIPS, id) && count(n));
  requireRule(count(coins) && count(refit) && REFITS[refit] && count(seals)
    && Array.isArray(gear) && new Set(gear).size === gear.length && gear.every((key) => Object.hasOwn(CATALOG, key))
    && validProgress(ranks) && validProgress(attempts)
    && Array.isArray(shares) && shares.every((id) => Object.hasOwn(PARTNERSHIPS, id)),
    'The ship locker could not be read. Your existing data is still on this device.');
  if (ship.plan) validateLoad(state, ship.plan);
}

export function prepareDrop(state, load = emptyLoad()) {
  const ship = state.slingback;
  const { run, hold } = ship;
  validateLoad(state, load);
  ship.hold = { ...hold, coins: hold.coins - load.coins, gear: hold.gear.filter((key) => !load.gear.includes(key)) };
  run.load = load;
  run.frames = [];
  run.stock = market(run.seed);
  run.sweeps = 0;
  run.blocks = 0;
  state.wallet = load.coins;
  if (hold.shares?.includes(run.manifest)) run.partner = run.manifest;
  state.reputation = run.partner === 'crew' ? 75 : podFor(state).standing;
  for (const key of load.gear) {
    const [kind, id] = key.split('/');
    if (kind === 'case' || kind === 'kit') {
      state[kind === 'case' ? 'capacity' : 'kitTier'] = Number(id);
      run.frames.push(key);
    } else {
      grantGear(state, kind, id);
      state.gear[kind] = id;
    }
  }
}

export function settleFreight(state, entry) {
  const hold = holdFor(state);
  const { run } = state.slingback;
  const load = run.load ?? emptyLoad();
  const rider = checkRider(riderFor(hold, entry.manifest), entry.stats);
  const earned = rider.met;
  const prize = earned ? gearFind(run.seed ^ 0xf877da6, Math.min(3, Math.floor(rider.number / 3))) : null;
  const returned = carriedGear(state);
  // An earlier build had no frame ledger. Deliver its installed case and kit once.
  if (!run.frames) {
    if (state.capacity > 1) returned.push(`case/${state.capacity}`);
    if (state.kitTier) returned.push(`kit/${state.kitTier}`);
  }
  const gear = new Set(hold.gear);
  const acquired = [];
  let scrap = 0;
  for (const key of [...returned, ...entry.salvage, ...(prize ? [prize] : [])]) {
    if (gear.has(key)) scrap += Math.floor(CATALOG[key].price / 4);
    else {
      gear.add(key);
      if (!load.gear.includes(key) || !returned.includes(key)) acquired.push(key);
    }
  }
  const seals = Number(entry.score >= 50) + Number(Boolean(earned));
  const ranks = { ...hold.ranks };
  const attempts = { ...hold.attempts };
  if (earned) {
    ranks[entry.manifest] = rider.number;
    delete attempts[entry.manifest];
  } else if (entry.score >= 50) attempts[entry.manifest] = rider.attempts + 1;
  const credit = entry.wallet + entry.aboardValue + scrap;
  const coins = hold.coins + credit;
  entry.freight = { load, credit, net: credit - load.coins, coins, scrap, acquired, seals, prize,
    rider };
  return { ...hold, coins, gear: [...gear], seals: hold.seals + seals, ranks, attempts };
}
