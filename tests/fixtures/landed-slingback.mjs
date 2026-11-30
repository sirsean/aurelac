import { applyGameAction, createCareer } from '../../src/career/model.js';

export function landedSlingback(seed) {
  const state = applyGameAction(createCareer(seed), { type: 'startSlingback', manifest: 'cargo', seed });
  return applyGameAction(state, { type: 'landSlingback', id: state.slingback.run.id });
}
