import { clamp } from '../geometry.js';
import { createSpecimen } from '../specimen.js';
import { createHarvest } from '../harvest.js';
import { nodeFor } from '../nodes.js';
import {
  CASE_PRICES, CHEMICALS, CONDITIONS, CONTRACTS, FAMILIES, GRADES,
  ORDERS, ROUTES, SUPPLY_KITS, routeSearches, supplyKit,
} from './content.js';
import { eligibleForOrder, GEAR, gradeOf, offerFor, orderReward, ownsGear, vacantOrderSlots } from './economy.js';
import { pickPearlKind } from './pearls.js';
import { SCANNERS, cellName, cellWear, markCell, scannerFor, surveyChance, surveyFamilies, terrainAt, visibleCandidates } from './survey.js';
import { liftPenalty, muster, patronOffer, rotateCrew, shiftTotals, surveyGrades } from './contracts.js';
import { LIFT_WINDOW, liftRadius, replayLift } from './lift.js';
import { BENCH_QUOTAS, MANIFESTS, MINIMUM_PASSAGE_WINDOW, missionCharge, newSlingback, passagePossible, passageUnits,
  recordMissionAction, remainingWindow } from './slingback.js';
import { buyShare, commission, grantGear, holdFor, inStock, prepareDrop, refitPod, rebuildFrame, validateLoad } from './freight.js';
import { weigh, quote } from './payload.js';
import { canChart, commitRoad, resolveRoad, roadIncident, sweep } from './roads.js';
import { CareerRuleError, requireRule } from './rules.js';

export { CareerRuleError };
export { shiftTotals } from './contracts.js';

export const CAREER_VERSION = 2;

const valid = (object, key) => Object.hasOwn(object, key);

export function emptyStock() {
  return Object.fromEntries(Object.keys(CHEMICALS).map((chemical) => [
    chemical, Object.fromEntries(Object.keys(GRADES).map((grade) => [grade, 0])),
  ]));
}

function random(source) {
  source.rng = (Math.imul(source.rng, 1664525) + 1013904223) >>> 0;
  return source.rng / 4294967296;
}

export function familyIndex(weights, roll) {
  const value = roll * 100;
  return value < weights[0] ? 0 : value < weights[0] + weights[1] ? 1 : 2;
}

function forecast(state, route) {
  const conditions = Object.keys(CONDITIONS);
  const condition = conditions[Math.floor(random(state) * conditions.length)];
  return { condition, remark: Math.floor(random(state) * 2), route };
}

export function restoreHuntingFields(state) {
  state.orders ??= state.order ? [state.order] : [];
  delete state.order;
  state.surveyCount ??= 0;
  state.grounds ??= {};
  state.gear.scanner ??= 'hand';
  state.gear.scanners ??= ['hand'];
  state.crewBoard ??= muster(state);
  state.standingDebt ??= 0;
  const extra = { rng: (state.rng ^ 0x851fa638) >>> 0 };
  for (const route of Object.keys(ROUTES)) state.offers[route] ??= forecast(extra, route);
  return state;
}

export function createCareer(seed = (Math.random() * 0x100000000) >>> 0) {
  const state = {
    version: CAREER_VERSION, revision: 0, rng: seed >>> 0, serial: 0,
    wallet: 0, reputation: 0, capacity: 1, kitTier: 0, soloTrips: 0,
    settings: { sound: true, haptics: true },
    gear: { blade: 'basic', stone: 'basic', blades: { basic: 0 }, stones: ['basic'] },
    locker: emptyStock(), offers: {}, pearls: {}, journal: {}, receipts: [],
    activity: null, orders: [], orderSerial: 0, goal: null, legacy: null,
  };
  for (const route of ['local', 'flats', 'deep']) state.offers[route] = forecast(state, route);
  return restoreHuntingFields(state);
}

function materialize(activity, family, guaranteed = false) {
  const seeds = FAMILIES[family].seeds;
  const profileRoll = random(activity);
  const presentationRoll = random(activity);
  const presentation = guaranteed ? 'broad'
    : presentationRoll < 0.46 ? 'broad' : presentationRoll < 0.78 ? 'tight' : 'buried';
  const seed = guaranteed ? 107
    : family === 0 && presentation === 'tight' ? 154 : seeds[Math.floor(profileRoll * seeds.length)];
  const node = nodeFor(seed);
  const amberRoll = random(activity);
  const clarityRoll = random(activity);
  const layoutSeed = (random(activity) * 4294967296) >>> 0;
  const pattern = (random(activity) * 4294967296) >>> 0;
  const undercoatRoll = random(activity);
  const depth = guaranteed ? 'amber' : amberRoll < FAMILIES[family].deep ? 'deep'
    : amberRoll > 0.85 && family < 2 ? 'pale' : 'amber';
  const amberDepth = depth === 'deep' ? 84 + Math.floor(clarityRoll * 13)
    : depth === 'pale' ? 32 + Math.floor(clarityRoll * 15) : 58 + Math.floor(clarityRoll * 20);
  const ground = ROUTES[activity.route] ?? ROUTES[activity.contract === 'jeweler' ? 'deep' : 'local'];
  const kind = guaranteed ? 'amber' : pickPearlKind(
    ground.pearls[family], pattern, SCANNERS[activity.scanner]?.rare ?? 1,
  );
  return {
    id: `${activity.id}/${++activity.sequence}`, seed, layoutSeed, pattern, family, presentation,
    condition: activity.condition, route: activity.route ?? null, contract: activity.contract ?? null,
    shell: node.shell.art, intrinsic: { ...node.pearl, kind, depth, amberDepth },
    ...(activity.scanned ? { cell: activity.lastCell, scanner: activity.scanner } : {}),
    undercoatPatch: !guaranteed && undercoatRoll < 0.28 ? pattern % 11 : -1,
  };
}

function recordEncounter(state, encounter) {
  state.journal[encounter.id] = { ...encounter, activity: state.activity.id, outcome: 'Observed' };
  return encounter;
}

function drawNode(state, weights, guaranteed = false) {
  const family = familyIndex(weights, random(state.activity));
  return recordEncounter(state, materialize(state.activity, guaranteed ? 0 : family, guaranteed));
}

export function createEncounterBench(state, encounter, now) {
  return {
    version: 1, id: encounter.id,
    specimen: createSpecimen(encounter),
    harvest: createHarvest(encounter.seed, encounter),
    blade: {
      shortPass: Boolean(state.slingback?.run?.budget),
      wear: state.gear.blades[state.gear.blade], grade: state.gear.blade, stone: state.gear.stone,
    },
    clock: 0, wall: now,
  };
}

function port(state) {
  requireRule(!state.activity && !state.legacy, 'Finish or leave your current work before booking or buying.');
}

function spend(state, amount) {
  requireRule(state.wallet >= amount, 'You need more coins for this.');
  state.wallet -= amount;
}

function transferKit(state, requested = {}) {
  const packed = emptyStock();
  const { limit, free } = supplyKit(state);
  for (const chemical of Object.keys(CHEMICALS)) {
    const issue = requested[chemical]?.basic ?? free;
    requireRule(Number.isInteger(issue) && issue >= 0 && issue <= free, `Choose up to ${free} free doses per chemical.`);
    packed[chemical].basic = issue;
    for (const grade of ['standard', 'premium']) {
      const count = requested[chemical]?.[grade] ?? 0;
      requireRule(Number.isInteger(count) && count >= 0 && count <= state.locker[chemical][grade],
        'That dose is no longer in your locker.');
      packed[chemical][grade] = count;
      state.locker[chemical][grade] -= count;
    }
    requireRule(Object.values(packed[chemical]).reduce((sum, dose) => sum + dose, 0) <= limit,
      `Only ${limit} doses of each chemical fit in this kit.`);
  }
  return packed;
}

function newActivity(state, kind) {
  random(state);
  const progress = goalProgress(state);
  return {
    id: `${kind}-${++state.serial}`, kind, rng: state.rng, sequence: 0, candidate: null,
    working: null, selected: { diffuser: 'basic', fazer: 'basic' }, used: emptyStock(),
    decisions: [], trackedGoal: progress && {
      rule: structuredClone(state.goal), before: progress.current, target: progress.target, caption: progress.caption,
    },
  };
}

function settledGoal(state, activity) {
  const goal = activity.trackedGoal;
  return goal ? { ...goal, after: goalProgress(state, goal.rule).current } : null;
}

function changeStanding(state, delta) {
  const repaid = Math.min(Math.max(0, delta), state.standingDebt);
  state.standingDebt -= repaid;
  state.reputation = clamp(state.reputation + delta - repaid, 0, 100);
  return repaid;
}

function finishSolo(state) {
  const trip = state.activity;
  if (roadIncident(state)) return;
  const used = trip.used;
  for (const chemical of Object.keys(CHEMICALS)) {
    for (const grade of ['standard', 'premium']) state.locker[chemical][grade] += trip.packed[chemical][grade];
  }
  for (const id of trip.cargo) state.pearls[id].status = 'dealer';
  state.receipts.push({
    id: trip.id, kind: 'solo', route: trip.route, terms: trip.terms, condition: trip.condition, seed: trip.seed,
    capacity: trip.capacity ?? state.capacity,
    ...(trip.incident ? { incident: trip.incident } : {}),
    ...(trip.salvage && trip.cargo.length ? { salvage: trip.salvage } : {}),
    ...(trip.extraSalvage && trip.cargo.length >= 3 ? { extraSalvage: trip.extraSalvage } : {}),
    packing: trip.outbound, used, finds: trip.cargo, searches: trip.terms.searches - trip.remaining,
    decisions: trip.decisions, gross: trip.cargo.reduce((sum, id) => sum + state.pearls[id].offer, 0),
    realized: 0, trackedGoal: settledGoal(state, trip),
    ...(state.slingback?.run ? { windowUnits: trip.windowStart - remainingWindow(state) } : {}),
  });
  state.activity = null;
  state.offers[trip.route] = forecast(state, trip.route);
  rotateCrew(state);
}

function finishShift(state) {
  const shift = state.activity;
  closeCandidates(state, shift);
  const results = shift.results;
  const totals = shiftTotals(shift.terms, results);
  const oldRep = state.reputation;
  state.wallet += totals.pay;
  const standingRepaid = changeStanding(state, totals.rep);
  const standing = shift.terms.rep;
  const notable = [...results].sort((a, b) => Math.abs(standing[b.grade]) - Math.abs(standing[a.grade])
    || standing[a.grade] - standing[b.grade])[0];
  state.receipts.push({
    id: shift.id, kind: 'crew', contract: shift.contract, terms: shift.terms, seed: shift.seed,
    totals, reputationChange: state.reputation - oldRep, standingRepaid, results, notable: notable?.id ?? null,
    decisions: shift.decisions, trackedGoal: settledGoal(state, shift),
    award: patronOffer(shift.terms, results, shift.seed),
    ...(state.slingback?.run ? { windowUnits: shift.windowStart - remainingWindow(state) } : {}),
  });
  state.activity = null;
  rotateCrew(state);
}

function updateQueue(state, now) {
  const shift = state.activity;
  if (shift.quota ? shift.results.length >= shift.quota : now >= shift.endAt) finishShift(state);
  else {
    shift.candidate = drawNode(state, shift.terms.weights);
    shift.alternates = Array.from({ length: (shift.terms.pads ?? 1) - 1 }, () => drawNode(state, shift.terms.weights));
  }
}

function recordSupplyNotes(discovery, activity, bench) {
  if (activity.kind !== 'solo') return;
  const dryTear = bench.specimen.attachments.some(({ tear }) => tear === 'dry');
  const { harvest } = bench;
  const untreated = (harvest.stage === 'pearl' || harvest.stage === 'stored' && !harvest.rupture)
    && harvest.pearl.coating.some(({ amount, treatment }) => amount > 0 && treatment < 1);
  const needsSupply = { diffuser: dryTear, fazer: untreated };
  const shortages = Object.keys(CHEMICALS).filter((chemical) =>
    !Object.values(activity.packed[chemical]).some(Boolean)
    && (bench.supplyShortages?.includes(chemical) || needsSupply[chemical]));
  if (dryTear) discovery.dryTear = true;
  if (untreated) discovery.untreatedCoating = true;
  if (shortages.length) discovery.supplyShortages = shortages;
}

function finishNode(state, bench, now) {
  const activity = state.activity;
  const { encounter } = activity.working;
  const id = encounter.id;
  const { appraisal, rupture } = bench.harvest;
  const grade = gradeOf(appraisal);
  const discovery = state.journal[id];
  discovery.outcome = grade;
  discovery.appraisal = appraisal;
  discovery.injury = rupture?.wound ?? null;
  recordSupplyNotes(discovery, activity, bench);
  if (activity.kind === 'solo' && grade !== 'ruined') {
    state.pearls[id] = {
      id, seed: encounter.seed, origin: 'solo', route: activity.route, trip: activity.id, discovery: id,
      status: 'cargo', offer: offerFor(appraisal), appraisal,
    };
    activity.cargo.push(id);
  } else if (activity.kind === 'crew') {
    activity.results.push({ id, grade, family: encounter.family });
  }
  activity.working = null;
  if (activity.kind === 'crew') updateQueue(state, now);
}

function abandon(state) {
  const activity = state.activity;
  if (!activity.working) return;
  const id = activity.working.encounter.id;
  activity.decisions.push('Abandoned a working specimen');
  const { bench } = activity.working;
  const { rupture } = bench.harvest;
  const discovery = state.journal[id];
  discovery.outcome = activity.kind === 'crew' || rupture ? 'ruined' : 'Abandoned';
  discovery.injury = rupture?.wound ?? 'Work stopped before the specimen was packed.';
  recordSupplyNotes(discovery, activity, bench);
  if (activity.kind === 'crew') activity.results.push({ id, grade: 'ruined' });
  activity.working = null;
}

function updateWear(state, bench) {
  requireRule(bench && Number.isFinite(bench.blade?.wear), 'The bench snapshot is unavailable.');
  state.gear.blades[state.gear.blade] = clamp(bench.blade.wear);
}

function ownsPearl(state, id) {
  const pearl = state.pearls[id];
  requireRule(pearl && ['dealer', 'kept'].includes(pearl.status), 'That pearl is no longer available.');
  return pearl;
}

function currentSettlement(state, id) {
  port(state);
  const receipt = state.receipts.at(-1);
  requireRule(receipt?.id === id && receipt.kind === 'crew' && receipt.terms.role === 'harvest',
    'This haul has already left the tally room.');
  return receipt;
}

function takeContractPearl(state, receipt, id, origin) {
  const find = state.journal[id];
  state.pearls[id] = {
    id, seed: find.seed, origin, route: find.route, crewReceipt: receipt.id, discovery: id,
    status: 'kept', offer: offerFor(find.appraisal), appraisal: find.appraisal,
  };
  find.disposition = origin === 'gift' ? 'Awarded by crew' : 'Lifted from tally';
  if (receipt.trackedGoal?.rule.type === 'order') {
    const goal = receipt.trackedGoal;
    goal.after = goalProgress(state, goal.rule).current;
  }
}

function settleLift(state, receipt, outcome) {
  const { pearl, penalty } = receipt.lift;
  const loss = outcome === 'caught' ? penalty : 0;
  const owed = Math.max(0, loss - state.reputation);
  state.reputation = Math.max(0, state.reputation - loss);
  state.standingDebt += owed;
  receipt.lift = { pearl, outcome, loss, owed, penalty };
  if (outcome === 'lifted') takeContractPearl(state, receipt, pearl, 'lifted');
  if (outcome === 'caught' && receipt.trackedGoal?.rule.type === 'crew') {
    const goal = receipt.trackedGoal;
    goal.after = goalProgress(state, goal.rule).current;
  }
}

function checkTallyRoom(state) {
  requireRule(state.receipts.at(-1)?.lift?.outcome !== 'attempting', 'Finish the attempt in the tally room.');
}

function sell(state, pearl, proceeds, status = 'sold', saleStanding = true) {
  const receipt = state.receipts.find(({ id }) => id === pearl.trip);
  const goal = receipt?.trackedGoal;
  const before = goal && goal.rule.type !== 'order' ? goalProgress(state, goal.rule).current : null;
  pearl.status = status;
  pearl.proceeds = proceeds;
  state.wallet += proceeds;
  if (saleStanding && pearl.origin === 'solo' && ['sound', 'pristine'].includes(gradeOf(pearl.appraisal))) {
    changeStanding(state, 1);
  }
  const discovery = state.journal[pearl.discovery];
  if (discovery) discovery.disposition = status;
  if (receipt) {
    receipt.realized += proceeds;
    if (before !== null) {
      const gained = goalProgress(state, goal.rule).current - before;
      goal.after = Math.min(goal.target, goal.after + gained);
    }
  }
}

function issueOrder(state, slot, previous) {
  const keys = Object.keys(ORDERS).filter((key) => ORDERS[key].slot === slot);
  const start = previous ? keys.indexOf(previous) + 1 : 0;
  const template = [...keys.slice(start), ...keys.slice(0, start)]
    .find((key) => state.reputation >= (ORDERS[key].required ?? 0));
  return { id: `order-${++state.orderSerial}`, template };
}

function postOrders(state) {
  for (const slot of vacantOrderSlots(state)) state.orders.push(issueOrder(state, slot));
}

function replaceOrder(state, order) {
  const slot = ORDERS[order.template].slot;
  const next = issueOrder(state, slot, order.template);
  if (next.template) state.orders[state.orders.indexOf(order)] = next;
  else state.orders = state.orders.filter((item) => item !== order);
  postOrders(state);
}

function closeCandidates(state, activity, taken) {
  for (const node of visibleCandidates(activity)) {
    if (node.id !== taken) state.journal[node.id].outcome = 'Passed';
  }
  activity.candidate = null;
  activity.alternates = [];
}

export function goalProgress(state, goal = state.goal) {
  if (!goal) return null;
  if (goal.type === 'case') return goal.capacity <= state.capacity
    ? { current: goal.price, target: goal.price, caption: `${goal.capacity}-slot case installed` }
    : { current: Math.min(state.wallet, goal.price), target: goal.price, caption: `Save for a ${goal.capacity}-slot case` };
  if (goal.type === 'crew') {
    const job = CONTRACTS[goal.id];
    return { current: Math.min(state.reputation, job.required), target: job.required, caption: `Earn an invitation to ${job.name}` };
  }
  if (goal.type === 'order') {
    const order = goal.order;
    const terms = ORDERS[order.template];
    const count = goal.fulfilled ? terms.count : Object.values(state.pearls).filter((pearl) => eligibleForOrder(pearl, order)).length;
    return { current: Math.min(count, terms.count), target: terms.count, caption: terms.name };
  }
  return null;
}

function replaceCareer(state, replacement) {
  for (const key of Object.keys(state)) if (!valid(replacement, key)) delete state[key];
  Object.assign(state, replacement);
}

function returnToFreighter(state, reason) {
  const ship = state.slingback;
  const receipt = state.receipts.at(-1);
  if (receipt?.award?.status === 'offered') {
    state.wallet += receipt.award.coins;
    receipt.award.status = 'coins';
  }
  const payload = weigh(state);
  if (payload.excess) {
    requireRule(!ship.run.ticket, 'The pod is over its return weight.');
    ship.run.ticket = { reason, left: [] };
    return;
  }
  const { entry, hold } = quote(state, payload, reason);
  const settings = state.settings;
  const revision = state.revision;
  replaceCareer(state, { ...ship.parked, settings, revision,
    slingback: { serial: ship.serial, hold, log: [...ship.log, entry], arrival: entry.id } });
}

function launchIfWindowClosed(state) {
  const window = remainingWindow(state);
  if (window >= MINIMUM_PASSAGE_WINDOW || state.activity?.incident || state.activity?.working || state.receipts.at(-1)?.lift?.outcome === 'attempting') return;
  if (state.activity) {
    // A survey report is already paid for by its scan.
    if (window || state.activity.terms.role === 'scout' && state.activity.candidate) return;
    if (state.activity.kind === 'solo') {
      closeCandidates(state, state.activity);
      finishSolo(state);
      if (state.activity?.incident) return;
    } else finishShift(state);
  }
  const { run } = state.slingback;
  const receipt = state.receipts.at(-1);
  // Keep the last paid tally accessible while a lamp is still lit. The
  // clerk holds boarding for the dealer or crew, never for another trip.
  const tally = receipt?.kind === 'crew' && receipt.terms.role === 'harvest' && receipt.results.length;
  const dispatch = run.manifest === 'trade' && receipt?.finds?.length;
  if (window > 0 && (run.lastCall || tally || dispatch)) {
    run.lastCall = true;
    return;
  }
  run.costs.standby += window;
  returnToFreighter(state, 'window');
}

const actions = {
  refitPod,
  buyShare(state, { manifest }) {
    buyShare(state, manifest);
  },

  commission(state, { key }) {
    commission(state, key);
  },

  loadPod(state, { load }) {
    requireRule(!state.slingback?.run && state.slingback?.hold, 'Load the pod on the freighter.');
    validateLoad(state, load);
    state.slingback.plan = load;
  },

  sweep(state) {
    port(state);
    checkTallyRoom(state);
    sweep(state);
  },

  crossRoad(state, { choice }) {
    resolveRoad(state, choice, remainingWindow(state));
    finishSolo(state);
  },

  startSlingback(state, { manifest, seed, load }) {
    requireRule(!state.slingback?.run && !state.slingback?.arrival, 'Finish the current passage before making another drop.');
    requireRule(valid(MANIFESTS, manifest), 'Choose a freight manifest.');
    requireRule(seed === undefined || Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'Invalid passage seed.');
    const { slingback, ...parked } = state;
    const serial = (slingback?.serial ?? 0) + 1;
    const passageSeed = seed ?? (parked.rng ^ Math.imul(serial, 0x9e3779b9)) >>> 0;
    replaceCareer(state, { ...createCareer(passageSeed), settings: parked.settings, revision: parked.revision,
      slingback: { serial, hold: holdFor(state), log: slingback?.log ?? [], parked, run: newSlingback(serial, manifest, passageSeed) } });
    prepareDrop(state, load ?? slingback?.plan);
    state.crewBoard = muster(state);
  },

  landSlingback(state, { id }) {
    const run = state.slingback?.run;
    requireRule(run?.inbound && run.id === id, 'That pod has already landed.');
    delete run.inbound;
  },

  trimPayload(state, { left }) {
    const ticket = state.slingback?.run?.ticket;
    requireRule(ticket, 'No pod waiting at the scales.');
    weigh(state, left);
    ticket.left = left;
  },

  sealPod(state) {
    const ticket = state.slingback?.run?.ticket;
    requireRule(ticket, 'No pod waiting at the scales.');
    returnToFreighter(state, ticket.reason);
  },

  boardPod(state) {
    port(state);
    checkTallyRoom(state);
    requireRule(state.slingback?.run, 'You are already on the freighter.');
    const { run } = state.slingback;
    if (run.lastCall) run.costs.standby += remainingWindow(state);
    returnToFreighter(state, run.lastCall ? 'window' : 'early');
  },

  dockSlingback(state, { id }) {
    requireRule(state.slingback?.arrival && state.slingback.arrival === id, 'That pod is already latched.');
    delete state.slingback.arrival;
  },

  depart(state, { route, packing }) {
    port(state);
    checkTallyRoom(state);
    requireRule(valid(ROUTES, route), 'Choose a listed route.');
    requireRule(canChart(state, ROUTES[route]), 'Fit the Channel permit on the freighter first.');
    requireRule(state.reputation >= ROUTES[route].required, `This ground requires ${ROUTES[route].required} standing.`);
    const terms = structuredClone(ROUTES[route]);
    terms.searches = routeSearches(terms, state.capacity, state.slingback?.run?.partner);
    spend(state, terms.fare);
    const packed = transferKit(state, packing);
    const activity = newActivity(state, 'solo');
    const first = state.soloTrips++ === 0;
    state.activity = {
      ...activity, route, terms, capacity: state.capacity, seed: activity.rng, condition: state.offers[route].condition, packed,
      outbound: structuredClone(packed), cargo: [], remaining: terms.searches,
      scanner: state.gear.scanner, scanned: [], alternates: [],
      first: first && route === 'local', observation: null,
      ...(state.slingback?.run ? { windowStart: remainingWindow(state) + passageUnits(route, state) } : {}),
    };
    if (state.slingback?.run) commitRoad(state);
    for (const chemical of Object.keys(CHEMICALS)) {
      state.activity.selected[chemical] = Object.keys(GRADES).find((grade) => packed[chemical][grade]) ?? 'basic';
    }
  },

  search(state, { cell }, now) {
    const trip = state.activity;
    const scouting = trip?.terms.role === 'scout';
    requireRule((trip?.kind === 'solo' || scouting) && !trip.candidate && !trip.working,
      'Finish this encounter before searching again.');
    requireRule(trip.remaining > 0 && (scouting ? !trip.endAt || now < trip.endAt : trip.cargo.length < state.capacity),
      'It’s time to return to port.');
    const guaranteed = trip.first && trip.remaining === trip.terms.searches;
    const size = trip.terms.grid ?? ROUTES[trip.route].grid;
    const scanned = trip.scanned ??= [];
    const target = cell ?? Array.from({ length: size * size }, (_, index) => index).find((index) => !scanned.includes(index));
    requireRule(Number.isInteger(target) && target >= 0 && target < size * size, 'Choose a cell on this survey grid.');
    requireRule(!scanned.includes(target), 'You already scanned that cell on this outing.');
    const wear = cellWear(state, trip.route, target);
    const scanner = SCANNERS[trip.scanner] ?? scannerFor(state);
    const terrain = terrainAt(size, target);
    const chance = surveyChance(trip.terms.chance, scanner, wear, terrain);
    const families = surveyFamilies(trip.terms.weights, scanner, terrain);
    markCell(state, trip.route, target, wear);
    scanned.push(target);
    trip.lastCell = target;
    trip.remaining--;
    const found = random(trip) < chance || guaranteed;
    trip.candidate = found ? drawNode(state, families, guaranteed) : null;
    trip.alternates = [];
    const echoes = scanner.echoes + Number(!scouting && state.slingback?.run?.partner === 'collection');
    for (let echo = 1; found && echo < echoes; echo++) {
      if (random(trip) < chance * (echo === 1 ? 0.75 : 0.55)) trip.alternates.push(drawNode(state, families));
    }
    trip.decisions.push(`Scanned ${cellName(size, target)}`);
    trip.observation = found ? null : trip.terms.empty;
  },

  pass(state, { id }, now) {
    const trip = state.activity;
    const candidates = visibleCandidates(trip);
    requireRule((trip?.kind === 'solo' || trip?.terms.role === 'scout' && (!trip.endAt || now < trip.endAt))
      && candidates.some((node) => node.id === id), 'That scan has already been passed.');
    trip.decisions.push(`Passed ${candidates.length} ${candidates.length === 1 ? 'nest' : 'nests'}`);
    closeCandidates(state, trip);
  },

  reportNest(state, { id }, now) {
    const trip = state.activity;
    const nest = visibleCandidates(trip).find((node) => node.id === id);
    requireRule(trip?.terms.role === 'scout' && (!trip.endAt || now < trip.endAt) && nest, 'That echo is no longer available to report.');
    const grade = surveyGrades[nest.family];
    trip.results.push({ id, grade, family: nest.family });
    trip.decisions.push(`Reported a ${grade} nest at ${cellName(trip.terms.grid, nest.cell)}`);
    closeCandidates(state, trip, id);
    state.journal[id].outcome = 'Reported';
  },

  take(state, { id }, now) {
    const activity = state.activity;
    const encounter = visibleCandidates(activity).find((node) => node.id === id);
    requireRule(encounter && !activity.working, 'That specimen is no longer on the pad.');
    requireRule(activity.terms.role !== 'scout', 'Flag this nest for the crew and leave the shell closed.');
    requireRule(activity.kind === 'solo' ? activity.cargo.length < state.capacity : activity.quota || now < activity.endAt,
      activity.kind === 'solo' ? 'Your case is full.' : 'The horn has sounded.');
    activity.working = { encounter, bench: createEncounterBench(state, encounter, now), applications: [] };
    closeCandidates(state, activity, id);
    state.journal[id].outcome = 'Working';
  },

  saveBench(state, { id, bench }) {
    const working = state.activity?.working;
    requireRule(working && working.encounter.id === id && bench?.id === id, 'This specimen is no longer active.');
    updateWear(state, bench);
    working.bench = bench;
  },

  dose(state, { id, chemical, grade, application }) {
    const activity = state.activity;
    requireRule(id && activity?.working?.encounter.id === id && valid(CHEMICALS, chemical) && valid(GRADES, grade),
      'The application has ended.');
    requireRule(typeof application === 'string' && application.length > 0, 'The application has no identity.');
    requireRule(activity.selected[chemical] === grade, 'That grade is no longer selected.');
    if (activity.kind === 'solo') {
      requireRule(activity.packed[chemical][grade] > 0, 'That chemical is empty. Switch grades or carry on without it.');
      activity.packed[chemical][grade]--;
    } else requireRule(grade === 'standard', 'The crew issues standard supplies.');
    activity.used[chemical][grade]++;
    (activity.working.applications ??= []).push(application);
  },

  selectGrade(state, { id, chemical, grade }) {
    const activity = state.activity;
    requireRule(activity?.kind === 'solo' && activity.working?.encounter.id === id
      && valid(CHEMICALS, chemical) && valid(GRADES, grade) && activity.packed[chemical][grade] > 0,
    'That grade isn’t packed.');
    if (activity.selected[chemical] !== grade) activity.decisions.push(`Switched ${chemical} to ${grade}`);
    activity.selected[chemical] = grade;
  },

  finish(state, { id, bench }, now) {
    requireRule(id && state.activity?.working?.encounter.id === id && bench?.id === id
      && bench.harvest?.stage === 'stored' && bench.harvest.appraisal, 'This result has already been filed.');
    updateWear(state, bench);
    finishNode(state, bench, now);
  },

  discard(state, { id, confirmed }, now) {
    requireRule(id && state.activity?.working?.encounter.id === id && confirmed, 'Confirm leaving the working specimen.');
    abandon(state);
    if (state.activity.kind === 'crew') updateQueue(state, now);
  },

  leave(state, { confirmed = false }) {
    requireRule(state.activity, 'You are already at port.');
    requireRule(!state.activity.working || confirmed, 'Confirm abandoning the working specimen.');
    abandon(state);
    if (state.activity.kind === 'solo') closeCandidates(state, state.activity);
    state.activity.decisions.push(state.activity.kind === 'solo' ? 'Returned to port' : 'Ended the shift');
    if (state.activity.kind === 'solo') finishSolo(state);
    else finishShift(state);
  },

  hire(state, { contract }, now) {
    port(state);
    checkTallyRoom(state);
    requireRule(valid(CONTRACTS, contract) && state.reputation >= CONTRACTS[contract].required,
      'You haven’t earned this invitation.');
    requireRule(state.crewBoard.posted.includes(contract), 'That crew is out. Check the board after your next run.');
    const terms = structuredClone(CONTRACTS[contract]);
    const activity = newActivity(state, 'crew');
    const route = ROUTES[terms.route];
    const scouting = terms.role === 'scout';
    if (scouting) Object.assign(terms, { grid: route.grid, chance: route.chance, empty: route.empty });
    state.activity = {
      ...activity, contract, route: terms.route, terms, condition: state.offers[terms.route].condition,
      seed: activity.rng,
      ...(state.slingback?.run ? (scouting ? {} : { quota: BENCH_QUOTAS[contract] }) : { endAt: now + terms.seconds * 1000 }),
      ...(state.slingback?.run ? { windowStart: remainingWindow(state) + passageUnits(terms.route, state, true) } : {}),
      results: [], selected: { diffuser: 'standard', fazer: 'standard' },
      brief: terms.briefs[Math.floor(random(activity) * terms.briefs.length)],
      ...(scouting ? { scanner: terms.scanner, scanned: [], remaining: route.searches } : {}),
    };
    if (state.slingback?.run) commitRoad(state);
    if (!scouting) updateQueue(state, now);
  },

  claimCrewAward(state, { id, pearl }) {
    const receipt = currentSettlement(state, id);
    requireRule(receipt.award?.status === 'offered' && !receipt.lift, 'The patron’s offer is closed.');
    if (pearl) {
      requireRule(receipt.award.choices.includes(pearl), 'The patron hasn’t offered that pearl.');
      takeContractPearl(state, receipt, pearl, 'gift');
      receipt.award.pearl = pearl;
    } else state.wallet += receipt.award.coins;
    receipt.award.status = pearl ? 'pearl' : 'coins';
  },

  beginLift(state, { id, pearl }, now) {
    const receipt = currentSettlement(state, id);
    requireRule(!receipt.lift && (!receipt.award || receipt.award.status === 'offered'), 'The tally has already closed.');
    requireRule(receipt.results.some((result) => result.id === pearl && result.grade !== 'ruined') && state.journal[pearl]?.appraisal,
      'Choose a pearl on the tally tray.');
    receipt.lift = {
      pearl, outcome: 'attempting', security: receipt.terms.security, started: now,
      seed: (receipt.seed ^ Math.imul(receipt.results.findIndex((result) => result.id === pearl) + 1, 0x99507b0d)) >>> 0,
      radius: liftRadius(state.journal[pearl].appraisal.diameter),
      penalty: liftPenalty(receipt),
    };
    if (receipt.award) receipt.award.status = 'forfeited';
  },

  endLift(state, { id, trace, ticks, abandoned }, now) {
    const receipt = currentSettlement(state, id);
    requireRule(receipt.lift?.outcome === 'attempting', 'The attempt has already ended.');
    const result = abandoned || now - receipt.lift.started > LIFT_WINDOW
      ? 'caught' : replayLift(receipt.lift, trace, ticks);
    requireRule(result, 'The pearl is still on the tray.');
    settleLift(state, receipt, result);
  },

  tick(state, _, now) {
    const shift = state.activity;
    if (shift?.kind === 'crew' && now >= shift.endAt && !shift.working) finishShift(state);
  },

  buyDose(state, { chemical, grade }) {
    port(state);
    requireRule(valid(CHEMICALS, chemical) && valid(GRADES, grade) && GRADES[grade].price > 0, 'Choose paid supplies.');
    spend(state, GRADES[grade].price);
    state.locker[chemical][grade]++;
  },

  buyCase(state, { capacity }) {
    port(state);
    const price = CASE_PRICES[state.capacity - 1];
    requireRule(price && capacity === state.capacity + 1, 'Only the next case size is available.');
    spend(state, price);
    state.capacity++;
    rebuildFrame(state, 'case', capacity);
  },

  buyKit(state, { tier }) {
    port(state);
    const nextTier = (state.kitTier ?? 0) + 1;
    const next = SUPPLY_KITS[nextTier];
    requireRule(next && tier === nextTier, 'Only the next supply kit is available.');
    spend(state, next.price);
    state.kitTier = tier;
    rebuildFrame(state, 'kit', tier);
  },

  equip(state, { kind, id, buy = false }) {
    port(state);
    requireRule(valid(GEAR, kind), 'Choose a tool.');
    const catalog = GEAR[kind];
    requireRule(valid(catalog, id), 'Choose a listed tool.');
    if (!ownsGear(state, kind, id)) {
      requireRule(buy, 'Buy this tool before equipping it.');
      requireRule(inStock(state, kind, id), 'That tool isn’t in this shipment.');
      spend(state, catalog[id].price);
      grantGear(state, kind, id);
    }
    state.gear[kind] = id;
  },

  keep(state, { id }) {
    port(state);
    const pearl = ownsPearl(state, id);
    pearl.status = 'kept';
    if (state.journal[pearl.discovery]) state.journal[pearl.discovery].disposition = 'kept';
  },

  sell(state, { id }) {
    port(state);
    const pearl = ownsPearl(state, id);
    sell(state, pearl, pearl.offer);
  },

  openOrder(state) {
    port(state);
    postOrders(state);
  },

  declineOrder(state, { id }) {
    port(state);
    const order = state.orders.find((item) => item.id === id);
    requireRule(order, 'That order is no longer posted.');
    if (state.goal?.type === 'order' && state.goal.order.id === id) state.goal = null;
    replaceOrder(state, order);
  },

  fillOrder(state, { id, items }) {
    port(state);
    const order = state.orders.find((item) => item.id === id);
    requireRule(order && Array.isArray(items)
      && new Set(items).size === ORDERS[order.template].count && items.length === ORDERS[order.template].count,
    'Choose the stated number of distinct pearls.');
    const pearls = items.map((item) => ownsPearl(state, item));
    requireRule(pearls.every((pearl) => eligibleForOrder(pearl, order)), 'One pearl no longer matches the order.');
    const reward = orderReward(state, order, pearls);
    if (state.goal?.type === 'order' && state.goal.order.id === id) state.goal.fulfilled = true;
    const premium = reward.bonus !== undefined;
    const pool = premium ? reward.bonus : reward.coins;
    const perPearl = Math.floor(pool / pearls.length);
    for (const [index, pearl] of pearls.entries()) sell(state, pearl,
      (premium ? pearl.offer : 0) + perPearl + (index < pool % pearls.length ? 1 : 0), 'commission', reward.coins > 0);
    const standing = state.reputation;
    if (state.slingback?.run?.partner === 'trade') reward.standing = (reward.standing ?? 0) + 2;
    const standingRepaid = reward.standing ? changeStanding(state, reward.standing) : 0;
    if (reward.gear) grantGear(state, ...reward.gear);
    state.lastOrder = { template: order.template, ...reward,
      ...(reward.standing ? { standing: state.reputation - standing, standingRepaid } : {}) };
    replaceOrder(state, order);
  },

  pin(state, { goal, orderId }) {
    port(state);
    if (goal === 'case') {
      requireRule(state.capacity < 6, 'Your case is at full capacity.');
      state.goal = { type: 'case', capacity: state.capacity + 1, price: CASE_PRICES[state.capacity - 1] };
    } else if (goal === 'order') {
      const order = orderId ? state.orders.find((item) => item.id === orderId) : state.orders[0];
      requireRule(order, 'Visit the dealer to see the order.');
      state.goal = { type: 'order', order: structuredClone(order), fulfilled: false };
    } else if (valid(CONTRACTS, goal) && CONTRACTS[goal].required > 0) {
      state.goal = { type: 'crew', id: goal };
    } else if (goal === null) state.goal = null;
    else throw new CareerRuleError('Choose an available goal.');
  },

  preferences(state, { name, value }) {
    requireRule(valid(state.settings, name) && typeof value === 'boolean', 'Unknown preference.');
    state.settings[name] = value;
  },

  saveLegacy(state, { bench }) {
    requireRule(state.legacy?.id === bench?.id, 'The old harvest has already been filed.');
    updateWear(state, bench);
    state.legacy = bench;
  },

  finishLegacy(state, { bench }) {
    requireRule(state.legacy?.id === bench?.id && bench.harvest?.appraisal, 'The old harvest has already been filed.');
    updateWear(state, bench);
    const appraisal = bench.harvest.appraisal;
    const id = `legacy/${bench.id}`;
    if (appraisal.outcome !== 'Ruined' && !state.pearls[id]) {
      state.pearls[id] = { id, origin: 'legacy', seed: bench.specimen.seed, status: 'kept', offer: offerFor(appraisal), appraisal };
    }
    state.legacy = null;
  },

  leaveLegacy(state, { confirmed }) {
    requireRule(state.legacy && confirmed, 'Confirm leaving the saved specimen.');
    state.legacy = null;
  },
};

export function applyCareer(state, action, now = Date.now()) {
  requireRule(valid(actions, action.type), 'Unknown career action.');
  requireRule(!state.slingback?.run?.ticket || ['trimPayload', 'sealPod', 'preferences'].includes(action.type),
    'Finish weighing the pod before launch.');
  requireRule(!state.activity?.incident || ['crossRoad', 'preferences'].includes(action.type),
    'Get through the return road before continuing.');
  requireRule(!state.slingback?.run?.inbound || ['landSlingback', 'preferences'].includes(action.type),
    'Wait for the pod to touch down first.');
  requireRule(!state.slingback?.arrival || ['dockSlingback', 'preferences'].includes(action.type),
    'Latch the pod and file your manifest first.');
  if (action.type === 'tick' && !(state.activity?.kind === 'crew' && state.activity.endAt
    && !state.activity.working && now >= state.activity.endAt)) return state;
  const working = state.activity?.working;
  if (action.type === 'dose' && working && working.encounter.id === action.id
    && working.applications?.includes(action.application)) return state;
  const charge = missionCharge(state, action);
  if (charge) {
    const [kind, units] = charge;
    requireRule(remainingWindow(state) >= units, 'The pickup window is too close for that work. Bring the case back.');
    if (kind === 'passage') requireRule(passagePossible(state, action.route ?? CONTRACTS[action.contract].route, action.contract),
      'There’s too little of the pickup window left for that passage.');
  }
  // Parked careers and filed logbook entries are immutable. Live expedition data still gets an isolated copy.
  const { slingback, ...live } = state;
  const next = structuredClone(live);
  if (slingback) next.slingback = { ...slingback, run: slingback.run && structuredClone(slingback.run) };
  if (charge) next.slingback.run.costs[charge[0]] += charge[1];
  actions[action.type](next, structuredClone(action), now);
  if (next.slingback?.run && !next.slingback.run.ticket) {
    recordMissionAction(next, state, action);
    launchIfWindowClosed(next);
  }
  next.revision++;
  return next;
}

export function applyGameAction(state, action, now) {
  requireRule(state.slingback?.run || state.slingback?.arrival || ['startSlingback', 'refitPod', 'commission', 'buyShare', 'loadPod', 'preferences'].includes(action.type),
    'Sign a manifest on the freighter before you go to work.');
  return applyCareer(state, action, now);
}
