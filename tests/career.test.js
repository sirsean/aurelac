import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCareer, createCareer, CareerRuleError, emptyStock, goalProgress, shiftTotals,
} from '../src/career/model.js';
import { CASE_PRICES, CONTRACTS, FAMILIES, GRADES, NESTS, ORDERS, ROUTES, SUPPLY_KITS } from '../src/career/content.js';
import { eligibleForOrder, offerFor } from '../src/career/economy.js';
import { CAREER_KEY, migrateCareer, readCareer } from '../src/career/store.js';
import { saveWorkbench, recordPearl } from '../src/save.js';
import { beginHarvestGesture, createHarvest, moveHarvestGesture, PEARL_CENTER } from '../src/harvest.js';
import { beginGesture, createSpecimen, dryMembrane, moveGesture, peelIsWet } from '../src/specimen.js';
import { layoutFor, TUNING } from '../src/geometry.js';
import { bladeDrag, beginSharpening, sharpenBlade, wearBlade } from '../src/blade.js';
import { harvestWithGestures } from './fixtures/career-harvest.mjs';

const at = (state, type, params = {}, now = 0) => applyCareer(state, { type, ...params }, now);
const clone = (value) => JSON.parse(JSON.stringify(value));
const appraisal = (condition = 'Pristine', details = {}) => ({
  outcome: condition, size: 'Medium', diameter: 21, amberDepth: 87,
  depth: 'deep', clarity: condition === 'Pristine' ? 96 : 75, observation: 'Fixture appraisal.', ...details,
});

function take(state, now = 0) {
  return at(state, 'take', { id: state.activity.candidate.id }, now);
}

function terminal(state, result, now = 0) {
  const bench = clone(state.activity.working.bench);
  bench.harvest.stage = 'stored';
  bench.harvest.appraisal = result;
  return at(state, 'finish', { id: bench.id, bench }, now);
}

function firstTrip(seed = 11805) {
  return at(at(createCareer(seed), 'depart', { route: 'local' }), 'search');
}

class MemoryStorage {
  data = new Map();
  get length() { return this.data.size; }
  key(index) { return [...this.data.keys()][index]; }
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) { this.data.set(key, value); }
}

test('four content tables are reachable and odds and tiers describe integer actions', () => {
  for (const { weights, searches, fare, chance } of Object.values(ROUTES)) {
    assert.equal(weights.reduce((sum, n) => sum + n), 100);
    assert.ok(searches > 0 && Number.isInteger(fare) && chance > 0 && chance < 1);
  }
  for (const { weights } of Object.values(CONTRACTS)) assert.equal(weights.reduce((sum, n) => sum + n), 100);
  assert.equal(new Set(FAMILIES.flatMap(({ seeds }) => seeds)).size, 4);
  assert.deepEqual(Object.values(NESTS).map(({ sections }) => sections), [2, 3, 2]);
  assert.ok(Object.values(ORDERS).every(({ route }) => !route || ROUTES[route]));
});

test('valuation rounds once, uses final clarity, and gives neutral defaults to older pearls', () => {
  assert.equal(offerFor(appraisal('Flawed')), 10);
  assert.equal(offerFor(appraisal()), 18);
  assert.equal(offerFor(appraisal('Flawed', { clarity: 80, surface: { chipAngle: 1 } })), 15);
  assert.equal(offerFor({ outcome: 'Flawed' }), 13);
  assert.equal(offerFor({ outcome: 'Ruined' }), 0);
});

test('first clean gesture harvest pays for a real second slot and leaves its discovery after sale', () => {
  let state = firstTrip();
  const node = state.activity.candidate;
  assert.equal(state.activity.remaining, 3);
  assert.equal(node.seed, 107);
  assert.equal(node.presentation, 'broad');
  state = take(clone(state));
  assert.equal(state.activity.working.bench.specimen.layoutSeed, node.layoutSeed);
  ({ state } = harvestWithGestures(state, { depth: 2 }));
  const pearl = state.pearls[node.id];
  assert.equal(pearl.appraisal.outcome, 'Pristine');
  assert.equal(pearl.appraisal.amberDepth, node.intrinsic.amberDepth);
  assert.equal(pearl.status, 'cargo');
  assert.throws(() => at(state, 'search'), CareerRuleError);
  state = at(state, 'leave');
  assert.equal(state.wallet, 0);
  assert.equal(state.pearls[node.id].status, 'dealer');
  state = at(clone(state), 'keep', { id: node.id });
  assert.equal(state.pearls[node.id].status, 'kept');
  state = at(clone(state), 'sell', { id: node.id });
  assert.equal(state.wallet, 23);
  assert.equal(state.reputation, 1);
  assert.equal(state.journal[node.id].disposition, 'sold');
  assert.equal(state.receipts[0].realized, 23);
  assert.throws(() => at(state, 'sell', { id: node.id }), CareerRuleError);
  state = at(clone(state), 'buyCase', { capacity: 2 });
  assert.equal(state.capacity, 2);
  assert.equal(state.wallet, 5);
});

test('RNG cursor and forecast reproduce outcomes across snapshots, including the final chance', () => {
  let emptySeed;
  for (let seed = 0; seed < 700; seed++) {
    const save = createCareer(seed);
    save.soloTrips = 1;
    let state = at(save, 'depart', { route: 'local' });
    let noFind = 0;
    for (let index = 0; index < 4; index++) {
      const searched = at(state, 'search');
      assert.deepEqual(at(clone(state), 'search'), searched);
      state = searched;
      if (state.activity.candidate) state = at(state, 'pass', { id: state.activity.candidate.id });
      else noFind++;
    }
    assert.equal(state.activity.remaining, 0);
    assert.throws(() => at(state, 'search'), CareerRuleError);
    if (noFind === 4) { emptySeed = seed; break; }
  }
  assert.ok(emptySeed !== undefined, 'a reproducible four-empty trip exists');

  let state = at(createCareer(12), 'depart', { route: 'local' });
  state.activity.remaining = 1;
  state.activity.terms.chance = 1;
  state = at(state, 'search');
  assert.equal(state.activity.remaining, 0);
  const id = state.activity.candidate.id;
  const accepted = terminal(take(clone(state)), appraisal());
  assert.equal(accepted.pearls[id].status, 'cargo');
  const passed = at(clone(state), 'pass', { id });
  assert.equal(passed.journal[id].outcome, 'Passed');
  assert.equal(at(passed, 'leave').receipts[0].realized, 0);
});

test('packing commits stock and fare once, returns unused paid doses and keeps a prior pearl safe when abandoning', () => {
  let state = createCareer(9);
  state.wallet = 30;
  state.capacity = 2;
  state = at(at(state, 'buyDose', { chemical: 'diffuser', grade: 'standard' }), 'buyDose', { chemical: 'diffuser', grade: 'standard' });
  const packing = emptyStock();
  packing.diffuser.basic = 2;
  packing.diffuser.standard = 2;
  packing.fazer.basic = 2;
  const forecast = clone(state.offers.flats);
  const before = clone(state);
  assert.throws(() => at(state, 'depart', { route: 'flats', packing: { diffuser: { standard: 3 } } }), CareerRuleError);
  assert.deepEqual(state, before);
  state = at(clone(state), 'depart', { route: 'flats', packing });
  assert.equal(state.wallet, 21);
  assert.equal(state.locker.diffuser.standard, 0);
  assert.equal(state.activity.condition, forecast.condition);
  state.activity.terms.chance = 1;
  state = take(at(state, 'search'));
  const id = state.activity.working.encounter.id;
  assert.equal(state.activity.working.bench.specimen.condition, forecast.condition);
  state = at(state, 'selectGrade', { id, chemical: 'diffuser', grade: 'standard' });
  const application = { id, chemical: 'diffuser', grade: 'standard', application: 'first-application' };
  state = at(clone(state), 'dose', application);
  assert.deepEqual(at(clone(state), 'dose', application), state);
  state = terminal(state, appraisal('Flawed'));
  state = take(at(state, 'search'));
  assert.throws(() => at(state, 'leave'), CareerRuleError);
  state = at(clone(state), 'leave', { confirmed: true });
  assert.equal(state.pearls[id].status, 'dealer');
  assert.equal(state.locker.diffuser.standard, 1);
  assert.equal(state.locker.diffuser.basic, 0);
  assert.equal(state.receipts[0].used.diffuser.standard, 1);
});

test('a saved starter kit can be upgraded and supply two careful harvests on one expedition', () => {
  const storage = new MemoryStorage();
  const old = createCareer(6);
  delete old.kitTier;
  old.wallet = 60;
  old.capacity = 2;
  old.soloTrips = 1;
  old.locker.diffuser.standard = old.locker.fazer.standard = 3;
  storage.setItem(CAREER_KEY, JSON.stringify(old));
  let state = readCareer(storage);
  assert.deepEqual(state, { ...old, kitTier: 0 });
  const packing = { diffuser: { standard: 3 }, fazer: { standard: 3 } };
  assert.throws(() => at(state, 'depart', { route: 'flats', packing }), /Only 4 doses/);
  assert.throws(() => at(state, 'buyKit', { tier: 2 }), CareerRuleError);
  assert.throws(() => at({ ...state, wallet: 0 }, 'buyKit', { tier: 1 }), /more coins/);
  state = at(state, 'buyKit', { tier: 1 });
  assert.equal(state.wallet, old.wallet - SUPPLY_KITS[1].price);
  assert.equal(state.capacity, old.capacity);
  assert.throws(() => at(state, 'buyKit', { tier: 1 }), CareerRuleError);
  assert.throws(() => at(state, 'depart', { route: 'flats', packing }), /Only 8 doses/);
  packing.diffuser.standard = packing.fazer.standard = 2;
  state = at(state, 'depart', { route: 'flats', packing });
  assert.deepEqual(state.activity.packed.diffuser, { basic: 6, standard: 2, premium: 0 });
  assert.throws(() => at(state, 'buyKit', { tier: 2 }), CareerRuleError);
  const outcomes = [];
  while (state.activity.remaining && state.activity.cargo.length < 2) {
    state = at(state, 'search');
    if (!state.activity.candidate) continue;
    const result = harvestWithGestures(take(state), { depth: 3 });
    outcomes.push(result.appraisal.outcome);
    state = result.state;
  }
  assert.deepEqual(outcomes, ['Pristine', 'Pristine']);
  assert.equal(state.activity.used.diffuser.basic, 5);
  state = at(state, 'leave');
  assert.equal(state.locker.diffuser.standard, 3);
  assert.equal(state.locker.fazer.standard, 3);
  assert.equal(state.receipts.at(-1).finds.length, 2);
  assert.equal(at(at(state, 'buyKit', { tier: 2 }), 'depart', { route: 'local' }).activity.packed.fazer.basic, 9);
});

test('matched contacts show a longer wet peel window and broader Fazer treatment with Standard', () => {
  function wetnessAfterDelay(grade) {
    const specimen = createSpecimen({ seed: 107, layoutSeed: 11805, presentation: 'tight', condition: 'dry' });
    specimen.cut.fill(true);
    const { seam, anchors } = layoutFor(specimen);
    const start = Math.round(anchors[0].seamT * TUNING.seamSegments);
    const end = Math.round(anchors[anchors[0].end - 1].seamT * TUNING.seamSegments);
    const sweep = seam.slice(end - 4, start + 5).reverse();
    const application = { grade, remaining: grade.diffuserBudget, take: () => true };
    const gesture = beginGesture(specimen, 'diffuser', sweep[0], 0, undefined, application);
    let time = 0;
    for (const point of [...sweep.slice(1), ...sweep.slice(0, -1).reverse()]) {
      moveGesture(specimen, gesture, point, time += 13);
    }
    assert.ok(peelIsWet(specimen));
    dryMembrane(specimen, time + 5500);
    return peelIsWet(specimen);
  }
  assert.equal(wetnessAfterDelay(GRADES.basic), false);
  assert.equal(wetnessAfterDelay(GRADES.standard), true);

  function treatedPatches(grade) {
    const harvest = createHarvest();
    harvest.stage = 'pearl';
    const application = { grade, remaining: grade.sprayBudget, take: () => true };
    const gesture = beginHarvestGesture(harvest, 'fazer', PEARL_CENTER, {}, 0, application);
    for (let time = 50; time <= 1050; time += 50) moveHarvestGesture(harvest, gesture, PEARL_CENTER, time);
    return harvest.pearl.coating.filter(({ treatment }) => treatment === 1).length;
  }
  assert.equal(treatedPatches(GRADES.basic), 6);
  assert.equal(treatedPatches(GRADES.standard), 11);
});

test('supply grade and condition make different material contact and preserve a free recovery path', () => {
  const state = take(firstTrip());
  const basic = harvestWithGestures(state, { depth: 2 });
  assert.equal(basic.appraisal.outcome, 'Pristine');
  const premium = harvestWithGestures(state, { gradeOverride: 'premium', depth: 1 });
  assert.equal(premium.appraisal.outcome, 'Pristine');
  assert.equal(premium.state.activity.used.fazer.basic, 1);
  const salvage = harvestWithGestures(state, { aim: 'rushed', depth: 1 });
  assert.equal(salvage.appraisal.outcome, 'Flawed');
  assert.ok(salvage.state.pearls[state.activity.working.encounter.id].offer > 0);
  assert.equal(salvage.state.activity.used.diffuser.basic, 0);
  assert.equal(at(at(basic.state, 'leave'), 'depart', { route: 'local' }).activity.packed.fazer.basic, SUPPLY_KITS[0].free);
});

test('durable tools change base drag, wear and sharpening in the real bench functions', () => {
  const basic = { wear: 0.8, grade: 'basic', stone: 'basic' };
  const fine = { ...basic, grade: 'fine', stone: 'fine' };
  const precision = { ...basic, grade: 'precision' };
  assert.ok(Math.abs(bladeDrag(fine) / bladeDrag(basic) - 0.75) < 1e-6);
  wearBlade(basic, 460);
  wearBlade(fine, 460);
  wearBlade(precision, 460);
  assert.ok(Math.abs(fine.wear - 0.875) < 1e-6);
  assert.ok(Math.abs(precision.wear - 0.86) < 1e-6);
  const before = fine.wear;
  sharpenBlade(fine, beginSharpening({ x: 115, y: 325 }), { x: 149, y: 325 });
  assert.ok(Math.abs((before - fine.wear) - 0.15) < 1e-6);
});

test('crew queue rejects double take, allows work past the horn, and settles at the exact edge', () => {
  const hired = at(createCareer(4347), 'hire', { contract: 'survey' }, 1000);
  const horn = hired.activity.endAt;
  assert.equal(horn, 121000);
  assert.equal(at(hired, 'tick', {}, horn - 1), hired);
  assert.equal(at(hired, 'tick', {}, horn).receipts[0].totals.pay, 0);
  assert.equal(at(hired, 'tick', {}, horn + 1).receipts.length, 1);
  assert.throws(() => take(hired, horn), CareerRuleError);
  const id = hired.activity.candidate.id;
  const working = take(hired, horn - 1);
  assert.throws(() => at(working, 'take', { id }, horn - 1), CareerRuleError);
  const resumed = clone(working);
  assert.equal(at(resumed, 'tick', {}, horn + 1), resumed);
  const finished = terminal(resumed, appraisal(), horn + 1);
  assert.equal(finished.activity, null);
  assert.equal(finished.wallet, 7);
  assert.deepEqual(finished.pearls, {});
  assert.equal(finished.journal[id].outcome, 'pristine');
  assert.equal(at(finished, 'tick', {}, horn + 2).receipts.length, 1);
});

test('a four-node Survey example pays 17 and +4 exactly once on a one-slot case', () => {
  let state = at(createCareer(10), 'hire', { contract: 'survey' });
  const sound = appraisal('Flawed', { clarity: 87 });
  for (const result of [sound, sound, appraisal(), appraisal('Ruined')]) state = terminal(take(state), result, 1);
  const terms = state.activity.terms;
  assert.equal(shiftTotals(terms, state.activity.results).rep, 4);
  state = at(state, 'leave');
  assert.equal(state.reputation, 4);
  assert.equal(state.wallet, 17);
  assert.equal(state.capacity, 1);
  assert.equal(state.receipts[0].totals.accepted, 3);
  assert.equal(Object.keys(state.pearls).length, 0);
  assert.throws(() => at(state, 'leave'), CareerRuleError);
});

test('reputation loss clamps at zero and locked crews recheck eligibility after a bad shift', () => {
  let state = at(createCareer(10), 'hire', { contract: 'survey' });
  state = at(take(state), 'leave', { confirmed: true });
  assert.equal(state.reputation, 0);
  assert.equal(state.receipts[0].totals.ruined, 1);
  for (let shifts = 0; shifts < 3; shifts++) {
    state = at(state, 'hire', { contract: 'survey' });
    for (let once = 0; once < 3; once++) state = terminal(take(state), appraisal());
    state = at(state, 'leave');
  }
  assert.equal(state.reputation, 27);
  // Exercise each standing rule with that fixer present on the board.
  state.crewBoard.posted = ['survey', 'freight', 'jeweler'];
  let freight = at(state, 'hire', { contract: 'freight' });
  assert.equal(freight.activity.endAt, 180000);
  freight = at(take(freight), 'leave', { confirmed: true });
  assert.equal(freight.wallet, state.wallet);
  state = at(state, 'hire', { contract: 'jeweler' });
  assert.equal(state.activity.endAt, 60000);
  state = at(take(state), 'leave', { confirmed: true });
  assert.equal(state.reputation, 22);
  assert.throws(() => at(state, 'hire', { contract: 'jeweler' }), CareerRuleError);
  state = at(terminal(take(at(state, 'hire', { contract: 'survey' })), appraisal()), 'leave');
  assert.equal(state.reputation, 25);
  state.crewBoard.posted = ['survey', 'jeweler'];
  assert.equal(at(state, 'hire', { contract: 'jeweler' }).activity.contract, 'jeweler');
});

test('case ladder supports a six-pearl Flats haul and an atomic commission from selected owned finds', () => {
  let state = createCareer(331);
  state.wallet = 500;
  for (const price of CASE_PRICES) {
    const previous = state.wallet;
    state = at(state, 'buyCase', { capacity: state.capacity + 1 });
    assert.equal(state.wallet, previous - price);
  }
  assert.equal(state.capacity, 6);
  assert.throws(() => at(state, 'buyCase', { capacity: 7 }), CareerRuleError);
  state = at(at(state, 'openOrder'), 'pin', { goal: 'order' });
  const order = state.orders[0];
  state = at(state, 'depart', { route: 'flats' });
  assert.equal(state.activity.remaining, 7);
  state.activity.terms.chance = 1;
  const ids = [];
  for (let index = 0; index < 6; index++) {
    state = take(at(state, 'search'));
    ids.push(state.activity.working.encounter.id);
    state = terminal(state, appraisal());
  }
  state = at(state, 'leave');
  state = at(state, 'keep', { id: ids[0] });
  assert.ok(eligibleForOrder(state.pearls[ids[0]], order));
  const wallet = state.wallet;
  assert.throws(() => at(state, 'fillOrder', { id: order.id, items: [ids[0], ids[0]] }), CareerRuleError);
  state = at(clone(state), 'fillOrder', { id: order.id, items: ids.slice(1, 3) });
  assert.equal(state.wallet, wallet + 45);
  assert.equal(state.pearls[ids[0]].status, 'kept');
  assert.equal(state.pearls[ids[1]].status, 'commission');
  assert.equal(state.journal[ids[1]].disposition, 'commission');
  assert.equal(goalProgress(state).current, 2);
  assert.throws(() => at(state, 'fillOrder', { id: order.id, items: ids.slice(1, 3) }), CareerRuleError);
});

test('legacy migration keeps identity, settings, condition and resumable tissue without erasing old keys', () => {
  const storage = new MemoryStorage();
  recordPearl(storage, 'old-stone', 107, { outcome: 'Flawed' }, 200);
  const specimen = createSpecimen();
  specimen.cut[30] = true;
  saveWorkbench(storage, { id: 'unfinished', specimen, harvest: createHarvest(), blade: { wear: 0.49 },
    settings: { sound: false, haptics: true } }, 320, 20000);
  const migrated = migrateCareer(storage, 320, 20000, 123);
  assert.equal(migrated.wallet, 0);
  assert.equal(migrated.gear.blades.basic, 0.49);
  assert.equal(migrated.settings.sound, false);
  assert.equal(migrated.legacy.specimen.cut[30], true);
  assert.equal(migrated.pearls['legacy/old-stone'].offer, 13);
  const bench = clone(migrated.legacy);
  bench.harvest.stage = 'stored';
  bench.harvest.appraisal = appraisal();
  const packaged = at(migrated, 'finishLegacy', { bench });
  assert.equal(packaged.legacy, null);
  assert.equal(packaged.pearls['legacy/unfinished'].status, 'kept');
  assert.throws(() => at(packaged, 'finishLegacy', { bench }), CareerRuleError);
  storage.setItem(CAREER_KEY, JSON.stringify(packaged));
  assert.deepEqual(readCareer(storage), clone(packaged));
  assert.equal(storage.length, 3);
});

test('fixed account seeds reproduce the route and crew families within sampling error', () => {
  const samples = 1500;
  const seeds = Array.from({ length: samples }, (_, index) => (Math.imul(index, 2654435761)) >>> 0);
  for (const [id, route] of Object.entries(ROUTES)) {
    const finds = [0, 0, 0];
    for (const seed of seeds) {
      const state = createCareer(seed);
      state.wallet = route.fare;
      state.reputation = route.required;
      state.soloTrips = 1;
      const encounter = at(at(state, 'depart', { route: id }), 'search').activity.candidate;
      if (encounter) finds[encounter.family]++;
    }
    const total = finds.reduce((sum, n) => sum + n, 0);
    assert.ok(Math.abs(total / samples - route.chance) < 0.035, id);
    for (let family = 0; family < finds.length; family++) {
      assert.ok(Math.abs(finds[family] / total - route.weights[family] / 100) < 0.045, `${id} family ${family}`);
    }
  }
  for (const [id, terms] of Object.entries(CONTRACTS)) {
    if (terms.role === 'scout') continue;
    const counts = [0, 0, 0];
    for (const seed of seeds) {
      const state = createCareer(seed);
      state.reputation = terms.required;
      state.crewBoard.posted = [id];
      counts[at(state, 'hire', { contract: id }).activity.candidate.family]++;
    }
    for (let family = 0; family < counts.length; family++) {
      assert.ok(Math.abs(counts[family] / samples - terms.weights[family] / 100) < 0.04, `${id} family ${family}`);
    }
  }
});

test('the dry tight-fold fixture rewards saving standard diffuser until the last attachment', () => {
  let state = createCareer(6);
  state.wallet = 30;
  state.soloTrips = 1;
  assert.equal(state.offers.flats.condition, 'dry');
  state = at(at(state, 'buyDose', { chemical: 'diffuser', grade: 'standard' }), 'buyDose', { chemical: 'fazer', grade: 'standard' });
  const packing = emptyStock();
  packing.diffuser.basic = packing.fazer.basic = 2;
  packing.diffuser.standard = packing.fazer.standard = 1;
  state = take(at(at(state, 'depart', { route: 'flats', packing }), 'search'));
  assert.equal(state.activity.working.encounter.layoutSeed, 2559894020);
  const mixed = harvestWithGestures(state, { diffuser: ['basic', 'standard'], fazer: ['basic', 'standard'], depth: 3 });
  const basic = harvestWithGestures(state, { diffuser: ['basic'], fazer: ['basic'], depth: 3 });
  assert.equal(mixed.appraisal.outcome, 'Pristine');
  assert.equal(mixed.state.activity.used.diffuser.standard, 1);
  assert.ok(basic.appraisal.clarity < mixed.appraisal.clarity);
  const imperfect = harvestWithGestures(state, { diffuser: ['standard', 'basic'], fazer: ['standard', 'basic'], aim: 'nick', depth: 3 });
  assert.equal(imperfect.appraisal.outcome, 'Flawed');
  assert.equal(imperfect.state.activity.used.diffuser.standard, 1);
});

test('sales update the goal tracked by their trip after the player pins a different goal', () => {
  let state = at(createCareer(11805), 'pin', { goal: 'case' });
  state = take(at(at(state, 'depart', { route: 'local' }), 'search'));
  const first = harvestWithGestures(state, { depth: 2 });
  state = at(first.state, 'leave');
  const receipt = state.receipts.at(-1);
  assert.equal(receipt.trackedGoal.before, 0);
  assert.equal(receipt.trackedGoal.after, 0);
  state = at(at(at(state, 'openOrder'), 'pin', { goal: 'order' }), 'sell', { id: receipt.finds[0] });
  const recorded = state.receipts.at(-1).trackedGoal;
  assert.equal(state.goal.type, 'order');
  assert.deepEqual(recorded.rule, { type: 'case', capacity: 2, price: 18 });
  assert.equal(recorded.after, 18);
  state = at(state, 'buyCase', { capacity: 2 });
  assert.deepEqual(state.receipts.at(-1).trackedGoal, recorded);
});

test('a lost crew specimen takes precedence over an equally important success in the foreman note', () => {
  let state = at(createCareer(4347), 'hire', { contract: 'survey' });
  state = terminal(take(state), appraisal());
  state = take(state);
  const id = state.activity.working.encounter.id;
  const lost = harvestWithGestures(state, { aim: 'ruin' });
  state = at(lost.state, 'leave');
  assert.equal(state.receipts.at(-1).notable, id);
  assert.equal(state.journal[id].outcome, 'ruined');
  assert.ok(Number.isFinite(state.journal[id].injury.x));
});

test('a one-search pass can give up a real candidate and reach empty ground without a reroll', () => {
  let state = createCareer(0);
  state.soloTrips = 1;
  state = at(state, 'depart', { route: 'local' });
  for (let index = 0; index < 3; index++) {
    state = at(state, 'search');
    const node = state.activity.candidate;
    if (index < 2 && node) state = at(state, 'pass', { id: node.id });
  }
  assert.equal(state.activity.remaining, 1);
  const candidate = state.activity.candidate;
  assert.equal(candidate.layoutSeed, 95141024);
  assert.ok(take(clone(state)).activity.working);
  state = at(clone(at(state, 'pass', { id: candidate.id })), 'search');
  assert.equal(state.activity.candidate, null);
  assert.equal(state.activity.remaining, 0);
  assert.equal(state.journal[candidate.id].outcome, 'Passed');
  assert.equal(at(state, 'leave').wallet, 0);
});


test('rolling a wet pearl spreads a finite existing Fazer film and spends no dose', () => {
  const harvest = createHarvest();
  harvest.stage = 'pearl';
  const grade = GRADES.standard;
  let doses = 0;
  const application = { grade, remaining: grade.sprayBudget, take() { doses++; return true; } };
  const contact = { x: PEARL_CENTER.x, y: PEARL_CENTER.y - 14 };
  const spray = beginHarvestGesture(harvest, 'fazer', contact, {}, 0, application);
  for (let time = 50; time < 950; time += 50) moveHarvestGesture(harvest, spray, contact, time);
  assert.equal(doses, 1);
  assert.ok(harvest.pearl.film > 0);
  const film = harvest.pearl.film;
  const startCoverage = harvest.pearl.coating.reduce((sum, patch) => sum + patch.treatment, 0);
  const roll = beginHarvestGesture(harvest, 'roll', PEARL_CENTER, {}, 1000);
  assert.equal(moveHarvestGesture(harvest, roll, { x: PEARL_CENTER.x + 28, y: PEARL_CENTER.y }, 1100), 'film-rolled');
  const endCoverage = harvest.pearl.coating.reduce((sum, patch) => sum + patch.treatment, 0);
  assert.ok(endCoverage > startCoverage && endCoverage - startCoverage <= film + 1e-9);
  assert.ok(harvest.pearl.film < film);
  assert.equal(doses, 1);
});
