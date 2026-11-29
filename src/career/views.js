import { nodeFor, nodeCode } from '../nodes.js';
import { pearlColorName } from '../pearl-render.js';
import { gradeOf, depthOf, eligibleForOrder, orderReward, GEAR, ownsGear } from './economy.js';
import { goalProgress, shiftTotals } from './model.js';
import { escape as e, button } from './dom.js';
import { huntNote, huntTarget, routeChart, surveyGrid } from './hunt-view.js';
import { PEARL_KINDS, pearlClue, pearlKindName } from './pearls.js';
import { cellName, cellWear, visibleCandidates } from './survey.js';
import {
  CASE_PRICES, CHEMICALS, CONDITIONS, CONTRACTS, GRADES, NESTS,
  OBSERVATIONS, ORDERS, ROUTES, SUPPLY_KITS, routeSearches, supplyKit,
} from './content.js';

const coin = (n) => `${n} ${n === 1 ? 'coin' : 'coins'}`;
const tone = (grade) => grade[0].toUpperCase() + grade.slice(1);
const signed = (number) => number > 0 ? `+${number}` : String(number);
const art = (name) => `/art/prospecting-${name}.webp`;
const stamp = (text) => `<span class="green-moon ink-stamp" aria-hidden="true">${e(text)}</span>`;
const crewStamp = { survey: 'Survey', freight: 'Freight', jeweler: 'Jeweler' };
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
  const notices = state.legacy
    ? shelf('Saved harvest', `<p>Your earlier work is still on the bench. Finish it to file the pearl in your collection.</p>
      ${actions(button('Resume saved harvest', 'legacy', { primary: true }) + button('Leave saved harvest', 'leave-legacy'))}`)
    : '';
  const nav = [
    ['Solo', 'solo', 'Choose ground, pack a case, and work for your own account.'],
    ['Contracts', 'contracts', 'Deliver pearls for a crew and build your standing.'],
    ['Dealer', 'dealer', 'Sell a haul, keep a find, or fill an order.'],
    ['Outfitter', 'outfitter', 'Buy equipment and stock the locker.'],
    ['Collection', 'collection', 'Inspect retained pearls and read your field journal.'],
  ];
  return `${heading('Prospecting port', 'Bakhroma Green', button('Practice bench', 'practice'))}
    <div class="port-spread">
      <figure class="port-illustration"><img src="${art('port')}" alt="Field station and cargo platform at Bakhroma Green"><figcaption>Bakhroma Green port</figcaption></figure>
      <div class="port-desks">
        ${nav.map(([title, id, description]) => `<button type="button" class="port-desk" data-act="view" data-value="${id}" ${state.legacy && !['collection'].includes(id) ? 'disabled' : ''}>
          <span class="desk-rule" aria-hidden="true"></span><span><strong>${e(title)}</strong><span>${e(description)}</span></span><svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true"><path d="M4 15 15 4m-8 0h8v8"/></svg>
        </button>`).join('')}
      </div>
    </div>${notices}${goalCard(state)}
    ${recent ? actions(button('Last receipt', 'view', { value: 'receipt' })) : ''}`;
}

function visits(state, id) {
  const trips = state.receipts.filter((receipt) => receipt.kind === 'solo' && receipt.route === id);
  const finds = Object.values(state.journal).filter((find) => find.route === id).length;
  return trips.length ? `${trips.length} ${trips.length === 1 ? 'trip' : 'trips'} · ${finds} ${finds === 1 ? 'nest' : 'nests'} seen` : 'Unvisited';
}

export function soloView(state, routeId, packing, reviewed) {
  const route = ROUTES[routeId];
  const report = state.offers[routeId];
  const condition = CONDITIONS[report.condition];
  const { limit, free } = supplyKit(state);
  const locked = state.reputation < route.required;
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
    <div class="career-columns"><section class="career-card">
      <p class="eyebrow">${e(visits(state, routeId))}</p><h2>${e(route.name)}</h2>
      <p>${e(route.description)} ${route.bulkSearches ? 'A six-slot case qualifies for the longer survey loop.' : ''}</p>
      ${huntNote(state, route)}
      <dl class="career-stats">${stat('Ground report', condition.name)}${stat('Case capacity', `${state.capacity} ${state.capacity === 1 ? 'slot' : 'slots'}`)}
      ${stat('Fare', coin(route.fare))}${stat('Searches', routeSearches(route, state.capacity))}
      ${stat('Fresh cells', `${fresh} of ${cells}`)}
      ${stat('Characteristic pearls', localKinds)}
      ${locked ? stat('Access', `${route.required} standing required`)
        : stat('After fare', state.wallet >= route.fare ? coin(state.wallet - route.fare) : 'Insufficient coins')}</dl>
      <p class="desk-observation">${e(OBSERVATIONS.passage[report.condition][report.remark])} ${e(condition.description)}</p>
      ${reviewed ? tripReview(state, reviewed, false) : ''}
    </section>${shelf('Pack supplies', grids + '<p class="career-inline-note">Unused paid doses return to your locker. Free issues expire when you get back.</p>'
      + (reviewed ? actions(button('Outfitter', 'outfit-trip', { value: reviewed.id }))
        : SUPPLY_KITS[(state.kitTier ?? 0) + 1] ? actions(button('Upgrade supply kit', 'view', { value: 'outfitter' })) : ''))}</div>
    <div class="loadout-dock"><div><strong>${e(route.name)}</strong><small>${coin(route.fare)} fare · ${state.capacity} ${state.capacity === 1 ? 'slot' : 'slots'}</small></div>
      ${button('Depart', 'depart', { primary: true, disabled: locked || state.wallet < route.fare })}</div>`;
}

function encounterPlate(node, ground, routeArt) {
  const nest = NESTS[node.presentation];
  const mark = Number.isFinite(node.injury?.x) && Number.isFinite(node.injury?.y)
    ? `<span class="encounter-wound" style="--wound-x:${node.injury.x / 4}%;--wound-y:${node.injury.y / 3.74}%" aria-label="Recorded injury"></span>` : '';
  return `<figure class="encounter-plate" data-presentation="${e(node.presentation)}" style="--ground:${ground}">
    ${routeArt ? routeImage(routeArt, 'encounter-ground') : ''}
    <div class="encounter-node">
      <img src="/art/husk-${nodeFor(node.seed).shell.art}.webp" alt="${e(nest.name)}">
      ${node.presentation === 'buried' ? '<span class="buried-bank" aria-hidden="true"></span>' : ''}
      ${mark}
    </div>
  </figure>`;
}

export function activityView(state) {
  const run = state.activity;
  const crew = run.kind === 'crew';
  const route = crew ? null : ROUTES[run.route];
  const title = crew ? run.terms.name : route.name;
  const taken = run.working?.encounter;
  const candidates = visibleCandidates(run);
  const stop = button(crew ? 'End shift' : 'Return to port', 'leave');
  const total = crew ? shiftTotals(run.terms, run.results) : null;
  const stats = crew
    ? `<div><dt>Time remaining</dt><dd>${ticker(run.id)}</dd></div>${stat('Delivered', total.accepted)}${stat('Ruined', total.ruined)}`
    : stat('Searches left', run.remaining) + stat('Case', `${run.cargo.length} / ${state.capacity}`)
      + stat('Ground', CONDITIONS[run.condition].name);
  let content;
  if (taken) {
    content = `<section class="career-card"><h2>Specimen on the bench</h2>
      <p>${e(NESTS[taken.presentation].name)} · ${e(NESTS[taken.presentation].clue)}</p>
      ${actions(button('Resume harvest', 'resume', { primary: true }) + button('Discard specimen', 'discard', { value: taken.id }) + stop)}</section>`;
  } else if (candidates.length) {
    const target = huntTarget(state);
    const targetSignal = PEARL_KINDS[target?.kind]?.signal;
    const scan = Number.isInteger(run.lastCell) ? cellName(run.terms.grid ?? route.grid, run.lastCell) : '';
    const cards = candidates.map((node) => {
      const nest = NESTS[node.presentation];
      const echo = pearlClue(node);
      const targetEcho = targetSignal && PEARL_KINDS[node.intrinsic?.kind]?.signal === targetSignal;
      return `<section class="encounter-card career-card">${encounterPlate(node, route?.ground ?? '#807b68', route)}
        <div class="encounter-description">${crew ? '<p class="eyebrow">On the pad</p>' : ''}<h2>${e(nest.name)}</h2>
        ${!crew && echo ? `<p class="echo-readout"><strong>${e(echo)}</strong>${targetEcho ? ' · Matches order echo' : ''}</p>` : ''}
        <p>${e(nest.clue)}</p>
        ${actions(button(crew ? 'Take node' : 'Harvest', 'take', { value: node.id, primary: true }) + (crew ? stop : ''))}</div></section>`;
    }).join('');
    content = crew ? cards : `<div class="survey-result">
      ${scan ? `<p class="eyebrow">Cell ${scan} · ${candidates.length === 1 ? 'One echo' : `${candidates.length} echoes`}</p>` : ''}
      ${candidates.length > 1 ? '<p>Choose one nest from this scan.</p>' : ''}
      <div class="survey-encounters" ${candidates.length > 1 ? 'data-multiple' : ''}>${cards}</div>
      ${run.remaining === 0 ? '<p class="career-inline-note">Last search. You can still harvest a specimen.</p>'
        : run.remaining === 1 ? '<p class="career-inline-note">Passing leaves one search. The next cell could be empty.</p>' : ''}
      ${actions(button(run.remaining ? 'Keep looking' : 'Pass this scan', 'pass', { value: candidates[0].id }) + stop)}</div>`;
  } else if (!crew) {
    const full = run.cargo.length >= state.capacity;
    const done = full || run.remaining === 0;
    content = done ? `<section class="field-stop career-card">${routeImage(route)}
      <div><h2>${full ? 'Case full' : 'Range spent'}</h2>
      <p>${full ? 'Your packed pearls are ready to take back to the dealer.' : 'Return with what you have.'}</p>
      ${actions(button('Return to port', 'leave', { primary: true }))}</div></section>`
      : `<section class="career-card survey-panel"><h2>Survey the ground</h2>
        ${run.observation ? `<p role="status">${e(run.observation)}</p>` : ''}${huntNote(state, route)}
        ${surveyGrid(state, run, route)}${actions(stop)}</section>`;
  }
  return `${heading(title, crew ? 'Hired shift' : 'In the field', '')}
    <dl class="career-stats activity-stats">${stats}</dl>
    ${crew ? '' : `<dl class="field-kit" aria-label="Supplies remaining">${Object.entries(CHEMICALS).map(([id, label]) =>
      stat(label, Object.entries(run.packed[id]).filter(([, count]) => count)
        .map(([grade, count]) => `${count} ${grade}`).join(' · ') || 'Empty')).join('')}</dl>`}
    ${crew ? `<p class="desk-observation">${e(run.brief)}</p>` : ''}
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
    ${actions(button('Turn under light', 'turn', { value: pearl.id }) + options)}</div></article>`;
}

function rewardText(reward) {
  if (reward.standing !== undefined) return `${reward.standing} standing`;
  return reward.gearName ?? coin(reward.coins);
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
    <p class="order-reward">${e(pay)}</p>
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
  const toolHeadings = { scanner: 'Survey tools', blade: 'Blades', stone: 'Stones' };
  const gear = ['scanner', 'blade', 'stone'].map((kind) => shelf(toolHeadings[kind],
    Object.entries(GEAR[kind]).map(([id, item]) => {
      const equipped = state.gear[kind] === id;
      const owned = ownsGear(state, kind, id);
      const trait = item.detail ?? (kind === 'blade'
        ? `${100 - Math.round(item.wear * 100)}% less wear and drag${owned ? ` · ${Math.round(state.gear.blades[id] * 100)}% worn` : ''}`
        : id === 'basic' ? 'Ordinary sharpening' : 'Restores 1.5× as much edge');
      return `<div class="stock-row"><span><strong>${item.name}</strong><small>${trait.replace('0% less wear and drag', 'Ordinary edge')}</small></span>
        ${button(equipped ? 'Equipped' : owned ? 'Equip' : `Buy · ${coin(item.price)}`, 'equip',
        { value: `${kind}/${id}`, disabled: equipped || !owned && state.wallet < item.price })}</div>`;
    }).join(''))).join('');
  const stock = Object.entries(CHEMICALS).map(([chemical, label]) => shelf(label,
    Object.entries(GRADES).map(([grade, item]) => `<div class="stock-row"><span><strong>${item.name}</strong>
      <small>${item.traits[chemical]}</small>
      <small>${grade === 'basic' ? `Up to ${kit.free} free at passage` : `${state.locker[chemical][grade]} in locker`}</small></span>
      ${item.price ? button(`Buy · ${coin(item.price)}`, 'buy-dose', { value: `${chemical}/${grade}`, disabled: state.wallet < item.price }) : ''}
    </div>`).join(''))).join('');
  const nav = reviewed ? button('Back to packing', 'resume-packing', { value: reviewed.id }) : back();
  return `${heading('Outfitter', 'Locker and tools', nav)}
    <div class="career-columns">${shelf('Storage case', `<p>${state.capacity} of 6 slots fitted. ${next ? `Next upgrade adds one slot for ${coin(next)}.` : 'All slots fitted.'}</p>
      ${next ? actions(button(`Fit ${state.capacity + 1} slots`, 'buy-case', { primary: true, disabled: state.wallet < next })
        + button('Pin case goal', 'pin', { value: 'case' })) : ''}`, 'Case')}
      ${shelf('Supply kit', `<p>Holds ${kit.limit} doses each of Diffuser and Fazer. Passage issues up to ${kit.free} Basic doses of each for free.</p>
        ${nextKit ? `<p>Next kit holds ${nextKit.limit} doses of each, with ${nextKit.free} free.</p>
          ${actions(button(`Fit ${nextKit.limit}-dose kit · ${coin(nextKit.price)}`, 'buy-kit',
          { value: nextTier, primary: true, disabled: state.wallet < nextKit.price }))}` : '<p>Largest kit fitted.</p>'}`, 'Kit')}</div>
    ${shelf('Compare the grades', `<p>Try each grade on the practice bench. Figures compare a dose with Basic.</p>${gradeComparison()}`)}
    <div class="career-columns">${stock}${gear}</div>`;
}

export function contractsView(state, reviewing) {
  const contracts = Object.entries(CONTRACTS).sort(([left], [right]) =>
    Number(right === reviewing) - Number(left === reviewing));
  return `${heading('Contracts', 'Crew board')}
    <div class="career-columns">${contracts.map(([id, terms]) => {
      const locked = state.reputation < terms.required;
      const shifts = state.receipts.filter((receipt) => receipt.contract === id);
      const delivered = shifts.reduce((sum, receipt) => sum + receipt.totals.accepted, 0);
      return `<section class="career-card contract-card${reviewing === id ? ' review-contract' : ''}"><p class="eyebrow">${locked ? `Locked · ${terms.required} standing` :
        delivered ? `${delivered} delivered on prior shifts` : 'Open for work'}</p>
        <div class="stamped-heading"><h2>${e(terms.name)}</h2>${stamp(crewStamp[id])}</div><p>${e(terms.briefs[0])}</p>
        <dl class="career-stats">${stat('Shift', `${terms.seconds} seconds`)}${stat('Per delivery', coin(terms.pay))}
          ${stat('Pristine bonus', coin(terms.bonus))}${stat('Standing', `${signed(terms.rep.pristine)} pristine · ${signed(terms.rep.sound)} sound · ${signed(terms.rep.clouded)} clouded · ${terms.rep.ruined} ruined`)}</dl>
        <p class="career-inline-note">Standard supplies and crew cases issued. Bring your blade and stone. The crew owns the haul.</p>
        ${actions(button('Start shift', 'hire', { value: id, primary: true, disabled: locked })
          + (locked ? button('Pin invitation', 'pin', { value: id }) : ''))}</section>`;
    }).join('')}</div>`;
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

export function receiptView(state, receipt = state.receipts.at(-1)) {
  if (!receipt) return `${heading('Receipts')}<p>No completed trips or shifts yet.</p>`;
  const solo = receipt.kind === 'solo';
  const { totals } = receipt;
  const title = receipt.terms.name;
  const notable = state.journal[receipt.notable];
  const outstanding = solo && receipt.finds.some((id) => state.pearls[id]?.status === 'dealer');
  const kept = solo ? receipt.finds.reduce((sum, id) => sum
    + (state.pearls[id]?.status === 'kept' ? state.pearls[id].offer : 0), 0) : 0;
  const cost = solo ? Object.values(receipt.used)
    .reduce((sum, grades) => sum + grades.standard * GRADES.standard.price + grades.premium * GRADES.premium.price, 0) : 0;
  return `${heading(title, solo ? 'Trip receipt' : 'Shift receipt', back(), crewStamp[receipt.contract])}
    <section class="career-card trip-receipt">
    <dl class="career-stats">${solo
      ? stat('Searches', receipt.searches) + stat('Packed pearls', receipt.finds.length) + stat('Gross dealer value', coin(receipt.gross))
      + stat('Fare paid', coin(receipt.terms.fare)) + stat('Realized sales', coin(receipt.realized))
      + stat('Kept value', coin(kept)) + stat('Paid supplies used', coin(cost))
      + stat('Net realized', coin(receipt.realized - receipt.terms.fare - cost))
      : stat('Accepted', totals.accepted) + stat('Pristine', totals.pristine) + stat('Ruined', totals.ruined) + stat('Paid', coin(totals.pay))
      + stat('Standing change', signed(receipt.reputationChange))}</dl>
    ${solo ? tripReview(state, receipt) : `<p>${e(foreman(notable, receipt))}</p>`}
    ${actions(solo
      ? (outstanding ? button('Review dealer offers', 'review-offers', { value: receipt.id, primary: true }) : '')
        + button('Review repeat loadout', 'repeat', { value: receipt.id, primary: !outstanding })
      : (notable ? button('Inspect specimen', 'receipt-find', { value: notable.id }) : '')
        + button('Another shift', 'repeat-shift', { value: receipt.contract, primary: true }))}
    </section>${goalCard(state, receipt)}`;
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
    const local = finds.filter((find) => find.route === id);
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
        : `${receipt.totals.accepted} accepted · ${coin(receipt.totals.pay)}`}`,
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
