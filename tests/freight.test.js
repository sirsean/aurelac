import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyGameAction, createCareer, CareerRuleError } from '../src/career/model.js';
import { readCareer } from '../src/career/store.js';
import { CATALOG, emptyHold, market, REFITS, SHARE_PRICE } from '../src/career/freight.js';
import { riderFor, checkRider } from '../src/career/riders.js';
import { charges, DETOUR, wreckSite } from '../src/career/roads.js';
import { passageUnits, remainingWindow, slingbackView, SLINGBACK_BUDGET } from '../src/career/slingback.js';
import { harvestWithGestures } from './fixtures/career-harvest.mjs';

const act = (state, type, fields) => applyGameAction(state, { type, ...fields }, 1000);
const saved = (state) => readCareer({ getItem: () => JSON.stringify(state) });
const ship = (fields) => ({ ...createCareer(9), slingback: { log: [], serial: 0, hold: { ...emptyHold(), ...fields } } });
const plan = (state, coins, ...gear) => act(state, 'loadPod', { load: { coins, gear } });
function drop(state, seed = 11805, manifest = 'cargo') {
  const inbound = act(state, 'startSlingback', { manifest, seed });
  return act(inbound, 'landSlingback', { id: inbound.slingback.run.id });
}
const dock = (state) => act(state, 'dockSlingback', { id: state.slingback.arrival });
const board = (state) => dock(act(state, 'boardPod'));
const depart = (state, route = 'local') => act(state, 'depart', { route });
function harvest(trip) {
  let scan = trip;
  while (!scan.activity.candidate) scan = act(scan, 'search');
  return harvestWithGestures(act(scan, 'take', { id: scan.activity.candidate.id }), { depth: 3 }).state;
}

test('from zero, bank an unsold harvest, stake it on gear and leave it aboard on a later drop', () => {
  const found = harvest(depart(drop(createCareer(4))));
  const port = act(found, 'leave');
  const offer = Object.values(port.pearls)[0].offer;
  const first = saved(board(port));
  assert.equal(first.slingback.hold.coins, offer);
  assert.ok(offer >= 14);
  let second = drop(saved(plan(first, offer)));
  second = act(second, 'buyKit', { tier: 1 });
  second = act(second, 'buyDose', { chemical: 'fazer', grade: 'standard' });
  const result = board(second);
  assert.equal(result.slingback.hold.coins, offer - 14);
  assert.deepEqual(result.slingback.hold.gear, ['kit/1']);
  assert.equal(result.slingback.log[1].score, 0);
  assert.equal(drop(result).kitTier, 0);
  const third = drop(plan(result, 0, 'kit/1'));
  assert.equal(third.kitTier, 1);
  assert.equal(third.locker.fazer.standard, 0);
  assert.equal(third.slingback.hold.gear.length, 0);
  assert.deepEqual(board(third).slingback.hold, result.slingback.hold);
  assert.equal(first.slingback.hold.coins, offer);
});

test('mount limits, one tool per family, ownership, stake and plan survive round trips', () => {
  const keys = ['kit/1', 'case/4', 'blade/fine', 'scanner/dual', 'case/2'];
  const atShip = ship({ coins: 200, gear: keys });
  for (const load of [{ coins: -1 }, { coins: 91 }, { coins: 2.5 }, { gear: ['case/1'] },
    { gear: ['case/2', 'case/4'] }, { gear: keys.slice(0, 4) }, { gear: ['case/4', 'case/4'] }]) {
    assert.throws(() => act(atShip, 'startSlingback', { manifest: 'cargo', load: { coins: 0, gear: [], ...load } }), CareerRuleError);
  }
  const landed = drop(saved(plan(atShip, 75, 'case/4', 'blade/fine', 'scanner/dual')));
  assert.equal(landed.capacity, 4);
  assert.equal(landed.gear.blade, 'fine');
  assert.equal(landed.gear.scanner, 'dual');
  assert.equal(landed.wallet, 75);
  assert.equal(landed.slingback.hold.coins, 125);
  assert.equal(slingbackView(landed, 'locker'), 'port');
  assert.throws(() => plan(landed, 0), CareerRuleError);
  const back = act(landed, 'boardPod');
  assert.equal(back.slingback.log.at(-1).score, 0);
  assert.throws(() => act(back, 'boardPod'), CareerRuleError);
  const restored = dock(saved(back));
  assert.throws(() => dock(restored), CareerRuleError);
  assert.equal(restored.slingback.hold.coins, 200);
  assert.deepEqual(new Set(restored.slingback.hold.gear), new Set(keys));
});

test('ship refits spend free balance only, unlock passage, commissioning and permanent partnerships', () => {
  const base = ship({ coins: REFITS[1].cost, seals: 2 });
  assert.throws(() => act(plan(base, 20), 'refitPod'), CareerRuleError);
  assert.equal(act(base, 'refitPod').slingback.hold.refit, 1);
  const noPermit = drop(base);
  noPermit.reputation = 100;
  assert.throws(() => depart(noPermit, 'channel'), /permit/);
  const ready = ship({ coins: 20000, seals: 60, refit: 8 });
  const rig = act(ready, 'commission', { key: 'drive/courier' });
  assert.throws(() => act(rig, 'commission', { key: 'drive/courier' }), CareerRuleError);
  const share = act(rig, 'buyShare', { manifest: 'crew' });
  assert.equal(share.slingback.hold.coins, 20000 - SHARE_PRICE - CATALOG['drive/courier'].price);
  assert.throws(() => act(share, 'buyShare', { manifest: 'crew' }), CareerRuleError);
  const atPort = drop(plan(share, 60, 'drive/courier'), 5, 'crew');
  assert.equal(atPort.reputation, 75);
  assert.equal(remainingWindow(depart(atPort, 'channel')), SLINGBACK_BUDGET - 7);
  assert.equal(remainingWindow(act(atPort, 'hire', { contract: 'survey' })), SLINGBACK_BUDGET - 2);
  assert.equal(drop(share).reputation, 60);
  const cargo = act(share, 'buyShare', { manifest: 'cargo' });
  assert.equal(depart(drop(plan(cargo, 60)), 'channel').activity.remaining, 8);
});

test('market is fixed for a drop, rejects unlisted purchases, and permits bringing tools from orbit', () => {
  const possible = new Set(Array.from({ length: 60 }, (_, seed) => JSON.stringify(market(seed))));
  assert.ok(possible.size > 20);
  const seed = Array.from({ length: 100 }, (_, n) => n).find((n) => !market(n).includes('scanner/lattice'));
  const state = ship({ coins: 2000, gear: ['scanner/lattice'] });
  const port = drop(state, seed);
  port.wallet = 2000;
  const buy = { kind: 'scanner', id: 'lattice', buy: true };
  assert.throws(() => act(port, 'equip', buy), /shipment/);
  assert.deepEqual(saved(act(depart(port), 'leave')).slingback.run.stock, market(seed));
  assert.equal(act(drop(plan(state, 0, 'scanner/lattice'), seed), 'equip', buy).wallet, 0);
});

function road(type, guard) {
  const gear = ['watch/wire', 'scanner/spectral', 'case/2', 'blade/fine'];
  if (guard) gear.push(guard);
  const state = plan(ship({ coins: 160, gear, refit: 2 }), 90, ...gear.filter((key) => !key.startsWith('blade')));
  for (let i = 1; i < 500; i++) {
    const port = act(drop(state, i), 'sweep');
    if (port.slingback.run.readings.flats === type) return port;
  }
  throw new Error('Missing seeded hazard');
}

test('sweep spends one shared charge, persists through reload, expires at departure and recharges aboard', () => {
  const original = road('bandits');
  let state = saved(original);
  assert.equal(charges(state, 'watch'), 0);
  assert.throws(() => act(state, 'sweep'), CareerRuleError);
  assert.equal(depart(state, 'flats').activity.danger, 'bandits');
  state = act(depart(state), 'leave');
  assert.equal(state.slingback.run.readings, undefined);
  assert.throws(() => act(state, 'sweep'), CareerRuleError);
  assert.equal(charges(drop(plan(board(state), 0, 'watch/wire')), 'watch'), 1);
  const mast = drop(plan(ship({ gear: ['watch/mast'] }), 0, 'watch/mast'));
  const once = act(depart(act(mast, 'sweep')), 'leave');
  assert.equal(charges(once, 'watch'), 1);
  assert.equal(charges(act(once, 'sweep'), 'watch'), 0);
  assert.equal(original.slingback.run.sweeps, 1);
});

test('spores destroy a deployed upgrade permanently, with a time or protection alternative', () => {
  const start = road('spores', 'guard/wash');
  const fired = act(act(depart(start, 'flats'), 'search'), 'leave');
  const incident = saved(fired);
  assert.equal(incident.activity.incident.gear, 'scanner/spectral');
  assert.throws(() => act(incident, 'leave'), CareerRuleError);
  assert.throws(() => act(incident, 'crossRoad', { choice: 'coins' }), CareerRuleError);
  const avoid = act(incident, 'crossRoad', { choice: 'detour' });
  assert.equal(remainingWindow(avoid), remainingWindow(incident) - DETOUR);
  assert.equal(avoid.receipts.at(-1).windowUnits, passageUnits('flats') + 1 + DETOUR);
  const guarded = act(incident, 'crossRoad', { choice: 'block' });
  assert.equal(charges(guarded, 'guard'), 0);
  assert.equal(guarded.gear.scanner, 'spectral');
  const ruined = act(incident, 'crossRoad', { choice: 'gear' });
  assert.equal(ruined.gear.scanner, 'hand');
  const hold = board(ruined).slingback.hold;
  assert.ok(!hold.gear.includes('scanner/spectral'));
  assert.ok(hold.gear.includes('blade/fine'));
  assert.equal(hold.coins, 155);
});

test('bandits cannot be skipped at zero window, stolen pearls are not scored or banked', () => {
  const pulled = harvest(depart(road('bandits'), 'flats'));
  const id = pulled.activity.cargo[0];
  assert.ok(id);
  pulled.slingback.run.costs.scan += remainingWindow(pulled) - 1;
  const end = saved(act(pulled, 'search'));
  assert.equal(remainingWindow(end), 0);
  assert.equal(end.activity.incident.pearl, id);
  assert.throws(() => act(end, 'crossRoad', { choice: 'detour' }), CareerRuleError);
  const lost = act(end, 'crossRoad', { choice: 'pearl' });
  const entry = lost.slingback.log.at(-1);
  assert.equal(entry.stats.soloPearls, 0);
  assert.equal(entry.aboardValue, 0);
  assert.deepEqual(entry.salvage, []);
  assert.equal(lost.slingback.hold.coins, 155);
  const paid = act(end, 'crossRoad', { choice: 'coins' });
  assert.equal(paid.slingback.log.at(-1).wallet, 85 - Math.ceil(85 * .55));
  assert.equal(paid.slingback.log.at(-1).stats.soloPearls, 1);
  assert.throws(() => act(dock(lost), 'crossRoad', { choice: 'pearl' }), CareerRuleError);
});

test('salvage requires landing cargo and is held for the next flight', () => {
  for (let seed = 0; seed < 100; seed++) {
    const start = drop(plan(ship({ coins: 10 }), 10), seed);
    if (wreckSite(start) !== 'flats') continue;
    const field = depart(start, 'flats');
    if (field.activity.danger) continue;
    const key = field.activity.salvage;
    assert.ok(CATALOG[key]);
    assert.deepEqual(board(act(field, 'leave')).slingback.hold.gear, []);
    const settled = board(act(harvest(field), 'leave'));
    assert.deepEqual(settled.slingback.hold.gear, [key]);
    return;
  }
  assert.fail('No wreck found');
});

test('multiple conditions must be met for a master job', () => {
  const rider = riderFor({ ranks: { crew: 12 } }, 'crew');
  assert.equal(rider.master, true);
  const [a, b] = rider.tasks;
  assert.equal(checkRider(rider, { [a.key]: a.target, [b.key]: 0 }).met, false);
  assert.equal(checkRider(rider, { [a.key]: a.target, [b.key]: b.target }).met, true);
});

test('older flight saves settle existing equipment without back-paying prior entries', () => {
  const state = drop(createCareer(5));
  delete state.slingback.hold;
  delete state.slingback.run.frames;
  delete state.slingback.run.stock;
  delete state.slingback.run.load;
  state.capacity = 4;
  state.wallet = 19;
  const after = board(saved(state));
  assert.equal(after.slingback.hold.coins, 19);
  assert.deepEqual(after.slingback.hold.gear, ['case/4']);
});

test('a broken locker or an unaffordable staged load cannot silently erase the saved balance', () => {
  assert.throws(() => saved(ship({ gear: ['missing'] })), /locker/);
  const state = plan(ship({ coins: 50 }), 50);
  state.slingback.hold.coins--;
  assert.throws(() => saved(state), /stake/);
  assert.equal(state.slingback.hold.coins, 49);
});

test('relief applies only to the signed job, never awards a free pass, and paired quotas are distinct', () => {
  const state = ship({ ranks: { cargo: 8 }, attempts: { cargo: 2 } });
  assert.equal(riderFor(state.slingback.hold, 'cargo').tasks[0].target, 10);
  const early = board(drop(state));
  assert.equal(early.slingback.hold.attempts.cargo, 2);
  const hold = { ranks: { cargo: 8 }, attempts: { cargo: 3 } };
  assert.equal(riderFor(hold, 'cargo').tasks[0].target, 9);
  assert.equal(riderFor(hold, 'trade').relief, 0);
  for (const manifest of ['cargo', 'collection', 'trade', 'crew']) {
    for (let number = 0; number < 24; number++) {
      const rider = riderFor({ ranks: { [manifest]: number }, attempts: { [manifest]: 99 } }, manifest);
      assert.equal(new Set(rider.tasks.map((task) => task.key)).size, rider.tasks.length);
      assert.ok(rider.tasks.every(({ target }) => target >= 1));
    }
  }
});

test('duplicate gear pays scrap once, basic fallback and reserved equipment always survive', () => {
  const home = ship({ coins: 100, gear: ['watch/wire', 'case/2'] });
  const field = drop(plan(home, 28));
  const back = board(act(field, 'equip', { kind: 'watch', id: 'wire', buy: true }));
  assert.equal(back.slingback.hold.coins, 79);
  assert.deepEqual(back.slingback.hold.gear, home.slingback.hold.gear);
  assert.equal(back.slingback.log[0].freight.scrap, 7);
  const spore = road('spores');
  const leave = act(act(depart(spore, 'flats'), 'search'), 'leave');
  const lost = act(leave, 'crossRoad', { choice: 'gear' });
  assert.ok(board(lost).slingback.hold.gear.includes('blade/fine'));
  assert.equal(depart(lost).activity.danger, null);
});

test('a count bonus follows its manifest across drops and pays once on completion', () => {
  const run = (state, manifest) => board(act(harvest(depart(drop(saved(state), 57, manifest))), 'leave'));
  let state = run(ship(), 'cargo');
  const first = state.slingback.hold.jobs.cargo;
  assert.equal(first.soloPearls.progress, 1);
  state = run(state, 'collection');
  assert.deepEqual(state.slingback.hold.jobs.cargo, first);
  state = run(state, 'cargo');
  assert.equal(state.slingback.hold.jobs.cargo.soloPearls.progress, 2);
  state = run(state, 'cargo');
  assert.equal(state.slingback.hold.ranks.cargo, 1);
  assert.equal(state.slingback.hold.jobs.cargo, undefined);
  assert.ok(state.slingback.log.at(-1).freight.prize);
  assert.deepEqual(state.slingback.log.map((entry) => entry.stats.soloPearls), [1, 1, 1, 1]);
  assert.equal(state.slingback.log.filter((entry) => entry.freight.prize).length, 1);
});

test('repeating a specimen does not advance a distinct-kind job or re-earn gear', () => {
  let state = ship();
  for (let i = 0; i < 4; i++) {
    const flight = drop(saved(state), 57, 'collection');
    state = board(act(harvest(depart(flight)), 'leave'));
    assert.deepEqual(state.slingback.hold.jobs.collection.ownedKinds, { progress: 1, seen: ['amber'] });
    assert.equal(state.slingback.log.at(-1).freight.prize, null);
  }
  state.slingback.hold.jobs.collection.ownedKinds.progress++;
  assert.throws(() => saved(state), /locker could not be read/);
});

test('a high initial standing cannot turn an empty drop into a paid job', () => {
  const state = ship({ refit: 8, ranks: { crew: 3 } });
  const back = board(drop(state, 57, 'crew'));
  assert.equal(back.slingback.log.at(-1).freight.prize, null);
  assert.equal(back.slingback.hold.coins, 0);
  assert.equal(back.slingback.hold.seals, 0);
});
