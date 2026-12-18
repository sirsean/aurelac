import { nodeFor } from '../nodes.js';
import { drawRecordedPearl, loadPearlIllustration } from '../pearl-render.js';
import { CHEMICALS, ORDERS, ROUTES, supplyKit } from './content.js';
import { vacantOrderSlots } from './economy.js';
import { emptyStock } from './model.js';
import { liftPenalty } from './contracts.js';
import { liftRadius } from './lift.js';
import { liftView, mountLift } from './lift-view.js';
import {
  activityView, collectionView, contractsView, dealerView, keptView, outfitterView, portView, receiptView, soloView,
} from './views.js';
import { button, confirmLeave, escape, goToBench } from './dom.js';
import { freighterView, transitView, logbookView, slingbackRecap } from './slingback-view.js';
import { slingbackView } from './slingback.js';
import { mountPodFlight, preloadPodFlight } from './pod-flight.js';
import { emptyLoad, holdFor, CATALOG, SHARE_PRICE, PARTNERSHIPS, shipyardPrice } from './freight.js';
import { lockerView } from './freight-view.js';
import { weigh, suggestFreight } from './payload.js';
import { weighView, lossText } from './payload-view.js';
import { canChart } from './roads.js';

export function startCareerUI(store, params, effects, settings) {
  const root = document.querySelector('#career-screen');
  root.hidden = false;
  const collection = document.querySelector('#open-collection');
  collection.addEventListener('click', () => navigate('collection'));
  const receiptById = (id) => store.state.receipts.find((receipt) => receipt.id === id);
  const initialReceipt = receiptById(params.get('receipt'));
  let route = Object.hasOwn(ROUTES, params.get('route')) ? params.get('route') : initialReceipt?.route ?? 'local';
  let view = slingbackView(store.state, params.get('view'));
  let inspected = params.get('find');
  let packed = packDefault(initialReceipt?.route === route ? initialReceipt.packing : undefined);
  const selected = new Map();
  let warning = '';
  let turn = new Map();
  let horn = null;
  let liftRun = null;
  let detachLift = null;
  let transit;
  let previousActivity = store.state.slingback?.run && store.state.activity?.id;
  preloadPodFlight();

  function packDefault(previous, fillFree = false) {
    const stock = emptyStock();
    const { limit, free } = supplyKit(store.state);
    for (const chemical of Object.keys(CHEMICALS)) {
      const selected = previous?.[chemical];
      let room = limit;
      for (const grade of ['standard', 'premium']) {
        stock[chemical][grade] = Math.min(selected?.[grade] ?? 0, store.state.locker[chemical][grade], room);
        room -= stock[chemical][grade];
      }
      stock[chemical].basic = Math.min(fillFree ? free : selected?.basic ?? free, free, room);
    }
    return stock;
  }
  function recordDev(action) {
    if (!import.meta.env.DEV) return;
    try {
      const key = 'aurelac.dev.decisions';
      const log = JSON.parse(sessionStorage.getItem(key) ?? '[]');
      log.push({ action, view, activity: store.state.activity?.id ?? null, time: Date.now() });
      sessionStorage.setItem(key, JSON.stringify(log.slice(-250)));
    } catch { /* Development notes do not affect saves. */ }
  }

  function dispatch(action, after) {
    try {
      store.dispatch(action);
      recordDev(action.type);
      warning = '';
      after?.();
    } catch (error) {
      warning = error.message;
    }
    render();
  }

  function navigate(to, id = null, receiptId = null) {
    const fromLocker = view === 'locker';
    to = slingbackView(store.state, to);
    if (to !== 'lift' && view === 'lift' && liftRun && !liftRun.practice
      && receiptById(liftRun.id)?.lift?.outcome === 'attempting') return;
    if (to !== 'lift') liftRun = null;
    if (view === 'contracts' && to === 'port') recordDev('left-crew-board');
    view = to;
    inspected = id;
    params.delete('bench');
    params.set('view', view);
    if (view === 'solo') params.set('route', route);
    else params.delete('route');
    if (view !== 'contracts') params.delete('contract');
    if (id) params.set('find', id);
    else params.delete('find');
    if (receiptId) params.set('receipt', receiptId);
    else params.delete('receipt');
    history.replaceState(null, '', `?${params}`);
    if (view === 'dealer' && !store.state.activity && !store.state.legacy && !store.problem && vacantOrderSlots(store.state).length) {
      dispatch({ type: 'openOrder' });
    }
    render();
    if (fromLocker && to === 'freighter') root.querySelector('.freight-strip').scrollIntoView();
    else scrollTo(0, 0);
  }

  function drawPearls() {
    for (const canvas of root.querySelectorAll('[data-pearl], [data-freight-best]')) {
      const id = canvas.dataset.pearl;
      const find = store.state.journal[id];
      const best = canvas.dataset.freightBest && store.state.slingback?.log.find((entry) => entry.id === Number(canvas.dataset.freightBest))?.best;
      const pearl = store.state.pearls[id] ?? find ?? best;
      if (!pearl?.appraisal) continue;
      const appraisal = { ...pearl.appraisal, diameter: pearl.appraisal.diameter ?? 21 };
      if (turn.has(id)) appraisal.surface = {
        ...appraisal.surface, rotation: (appraisal.surface?.rotation ?? 0) + turn.get(id),
      };
      drawRecordedPearl(canvas, nodeFor(pearl.seed).pearl, appraisal, canvas.hasAttribute('data-enlarged'));
      if (find?.injury && typeof find.injury !== 'string') canvas.title = 'Stored specimen injury';
    }
  }

  function render() {
    const state = store.state;
    view = slingbackView(state, view === 'ascent' && !state.slingback?.arrival ? 'recap' : view);
    if (params.get('view') !== view || params.has('bench')) {
      params.delete('bench');
      params.set('view', view);
      history.replaceState(null, '', `?${params}`);
    }
    const inFlight = view === 'drop' || view === 'ascent';
    const flightId = view === 'drop' ? state.slingback.run.id : state.slingback?.arrival;
    const shipView = inFlight || !state.slingback?.run;
    collection.hidden = shipView || view === 'weigh';
    const receipt = receiptById(params.get('receipt'));
    const repeatTrip = receipt?.kind === 'solo' && receipt.route === route ? receipt : null;
    Object.assign(settings, state.settings);
    effects.setAmbience(inFlight ? null : shipView ? 'freighter' : state.activity ? 'field' : 'port');
    if (inFlight && transit?.view === view && transit.id === flightId) {
      transit.playback.refreshAudio();
      if (transit.finished && !store.problem) arrive();
      return;
    }
    transit?.playback.stop();
    transit = null;
    if (view === 'lift' && liftRun && detachLift && !liftRun.verdict
      && (liftRun.practice || receiptById(liftRun.id)?.lift?.outcome === 'attempting')) return;
    detachLift?.();
    detachLift = null;
    if (!canChart(state, ROUTES[route])) route = 'local';
    const routeView = !shipView && state.activity ? activityView(state) :
      ({
        freighter: () => freighterView(state),
        locker: () => lockerView(state),
        weigh: () => weighView(state),
        logbook: () => logbookView(state),
        recap: () => slingbackRecap(state, inspected),
        drop: () => transitView(false),
        ascent: () => transitView(true),
        solo: () => soloView(state, route, packed, repeatTrip),
        dealer: () => dealerView(state, selected, receipt),
        contracts: () => contractsView(state, params.get('contract')),
        outfitter: () => outfitterView(state, repeatTrip),
        receipt: () => receiptView(state, receipt),
        lift: () => liftRun?.finished ? '<p class="career-card" role="status">Filing the tally…</p>'
          : liftRun ? liftView(liftRun.attempt, liftRun.practice, liftRun.verdict) : receiptView(state, receipt),
        collection: () => collectionView(state),
        journal: () => collectionView(state, 'all', inspected, receipt),
        pearl: () => state.pearls[inspected]?.status === 'kept' ? keptView(state.pearls[inspected]) : collectionView(state),
      }[view]?.() ?? portView(state));
    const lastCall = state.slingback?.run?.lastCall && !['weigh', 'lift'].includes(view);
    const focus = document.activeElement?.dataset;
    root.innerHTML = `${shipView || view === 'weigh' ? '' : `<div class="career-ledger">
      <span><strong>${state.wallet}</strong> ${state.wallet === 1 ? 'coin' : 'coins'}</span>
      <span><strong>${state.reputation}</strong> standing</span><span><strong>${state.capacity}</strong> case ${state.capacity === 1 ? 'slot' : 'slots'}</span>
      ${state.standingDebt ? `<span class="standing-debt"><strong>${state.standingDebt}</strong> standing to repay</span>` : ''}
    </div>`}${lastCall ? `<aside class="payload-notice">
      <div><strong>Last call for the freighter</strong><small>Settle your accounts, then board. Passages closed.</small></div>
      ${button('Board the pod', 'board-pod', { primary: true })}</aside>` : ''}${warning ? `<p class="career-warning" role="status">${escape(warning)}</p>` : ''}${routeView}`;
    if (store.problem) {
      for (const input of root.querySelectorAll('[data-rack], .stake-slider')) input.disabled = true;
      const available = ['view', 'run-recap', 'route', 'route-link', 'repeat', 'repeat-shift', 'review-offers', 'receipt-find',
        'open-receipt', 'outfit-trip', 'resume-packing', 'find', 'inspect-pearl', 'turn', 'practice', 'practice-find', 'practice-grade'];
      for (const control of root.querySelectorAll('[data-act]')) {
        if (!available.includes(control.dataset.act)) control.disabled = true;
      }
    }
    if (focus?.act) {
      [...root.querySelectorAll('[data-act]')].find((control) =>
        control.dataset.act === focus.act && control.dataset.value === focus.value)?.focus({ preventScroll: true });
    }
    drawPearls();
    showClock();
    if (inFlight) {
      const playback = mountPodFlight(root.querySelector('.pod-flight'), effects, settings, () => {
        transit.finished = true;
        if (!store.problem) arrive();
      });
      transit = { view, id: flightId, playback, finished: false };
    }
    if (view === 'lift' && liftRun && !liftRun.verdict && !liftRun.finished) {
      detachLift = mountLift(root, liftRun.attempt, effects, (outcome, trace, ticks) => {
        const { id, practice } = liftRun;
        detachLift = null;
        if (practice) {
          liftRun.verdict = outcome;
          render();
        } else {
          liftRun.finished = true;
          dispatch({ type: 'endLift', id, trace, ticks }, () => navigate('receipt', null, id));
        }
      });
      root.querySelector('[data-lift-table]').focus({ preventScroll: true });
    }
  }

  function arrive() {
    const { view: leg, id } = transit;
    dispatch({ type: leg === 'drop' ? 'landSlingback' : 'dockSlingback', id },
      () => leg === 'drop' ? navigate('port') : navigate('recap', String(id)));
  }

  function showClock() {
    const run = store.state.activity;
    if (run?.kind !== 'crew' || !run.endAt) return;
    const seconds = Math.max(0, Math.ceil((run.endAt - Date.now()) / 1000));
    const clock = root.querySelector('[data-shift-clock]');
    if (clock) clock.textContent = seconds
      ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : run.working ? 'Last specimen' : 'Shift over';
    for (const control of root.querySelectorAll('[data-act="take"], [data-act="report-nest"], [data-act="search"]:not(:disabled)')) {
      if (!seconds || store.problem) control.disabled = true;
    }
  }

  function tick() {
    if (!store.state.slingback?.run || store.state.slingback.run.inbound) return;
    showClock();
    const run = store.state.activity;
    if (run?.kind !== 'crew' || !run.endAt || Date.now() < run.endAt) return;
    if (horn !== run.id) {
      horn = run.id;
      effects.play('horn');
    }
    if (!run.working && !store.problem) dispatch({ type: 'tick' }, () => navigate('receipt'));
  }

  function unselectPearl(id) {
    for (const choices of selected.values()) choices.delete(id);
  }

  function rehearse(id, pearl) {
    const find = store.state.journal[pearl];
    const receipt = receiptById(id);
    if (!find?.appraisal || !receipt?.terms.security) return;
    liftRun = {
      id, practice: true,
      attempt: { pearl, seed: Date.now() >>> 0, security: receipt.terms.security, radius: liftRadius(find.appraisal.diameter) },
    };
    navigate('lift', null, id);
  }

  const plan = () => store.state.slingback?.plan ?? emptyLoad();
  function loadPod(load) {
    dispatch({ type: 'loadPod', load }, () => effects.play('kit-load'));
  }

  function roadSound() {
    const danger = store.state.activity?.incident?.danger;
    if (danger) effects.play(danger === 'spores' ? 'acid-leak' : 'lift-caught');
    return Boolean(danger);
  }

  function repack(left) {
    dispatch({ type: 'trimPayload', left }, () => effects.play('kit-load'));
  }

  const handle = {
    stow(id) {
      const left = new Set(store.state.slingback.run.ticket.left);
      if (!left.delete(id)) left.add(id);
      repack([...left]);
    },
    'pack-priority'(choice) {
      repack(choice === 'reset' ? [] : suggestFreight(store.state, weigh(store.state), choice));
    },
    'seal-pod'() {
      const payload = weigh(store.state);
      confirmLeave('Seal the pod?', 'You’ll permanently lose ' + lossText(payload) + '.',
        'Launch pod', () => dispatch({ type: 'sealPod' }));
    },
    stake: (value) => loadPod({ ...plan(), coins: Number(value) }),
    unload: () => loadPod(emptyLoad()),
    'last-load'() {
      const hold = holdFor(store.state);
      const previous = store.state.slingback.log.at(-1).freight.load;
      loadPod({ coins: Math.min(hold.coins, previous.coins), gear: previous.gear.filter((key) => hold.gear.includes(key)) });
    },
    refit: () => dispatch({ type: 'refitPod' }, () => effects.play('gear-fit')),
    'buy-share': (manifest) => confirmLeave(`Buy into ${PARTNERSHIPS[manifest].name}?`,
      `Pay ${SHARE_PRICE} coins from the ship account for a permanent share.`,
      'Buy share', () => dispatch({ type: 'buyShare', manifest }, () => effects.play('ledger-stamp'))),
    commission: (key) => confirmLeave(`Commission ${CATALOG[key].name}?`,
      `Pay ${shipyardPrice(holdFor(store.state), key)} coins. The tool lasts ${CATALOG[key].life} working drops. You keep the plans even if you lose it.`,
      'Commission', () => dispatch({ type: 'commission', key }, () => effects.play('gear-fit'))),
    'shop-road'() {
      if (view === 'receipt') route = (receiptById(params.get('receipt')) ?? store.state.receipts.at(-1)).route;
      const repeat = view === 'receipt' ? store.state.receipts.at(-1)?.id : null;
      navigate('outfitter', null, params.get('receipt') ?? repeat);
      root.querySelector('#road-stock').scrollIntoView();
    },
    sweep: () => dispatch({ type: 'sweep' }, () => {
      effects.play(Object.values(store.state.slingback.run.readings).some(Boolean) ? 'scan-hit' : 'scan');
    }),
    'cross-road'(choice) {
      const item = CATALOG[store.state.activity.incident.gear];
      const cross = () => dispatch({ type: 'crossRoad', choice }, () => {
        packed = packDefault();
        if (!store.state.slingback?.arrival) {
          effects.play(choice === 'block' || choice === 'detour' ? 'lift-clear' : 'tear');
          navigate('receipt');
        }
      });
      if (choice === 'gear' && item.refit) {
        confirmLeave(`Lose the ${item.name}?`, `The shipyard charges ${shipyardPrice(holdFor(store.state), store.state.activity.incident.gear)} coins to build another.`, 'Leave it', cross);
      } else cross();
    },
    view: (id) => navigate(id),
    'start-slingback': (manifest) => dispatch({ type: 'startSlingback', manifest }, () => {
      route = 'local';
      packed = packDefault();
      selected.clear();
      effects.play('ledger-stamp');
      navigate('drop');
    }),
    'board-pod': () => confirmLeave('Cast off for the freighter?', weigh(store.state).excess
      ? 'The pod is overweight. Trading ends when you board. Choose what to leave behind at the scales.'
      : 'Your freight will be sealed and scored aboard.',
      'Board the pod', () => dispatch({ type: 'boardPod' })),
    'run-recap': (id) => navigate('recap', id),
    'report-nest': (id) => dispatch({ type: 'reportNest', id }, () => effects.play('ledger-stamp')),
    'crew-coins': (id) => dispatch({ type: 'claimCrewAward', id }, () => effects.play('sale')),
    'crew-pearl'(value) {
      const [id, pearl] = value.split('|');
      dispatch({ type: 'claimCrewAward', id, pearl }, () => effects.play('pearl-stow'));
    },
    'rehearse-lift'(value) {
      const [id, pearl] = value.split('|');
      rehearse(id, pearl);
    },
    'begin-lift'(value) {
      const [id, pearl] = value.split('|');
      const receipt = receiptById(id);
      const share = receipt.award?.status === 'offered' ? ' The patron’s share goes back when you make the attempt.' : '';
      confirmLeave('Lift this pearl?', `One try. If you’re seen or leave mid-attempt, the port charges ${liftPenalty(receipt)} standing. Shortfalls are paid back from future work.${share}`,
        'Start the lift', () => dispatch({ type: 'beginLift', id, pearl }, () => {
          liftRun = { id, attempt: receiptById(id).lift };
          navigate('lift', null, id);
        }));
    },
    'lift-again'() {
      rehearse(liftRun.id, liftRun.attempt.pearl);
    },
    'exit-lift'() {
      const { id, practice } = liftRun;
      if (practice) navigate('receipt', null, id);
      else confirmLeave('Drop the attempt?', 'The tally keeper recovers the pearl and reports you to the port.',
        'Drop it', () => dispatch({ type: 'endLift', id, abandoned: true }, () => navigate('receipt', null, id)));
    },
    practice: () => goToBench('practice'),
    'practice-grade': (grade) => location.assign(`?bench=practice&grade=${grade}`),
    route(id) {
      if (route === id) return;
      route = id;
      navigate('solo');
    },
    'route-link'(id) {
      route = id;
      packed = packDefault();
      navigate('solo');
    },
    'pack-less'(value) { changePacking(value, -1); },
    'pack-more'(value) { changePacking(value, 1); },
    depart() {
      dispatch({ type: 'depart', route, packing: packed }, () => {
        effects.play('depart');
        navigate('field');
      });
    },
    search: (cell) => dispatch({ type: 'search', cell: Number(cell) }, () => {
      if (roadSound()) scrollTo(0, 0);
      else if (!store.state.slingback?.arrival) effects.play(store.state.activity?.candidate ? 'scan-hit' : 'scan');
    }),
    pass: (id) => dispatch({ type: 'pass', id }),
    take: (id) => dispatch({ type: 'take', id }, () => goToBench('career')),
    resume: () => goToBench('career'),
    discard(id) {
      const run = store.state.activity;
      confirmLeave('Discard this specimen?', run.kind === 'crew'
        ? 'The crew records a ruined specimen and deducts standing.'
        : 'This specimen will stay behind. You can keep searching if you have range.', 'Discard specimen',
        () => dispatch({ type: 'discard', id, confirmed: true }, () => {
          if (!store.state.activity) navigate('receipt');
        }));
    },
    leave() {
      const run = store.state.activity;
      const leave = () => dispatch({ type: 'leave', confirmed: true }, () => {
        if (roadSound()) return navigate('field');
        if (!store.state.slingback?.arrival) effects.play('ledger-stamp');
        navigate('receipt');
      });
      if (!run.working) leave();
      else confirmLeave('Abandon this specimen?', run.kind === 'crew'
        ? 'The crew records this specimen as ruined. Its lost standing will appear on the receipt.'
        : 'The working specimen will be abandoned. Your packed pearls will return safely.', 'Leave specimen', leave);
    },
    hire: (contract) => dispatch({ type: 'hire', contract }, () => {
      effects.play('depart');
      navigate('field');
    }),
    'buy-case': () => dispatch({ type: 'buyCase', capacity: store.state.capacity + 1 }, () => effects.play('gear-fit')),
    'buy-kit'(value) {
      dispatch({ type: 'buyKit', tier: Number(value) }, () => {
        packed = packDefault(packed, true);
        effects.play('gear-fit');
      });
    },
    equip(value) {
      const [kind, id] = value.split('/');
      dispatch({ type: 'equip', kind, id, buy: true }, () => effects.play('gear-fit'));
    },
    'buy-dose'(value) {
      const [chemical, grade] = value.split('/');
      dispatch({ type: 'buyDose', chemical, grade }, () => effects.play('kit-load'));
    },
    keep: (id) => dispatch({ type: 'keep', id }, () => {
      unselectPearl(id);
      effects.play('pearl-stow');
    }),
    sell: (id) => dispatch({ type: 'sell', id }, () => {
      unselectPearl(id);
      effects.play('sale');
      if (view === 'pearl') navigate('collection');
    }),
    turn(id) {
      turn.set(id, (turn.get(id) ?? 0) + Math.PI / 3);
      drawPearls();
    },
    'fill-order'(id) {
      const items = [...(selected.get(id) ?? [])];
      dispatch({ type: 'fillOrder', id, items }, () => {
        selected.delete(id);
        for (const item of items) unselectPearl(item);
        effects.play(store.state.lastOrder?.coins ? 'sale' : 'ledger-stamp');
      });
    },
    'decline-order': (id) => dispatch({ type: 'declineOrder', id }, () => selected.delete(id)),
    'pin-order': (orderId) => dispatch({ type: 'pin', goal: 'order', orderId }),
    'hunt-order'(orderId) {
      const order = store.state.orders.find(({ id }) => id === orderId);
      const terms = ORDERS[order?.template];
      if (!terms) return;
      dispatch({ type: 'pin', goal: 'order', orderId }, () => {
        route = terms.grounds ?? terms.route;
        packed = packDefault();
        navigate('solo');
      });
    },
    pin: (goal) => dispatch({ type: 'pin', goal }),
    repeat(id) {
      const receipt = receiptById(id);
      if (receipt?.kind !== 'solo') return;
      route = receipt.route;
      packed = packDefault(receipt.packing);
      navigate('solo', null, id);
    },
    'review-offers': (id) => navigate('dealer', null, id),
    'open-receipt': (id) => navigate('receipt', null, id),
    'outfit-trip': (id) => navigate('outfitter', null, id),
    'resume-packing': (id) => navigate('solo', null, id),
    'receipt-find'(id) {
      const receiptId = params.get('receipt') ?? store.state.receipts.at(-1)?.id;
      navigate('journal', id, receiptId);
    },
    'repeat-shift': (id) => {
      params.set('contract', id);
      navigate('contracts');
    },
    'inspect-pearl': (id) => navigate('pearl', id),
    find: (id) => navigate('journal', id),
    'practice-find': (id) => goToBench('practice', id),
  };

  function changePacking(value, amount) {
    const [chemical, grade] = value.split('/');
    const kit = supplyKit(store.state);
    const limit = grade === 'basic' ? kit.free : store.state.locker[chemical][grade];
    const next = packed[chemical][grade] + amount;
    if (next >= 0 && next <= limit && Object.values(packed[chemical]).reduce((sum, n) => sum + n, amount) <= kit.limit) {
      packed[chemical][grade] = next;
      effects.play('kit-load');
      render();
    }
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-act]');
    const action = button?.dataset.act;
    if (!Object.hasOwn(handle, action)) return;
    effects.activate();
    handle[action](button.dataset.value);
  });
  root.addEventListener('input', ({ target }) => {
    if (!target.matches('.stake-slider')) return;
    root.querySelector('[data-stake]').textContent = target.value;
    root.querySelector('[data-reserve]').textContent = holdFor(store.state).coins - Number(target.value);
  });
  root.addEventListener('change', (event) => {
    if (event.target.matches('.stake-slider')) {
      handle.stake(event.target.value);
      root.querySelector('.stake-slider')?.focus({ preventScroll: true });
      return;
    }
    const family = event.target.dataset.rack;
    if (family) {
      const gear = plan().gear.filter((key) => !key.startsWith(family + '/'));
      if (event.target.value) gear.push(event.target.value);
      loadPod({ ...plan(), gear });
      root.querySelector(`[data-rack="${family}"]`)?.focus({ preventScroll: true });
      return;
    }
    const { orderItem: item, orderId } = event.target.dataset;
    const order = ORDERS[store.state.orders.find(({ id }) => id === orderId)?.template];
    if (!item || !order) return;
    const choices = selected.get(orderId) ?? new Set();
    if (event.target.checked && choices.size < order.count) choices.add(item);
    else choices.delete(item);
    selected.set(orderId, choices);
    render();
    [...root.querySelectorAll('[data-order-item]')].find((element) =>
      element.dataset.orderItem === item && element.dataset.orderId === orderId)?.focus();
  });
  store.subscribe(() => {
    const active = store.state.slingback?.run && store.state.activity?.id;
    const settled = previousActivity && !active;
    previousActivity = active;
    if (store.state.slingback?.run?.ticket && view !== 'weigh') {
      if (store.state.slingback.run.ticket.reason === 'window') effects.play('horn');
      navigate('weigh');
    } else if (store.state.slingback?.arrival && view !== 'ascent') {
      if (view !== 'weigh' && store.state.slingback.log.at(-1)?.reason === 'window') effects.play('horn');
      navigate('ascent');
    } else if (settled) navigate('receipt');
    else if (liftRun && !liftRun.practice && receiptById(liftRun.id)?.lift?.outcome !== 'attempting') {
      navigate('receipt', null, liftRun.id);
    }
    else render();
  });
  loadPearlIllustration(drawPearls);
  setInterval(tick, 250);
  document.addEventListener('visibilitychange', tick);
  tick();
  const interrupted = store.state.slingback?.run && !store.state.slingback.run.inbound && store.state.receipts.at(-1);
  if (interrupted?.lift?.outcome === 'attempting' && !store.problem) {
    dispatch({ type: 'endLift', id: interrupted.id, abandoned: true }, () => navigate('receipt', null, interrupted.id));
  } else if (!store.state.activity && view === 'dealer' && !store.problem && !store.state.legacy && vacantOrderSlots(store.state).length) {
    dispatch({ type: 'openOrder' });
  } else render();
}
