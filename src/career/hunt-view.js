import { ORDERS, ROUTES } from './content.js';
import { escape as e } from './dom.js';
import { PEARL_KINDS } from './pearls.js';
import { cellName, cellWear, SCANNERS, scannerFor, terrainAt } from './survey.js';
import { canChart, wreckSite } from './roads.js';

export function huntTarget(state) {
  const goal = state.goal;
  if (goal?.type !== 'order' || goal.fulfilled) return null;
  return ORDERS[goal.order.template];
}

export function huntNote(state, route) {
  const target = huntTarget(state);
  if (!target?.kind) return '';
  const kind = PEARL_KINDS[target.kind];
  const foundHere = route.pearls.some((pool) => Object.hasOwn(pool, target.kind));
  return `<p class="hunt-note"><strong>Hunting ${e(kind.name)}</strong> · ${foundHere
    ? `Listen for a ${e(kind.signal.toLowerCase())}.` : `Try ${e(ROUTES[target.grounds].name)} for this order.`}</p>`;
}

export function routeChart(state, selected) {
  const target = huntTarget(state);
  const readings = state.slingback?.run?.readings;
  const wreck = wreckSite(state);
  return `<section class="field-chart" ${canChart(state, ROUTES.channel) ? 'data-channel' : ''} aria-label="Expedition map">
    <img src="/art/prospecting-chart.webp" width="1260" height="840" alt="">
    <span class="chart-port" style="--x:19%;--y:72%">Prospecting port</span>
    ${Object.entries(ROUTES).map(([id, route]) => {
      if (!canChart(state, route)) return '';
      const hazard = readings?.[id];
      const locked = state.reputation < route.required;
      const hunting = target && (target.grounds === id || target.route === id);
      return `<button type="button" class="chart-site" style="--x:${route.chart[0]}%;--y:${route.chart[1]}%"
        data-act="route" data-value="${id}" ${hazard ? 'data-danger' : ''} aria-pressed="${id === selected}" ${locked ? 'data-locked' : ''} ${hunting ? 'data-hunt-site' : ''}>
        <strong>${e(route.name)}</strong><small>${locked ? `${route.required} standing` : route.fare ? `${route.fare} coins` : 'Free'}</small>
        ${readings ? `<span class="chart-reading">${hazard === 'spores' ? '⚠ Spores' : hazard ? '⚠ Bandits' : 'Clear'}</span>` : ''}
        ${id === wreck ? '<span class="wreck-flag">Wreck</span>' : ''}
      </button>`;
    }).join('')}
  </section>`;
}

export function surveyGrid(state, run, route) {
  const size = run.terms.grid ?? route.grid;
  const scanner = SCANNERS[run.scanner] ?? scannerFor(state);
  const cells = Array.from({ length: size * size }, (_, cell) => {
    const label = cellName(size, cell);
    const scanned = run.scanned?.includes(cell);
    const wear = cellWear(state, run.route, cell);
    const status = scanned ? 'Scanned' : wear > 2 ? 'Worn' : wear > 0 ? 'Worked' : 'Fresh';
    const terrain = terrainAt(size, cell);
    return `<button type="button" data-act="search" data-value="${cell}"
      data-terrain="${terrain.key}" data-wear="${wear}" ${scanned ? 'disabled' : ''}
      aria-label="${scanned ? '' : 'Scan '}${label}, ${terrain.name}, ${status}">
      <strong>${label}</strong><small>${scanned ? status : terrain.name}</small>
    </button>`;
  }).join('');
  return `<p class="eyebrow">${e(scanner.name)}</p>
    <div class="survey-grid" style="--cells:${size}" role="group" aria-label="Survey cells">${cells}</div>
    <p class="career-inline-note">Roots find more nests. Ridges favor rare echoes. Hatched cells are harder to search and recover while you scan other sites.</p>`;
}
