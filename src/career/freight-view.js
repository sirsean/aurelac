import { button, escape as e } from './dom.js';
import { CONTRACTS, ORDERS, ROUTES } from './content.js';
import { FAMILIES } from './equipment.js';
import { CATALOG, PARTNERSHIPS, SEAL_PAY, SHARE_PRICE, REFITS, emptyLoad, holdFor, podFor, shipyard, dropsLeft, shipyardPrice } from './freight.js';
import { checkRider, riderFor } from './riders.js';
import { flightStats, MANIFESTS } from './slingback.js';
import { pearlKindName } from './pearls.js';
import { roadReport } from './road-view.js';

const names = (items) => items.map((key) => e(CATALOG[key].name)).join(' · ');
const lifeLabel = (n) => n === 1 ? 'Last drop' : n + ' drops';
const weight = (load) => load.gear.reduce((total, key) => total + CATALOG[key].kg, 0);
const shipButton = (name, view) => button(name, 'view', { value: view, primary: true });
const mounts = (load, pod) => `<span class="pod-slots" aria-hidden="true">${Array.from(
  { length: pod.mounts }, (_, i) => `<i${i < load.gear.length ? ' class="filled"' : ''}></i>`).join('')}</span>`;

export function freightStrip(state) {
  const hold = holdFor(state);
  const pod = podFor(state);
  const load = state.slingback?.plan ?? emptyLoad();
  const next = REFITS[hold.refit + 1];
  const ready = next && hold.seals >= next.seals && hold.coins - load.coins >= next.cost;
  return `<section class="freight-strip">
    <div><p class="eyebrow">Ship locker · ${hold.gear.length} tools · ${hold.seals} seals</p>
      <h2>${hold.coins - load.coins} coins aboard</h2>
      ${ready ? `<strong class="refit-ready">${e(next.name)} available</strong>` : ''}</div>
    <div><p class="eyebrow">Pod · ${load.coins} coins · ${load.gear.length}/${pod.mounts} mounts · ${weight(load)}/${pod.payload} kg</p>
      <strong>${names(load.gear) || 'Standard issue'}</strong>
      ${load.gear.some((key) => dropsLeft(hold, key) === 1) ? `<small class="refit-ready">Last drop · ${names(load.gear.filter((key) => dropsLeft(hold, key) === 1))}</small>` : ''}</div>
    ${shipButton('Equip pod', 'locker')}
  </section>`;
}

export function equipmentDetail(item) {
  if (item.detail) return item.detail;
  if (item.wear) return item.wear === 1 ? 'Ordinary edge' : `${Math.round((1 - item.wear) * 100)}% less wear and drag`;
  if (item.sharpen) return item.sharpen === 1 ? 'Ordinary sharpening' : `${item.sharpen}× sharpening`;
  return '';
}

function refitCard(hold, reserve) {
  const next = REFITS[hold.refit + 1];
  return `<section class="career-card pod-refit">
    <img src="/art/slingback-pod.webp" width="1440" height="600" alt="A parcel pod on its way down to the Green">
    <p class="eyebrow">Line license · ${hold.seals} seals · Refit ${hold.refit} / ${REFITS.length - 1}</p>
    ${next ? `<h2>${e(next.name)}</h2>
      <p>${next.mounts} mounts · ${next.limit} coin limit · ${next.payload} kg return · ${next.standing} standing on arrival${next === REFITS[4] ? ' · Opens Black Channel' : ''}</p>
      <div class="stock-row"><b>${Math.min(hold.seals, next.seals)} / ${next.seals} seals</b>${button(`Fit · ${next.cost} coins`, 'refit',
        { disabled: next.seals > hold.seals || next.cost > reserve, primary: true })}</div>` : '<h2>Independent berth</h2><p>All refits installed.</p>'}
    <p class="career-inline-note">A score of 50 earns a seal worth ${SEAL_PAY} coins. The bonus job earns another seal and a tool. Refits are permanent and keep your seals intact.</p>
    ${next ? `<details><summary>Upcoming refits</summary>
      ${REFITS.slice(hold.refit + 1).map((item, i) => `<div class="stock-row"><span>
        <strong>${hold.refit + i + 1} · ${item.name}</strong><small>${item.mounts} mounts · ${item.limit} coin limit · ${item.payload} kg return · ${item.standing} standing</small>
        ${item === REFITS[4] ? '<small>Black Channel access</small>' : item === REFITS.at(-1) ? '<small>Line partnerships</small>' : ''}
        </span><span>${item.cost} coins<small>${item.seals} seals</small></span></div>`).join('')}
    </details>` : ''}
    ${!next ? `<h2>Line partnerships</h2>
      <p>Buy a permanent share. The benefit applies when you sign its manifest.</p>
      ${Object.entries(PARTNERSHIPS).map(([key, item]) => {
        const owned = hold.shares?.includes(key);
        return `<div class="stock-row"><span><strong>${item.name}</strong><small>${MANIFESTS[key].name} · ${item.detail}</small></span>
          ${button(owned ? 'Partner' : `${SHARE_PRICE} coins`, 'buy-share', { value: key, disabled: owned || reserve < SHARE_PRICE })}</div>`;
      }).join('')}` : ''}
    <details ${hold.refit >= 4 ? 'open' : ''}><summary>Shipyard commissions</summary>
      <p>Keep the plans after your first commission. Replacements cost half price.</p>
      ${shipyard.map((key) => {
        const item = CATALOG[key];
        const price = shipyardPrice(hold, key);
        const owned = hold.gear.includes(key);
        return `<div class="stock-row"><span><strong>${item.name}</strong><small>Refit ${item.refit} · ${item.kg} kg · ${lifeLabel(item.life)}. ${item.detail}</small></span>
          ${button(owned ? 'Owned' : `${price < item.price ? 'Rebuild · ' : ''}${price} coins`, 'commission',
            { value: key, disabled: owned || hold.refit < item.refit || reserve < price })}</div>`;
      }).join('')}
    </details>
  </section>`;
}

export function lockerView(state) {
  const hold = holdFor(state);
  const pod = podFor(state);
  const load = state.slingback?.plan ?? emptyLoad();
  const reserve = hold.coins - load.coins;
  const max = Math.min(pod.limit, hold.coins);
  const previous = state.slingback?.log.at(-1)?.freight?.load;
  const rows = Object.entries(FAMILIES).map(([kind, label]) => {
    const stock = hold.gear.filter((key) => key.startsWith(kind + '/')).sort((a, b) => CATALOG[b].price - CATALOG[a].price);
    if (!stock.length) return '';
    const selected = stock.find((key) => load.gear.includes(key));
    const choice = selected && CATALOG[selected];
    return `<div class="rack-row"><label>${label}
      <select data-rack="${kind}" ${!selected && load.gear.length >= pod.mounts ? 'disabled' : ''}>
      <option value="">Leave aboard</option>
      ${stock.map((key) => `<option value="${e(key)}" ${key === selected ? 'selected' : ''}>${e(CATALOG[key].name)} · ${CATALOG[key].kg} kg · ${lifeLabel(dropsLeft(hold, key))}</option>`).join('')}
      </select></label>
      ${choice ? `<small class="${dropsLeft(hold, selected) === 1 ? 'hazard-text' : ''}">${[lifeLabel(dropsLeft(hold, selected)), choice.kg + ' kg', choice.price + ' coins', equipmentDetail(choice)].filter(Boolean).join(' · ')}</small>` : `<small>${names(stock)}</small>`}</div>`;
  }).join('');
  return `<header class="career-heading rule-heading"><div><p class="eyebrow">Freighter · ${e(pod.name)}</p>
    <h1>Ship locker</h1></div>${button('Freighter', 'view', { value: 'freighter' })}</header>
    <div class="career-columns"><section class="career-card pod-rack">
      <p class="eyebrow">Drop stake · ${hold.coins} coins on account</p>
      <div class="stake-line"><h2><span data-stake>${load.coins}</span> coins</h2>${max ? `<div class="dose-stepper">
        ${button('−', 'stake', { value: Math.max(0, load.coins - 10), disabled: !load.coins, extra: 'aria-label="Remove ten coins"' })}
        ${button('+', 'stake', { value: Math.min(max, load.coins + 10), disabled: load.coins === max, extra: 'aria-label="Pack ten coins"' })}
        ${button('Max', 'stake', { value: max, disabled: load.coins === max })}</div>` : ''}</div>
      ${max ? `<input class="stake-slider" aria-label="Drop stake" type="range" min="0" max="${max}" value="${load.coins}">` : ''}
      <p><span data-reserve>${reserve}</span> coins stay safe aboard · ${pod.limit} coin limit</p>
      <div class="rack-line"><h2>Pod rack</h2>${mounts(load, pod)}</div>
      <p>Mount one tool per family. Each mounted tool loses one drop of life if you take an outing. It works through its last drop, then breaks. Gear left aboard stays safe.</p>
      ${load.gear.length === pod.mounts ? '<p class="bonus-job">Rack full. Leave a tool aboard to free a mount.</p>' : ''}
      ${rows || '<p class="empty-rack">Buy tools at port, search a marked wreck or finish a bonus job. Bring them back for the next drop.</p>'}
      <div class="career-actions">
        ${previous && (previous.gear.length || previous.coins) ? button('Reload last kit', 'last-load') : ''}
        ${load.coins || load.gear.length ? button('Unload all', 'unload') : ''}
      </div>
      <p class="career-inline-note">Spores destroy gear and bandits raid your purse. Tools and pearls share the return limit. The ship keeps the fresher copy of a tool and pays a quarter of list price for the spare. Chemicals expire.</p>
    </section>${refitCard(hold, reserve)}</div>
    <div class="loadout-dock"><div role="status"><strong>${load.gear.length} / ${pod.mounts} mounted · ${load.coins} coins</strong>
      <small>${weight(load)} / ${pod.payload} kg · ${pod.standing} standing</small></div>${shipButton('Manifests', 'freighter')}</div>`;
}

function filedName(key, id) {
  if (key === 'productiveGrounds') return ROUTES[id]?.name;
  if (key === 'fixers') return CONTRACTS[id]?.captain;
  if (key === 'orderKinds') return ORDERS[id]?.name;
  if (key === 'rewardKinds') return id;
  return pearlKindName(id);
}

export function riderText(rider) {
  const heading = rider.master ? 'Master job ' + (rider.number - rider.total) : `Bonus ${rider.number}/${rider.total}`;
  const terms = rider.tasks.map(({ progress, target, label, key, seen }) => {
    const filed = seen?.map((id) => filedName(key, id)).filter(Boolean).join(', ');
    return `${progress ?? 0} / ${target} ${e(label)}${filed ? ` (${e(filed)})` : ''}`;
  }).join(' and ');
  return `<b>${heading}${rider.relief ? ' · Revised terms' : ''}</b> · ${terms}${rider.met ? ' · Met' : ''}`;
}

export function riderLine(state, manifest, live = false) {
  const hold = holdFor(state);
  const rider = riderFor(hold, manifest);
  const share = hold.shares?.includes(manifest) ? PARTNERSHIPS[manifest].detail : '';
  const stats = live && flightStats(state);
  const { fullCasePay: fee, orderPay } = MANIFESTS[manifest];
  return `<p class="bonus-job">${riderText(live ? checkRider(rider, stats) : rider)}
    ${live && orderPay ? `<br>Orders filled · ${state.slingback.run.orders.length} × ${orderPay} coins at docking` : ''}
    ${live && fee ? `<br>Full cases of four or more · ${stats.fullLoads} × ${fee} coins at docking` : ''}
    ${share ? `<br>Partner · ${share}` : ''}</p>`;
}

export function settlement(entry) {
  const f = entry.freight;
  if (!f) return '';
  const { rider } = f;
  return `<section class="career-card freight-credit">
    <p class="eyebrow">Ship locker · ${f.coins} coins after docking · +${f.seals} seals</p>
    <h2>${f.net > 0 ? '+' : ''}${f.net} coins net</h2>
    <p>${entry.wallet} in purse + ${entry.aboardValue} for cargo${entry.premium ? ' (includes ' + entry.premium + ' export bonus)' : ''} + ${f.scrap} for spares${entry.orderPay ? ' + ' + entry.orderPay + ' for dispatch' : ''}${f.sealPay ? ' + ' + f.sealPay + ' for seals' : ''}${entry.haulPay ? ' + ' + entry.haulPay + ' for full cases' : ''} − ${f.load.coins} stake</p>
    ${rider ? `<p class="bonus-job">${riderText(rider)}
      ${f.prize ? ' · Earned ' + names([f.prize]) : ''}</p>` : ''}
    ${f.limit ? `<p class="weigh-receipt"><strong>Return weight · ${f.kg} / ${f.limit} kg</strong>
      ${f.left.length ? `<span>Left on the pad · ${f.left.map((item) => item.key ? e(CATALOG[item.key].name) : e(pearlKindName(item.kind)) + ' (' + item.value + ' coins)').join(' · ')}</span>` : ''}
      ${f.broken.length ? `<span>Worn out · ${names(f.broken)}</span>` : ''}
      ${f.renewed.length ? `<span>Replaced with fresh stock · ${names(f.renewed)}</span>` : ''}</p>` : ''}
    ${f.acquired.length ? `<p><strong>Added to locker</strong> · ${names(f.acquired)}</p>` : ''}
    ${entry.incidents.map((i) => roadReport(i, true)).join('')}
    ${entry.salvage.length ? `<p>Wreck salvage · ${names(entry.salvage)}</p>` : ''}
  </section>`;
}
