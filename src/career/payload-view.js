import { button, escape as e } from './dom.js';
import { gradeOf } from './economy.js';
import { CATALOG, holdFor, replacementCost } from './freight.js';
import { pearlKindName } from './pearls.js';
import { weigh, quote } from './payload.js';
import { MANIFESTS } from './slingback.js';
import { riderText } from './freight-view.js';

const toolNames = (keys) => keys.map((key) => e(CATALOG[key].name)).join(' · ');
const plural = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');

export function payloadNotice(state, dealer = false) {
  if (!state.slingback?.run || state.activity) return '';
  const { kg, limit, broken, items, excess, toolKg, bay, rack } = weigh(state);
  const over = excess > 0;
  const pearls = items.some((item) => item.pearl);
  return `<aside class="payload-notice${over ? ' overload' : ''}">
    <div><strong>Return load · ${kg} / ${limit} kg</strong>
      ${over ? `<b> · ${excess} kg over</b>` : ''}
      ${rack ? `<small>Tools · ${toolKg} / ${bay} kg. Extra ${rack} kg reserved for pearls.</small>` : ''}
      <small>${over ? toolKg > bay ? 'Leave some tools behind at pickup.' : 'Leave freight behind at pickup.' : 'Coins travel free.'}
      ${dealer ? 'Rare and exceptional pearls earn 25% more aboard.' : over && pearls && kg > limit ? 'Sell pearls while the counter is open.' : 'Tools and unsold pearls share the pod.'}</small>
      ${broken.length ? `<small>Worn out after this drop · ${toolNames(broken)}</small>` : ''}</div>
    ${over && pearls && kg > limit && !dealer ? button('Dealer', 'view', { value: 'dealer' }) : ''}</aside>`;
}

function ticketRow(item, aboard, duplicate, hold) {
  const { id, pearl, key, kg, life, value } = item;
  const name = pearl ? pearlKindName(pearl.appraisal.kind) : CATALOG[key].name;
  const glyph = pearl ? `<canvas data-pearl="${e(pearl.id)}" width="112" height="96" aria-hidden="true"></canvas>`
    : `<span class="weight-stamp green-moon" aria-hidden="true">${e(key.slice(0, 2))}</span>`;
  const detail = pearl ? `${e(gradeOf(pearl.appraisal))} · ${value} coins aboard`
    : `${item.salvage ? 'Salvage · ' : ''}${plural(life, 'drop')} left · ${duplicate ? Math.floor(value / 4) + ' scrap' : replacementCost(hold, key) + ' to replace'}`;
  return `<button class="ticket-row" type="button" data-act="stow" data-value="${e(id)}" aria-pressed="${aboard}">
    ${glyph}<span><strong>${e(name)}</strong><small>${detail}</small></span>
    <span class="weight-tag">${kg} kg<small>${aboard ? 'Aboard' : 'Left'}</small></span></button>`;
}

export function lossText(payload) {
  const tools = payload.left.filter((item) => item.key);
  const pearls = payload.left.filter((item) => item.pearl);
  const value = pearls.reduce((sum, item) => sum + item.value, 0);
  const lost = tools.map(({ key }) => CATALOG[key].name);
  if (pearls.length) lost.push(`${plural(pearls.length, 'pearl')} worth ${value} coins`);
  return lost.join(' · ');
}

export function weighView(state) {
  const { ticket } = state.slingback.run;
  const payload = weigh(state);
  const { items, kg, limit, packed, broken, left, excess, toolKg, bay, rack } = payload;
  const { entry } = quote(state, payload, ticket.reason);
  const f = entry.freight;
  const manifest = MANIFESTS[entry.manifest];
  const over = excess > 0;
  const tools = items.filter((item) => item.key);
  const pearls = items.filter((item) => item.pearl);
  const hold = holdFor(state);
  const seen = new Set(hold.gear);
  const rows = (list) => list.map((item) => {
    const duplicate = seen.has(item.key);
    if (item.key && packed.includes(item)) seen.add(item.key);
    return ticketRow(item, packed.includes(item), duplicate, hold);
  }).join('');
  const bar = (mass) => 100 * mass / Math.max(kg, limit) + '%';
  const section = (name, list) => list.length ? `<section class="career-card ticket-list"><h2>${name}</h2>${rows(list)}</section>` : '';
  return `<header class="career-heading rule-heading">
      <div><p class="eyebrow">Latch queue · Pod ${String(entry.id).padStart(3, '0')}</p><h1>Weigh station</h1></div>
      <div class="load-stamp${over ? ' excess' : ''}">${over ? 'Overload' : 'Cleared'}</div>
    </header>
    <section class="scale-panel">
      <h2>${over ? `Shed ${excess} kg for lift` : 'Ready for lift'}</h2>
      <div class="load-track" aria-hidden="true"><i style="width:${bar(toolKg)}"></i><i style="width:${bar(kg - toolKg)}"></i>
        ${kg > limit ? `<b style="width:${bar(kg - limit)}"></b>` : ''}</div>
      <div class="load-key"><span class="${toolKg > bay ? 'hazard-text' : ''}">Tools · ${toolKg} kg</span><span>Pearls · ${kg - toolKg} kg</span><strong>Limit · ${limit} kg</strong></div>
      ${rack ? `<p class="${toolKg > bay ? 'hazard-text' : ''}">Specimen rack · ${rack} kg reserved for pearls. Tools must fit in ${bay} kg.${toolKg > bay ? ' Shed at least ' + (toolKg - bay) + ' kg of tools.' : ''}</p>` : ''}
      <p>Tap freight to leave it or bring it back. Anything left on the pad is lost at launch. Your ${entry.wallet} coins ride free.</p>
      ${broken.length ? `<p class="hazard-text">Worn out · ${toolNames(broken)}. No return weight.</p>` : ''}
      <div class="career-actions">
        ${button('Tools first', 'pack-priority', { value: 'tools' })}
        ${button('Specimens first', 'pack-priority', { value: 'collection' })}
        ${button('Reset', 'pack-priority', { value: 'reset', disabled: !left.length })}
      </div>
    </section>
    <div class="ticket-terms"><strong>${manifest.name} · ${entry.score}/100</strong>
      ${entry.manifest === 'collection' ? `<div>${entry.stats.ownedKinds} / ${manifest.primary} kinds aboard · ${entry.stats.rareAboard ? 'Rare specimen aboard' : 'Still need a rare specimen'}</div>` : ''}
      ${entry.haulPay ? `<div>Full cases landed · ${entry.haulPay} coins secured</div>` : ''}
      <p class="bonus-job">${riderText(f.rider)}</p></div>
    <div class="career-columns">${section('Tools & salvage', tools)}${section('Pearl canisters', pearls)}</div>
    <div class="loadout-dock weigh-dock"><div role="status"><strong class="${over ? 'hazard-text' : ''}">${kg} / ${limit} kg · ${over ? excess + (toolKg > bay ? ' over in tools' : ' over') : left.length + ' left'}</strong>
      <small>${f.credit} coins back · ${f.rider.met ? 'Bonus met' : 'No bonus'}</small></div>
      ${button('Launch pod', 'seal-pod', { primary: true, disabled: over })}</div>`;
}
