import { button, escape as e } from './dom.js';
import { ROUTES } from './content.js';
import { CATALOG, holdFor, replacementCost } from './freight.js';
import { GUARDS, WATCHES } from './equipment.js';
import { canBlock, charges, DETOUR, exposedTool, roadNames, roadRisk, wreckSite } from './roads.js';
import { pearlKindName } from './pearls.js';
import { remainingWindow } from './slingback.js';

export function roadPanel(state, route) {
  const run = state.slingback?.run;
  if (!run) return '';
  const watch = WATCHES[state.gear.watch];
  const guard = GUARDS[state.gear.guard];
  const count = charges(state, 'watch');
  const danger = run.readings?.[route];
  const wreck = wreckSite(state) === route;
  const exposed = exposedTool(state);
  const report = route === 'local' ? 'Local Ground is sheltered.' : danger
    ? danger === 'bandits' ? 'Bandits want your richest pearl or 55% of your purse.' : 'Spores eat the most expensive tool on the ground.'
    : run.readings ? 'Clear return road.' : roadRisk(route) + ' risk. Spores destroy tools. Bandits take coins or a pearl.';
  return `<section class="road-panel" aria-label="Road conditions">
    <div class="receiver">
      <div>${watch ? `<strong>${watch.name}</strong> · ${count} / ${watch.charges} sweeps
        <span class="charge-strip" aria-hidden="true">${Array.from({ length: watch.charges },
          (_, i) => `<i${i < count ? ' class="filled"' : ''}></i>`).join('')}</span>` : '<strong>Roads unscanned</strong> · Receivers from 28 coins'}
        ${guard ? `<small>${guard.name} · ${charges(state, 'guard')} / ${guard.charges} escapes</small>` : ''}</div>
      ${watch ? button(run.readings ? 'Scanned' : count ? 'Sweep map' : 'Spent', 'sweep',
        { disabled: !count || run.readings, primary: count && !run.readings })
        : button('Receivers', 'shop-road')}
    </div>
    <p role="status" ${danger ? 'class="hazard-text"' : ''}>${report} ${run.readings ? 'Readings expire on departure.' : watch ? count
      ? 'One charge reads all roads for your next outing.' : 'Recharge aboard the freighter.' : ''}</p>
    ${route !== 'local' && (!run.readings || danger === 'spores') && exposed
      ? `<p class="exposure">Most exposed · <b>${e(CATALOG[exposed].name)}</b> · ${replacementCost(holdFor(state), exposed)} coins to replace</p>` : ''}
    ${wreck ? '<p class="bonus-job"><strong>Wreck signal</strong> · Land a pearl to recover a tool. Save room in the pod.</p>' : ''}
  </section>`;
}

export function incidentView(state) {
  const trip = state.activity;
  const { danger, gear, coins, pearl } = trip.incident;
  const spore = danger === 'spores';
  const guard = GUARDS[state.gear.guard];
  const enough = remainingWindow(state) >= DETOUR;
  const loot = state.pearls[pearl];
  const canPay = coins && (!pearl || coins >= 15);
  const label = loot && pearlKindName(loot.appraisal.kind);
  return `<header class="career-heading rule-heading">
    <div><p class="eyebrow">Return road · ${e(trip.terms.name)}</p><h1>${roadNames[danger]}</h1></div></header>
    <section class="career-card road-incident" data-danger="${danger}">
      <div class="road-plate" aria-hidden="true"><img src="/art/prospecting-${trip.terms.art}.webp" alt="">
        <span class="green-moon">${spore ? 'Spore' : 'Stop'}</span></div>
      <p>${spore ? 'The wind turns. Yellow dust boils against the seals. One instrument is already fizzing.'
        : 'A hand comes up at the barricade. “Settle up here, prospector. Then you can walk.”'}</p>
      <div class="loss-ticket">${loot ? `<canvas data-pearl="${e(pearl)}" width="160" height="130" aria-hidden="true"></canvas>` : ''}
        <div><p class="eyebrow">At risk</p>
        <strong>${gear ? `${e(CATALOG[gear].name)} · ${replacementCost(holdFor(state), gear)} coins to replace`
          : [loot && `${e(label)} · ${loot.offer} coins`, canPay && `${coins} coins from your purse`].filter(Boolean).join(' or ')}</strong></div></div>
      <div class="road-choices">
      ${canBlock(state) ? button(`Use ${guard.name} · ${charges(state, 'guard')} left`, 'cross-road', { value: 'block', primary: true }) : ''}
      ${button(enough ? 'Take the long road · Costs about one outing' : 'Too late for the long road', 'cross-road',
        { value: 'detour', disabled: !enough })}
      ${gear ? button(`Sacrifice ${CATALOG[gear].name}`, 'cross-road', { value: 'gear' }) : ''}
      ${canPay ? button(`Pay ${coins} coins`, 'cross-road', { value: 'coins' }) : ''}
      ${loot ? button(`Give up ${label}`, 'cross-road', { value: 'pearl' }) : ''}
      </div>
      <p class="career-inline-note">${spore ? 'A corroded tool is lost for good.' : 'They take the best pearl in the case or 55% of your coins, with a 15-coin minimum if you carry pearls.'}
      ${enough ? 'The long road saves everything.' : 'The freighter is too close for a detour.'}</p>
      ${loot && trip.salvage && trip.cargo.length === 1 ? '<p class="hazard-text">Give up your last pearl and the salvage stays behind.</p>' : ''}
    </section>`;
}

export function roadAdvice(state, receipt) {
  if (!['gear', 'coins', 'pearl'].includes(receipt.incident?.choice)) return '';
  const available = charges(state, 'watch');
  if (available) return '<p class="career-inline-note">Use Sweep map before the next passage to check every road.</p>';
  if (state.gear.watch) return '<p class="career-inline-note">Receiver spent. Local Ground and crew convoys are safe.</p>';
  return `<div class="road-advice"><span>A wire receiver spots trouble before departure. Crew convoys and Local Ground are safe.</span>
    ${button('Receivers', 'shop-road')}</div>`;
}

export function roadReport(incident, recap = false) {
  if (!incident) return '';
  const { choice, route, danger, coins, gear, kind } = incident;
  const outcome = {
    block: 'Protection held', detour: 'Took the long road', coins: `Lost ${coins} coins`,
    pearl: `Lost ${pearlKindName(kind)}`, gear: `Lost ${CATALOG[gear]?.name}`,
  }[choice];
  return `<p class="road-report">${recap ? e(ROUTES[route].name) + ' · ' : ''}${roadNames[danger]} · <strong>${e(outcome)}</strong></p>`;
}
