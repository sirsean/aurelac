// Test pilots use the same public actions and clues a human would see.
import { checkRider, riderFor } from '../src/career/riders.js';
import { PARTNERSHIPS, SHARE_PRICE, REFITS, CATALOG, holdFor, podFor, inStock, shipyard, shipyardPrice } from '../src/career/freight.js';
import { charges, canBlock, DETOUR } from '../src/career/roads.js';
import { flightStats, remainingWindow } from '../src/career/slingback.js';
import { ownsGear } from '../src/career/economy.js';

export function prepareFlight(run, action) {
  let hold = holdFor(run.state);
  const next = REFITS[hold.refit + 1];
  if (next && hold.coins >= next.cost + 50 && hold.seals >= next.seals) {
    action(run, 'refitPod');
    hold = holdFor(run.state);
  }
  const plans = shipyard.filter((key) => !hold.gear.includes(key) && hold.refit >= CATALOG[key].refit
    && hold.coins > shipyardPrice(hold, key) + 250 && (run.profile !== 'crew' || key.startsWith('drive/')));
  if (plans.length) {
    action(run, 'commission', { key: plans[0] });
    hold = holdFor(run.state);
  }
  if (hold.refit === REFITS.length - 1 && hold.coins > SHARE_PRICE + 300) {
    const preferred = { bulk: 'cargo', orders: 'trade', crew: 'crew', collector: 'collection' }[run.profile];
    const manifest = [preferred, ...Object.keys(PARTNERSHIPS)].find((key) => key && !hold.shares?.includes(key));
    if (manifest) action(run, 'buyShare', { manifest });
    hold = holdFor(run.state);
  }
  const pod = podFor(run.state);
  const gear = [];
  const priorities = {
    bulk: run.cover ? ['case', 'kit', 'watch', 'guard', 'drive', 'scanner', 'blade', 'stone']
      : ['case', 'kit', 'drive', 'scanner', 'blade', 'stone'],
    collector: ['scanner', 'case', 'watch', 'kit', 'guard', 'drive', 'blade', 'stone'],
    crew: ['blade', 'stone', 'drive'],
    orders: ['scanner', 'case', 'kit', 'guard', 'drive', 'watch', 'blade', 'stone'],
    mixed: ['case', 'scanner', 'kit', 'watch', 'drive', 'guard', 'blade', 'stone'],
  };
  for (const kind of priorities[run.profile]) {
    const item = hold.gear.filter((key) => key.startsWith(kind + '/')).sort((a, b) => CATALOG[b].price - CATALOG[a].price)[0];
    if (item && gear.length < pod.mounts) gear.push(item);
  }
  const budget = { crew: 0, bulk: 75, collector: 230, mixed: 170, orders: 145 }[run.profile];
  return { coins: Math.min(hold.coins, pod.limit, budget), gear };
}

export function invest(run, action) {
  const { state, profile } = run;
  const ship = holdFor(state);
  const shopping = {
    crew: ['blade', 'stone', 'drive'],
    bulk: run.cover ? ['watch', 'guard', 'drive', 'scanner', 'blade'] : ['drive', 'scanner', 'blade'],
    orders: ['scanner', 'guard', 'drive', 'watch'],
    collector: ['scanner', 'watch', 'guard', 'drive'],
    mixed: ['watch', 'scanner', 'drive', 'guard', 'blade'],
  }[profile];
  for (const kind of shopping) {
    if ((kind === 'watch' || kind === 'guard') && state.gear[kind]) continue;
    const equipped = CATALOG[kind + '/' + state.gear[kind]]?.price ?? 0;
    const better = Object.keys(CATALOG).filter((key) => {
      const [family, id] = key.split('/');
      if (kind !== family || CATALOG[key].price <= equipped) return false;
      if (ownsGear(state, kind, id)) return true;
      if (ship.gear.includes(key) || !inStock(state, kind, id)) return false;
      return state.wallet >= CATALOG[key].price + 45 && remainingWindow(state) >= 12;
    }).sort((a, b) => CATALOG[b].price - CATALOG[a].price);
    if (better.length) {
      action(run, 'equip', { kind, id: better[0].split('/')[1], buy: true });
      return;
    }
  }
}

export function considerSweep(run, route, action) {
  if (route && route !== 'local' && charges(run.state, 'watch') &&
      (route !== 'flats' || run.profile === 'collector' || run.cover)) action(run, 'sweep');
}

export function crossing(run, action) {
  const trip = run.state.activity;
  const incident = trip?.incident;
  if (!incident) return;
  const { coins, pearl, gear } = incident;
  const cost = pearl ? run.state.pearls[pearl].offer : Infinity;
  const choice = gear ? 'gear' : !pearl || coins >= 15 && coins < cost ? 'coins' : 'pearl';
  const loss = gear ? CATALOG[gear].price : choice === 'coins' ? coins : cost;
  const detour = remainingWindow(run.state) >= DETOUR && loss > (run.profile === 'collector' ? 32 : 85);
  action(run, 'crossRoad', { choice: canBlock(run.state) ? 'block' : detour && (run.cover || run.profile !== 'bulk') ? 'detour' : choice });
}

export function recordFlight(run, entry) {
  const hold = holdFor(run.state);
  return {
    seconds: Math.round(run.clock), budget: entry.budget, board: entry.reason,
    orders: entry.stats.orderKinds, sales: entry.stats.sales, fixers: entry.stats.fixers,
    toolKg: entry.freight.toolKg, bay: entry.freight.bay, tools: entry.freight.tools, weight: entry.freight.kg, limit: entry.freight.limit, broken: entry.freight.broken,
    discarded: entry.freight.left, cargo: entry.cargo.length, premium: entry.premium,
    haulPay: entry.haulPay, scrap: entry.freight.scrap, purchases: entry.gearInvestment,
    kit: entry.freight.load.gear, stake: entry.freight.load.coins,
    id: entry.id, manifest: entry.manifest, score: entry.score, net: entry.freight.net, coins: hold.coins,
    shares: hold.shares?.length ?? 0, yard: hold.gear.filter((key) => shipyard.includes(key)).length, items: hold.gear.length, gained: entry.freight.acquired, refit: hold.refit, seals: hold.seals,
    ranks: hold.ranks, rider: entry.freight.rider, salvage: entry.salvage.length, sweeps: entry.sweeps,
    hazards: entry.incidents.map((i) => i.choice), attempts: entry.attempts, outings: entry.outings.length,
    spent: Object.values(entry.costs).reduce((a, b) => a + b, 0), channel: entry.stats.channel, grades: entry.grades,
    lost: entry.incidents.reduce((n, i) => n + (i.choice === 'coins' ? i.coins : i.choice === 'pearl'
      ? i.offer : i.choice === 'gear' ? CATALOG[i.gear].price : 0), 0),
    size: Buffer.byteLength(JSON.stringify(run.state)),
  };
}

export function priority(state) {
  const stats = flightStats(state);
  const rider = riderFor(holdFor(state), state.slingback.run.manifest);
  return checkRider(rider, stats).tasks.find(({ progress, target }) => progress < target);
}
