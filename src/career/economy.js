import { BLADES, ORDERS, STONES } from './content.js';
import { PEARL_KINDS } from './pearls.js';
import { SCANNERS } from './survey.js';
import { WATCHES, GUARDS, DRIVES } from './equipment.js';

export const GEAR = { blade: BLADES, stone: STONES, scanner: SCANNERS, watch: WATCHES, guard: GUARDS, drive: DRIVES };

export const gearList = (kind) => kind === 'watch' ? 'watches' : kind + 's';

export function ownsGear(state, kind, id) {
  return kind === 'blade' ? Object.hasOwn(state.gear.blades, id)
    : (state.gear[gearList(kind)] ?? []).includes(id);
}

export function vacantOrderSlots(state) {
  const occupied = new Set(state.orders.map(({ template }) => ORDERS[template]?.slot));
  return [...new Set(Object.values(ORDERS)
    .filter((order) => state.reputation >= (order.required ?? 0) && !occupied.has(order.slot))
    .map(({ slot }) => slot))];
}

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
  const kind = PEARL_KINDS[appraisal.kind]?.value ?? 100;
  return Math.max(1, Math.round(size * depth * clarity * kind / 1_000_000));
}

export function pearlCredit(pearl) {
  const rarity = PEARL_KINDS[pearl.appraisal.kind]?.rarity;
  return ['Rare', 'Exceptional'].includes(rarity) ? Math.round(pearl.offer * 1.25) : pearl.offer;
}

export function eligibleForOrder(pearl, order) {
  if (!pearl || !order || !['dealer', 'kept'].includes(pearl.status)
    || !['solo', 'gift', 'lifted'].includes(pearl.origin)) return false;
  const rules = ORDERS[order.template];
  if (!rules) return false;
  const grade = gradeOf(pearl.appraisal);
  const kind = pearl.appraisal.kind ?? { 107: 'amber', 154: 'cloud', 263: 'amber', 391: 'violet' }[pearl.seed];
  return (!rules.route || pearl.route === rules.route)
    && (!rules.kind || kind === rules.kind)
    && (!rules.size || pearl.appraisal.size === rules.size)
    && (!rules.depth || depthOf(pearl.appraisal) === rules.depth)
    && (grade === 'pristine' || (rules.condition === 'sound' && grade === 'sound'));
}

export function orderTotal(pearls, order) {
  const base = pearls.reduce((sum, pearl) => sum + pearl.offer, 0);
  return { base, bonus: Math.round(base * (ORDERS[order.template]?.premium ?? 0)) };
}

export function orderReward(state, order, pearls = []) {
  const terms = ORDERS[order.template];
  if (terms.standing) return { coins: 0, standing: terms.standing };
  if (terms.gear) {
    const [kind, id] = terms.gear;
    return ownsGear(state, kind, id) ? { coins: terms.fallback }
      : { coins: 0, gear: terms.gear, gearName: GEAR[kind][id].name };
  }
  if (terms.flat) return { coins: terms.flat };
  const { base, bonus } = orderTotal(pearls, order);
  return { coins: base + bonus, bonus };
}
