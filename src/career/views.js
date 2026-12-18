import { nodeFor, nodeCode } from '../nodes.js';
import { pearlColorName } from '../pearl-render.js';
import { gradeOf, depthOf, eligibleForOrder, offerFor, orderReward, GEAR, ownsGear, pearlCredit } from './economy.js';
import { goalProgress, shiftTotals } from './model.js';
import { escape as e, button } from './dom.js';
import { huntNote, huntTarget, routeChart, surveyGrid } from './hunt-view.js';
import { PEARL_KINDS, pearlClue, pearlKindName } from './pearls.js';
import { cellName, cellWear, visibleCandidates } from './survey.js';
import { acceptsDelivery, surveyGrades } from './contracts.js';
import { BENCH_QUOTAS, MANIFESTS, fullCase, extractionUnits, passagePossible, remainingWindow } from './slingback.js';
import {
  CASE_PRICES, CHEMICALS, CONDITIONS, CONTRACTS, GRADES, NESTS,
  OBSERVATIONS, ORDERS, ROUTES, SUPPLY_KITS, routeSearches, supplyKit,
} from './content.js';
import { CATALOG, inStock } from './freight.js';
import { FAMILIES as EQUIPMENT } from './equipment.js';
import { charges, canChart } from './roads.js';
import { incidentView, roadAdvice, roadPanel, roadReport } from './road-view.js';
import { payloadNotice } from './payload-view.js';
import { equipmentDetail, riderLine } from './freight-view.js';

const coin = (n) => `${n} ${n === 1 ? 'coin' : 'coins'}`;
const tone = (grade) => grade[0].toUpperCase() + grade.slice(1);
const signed = (number) => number > 0 ? `+${number}` : String(number);
const art = (name) => `/art/prospecting-${name}.webp`;
const stamp = (text) => `<span class="green-moon ink-stamp" aria-hidden="true">${e(text)}</span>`;
const crewRole = (terms) => terms.role === 'scout' ? 'Survey · Report nests' : 'Harvest · Deliver pearls';
const shelf = (title, content, inscription) => `<section class="career-card">${inscription
  ? `<div class="stamped-heading"><h2>${e(title)}</h2>${stamp(inscription)}</div>`
  : `<h2>${e(title)}</h2>`}${content}</section>`;
const actions = (html) => `<div class="career-actions">${html}</div>`;
const stat = (label, value) => `<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`;
const back = (label = 'Port', view = 'port') => button(label, 'view', { value: view });
const ticker = (id) => `<output data-shift-clock="${e(id)}" aria-label="Time remaining"></output>`;
const pearlName = (pearl) => pearlColorName(nodeFor(pearl.seed).pearl, pearl.appraisal);

function heading(title, eyebrow = 'Bakhroma Green', nav = back(), inscription) {
  const label = `<h1>${e(title)}</h1>`;
  return `<header class="career-heading rule-heading"><div><p class="eyebrow">${e(eyebrow)}</p>${inscription
    ? `<div class="stamped-heading">${label}${stamp(inscription)}</div>`
    : label}</div>${nav}</header>`;
}
function routeImage(route, className = '') {
  return `<img class="route-illustration ${className}" src="${art(route.art)}" alt="">`;
}

export function goalCard(state, receipt) {
  const tracked = receipt?.trackedGoal;
  const progress = receipt
    ? tracked?.after > tracked?.before && { caption: tracked.caption, current: tracked.after, target: tracked.target }
    : goalProgress(state);
  if (!progress) return '';
  return `<section class="pinned-goal"><strong>${e(progress.caption)}</strong><span>${progress.current} / ${progress.target}</span></section>`;
}

export function portView(state) {
  const recent = state.receipts.at(-1);
  const mission = state.slingback?.run;
  const nav = [
    ['Solo', 'solo', 'Choose ground, pack a case, and work for your own account.'],
    ['Contracts', 'contracts', 'Take harvest shifts or survey new ground for the port’s fixers.'],
    ['Dealer', 'dealer', 'Sell a haul, keep a find, or fill an order.'],
    ['Outfitter', 'outfitter', 'Buy equipment and stock the locker.'],
    ['Collection', 'collection', 'Inspect retained pearls and read your field journal.'],
  ].filter(([, id]) => !mission?.lastCall || !['solo', 'contracts'].includes(id));
  const ship = mission?.lastCall ? '' : mission ? button('Board the pod early', 'board-pod') : back('Freighter', 'freighter');
  return `${heading('Prospecting port', 'Bakhroma Green', ship)}
    ${mission ? `<p class="desk-observation">Freight manifest · <strong>${e(MANIFESTS[mission.manifest].name)}</strong>
      · ${e(MANIFESTS[mission.manifest].terms)}</p>${riderLine(state, mission.manifest, true)}` : ''}
    ${payloadNotice(state)}
    <div class="port-spread">
      <figure class="port-illustration"><img src="${art('port')}" alt="Field station and cargo platform at Bakhroma Green"><figcaption>Bakhroma Green port</figcaption></figure>
      <div class="port-desks">
        ${nav.map(([title, id, description]) => `<button type="button" class="port-desk" data-act="view" data-value="${id}">
          <span class="desk-rule" aria-hidden="true"></span><span><strong>${e(title)}</strong><span>${e(description)}</span></span><svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true"><path d="M4 15 15 4m-8 0h8v8"/></svg>
        </button>`).join('')}
      </div>
    </div>${goalCard(state)}
    ${recent ? actions(button('Last receipt', 'view', { value: 'receipt' })) : ''}`;
}

function visits(state, id) {
  const trips = state.receipts.filter((receipt) => receipt.kind === 'solo' && receipt.route === id);
  const finds = Object.values(state.journal).filter((find) => find.route === id && !find.contract).length;
  return trips.length ? `${trips.length} ${trips.length === 1 ? 'trip' : 'trips'} · ${finds} ${finds === 1 ? 'nest' : 'nests'} seen` : 'Unvisited';
}

export function soloView(state, routeId, packing, reviewed) {
  const route = ROUTES[routeId];
  const report = state.offers[routeId];
  const condition = CONDITIONS[report.condition];
  const { limit, free } = supplyKit(state);
  const locked = state.reputation < route.required;
  const windowOpen = passagePossible(state, routeId);
  const cells = route.grid ** 2;
  const fresh = Array.from({ length: cells }, (_, index) => cellWear(state, routeId, index)).filter((wear) => wear === 0).length;
  const localKinds = route.pearls.map((pool) =>
    pearlKindName(Object.keys(pool).sort((a, b) => pool[b] - pool[a])[0])).join(' · ');
  const grids = Object.entries(CHEMICALS).map(([chemical, label]) => {
    const packed = packing[chemical];
    const total = Object.values(packed).reduce((sum, n) => sum + n, 0);
    return `<fieldset class="packing"><legend>${label} <span>${total} / ${limit}</span></legend>
      ${reviewed ? `<p class="previous-packing">Last packed ${e(gradeCounts(reviewed.packing?.[chemical]))}.</p>` : ''}
      ${Object.entries(GRADES).map(([grade, spec]) => {
        const available = grade === 'basic' ? free : state.locker[chemical][grade];
        const value = `${chemical}/${grade}`;
        return `<div class="packing-row"><span><strong>${spec.name}</strong><small>${grade === 'basic' ? 'Free issue' : `${available} in locker`}</small></span>
          <div class="dose-stepper">
          ${button('−', 'pack-less', { value, disabled: packed[grade] === 0, extra: `aria-label="Remove ${spec.name} ${label} dose"` })}
          <output aria-label="${spec.name} ${label} packed">${packed[grade]}</output>
          ${button('+', 'pack-more', { value, disabled: total >= limit || packed[grade] >= available, extra: `aria-label="Pack ${spec.name} ${label} dose"` })}
          </div></div>`;
      }).join('')}</fieldset>`;
  }).join('');
  return `${heading('Solo expedition', 'Passage desk')}
    ${routeChart(state, routeId)}
    ${roadPanel(state, routeId)}
    <div class="career-columns"><section class="career-card">
      <p class="eyebrow">${e(visits(state, routeId))}</p><h2>${e(route.name)}</h2>
      <p>${e(route.description)} ${route.bulkSearches ? 'A six-slot case qualifies for the longer survey loop.' : ''}</p>
      ${huntNote(state, route)}
      <dl class="career-stats">${stat('Ground report', condition.name)}${stat('Case capacity', `${state.capacity} ${state.capacity === 1 ? 'slot' : 'slots'}`)}
      ${stat('Fare', coin(route.fare))}${stat('Searches', routeSearches(route, state.capacity, state.slingback?.run?.partner))}
      ${stat('Fresh cells', `${fresh} of ${cells}`)}
      ${stat('Characteristic pearls', localKinds)}
      ${locked ? stat('Access', `${route.required} standing required`)
        : stat('After fare', state.wallet >= route.fare ? coin(state.wallet - route.fare) : 'Insufficient coins')}</dl>
      <p class="desk-observation">${e(OBSERVATIONS.passage[report.condition][report.remark])} ${e(condition.description)}</p>
      ${reviewed ? tripReview(state, reviewed, false) : ''}
    </section>${shelf('Pack supplies', grids + '<p class="career-inline-note">Unused paid doses return to your locker. Free issues expire when you get back.</p>'
      + (reviewed ? actions(button('Outfitter', 'outfit-trip', { value: reviewed.id }))
        : SUPPLY_KITS[(state.kitTier ?? 0) + 1] ? actions(button('Upgrade supply kit', 'view', { value: 'outfitter' })) : ''))}</div>
    <div class="loadout-dock"><div><strong>${e(route.name)}</strong><small>${windowOpen
      ? `${coin(route.fare)} fare · ${state.capacity} ${state.capacity === 1 ? 'slot' : 'slots'}`
      : 'Pickup window too close for this passage'}</small></div>
      ${button('Depart', 'depart', { primary: true, disabled: locked || state.wallet < route.fare || !windowOpen })}</div>`;
}

function encounterPlate(node, ground, routeArt) {
  const nest = NESTS[node.presentation];
  const mark = Number.isFinite(node.injury?.x) && Number.isFinite(node.injury?.y)
    ? `<span class="encounter-wound" style="--wound-x:${node.injury.x / 4}%;--wound-y:${node.injury.y / 3.74}%" aria-label="Recorded injury"></span>` : '';
  return `<figure class="encounter-plate" data-presentation="${e(node.presentation)}" style="--ground:${ground}">
    ${routeArt ? routeImage(routeArt, 'encounter-ground') : ''}
    <div class="encounter-node">
      <img src="/art/husk-${nodeFor(node.seed).shell.art}.webp" alt="${e(nest.name)}">
      ${mark}
    </div>
  </figure>`;
}

export function activityView(state) {
  const run = state.activity;
  if (run.incident) return incidentView(state);
  const crew = run.kind === 'crew';
  const scouting = run.terms.role === 'scout';
  const route = ROUTES[run.route];
  const title = crew ? run.terms.name : route.name;
  const taken = run.working?.encounter;
  const candidates = visibleCandidates(run);
  const stop = button(crew && !scouting ? 'End shift' : 'Return to port', 'leave');
  const total = crew ? shiftTotals(run.terms, run.results) : null;
  const clock = run.endAt ? `<div><dt>Time remaining</dt><dd>${ticker(run.id)}</dd></div>`
    : run.quota ? stat('Bench allotment left', run.quota - run.results.length) : '';
  const stats = crew
    ? `${clock}${scouting
      ? stat('Reported', total.accepted) + stat('Searches left', run.remaining)
      : stat('Delivered', total.accepted) + stat('Ruined', total.ruined)}`
    : stat('Searches left', run.remaining) + stat('Case', `${run.cargo.length} / ${state.capacity}`)
      + stat('Ground', CONDITIONS[run.condition].name);
  let content;
  if (taken) {
    content = `<section class="career-card"><h2>Specimen on the bench</h2>
      <p>${e(NESTS[taken.presentation].name)} · ${e(NESTS[taken.presentation].clue)}</p>
      ${actions(button('Resume harvest', 'resume', { primary: true }) + button('Discard specimen', 'discard', { value: taken.id }) + stop)}</section>`;
  } else if (candidates.length) {
    const target = !crew && huntTarget(state);
    const targetSignal = PEARL_KINDS[target?.kind]?.signal;
    const scan = Number.isInteger(run.lastCell) ? cellName(run.terms.grid ?? route.grid, run.lastCell) : '';
    const cards = candidates.map((node) => {
      const nest = NESTS[node.presentation];
      const echo = pearlClue(node);
      const targetEcho = targetSignal && PEARL_KINDS[node.intrinsic?.kind]?.signal === targetSignal;
      const trace = surveyGrades[node.family];
      const missedWindow = !scouting && remainingWindow(state) < extractionUnits(node);
      return `<section class="encounter-card career-card">${encounterPlate(node, route?.ground ?? '#807b68', route)}
        <div class="encounter-description">${crew && !scouting ? '<p class="eyebrow">On the pad</p>' : ''}<h2>${e(nest.name)}</h2>
        ${echo ? `<p class="echo-readout"><strong>${e(echo)}</strong>${targetEcho ? ' · Matches order echo' : ''}</p>` : ''}
        ${scouting ? `<p>${tone(trace)} trace · +${run.terms.rep[trace]} standing</p>` : ''}
        <p>${e(nest.clue)}</p>
        ${missedWindow ? '<p class="career-inline-note">No time for this pull. Bring the case back.</p>' : ''}
        ${actions(button(scouting ? 'Report nest' : crew ? 'Take node' : 'Harvest', scouting ? 'report-nest' : 'take',
          { value: node.id, primary: true, disabled: missedWindow }) + (crew && !scouting && candidates.length === 1 ? stop : ''))}</div></section>`;
    }).join('');
    content = crew && !scouting
      ? (candidates.length === 1 ? cards : `<p class="eyebrow">Choose a specimen for the bench</p>
        <div class="survey-encounters" data-multiple>${cards}</div>${actions(stop)}`)
      : `<div class="survey-result">
      ${scan ? `<p class="eyebrow">Cell ${scan} · ${candidates.length === 1 ? 'One echo' : `${candidates.length} echoes`}</p>` : ''}
      ${candidates.length > 1 ? '<p>Choose one nest from this scan.</p>' : ''}
      <div class="survey-encounters" ${candidates.length > 1 ? 'data-multiple' : ''}>${cards}</div>
      ${run.remaining === 0 ? `<p class="career-inline-note">Last search. You can still ${scouting ? 'report a nest' : 'harvest a specimen'}.</p>`
        : run.remaining === 1 ? '<p class="career-inline-note">Passing leaves one search. The next cell could be empty.</p>' : ''}
      ${actions(button(run.remaining ? 'Keep looking' : 'Pass this scan', 'pass', { value: candidates[0].id }) + stop)}</div>`;
  } else if (!crew || scouting) {
    const full = !scouting && run.cargo.length >= state.capacity;
    const tooLate = !scouting && remainingWindow(state) < 5;
    const done = full || run.remaining === 0 || tooLate;
    content = done ? `<section class="field-stop career-card">${routeImage(route)}
      <div><h2>${full ? 'Case full' : tooLate ? 'Pickup approaching' : 'Range spent'}</h2>
      <p>${tooLate ? 'No time for another pull. Bring the case back.' : full ? 'Your packed pearls are ready to return.' : 'Return with what you have.'}</p>
      ${actions(button('Return to port', 'leave', { primary: true }))}</div></section>`
      : `<section class="career-card survey-panel"><h2>Survey the ground</h2>
        ${run.observation ? `<p role="status">${e(run.observation)}</p>` : ''}${scouting ? '' : huntNote(state, route)}
        ${surveyGrid(state, run, route)}${actions(stop)}</section>`;
  }
  return `${heading(title, crew ? `${crewRole(run.terms)}${route ? ` · ${route.name}` : ''}` : 'In the field', '')}
    <dl class="career-stats activity-stats">${stats}</dl>
    ${crew ? '' : `<dl class="field-kit" aria-label="Supplies remaining">${Object.entries(CHEMICALS).map(([id, label]) =>
      stat(label, Object.entries(run.packed[id]).filter(([, count]) => count)
        .map(([grade, count]) => `${count} ${grade}`).join(' · ') || 'Empty')).join('')}</dl>`}
    ${crew ? `<p class="desk-observation">${e(run.brief)}</p>` : ''}
    ${run.salvage ? '<p class="bonus-job">Wreck located · Get a pearl back to port to secure the salvage.</p>' : ''}
    ${content ?? ''}`;
}

export function dealerRemark(pearl, surface = pearl.appraisal.surface) {
  const text = pearl.appraisal.observation ?? '';
  const key = Number.isFinite(surface?.chipAngle) || /Chipped/.test(text) ? 'chipped'
    : surface?.scars?.length || /Acid clouding/.test(text) ? 'clouded'
    : surface?.coating?.length || /Coating remains/.test(text) ? 'residue'
    : depthOf(pearl.appraisal) === 'deep' ? 'deep'
    : gradeOf(pearl.appraisal) === 'pristine' ? 'clear' : 'ordinary';
  const options = OBSERVATIONS.dealer[key];
  return options[(pearl.appraisal.pattern ?? pearl.seed ?? 0) % options.length];
}

function pearlFacts(pearl) {
  const { appraisal } = pearl;
  const kind = PEARL_KINDS[appraisal.kind];
  return (kind ? stat('Rarity', kind.rarity) : '') + stat('Size', `${appraisal.size ?? 'Unknown'} · ${appraisal.diameter ?? '—'} mm`)
    + stat('Amber', `${tone(depthOf(appraisal))} · ${appraisal.amberDepth ?? '—'}`)
    + stat('Clarity', `${appraisal.clarity ?? '—'} / 100`)
    + stat('Condition', tone(gradeOf(appraisal)));
}

function pearlCard(pearl, options) {
  return `<article class="career-card dealer-pearl">
    <canvas width="272" height="240" data-pearl="${e(pearl.id)}" data-enlarged aria-hidden="true"></canvas>
    <div><p class="eyebrow">${e(pearl.route ? ROUTES[pearl.route].name : 'Earlier collection')}</p>
    <h2>${e(pearlName(pearl))}</h2>
    <dl class="career-stats">${pearlFacts(pearl)}</dl>
    <p>${e(dealerRemark(pearl))}</p>
    ${pearlCredit(pearl) > pearl.offer ? `<p class="bonus-job">Freighter offer · ${coin(pearlCredit(pearl))}</p>` : ''}
    ${actions(button('Turn under light', 'turn', { value: pearl.id }) + options)}</div></article>`;
}

function rewardText(reward) {
  const payment = reward.gearName ?? (reward.coins || reward.standing === undefined ? coin(reward.coins) : '');
  return [payment, reward.standing !== undefined ? `${reward.standing} standing` : ''].filter(Boolean).join(' + ');
}

function orderCard(state, order, pearls, chosen) {
  const terms = ORDERS[order.template];
  const eligible = pearls.filter((pearl) => eligibleForOrder(pearl, order));
  const selected = eligible.filter(({ id }) => chosen?.has(id));
  const reward = orderReward(state, order, selected);
  const target = PEARL_KINDS[terms.kind];
  const grounds = terms.grounds ?? terms.route;
  const matches = selected.length === terms.count;
  const pinned = state.goal?.type === 'order' && state.goal.order.id === order.id;
  const requirement = terms.description ?? `${terms.count === 1 ? 'One' : terms.count} ${target.name} ·
    ${terms.condition === 'sound' ? 'sound or pristine' : 'pristine'}.`;
  const pay = terms.premium ? `Dealer offer + ${Math.round(terms.premium * 100)}%` : rewardText(reward);
  return `<section class="career-card dealer-order" data-order="${e(order.id)}">
    <p class="eyebrow">${e(terms.dealer)}</p><h2>${e(terms.name)}</h2>
    <p>${e(requirement)}</p>
    <p class="order-reward">${e(pay)}${state.slingback?.run?.manifest === 'trade' ? ` + ${MANIFESTS.trade.orderPay} coins at docking` : ''}${state.slingback?.run?.partner === 'trade' ? ' + 2 standing' : ''}</p>
    ${target ? `<p class="career-inline-note">${e(target.rarity)} · ${e(target.signal)}</p>` : ''}
    ${eligible.length ? `<fieldset class="order-choices"><legend>Choose pearls · ${selected.length}/${terms.count}</legend>
      ${eligible.map((pearl) => `<label>
        <input type="checkbox" data-order-id="${e(order.id)}" data-order-item="${e(pearl.id)}" ${chosen?.has(pearl.id) ? 'checked' : ''}>
        <span>${e(pearlName(pearl))} · ${e(pearl.appraisal.diameter ?? '—')} mm · ${coin(pearl.offer)}${pearl.status === 'kept' ? ' · Kept pearl' : ''}</span>
      </label>`).join('')}</fieldset>` : '<p class="career-inline-note">No owned pearls match yet.</p>'}
    ${actions(button(matches ? `Fulfill for ${rewardText(reward)}` : 'Fulfill order', 'fill-order',
      { value: order.id, primary: true, disabled: !matches })
      + button(pinned ? 'Pinned' : 'Pin order', 'pin-order', { value: order.id, disabled: pinned })
      + (grounds ? button(`Hunt ${ROUTES[grounds].name}`, 'hunt-order', { value: order.id }) : '')
      + button('Decline order', 'decline-order', { value: order.id }))}
  </section>`;
}

export function dealerView(state, chosen, receipt) {
  const pearls = Object.values(state.pearls).filter(({ status }) => status === 'dealer' || status === 'kept');
  const orders = `<section class="order-board" aria-label="Posted orders"><h2>Posted orders</h2>
    <div class="career-columns">${state.orders.map((order) => orderCard(state, order, pearls, chosen.get(order.id))).join('')}</div></section>`;
  const offers = pearls.length ? pearls.map((pearl) => pearlCard(pearl,
      (pearl.status === 'dealer' ? button('Keep in collection', 'keep', { value: pearl.id }) : '')
      + button(`Sell for ${coin(pearl.offer)}`, 'sell', { value: pearl.id, primary: true }))).join('')
    : '<p class="career-inline-note">Ordinary offers appear when you return with pearls.</p>';
  const completed = state.lastOrder;
  return `${heading('Dealer', 'Appraisal counter', back(), 'Dealer')}
    ${payloadNotice(state, true)}
    ${receipt ? actions(button('Trip receipt', 'open-receipt', { value: receipt.id })) : ''}
    ${completed ? `<p class="order-settlement" role="status">${e(ORDERS[completed.template].name)} fulfilled · ${e(rewardText(completed))}</p>` : ''}
    ${receipt && pearls.some(({ status }) => status === 'dealer') ? offers + orders : orders + offers}`;
}

function gradeComparison() {
  const basic = GRADES.basic;
  const gain = (value, reference) => `+${Math.round((value / reference - 1) * 100)}%`;
  return `<div class="grade-samples">${Object.entries(GRADES).map(([id, grade]) => `
    <figure>
      <div class="grade-swatch" style="--spread:${grade.spread}" aria-hidden="true"></div>
      <figcaption>
        <strong>${grade.name}</strong>
        <small><b>Diffuser</b><br>${id === 'basic' ? 'Base spread and wet time'
          : `${gain(grade.spread, basic.spread)} spread<br>${gain(grade.retention, basic.retention)} wet time`}</small>
        <small><b>Fazer</b><br>${id === 'basic' ? 'Base reach and spray time'
          : `${gain(grade.sprayReach, basic.sprayReach)} reach<br>${gain(grade.sprayBudget, basic.sprayBudget)} spray time`}</small>
      </figcaption>
      ${button('Try', 'practice-grade', { value: id, extra: `aria-label="Try ${grade.name} supplies"` })}
    </figure>`).join('')}</div>`;
}

export function outfitterView(state, reviewed) {
  const next = CASE_PRICES[state.capacity - 1];
  const kit = supplyKit(state);
  const nextTier = (state.kitTier ?? 0) + 1;
  const nextKit = SUPPLY_KITS[nextTier];
  const tools = ['watch', 'guard', 'drive', 'scanner', 'blade', 'stone'].map((kind) => {
    const items = Object.entries(GEAR[kind]).filter(([id]) => ownsGear(state, kind, id) || inStock(state, kind, id));
    if (!items.length) return '';
    const rows = items.map(([id, item]) => {
      const equipped = state.gear[kind] === id;
      const owned = ownsGear(state, kind, id);
      const spec = CATALOG[kind + '/' + id];
      const life = state.slingback?.run?.life?.[kind + '/' + id] ?? spec?.life;
      const detail = equipmentDetail(item) + (spec ? ` · ${spec.kg} kg · ${life === 1 ? 'Last drop' : life + ' drops'}` : '');
      const extra = kind === 'blade' && owned ? ` · ${Math.round(state.gear.blades[id] * 100)}% worn`
        : item.charges && equipped ? ` · ${charges(state, kind)} left` : '';
      return `<div class="stock-row"><span><strong>${item.name}</strong><small>${detail}${extra}</small></span>
        ${button(equipped ? 'Equipped' : owned ? 'Equip' : `Buy · ${coin(item.price)}`, 'equip',
        { value: `${kind}/${id}`, disabled: equipped || !owned && state.wallet < item.price })}</div>`;
    }).join('');
    return shelf(EQUIPMENT[kind], rows);
  }).join('');
  const stock = Object.entries(CHEMICALS).map(([chemical, label]) => shelf(label,
    Object.entries(GRADES).map(([grade, item]) => `<div class="stock-row"><span><strong>${item.name}</strong>
      <small>${item.traits[chemical]}</small>
      <small>${grade === 'basic' ? `Up to ${kit.free} free at passage` : `${state.locker[chemical][grade]} in locker`}</small></span>
      ${item.price ? button(`Buy · ${coin(item.price)}`, 'buy-dose', { value: `${chemical}/${grade}`, disabled: state.wallet < item.price }) : ''}
    </div>`).join(''))).join('');
  const nav = reviewed ? button('Back to packing', 'resume-packing', { value: reviewed.id }) : back();
  return `${heading('Outfitter', 'Locker and tools', nav)}
    ${payloadNotice(state)}
    <p class="career-inline-note">Case and kit upgrades rebuild the old frame. New tools start wearing on the next drop.</p>
    <div class="career-columns">${shelf('Storage case', `<p>${state.capacity} of 6 slots fitted. ${next ? `Next upgrade adds one slot for ${coin(next)}. ${CATALOG['case/' + (state.capacity + 1)].kg} kg · ${CATALOG['case/' + (state.capacity + 1)].life} drops.` : 'All slots fitted.'}</p>
      ${next ? actions(button(`Fit ${state.capacity + 1} slots`, 'buy-case', { primary: true, disabled: state.wallet < next })
        + button('Pin case goal', 'pin', { value: 'case' })) : ''}`, 'Case')}
      ${shelf('Supply kit', `<p>Holds ${kit.limit} doses each of Diffuser and Fazer. Passage issues up to ${kit.free} Basic doses of each for free.</p>
        ${nextKit ? `<p>Next kit holds ${nextKit.limit} doses of each, with ${nextKit.free} free. ${CATALOG['kit/' + nextTier].kg} kg · ${CATALOG['kit/' + nextTier].life} drops.</p>
          ${actions(button(`Fit ${nextKit.limit}-dose kit · ${coin(nextKit.price)}`, 'buy-kit',
          { value: nextTier, primary: true, disabled: state.wallet < nextKit.price }))}` : '<p>Largest kit fitted.</p>'}`, 'Kit')}</div>
    <section class="road-stock" id="road-stock"><h2>This drop’s shipment</h2>
      <p>Stock changes with each drop. Allow room for tools on the ride back. All receivers share one battery. Protection shares a separate one. Both recharge aboard.</p>
      <div class="career-columns">${tools}</div></section>
    ${shelf('Compare the grades', `<p>Try each grade on the practice bench. Figures compare a dose with Basic.</p>${gradeComparison()}`)}
    <div class="career-columns">${stock}</div>`;
}

function patronTerms(rule) {
  const requirement = rule.grade ? `${rule.count} pristine pearls` : `${rule.count} clean rare pearls`;
  return `${requirement} give a ${Math.round(rule.chance * 100)}% chance of ${coin(rule.coins)} or a qualifying pearl.`;
}

function contractCard(state, id, terms, reviewing) {
  const locked = state.reputation < terms.required;
  const scouting = terms.role === 'scout';
  const mission = state.slingback?.run;
  const posting = locked ? `${terms.required} standing required` : terms.required ? `${terms.required} standing` : 'Open invitation';
  const payout = scouting ? stat('Per report', coin(terms.pay))
    + stat('Standing per trace', `${terms.rep.common} common · ${terms.rep.unusual} unusual · ${terms.rep.rare} rare`)
    : stat('Per delivery', coin(terms.pay)) + stat('Pristine bonus', coin(terms.bonus))
      + stat('Standing per pearl', `${signed(terms.rep.pristine)} pristine · ${signed(terms.rep.sound)} sound · ${signed(terms.rep.clouded)} clouded · ${terms.rep.ruined} ruined`);
  return `<article class="career-card contract-card${reviewing === id ? ' review-contract' : ''}" data-job="${terms.role}">
    <div class="fixer-heading"><img src="/art/fixer-${id}.webp" width="340" height="338" alt="">
      <div><p class="eyebrow">${e(crewRole(terms))}</p><h2>${e(terms.captain)}</h2><p>${e(terms.name)} · ${e(posting)}</p></div></div>
    <div class="fixer-brief"><q>${e(terms.briefs[0])}</q></div>
    <dl class="career-stats fixer-terms">${stat('Ground', ROUTES[terms.route].name)}${stat('Priority', terms.focus)}
      ${stat('Search crew', scouting ? terms.searcher : `${terms.searcher} · ${terms.weights[2]}% rare stock`)}
      ${mission ? stat(scouting ? 'Survey allotment' : 'Bench allotment', scouting ? `${ROUTES[terms.route].searches} scans`
        : `${BENCH_QUOTAS[id]} specimens`) : stat('Time ashore', `${Math.floor(terms.seconds / 60)}m ${terms.seconds % 60}s`)}
      ${payout}${terms.security ? stat('Tally security', `${terms.security} / 5`) : ''}</dl>
    ${terms.minimum ? '<p class="career-inline-note">Accepts sound or pristine pearls.</p>' : ''}
    ${terms.quota ? `<p class="career-inline-note">${coin(terms.quota.coins)} extra for ${terms.quota.count} deliveries.</p>` : ''}
    ${terms.rarePay ? `<p class="career-inline-note">${coin(terms.rarePay)} extra per rare ${scouting ? 'report' : 'delivery'}.</p>` : ''}
    ${terms.pads ? '<p class="career-inline-note">Choose between two nests for each harvest.</p>' : ''}
    ${terms.patron ? `<p class="patron-note"><strong>Patron’s share</strong> ${patronTerms(terms.patron)}</p>` : ''}
    ${actions(button(scouting ? 'Take survey job' : 'Start harvest shift', 'hire', { value: id, primary: true,
      disabled: locked || !passagePossible(state, terms.route, id) })
      + (locked ? button('Pin invitation', 'pin', { value: id }) : ''))}
    </article>`;
}

export function contractsView(state, reviewing) {
  const posted = state.crewBoard.posted;
  const ordered = [...posted].sort((left, right) => Number(right === reviewing) - Number(left === reviewing)
    || Number(state.reputation < CONTRACTS[left].required) - Number(state.reputation < CONTRACTS[right].required));
  const away = Object.entries(CONTRACTS).filter(([id]) => !posted.includes(id));
  return `${heading('Contracts', 'Crew board')}
    <p class="desk-observation">New postings come in each time you return to port. Survey crews pay for traces. Harvest crews issue supplies and tally each pearl.</p>
    ${goalCard(state)}
    <div class="career-columns fixer-board">${ordered.map((id) => contractCard(state, id, CONTRACTS[id], reviewing)).join('')}</div>
    <details class="career-card fixer-away" ${away.some(([id]) => id === reviewing) ? 'open' : ''}><summary>Fixers out on other work</summary>
      <div class="career-columns">${away.map(([id, terms]) => `<div><p class="eyebrow">${e(crewRole(terms))}</p>
        <strong>${e(terms.captain)}</strong><p>${e(terms.name)} · ${e(terms.focus)}${terms.required ? ` · ${terms.required} standing` : ''}</p>
        ${state.reputation < terms.required ? button('Pin invitation', 'pin', { value: id }) : ''}</div>`).join('')}</div></details>`;
}

function gradeCounts(stock = {}) {
  return Object.entries(stock).filter(([, count]) => count)
    .map(([grade, count]) => `${count} ${GRADES[grade].name}`).join(', ') || 'no doses';
}

function doseCount(stock = {}) {
  return Object.values(stock).reduce((sum, count) => sum + count, 0);
}

function tripReview(state, receipt, onReceipt = true) {
  const finds = Object.values(state.journal).filter((find) => find.activity === receipt.id);
  const shortages = Object.keys(CHEMICALS).flatMap((chemical) => {
    const find = finds.find((item) => item.supplyShortages?.includes(chemical));
    return find ? [{ label: CHEMICALS[chemical], find }] : [];
  });
  const notable = shortages[0]?.find ?? finds.find(({ outcome }) => outcome === 'ruined')
    ?? finds.find(({ outcome }) => outcome === 'clouded')
    ?? finds.find(({ outcome }) => outcome === 'sound' || outcome === 'Abandoned');
  const observations = notable?.appraisal?.observation ?? notable?.injury;
  const supplies = shortages.map(({ label }) => label).join(' and ');
  const advice = supplies ? `Pack one extra dose of ${supplies} or save a dose for a later specimen.`
    : notable?.dryTear ? 'Wet the next fold again as soon as the sheen goes matte.'
      : notable?.untreatedCoating ? 'Spray any amber patches and wipe them before closing the case.' : '';
  const counts = Object.entries(CHEMICALS).map(([chemical, label]) => {
    const used = doseCount(receipt.used[chemical]);
    const packed = doseCount(receipt.packing?.[chemical]);
    return stat(label, `${used} of ${packed} used`);
  }).join('');
  return `<section class="trip-review" aria-label="Last trip notes">
    <p class="eyebrow">${onReceipt ? 'Field notes' : 'Last trip'} · ${e(CONDITIONS[receipt.condition].name)}</p>
    <dl class="career-stats">${counts}</dl>
    ${notable ? `<p><strong>${e(NESTS[notable.presentation].name)} · ${e(nodeCode(notable.seed))} · ${e(tone(notable.outcome))}
      ${notable.appraisal && notable.outcome !== 'ruined' ? ` · ${e(notable.appraisal.clarity)} clarity` : ''}</strong>
      ${typeof observations === 'string' ? `<br>${e(observations)}` : ''}</p>` : ''}
    ${shortages.map(({ label, find }) => `<p>No ${e(label)} left at the ${e(NESTS[find.presentation].name.toLowerCase())}.</p>`).join('')}
    ${advice ? `<p class="career-inline-note">${e(advice)}</p>` : ''}
    ${onReceipt && notable ? actions(button('Inspect specimen', 'receipt-find', { value: notable.id })) : ''}
  </section>`;
}

function foreman(find, receipt) {
  if (!find) return 'No deliveries this shift.';
  const nest = NESTS[find.presentation].name.toLowerCase();
  if (find.outcome === 'ruined') {
    if (typeof find.injury === 'string') return `We lost the ${nest} when you stopped working it.`;
    return `Gas took the pearl in the ${nest}. The injury is marked in the journal.`;
  }
  if (receipt.contract === 'jeweler' && find.outcome === 'pristine') return `That clear edge on the ${nest} earned the full bonus.`;
  if (receipt.contract === 'freight' && find.outcome === 'sound') return 'A sound edge is good freight work. That one made the case.';
  return `The ${nest} came in ${find.outcome}.`;
}

function contractSettlement(state, receipt) {
  const { award, lift, terms } = receipt;
  const latest = receipt.id === state.receipts.at(-1)?.id && !state.activity;
  const mayLift = latest && terms.role === 'harvest' && !lift && (!award || award.status === 'offered');
  const stood = receipt.reputationChange + (receipt.standingRepaid ?? 0) - (lift?.loss ?? 0);
  const outcome = lift?.outcome === 'lifted' ? 'You slipped the pearl into your coat. It’s in your collection.'
    : lift?.outcome === 'caught' ? `Caught at the tally. The pearl stayed with the crew. The port docked ${lift.loss} standing (${signed(stood)} for the shift).${lift.owed ? ` The next ${lift.owed} standing you earn goes toward this penalty.` : ''}` : '';
  const visible = receipt.results.some(({ grade, id }) => grade !== 'ruined' && state.journal[id]?.appraisal);
  const awardText = award?.status === 'coins' ? `You took the patron’s ${coin(award.coins)}.`
    : award?.status === 'pearl' ? 'You took a pearl as your share. It’s in your collection.'
      : award?.status === 'forfeited' ? 'The patron’s offer was forfeited when you tried to lift a pearl.' : '';
  return `<section class="career-card tally-room"><div class="tally-heading"><h2>${terms.role === 'scout' ? 'Filed traces' : 'The tally tray'}</h2>
    ${terms.security ? `<span>Security ${terms.security} / 5</span>` : ''}</div>
    ${award?.status === 'offered' ? `<div class="patron-note"><strong>Patron’s share</strong>
      <p>${latest ? 'Choose coin or one marked pearl from the tray.' : 'The patron’s share went unclaimed.'}</p>
      ${latest ? button(`Take ${coin(award.coins)}`, 'crew-coins', { value: receipt.id, primary: true }) : ''}</div>` : ''}
    ${awardText ? `<p class="patron-note">${e(awardText)}</p>` : ''}
    ${outcome ? `<p class="lift-verdict" data-lift-outcome="${lift.outcome}" role="status">${e(outcome)}</p>` : ''}
    ${mayLift && visible ? '<p class="career-inline-note">One chance before you ship out again. Moving a pearl through the lamp shadows takes a steady hand.</p>' : ''}
    ${!receipt.results.length ? `<p>${terms.role === 'scout' ? 'No traces filed.' : 'The tray came back empty.'}</p>` : `<div class="tally-cards">${receipt.results.map(({ id, grade }) => {
      const find = state.journal[id];
      if (!find) return '';
      const pearl = grade !== 'ruined' && find.appraisal;
      const status = lift?.pearl === id && lift.outcome === 'caught' ? 'Recovered by crew' : find.disposition;
      const value = `${receipt.id}|${id}`;
      const order = pearl && state.orders.find((order) =>
        eligibleForOrder({ ...find, origin: 'gift', status: 'kept' }, order));
      return `<article class="tally-pearl">
        ${pearl ? `<canvas width="164" height="130" data-pearl="${e(id)}" aria-hidden="true"></canvas>` : ''}
        <div><p class="eyebrow">${e(tone(grade))}${terms.role === 'scout' ? ' trace' : ''}</p>
        <h3>${e(pearl ? pearlName(find) : NESTS[find.presentation].name)}</h3>
        ${pearl ? `<p>${e(find.appraisal.diameter)} mm · ${coin(offerFor(find.appraisal))} appraisal${!acceptsDelivery(terms, grade) ? ' · Rejected' : ''}</p>` : ''}
        ${order ? `<p class="career-inline-note">Matches ${e(ORDERS[order.template].name)}</p>` : ''}
        ${status ? `<p class="career-inline-note">${e(tone(status))}</p>` : ''}
        ${actions(button('Inspect', 'receipt-find', { value: id }) + (mayLift && pearl
          ? button('Rehearse', 'rehearse-lift', { value }) + button('Try to lift', 'begin-lift', { value }) : '')
          + (latest && award?.status === 'offered' && award.choices.includes(id)
            ? button('Take as share', 'crew-pearl', { value, primary: true }) : ''))}</div>
      </article>`;
    }).join('')}</div>`}
  </section>`;
}

export function receiptView(state, receipt = state.receipts.at(-1)) {
  if (!receipt) return `${heading('Receipts')}<p>No completed trips or shifts yet.</p>`;
  const solo = receipt.kind === 'solo';
  const lastCall = state.slingback?.run?.lastCall;
  const { totals } = receipt;
  const scouting = receipt.terms.role === 'scout';
  const title = receipt.terms.name;
  const notable = state.journal[receipt.notable];
  const outstanding = solo && receipt.finds.some((id) => state.pearls[id]?.status === 'dealer');
  const kept = solo ? receipt.finds.reduce((sum, id) => sum
    + (state.pearls[id]?.status === 'kept' ? state.pearls[id].offer : 0), 0) : 0;
  const fee = fullCase(receipt) && MANIFESTS[state.slingback?.run?.manifest]?.fullCasePay;
  const toll = receipt.incident?.choice === 'coins' ? receipt.incident.coins : 0;
  const cost = solo ? Object.values(receipt.used)
    .reduce((sum, grades) => sum + grades.standard * GRADES.standard.price + grades.premium * GRADES.premium.price, 0) : 0;
  return `${heading(title, solo ? 'Trip receipt' : `${scouting ? 'Survey' : 'Harvest'} receipt${receipt.terms.captain ? ` · ${receipt.terms.captain}` : ''}`, back())}
    ${payloadNotice(state)}
    ${fee ? `<p class="bonus-job"><strong>Full case · +${fee} coins at docking.</strong> Sell or keep the pearls as you like.</p>` : ''}
    ${roadReport(receipt.incident)}${roadAdvice(state, receipt)}
    ${[receipt.salvage, receipt.extraSalvage].filter(Boolean).map((key) =>
      `<p class="bonus-job"><b>Recovered · ${e(CATALOG[key].name)}</b> · ${CATALOG[key].kg} kg on the return flight</p>`).join('')}
    <section class="career-card trip-receipt">
    <dl class="career-stats">${solo
      ? stat('Searches', receipt.searches) + stat('Packed pearls', receipt.finds.length) + stat('Gross dealer value', coin(receipt.gross))
      + stat('Fare paid', coin(receipt.terms.fare)) + stat('Realized sales', coin(receipt.realized))
      + stat('Kept value', coin(kept)) + stat('Paid supplies used', coin(cost))
      + stat('Net realized', coin(receipt.realized - receipt.terms.fare - cost - toll))
      : (scouting ? stat('Reported', totals.accepted) + stat('Rare traces', totals.rare)
        : stat('Accepted', totals.accepted) + stat('Pristine', totals.pristine) + stat('Ruined', totals.ruined)
          + (totals.quota ? stat('Quota bonus', coin(totals.quota)) : ''))
        + stat('Paid', coin(totals.pay)) + stat('Standing gained', signed(receipt.reputationChange))
        + (receipt.standingRepaid ? stat('Standing repaid', receipt.standingRepaid) : '')}</dl>
    ${solo ? tripReview(state, receipt) : scouting ? '' : `<p>${e(foreman(notable, receipt))}</p>`}
    ${solo ? actions((outstanding ? button('Review dealer offers', 'review-offers', { value: receipt.id, primary: true }) : '')
        + (lastCall ? '' : button('Review repeat loadout', 'repeat', { value: receipt.id, primary: !outstanding }))) : ''}
    </section>${solo ? '' : contractSettlement(state, receipt)
      + actions((notable ? button(scouting ? 'Inspect trace' : 'Inspect specimen', 'receipt-find', { value: notable.id }) : '')
        + (lastCall ? '' : button('See crew board', 'repeat-shift', { value: receipt.contract, primary: true })))}${goalCard(state, receipt)}`;
}

export function collectionView(state, journalRoute, findId, receipt) {
  const owned = Object.values(state.pearls).filter(({ status }) => status === 'kept');
  if (findId) {
    const find = state.journal[findId];
    const pearl = state.pearls[findId];
    if (find) {
      const route = ROUTES[find.route];
      const nest = NESTS[find.presentation];
      const nav = receipt ? button('Receipt', 'open-receipt', { value: receipt.id }) : back('Field journal', 'journal');
      return `${heading(nest.name, route?.name ?? (CONTRACTS[find.contract]?.name ?? 'Field journal'), nav)}
        <section class="encounter-card career-card">${encounterPlate(find, route?.ground ?? '#827b63', route)}
        <div class="encounter-description"><h2>${e(tone(find.outcome))}</h2><p>${e(nest.clue)}</p>
        <p>${e(find.appraisal?.observation ?? (typeof find.injury === 'string' ? find.injury : 'Exterior observation filed.'))}</p>
        ${find.injury && typeof find.injury === 'object' ? `<p>Injury marked at ${find.injury.x < 200 ? 'left' : 'right'} of the opening.</p>` : ''}
        ${pearl ? `<p class="eyebrow">${e(pearl.status)} · ${e(nodeCode(pearl.seed))}</p>` : ''}
        ${actions(button('Practice this specimen', 'practice-find', { value: find.id, primary: true })
          + (route ? button(`Plan ${route.name}`, 'route-link', { value: find.route }) : ''))}</div></section>
        ${find.appraisal && find.appraisal.outcome !== 'Ruined' ? pearlCard(pearl ?? {
          id: find.id, seed: find.seed, route: find.route, appraisal: find.appraisal,
        }, '') : ''}`;
    }
  }
  if (!journalRoute) {
    const distinct = new Set(Object.values(state.journal).map((find) => find.appraisal?.kind).filter(Boolean));
    return `${heading('Specimen tray', 'Collection')}<p>${distinct.size} of ${Object.keys(PEARL_KINDS).length} pearl kinds recorded in the field journal.</p>
    ${actions(button('Field journal', 'view', { value: 'journal' }))}
    ${!owned.length ? '<p>No retained pearls yet. Keep one at the dealer to fill a tray slot.</p>' : ''}
    <ul class="career-pearl-list">${owned.map((pearl) => `<li>
      <button type="button" class="pearl-slot" data-act="inspect-pearl" data-value="${e(pearl.id)}">
        <span class="pearl-well"><canvas width="180" height="180" data-pearl="${e(pearl.id)}" aria-hidden="true"></canvas></span>
        <span class="pearl-slot-label"><strong>${e(pearlName(pearl))}</strong>
        <span>${pearl.appraisal.diameter ?? '—'} mm · ${e(tone(gradeOf(pearl.appraisal)))}</span></span></button></li>`).join('')}</ul>`;
  }
  const finds = Object.values(state.journal);
  const receipts = state.receipts;
  const routes = Object.entries(ROUTES).map(([id, route]) => {
    if (!canChart(state, route)) return '';
    const local = finds.filter((find) => find.route === id && !find.contract);
    const best = [...local].filter((find) => find.appraisal?.outcome !== 'Ruined' && find.appraisal)
      .sort((a, b) => b.appraisal.clarity - a.appraisal.clarity)[0];
    const bestKept = [...owned].filter((pearl) => pearl.route === id).sort((a, b) => b.appraisal.clarity - a.appraisal.clarity)[0];
    const richest = receipts.filter((receipt) => receipt.route === id).reduce((top, receipt) => Math.max(top, receipt.realized), 0);
    return `<section class="career-card route-spread">${routeImage(route)}<h2>${e(route.name)}</h2>
      <p>${e(visits(state, id))}</p><p>Best clarity ${best?.appraisal.clarity ?? '—'} · Richest sales ${coin(richest)}</p>
      ${bestKept ? `<div class="journal-best"><canvas width="112" height="112" data-pearl="${e(bestKept.id)}" aria-hidden="true"></canvas>
      <span>Best retained · ${bestKept.appraisal.diameter} mm · ${bestKept.appraisal.clarity} clarity</span></div>` : ''}
      <ul class="find-links">${local.slice().reverse().map(findLink).join('')}</ul></section>`;
  }).join('');
  return `${heading('Field journal', 'Collection', back('Specimen tray', 'collection'))}
    ${goalCard(state)}<div class="career-columns">${routes}</div>
    ${shelf('Crew discoveries', `<ul class="find-links">${finds.filter(({ contract }) => contract).reverse().map(findLink).join('')}</ul>`)}
    ${shelf('Trip log', `<ol class="trip-journal">${[...receipts].reverse().map((receipt) => `<li>${button(
      `${receipt.terms.name} · ${receipt.kind === 'solo' ? `${receipt.finds.length} packed · ${coin(receipt.realized)} realized`
        : `${receipt.totals.accepted} ${receipt.terms.role === 'scout' ? 'reported' : 'accepted'} · ${coin(receipt.totals.pay)}`}`,
      'open-receipt', { value: receipt.id })}</li>`).join('')}</ol>`)}`;
}

function findLink(find) {
  const nest = NESTS[find.presentation];
  return `<li><button type="button" data-act="find" data-value="${e(find.id)}">
    <img src="/art/husk-${nodeFor(find.seed).shell.art}.webp" alt=""><span>${e(nest.name)}<small>${find.appraisal?.kind ? `${e(pearlKindName(find.appraisal.kind))} · ` : ''}${e(find.disposition ? tone(find.disposition) : tone(find.outcome))}</small></span></button></li>`;
}

export function keptView(pearl) {
  return `${heading('Appraisal', 'Specimen tray', back('Specimen tray', 'collection'))}
    ${pearlCard(pearl, (pearl.discovery ? button('Discovery record', 'find', { value: pearl.discovery }) : '')
      + button(`Sell for ${coin(pearl.offer)}`, 'sell', { value: pearl.id }))}`;
}
