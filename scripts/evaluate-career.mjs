import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const profiles = ['bulk', 'orders', 'collector', 'crew', 'mixed'];
const root = fileURLToPath(new URL('..', import.meta.url));
const args = new Map(process.argv.slice(2).map((arg) => arg.split('=')));
const source = resolve(args.get('--source') ?? root);
const count = Number(args.get('--count') ?? 500);
const horizon = Number(args.get('--horizon') ?? 46);
const shard = Number(args.get('--shard') ?? 0);
const shards = Number(args.get('--shards') ?? 1);
const sessionMinutes = Number(args.get('--deadline') ?? 0);
const boardingSeconds = Number(args.get('--boarding') ?? 45);
const pace = Number(args.get('--pace') ?? 1);
const output = args.get('--output');
const flights = Number(args.get('--flights') ?? 1);
if (!Number.isInteger(flights) || flights < 1 || flights > 1 && (!args.has('--slingback') || source !== resolve(root))) {
  throw new Error('Use --slingback with --flights=N on the current checkout.');
}
if (args.has('--pack') && !['tools', 'collection'].includes(args.get('--pack'))) {
  throw new Error('Use --pack=tools or --pack=collection.');
}
const practice = args.has('--practice');
const pilot = flights > 1 ? await import('./flight-policy.mjs') : null;
if (!output || ![count, horizon, shard, shards].every(Number.isInteger)
    || count < 1 || horizon < 1 || shard < 0 || shard >= shards
    || ![sessionMinutes, boardingSeconds, pace].every(Number.isFinite)
    || sessionMinutes < 0 || boardingSeconds < 0 || pace <= 0) {
  throw new Error('Provide --output=path and optional --source, --count, --horizon, --shard, --shards.');
}

const read = (path) => import(pathToFileURL(resolve(source, path)).href);
const { createCareer, applyCareer, emptyStock } = await read('src/career/model.js');
const { ROUTES, ORDERS, CONTRACTS, GRADES, CASE_PRICES, SUPPLY_KITS, supplyKit } = await read('src/career/content.js');
const { gradeOf, offerFor, orderReward, eligibleForOrder, ownsGear, vacantOrderSlots, GEAR } = await read('src/career/economy.js');
const { PEARL_KINDS, pearlClue } = await read('src/career/pearls.js');
const { cellWear, SCANNERS, surveyChance, terrainAt, visibleCandidates } = await read('src/career/survey.js');
const expanded = Boolean(CONTRACTS.crown);
const sling = args.has('--slingback') ? await read('src/career/slingback.js') : null;
const roads = sling?.flightStats ? await read('src/career/roads.js') : null;
const payload = sling && existsSync(resolve(source, 'src/career/payload.js')) ? await read('src/career/payload.js') : null;
const finishing = (state) => state.slingback?.arrival || state.slingback?.run?.ticket;
const freight = roads ? await read('src/career/freight.js') : null;
const workDeadline = sessionMinutes ? (sessionMinutes * 60 - boardingSeconds) / pace : Infinity;
const lift = expanded ? await read('src/career/lift.js') : null;
const { harvestWithGestures } = await read('tests/fixtures/career-harvest.mjs');

const routeIds = Object.keys(ROUTES);
const gearChoices = [['scanner', 'dual'], ['scanner', 'spectral'], ['blade', 'fine'], ['blade', 'precision'], ['stone', 'fine']];
const firstFieldDelay = { local: 2, flats: 4, deep: 5, vermilion: 6, blackridge: 7, channel: 9 };
const rarity = { Common: 1, Unusual: 2, Rare: 3, Exceptional: 5 };
const usefulGrades = new Set(['pristine', 'sound']);
const available = (pearl) => pearl.status === 'dealer' || pearl.status === 'kept';
const windowLeft = (state) => sling ? sling.remainingWindow(state) : Infinity;
const canBook = (state, route, job) => !sling || sling.passagePossible(state, route, job);
const canHarvest = (state, encounter) => !sling || windowLeft(state) >= sling.extractionUnits(encounter);

function sample(run) {
  run.random = (Math.imul(run.random, 1664525) + 1013904223) >>> 0;
  return run.random / 2 ** 32;
}

function action(run, type, fields = {}, delay = 0) {
  run.clock += delay;
  run.state = applyCareer(run.state, { type, ...fields }, Math.round(run.clock * 1000));
}

function mark(run, token) {
  if (run.milestones.has(token)) return;
  run.milestones.add(token);
  run.newMilestones.push(token);
}

function gearPlan(run) {
  const { state, profile } = run;
  if (pilot) {
    pilot.invest(run, action);
    if (profile === 'crew' || state !== run.state) return;
  }
  const scannerFirst = profile === 'collector' || profile === 'orders' || profile === 'mixed';
  const minimumCase = profile === 'bulk' ? 4 : profile === 'crew' ? 1 : 3;
  const reserve = profile === 'crew' ? 0 : state.wallet < 60 ? 4 : 14;
  const choices = [
    { priority: state.capacity < minimumCase ? 15 - state.capacity : 4, price: CASE_PRICES[state.capacity - 1],
      type: 'buyCase', fields: { capacity: state.capacity + 1 } },
    { priority: supplyKit(state).free < state.capacity * 2.5 ? 16 : state.kitTier ? 6 : 9,
      price: SUPPLY_KITS[state.kitTier + 1]?.price, type: 'buyKit', fields: { tier: state.kitTier + 1 } },
    ...gearChoices.map(([kind, id]) => ({
      priority: id === 'dual' ? (scannerFirst ? 16 : 8)
        : id === 'spectral' ? (scannerFirst ? state.gear.scanner === 'dual' ? 12 : 10 : 6)
          : id === 'fine' && kind === 'blade' ? (profile === 'crew' ? 17 : 11)
            : id === 'precision' ? 8 : 4,
      price: ownsGear(state, kind, id) ? undefined : GEAR[kind][id].price,
      type: 'equip', fields: { kind, id, buy: true },
    })),
  ];
  const next = choices.filter((option) => {
    if (option.type === 'equip') return !pilot && (!freight || freight.inStock(state, option.fields.kind, option.fields.id));
    return true;
  }).sort((a, b) => b.priority - a.priority)
    .find(({ price }) => price && state.wallet - price >= reserve);
  if (next) action(run, next.type, next.fields, 2.5);
  for (const [kind, options] of Object.entries({ blade: ['precision', 'fine', 'basic'], scanner: ['spectral', 'dual', 'hand'], stone: ['fine', 'basic'] })) {
    const best = options.find((id) => ownsGear(run.state, kind, id));
    if (!pilot && run.state.gear[kind] !== best) action(run, 'equip', { kind, id: best }, 1);
  }
}

function board(run) {
  if (vacantOrderSlots(run.state).length) action(run, 'openOrder', {}, 1.8);
}

function matches(run, order) {
  return Object.values(run.state.pearls).filter((pearl) => eligibleForOrder(pearl, order));
}

function orderValue(state, order, items) {
  const reward = orderReward(state, order, items);
  const advances = state.reputation < (expanded ? 75 : 25);
  return reward.coins + (reward.standing ?? 0) * (advances ? 7 : 1)
    + (reward.gear ? GEAR[reward.gear[0]][reward.gear[1]].price * 0.9 : 0);
}

function payAtPort(run, newIds) {
  board(run);
  const { profile } = run;
  const keep = new Set();
  if (profile === 'collector') {
    const best = new Map();
    for (const pearl of Object.values(run.state.pearls).filter(available)) {
      const kind = pearl.appraisal.kind;
      if (!best.has(kind) || best.get(kind).offer < pearl.offer) best.set(kind, pearl);
    }
    for (const item of best.values()) keep.add(item.id);
    if (run.rider?.key === 'exceptional' || run.rider?.key === 'keptPristine') {
      for (const pearl of Object.values(run.state.pearls).filter(available)) {
        const wanted = run.rider.key === 'exceptional' ? PEARL_KINDS[pearl.appraisal.kind]?.rarity === 'Exceptional'
          : gradeOf(pearl.appraisal) === 'pristine';
        if (wanted) run.trophies.add(pearl.id);
      }
    }
    for (const id of run.trophies) keep.add(id);
  } else if (profile === 'mixed' || profile === 'crew') {
    for (const id of newIds) {
      const pearl = run.state.pearls[id];
      if (pearl && rarity[PEARL_KINDS[pearl.appraisal.kind]?.rarity] >= 5 && (run.state.wallet > 55 || profile === 'crew')) {
        run.trophies.add(id);
      }
    }
    for (const id of run.trophies) keep.add(id);
  }
  for (const order of [...run.state.orders]) {
    const terms = ORDERS[order.template];
    const items = matches(run, order).filter(({ id }) => !keep.has(id)).sort((a, b) => a.offer - b.offer).slice(0, terms.count);
    if (items.length !== terms.count) continue;
    const base = items.reduce((sum, item) => sum + item.offer, 0);
    if (orderValue(run.state, order, items) < base && profile !== 'orders') continue;
    action(run, 'fillOrder', { id: order.id, items: items.map(({ id }) => id) }, 2.2);
    run.orderCount++;
    run.distinctOrders.add(order.template);
    mark(run, 'order:' + terms.slot);
    if (terms.slot === 'archive') run.archives++;
  }

  for (const pearl of Object.values(run.state.pearls).filter(available)) {
    if (keep.has(pearl.id)) {
      if (pearl.status !== 'kept') action(run, 'keep', { id: pearl.id }, 1.4);
      continue;
    }
    const hold = (profile === 'orders' || profile === 'mixed') && run.state.wallet > 14
      && run.state.orders.some((order) => ORDERS[order.template].count > 1 && eligibleForOrder(pearl, order));
    if (hold) {
      if (pearl.status !== 'kept') action(run, 'keep', { id: pearl.id }, 1.4);
    } else action(run, 'sell', { id: pearl.id }, 1.4);
  }
}

function harvestPolicy(run, encounter) {
  const early = Math.max(0, 1 - run.attempts / 14);
  const base = run.skill === 'learning' ? 0.14 + 0.14 * early : run.skill === 'steady' ? 0.065 + 0.055 * early : 0.028;
  const hard = (encounter.presentation === 'tight' ? 0.035 : 0) + (encounter.condition === 'dry' ? 0.02 : 0);
  const roll = sample(run);
  const flaw = run.skill === 'learning' ? 0.24 : run.skill === 'steady' ? 0.14 : 0.065;
  const aim = roll < base + hard ? 'ruin' : roll < base + hard + flaw ? (roll < base + hard + flaw * 0.35 ? 'rushed' : 'nick') : 'careful';
  const decisionNoise = sample(run);
  return {
    aim, depth: run.skill === 'learning' && decisionNoise < 0.18 ? 2 : 3,
    waitCost: (run.skill === 'learning' ? 11 + early * 9 : run.skill === 'steady' ? 6 : 3) * 1000,
  };
}

function doHarvest(run, encounter) {
  action(run, 'take', { id: encounter.id }, 2);
  const policy = harvestPolicy(run, encounter);
  const cheap = ['basic', 'standard', 'premium'];
  const paid = ['standard', 'premium', 'basic'];
  const clean = run.profile === 'collector' || run.profile === 'orders' && !encounter.scanner?.includes('hand');
  const hard = encounter.presentation === 'tight' || encounter.condition === 'dry';
  const result = harvestWithGestures(run.state, {
    ...policy, now: Math.round(1000 * run.clock),
    diffuser: hard || clean ? paid : cheap,
    fazer: clean ? paid : cheap,
  });
  const grade = gradeOf(result.appraisal);
  run.benchTime += result.duration / 1000;
  run.attempts++;
  run[grade]++;
  run.clock += result.duration / 1000 + (grade === 'ruined' ? 7.5 : 3);
  run.state = result.state;
  if (grade !== 'ruined') {
    run.finishedBench++;
    run.finishedBenchTime += result.duration / 1000;
    const appraisal = result.appraisal;
    run.discovered.add(appraisal.kind);
    run.bestClarity = Math.max(run.bestClarity, appraisal.clarity ?? 0);
    run.bestAppraisal = Math.max(run.bestAppraisal, offerFor(appraisal));
    if (grade === 'pristine') run.pristineKinds.add(appraisal.kind);
  }
}

function harvestEstimate(run) {
  const first = { learning: 47, steady: 34, expert: 29 }[run.skill];
  return (first * 3 + run.finishedBenchTime) / (3 + run.finishedBench);
}

function fits(run, seconds) {
  return run.clock + seconds <= workDeadline;
}

function bestCell(state, trophy) {
  const { route, terms, scanned, scanner } = state.activity;
  const size = terms.grid ?? ROUTES[route].grid;
  const hardware = SCANNERS[scanner];
  let best = -Infinity;
  let chosen = null;
  for (let cell = 0; cell < size ** 2; cell++) {
    if (scanned.includes(cell)) continue;
    const terrain = terrainAt(size, cell);
    const chance = surveyChance(terms.chance, hardware, cellWear(state, route, cell), terrain);
    const value = chance * (trophy ? terrain.rare : 1);
    if (value > best) {
      best = value;
      chosen = cell;
    }
  }
  return chosen;
}

function targetOrder(run) {
  if (run.profile !== 'orders' && run.profile !== 'mixed') return null;
  const options = run.state.orders.filter((posting) => {
    const terms = ORDERS[posting.template];
    const ground = terms.route ?? terms.grounds ?? 'local';
    return ROUTES[ground]?.required <= run.state.reputation && ROUTES[ground].fare <= run.state.wallet;
  });
  const byValue = (order) => {
    const terms = ORDERS[order.template];
    const value = orderValue(run.state, order, []);
    const boost = terms.slot === 'commission' ? 45 : terms.slot === 'archive' ? (run.state.gear.scanner === 'spectral' ? 28 : -35)
      : terms.slot === 'bounty' ? 24 : terms.slot === 'gear' ? 26 : 5;
    if (pilot && run.rider?.key === 'bounties' && terms.flat) return 150;
    if (pilot && run.rider?.key === 'orderKinds' && run.rider.seen?.includes(order.template)) return -20;
    if (pilot && run.rider?.key === 'rewardKinds' && !run.rider.seen?.includes(sling.rewardKind(order.template))
        && ![...run.distinctOrders].some((id) => ORDERS[id].slot === terms.slot)) return 130 + boost;
    const idle = run.orderPursuit[order.id] ?? 0;
    return boost + Math.min(80, value) * 0.56 + matches(run, order).length * 15 - idle * 16 - (terms.condition === 'pristine' ? 8 : 0);
  };
  return options.sort((a, b) => byValue(b) - byValue(a))[0] ?? null;
}

function chooseRoute(run, order) {
  const { state, profile } = run;
  if ((!pilot && state.soloTrips === 0) || state.capacity < 2 && profile === 'bulk') return canBook(state, 'local') ? 'local' : null;
  const rule = ORDERS[order?.template];
  const target = rule?.route ?? rule?.grounds ?? (rule?.slot === 'commission' ? 'local' : null);
  const assess = (id) => {
    const route = ROUTES[id];
    const scans = Array.from({ length: route.grid ** 2 }, (_, index) =>
      surveyChance(route.chance, SCANNERS[state.gear.scanner], cellWear(state, id, index), terrainAt(route.grid, index)));
    const chance = scans.sort((a, b) => b - a).slice(0, route.searches).reduce((sum, n) => sum + n, 0) / route.searches;
    let value = chance * (profile === 'bulk' ? 48 + (id === 'flats' ? 22 : 0) : 38 + route.weights[2] / 2.4) - route.fare * (state.capacity < 3 ? 1.2 : 0.25);
    if (profile === 'collector') {
      for (const [family, pool] of route.pearls.entries()) {
        for (const [kind, weight] of Object.entries(pool)) {
          if (!run.discovered.has(kind) && !run.rider?.seen?.includes(kind)) value += chance * route.weights[family] * weight * (rarity[PEARL_KINDS[kind].rarity] >= 5 ? 0.15 : 0.012);
        }
      }
      if (!run.distinctRoutes.has(id)) value += 16;
    }
    if (pilot) {
      const rider = run.rider;
      if (roads.wreckSite(state) === id && profile !== 'bulk') value += 17;
      if (rider?.key === 'productiveGrounds' && !rider.seen?.includes(id) && !state.receipts.some((r) => r.route === id && r.finds?.length)) value += 48;
      if (rider?.key === 'rareSolo' || rider?.key === 'exceptional' || rider?.key === 'sales') value += route.weights[2];
      if (id === 'channel' && rider?.key === 'channel') value += 100;
      if (state.slingback.run.readings?.[id]) value -= 110;
    }
    if (id === target) value += profile === 'orders' ? 44 : 25;
    if (run.lastRoute === id) value -= run.sameRoute * 6 + (profile === 'bulk' ? 4 : 9);
    if (id === 'local' && state.wallet < 15) value += 12;
    return value;
  };
  return routeIds.filter((id) => (!roads || roads.canChart(state, ROUTES[id])) && ROUTES[id].required <= state.reputation && ROUTES[id].fare <= state.wallet
    && canBook(state, id))
    .sort((a, b) => assess(b) - assess(a))[0];
}

function bestCandidate(run, posting) {
  const candidates = visibleCandidates(run.state.activity);
  const target = ORDERS[posting?.template]?.kind;
  const score = (node) => {
    const echo = pearlClue(node);
    const [signal, estimate] = echo.split(' · likely ');
    const rarityRead = signal === 'Double echo' ? 5 : node.shell === 'rare' ? 3 : node.shell === 'unusual' ? 2 : 1;
    const desired = target && (estimate ? estimate === PEARL_KINDS[target].name : signal === PEARL_KINDS[target].signal);
    const missing = estimate && !run.discovered.has(node.intrinsic.kind) && !run.rider?.seen?.includes(node.intrinsic.kind);
    const emphasis = run.profile === 'bulk' ? 2 : 4.5;
    return (desired ? 35 : 0) + (missing && run.profile === 'collector' ? 20 : 0)
      + (node.presentation === 'tight' ? (run.profile === 'bulk' ? -7 : -2) : 0) + rarityRead * emphasis;
  };
  return candidates.sort((a, b) => score(b) - score(a))[0];
}

function pack(run, route) {
  const packing = emptyStock();
  const { limit, free } = supplyKit(run.state);
  const { profile } = run;
  for (const chemical of Object.keys(packing)) {
    const desired = Math.min(limit, Math.ceil(run.state.capacity * (chemical === 'diffuser' ? 2.3 : 2.05)));
    const reserve = Math.max(10, ROUTES[route].fare + 6);
    let paid = Math.max(0, desired - free);
    if (profile === 'collector' || profile === 'orders' || run.state.offers[route].condition === 'dry') paid = Math.max(paid, run.state.capacity);
    paid = Math.min(limit - free, paid);
    for (let i = run.state.locker[chemical].standard; i < paid && run.state.wallet >= reserve + GRADES.standard.price; i++) {
      action(run, 'buyDose', { chemical, grade: 'standard' }, 0.8);
    }
    packing[chemical].standard = Math.min(paid, run.state.locker[chemical].standard);
    packing[chemical].basic = Math.min(free, desired - packing[chemical].standard);
  }
  return packing;
}

function solo(run, route, posting) {
  if (posting && [ORDERS[posting.template].grounds, ORDERS[posting.template].route].includes(route)) {
    run.orderPursuit[posting.id] = (run.orderPursuit[posting.id] ?? 0) + 1;
  }
  const packing = pack(run, route);
  const fieldStart = run.clock;
  action(run, 'depart', { route, packing }, firstFieldDelay[route]);
  mark(run, 'visited:' + route);
  run.distinctRoutes.add(route);
  run.sameRoute = route === run.lastRoute ? run.sameRoute + 1 : 1;
  run.lastRoute = route;
  while (run.state.activity?.remaining > 0 && !run.state.activity.incident && run.state.activity.cargo.length < run.state.capacity) {
    if (windowLeft(run.state) < 5 || !fits(run, harvestEstimate(run) + firstFieldDelay[route] + (run.profile === 'bulk' ? 1 : 8))) break;
    action(run, 'search', { cell: bestCell(run.state, run.profile === 'collector' || run.profile === 'orders') }, 2.8);
    const encounter = bestCandidate(run, posting);
    if (!encounter) continue;
    const target = ORDERS[posting?.template]?.kind;
    const selective = run.profile === 'orders' && target && run.state.wallet >= 20 && run.state.activity.remaining > 1
      && encounter.shell !== 'rare' && !pearlClue(encounter).includes(PEARL_KINDS[target].signal);
    const stocks = run.state.activity.packed;
    const dry = Object.values(stocks.diffuser).every((n) => n === 0);
    if (dry && run.state.activity.cargo.length > 0) break;
    if (selective) action(run, 'pass', { id: encounter.id }, 1.5);
    else if (canHarvest(run.state, encounter)) doHarvest(run, encounter);
    else break;
  }
  if (run.state.activity && !run.state.activity.incident) action(run, 'leave', {}, firstFieldDelay[route] + 1);
  if (run.state.activity?.incident) {
    if (pilot) pilot.crossing(run, action);
    else {
      const { gear, coins, pearl } = run.state.activity.incident;
      action(run, 'crossRoad', { choice: gear ? 'gear' : !pearl || coins >= 15 ? 'coins' : 'pearl' });
    }
  }
  if (finishing(run.state)) return { route, fieldStart, ids: [] };
  const receipt = run.state.receipts.at(-1);
  if (!receipt.finds.length) run.emptySolo++;
  return { route, fieldStart, ids: receipt.finds };
}

function crewOption(run, index) {
  if (run.profile === 'bulk' || run.profile === 'collector') return null;
  const { state, profile } = run;
  const gates = state.reputation < (expanded ? 75 : 25);
  const job = profile === 'crew' || profile === 'mixed' && (gates && index % 4 === 1 || index % 6 === 4)
    || profile === 'orders' && state.reputation < 24 && index % 7 === 3;
  if (!job) return null;
  const offered = state.crewBoard?.posted ?? Object.keys(CONTRACTS);
  const choices = offered.filter((id) => CONTRACTS[id].required <= state.reputation
    && canBook(state, CONTRACTS[id].route, id));
  const rank = (id) => {
    const terms = CONTRACTS[id];
    if (pilot && run.rider?.key === 'deliveries' && terms.role === 'scout') return -40;
    if (pilot && run.rider?.key === 'traces' && terms.role === 'scout') return 99;
    if (pilot && run.rider?.key === 'fixers' && !run.distinctContracts.has(id) && !run.rider.seen?.includes(id)) return 98;
    if (pilot && run.rider?.key === 'shares' && terms.patron) return 99;
    const fresh = run.distinctContracts.has(id) ? 0 : 14;
    if (terms.role === 'scout') {
      const wantsRep = state.reputation < 75 && state.wallet > 12 && index % 3 === 1;
      return (wantsRep ? 78 : 35) + fresh + terms.required / 8;
    }
    return 40 + (terms.pay + terms.bonus) * 1.25 + (terms.rarePay ?? 0) + (terms.patron ? 12 : 0) + fresh
      - (run.lastContract === id ? 12 : 0) + (id === 'jeweler' && state.reputation < 25 ? -20 : 0);
  };
  return choices.sort((a, b) => rank(b) - rank(a))[0];
}

function playLift(run, receipt, pearl) {
  action(run, 'beginLift', { id: receipt.id, pearl }, 2);
  const game = lift.createLift(run.state.receipts.at(-1).lift);
  const trace = [];
  const skilled = sample(run) < (run.skill === 'learning' ? 0.45 : run.skill === 'steady' ? 0.7 : 0.91);
  let target = lift.liftPocket;
  while (!game.outcome) {
    if (game.tick % 3 === 0) {
      const lamp = lift.lampBeams(game).find(({ y, half }) => game.y > y - half - game.radius - 5);
      target = lift.liftPocket;
      if (lamp && skilled) {
        const hold = lamp.y + lamp.half + game.radius + 8;
        const aligned = Math.abs(lamp.x - game.x) < lamp.gap - game.radius - 12;
        target = { x: Math.round(lamp.x), y: Math.round(game.y >= hold && !aligned ? hold : lamp.y - lamp.half - game.radius - 9) };
      }
      trace.push([game.tick + 1, target.x, target.y]);
    }
    lift.stepLift(game, target);
  }
  action(run, 'endLift', { id: receipt.id, trace, ticks: game.tick }, game.tick * lift.LIFT_TICK / 1000);
  run.lifts++;
  if (game.outcome === 'lifted') {
    run.liftWins++;
    mark(run, 'first:clean-lift');
    return [pearl];
  }
  return [];
}

function settleCrew(run) {
  const receipt = run.state.receipts.at(-1);
  const award = receipt.award;
  if (award?.status === 'offered') {
    run.patronShares++;
    const best = [...award.choices].sort((a, b) => offerFor(run.state.journal[b].appraisal) - offerFor(run.state.journal[a].appraisal))[0];
    const pearl = offerFor(run.state.journal[best].appraisal) > award.coins ? best : undefined;
    action(run, 'claimCrewAward', { id: receipt.id, pearl }, 2.8);
    mark(run, 'first:patron-share');
    return pearl ? [pearl] : [];
  }
  if (expanded && receipt.terms.role === 'harvest' && run.profile === 'crew' && run.risk && run.state.reputation >= 13) {
    const choice = receipt.results.find(({ id, grade }) => usefulGrades.has(grade)
      && rarity[PEARL_KINDS[run.state.journal[id].appraisal?.kind]?.rarity] >= 3
      && !Object.values(run.state.pearls).some((p) => available(p) && p.appraisal.kind === run.state.journal[id].appraisal.kind));
    if (choice) return playLift(run, receipt, choice.id);
  }
  return [];
}

function crew(run, contract) {
  const terms = CONTRACTS[contract];
  const fieldStart = run.clock;
  action(run, 'hire', { contract }, 4);
  run.distinctContracts.add(contract);
  run.lastContract = contract;
  mark(run, 'worked:' + contract);
  if (terms.role === 'scout') {
    while (run.state.activity?.remaining > 0
      && (!run.state.activity.endAt || run.clock * 1000 + 6500 < run.state.activity.endAt)) {
      if (!fits(run, 12)) break;
      action(run, 'search', { cell: bestCell(run.state, true) }, 2.8);
      const choice = bestCandidate(run);
      if (choice) {
        action(run, 'reportNest', { id: choice.id }, 2);
        run.reports++;
      }
    }
  } else {
    let worked = 0;
    const cap = run.profile === 'orders' ? 2 : run.profile === 'mixed' ? 3 : 5;
    while (run.state.activity?.candidate && worked < cap) {
      if (run.clock * 1000 + 5000 >= run.state.activity.endAt || !fits(run, harvestEstimate(run) + (run.risk ? 4 : 10))) break;
      const node = bestCandidate(run);
      if (!canHarvest(run.state, node)) break;
      doHarvest(run, node);
      worked++;
    }
  }
  if (run.state.activity) action(run, 'leave', {}, 5);
  const safeAt = run.clock;
  return { route: terms.route ?? contract, fieldStart, safeAt,
    ids: finishing(run.state) ? [] : settleCrew(run) };
}

// Only port actions on live inventory and the latest settlement can consult older records in this harness.
// Keep their links, and discard completed history after its outcomes have been recorded in the timeline.
function compactAtPort(state) {
  const latest = state.receipts.at(-1);
  const receipts = new Set([latest.id]);
  const finds = new Set((latest.results ?? []).map(({ id }) => id));
  for (const [id, pearl] of Object.entries(state.pearls)) {
    if (available(pearl)) {
      receipts.add(pearl.trip);
      finds.add(pearl.discovery);
    } else delete state.pearls[id];
  }
  state.receipts = state.receipts.filter(({ id }) => receipts.has(id));
  for (const id of Object.keys(state.journal)) if (!finds.has(id)) delete state.journal[id];
}

function snapshot(run, number, fieldStart, safeAt, route, kind) {
  const { state } = run;
  for (const [id, terms] of Object.entries(ROUTES)) if (terms.required && state.reputation >= terms.required) mark(run, 'route:' + id);
  for (const [id, terms] of Object.entries(CONTRACTS)) if (terms.required && state.reputation >= terms.required) mark(run, 'eligible:' + id);
  for (let slot = 2; slot <= state.capacity; slot++) mark(run, 'case:' + slot);
  for (let tier = 1; tier <= state.kitTier; tier++) mark(run, 'kit:' + tier);
  for (const [type, id] of gearChoices) if (ownsGear(state, type, id)) mark(run, 'gear:' + id);
  const carried = Object.values(state.pearls).filter(available);
  const ownedKinds = [...new Set(carried.map((pearl) => pearl.appraisal.kind))];
  const ownedValue = carried.reduce((total, pearl) => total + pearl.offer, 0);
  const bestOwned = Math.max(0, ...carried.map((pearl) => pearl.offer));
  return {
    number, time: Math.round(run.clock * 10) / 10, fieldStart: Math.round(fieldStart * 10) / 10, safeAt: Math.round(safeAt * 10) / 10,
    route, kind, benchTime: Math.round(run.benchTime * 10) / 10, new: run.newMilestones,
    bank: state.wallet, standing: state.reputation, debt: state.standingDebt ?? 0,
    case: state.capacity, kit: state.kitTier, scanner: state.gear.scanner, blade: state.gear.blade, stone: state.gear.stone,
    orders: run.orderCount, orderTypes: run.distinctOrders.size, archives: run.archives, routes: run.distinctRoutes.size,
    attempts: run.attempts, pristine: run.pristine, sound: run.sound, clouded: run.clouded, ruined: run.ruined,
    found: run.discovered.size, pristineKinds: run.pristineKinds.size, eclipse: run.discovered.has('eclipse'), aurora: run.discovered.has('aurora'),
    kept: ownedKinds.length, ownedValue, bestOwned, bestAppraisal: run.bestAppraisal, bestClarity: run.bestClarity,
    emptySolo: run.emptySolo, patronShares: run.patronShares, lifts: run.lifts, liftWins: run.liftWins, reports: run.reports,
  };
}

function career(index, previous, flight = 0) {
  const cohort = index % profiles.length;
  const seed = (11805 + Math.imul(Math.floor(index / profiles.length), 2654435761)) >>> 0;
  const profile = pilot && cohort === 4 ? profiles[flight % 5] : profiles[cohort];
  const sampleIndex = Math.floor(index / profiles.length);
  const baseline = ['learning', 'steady', 'expert'][sampleIndex % 3];
  const skill = practice && baseline === 'learning' && flight >= 10 ? 'steady' : baseline;
  const run = {
    cover: args.has('--protect-bulk') && cohort === 0,
    profile, skill, state: previous ?? createCareer(seed), random: (seed ^ 0x9e3779b9 ^ Math.imul(flight, 1597334677)) >>> 0, risk: sampleIndex % 2 === 0,
    clock: 0, benchTime: 0, finishedBench: 0, finishedBenchTime: 0,
    attempts: 0, pristine: 0, sound: 0, clouded: 0, ruined: 0, reports: 0, emptySolo: 0,
    orderCount: 0, archives: 0, lifts: 0, liftWins: 0, patronShares: 0, sameRoute: 0,
    bestClarity: 0, bestAppraisal: 0, orderPursuit: {},
    discovered: new Set(), pristineKinds: new Set(), distinctOrders: new Set(), distinctRoutes: new Set(),
    distinctContracts: new Set(), milestones: new Set(), trophies: new Set(),
  };
  const rows = [];
  if (sling) {
    const manifests = { bulk: 'cargo', orders: 'trade', collector: 'collection', crew: 'crew',
      mixed: ['cargo', 'trade', 'collection', 'crew'][sampleIndex % 4] };
    const manifest = manifests[profile];
    const load = pilot?.prepareFlight(run, action);
    action(run, 'startSlingback', { manifest, load, seed: pilot ? undefined : seed });
    action(run, 'landSlingback', { id: run.state.slingback.run.id });
  }
  for (let index = 0; index < horizon; index++) {
    run.clock += index ? 7 : 13;
    run.newMilestones = [];
    if (!fits(run, 21)) break;
    board(run);
    if (fits(run, 110) && windowLeft(run.state) >= (pilot ? 10 : 19)) gearPlan(run);
    if (pilot) run.rider = pilot.priority(run.state);
    const job = crewOption(run, index);
    const posting = job ? null : targetOrder(run);
    let route = job ? null : chooseRoute(run, posting);
    if (pilot && route) {
      pilot.considerSweep(run, route, action);
      if (run.state.slingback.run.readings?.[route]) route = chooseRoute(run, posting);
    }
    const estimate = CONTRACTS[job]?.role === 'scout' ? 20
      : harvestEstimate(run) + (route ? firstFieldDelay[route] * 2 + 11 : 14);
    if (!fits(run, estimate) || !job && !route) break;
    const result = job ? crew(run, job) : solo(run, route, posting);
    const safeAt = result.safeAt ?? run.clock;
    if (finishing(run.state)) break;
    payAtPort(run, result.ids);
    rows.push(snapshot(run, index + 1, result.fieldStart, safeAt, result.route, job ? CONTRACTS[job].role ?? 'harvest' : 'solo'));
    if (safeAt > workDeadline || run.state.slingback?.run?.lastCall) break;
    if (!sling && !args.has('--full-history')) compactAtPort(run.state);
  }
  if (sling) {
    if (!finishing(run.state)) action(run, 'boardPod');
    if (run.state.slingback.run?.ticket) {
      const cargo = payload.weigh(run.state);
      const priority = args.get('--pack') ?? (profile === 'collector' ? 'collection' : 'tools');
      const left = payload.suggestFreight(run.state, cargo, priority);
      action(run, 'trimPayload', { left });
      action(run, 'sealPod');
    }
    const entry = run.state.slingback.log.at(-1);
    action(run, 'dockSlingback', { id: entry.id });
    // Include both full pod sequences plus time to stage freight and sign off.
    run.clock += 12 + 11 + 7 + (entry.freight?.left.length ? 12 : 0);
    if (pilot) return { state: run.state, record: pilot.recordFlight(run, entry), skill };
    return { index, seed, profile, skill, seconds: Math.round(run.clock), entry };
  }
  return { index, seed, profile, skill, risk: run.risk, rows };
}

const indices = args.has('--indices') ? JSON.parse(await readFile(args.get('--indices'), 'utf8'))
  : Array.from({ length: count }, (_, index) => index);
if (!Array.isArray(indices) || new Set(indices).size !== indices.length
    || indices.some((index) => !Number.isInteger(index) || index < 0 || index >= count)) {
  throw new Error('Provide unique career indices within the declared count.');
}
const results = [];
for (const index of indices.filter((index) => index % shards === shard)) {
  if (pilot) {
    let state, skill;
    const rows = [];
    for (let flight = 0; flight < flights; flight++) {
      const result = career(index, state, flight);
      ({ state, skill } = result);
      rows.push(result.record);
    }
    results.push({ index, profile: profiles[index % profiles.length], skill, rows });
  } else results.push(career(index));
  if (results.length % 10 === 0) process.stderr.write((pilot ? 'freighter' : expanded ? 'crew preview' : 'main') + ' shard ' + shard + ': ' + results.length + '\n');
}
await writeFile(output, JSON.stringify({
  expanded, count, pack: args.get('--pack') ?? 'profile', cohortSize: indices.length, flights, protectedBulk: args.has('--protect-bulk'),
  horizon, shard, shards, sessionMinutes, boardingSeconds, pace, practice, careers: results,
}));
