import { applyCareer, createCareer, emptyStock } from '../src/career/model.js';
import { CASE_PRICES, CONTRACTS, GRADES, ROUTES, supplyKit } from '../src/career/content.js';
import { muster } from '../src/career/contracts.js';
import { gradeOf, offerFor } from '../src/career/economy.js';
import { visibleCandidates } from '../src/career/survey.js';
import { harvestWithGestures } from '../tests/fixtures/career-harvest.mjs';

const act = (state, type, fields = {}, time = 0) => applyCareer(state, { type, ...fields }, time);

function solo(seed, route, capacity, kit = 'free', choice = 'fill') {
  let save = createCareer(seed);
  // This harness starts mature comparison profiles at the same ledger.
  save.wallet = 500;
  save.reputation = ROUTES[route].required;
  save.capacity = capacity;
  save.kitTier = capacity >= 5 ? 3 : capacity >= 3 ? 2 : capacity - 1;
  save.soloTrips = 1;
  const { limit, free } = supplyKit(save);
  const packing = emptyStock();
  const grades = kit === 'premium' ? ['premium', 'basic'] : kit === 'free' ? ['basic'] : ['standard', 'basic'];
  for (const chemical of Object.keys(packing)) {
    packing[chemical].basic = free;
    if (kit === 'free') continue;
    const paid = grades[0];
    const qty = kit === 'mixed' ? Math.max(1, Math.floor(capacity / 2)) : capacity * 2;
    for (let index = 0; index < qty; index++) save = act(save, 'buyDose', { chemical, grade: paid });
    packing[chemical][paid] = qty;
    packing[chemical].basic = Math.min(free, limit - qty);
  }
  const specimens = [];
  let passed = 0;
  let rare = 0;
  save = act(save, 'depart', { route, packing });
  const forecast = save.activity.condition;
  while (save.activity.remaining && save.activity.cargo.length < capacity) {
    save = act(save, 'search');
    const node = save.activity.candidate;
    if (!node) continue;
    rare += node.shell === 'rare' ? 1 : 0;
    if (choice === 'whorl' && node.shell !== 'rare' && node.shell !== 'unusual' && save.activity.remaining > 0) {
      save = act(save, 'pass', { id: node.id });
      passed++;
      continue;
    }
    save = act(save, 'take', { id: node.id });
    const prefer = kit === 'mixed' && node.presentation !== 'tight' && node.shell !== 'rare' ? [...grades].reverse() : grades;
    const result = harvestWithGestures(save, { diffuser: prefer, fazer: prefer, depth: 3 });
    specimens.push({ grade: gradeOf(result.appraisal), ms: result.duration, shape: node.presentation });
    save = result.state;
  }
  save = act(save, 'leave');
  const receipt = save.receipts.at(-1);
  for (const id of receipt.finds) save = act(save, 'sell', { id });
  const supply = Object.values(receipt.used).reduce((sum, amounts) =>
    sum + Object.entries(amounts).reduce((subtotal, [grade, count]) => subtotal + GRADES[grade].price * count, 0), 0);
  return {
    route, capacity, kit, choice, seed, forecast, passed, rare, specimens,
    cargo: receipt.finds.length, gross: receipt.gross, supply, fare: receipt.terms.fare,
    net: save.receipts.at(-1).realized - receipt.terms.fare - supply,
  };
}

function average(values) {
  return (values.reduce((sum, n) => sum + n, 0) / values.length).toFixed(1);
}
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return (sorted.length ? (sorted[mid] + sorted[(sorted.length - 1) >> 1]) / 2 / 1000 : 0).toFixed(1);
}

const sampleSeeds = Array.from({ length: 24 }, (_, index) => (11805 + Math.imul(index, 2654435761)) >>> 0);
const comparison = [];
for (const capacity of [1, 6]) {
  for (const route of Object.keys(ROUTES)) {
    const trips = sampleSeeds.map((seed) => solo(seed, route, capacity));
    comparison.push({ route, capacity, kit: 'free', trips: trips.length,
      meanNet: average(trips.map((trip) => trip.net)), meanCargo: average(trips.map((trip) => trip.cargo)),
      rarePerTrip: average(trips.map((trip) => trip.rare)) });
  }
}
for (const kit of ['free', 'mixed', 'standard', 'premium']) {
  const trips = sampleSeeds.map((seed) => solo(seed, 'flats', 2, kit));
  const specimens = trips.flatMap((trip) => trip.specimens);
  const clean = specimens.filter(({ grade }) => grade === 'pristine');
  comparison.push({ route: 'flats', capacity: 2, kit, trips: trips.length,
    meanNet: average(trips.map((trip) => trip.net)), clean: `${clean.length}/${specimens.length}`,
    medianCleanSeconds: median(clean.map(({ ms }) => ms)),
    medianFlawedSeconds: median(specimens.filter(({ grade }) => grade !== 'pristine').map(({ ms }) => ms)),
    losingTrips: trips.filter(({ net }) => net < 0).length });
}
console.table(comparison);

function earnedStory() {
  const seed = 11805;
  let state = createCareer(seed);
  state = act(act(state, 'depart', { route: 'local' }), 'search');
  state = act(state, 'take', { id: state.activity.candidate.id });
  const first = harvestWithGestures(state, { depth: 2 });
  state = act(first.state, 'leave');
  state = act(state, 'sell', { id: state.receipts.at(-1).finds[0] });
  const firstPayout = state.wallet;
  state = act(state, 'buyCase', { capacity: 2 });
  state = act(state, 'openOrder');
  const packing = emptyStock();
  packing.diffuser.basic = packing.fazer.basic = 2;
  const routeTries = [];
  while (state.orders[0].template === 'flats' && routeTries.length < 8) {
    state = act(state, 'depart', { route: 'flats', packing });
    while (state.activity.remaining > 0 && state.activity.cargo.length < 2) {
      state = act(state, 'search');
      const candidate = state.activity.candidate;
      if (!candidate) continue;
      state = act(state, 'take', { id: candidate.id });
      state = harvestWithGestures(state, { depth: 2 }).state;
    }
    state = act(state, 'leave');
    const open = state.receipts.at(-1);
    routeTries.push({ seed: open.seed, pearls: open.finds.map((id) => [id, gradeOf(state.pearls[id].appraisal)]) });
    const matching = Object.values(state.pearls)
      .filter(({ route, appraisal, status }) => route === 'flats' && ['dealer', 'kept'].includes(status)
        && ['pristine', 'sound'].includes(gradeOf(appraisal)));
    if (matching.length >= 2) {
      state = act(state, 'keep', { id: matching[0].id });
      state = act(state, 'fillOrder', { id: state.orders[0].id, items: matching.slice(0, 2).map(({ id }) => id) });
    }
    for (const id of open.finds.slice(1)) {
      const pearl = state.pearls[id];
      if (pearl.status === 'dealer' && gradeOf(pearl.appraisal) === 'clouded') state = act(state, 'sell', { id });
    }
    if (state.wallet < 5 && state.orders[0].template === 'flats') {
      const spare = Object.values(state.pearls).find(({ status }) => status === 'dealer');
      if (spare) state = act(state, 'sell', { id: spare.id });
    }
  }
  const afterCommission = state.wallet;
  state = act(state, 'equip', { kind: 'blade', id: 'fine', buy: true });
  const afterTool = state.wallet;
  state = act(state, 'hire', { contract: 'survey' });
  const next = state.activity.candidate;
  state = act(state, 'take', { id: next.id });
  state = harvestWithGestures(state, { depth: 2, now: 10 }).state;
  state = act(state, 'leave');
  console.log(JSON.stringify({ seed, firstPayout, secondSlot: CASE_PRICES[0], routeTries,
    afterCommission, afterTool, nextJob: state.receipts.at(-1).terms.name, finalWallet: state.wallet,
    standing: state.reputation, deliveries: state.receipts.at(-1).totals }, null, 2));
}

if (process.argv.includes('--story')) earnedStory();

function playShift(state, contract, clock, policy = 'one', ruinFirst = false) {
  state = act(state, 'hire', { contract }, clock);
  const end = state.activity.endAt;
  const decisions = [];
  const performances = [];
  while (state.activity?.candidate && clock < end) {
    const candidate = bestEcho(state);
    const left = end - clock;
    if (policy === 'bank' && left < 22000) break;
    state = act(state, 'take', { id: candidate.id }, clock);
    const result = harvestWithGestures(state, {
      aim: ruinFirst && performances.length === 0 ? 'ruin'
        : ruinFirst && performances.length === 1 ? 'nick' : 'careful',
      depth: 3, now: clock,
    });
    decisions.push({ shape: candidate.presentation, secondsLeft: Math.ceil(left / 1000) });
    performances.push({ grade: gradeOf(result.appraisal), seconds: result.duration / 1000 });
    state = result.state;
    clock += result.duration + 1100;
    if (policy === 'one' || policy === 'three' && performances.length === 3) break;
    if (ruinFirst && performances.length === 2) break;
  }
  if (state.activity) state = act(state, 'leave', {}, clock);
  return { state, receipt: state.receipts.at(-1), decisions, performances };
}

function bestEcho(state) {
  return visibleCandidates(state.activity).sort((first, second) => second.family - first.family)[0];
}

function playSurvey(state, contract) {
  let clock = 0;
  state = act(state, 'hire', { contract });
  for (let cell = 0; state.activity.remaining; cell++) {
    state = act(state, 'search', { cell }, clock += 1400);
    const node = bestEcho(state);
    if (node) state = act(state, 'reportNest', { id: node.id }, clock += 1600);
  }
  state = act(state, 'leave', {}, clock);
  return { state, receipt: state.receipts.at(-1), seconds: clock / 1000 };
}

function playContract(state, id) {
  if (CONTRACTS[id].role === 'scout') return playSurvey(state, id);
  const shift = playShift(state, id, 0, 'three');
  return { ...shift, seconds: shift.performances.reduce((time, { seconds }) => time + seconds + 1.1, 0) };
}

if (process.argv.includes('--contracts')) {
  const results = Object.entries(CONTRACTS).map(([id, terms]) => {
    const runs = Array.from({ length: 36 }, (_, index) => {
      const save = createCareer(814 + index * 12799);
      save.reputation = terms.required;
      save.crewBoard = muster(save);
      if (!save.crewBoard.posted.includes(id)) save.crewBoard.posted.push(id);
      return playContract(save, id);
    });
    const withShare = runs.filter(({ receipt }) => receipt.award);
    return {
      fixer: terms.captain,
      pay: average(runs.map(({ receipt }) => receipt.totals.pay)),
      standing: average(runs.map(({ receipt }) => receipt.totals.rep)),
      seconds: average(runs.map(({ seconds }) => seconds)),
      patronShares: withShare.length,
      pearlOutvaluesCash: withShare.filter(({ state, receipt }) => receipt.award.choices.some((id) =>
        offerFor(state.journal[id].appraisal) > receipt.award.coins)).length,
    };
  });
  console.table(results);
  const advancement = ['harvest', 'scout', 'mixed'].map((profile) => {
    const runs = Array.from({ length: 12 }, (_, index) => {
      let state = createCareer(2501 + index * 83);
      let turns = 0;
      let seconds = 0;
      while (state.reputation < 75 && turns < 28) {
        const role = profile === 'mixed' ? (turns % 2 ? 'harvest' : 'scout') : profile;
        const [id] = state.crewBoard.posted.filter((id) => {
          const terms = CONTRACTS[id];
          return terms.required <= state.reputation && terms.role === role;
        }).sort((a, b) => CONTRACTS[b].required - CONTRACTS[a].required);
        const result = playContract(state, id);
        state = result.state;
        seconds += result.seconds;
        turns++;
      }
      return { turns, seconds, state };
    });
    return {
      profile, runs: runs.length, shifts: average(runs.map(({ turns }) => turns)),
      minutes: average(runs.map(({ seconds }) => seconds / 60)),
      coins: average(runs.map(({ state }) => state.wallet)),
      reached75: runs.filter(({ state }) => state.reputation >= 75).length,
    };
  });
  console.table(advancement);
}

if (process.argv.includes('--profiles')) {
  const bulk = sampleSeeds.map((seed) => solo(seed, 'flats', 6, 'mixed')).find(({ cargo }) => cargo === 6);
  const trophies = sampleSeeds.map((seed) => solo(seed, 'deep', 3, 'premium', 'whorl'));
  console.log('Six-case fixture', JSON.stringify(bulk));
  console.log('Selective Deep Folds', JSON.stringify({
    trips: trophies.length, meanNet: average(trophies.map((trip) => trip.net)),
    finds: trophies.reduce((sum, trip) => sum + trip.cargo, 0),
    rareSeen: trophies.reduce((sum, trip) => sum + trip.rare, 0),
    passed: trophies.reduce((sum, trip) => sum + trip.passed, 0),
    losses: trophies.filter(({ net }) => net < 0).length,
  }));
  let career = createCareer(4347);
  for (let index = 0; career.reputation < 25 && index < 9; index++) {
    const contract = career.reputation >= 12 && career.crewBoard.posted.includes('freight') ? 'freight' : 'survey';
    const shift = playShift(career, contract, index * 300000, 'bank');
    career = shift.state;
    console.log('Invitation path', shift.receipt.terms.name, shift.receipt.totals, career.reputation);
  }
  for (let index = 0; !career.crewBoard.posted.includes('jeweler') && index < 12; index++) {
    career = playShift(career, 'survey', 3000000 + index * 300000, 'one').state;
  }
  const shift = playShift(career, 'jeweler', 7000000, 'bank');
  console.log('Hired specialist', JSON.stringify({
    terms: shift.receipt.terms.name, pay: shift.receipt.totals.pay, decisions: shift.decisions,
    performances: shift.performances,
  }));
  const cautious = playShift(createCareer(4347), 'survey', 0);
  const pressured = playShift(createCareer(4347), 'survey', 0, 'push');
  const recovery = playShift(createCareer(4347), 'survey', 0, 'push', true);
  console.log('Crew comparison', JSON.stringify({
    bank: cautious.receipt.totals, push: pressured.receipt.totals, last: pressured.decisions.at(-1),
    recovery: recovery.performances, finalAfterHorn: !pressured.state.activity,
  }));
}
