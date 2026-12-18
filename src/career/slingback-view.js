import { button, escape as e } from './dom.js';
import { ORDERS, ROUTES } from './content.js';
import { pearlKindName } from './pearls.js';
import { MANIFESTS, MINIMUM_PASSAGE_WINDOW, rankedSlings, remainingWindow, flightBudget } from './slingback.js';
import { SEAL_PAY } from './freight.js';
import { freightStrip, riderLine, settlement } from './freight-view.js';

const shipArt = '/art/slingback-freighter.webp';
const heading = (title, note, nav = '') => `<header class="career-heading rule-heading">
  <div><p class="eyebrow">${note}</p><h1>${title}</h1></div>${nav}</header>`;
const nav = (label, value) => button(label, 'view', { value });
const fact = (label, value) => `<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`;
const coins = (n) => `${n} coins`;
const counted = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;

export function updateSlingbackGauge(container, state) {
  const run = state.slingback?.run;
  const visible = Boolean(run || state.slingback?.arrival);
  container.hidden = !visible;
  if (!visible) return;
  const ratio = run ? 1 - remainingWindow(state) / flightBudget(run) : 1;
  const pickup = state.activity?.working ? 'finish the pull' : state.activity?.incident ? 'road blocked' : 'latch queue';
  const label = run?.ticket ? 'Weigh station' : run?.lastCall && ratio < 1 ? 'Last call' : ratio >= 1 ? `Pickup pass · ${pickup}`
    : ratio >= 0.85 || remainingWindow(state) < MINIMUM_PASSAGE_WINDOW ? 'Final approach' : ratio >= 0.55 ? 'Freighter turning' : 'Outbound pass';
  const phases = Array.from({ length: 12 }, (_, index) => {
    const step = ratio - index * 0.044;
    return ratio >= 1 || step >= 0.49 ? 'red' : step >= 0.27 ? 'orange' : step >= 0.1 ? 'yellow' : 'green';
  });
  // The final lamp reserves the all-red signal for actual castoff.
  if (ratio < 1 && phases.at(-1) === 'red') phases[phases.length - 1] = 'orange';
  if (!container.firstElementChild) container.innerHTML = `<div class="slingback-instrument"><strong>Slingback</strong>
    <div class="slingback-lamps" aria-hidden="true">${phases.map(() => '<i></i>').join('')}</div><span role="status"></span></div>`;
  const status = container.querySelector('[role="status"]');
  if (status.textContent !== label) status.textContent = label;
  container.querySelectorAll('i').forEach((lamp, index) => {
    if (lamp.dataset.light !== phases[index]) lamp.dataset.light = phases[index];
  });
}

export function freighterView(state) {
  const hasLog = Boolean(state.slingback?.log?.length);
  return `${heading('Central–BG Line', 'Freighter · Inbound to Bakhroma Green', nav('Flight log', 'logbook'))}
    <div class="freighter-arrival">
      <figure class="freighter-art"><img src="${shipArt}" width="1440" height="600"
        alt="A parcel-class drop pod in the freighter latch bay, above the green arc of Bakhroma"></figure>
      <section class="career-card freight-dispatch"><p class="eyebrow">Ship dispatch</p><h2>First pass. Parcel pods only.</h2>
        <p>Detach over the Green. Short turnaround. Plan on a handful of pulls. On the second pass we take pods back to Central.</p>
        <p>Watch the pickup lamps. Passage, scans and pulls bring the freighter around. At red, queue for latch. Weigh in before lift. Cargo and tools share the pod.</p>
        ${hasLog ? `<p>${state.slingback.log.length} sealed ${state.slingback.log.length === 1 ? 'manifest' : 'manifests'} aboard.</p>` : ''}
      </section>
    </div>
    ${freightStrip(state)}
    <section class="freight-manifests"><h2>Sign a manifest</h2>
      <p class="career-inline-note">Score 50 for a seal. Each seal pays ${SEAL_PAY} coins. Bonus jobs carry over when you sign the same manifest. Finish one for a tool and another seal. Seals unlock pod refits.</p>
      <div class="career-columns">${Object.entries(MANIFESTS).map(([id, manifest]) => `<article class="career-card freight-manifest">
        <h3>${e(manifest.name)}</h3><p>${e(manifest.terms)}
        ${manifest.allowance ? `<strong>+${manifest.allowance} kg for pearl canisters only.</strong>` : ''}
        ${manifest.orderPay ? `<strong>Earn ${manifest.orderPay} extra coins per filled order.</strong>` : ''}
        ${manifest.fullCasePay ? `<strong>Earn ${manifest.fullCasePay} coins per full case of four or more at port.</strong>` : ''}</p>
        ${riderLine(state, id)}
        ${button('Sign and detach', 'start-slingback', { value: id, primary: true, extra: `aria-label="Sign ${e(manifest.name)} and detach"` })}
      </article>`).join('')}</div>
    </section>
    <div class="career-actions">${button('Practice bench', 'practice')}</div>`;
}

export function transitView(ascent) {
  const name = ascent ? 'Slingback' : 'Drop to the Green';
  return `${heading(name, ascent ? 'Central–BG dispatch · Latch queue' : 'Parcel-class drop pod · Released')}
    <figure class="pod-flight" data-flight="${ascent ? 'ascent' : 'drop'}">
      <div class="pod-window" aria-hidden="true">
        <img class="pod-moon" src="/art/pod-moon.webp" alt="">
        <img class="pod-ground" src="/art/pod-landing.webp" alt="">
        <div class="pod-haze"></div>
        <img class="pod-frame" src="/art/pod-cockpit.webp" alt="">
      </div>
      <figcaption class="flight-signal">
        <p role="status">${ascent ? 'Ground clamps free. Stand by for lift.' : 'Freighter release confirmed. Stand by for entry.'}</p>
        <button type="button" class="career-button" data-pod-audio hidden>Enable cabin audio</button>
      </figcaption>
    </figure>
    `;
}

export function logbookView(state) {
  const ranked = rankedSlings(state);
  return `${heading('Flight log', 'Central–BG Line · Sealed manifests', nav('Freighter', 'freighter'))}
    ${ranked.length ? `<ol class="flight-ranks">${ranked.map((entry) => `<li><button type="button"
      class="port-desk flight-rank" data-act="run-recap" data-value="${entry.id}">
      <strong>${e(MANIFESTS[entry.manifest].name)}</strong><span>Drop ${entry.id} · ${counted(entry.outings.length, 'outing')}${entry.freight ? ` · ${entry.freight.net > 0 ? '+' : ''}${entry.freight.net} coins` : ''}</span>
      <b>${entry.score} / 100</b></button></li>`).join('')}</ol>`
      : '<section class="career-card"><h2>No manifests filed</h2><p>A completed slingback earns a place in this ship’s log.</p></section>'}`;
}

export function slingbackRecap(state, id) {
  const ranked = rankedSlings(state);
  const rank = id ? ranked.findIndex((entry) => String(entry.id) === id) : ranked.findIndex((entry) => entry.id === state.slingback?.serial);
  const entry = ranked[rank];
  if (!entry) return logbookView(state);
  const { components, stats, grades, best } = entry;
  const { primary, secondary, shares } = entry.budget ? MANIFESTS[entry.manifest] : {
    cargo: { primary: 16, secondary: 3 }, trade: { primary: 8, secondary: 3 },
    collection: { primary: 10 }, crew: { primary: 6, secondary: 16, shares: 4 },
  }[entry.manifest];
  const objective = {
    cargo: `${stats.soloPearls} / ${primary} recoveries · ${stats.productiveGrounds} / ${secondary} productive grounds`,
    trade: `${stats.orderKinds} / ${primary} orders · ${stats.rewardKinds} / ${secondary} reward kinds`,
    collection: `${stats.ownedKinds} / ${primary} kinds aboard · ${stats.rareAboard ? 'Rare specimen aboard' : 'Rare specimen still wanted'}`,
    crew: `${stats.fixers} / ${primary} fixers · ${stats.traces} / ${secondary} traces · ${stats.shares} / ${shares} shares`,
  }[entry.manifest];
  return `${heading('Manifest filed', `Slingback complete · Drop ${entry.id}`, nav('Flight log', 'logbook'))}
    ${settlement(entry)}
    <div class="career-columns">
      <section class="career-card flight-score"><p class="eyebrow">${e(MANIFESTS[entry.manifest].name)}</p>
        <h2>${entry.score} <small>/ 100</small></h2>
        <p>Rank ${rank + 1} of ${ranked.length} · ${entry.reason === 'window' ? 'Final pass' : 'Early castoff'}</p>
        <dl class="career-stats">${fact('Extracted value', `${components.value} / 35`)}${fact('Craft', `${components.craft} / 25`)}
          ${fact('Manifest', `${components.manifest} / 40`)}</dl><p>${e(objective)}</p>
      </section>
      <section class="career-card"><h2>Freight aboard</h2><dl class="career-stats">
        ${fact('In purse', coins(entry.wallet))}${fact('Pearl appraisal', coins(entry.aboardValue))}
        ${fact('Dealer proceeds', coins(entry.tradeProceeds))}${fact('Gear', coins(entry.gearInvestment))}
        ${fact('Fares', coins(entry.fares))}${fact('Chem', coins(entry.chemicalSpend))}
        ${fact('Standing', entry.standing)}${entry.debt ? fact('Standing owed', entry.debt) : ''}
      </dl><p>${counted(entry.cargo.length, 'pearl')} aboard · ${counted(entry.discoveries.length, 'kind')} documented</p></section>
      <section class="career-card"><h2>Bench record</h2><dl class="career-stats">${fact('Attempts', entry.attempts)}
        ${Object.entries(grades).map(([grade, count]) => fact(grade, count)).join('')}</dl>
        ${best ? `<div class="freight-best"><canvas width="160" height="130" data-freight-best="${entry.id}" aria-hidden="true"></canvas>
          <p>Best documented pull · ${e(pearlKindName(best.appraisal.kind))} · ${coins(best.offer)} · ${e(best.appraisal.clarity ?? '—')} clarity</p></div>`
          : '<p>No pearl appraised.</p>'}</section>
      <section class="career-card"><h2>Port record</h2><dl class="career-stats">
        ${fact('Outings', entry.outings.length)}${fact('Orders filled', entry.orders.length)}
        ${fact('Survey traces', stats.traces)}${fact('Patron shares', stats.shares)}
        </dl><p>${entry.routes.length ? e(entry.routes.map((route) => ROUTES[route].name).join(' · ')) : 'Crew passage and port work'}</p></section>
    </div>
    <details class="career-card"><summary>Outings and cargo</summary>
      <dl class="career-stats">${Object.entries(entry.costs).map(([kind, units]) => fact(kind, `${units} units`)).join('')}</dl>
      <ol>${entry.outings.map((outing) => `<li>${e(outing.name)} · ${counted(outing.count, outing.kind === 'scout' ? 'trace' : 'pearl')} · ${coins(outing.coins)}
        ${Number.isFinite(outing.units) ? ` · ${counted(outing.units, 'unit')}` : ''}
        ${outing.lift ? ` · ${e(outing.lift === 'lifted' ? 'Clean lift' : 'Tally penalty')}` : ''}</li>`).join('')}</ol>
      <ul>${entry.cargo.map(({ kind, grade, offer }) => `<li>${e(pearlKindName(kind))} · ${e(grade)} · ${coins(offer)}</li>`).join('')}</ul>
      ${entry.orders.length ? `<p>Orders · ${e(entry.orders.map((order) => ORDERS[order].name).join(' · '))}</p>` : ''}
    </details>
    <div class="career-actions">${button('Sign another manifest', 'view', { value: 'freighter', primary: true })}${nav('Ship locker', 'locker')}</div>`;
}
