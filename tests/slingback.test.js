import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCareer, applyGameAction, createCareer } from '../src/career/model.js';
import { extractionUnits, rankedSlings, remainingWindow, slingbackView, SLINGBACK_BUDGET } from '../src/career/slingback.js';
import { readCareer } from '../src/career/store.js';
import { harvestWithGestures } from './fixtures/career-harvest.mjs';

const act = (state, type, fields = {}, now = 10) => applyCareer(state, { type, ...fields }, now);
const drop = (state = createCareer(57), manifest = 'cargo') => {
  const started = act(state, 'startSlingback', { manifest, seed: 57 });
  return act(started, 'landSlingback', { id: started.slingback.run.id });
};

test('archived career and in-flight pods cannot take surface actions', () => {
  const old = act(createCareer(57), 'depart', { route: 'local' });
  const depart = { type: 'depart', route: 'local' };
  assert.equal(slingbackView(old, 'field'), 'freighter');
  assert.throws(() => applyGameAction(old, { type: 'search' }), /Sign a manifest/);
  const started = applyGameAction(old, { type: 'startSlingback', manifest: 'cargo', seed: 57 });
  assert.equal(slingbackView(started, 'port'), 'drop');
  assert.throws(() => applyGameAction(started, depart), /touch down/);
  assert.throws(() => applyGameAction(started, { type: 'landSlingback', id: 2 }), /already landed/);
  const landed = applyGameAction(started, { type: 'landSlingback', id: 1 });
  assert.equal(remainingWindow(landed), SLINGBACK_BUDGET);
  const lifted = applyGameAction(landed, { type: 'boardPod' });
  assert.equal(slingbackView(lifted, 'port'), 'ascent');
  assert.deepEqual(lifted.activity, old.activity);
  assert.throws(() => applyGameAction(lifted, { type: 'beginLift' }), /Latch the pod/);
  const docked = applyGameAction(lifted, { type: 'dockSlingback', id: 1 });
  assert.equal(slingbackView(docked, 'port'), 'freighter');
});
const search = (state) => act(act(state, 'depart', { route: 'local' }), 'search', { cell: 0 });
const restore = (state) => readCareer({ getItem: () => JSON.stringify(state) });

test('a drop starts fresh and the freighter restores the entire parked career and latest preferences', () => {
  const old = createCareer(46);
  old.wallet = 123;
  old.capacity = 3;
  old.lastOrder = { template: 'rust', standing: 5 };
  let state = drop(old, 'collection');
  assert.equal(remainingWindow(state), SLINGBACK_BUDGET);
  assert.equal(state.wallet, 0);
  assert.equal(state.capacity, 1);
  assert.equal(state.lastOrder, undefined);
  state = act(restore(state), 'preferences', { name: 'sound', value: false });
  state = act(state, 'boardPod');
  assert.equal(state.wallet, old.wallet);
  assert.equal(state.capacity, old.capacity);
  assert.deepEqual(state.lastOrder, old.lastOrder);
  assert.equal(state.settings.sound, false);
  assert.equal(rankedSlings(state)[0].manifest, 'collection');
  assert.equal(rankedSlings(state)[0].score, 0);
  assert.equal(state.slingback.arrival, 1);
  assert.throws(() => drop(state), /Latch the pod/);
  state = act(restore(state), 'dockSlingback', { id: 1 });
  assert.equal(drop(state).slingback.run.id, 2);
  assert.equal(drop(state).slingback.log.length, 1);
  assert.equal(old.settings.sound, true);
  assert.equal(state.slingback.parked, undefined);
});

test('only valid commitments debit the window, and reaching the limit finishes the paid pull before launch', () => {
  let state = search(drop());
  const id = state.activity.candidate.id;
  assert.equal(remainingWindow(state), SLINGBACK_BUDGET - 5);
  assert.throws(() => act(state, 'take', { id: 'other' }), /no longer on the pad/);
  assert.equal(remainingWindow(state), SLINGBACK_BUDGET - 5);
  state.slingback.run.costs.scan += remainingWindow(state) - extractionUnits(state.activity.candidate);
  state = act(state, 'take', { id });
  assert.equal(remainingWindow(state), 0);
  assert.ok(state.activity.working);
  assert.equal(act(state, 'tick', {}, 500000), state);
  const output = harvestWithGestures(restore(state), { depth: 3, now: 500000 });
  const arrived = output.state;
  assert.equal(arrived.slingback.arrival, 1);
  const entry = rankedSlings(arrived)[0];
  assert.equal(entry.attempts, 1);
  assert.equal(entry.outings.length, 1);
  assert.equal(entry.stats.soloPearls, 1);
  assert.ok(entry.aboardValue > 0);
  assert.equal(Object.values(entry.costs).reduce((sum, value) => sum + value), SLINGBACK_BUDGET);
  assert.throws(() => act(arrived, 'finish', { id, bench: output.bench }), /Latch the pod/);
});

test('survey work uses the last paid scan and banks its report before the freighter takes the pod', () => {
  let state = drop(createCareer(), 'crew');
  state = act(state, 'hire', { contract: 'banks' });
  assert.equal(state.activity.endAt, undefined);
  assert.equal(act(state, 'tick', {}, 5e6), state);
  const candidates = [1, 4, 8, 10, 13];
  for (const cell of candidates) {
    const probe = act(state, 'search', { cell }, 5e6);
    if (probe.activity.candidate) {
      state.slingback.run.costs.scan += remainingWindow(state) - 1;
      state = act(state, 'search', { cell }, 5e6);
      assert.equal(remainingWindow(state), 0);
      state = act(restore(state), 'reportNest', { id: state.activity.candidate.id }, 9e6);
      break;
    }
    state = probe;
  }
  assert.equal(state.slingback.arrival, 1);
  assert.equal(rankedSlings(state)[0].stats.traces, 1);
  assert.equal(rankedSlings(state)[0].outings[0].kind, 'scout');
});

test('slingback crews use their bench allotment and the charter records useful rewarded work', () => {
  let state = act(drop(createCareer(), 'crew'), 'hire', { contract: 'survey' });
  const quota = state.activity.quota;
  assert.equal(quota, 2);
  for (let index = 0; index < quota; index++) {
    state = act(state, 'take', { id: state.activity.candidate.id }, 1e7);
    state = harvestWithGestures(state, { depth: 3, now: 1e7 }).state;
  }
  assert.equal(state.activity, null);
  state = act(state, 'boardPod');
  const entry = rankedSlings(state)[0];
  assert.equal(entry.outings.length, 1);
  assert.equal(entry.stats.fixers, 1);
  assert.equal(entry.attempts, quota);
  assert.ok(entry.components.manifest > 0);
});

test('a residual window seals at port and the log ranks completed passages without changing their identities', () => {
  let state = search(drop());
  state.slingback.run.costs.scan += remainingWindow(state) - 2;
  assert.throws(() => act(state, 'take', { id: state.activity.candidate.id }), /window is too close/);
  state = act(state, 'leave');
  assert.equal(state.slingback.log[0].costs.standby, 2);
  assert.equal(state.slingback.log[0].reason, 'window');
  state = act(state, 'dockSlingback', { id: 1 });
  state = search(drop(state));
  state = act(state, 'take', { id: state.activity.candidate.id });
  state = harvestWithGestures(state, { depth: 3 }).state;
  state = act(act(state, 'leave'), 'boardPod');
  assert.deepEqual(rankedSlings(state).map(({ id }) => id), [2, 1]);
});

test('old pods keep their signed window during a reload and the following flight is short', () => {
  const previous = search(drop());
  delete previous.slingback.run.budget;
  assert.equal(remainingWindow(restore(previous)), 195);
  const next = drop(act(act(act(previous, 'leave'), 'boardPod'), 'dockSlingback', { id: 1 }));
  assert.equal(remainingWindow(restore(next)), 32);
  assert.equal(next.slingback.log[0].budget, 200);
});

test('last call allows a final dispatch payment and seals the account once without another outing', () => {
  const field = search(drop(createCareer(57), 'trade'));
  const node = field.activity.candidate;
  field.slingback.run.costs.scan += remainingWindow(field) - extractionUnits(node) - 7;
  const earned = harvestWithGestures(act(field, 'take', { id: node.id }), { depth: 3 });
  let state = restore(act(earned.state, 'leave'));
  assert.ok(state.slingback.run.lastCall);
  assert.throws(() => act(state, 'hire', { contract: 'banks' }), /too little/);
  state.orders = [{ id: 'job', template: 'deep' }];
  state.pearls[node.id].appraisal.depth = 'deep';
  state = act(state, 'fillOrder', { id: 'job', items: [node.id] });
  assert.throws(() => act(state, 'fillOrder', { id: 'job', items: [node.id] }));
  const entry = act(restore(state), 'boardPod').slingback.log[0];
  assert.equal(entry.reason, 'window');
  assert.equal(entry.costs.standby, 7);
  assert.equal(entry.orderPay, 18);
  assert.equal(entry.stats.orderKinds, 1);
  assert.equal(entry.freight.credit, entry.wallet + entry.orderPay + entry.freight.sealPay);
});

test('the final crew tally remains available for a lift while one lamp is lit', () => {
  let state = act(drop(createCareer(), 'crew'), 'hire', { contract: 'survey' });
  const node = state.activity.candidate;
  state.slingback.run.costs.scan += remainingWindow(state) - extractionUnits(node) - 1;
  state = harvestWithGestures(act(state, 'take', { id: node.id }), { depth: 3 }).state;
  state = restore(act(state, 'leave'));
  assert.ok(state.slingback.run.lastCall);
  const id = state.receipts.at(-1).id;
  const lift = act(state, 'beginLift', { id, pearl: node.id });
  assert.equal(remainingWindow(lift), 0);
  assert.equal(lift.slingback.log.length, 0);
  const returned = act(lift, 'endLift', { id, abandoned: true });
  assert.equal(returned.slingback.log[0].outings[0].lift, 'caught');
  assert.equal(returned.slingback.log[0].costs.lift, 1);
});
