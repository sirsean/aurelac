import { ORDERS } from './content.js';

export function depthOf(appraisal) {
  if (appraisal.depth) return appraisal.depth;
  if (!Number.isFinite(appraisal.amberDepth)) return 'amber';
  if (appraisal.amberDepth >= 82) return 'deep';
  return appraisal.amberDepth >= 49 ? 'amber' : 'pale';
}

export function gradeOf(appraisal) {
  if (appraisal.outcome === 'Ruined') return 'ruined';
  if (appraisal.outcome === 'Pristine') return 'pristine';
  if (!Number.isFinite(appraisal.clarity) || appraisal.clarity >= 80) return 'sound';
  return 'clouded';
}

export function offerFor(appraisal) {
  const grade = gradeOf(appraisal);
  if (grade === 'ruined') return 0;
  const size = { Small: 8, Medium: 12, Large: 18 }[appraisal.size] ?? 12;
  const depth = { pale: 100, amber: 125, deep: 150 }[depthOf(appraisal)] ?? 125;
  const clarity = { clouded: 55, sound: 85, pristine: 100 }[grade];
  return Math.max(1, Math.round(size * depth * clarity / 10_000));
}

export function eligibleForOrder(pearl, order) {
  if (!pearl || !order || !['dealer', 'kept'].includes(pearl.status) || pearl.origin !== 'solo') return false;
  const rules = ORDERS[order.template];
  if (!rules) return false;
  const grade = gradeOf(pearl.appraisal);
  return (!rules.route || pearl.route === rules.route)
    && (!rules.size || pearl.appraisal.size === rules.size)
    && (!rules.depth || depthOf(pearl.appraisal) === rules.depth)
    && (grade === 'pristine' || (rules.condition === 'sound' && grade === 'sound'));
}

export function orderTotal(pearls, order) {
  const base = pearls.reduce((sum, pearl) => sum + pearl.offer, 0);
  return { base, bonus: Math.round(base * (ORDERS[order.template]?.premium ?? 0)) };
}
