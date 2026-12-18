import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyGameAction, createCareer, CareerRuleError } from '../src/career/model.js';
import { CATALOG, emptyHold, dropsLeft, shipyardPrice } from '../src/career/freight.js';
import { readCareer } from '../src/career/store.js';
import { weigh, quote, suggestFreight } from '../src/career/payload.js';
import { remainingWindow, slingbackView } from '../src/career/slingback.js';

const act = (state, type, fields = {}) => applyGameAction(state, { type, ...fields });
const restore = (state) => readCareer({ getItem: () => JSON.stringify(state) });
const home = (fields = {}) => ({ ...createCareer(46), slingback: {
  serial: 0, log: [], hold: { ...emptyHold(), ...fields },
} });
function start(state = home(), gear = [], manifest = 'cargo', coins = 0) {
  const inbound = act(state, 'startSlingback', { manifest, load: { gear, coins } });
  return act(inbound, 'landSlingback', { id: inbound.slingback.run.id });
}
const trip = (port) => act(act(port, 'depart', { route: 'local' }), 'leave');
const dock = (flight) => act(flight, 'dockSlingback', { id: flight.slingback.arrival });
const finish = (port) => dock(act(port, 'boardPod'));
const pearl = (id, kind = 'amber', size = 'Large', offer = 20) => ({
  id, seed: 107, appraisal: { kind, size, outcome: 'Pristine' }, status: 'kept', offer,
});
function fill(state, count) {
  for (let i = 0; i < count; i++) state.pearls[i] = pearl(String(i));
  return state;
}

test('the mounted tool lasts its quoted number of working drops, including the final outing', () => {
  const key = 'watch/wire';
  const life = CATALOG[key].life;
  let state = home({ gear: [key, 'scanner/dual'], life: { 'scanner/dual': 1 } });
  for (let remaining = life; remaining > 0; remaining--) {
    assert.equal(dropsLeft(state.slingback.hold, key), remaining);
    const port = start(restore(state), [key]);
    assert.equal(port.gear.watch, 'wire');
    const used = act(trip(trip(port)), 'sweep');
    assert.equal(used.slingback.run.sweeps, 1);
    state = finish(restore(used));
    assert.equal(state.slingback.hold.life['scanner/dual'], 1);
    assert.equal(state.slingback.hold.gear.includes(key), remaining > 1);
    assert.equal(state.slingback.log.at(-1).freight.kg, remaining > 1 ? CATALOG[key].kg : 0);
  }
  assert.deepEqual(state.slingback.log.at(-1).freight.broken, [key]);
  assert.throws(() => start(state, [key]), CareerRuleError);
  assert.equal(start(state).gear.scanner, 'hand');
});

test('old saves receive full life, empty castoff costs no wear and bad condition is rejected', () => {
  const state = home({ gear: ['scanner/dual'] });
  const flight = start(restore(state), ['scanner/dual']);
  const returned = finish(flight);
  assert.equal(dropsLeft(returned.slingback.hold, 'scanner/dual'), CATALOG['scanner/dual'].life);
  flight.slingback.run.life['scanner/dual'] = -3;
  assert.throws(() => restore(flight), CareerRuleError);
  state.slingback.hold.life = { 'scanner/dual': 0 };
  assert.throws(() => restore(state), CareerRuleError);
});

test('frame upgrades reuse the fitted tool, and new purchases have full life at first docking', () => {
  const keys = ['case/2', 'kit/1'];
  let port = start(home({ gear: keys, coins: 80, life: { 'case/2': 1 } }), keys, 'cargo', 80);
  port = act(trip(port), 'buyCase', { capacity: 3 });
  port = act(port, 'buyKit', { tier: 2 });
  const back = finish(trip(port));
  assert.deepEqual(back.slingback.hold.gear, ['case/3', 'kit/2']);
  assert.deepEqual(back.slingback.hold.life, {});
  assert.deepEqual(back.slingback.log[0].freight.broken, []);
});

test('the final lamp stops for an overweight pod, and only a legal ticket launches once', () => {
  const port = fill(start(home({ refit: 4 })), 7);
  const field = act(port, 'depart', { route: 'local' });
  field.slingback.run.costs.scan += remainingWindow(field) - 1;
  const scale = restore(act(field, 'search', { cell: 0 }));
  assert.equal(slingbackView(scale, 'dealer'), 'weigh');
  assert.equal(remainingWindow(scale), 0);
  assert.equal(scale.slingback.log.length, 0);
  for (const type of ['sealPod', 'boardPod', 'sell', 'depart', 'tick', 'openOrder']) {
    assert.throws(() => act(scale, type, { id: '0' }), CareerRuleError);
  }
  for (const left of [['pearl/0', 'pearl/0'], ['fake'], 'pearl/0', null]) {
    assert.throws(() => act(scale, 'trimPayload', { left }), CareerRuleError);
  }
  let ticket = act(scale, 'trimPayload', { left: ['pearl/0'] });
  ticket = restore(act(ticket, 'preferences', { name: 'sound', value: false }));
  assert.equal(ticket.settings.sound, false);
  assert.equal(weigh(ticket).kg, 12);
  const reset = act(ticket, 'trimPayload', { left: [] });
  assert.throws(() => act(reset, 'sealPod'), CareerRuleError);
  const back = act(ticket, 'sealPod');
  const entry = back.slingback.log[0];
  assert.equal(entry.reason, 'window');
  assert.equal(entry.cargo.length, 6);
  assert.equal(back.slingback.hold.coins, 120);
  assert.equal(entry.aboardValue, 120);
  assert.deepEqual(entry.freight.left, [{ kind: 'amber', value: 20, kg: 2 }]);
  assert.throws(() => act(back, 'sealPod'), CareerRuleError);
  assert.throws(() => act(dock(back), 'sealPod'), CareerRuleError);
});

test('choosing tools or pearls changes both the ship locker and actual proceeds', () => {
  const tool = 'case/4';
  const port = fill(start(home({ gear: [tool], coins: 31, refit: 4 }), [tool], 'cargo', 30), 6);
  port.pearls[5] = pearl('5', 'aurora', 'Large', 80);
  port.pearls.sold = { ...pearl('sold'), status: 'sold' };
  port.pearls.lost = { ...pearl('lost'), status: 'stolen' };
  const scale = act(port, 'boardPod');
  assert.equal(weigh(scale).kg, 15);
  const pack = (left) => act(act(scale, 'trimPayload', { left }), 'sealPod').slingback;
  const keepGear = pack(['pearl/5']);
  assert.equal(keepGear.hold.coins, 31 + 100);
  assert.deepEqual(keepGear.hold.gear, [tool]);
  const keepPearls = pack(['tool/' + tool]);
  assert.equal(keepPearls.hold.coins, 31 + 200);
  assert.equal(keepPearls.log[0].premium, 20);
  assert.equal(keepPearls.log[0].reason, 'early');
  assert.equal(keepPearls.log[0].freight.net, 200);
  assert.ok(keepPearls.log[0].score > keepGear.log[0].score);
  assert.deepEqual(keepPearls.hold.gear, []);
});

test('a lost collection specimen no longer satisfies the charter or its bonus', () => {
  const port = fill(start(home(), [], 'collection'), 20);
  for (const [i, kind] of ['rust', 'cloud', 'aurora'].entries()) port.pearls[i].appraisal.kind = kind;
  port.pearls[2].offer = 160;
  const scale = act(port, 'boardPod');
  const count = Math.floor(weigh(scale).limit / 2);
  const left = Object.keys(port.pearls).slice(count).map((id) => 'pearl/' + id);
  const full = act(scale, 'trimPayload', { left });
  const less = act(full, 'trimPayload', { left: [...left, 'pearl/2'] });
  const receipt = (state) => act(state, 'sealPod').slingback.log[0];
  const projected = quote(full, weigh(full), 'early');
  assert.equal(projected.entry.freight.rider.met, true);
  assert.equal(projected.entry.freight.seals, 2);
  assert.deepEqual(receipt(full), projected.entry);
  assert.equal(receipt(less).freight.rider.met, false);
  assert.equal(receipt(less).freight.prize, null);
  assert.equal(receipt(less).stats.ownedKinds, 3);
  assert.equal(receipt(less).stats.rareAboard, false);
  assert.ok(receipt(less).score < receipt(full).score);
});

test('a specimen rack cannot carry overflow tools, both suggestions fit and salvage has distinct IDs', () => {
  const keys = ['case/6', 'drive/mule', 'guard/wash'];
  let port = start(home({ gear: keys, refit: 4 }), keys, 'collection');
  for (let i = 0; i < 4; i++) {
    port = trip(port);
    port.receipts.at(-1).salvage = 'scanner/dual';
  }
  const waiting = act(port, 'boardPod');
  const cargo = weigh(waiting);
  assert.ok(cargo.kg <= cargo.limit && cargo.excess);
  assert.throws(() => act(waiting, 'sealPod'), CareerRuleError);
  for (const priority of ['tools', 'collection']) {
    const left = suggestFreight(waiting, cargo, priority);
    const ready = act(waiting, 'trimPayload', { left });
    assert.equal(weigh(ready).excess, 0);
    const back = act(ready, 'sealPod');
    const entry = back.slingback.log[0];
    assert.equal(entry.salvage.length, 2);
    assert.equal(entry.freight.scrap, Math.floor(CATALOG['scanner/dual'].price / 4));
    assert.ok(back.slingback.hold.gear.includes('scanner/dual'));
  }
});

test('a fresh duplicate takes the place of worn equipment and scraps the old one only once', () => {
  const key = 'watch/wire';
  const state = trip(start(home({ gear: [key], life: { [key]: 2 } }), [key]));
  state.receipts.at(-1).salvage = key;
  const back = finish(state);
  assert.equal(dropsLeft(back.slingback.hold, key), CATALOG[key].life);
  assert.deepEqual(back.slingback.log[0].freight.renewed, [key]);
  assert.equal(back.slingback.hold.coins, 7);
});

test('shipyard plans survive breakage and halve the next commission, without duplicating the tool', () => {
  const key = 'drive/courier';
  const first = act(home({ coins: 9000, refit: 4 }), 'commission', { key });
  first.slingback.hold.life = { [key]: 1 };
  const back = finish(trip(start(first, [key])));
  assert.deepEqual(back.slingback.hold.gear, []);
  const price = shipyardPrice(back.slingback.hold, key);
  assert.equal(price, CATALOG[key].price / 2);
  const rebuilt = act(restore(back), 'commission', { key });
  assert.equal(rebuilt.slingback.hold.coins, 9000 - CATALOG[key].price - price);
  assert.equal(dropsLeft(rebuilt.slingback.hold, key), CATALOG[key].life);
  assert.throws(() => act(rebuilt, 'commission', { key }), CareerRuleError);
});

test('the freight fee is paid once for a full solo case at port, independent of selling the pearls', () => {
  for (const [manifest, capacity, count, fee] of [
    ['cargo', 4, 4, 30], ['cargo', 4, 3, 0], ['cargo', 6, 4, 0], ['cargo', 3, 3, 0], ['trade', 4, 4, 0],
  ]) {
    const port = fill(trip(start(home(), [], manifest)), count);
    const receipt = port.receipts[0];
    receipt.capacity = capacity;
    receipt.finds = Object.keys(port.pearls);
    for (const p of Object.values(port.pearls)) p.status = 'sold';
    const entry = finish(port).slingback.log[0];
    assert.equal(entry.haulPay, fee);
    assert.equal(entry.freight.credit, fee + entry.freight.sealPay);
    assert.equal(entry.components.value, 0);
  }
});

test('corrosion and wear cannot destroy a tool twice or age a replacement bought on the ground', () => {
  const key = 'watch/wire';
  const onShip = home({ coins: 60, life: { [key]: 1 }, gear: [key] });
  let port = start(onShip, [key], 'cargo', 60);
  const field = act(port, 'depart', { route: 'flats' });
  field.activity.danger = 'spores';
  const road = act(act(field, 'search', { cell: 0 }), 'leave');
  port = act(road, 'crossRoad', { choice: 'gear' });
  port = act(port, 'equip', { kind: 'watch', id: 'wire', buy: true });
  const after = finish(restore(port)).slingback;
  assert.deepEqual(after.hold.gear, [key]);
  assert.equal(dropsLeft(after.hold, key), CATALOG[key].life);
  assert.deepEqual(after.log[0].freight.broken, []);
  assert.deepEqual(after.log[0].freight.acquired, [key]);
});

test('all equipment can expire together without blocking the free route or basic tools', () => {
  const gear = ['watch/wire', 'scanner/spectral', 'blade/fine', 'stone/fine', 'drive/sled', 'guard/shell', 'case/6', 'kit/3'];
  const life = Object.fromEntries(gear.map((key) => [key, 1]));
  const back = finish(trip(start(home({ gear, life, refit: 8 }), gear)));
  assert.equal(back.slingback.log[0].freight.broken.length, 8);
  assert.equal(back.slingback.log[0].freight.kg, 0);
  assert.deepEqual(back.slingback.hold.gear, []);
  const fresh = start(restore(back));
  assert.equal(fresh.wallet, 0);
  assert.equal(fresh.kitTier, 0);
  assert.equal(fresh.capacity, 1);
  assert.equal(fresh.gear.blade, 'basic');
  assert.equal(fresh.gear.stone, 'basic');
  const field = act(fresh, 'depart', { route: 'local' });
  assert.ok(act(field, 'search', { cell: 0 }).activity.candidate);
});

test('an older commissioned tool in flight retains its plans after a loss', () => {
  const key = 'drive/courier';
  const port = start(home({ gear: [key], refit: 4 }), [key]);
  delete port.slingback.hold.plans;
  delete port.slingback.run.life;
  const migrated = restore(port);
  assert.equal(shipyardPrice(migrated.slingback.hold, key), CATALOG[key].price / 2);
  const returned = finish(trip(migrated));
  assert.equal(dropsLeft(returned.slingback.hold, key), CATALOG[key].life);
});
