import { crewRoll } from './contracts.js';
import { GUARDS, WATCHES } from './equipment.js';
import { CATALOG, carriedGear, gearFind, holdFor } from './freight.js';
import { ROUTES } from './content.js';
import { gearList } from './economy.js';
import { requireRule } from './rules.js';

const risk = { local: 0, flats: .13, deep: .24, vermilion: .31, blackridge: .38, channel: .56 };
export const roadNames = { spores: 'Corrosive spores', bandits: 'Bandit patrol' };
export const DETOUR = 18;

export function roadRisk(route) {
  return risk[route] >= .5 ? 'Extreme' : risk[route] >= .3 ? 'High' : risk[route] >= .2 ? 'Moderate' : 'Low';
}

export function canChart(state, route) {
  return !state.slingback?.run || !route.refit || holdFor(state).refit >= route.refit;
}

// The chart is fixed for one departure. Separate draws ensure that peeking,
// buying goods or changing the selected site cannot move a patrol or wreck.
function roadSeed(state) {
  return state.slingback.run.seed ^ Math.imul(state.receipts.length + 1, 0x651aff13);
}

function danger(state, route) {
  const seed = roadSeed(state) ^ Math.imul(Object.keys(risk).indexOf(route) + 1, 0x3774817);
  const chance = risk[route];
  const draw = crewRoll(seed);
  return draw >= chance ? null : draw < chance / 2 ? 'spores' : 'bandits';
}

export function charges(state, kind) {
  const run = state.slingback?.run;
  const watch = kind === 'watch';
  const item = watch ? WATCHES[state.gear.watch] : GUARDS[state.gear.guard];
  return Math.max(0, (item?.charges ?? 0) - (run?.[watch ? 'sweeps' : 'blocks'] ?? 0));
}

export function sweep(state) {
  const run = state.slingback?.run;
  requireRule(run && !run.readings && charges(state, 'watch'), 'No fresh sweep available for this passage.');
  run.readings = Object.fromEntries(Object.keys(risk).map((id) => [id, danger(state, id)]));
  run.sweeps = (run.sweeps ?? 0) + 1;
}

export function wreckSite(state) {
  if (!state.slingback?.run) return null;
  const seed = roadSeed(state);
  const sites = Object.keys(risk).filter((id) => risk[id] && canChart(state, ROUTES[id]));
  return crewRoll(seed ^ 0x95ce3a6) < .58 ? sites[Math.floor(crewRoll(seed ^ 0x1bd5501) * sites.length)] : null;
}

export function commitRoad(state) {
  const { run } = state.slingback;
  const trip = state.activity;
  if (trip.kind === 'solo') {
    trip.danger = danger(state, trip.route);
    if (trip.danger && state.gear.guard === 'tender') trip.extraSalvage = gearFind(roadSeed(state) ^ 0x9092f12, 3);
    if (trip.route === wreckSite(state)) {
      const grade = { flats: 0, deep: 1, vermilion: 1, blackridge: 2, channel: 3 }[trip.route];
      trip.salvage = gearFind(roadSeed(state) ^ 0x3f03117, grade);
    }
  }
  delete run.readings;
}

export function exposedTool(state) {
  return carriedGear(state).sort((a, b) => CATALOG[b].price - CATALOG[a].price)[0];
}

export function roadIncident(state) {
  const trip = state.activity;
  if (!trip.danger || !trip.scanned?.length || trip.incident) return false;
  const incident = { danger: trip.danger };
  if (trip.danger === 'spores') {
    incident.gear = exposedTool(state);
    if (!incident.gear) return false;
  } else {
    incident.coins = Math.ceil(state.wallet * .55);
    incident.pearl = [...trip.cargo].sort((a, b) => state.pearls[b].offer - state.pearls[a].offer)[0];
    if (!incident.coins && !incident.pearl) return false;
  }
  trip.incident = incident;
  return true;
}

export function canBlock(state) {
  const guard = GUARDS[state.gear.guard];
  return charges(state, 'guard') > 0 && (!guard.against || guard.against === state.activity.incident.danger);
}

function destroy(state, key) {
  const [kind, id] = key.split('/');
  const run = state.slingback.run;
  // Rebuying the same model later on the surface gives a fresh tool.
  if (run.life) delete run.life[key];
  if (kind === 'case' || kind === 'kit') {
    run.frames = (run.frames ?? []).filter((item) => item !== key);
    const tiers = run.frames.filter((item) => item.startsWith(kind + '/')).map((item) => Number(item.split('/')[1]));
    if (kind === 'case') state.capacity = Math.max(1, ...tiers);
    else state.kitTier = Math.max(0, ...tiers);
    return;
  }
  if (kind === 'blade') delete state.gear.blades[id];
  else state.gear[gearList(kind)] = state.gear[gearList(kind)].filter((item) => item !== id);
  if (state.gear[kind] === id) {
    const backup = { blade: 'basic', scanner: 'hand', stone: 'basic' }[kind];
    if (backup) state.gear[kind] = backup;
    else delete state.gear[kind];
  }
}

export function resolveRoad(state, choice, remaining) {
  const trip = state.activity;
  const incident = trip?.incident;
  const run = state.slingback?.run;
  requireRule(run && incident && !incident.choice, 'This crossing has already been resolved.');
  if (choice === 'detour' && remaining >= DETOUR) {
    run.costs.detour = (run.costs.detour ?? 0) + DETOUR;
  } else if (choice === 'block' && canBlock(state)) {
    run.blocks = (run.blocks ?? 0) + 1;
  } else if (choice === 'gear' && incident.gear) {
    destroy(state, incident.gear);
  } else if (choice === 'coins' && incident.coins && (!incident.pearl || incident.coins >= 15)) {
    state.wallet -= incident.coins;
  } else if (choice === 'pearl' && incident.pearl) {
    const pearl = state.pearls[incident.pearl];
    incident.offer = pearl.offer;
    incident.kind = pearl.appraisal.kind;
    pearl.status = 'stolen';
    state.journal[pearl.id].disposition = 'Stolen on the road';
    trip.cargo = trip.cargo.filter((id) => id !== pearl.id);
  } else requireRule(false, 'Choose an available way through.');
  incident.choice = choice;
}
