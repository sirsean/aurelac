import { CATALOG, carriedGear, holdFor, podFor, settleFreight } from './freight.js';
import { pearlCredit } from './economy.js';
import { MANIFESTS, sealManifest } from './slingback.js';
import { requireRule } from './rules.js';

const canister = { Small: 1, Medium: 1, Large: 2 };

// Only IDs are saved on the weigh ticket. Always rebuild the weights, credits
// and remaining life from the flight, including on the final launch action.
export function weigh(state, excluded = state.slingback.run.ticket?.left ?? []) {
  const { run } = state.slingback;
  const items = [];
  const broken = [];
  const workingDrop = state.receipts.length > 0 || !!state.activity;
  function tool(key, id, salvage = false) {
    const spec = CATALOG[key];
    const mounted = !salvage && run.life?.[key] !== undefined;
    const life = mounted ? run.life[key] - Number(workingDrop) : spec.life;
    if (!life) broken.push(key);
    else items.push({ id, key, mounted, life, salvage, kg: spec.kg, value: spec.price });
  }
  for (const key of carriedGear(state)) tool(key, 'tool/' + key);
  for (const trip of state.receipts) {
    if (trip.salvage) tool(trip.salvage, 'wreck/' + trip.id, true);
    if (trip.extraSalvage) tool(trip.extraSalvage, 'tender/' + trip.id, true);
  }
  for (const pearl of Object.values(state.pearls)) {
    if (pearl.status !== 'dealer' && pearl.status !== 'kept') continue;
    items.push({ id: 'pearl/' + pearl.id, pearl, kg: canister[pearl.appraisal.size] ?? 2, value: pearlCredit(pearl) });
  }
  requireRule(Array.isArray(excluded), 'Choose freight from this flight.');
  const skip = new Set(excluded);
  const left = items.filter((item) => skip.has(item.id));
  requireRule(left.length === excluded.length, 'Check the items on your weigh ticket.');
  const packed = items.filter((item) => !skip.has(item.id));
  const kg = packed.reduce((total, item) => total + item.kg, 0);
  const toolKg = packed.reduce((total, item) => total + (item.key ? item.kg : 0), 0);
  // Keep the lift allowance promised to pods already on the ground.
  const bay = run.budget ? podFor(state).payload : 13 + 2 * holdFor(state).refit;
  const rack = !run.budget && run.manifest === 'collection' ? 16 : MANIFESTS[run.manifest].allowance ?? 0;
  const limit = bay + rack;
  const excess = Math.max(0, toolKg - bay, kg - limit);
  return { items, packed, broken, left, kg, limit, toolKg, bay, rack, excess };
}

export function quote(state, payload, reason) {
  const aboard = payload.packed.filter((item) => item.pearl).map((item) => item.pearl);
  const entry = sealManifest(state, reason, aboard);
  entry.salvage = payload.packed.filter((item) => item.salvage).map((item) => item.key);
  const hold = settleFreight(state, entry, payload);
  return { entry, hold };
}

// Packing shortcuts offer editable suggestions. Value a worn tool by its
// remaining service life and avoid hauling spare copies ahead of real finds.
export function suggestFreight(state, payload, priority) {
  const seen = new Set(holdFor(state).gear);
  const keepKinds = new Set();
  const items = [...payload.items].sort((a, b) => (b.life ?? 0) - (a.life ?? 0) || b.value - a.value);
  const ranked = items.map((item) => {
    const { key, value, life, kg, pearl } = item;
    let tier = 0;
    let density = value / kg;
    if (key) {
      const duplicate = seen.has(key);
      seen.add(key);
      density *= duplicate ? .25 : life / CATALOG[key].life;
      if (!duplicate && priority === 'tools') tier = 1;
      // A collector needs an advanced scanner again to pursue the remaining kinds.
      if (priority === 'collection' && (CATALOG[key].refit || key.startsWith('scanner/') && value >= CATALOG['scanner/prism'].price)) tier = 2;
    } else if (priority === 'collection') {
      if (!keepKinds.has(pearl.appraisal.kind)) tier = 1;
      keepKinds.add(pearl.appraisal.kind);
    }
    return { item, tier, density };
  });
  let room = payload.limit;
  let toolRoom = payload.bay;
  const left = [];
  for (const { item } of ranked.sort((a, b) => b.tier - a.tier || b.density - a.density)) {
    if (item.kg > room || (item.key && item.kg > toolRoom)) left.push(item.id);
    else {
      room -= item.kg;
      if (item.key) toolRoom -= item.kg;
    }
  }
  return left;
}
