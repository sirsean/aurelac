import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTRACTS, ROUTES } from '../src/career/content.js';
import { muster, shiftTotals } from '../src/career/contracts.js';
import { createLift, lampBeams, liftPocket, stepLift } from '../src/career/lift.js';
import { applyCareer, createCareer } from '../src/career/model.js';
import { readCareer } from '../src/career/store.js';
import { visibleCandidates } from '../src/career/survey.js';

const act = (state, type, fields, now = 0) => applyCareer(state, { type, ...fields }, now);
const restore = (state) => readCareer({ getItem: () => JSON.stringify(state) });

function booked(seed, contract) {
  const state = createCareer(seed);
  state.reputation = CONTRACTS[contract].required;
  if (!state.crewBoard.posted.includes(contract)) state.crewBoard.posted.push(contract);
  return act(state, 'hire', { contract });
}

function deliver(state, candidate = state.activity.candidate) {
  state = act(state, 'take', { id: candidate.id });
  const id = state.activity.working.bench.id;
  const bench = structuredClone(state.activity.working.bench);
  bench.harvest.stage = 'stored';
  const { kind, depth, amberDepth } = candidate.intrinsic;
  bench.harvest.appraisal = { outcome: 'Pristine', size: 'Large', diameter: 25, clarity: 96, kind, depth, amberDepth };
  return act(state, 'finish', { id, bench });
}

function solveLift(attempt, careful) {
  const game = createLift(attempt);
  const trace = [];
  while (!game.outcome) {
    if (!careful || game.tick % 3 === 0) {
      const beam = lampBeams(game).find(({ y, half }) => game.y > y - half - game.radius - 5);
      let target = liftPocket;
      if (careful && beam) {
        const staging = beam.y + beam.half + game.radius + 8;
        const aligned = Math.abs(beam.x - game.x) <= beam.gap - game.radius - 12;
        target = { x: Math.round(beam.x), y: Math.round(game.y >= staging && !aligned
          ? staging : beam.y - beam.half - game.radius - 9) };
      }
      trace.push([game.tick + 1, target.x, target.y]);
    }
    const [, x, y] = trace.at(-1);
    stepLift(game, { x, y });
  }
  return { outcome: game.outcome, ticks: game.tick, trace };
}

test('postings persist across reload, rotate after solo and crew returns, and preserve playable jobs at each rank', () => {
  let state = createCareer(964);
  const original = state.crewBoard;
  assert.deepEqual(restore(state).crewBoard, original);
  state = act(state, 'depart', { route: 'local' });
  assert.deepEqual(state.crewBoard, original);
  state = act(state, 'leave');
  assert.equal(state.crewBoard.rotation, 1);
  const variants = new Set();
  for (let shift = 0; shift < 10; shift++) {
    state = act(act(state, 'hire', { contract: 'survey' }), 'leave');
    variants.add(state.crewBoard.posted.toSorted().join(','));
    assert.equal(state.crewBoard.posted.length, 5);
  }
  assert.equal(state.crewBoard.rotation, 11);
  assert.ok(variants.size >= 3);
  for (const reputation of [0, 12, 18, 25, 31, 51, 52, 74, 75, 100]) {
    state.reputation = reputation;
    for (let rotation = 0; rotation < 32; rotation++) {
      const board = muster(state, rotation);
      const active = board.posted.map((id) => CONTRACTS[id]).filter(({ required }) => required <= reputation);
      assert.ok(active.some(({ role }) => role === 'scout'));
      assert.ok(active.filter(({ role }) => role === 'harvest').length >= 2);
      if (reputation >= 52) assert.ok(active.some(({ patron }) => patron));
    }
  }
  state.reputation = 100;
  const away = Object.keys(CONTRACTS).find((id) => !state.crewBoard.posted.includes(id));
  assert.throws(() => act(state, 'hire', { contract: away }), /crew is out/);
});

test('survey reports use the assigned ground and scanner, give standing for traces and leave shells closed', () => {
  let state = booked(57, 'glass');
  const start = state.reputation;
  assert.equal(state.activity.route, 'blackridge');
  assert.equal(state.activity.scanner, 'spectral');
  assert.equal(state.activity.terms.grid, 5);
  assert.equal(state.activity.remaining, ROUTES.blackridge.searches);
  for (const cell of [1, 4, 8, 14, 18, 21]) {
    state = act(state, 'search', { cell });
    const echoes = visibleCandidates(state.activity).sort((a, b) => b.family - a.family);
    if (!echoes.length) continue;
    assert.throws(() => act(state, 'take', { id: echoes[0].id }), /leave the shell closed/);
    state = act(state, 'reportNest', { id: echoes[0].id });
    assert.equal(state.journal[echoes[0].id].outcome, 'Reported');
    for (const echo of echoes.slice(1)) assert.equal(state.journal[echo.id].outcome, 'Passed');
    assert.throws(() => act(state, 'reportNest', { id: echoes[0].id }), /no longer available/);
  }
  assert.equal(Object.keys(state.grounds.blackridge.cells).length, 6);
  state = act(restore(state), 'leave');
  const receipt = state.receipts.at(-1);
  assert.ok(receipt.totals.rare > 0);
  assert.equal(state.reputation, start + receipt.totals.rep);
  assert.equal(state.wallet, receipt.results.length * 2 + receipt.totals.rare * 4);
  assert.deepEqual(state.pearls, {});
  assert.throws(() => act(state, 'beginLift', { id: receipt.id, pearl: receipt.results[0].id }), /already left/);
});

test('quota, quality and rarity rules reward different deliveries', () => {
  const lot = [{ grade: 'clouded', family: 2 }, { grade: 'sound', family: 2 }, { grade: 'pristine', family: 0 }];
  const bulk = shiftTotals(CONTRACTS.scrap, lot);
  const rarities = shiftTotals(CONTRACTS.tarn, lot);
  assert.equal(bulk.accepted, 3);
  assert.equal(bulk.quota, 6);
  assert.equal(bulk.pay, 27);
  assert.equal(rarities.accepted, 2);
  assert.equal(rarities.rare, 1);
  assert.equal(rarities.pay, 23);
});

function patronShift(contract) {
  for (let seed = 0; seed < 50; seed++) {
    let state = booked(seed, contract);
    for (let count = 0; count < 4; count++) {
      const candidate = visibleCandidates(state.activity).sort((a, b) => b.family - a.family)[0];
      state = deliver(state, candidate);
    }
    state = act(state, 'leave');
    const receipt = state.receipts.at(-1);
    if (receipt.award && receipt.totals.rep > 0) return { state: restore(state), receipt };
  }
  throw new Error('No patron offer earned');
}

test('high-standing patrons offer a persistent choice of meaningful coin or a qualifying pearl', () => {
  for (const contract of ['ledger', 'crown']) {
    const { state, receipt } = patronShift(contract);
    const id = receipt.id;
    const pearl = receipt.award.choices.at(-1);
    const coins = act(state, 'claimCrewAward', { id });
    assert.equal(coins.wallet - state.wallet, CONTRACTS[contract].patron.coins);
    const gift = act(state, 'claimCrewAward', { id, pearl });
    assert.equal(gift.wallet, state.wallet);
    assert.equal(gift.pearls[pearl].origin, 'gift');
    assert.equal(gift.pearls[pearl].route, CONTRACTS[contract].route);
    assert.throws(() => act(coins, 'claimCrewAward', { id, pearl }), /offer is closed/);
    assert.throws(() => act(gift, 'beginLift', { id, pearl }), /tally has already closed/);
    const outbound = act(state, 'depart', { route: 'local' });
    const returned = act(outbound, 'leave');
    assert.throws(() => act(returned, 'claimCrewAward', { id, pearl }), /already left/);
  }
});

test('a clean lift keeps the exact pearl and an interrupted or failed lift is charged once', () => {
  const { state, receipt } = patronShift('ledger');
  const { id } = receipt;
  const pearl = receipt.results[1].id;
  const begun = act(state, 'beginLift', { id, pearl }, 1000);
  const tally = begun.receipts.at(-1);
  assert.equal(tally.award.status, 'forfeited');
  assert.ok(tally.lift.penalty > tally.totals.rep);
  assert.throws(() => act(begun, 'beginLift', { id, pearl }), /tally has already closed/);
  assert.throws(() => act(begun, 'endLift', { id, trace: [], ticks: 1 }, 1050), /still on the tray/);
  const { outcome, trace, ticks } = solveLift(tally.lift, true);
  assert.equal(outcome, 'lifted');
  const won = act(begun, 'endLift', { id, trace, ticks }, 1000 + ticks * 20);
  assert.equal(won.pearls[pearl].status, 'kept');
  assert.equal(won.pearls[pearl].origin, 'lifted');
  assert.equal(won.reputation, state.reputation);
  assert.deepEqual(won.pearls[pearl].appraisal, state.journal[pearl].appraisal);
  assert.equal(Object.keys(won.pearls).length, 1);
  const caught = act(restore(begun), 'endLift', { id, abandoned: true }, 2000);
  assert.ok(caught.reputation < CONTRACTS.ledger.required);
  assert.equal(caught.pearls[pearl], undefined);
  assert.equal(caught.wallet, begun.wallet);
  assert.equal(caught.receipts.at(-1).lift.loss, tally.lift.penalty);
  assert.throws(() => act(caught, 'endLift', { id, abandoned: true }), /already ended/);
});

test('an early theft penalty stays larger than the shift reward even at zero standing', () => {
  let state = act(deliver(booked(244, 'survey')), 'leave');
  const receipt = state.receipts.at(-1);
  const id = receipt.id;
  assert.equal(state.reputation, 3);
  state = act(state, 'beginLift', { id, pearl: receipt.results[0].id });
  state = act(restore(state), 'endLift', { id, abandoned: true });
  assert.equal(state.reputation, 0);
  assert.equal(state.standingDebt, 8);
  state = act(deliver(act(state, 'hire', { contract: 'survey' })), 'leave');
  assert.equal(state.reputation, 0);
  assert.equal(state.standingDebt, 5);
  assert.equal(state.receipts.at(-1).standingRepaid, 3);
});

test('reading the lamps beats rushing at every security level across common and large stones', () => {
  for (const security of [1, 3, 5]) {
    let careful = 0;
    let rush = 0;
    for (let seed = 0; seed < 96; seed++) {
      const attempt = { seed, security, radius: seed % 3 ? 10 : 15 };
      careful += Number(solveLift(attempt, true).outcome === 'lifted');
      rush += Number(solveLift(attempt, false).outcome === 'lifted');
    }
    assert.ok(careful > 82, `security ${security}: ${careful} careful wins`);
    assert.ok(careful - rush > 24, `security ${security}: ${careful} careful wins vs ${rush} rush wins`);
    if (security === 5) assert.ok(rush < 20);
  }
});
