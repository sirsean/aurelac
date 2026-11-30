import { CONTRACTS } from './content.js';

const grades = ['pristine', 'sound', 'clouded', 'ruined'];
export const surveyGrades = ['common', 'unusual', 'rare'];

export function crewRoll(seed) {
  let mixed = Math.imul(seed ^ seed >>> 16, 0x45d9f3b);
  mixed = Math.imul(mixed ^ mixed >>> 16, 0x45d9f3b);
  return ((mixed ^ mixed >>> 16) >>> 0) / 4294967296;
}

export function muster(state, rotation = 0) {
  const seed = (state.rng ^ Math.imul(rotation + 1, 0x6d2b79f5)) >>> 0;
  const roster = Object.entries(CONTRACTS)
    .map(([id, terms], index) => ({ id, terms, draw: crewRoll(seed + index) }))
    .sort((first, second) => first.draw - second.draw);
  const eligible = roster.filter(({ terms }) => terms.required <= state.reputation);
  const posted = new Set([
    'survey',
    eligible.find(({ terms }) => terms.role === 'scout').id,
    eligible.find(({ terms, id }) => terms.role === 'harvest' && id !== 'survey').id,
  ]);
  const patron = eligible.find(({ terms }) => terms.patron);
  if (patron) posted.add(patron.id);
  for (const { id } of roster) {
    if (posted.size >= 5) break;
    posted.add(id);
  }
  return { rotation, posted: [...posted] };
}

export function rotateCrew(state) {
  state.crewBoard = muster(state, state.crewBoard.rotation + 1);
}

export function acceptsDelivery(terms, grade) {
  const index = grades.indexOf(grade);
  return index >= 0 && index <= grades.indexOf(terms.minimum ?? 'clouded');
}

export function shiftTotals(terms, results) {
  if (terms.role === 'scout') {
    const counts = { common: 0, unusual: 0, rare: 0 };
    for (const { grade } of results) counts[grade]++;
    return {
      ...counts, accepted: results.length, pay: results.length * terms.pay + counts.rare * (terms.rarePay ?? 0),
      rep: results.reduce((sum, { grade }) => sum + terms.rep[grade], 0),
    };
  }
  const counts = { pristine: 0, sound: 0, clouded: 0, ruined: 0 };
  for (const { grade } of results) counts[grade]++;
  const deliveries = results.filter(({ grade }) => acceptsDelivery(terms, grade));
  const rare = deliveries.filter(({ family }) => family === 2).length;
  const quota = deliveries.length >= terms.quota?.count ? terms.quota.coins : 0;
  const pay = deliveries.length * terms.pay + counts.pristine * terms.bonus + rare * (terms.rarePay ?? 0) + quota;
  const rep = grades.reduce((sum, grade) => sum + counts[grade] * terms.rep[grade], 0);
  return { ...counts, accepted: deliveries.length, rare, quota, pay, rep };
}

export function patronOffer(terms, results, seed) {
  const rule = terms.patron;
  if (!rule) return null;
  const qualifying = results.filter(({ grade, family }) => acceptsDelivery(terms, grade)
    && (rule.grade === undefined || rule.grade === grade)
    && (rule.family === undefined || rule.family === family));
  return qualifying.length >= rule.count && crewRoll(seed ^ 0x5eb7c14d) < rule.chance
    ? { status: 'offered', coins: rule.coins, choices: qualifying.map(({ id }) => id) }
    : null;
}

export const liftPenalty = (receipt) => Math.max(receipt.totals.rep, 0) + 4 + receipt.terms.security * 2;
