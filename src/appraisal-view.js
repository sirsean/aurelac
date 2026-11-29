import { drawRecordedPearl, pearlColorName } from './pearl-render.js';
import { PEARL_KINDS } from './career/pearls.js';

export function createAppraisalView(host) {
  const layout = document.querySelector('#appraisal-layout').content.cloneNode(true);
  const details = layout.querySelector('.appraisal-details');
  const plate = layout.querySelector('.pearl-plate');
  const canvas = plate.querySelector('canvas');
  const fields = Object.fromEntries([...layout.querySelectorAll('[data-appraisal]')]
    .map((element) => [element.dataset.appraisal, element]));
  host.append(layout);

  return {
    details,
    show(pearl, appraisal) {
      const lost = appraisal.outcome === 'Ruined';
      fields.outcome.textContent = appraisal.outcome;
      const kind = PEARL_KINDS[appraisal.kind];
      fields.color.textContent = lost ? '' : pearlColorName(pearl, appraisal) + (kind ? ` · ${kind.rarity}` : '');
      fields.size.textContent = `${appraisal.size} · ${appraisal.diameter} mm`;
      fields.amber.textContent = `${appraisal.amberDepth} / 100`;
      fields.clarity.textContent = `${appraisal.clarity} / 100`;
      fields.observation.textContent = appraisal.observation;
      plate.hidden = lost;
      if (!lost) drawRecordedPearl(canvas, pearl, appraisal, true);
    },
  };
}
