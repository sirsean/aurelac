import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { BOARD, layoutFor, between, point } from '../src/geometry.js';
import { CASE_CENTER, PEARL_CENTER, blisterFold, blisterPose, pearlIsClean } from '../src/harvest.js';
import { applyCareer, emptyStock } from '../src/career/model.js';
import { eligibleForOrder, orderTotal } from '../src/career/economy.js';
import { CAREER_KEY } from '../src/career/store.js';
import { peelHandle, peelFront } from '../src/specimen.js';
import { harvestWithGestures, lastContact } from './fixtures/career-harvest.mjs';
import { landedSlingback } from './fixtures/landed-slingback.mjs';
import { observeRecordedAudio } from './fixtures/recorded-audio.mjs';

const url = process.env.AURELAC_TEST_URL ?? 'http://127.0.0.1:3000';
const browser = await chromium.launch({
  executablePath: process.env.AURELAC_CHROMIUM ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
});
const page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
const audio = await observeRecordedAudio(page);
const cdp = await page.context().newCDPSession(page);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));

const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const tap = (name) => button(name).tap();
const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
const working = async () => (await saved()).activity.working.bench;
const screenshot = (name) => page.screenshot({ path: `playtest-results/career-${name}.png` });
const status = (text, timeout = 2500) =>
  page.waitForFunction((needle) => document.querySelector('#feedback').textContent.includes(needle), text, { timeout });

async function touch(path, dwell = 0) {
  const frame = await page.locator('#specimen').boundingBox();
  const points = path.map(({ x, y }) => ({ x: frame.x + x * frame.width / BOARD.width, y: frame.y + y * frame.height / BOARD.height }));
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]] });
    for (const point of points.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
    if (dwell) await page.waitForTimeout(dwell);
  } finally {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}

async function tool(name) {
  if (await button(name).getAttribute('aria-pressed') !== 'true') await tap(name);
}

async function harvestOne({ crew = false, salvage = false } = {}) {
  const start = Date.now();
  await page.getByRole('heading', { name: 'Harvest bench', exact: true }).waitFor();
  const { specimen, id } = await working();
  const { seam, anchors } = layoutFor(specimen);
  await tool('Blade');
  await touch(seam.slice(1, -1).filter((_, index) => index % 2 === 0));
  await status('Pink tissue is exposed');
  // A dry contact on the tray spends nothing and the committed cut survives reload.
  const before = (await saved()).activity.packed?.diffuser.basic;
  await tool('Diffuser');
  await touch([point(18, 27)]);
  if (!crew) assert.equal((await saved()).activity.packed.diffuser.basic, before);
  await page.reload();
  await status('Harvest resumed');
  assert.equal((await working()).id, id);

  while ((await working()).harvest.stage === 'membrane') {
    const node = (await working()).specimen;
    const index = peelFront(node);
    const anchor = anchors[index];
    if (!salvage || index === 0) {
      await tool('Diffuser');
      const first = Math.round(anchor.seamT * 64);
      const last = Math.round(anchors[anchor.end - 1].seamT * 64);
      const sweep = seam.slice(last - 4, first + 5).reverse();
      await touch([...sweep, ...sweep.slice(0, -1).reverse()]);
    }
    const { specimen: dressed } = await working();
    const handle = peelHandle(dressed);
    await tool('Grip');
    await touch(Array.from({ length: 19 }, (_, count) => point(
      handle.x + anchor.direction.x * count * 3.5, handle.y + anchor.direction.y * count * 3.5,
    )), 160);
    const advanced = await working();
    assert.notEqual(peelFront(advanced.specimen), index, await page.locator('#feedback').textContent());
  }

  const { blisters } = (await working()).harvest;
  assert.ok(blisters.length >= 4 && blisters.length <= 7);
  await screenshot(crew ? 'crew-blisters' : 'solo-blisters');
  for (const blister of blisters) {
    await tool('Blade');
    const clock = () => page.evaluate(() => performance.now());
    const pose = blisterPose(blister, await clock());
    if (pose.slackLeft < 480) await page.waitForTimeout(pose.next + 25);
    await touch(Array.from({ length: 12 }, (_, index) => blisterFold(blister, index / 11)));
    await status('fold is free');
    await tool('Grip');
    const outside = lastContact((await working()).harvest, blister.center);
    await touch(Array.from({ length: 9 }, (_, index) => between(blister.center, outside, index / 8)));
  }

  await status('root pearl is exposed');
  await tool('Fazer');
  const scale = (await working()).harvest.pearl.scale;
  for (const y of (salvage ? [-9] : [-9, 13])) {
    await tool('Fazer');
    await touch([point(PEARL_CENTER.x, PEARL_CENTER.y + y * scale)], 1620);
    if (crew && salvage) {
      const used = (await saved()).activity.used.fazer.standard;
      await tool('Roll');
      await touch([PEARL_CENTER, point(PEARL_CENTER.x + 23, PEARL_CENTER.y)]);
      assert.equal((await saved()).activity.used.fazer.standard, used);
    }
    const wipe = page.getByRole('button', { name: 'Wipe', exact: true });
    if (!await wipe.isVisible()) break;
    await tool('Wipe');
    for (const y of [-22, -11, 0, 10, 21, 27]) {
      const left = point(PEARL_CENTER.x - 23 * scale, PEARL_CENTER.y + y * scale);
      const right = point(PEARL_CENTER.x + 23 * scale, left.y);
      await touch([left, right, left, right, left]);
    }
  }
  await tool('Case');
  await touch(Array.from({ length: 12 }, (_, index) => between(PEARL_CENTER, CASE_CENTER, index / 11)));
  await status('sits flat');
  await tap('Work light');
  const clean = pearlIsClean((await working()).harvest);
  const close = await button('Close case').boundingBox();
  assert.ok(close.y + close.height <= page.viewportSize().height);
  await tap('Close case');
  await audio.heard('tool-pick', 'spray', 'blister-out', 'fazer', 'pearl-seat', 'work-light', 'case');
  if (clean) await audio.heard('pearl-ready');
  else assert.ok(!(await audio.played()).includes('pearl-ready'));
  const outcome = await page.locator('#appraisal [data-appraisal="outcome"]').textContent();
  await screenshot(crew ? 'crew-appraisal' : 'solo-appraisal');
  await tap('Continue');
  await page.locator('#career-screen:visible').waitFor();
  return { id, outcome, seconds: (Date.now() - start) / 1000 };
}

async function checkMatureCareer() {
  const step = (save, type, fields = {}) => applyCareer(save, { type, ...fields }, 0);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    let state = landedSlingback(11805);
    // Resume a six-pearl outing signed before short Slingbacks.
    delete state.slingback.run.budget;
    state.wallet = 500;
    state.soloTrips = 1;
    for (let capacity = 2; capacity <= 6; capacity++) state = step(state, 'buyCase', { capacity });
    const packed = emptyStock();
    for (const chemical of Object.keys(packed)) {
      state = step(state, 'buyDose', { chemical, grade: 'standard' });
      packed[chemical].basic = 2;
      packed[chemical].standard = 1;
    }
    state = step(step(state, 'openOrder'), 'depart', { route: 'flats', packing: packed });
    while (state.activity.remaining && state.activity.cargo.length < 6) {
      state = step(state, 'search');
      if (!state.activity.candidate) continue;
      state = step(state, 'take', { id: state.activity.candidate.id });
      const grades = state.activity.working.encounter.presentation === 'tight'
        ? ['standard', 'basic'] : ['basic', 'standard'];
      state = harvestWithGestures(state, { diffuser: grades, fazer: grades, depth: 3 }).state;
    }
    state = step(state, 'leave');
    assert.equal(state.receipts.at(-1).finds.length, 6);
    const matches = Object.values(state.pearls).filter((pearl) => eligibleForOrder(pearl, state.orders[0]));
    assert.ok(matches.length >= 2);
    const pair = matches.slice(0, 2);
    state = step(state, 'keep', { id: pair[0].id });
    const keptOutsideOrder = Object.values(state.pearls).find((pearl) => !pair.some(({ id }) => id === pearl.id));
    state = step(state, 'keep', { id: keptOutsideOrder.id });
    const { base, bonus } = orderTotal(pair, state.orders[0]);
    const mature = await context.newPage();
    await context.addInitScript(({ key, snapshot }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(snapshot));
    }, { key: CAREER_KEY, snapshot: state });
    await mature.goto(new URL('?view=dealer', url).href);
    for (const { id } of pair) await mature.locator(`[data-order="${state.orders[0].id}"] [data-order-item="${id}"]`).check();
    await mature.getByRole('button', { name: `Fulfill for ${base + bonus} coins` }).tap();
    await mature.reload();
    const final = await mature.evaluate((key) => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
    assert.equal(final.wallet, state.wallet + base + bonus);
    assert.equal(final.pearls[pair[0].id].status, 'commission');
    assert.equal(final.pearls[keptOutsideOrder.id].status, 'kept');
    assert.equal(final.journal[pair[0].id].disposition, 'commission');
    console.log(`Mature fixture: six actual gesture-model pearls packed, selected commission paid ${base + bonus} coins through the touch UI, unselected favorite retained.`);
    await mature.getByRole('button', { name: 'Port', exact: true }).tap();
    await mature.getByRole('button', { name: /^Outfitter / }).tap();
    const comparison = mature.locator('.grade-samples figure').filter({ hasText: 'Standard' });
    assert.match(await comparison.textContent(), /\+65% spread/);
    assert.match(await comparison.textContent(), /\+40% reach/);
    await mature.getByRole('button', { name: 'Fit 8-dose kit · 12 coins', exact: true }).tap();
    const diffuserStock = mature.getByRole('heading', { name: 'Diffuser', exact: true }).locator('..');
    for (let count = 0; count < 2; count++) {
      await diffuserStock.getByRole('button', { name: 'Buy · 2 coins', exact: true }).tap();
    }
    await mature.reload();
    const upgraded = await mature.evaluate((key) => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
    assert.equal(upgraded.wallet, final.wallet - 16);
    assert.equal(upgraded.kitTier, 1);
    await mature.getByRole('button', { name: 'Port', exact: true }).tap();
    await mature.getByRole('button', { name: /^Solo / }).tap();
    assert.equal(await mature.getByLabel('Basic Diffuser packed', { exact: true }).textContent(), '6');
    const addDose = mature.getByRole('button', { name: 'Pack Standard Diffuser dose', exact: true });
    await addDose.tap();
    await addDose.tap();
    assert.ok(await addDose.isDisabled());
    await mature.getByRole('button', { name: 'Depart', exact: true }).tap();
    const departed = await mature.evaluate((key) => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
    assert.deepEqual(departed.activity.outbound.diffuser, { basic: 6, standard: 2, premium: 0 });
    console.log('Touch Outfitter: bought and reloaded the upgraded kit, then departed with eight diffuser doses.');
  } finally {
    await context.close();
  }
}

async function checkStorageFailure() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const owner = await context.newPage();
    const snapshot = landedSlingback(33);
    snapshot.wallet = 8;
    await context.addInitScript(({ key, snapshot }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(snapshot));
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === key && window.fixtureFailSave) throw new DOMException('Fixture', 'QuotaExceededError');
        return write.call(this, name, value);
      };
    }, { key: CAREER_KEY, snapshot });
    await owner.goto(new URL('?view=port', url).href);
    await owner.getByRole('heading', { name: 'Prospecting port' }).waitFor();
    const viewer = await context.newPage();
    await viewer.goto(new URL('?view=outfitter', url).href);
    await viewer.getByText('This career is open in another tab.', { exact: false }).waitFor();
    const dose = viewer.getByRole('heading', { name: 'Diffuser', exact: true }).locator('..')
      .getByRole('button', { name: 'Buy · 2 coins', exact: true });
    assert.ok(await dose.isDisabled());
    await owner.close();
    await viewer.getByRole('button', { name: 'Retry save' }).click();
    await dose.waitFor();
    await viewer.evaluate(() => { window.fixtureFailSave = true; });
    await dose.click();
    await viewer.getByText('The last change could not be saved.', { exact: false }).first().waitFor();
    const snapshotAt = () => viewer.evaluate((key) => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
    assert.equal((await snapshotAt()).wallet, 8);
    assert.equal((await snapshotAt()).locker.diffuser.standard, 0);
    await viewer.evaluate(() => { window.fixtureFailSave = false; });
    await viewer.getByRole('button', { name: 'Retry save' }).click();
    await viewer.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).wallet === 6, CAREER_KEY);
    assert.equal((await snapshotAt()).locker.diffuser.standard, 1);
    console.log('Career save retries one atomic purchase after storage returns. The second tab is read-only until the writer exits.');
  } finally {
    await context.close();
  }
}

async function checkTripReview() {
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  const step = (save, type, fields = {}) => applyCareer(save, { type, ...fields }, 0);
  try {
    const start = landedSlingback(6);
    start.wallet = 35;
    start.capacity = 2;
    start.soloTrips = 1;
    start.locker.diffuser.standard = 1;
    const pinned = step(start, 'pin', { goal: 'case' });
    function harvestFirst(packing) {
      const found = step(step(pinned, 'depart', { route: 'flats', packing }), 'search');
      assert.equal(found.activity.candidate.layoutSeed, 2559894020);
      return harvestWithGestures(step(found, 'take', { id: found.activity.candidate.id }), { depth: 3 });
    }
    const original = harvestFirst({ diffuser: { basic: 2 }, fazer: { basic: 2 } });
    assert.equal(original.appraisal.clarity, 88);
    const returned = step(original.state, 'leave');
    const receipt = returned.receipts.at(-1);
    const [find] = receipt.finds;
    assert.deepEqual(returned.journal[find].supplyShortages, ['diffuser']);

    const review = await context.newPage();
    const press = (name) => review.getByRole('button', { name, exact: true }).tap();
    const snapshot = () => review.evaluate((key) => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
    await review.addInitScript(({ key, save }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
    }, { key: CAREER_KEY, save: returned });
    await review.goto(new URL('?view=receipt', url).href);
    const notes = review.getByRole('region', { name: 'Last trip notes' });
    assert.match(await notes.textContent(), /Dry ground[\s\S]*88 clarity[\s\S]*No Diffuser left at the deep-set whorl/);
    assert.doesNotMatch(await notes.textContent(), /No Fazer left/);
    await review.screenshot({ path: 'playtest-results/career-trip-review.png' });
    await press('Inspect specimen');
    assert.equal(new URL(review.url()).searchParams.get('find'), find);
    await review.getByRole('heading', { name: 'Deep-set whorl', exact: true }).waitFor();
    await press('Receipt');
    await press('Review dealer offers');
    await press(`Sell for ${returned.pearls[find].offer} coins`);
    await review.getByRole('heading', { name: 'A matched flats pair' }).locator('..')
      .getByRole('button', { name: 'Pin order', exact: true }).tap();
    await press('Trip receipt');
    const goal = review.locator('.pinned-goal');
    const funded = Math.min(40, returned.wallet + returned.pearls[find].offer);
    assert.match(await goal.textContent(), new RegExp(`Save for a 3-slot case\\s*${funded} / 40`));
    assert.doesNotMatch(await goal.textContent(), /matched flats pair/i);

    await press('Review repeat loadout');
    await review.reload();
    await review.getByRole('heading', { name: 'Solo expedition', exact: true }).waitFor();
    const chartFits = await review.locator('.field-chart').evaluate((chart) => {
      const frame = chart.getBoundingClientRect();
      const sites = [...chart.querySelectorAll('.chart-site')].map((site) => site.getBoundingClientRect());
      return sites.every((site, i) => site.left >= frame.left && site.right <= frame.right && site.top >= frame.top
        && site.bottom <= frame.bottom && sites.slice(0, i).every((other) =>
          site.right <= other.left || site.left >= other.right || site.bottom <= other.top || site.top >= other.bottom));
    });
    assert.ok(chartFits, 'The 320px chart must keep all the destinations visible and tappable');
    assert.equal(await review.getByLabel('Basic Diffuser packed', { exact: true }).textContent(), '2');
    assert.match(await notes.textContent(), /Pack one extra dose of Diffuser/);
    await press('Outfitter');
    await press('Back to packing');
    await press('Pack Standard Diffuser dose');
    await review.screenshot({ path: 'playtest-results/career-repeat-packing.png' });
    assert.equal(await review.evaluate(() => document.documentElement.scrollWidth), 320);
    await press('Depart');
    const next = await snapshot();
    assert.equal(next.activity.route, 'flats');
    assert.deepEqual(next.activity.outbound.diffuser, { basic: 2, standard: 1, premium: 0 });
    const matched = harvestFirst(next.activity.outbound);
    assert.equal(matched.appraisal.clarity, 92);
    assert.equal(matched.appraisal.outcome, 'Pristine');
    assert.equal(matched.state.journal[find].supplyShortages, undefined);
    console.log('Dry Flats touch review: the recorded shortage prompted one extra Diffuser dose. The matched seed improved from 88 clarity to pristine at 92.');
  } finally {
    await context.close();
  }
}

async function checkShortTetherArt() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    let state = landedSlingback(0);
    state.wallet = 12;
    state = applyCareer(state, { type: 'depart', route: 'flats' }, 0);
    state = applyCareer(state, { type: 'search', cell: 1 }, 0);
    assert.equal(state.activity.candidate.presentation, 'buried');
    await context.addInitScript(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)), { key: CAREER_KEY, state });
    const field = await context.newPage();
    await field.goto(`${url}/?view=field`);
    await field.getByRole('heading', { name: 'Short tether', exact: true }).waitFor();
    const plate = field.locator('.encounter-plate');
    await plate.locator('.encounter-ground').evaluate((image) => image.decode());
    const edge = await plate.getByAltText('Short tether').evaluate(async (image) => {
      await image.decode();
      return getComputedStyle(image).clipPath;
    });
    assert.match(edge, /^polygon\(/, 'The husk should end at the ground line');
    assert.equal(await plate.locator('.buried-bank').count(), 0);
    await plate.screenshot({ path: 'playtest-results/career-short-tether.png' });
  } finally {
    await context.close();
  }
}

try {
  await mkdir('playtest-results', { recursive: true });
  await checkShortTetherArt();
  await page.addInitScript(({ key, snapshot }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(snapshot));
  }, { key: CAREER_KEY, snapshot: landedSlingback(11805) });
  await page.goto(new URL('?view=port', url).href);
  await page.getByRole('heading', { name: 'Prospecting port' }).waitFor();
  await screenshot('port');
  await tap(/^Solo /);
  await page.getByRole('heading', { name: 'Solo expedition', exact: true }).dblclick();
  assert.equal(await page.evaluate(() => window.getSelection().toString()), '', 'Text near controls should not be selectable');
  await page.keyboard.press('ControlOrMeta+a');
  assert.equal(await page.evaluate(() => window.getSelection().toString()), '', 'Select All should not select game text');
  assert.equal((await saved()).wallet, 0);
  await screenshot('loadout');
  await tap('Depart');
  await audio.ready('scan-hit');
  await page.getByRole('button', { name: /^Scan A1,/ }).tap();
  await audio.heard('scan-hit');
  await page.locator('.encounter-node img').evaluate((image) => image.decode());
  await screenshot('encounter');
  const encounter = (await saved()).activity.candidate;
  await page.reload();
  assert.deepEqual((await saved()).activity.candidate, encounter);
  await tap('Harvest');
  const solo = await harvestOne();
  assert.equal((await saved()).activity.cargo.length, 1);
  await tap('Return to port');
  await audio.heard('ledger-stamp');
  await tap('Review dealer offers');
  await page.reload();
  await page.getByRole('heading', { name: 'Dealer', exact: true }).waitFor();
  await screenshot('dealer');
  const first = (await saved()).pearls[solo.id];
  assert.ok(first.offer >= 18, `First browser offer ${first.offer} from ${solo.outcome}`);
  await tap('Keep in collection');
  await tap('Sell for ' + first.offer + ' coins');
  await audio.heard('pearl-stow', 'sale');
  await page.reload();
  assert.equal((await saved()).wallet, first.offer);
  await tap('Port');
  await tap(/^Outfitter /);
  await tap('Fit 2 slots');
  await audio.heard('gear-fit');
  const after = await saved();
  assert.equal(after.capacity, 2);
  assert.equal(after.wallet, first.offer - 18);
  assert.equal(after.journal[solo.id].disposition, 'sold');
  console.log(`Touch solo seed 11805: ${solo.outcome}, ${first.offer} coins, ${solo.seconds.toFixed(1)} s, case 2 bought, balance ${after.wallet}.`);
  if (process.env.AURELAC_FIRST_TRIP !== '1') {
    await tap('Port');
    await tap(/^Contracts /);
    await page.locator('[data-act=hire][data-value=survey]').tap();
    await tap('Take node');
    const crew = await harvestOne({ crew: true, salvage: true });
    await tap('End shift');
    const state = await saved();
    assert.equal(state.pearls[crew.id], undefined);
    assert.equal(state.receipts.at(-1).totals.accepted, 1);
    assert.equal(state.wallet, after.wallet + state.receipts.at(-1).totals.pay);
    await screenshot('crew-receipt');
    console.log(`Touch Root Line Crew: ${crew.outcome}, ${state.receipts.at(-1).totals.pay} coins, ${crew.seconds.toFixed(1)} s, no personal pearl.`);
    await tap('Inspect specimen');
    assert.equal(new URL(page.url()).searchParams.get('find'), crew.id);
    await tap('Receipt');
    await tap('Inspect specimen');
    await tap('Practice this specimen');
    await page.getByRole('heading', { name: 'Harvest bench', exact: true }).waitFor();
    assert.equal((await saved()).wallet, state.wallet);
    assert.deepEqual((await saved()).pearls, state.pearls);
    await checkMatureCareer();
    await checkTripReview();
  }
  await checkStorageFailure();
  assert.deepEqual(errors, []);
  console.log(`Career browser passed in Chromium ${browser.version()} at 375 × 812 with CDP touch.`);
} finally {
  await browser.close();
}
