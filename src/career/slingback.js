import { CONTRACTS, ORDERS, ROUTES } from './content.js';
import { gradeOf, offerFor, pearlCredit } from './economy.js';
import { PEARL_KINDS } from './pearls.js';
import { DRIVES } from './equipment.js';
import { visibleCandidates } from './survey.js';

export const SLINGBACK_BUDGET = 200;
export const PASSAGE_UNITS = { local: 2, flats: 3, deep: 4, vermilion: 5, blackridge: 6, channel: 8 };
const CLEARANCE_UNITS = 2;
export const MINIMUM_PASSAGE_WINDOW = PASSAGE_UNITS.local + CLEARANCE_UNITS + 1;
export const BENCH_QUOTAS = { survey: 4, freight: 5, jeweler: 2, scrap: 4, tarn: 4, ledger: 5, crown: 5 };

export const MANIFESTS = {
  cargo: { name: 'Independent cargo', fullCasePay: 30, primary: 16, secondary: 3, terms: 'Land sixteen solo pearls at port across three grounds.' },
  trade: { name: 'Dealer dispatch', primary: 8, secondary: 3, terms: 'Fill eight different posted orders across three kinds of reward.' },
  collection: { name: 'Specimen consignment', allowance: 16, primary: 10, terms: 'Bring ten different pearl kinds aboard, including a rare or exceptional specimen.' },
  crew: { name: 'Hired hands', primary: 6, secondary: 16, shares: 4, terms: 'Complete work for six fixers and file sixteen traces or earn four patron’s shares.' },
};

export function newSlingback(id, manifest, seed) {
  return { id, manifest, seed, inbound: true, costs: { passage: 0, scan: 0, harvest: 0, lift: 0, standby: 0 },
    orders: [], gearInvestment: 0, chemicalSpend: 0 };
}

export function slingbackView(state, requested) {
  if (state.slingback?.arrival) return 'ascent';
  if (state.slingback?.run?.ticket) return 'weigh';
  if (state.slingback?.run?.inbound) return 'drop';
  if (!state.slingback?.run) return ['logbook', 'recap', 'locker'].includes(requested) ? requested : 'freighter';
  return ['freighter', 'logbook', 'recap', 'locker', 'drop', 'ascent', 'weigh'].includes(requested) ? 'port' : requested || 'port';
}

export function remainingWindow(state) {
  const run = state.slingback?.run;
  return run ? SLINGBACK_BUDGET - Object.values(run.costs).reduce((sum, cost) => sum + cost, 0) : Infinity;
}

export function extractionUnits(encounter) {
  const hard = encounter.presentation === 'tight' || encounter.shell === 'rare' || encounter.condition === 'dry';
  return hard ? 4 : 3;
}

export function passageUnits(route, state, crew = false) {
  if (crew) return PASSAGE_UNITS[route] + CLEARANCE_UNITS - (DRIVES[state?.gear.drive]?.crew ?? 0);
  const saved = route === 'local' ? 0 : DRIVES[state?.gear.drive]?.saved ?? 0;
  return PASSAGE_UNITS[route] + CLEARANCE_UNITS - saved;
}

export function passagePossible(state, route, contract) {
  const minimum = contract && CONTRACTS[contract].role !== 'scout' ? 3 : 1;
  return remainingWindow(state) >= passageUnits(route, state, Boolean(contract)) + minimum;
}

export function missionCharge(state, { type, route, contract, id }) {
  if (!state.slingback?.run) return null;
  if (type === 'depart' && Object.hasOwn(PASSAGE_UNITS, route)) return ['passage', passageUnits(route, state)];
  if (type === 'hire' && Object.hasOwn(CONTRACTS, contract)) return ['passage', passageUnits(CONTRACTS[contract].route, state, true)];
  if (type === 'search') return ['scan', 1];
  if (type === 'beginLift') return ['lift', 1];
  if (type === 'take') {
    const specimen = visibleCandidates(state.activity).find((node) => node.id === id);
    if (specimen) return ['harvest', extractionUnits(specimen)];
  }
  return null;
}

export function recordMissionAction(state, before, action) {
  const run = state.slingback.run;
  const spent = before.wallet - state.wallet;
  if (action.type === 'buyCase' || action.type === 'buyKit' || action.type === 'equip') run.gearInvestment += spent;
  if (action.type === 'buyDose') run.chemicalSpend += spent;
  if (action.type === 'beginLift') state.receipts.at(-1).windowUnits++;
  if (action.type === 'fillOrder') {
    const { template } = before.orders.find(({ id }) => id === action.id);
    run.orders.push(template);
  }
}

const unique = (values) => [...new Set(values.filter(Boolean))];
const ratio = (value, target) => Math.min(1, value / target);
const specimenGrades = ['pristine', 'sound', 'clouded', 'ruined'];

function manifestScore(manifest, stats) {
  const { primary, secondary, shares } = MANIFESTS[manifest];
  if (manifest === 'cargo') return 28 * ratio(stats.soloPearls, primary) + 12 * ratio(stats.productiveGrounds, secondary);
  if (manifest === 'trade') return 30 * ratio(stats.orderKinds, primary) + 10 * ratio(stats.rewardKinds, secondary);
  if (manifest === 'collection') return 30 * ratio(stats.ownedKinds, primary) + 10 * Number(stats.rareAboard);
  return 26 * ratio(stats.fixers, primary) + 14 * Math.max(ratio(stats.traces, secondary), ratio(stats.shares, shares));
}

function rewardKind(id) {
  const order = ORDERS[id];
  if (order.gear) return 'gear';
  if (order.standing) return 'standing';
  if (order.flat) return 'bounty';
  return 'premium';
}

export function fullCase(trip) {
  return trip.kind === 'solo' && trip.capacity >= 4 && trip.finds.length === trip.capacity;
}

export function flightStats(state, delivered) {
  const { run } = state.slingback;
  const cargo = Object.values(state.pearls);
  const aboard = delivered ?? cargo.filter(({ status }) => status === 'dealer' || status === 'kept');
  const trips = state.receipts.filter(({ kind }) => kind === 'solo');
  const jobs = state.receipts.filter(({ kind }) => kind === 'crew');
  const rare = (kind) => ['Rare', 'Exceptional'].includes(PEARL_KINDS[kind]?.rarity);
  return {
    fullLoads: trips.filter(fullCase).length,
    rareSolo: trips.flatMap((trip) => trip.finds).filter((id) => rare(state.pearls[id].appraisal.kind)).length,
    channel: trips.filter((trip) => trip.route === 'channel').reduce((sum, trip) => sum + trip.finds.length, 0),
    sales: cargo.reduce((sum, pearl) => sum + (pearl.proceeds ?? 0), 0),
    bounties: run.orders.filter((id) => ORDERS[id].flat).length,
    rareKinds: unique(aboard.map(({ appraisal }) => appraisal.kind).filter(rare)).length,
    exceptional: aboard.filter(({ appraisal }) => PEARL_KINDS[appraisal.kind]?.rarity === 'Exceptional').length,
    keptPristine: aboard.filter(({ appraisal }) => gradeOf(appraisal) === 'pristine').length,
    deliveries: jobs.filter(({ terms }) => terms.role === 'harvest').reduce((sum, job) => sum + job.totals.accepted, 0),
    standing: state.reputation,
    soloPearls: trips.reduce((sum, trip) => sum + trip.finds.length, 0),
    productiveGrounds: unique(trips.filter(({ finds }) => finds.length).map(({ route }) => route)).length,
    orderKinds: unique(run.orders).length,
    rewardKinds: unique(run.orders.map(rewardKind)).length,
    ownedKinds: unique(aboard.map(({ appraisal }) => appraisal.kind)).length,
    rareAboard: aboard.some(({ appraisal }) => rare(appraisal.kind)),
    fixers: unique(jobs.filter(({ totals }) => totals.accepted > 0).map(({ contract }) => contract)).length,
    traces: jobs.filter(({ terms }) => terms.role === 'scout').reduce((sum, receipt) => sum + receipt.totals.accepted, 0),
    shares: jobs.filter(({ award }) => award?.status === 'coins' || award?.status === 'pearl').length,
  };
}

export function sealManifest(state, reason, aboard) {
  const { run } = state.slingback;
  const stats = flightStats(state, aboard);
  const trips = state.receipts.filter(({ kind }) => kind === 'solo');
  const finds = Object.values(state.journal);
  const grades = Object.fromEntries(specimenGrades.map((grade) => [grade, 0]));
  for (const find of finds) {
    if (find.appraisal) grades[gradeOf(find.appraisal)]++;
    else if (find.outcome === 'ruined' || find.outcome === 'Abandoned') grades.ruined++;
  }
  const attempts = Object.values(grades).reduce((sum, count) => sum + count, 0);
  const best = finds.filter(({ appraisal }) => appraisal && gradeOf(appraisal) !== 'ruined')
    .sort((a, b) => offerFor(b.appraisal) - offerFor(a.appraisal) || b.appraisal.clarity - a.appraisal.clarity)[0];
  const aboardValue = aboard.reduce((sum, pearl) => sum + pearlCredit(pearl), 0);
  const components = {
    value: Math.round(35 * Math.sqrt(ratio(Math.max(0, state.wallet + aboardValue - (run.load?.coins ?? 0)), 500))),
    craft: Math.round(25 * (grades.pristine + 0.65 * grades.sound) / (attempts + 4)),
    manifest: Math.round(manifestScore(run.manifest, stats)),
  };
  return {
    id: run.id, manifest: run.manifest, seed: run.seed, reason, costs: { ...run.costs },
    score: Object.values(components).reduce((sum, points) => sum + points, 0), components, stats,
    haulPay: stats.fullLoads * (MANIFESTS[run.manifest].fullCasePay ?? 0),
    wallet: state.wallet, aboardValue, grades, attempts, standing: state.reputation, debt: state.standingDebt,
    routes: unique(trips.map(({ route }) => route)), orders: run.orders, discoveries: unique(finds.map(({ appraisal }) => appraisal?.kind)),
    gearInvestment: run.gearInvestment, chemicalSpend: run.chemicalSpend,
    tradeProceeds: stats.sales,
    premium: aboardValue - aboard.reduce((sum, pearl) => sum + pearl.offer, 0),
    incidents: trips.filter(({ incident }) => incident).map(({ route, incident }) => ({ route, ...incident })),
    sweeps: run.sweeps ?? 0,
    fares: trips.reduce((sum, trip) => sum + trip.terms.fare, 0),
    best: best && { appraisal: best.appraisal, seed: best.seed, offer: offerFor(best.appraisal) },
    cargo: aboard.map((p) => ({ kind: p.appraisal.kind, grade: gradeOf(p.appraisal), offer: pearlCredit(p), status: p.status })),
    outings: state.receipts.map((receipt) => receipt.kind === 'solo'
      ? { name: ROUTES[receipt.route].name, kind: 'solo', count: receipt.finds.length, coins: receipt.realized, units: receipt.windowUnits }
      : { name: receipt.terms.name, kind: receipt.terms.role, count: receipt.totals.accepted, coins: receipt.totals.pay,
        units: receipt.windowUnits, share: receipt.award?.status, lift: receipt.lift?.outcome }),
  };
}

export function rankedSlings(state) {
  return [...(state.slingback?.log ?? [])].sort((a, b) => b.score - a.score || a.id - b.id);
}
