import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCareer, CareerRuleError, createCareer } from '../src/career/model.js';
import { eligibleForOrder, offerFor } from '../src/career/economy.js';
import { PEARL_KINDS } from '../src/career/pearls.js';
import { CAREER_KEY, readCareer } from '../src/career/store.js';
import { cellWear, SCANNERS, surveyChance, visibleCandidates } from '../src/career/survey.js';
import { harvestWithGestures } from './fixtures/career-harvest.mjs';

const step = (state, type, fields = {}) => applyCareer(state, { type, ...fields }, 0);
const snapshot = (state) => readCareer({ getItem: (key) => key === CAREER_KEY ? JSON.stringify(state) : null });

function scan(state, cell) {
  return step(state, 'search', { cell });
}

function movePastScan(state) {
  return state.activity.candidate ? step(state, 'pass', { id: state.activity.candidate.id }) : state;
}

test('worked cells persist across outings and recover from searches elsewhere', () => {
  let state = createCareer(6);
  state.wallet = 50;
  state = step(state, 'depart', { route: 'local' });
  state = movePastScan(scan(state, 0));
  assert.equal(cellWear(state, 'local', 0), 2);
  assert.equal(cellWear(state, 'local', 1), 0);
  assert.throws(() => scan(state, 0), /already scanned/);
  assert.throws(() => scan(state, 9), CareerRuleError);
  state = snapshot(step(state, 'leave'));
  assert.equal(cellWear(state, 'local', 0), 2);

  state = step(state, 'depart', { route: 'local' });
  state = movePastScan(scan(state, 0));
  assert.equal(cellWear(state, 'local', 0), 4);
  state = step(state, 'leave');
  assert.ok(surveyChance(0.75, SCANNERS.hand, 4) < surveyChance(0.75, SCANNERS.hand, 0) / 2);
  for (let outing = 0; outing < 4; outing++) {
    state = step(state, 'depart', { route: 'flats' });
    for (let cell = 0; cell < 4; cell++) state = movePastScan(scan(state, cell));
    state = snapshot(step(state, 'leave'));
    assert.equal(cellWear(state, 'local', 0), 3 - outing);
  }
});

test('standing gates are enforced at departure and one scan can offer three durable choices', () => {
  let state = createCareer(2);
  state.wallet = 170;
  state.soloTrips = 1;
  assert.throws(() => step(state, 'depart', { route: 'vermilion' }), /requires 10 standing/);
  assert.throws(() => step(state, 'depart', { route: 'blackridge' }), /requires 24 standing/);
  state = step(state, 'equip', { kind: 'scanner', id: 'spectral', buy: true });
  state.reputation = 24;
  const departed = step(state, 'depart', { route: 'blackridge' });
  assert.equal(departed.activity.terms.grid, 5);
  const scanned = scan(departed, 0);
  assert.equal(scanned.activity.remaining, departed.activity.remaining - 1);
  assert.deepEqual(scan(snapshot(departed), 0), scanned);
  const nodes = visibleCandidates(snapshot(scanned).activity);
  assert.equal(nodes.length, 3);
  assert.ok(nodes.every((node) => node.cell === 0 && node.scanner === 'spectral'));
  const chosen = step(snapshot(scanned), 'take', { id: nodes[1].id });
  assert.equal(chosen.activity.working.encounter.id, nodes[1].id);
  assert.equal(chosen.journal[nodes[0].id].outcome, 'Passed');
  assert.equal(chosen.journal[nodes[2].id].outcome, 'Passed');
  assert.deepEqual(visibleCandidates(chosen.activity), []);
  assert.throws(() => step(chosen, 'take', { id: nodes[0].id }), CareerRuleError);
});

test('targeted orders settle coin, standing, and gear rewards once without touching other postings', () => {
  for (const fixture of [
    { seed: 2, route: 'local', order: 'rust', kind: 'rust', standing: 5 },
    { seed: 36, route: 'flats', order: 'opal', kind: 'opal', gear: 'dual' },
    { seed: 46, route: 'flats', order: 'jade', kind: 'jade', coins: 57 },
    { seed: 11, route: 'blackridge', order: 'eclipse', kind: 'eclipse', coins: 225 },
  ]) {
    let state = createCareer(fixture.seed);
    state.wallet = 200;
    state.soloTrips = 1;
    if (fixture.route === 'blackridge') {
      state.reputation = 24;
      state = step(state, 'equip', { kind: 'scanner', id: 'spectral', buy: true });
    }
    state = step(state, 'openOrder');
    assert.equal(state.orders.length, fixture.route === 'blackridge' ? 6 : 5);
    const order = state.orders.find(({ template }) => template === fixture.order);
    const otherOrders = state.orders.filter(({ id }) => id !== order.id);
    state = step(state, 'pin', { goal: 'order', orderId: order.id });
    state = scan(step(state, 'depart', { route: fixture.route }), 0);
    const node = visibleCandidates(state.activity).find((item) => item.intrinsic.kind === fixture.kind);
    const { state: packed, appraisal } = harvestWithGestures(step(state, 'take', { id: node.id }), { depth: 3 });
    assert.equal(appraisal.kind, fixture.kind);
    state = step(packed, 'leave');
    const pearl = state.pearls[node.id];
    assert.equal(pearl.offer, offerFor(appraisal));
    assert.ok(eligibleForOrder(pearl, order));
    assert.equal(eligibleForOrder({ ...pearl, appraisal: { ...appraisal, kind: 'amber' } }, order), false);
    const { wallet, reputation } = state;
    const settled = step(snapshot(state), 'fillOrder', { id: order.id, items: [pearl.id] });
    assert.equal(settled.pearls[pearl.id].status, 'commission');
    assert.equal(settled.goal.fulfilled, true);
    assert.equal(settled.wallet - wallet, fixture.coins ?? 0);
    if (fixture.coins) assert.ok(fixture.coins > pearl.offer);
    if (fixture.standing) assert.equal(settled.reputation - reputation, fixture.standing);
    if (fixture.gear) {
      assert.ok(settled.gear.scanners.includes(fixture.gear));
      assert.equal(step(settled, 'equip', { kind: 'scanner', id: fixture.gear }).gear.scanner, fixture.gear);
      const owned = step(state, 'equip', { kind: 'scanner', id: fixture.gear, buy: true });
      assert.equal(step(owned, 'fillOrder', { id: order.id, items: [pearl.id] }).wallet - owned.wallet, 54);
    }
    assert.deepEqual(settled.orders.filter(({ id }) => otherOrders.some((order) => order.id === id)), otherOrders);
    assert.throws(() => step(settled, 'fillOrder', { id: order.id, items: [pearl.id] }), CareerRuleError);
  }
});

test('exceptional pearls are scarce and a better scanner improves those odds', () => {
  const count = 1600;
  const outcomes = {};
  for (const scanner of ['hand', 'spectral']) {
    let crowns = 0;
    let hits = 0;
    for (let index = 0; index < count; index++) {
      const state = createCareer((Math.imul(index, 2654435761)) >>> 0);
      state.wallet = 25;
      state.reputation = 24;
      state.soloTrips = 1;
      state.gear.scanner = scanner;
      const nodes = visibleCandidates(scan(step(state, 'depart', { route: 'blackridge' }), 0).activity);
      hits += Number(nodes.length > 0);
      crowns += nodes.filter((node) => node.intrinsic.kind === 'aurora').length;
    }
    outcomes[scanner] = { crowns, hits };
  }
  assert.ok(outcomes.hand.crowns > 0 && outcomes.hand.crowns < count / 60);
  assert.ok(outcomes.spectral.crowns > outcomes.hand.crowns * 2);
  assert.ok(outcomes.spectral.hits > outcomes.hand.hits);
  assert.equal(Object.keys(PEARL_KINDS).length, 14);
});

test('a v2 career keeps its old order and active specimen as the other board slots open', () => {
  const old = createCareer(11805);
  delete old.orders;
  delete old.gear.scanner;
  delete old.gear.scanners;
  delete old.grounds;
  delete old.surveyCount;
  delete old.offers.blackridge;
  delete old.offers.vermilion;
  old.order = { id: 'order-1', template: 'small' };
  old.orderSerial = 1;
  old.goal = { type: 'order', order: old.order, fulfilled: false };
  const migrated = snapshot(old);
  assert.equal(migrated.gear.scanner, 'hand');
  assert.ok(migrated.offers.blackridge);
  assert.equal(migrated.surveyCount, 0);
  const board = step(migrated, 'openOrder');
  assert.equal(board.orders.length, 5);
  assert.deepEqual(board.orders[0], old.order);
  assert.deepEqual(board.goal.order, old.order);

  let active = scan(step(migrated, 'depart', { route: 'local' }), 0);
  const { id } = active.activity.candidate;
  delete active.activity.scanner;
  delete active.activity.scanned;
  delete active.activity.alternates;
  delete active.activity.terms.grid;
  const resumed = step(snapshot(active), 'take', { id });
  assert.equal(resumed.activity.working.encounter.id, id);
});
