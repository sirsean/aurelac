import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { applyCareer, createCareer } from '../src/career/model.js';
import { extractionUnits, remainingWindow } from '../src/career/slingback.js';
import { CAREER_KEY } from '../src/career/store.js';
import { harvestWithGestures } from './fixtures/career-harvest.mjs';

const url = process.env.AURELAC_TEST_URL ?? 'http://127.0.0.1:3000';
const browser = await chromium.launch({
  executablePath: process.env.AURELAC_CHROMIUM ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const heading = (name) => page.getByRole('heading', { name, exact: true });
const press = (name) => page.getByRole('button', { name, exact: true }).tap();
const snapshot = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
const lights = (tone) => page.locator(`#slingback-gauge [data-light="${tone}"]`);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const flight = page.locator('.pod-flight');
const moonSize = () => flight.evaluate((element) => Number(element.style.getPropertyValue('--moon-size')));
const cabin = (direction) => page.getByText(direction, { exact: true });

try {
  await mkdir('playtest-results/slingback', { recursive: true });
  const parked = createCareer(57);
  parked.wallet = 73;
  await page.addInitScript(({ key, snapshot }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(snapshot));
    const makeOscillator = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const oscillator = makeOscillator.call(this);
      const start = oscillator.start.bind(oscillator);
      oscillator.start = (...args) => {
        if (this.state === 'running') window.cabinHeard = (window.cabinHeard ?? 0) + 1;
        start(...args);
      };
      return oscillator;
    };
  }, { key: CAREER_KEY, snapshot: parked });
  for (const path of ['?bench=legacy', '?bench=career', '?view=field', '?view=port', '?view=dealer']) {
    await page.goto(new URL(path, url).href);
    await heading('Central–BG Line').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('view'), 'freighter');
    assert.equal(await page.locator('.workbench').isVisible(), false);
  }
  await heading('Central–BG Line').waitFor();
  assert.equal(await page.getByRole('button', { name: /open career/i }).count(), 0);
  await page.locator('.freighter-art img').evaluate((img) => img.decode());
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.screenshot({ path: 'playtest-results/slingback/freighter-phone.png', fullPage: true });
  await press('Flight log');
  await heading('No manifests filed').waitFor();
  await press('Freighter');

  await press('Sign Independent cargo and detach');
  await heading('Drop to the Green').waitFor();
  assert.ok((await snapshot()).slingback.run.inbound);
  await page.goto(new URL('?view=field&bench=career', url).href);
  await heading('Drop to the Green').waitFor();
  const dropStart = Date.now();
  assert.equal(await page.getByRole('button', { name: 'Open the hatch' }).count(), 0);
  if (await page.getByRole('button', { name: 'Enable cabin audio' }).isVisible()) await press('Enable cabin audio');
  const farMoon = await moonSize();
  await cabin('Coming through the upper air. Hold the straps.').waitFor();
  assert.ok(await moonSize() > farMoon * 1.8);
  await page.waitForFunction(() => window.cabinHeard >= 1);
  await page.screenshot({ path: 'playtest-results/slingback/drop-phone.png', fullPage: true });
  await cabin('Down on the Green.').waitFor();
  assert.equal(await flight.evaluate((element) => element.style.getPropertyValue('--ground-opacity')), '1');
  await page.screenshot({ path: 'playtest-results/slingback/touchdown-phone.png', fullPage: true });
  await heading('Prospecting port').waitFor();
  assert.ok(Date.now() - dropStart >= 11500);
  assert.equal(await lights('green').count(), 12);
  let state = await snapshot();
  assert.equal(state.wallet, 0);
  assert.equal(remainingWindow(state), 200);
  await page.reload();
  await heading('Prospecting port').waitFor();
  assert.equal(remainingWindow(await snapshot()), 200);

  await page.getByRole('button', { name: /^Solo / }).tap();
  await press('Depart');
  await page.getByRole('button', { name: /^Scan A1,/ }).tap();
  assert.equal(remainingWindow(await snapshot()), 195);
  await press('Harvest');
  await heading('Harvest bench').waitFor();
  assert.ok((await snapshot()).activity.working);
  await page.reload();
  await heading('Harvest bench').waitFor();
  assert.equal(await lights('green').count(), 12);

  // Stage a clean, fully worked specimen on its already-paid final pull.
  state = await snapshot();
  const { encounter } = state.activity.working;
  state.slingback.run.costs.harvest += remainingWindow(state) - 64;
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [CAREER_KEY, state]);
  await page.reload();
  await heading('Harvest bench').waitFor();
  for (const phase of ['yellow', 'orange', 'red']) assert.ok(await lights(phase).count());
  state.slingback.run.costs.harvest += remainingWindow(state);
  assert.equal(state.slingback.run.costs.harvest >= extractionUnits(encounter), true);
  const prepared = harvestWithGestures(state, { depth: 3 });
  state.activity.working.bench = prepared.bench;
  prepared.bench.harvest.stage = 'pearl';
  prepared.bench.harvest.appraisal = null;
  prepared.bench.harvest.placement = 'seated';
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [CAREER_KEY, state]);
  await page.reload();
  await heading('Harvest bench').waitFor();
  assert.equal(await lights('red').count(), 12);
  await press('Close case');
  await heading('Slingback').waitFor();
  const liftStart = Date.now();
  const nearMoon = await moonSize();
  assert.equal(await lights('red').count(), 12);
  assert.equal(new URL(page.url()).searchParams.get('view'), 'ascent');
  assert.equal(await page.locator('.workbench').isVisible(), false);
  assert.equal(await page.getByRole('button', { name: 'Enable cabin audio' }).isVisible(), false);
  await cabin('Climbing out of the Green. Keep those straps on.').waitFor();
  assert.ok(await moonSize() < nearMoon);
  assert.ok(await page.evaluate(() => window.cabinHeard >= 2), 'The engine and ignition should play on the final-case return');
  await cabin('Clear of the air. Central has us in the latch queue.').waitFor();
  assert.ok(await moonSize() < nearMoon / 2);
  await page.screenshot({ path: 'playtest-results/slingback/ascent-phone.png', fullPage: true });
  await heading('Manifest filed').waitFor();
  assert.ok(Date.now() - liftStart >= 10500);
  assert.equal(await page.locator('#slingback-gauge').isVisible(), false);
  state = await snapshot();
  assert.equal(state.wallet, 73);
  assert.equal(state.slingback.log.length, 1);
  assert.equal(state.slingback.log[0].reason, 'window');
  assert.equal(state.slingback.log[0].attempts, 1);
  assert.ok(state.slingback.log[0].aboardValue > 0);
  await page.screenshot({ path: 'playtest-results/slingback/recap-phone.png', fullPage: true });
  await page.reload();
  await heading('Manifest filed').waitFor();
  await press('Flight log');
  assert.equal(await page.locator('.flight-rank').count(), 1);
  await page.locator('.flight-rank').first().tap();
  await heading('Manifest filed').waitFor();

  await press('Sign another manifest');
  await press('Sign Hired hands and detach');
  await heading('Drop to the Green').waitFor();
  await heading('Prospecting port').waitFor();
  await press('Board the pod early');
  await page.locator('dialog[open] [value="confirm"]').tap();
  await heading('Slingback').waitFor();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(new URL('?bench=practice&view=port', url).href);
  await heading('Slingback').waitFor();
  assert.equal(await page.locator('.workbench').isVisible(), false);
  assert.equal(await flight.evaluate((element) => element.style.getPropertyValue('--shake-roll')), '0deg');
  await heading('Manifest filed').waitFor();
  await press('Flight log');
  assert.equal(await page.locator('.flight-rank').count(), 2);
  assert.match(await page.locator('.flight-rank').first().textContent(), /Independent cargo/);
  assert.deepEqual(errors, []);
  console.log('Slingback touch playtest passed: protected stage links, full cockpit flights, audio, debit, final case, recap, archived save, and ranked log.');
} finally {
  await browser.close();
}
