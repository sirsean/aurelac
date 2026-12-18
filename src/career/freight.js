import { CASE_PRICES, SUPPLY_KITS } from './content.js';
import { GEAR, gearList, ownsGear } from './economy.js';
import { crewRoll } from './contracts.js';
import { checkRider, jobProgress, riderFor } from './riders.js';
import { requireRule } from './rules.js';

export const REFITS = [
  { name: 'Parcel pod', mounts: 3, limit: 90, payload: 9, standing: 0, cost: 0, seals: 0 },
  { name: 'Cargo rails', mounts: 4, limit: 150, payload: 10, standing: 4, cost: 55, seals: 2 },
  { name: 'Guild registry', mounts: 4, limit: 220, payload: 11, standing: 10, cost: 110, seals: 5 },
  { name: 'Belly rack', mounts: 5, limit: 300, payload: 12, standing: 16, cost: 205, seals: 9 },
  { name: 'Channel permit', mounts: 5, limit: 390, payload: 13, standing: 24, cost: 265, seals: 14 },
  { name: 'Freight cradle', mounts: 6, limit: 480, payload: 14, standing: 32, cost: 330, seals: 20 },
  { name: 'Ridge charter', mounts: 6, limit: 600, payload: 15, standing: 40, cost: 420, seals: 26 },
  { name: 'Long-haul frame', mounts: 7, limit: 750, payload: 16, standing: 52, cost: 530, seals: 33 },
  { name: 'Independent berth', mounts: 8, limit: 980, payload: 17, standing: 60, cost: 680, seals: 41 },
];

export const PARTNERSHIPS = {
  cargo: { name: 'Channel cartage', detail: 'Two extra searches per paid solo passage.' },
  trade: { name: 'Guild counter', detail: 'Every completed order adds two standing.' },
  collection: { name: 'Survey station', detail: 'One extra chance at an echo on every solo scan.' },
  crew: { name: 'Archive seat', detail: 'Start with 75 standing and access to every fixer.' },
};
export const SEAL_PAY = 22;
export const SHARE_PRICE = 575;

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

// Packed kilograms include the canister or transit frame. Life is measured
// in working drops, independent of sharpenable edges and battery charges.
const ratings = {
  case: { kg: 3, life: 6 }, kit: { kg: 2, life: 5 },
  blade: { kg: 1, life: 5 }, stone: { kg: 1, life: 7 },
  scanner: { kg: 2, life: 6 }, watch: { kg: 1, life: 3 },
  guard: { kg: 2, life: 4 }, drive: { kg: 4, life: 7 },
};
export const CATALOG = Object.fromEntries([
  ...CASE_PRICES.map((price, i) => [`case/${i + 2}`, { name: `${i + 2}-slot case`, price }]),
  ...SUPPLY_KITS.map(({ limit, free, price }, i) => [`kit/${i}`,
    { name: `${limit}-dose kit`, price, detail: `${free} free doses of each chemical.` }]).slice(1),
  ...Object.entries(GEAR).flatMap(([family, list]) => Object.entries(list)
    .filter(([, item]) => item.price).map(([id, item]) => [`${family}/${id}`, item])),
].map(([key, item]) => {
  const [family] = key.split('/');
  const { kg, life } = ratings[family];
  return [key, { ...item, kg, life: item.refit ? 16 : life }];
}));

export const dropsLeft = (hold, key) => hold.life?.[key] ?? CATALOG[key].life;

// An upgrade rebuilds the fitted frame. It doesn't manufacture a spare.
export function rebuildFrame(state, kind, tier) {
  const run = state.slingback?.run;
  if (!run?.frames) return;
  run.frames = run.frames.filter((key) => !key.startsWith(kind + '/'));
  run.frames.push(kind + '/' + tier);
}

const hardware = Object.keys(CATALOG).filter((key) => Object.hasOwn(GEAR, key.split('/')[0]));
export const shipyard = hardware.filter((key) => CATALOG[key].refit);

export function shipyardPrice(hold, key) {
  return Math.ceil(CATALOG[key].price * (hold.plans?.includes(key) ? .5 : 1));
}

// A case or kit rebuilt from standard issue needs every intermediate tier.
export function replacementCost(hold, key) {
  const [family, tier] = key.split('/');
  if (family === 'case') return CASE_PRICES.slice(0, Number(tier) - 1).reduce((n, price) => n + price, 0);
  if (family === 'kit') return SUPPLY_KITS.slice(1, Number(tier) + 1).reduce((n, kit) => n + kit.price, 0);
  return shipyardPrice(hold, key);
}

export function commission(state, key) {
  const hold = holdFor(state);
  const item = CATALOG[key];
  requireRule(shipyard.includes(key) && !hold.gear.includes(key)
    && hold.refit >= item.refit && canSpendAboard(state, shipyardPrice(hold, key)),
    'Check the shipyard terms before commissioning this tool.');
  state.slingback.hold = { ...hold, coins: hold.coins - shipyardPrice(hold, key),
    plans: [...new Set([...(hold.plans ?? hold.gear.filter((id) => shipyard.includes(id))), key])], gear: [...hold.gear, key] };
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
  // Pods already in flight before frame tracking still own their fitted tools.
  if (!state.slingback.run.frames) {
    if (state.capacity > 1) frames.push(`case/${state.capacity}`);
    if (state.kitTier) frames.push(`kit/${state.kitTier}`);
  }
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
  const validJobs = (jobs = {}) => jobs && Object.entries(jobs).every(([id, tasks]) =>
    Object.hasOwn(PARTNERSHIPS, id) && tasks && Object.values(tasks).every((task) =>
      count(task?.progress) && (task.seen === undefined || Array.isArray(task.seen)
        && task.seen.every((key) => typeof key === 'string') && new Set(task.seen).size === task.progress)));
  const validLife = (life = {}, keys) => life && Object.entries(life).every(([key, n]) =>
    keys.includes(key) && count(n) && n > 0 && n <= CATALOG[key]?.life);
  requireRule(count(coins) && count(refit) && REFITS[refit] && count(seals)
    && Array.isArray(gear) && new Set(gear).size === gear.length && gear.every((key) => Object.hasOwn(CATALOG, key))
    && (!ship.hold.plans || Array.isArray(ship.hold.plans) && ship.hold.plans.every((key) => shipyard.includes(key)))
    && validLife(ship.hold.life, gear) && validLife(ship.run?.life, ship.run?.load?.gear ?? [])
    && validProgress(ranks) && validProgress(attempts) && validJobs(ship.hold.jobs)
    && Array.isArray(shares) && shares.every((id) => Object.hasOwn(PARTNERSHIPS, id)),
    'The ship locker could not be read. Your existing data is still on this device.');
  if (ship.plan) validateLoad(state, ship.plan);
}

export function prepareDrop(state, load = emptyLoad()) {
  const ship = state.slingback;
  const { run, hold } = ship;
  validateLoad(state, load);
  const life = { ...hold.life };
  run.life = {};
  for (const key of load.gear) {
    run.life[key] = dropsLeft(hold, key);
    delete life[key];
  }
  // Owners of commissions bought before the yard kept plans also qualify.
  const plans = hold.plans ?? hold.gear.filter((key) => shipyard.includes(key));
  ship.hold = { ...hold, plans, life, coins: hold.coins - load.coins, gear: hold.gear.filter((key) => !load.gear.includes(key)) };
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

export function settleFreight(state, entry, payload) {
  const hold = holdFor(state);
  const { run } = state.slingback;
  const load = run.load ?? emptyLoad();
  const rider = checkRider(riderFor(hold, entry.manifest), entry.stats);
  const earned = rider.met;
  const prize = earned ? gearFind(run.seed ^ 0xf877da6, Math.min(3, Math.floor(rider.number / 3))) : null;
  const gear = new Set(hold.gear);
  const life = { ...hold.life };
  const acquired = [];
  const renewed = [];
  let scrap = 0;
  const tools = payload.packed.filter((item) => item.key);
  const toolCount = tools.length;
  // A bonus tool is issued in orbit after the clerk checks the actual cargo.
  if (prize) tools.push({ key: prize, life: CATALOG[prize].life });
  for (const item of tools) {
    const { key } = item;
    if (gear.has(key)) {
      scrap += Math.floor(CATALOG[key].price / 4);
      if (item.life <= (life[key] ?? CATALOG[key].life)) continue;
      renewed.push(key);
    } else {
      gear.add(key);
      if (!item.mounted) acquired.push(key);
    }
    if (item.life < CATALOG[key].life) life[key] = item.life;
    else delete life[key];
  }
  const seals = Number(entry.score >= 50) + Number(Boolean(earned));
  const jobs = { ...hold.jobs };
  const ranks = { ...hold.ranks };
  const attempts = { ...hold.attempts };
  if (earned) {
    ranks[entry.manifest] = rider.number;
    delete attempts[entry.manifest];
    delete jobs[entry.manifest];
  } else {
    const progress = jobProgress(rider);
    if (Object.keys(progress).length) jobs[entry.manifest] = progress;
    if (entry.score >= 50) attempts[entry.manifest] = rider.attempts + 1;
  }
  const sealPay = seals * SEAL_PAY;
  const credit = entry.wallet + entry.aboardValue + scrap + entry.haulPay + entry.orderPay + sealPay;
  const coins = hold.coins + credit;
  entry.freight = { load, credit, sealPay, net: credit - load.coins, coins, scrap, acquired, seals, prize,
    rider, renewed, broken: payload.broken, tools: toolCount,
    toolKg: payload.toolKg, bay: payload.bay, kg: payload.kg, limit: payload.limit,
    left: payload.left.map(({ key, pearl, kg, value }) => key ? { key, kg } : { kind: pearl.appraisal.kind, kg, value }) };
  return { ...hold, coins, life, gear: [...gear], seals: hold.seals + seals, ranks, attempts, ...(Object.keys(jobs).length || hold.jobs ? { jobs } : {}) };
}
