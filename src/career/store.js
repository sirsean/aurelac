import { collectedPearls, loadWorkbench } from '../save.js';
import { createCareer, applyGameAction, CAREER_VERSION, restoreHuntingFields } from './model.js';
import { weigh } from './payload.js';
import { shipyard, validateFreight } from './freight.js';
import { offerFor } from './economy.js';
import { SUPPLY_KITS } from './content.js';

export const CAREER_KEY = 'aurelac.career.v2';

export function migrateCareer(storage, clock = performance.now(), wall = Date.now(), seed) {
  const state = createCareer(seed);
  const bench = loadWorkbench(storage, clock, wall);
  function keep(id, seed, appraisal) {
    const key = `legacy/${id}`;
    if (appraisal && appraisal.outcome !== 'Ruined' && !state.pearls[key]) {
      state.pearls[key] = { id: key, seed, origin: 'legacy', status: 'kept', offer: offerFor(appraisal), appraisal };
    }
  }
  for (const { id, seed, appraisal } of collectedPearls(storage)) keep(id, seed, appraisal);
  if (bench) {
    state.gear.blades.basic = bench.blade.wear;
    state.settings = bench.settings;
    if (bench.harvest.appraisal) keep(bench.id, bench.specimen.seed, bench.harvest.appraisal);
    else if (bench.harvest.stage !== 'membrane' || bench.specimen.cut.some(Boolean)) {
      state.legacy = { version: 1, clock, wall, ...bench };
    }
  }
  return state;
}

export function readCareer(storage) {
  const raw = storage.getItem(CAREER_KEY);
  if (raw === null) return null;
  const save = JSON.parse(raw);
  const kitTier = save?.kitTier ?? 0;
  const standingDebt = save?.standingDebt ?? 0;
  if (save?.version !== CAREER_VERSION || !Number.isInteger(save.revision)
    || !Number.isInteger(save.wallet) || save.wallet < 0
    || !Number.isInteger(save.reputation) || save.reputation < 0 || save.reputation > 100
    || !Number.isInteger(standingDebt) || standingDebt < 0
    || !Number.isInteger(save.capacity) || save.capacity < 1 || save.capacity > 6
    || !Number.isInteger(kitTier) || !SUPPLY_KITS[kitTier]
    || !save.gear || !save.locker || !save.settings || !save.offers || !save.pearls || !save.journal || !Array.isArray(save.receipts)) {
    throw new Error('The saved career could not be read. Your existing data is still on this device.');
  }
  validateFreight(save);
  // Include equipment already on the ground when shipyard plans were introduced.
  const ship = save.slingback;
  if (ship?.hold && !ship.hold.plans) {
    ship.hold.plans = shipyard.filter((key) => ship.hold.gear.includes(key) || ship.run?.load?.gear.includes(key));
  }
  if (save.slingback?.run?.ticket) weigh(save);
  return restoreHuntingFields({ ...save, kitTier });
}

export async function openCareerStore() {
  const listeners = new Set();
  let storage;
  let state;
  let writer = false;
  let release;
  let pending = null;
  let problem = '';

  function changed() {
    for (const fn of listeners) fn();
  }

  function claim() {
    if (writer) return Promise.resolve(true);
    if (!navigator.locks) return Promise.resolve(false);
    return new Promise((resolve) => {
      navigator.locks.request(CAREER_KEY, { ifAvailable: true }, async (lock) => {
        if (!lock) return resolve(false);
        writer = true;
        await new Promise((unlock) => {
          release = unlock;
          resolve(true);
        });
      }).catch(() => resolve(false));
    });
  }

  async function initialize() {
    try {
      storage = window.localStorage;
      const latest = readCareer(storage);
      state = latest ?? state ?? migrateCareer(storage);
      if (!await claim()) {
        problem = navigator.locks ? 'This career is open in another tab. Close that tab, then retry here.'
          : 'This browser cannot secure the career save. Open Aurelac in a current browser to continue.';
        return;
      }
      // The other writer may have finished while we were acquiring the lock.
      const committed = readCareer(storage);
      if (committed) state = committed;
      else storage.setItem(CAREER_KEY, JSON.stringify(state));
      problem = '';
    } catch {
      problem = 'The career save is unavailable. Check browser storage and retry.';
    }
  }

  function dispatch(action, now = Date.now()) {
    if (!writer || problem) throw new Error(problem || 'This tab cannot write the career. Retry the save.');
    let current;
    try {
      current = readCareer(storage);
    } catch {
      problem = 'The career save could not be read. Check browser storage and retry.';
      changed();
      throw new Error(problem);
    }
    if (!current || current.revision !== state.revision) {
      if (current) state = current;
      problem = 'The saved career changed in another tab. Retry to reload its latest state.';
      changed();
      throw new Error(problem);
    }
    const next = applyGameAction(state, action, now);
    if (next === state) return state;
    try {
      storage.setItem(CAREER_KEY, JSON.stringify(next));
    } catch {
      // A rejected application never reached the tissue. Retry unlocks it for a new touch.
      pending = action.type === 'dose' ? null : { action: structuredClone(action), now, revision: state.revision };
      problem = 'The last change could not be saved. Free up browser storage, then retry.';
      changed();
      throw new Error(problem);
    }
    state = next;
    pending = null;
    changed();
    return state;
  }

  async function retry() {
    await initialize();
    if (!problem && pending) {
      if (pending.revision !== state.revision) pending = null;
      else {
        try { dispatch(pending.action, pending.now); } catch { /* The save notice is still visible. */ }
      }
    }
    changed();
  }

  addEventListener('storage', (event) => {
    if (event.key !== CAREER_KEY || writer && navigator.locks) return;
    try { state = readCareer(storage) ?? state; } catch { /* Keep the last readable snapshot. */ }
    changed();
  });
  addEventListener('pagehide', () => {
    release?.();
    release = undefined;
    writer = false;
  });
  addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload();
  });

  await initialize();
  if (!state) state = createCareer();
  return {
    get state() { return state; },
    get problem() { return problem; },
    dispatch, retry,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
