export class CareerRuleError extends Error {}

export function requireRule(condition, message) {
  if (!condition) throw new CareerRuleError(message);
}
