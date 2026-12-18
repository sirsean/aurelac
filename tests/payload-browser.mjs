import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { applyGameAction, createCareer } from '../src/career/model.js';
import { CAREER_KEY } from '../src/career/store.js';
import { emptyHold } from '../src/career/freight.js';
import { weigh, quote } from '../src/career/payload.js';
import { remainingWindow } from '../src/career/slingback.js';
import { harvestWithGestures } from './fixtures/career-harvest.mjs';

const url = process.env.AURELAC_TEST_URL ?? 'http://127.0.0.1:3000';
const browser = await chromium.launch({
  executablePath: process.env.AURELAC_CHROMIUM ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const act = (state, type, fields) => applyGameAction(state, { type, ...fields }, 1000);
const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
const tap = (name) => page.getByRole('button', { name, exact: true }).tap();
const heading = (name) => page.getByRole('heading', { name, exact: true }).waitFor();
const launch = page.locator('[data-act="seal-pod"]');
const confirm = page.locator('#career-confirm [value="confirm"]');
async function load(state, path) {
  await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)), [CAREER_KEY, state]);
  await page.goto(new URL(path, url).href);
}
async function capture(name, width) {
  await page.setViewportSize({ width, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `playtest-results/payload/${name}-${width}.png`, fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
}

// Stage the last paid pull on the bench with actual earlier harvest records.
function fixture() {
  const gear = ['case/4', 'kit/2', 'watch/wire'];
  const home = { ...createCareer(57), slingback: { serial: 0, log: [], hold: {
    ...emptyHold(), refit: 4, gear, life: { 'watch/wire': 1 }, coins: 75,
  } } };
  const inbound = act(home, 'startSlingback', { manifest: 'cargo', load: { coins: 25, gear }, seed: 57 });
  let port = act(inbound, 'landSlingback', { id: 1 });
  const pull = (state) => {
    const field = act(state, 'depart', { route: 'local' });
    const scan = act(field, 'search', { cell: 0 });
    return act(scan, 'take', { id: scan.activity.candidate.id });
  };
  port = act(harvestWithGestures(pull(port), { depth: 3 }).state, 'leave');
  const original = Object.values(port.pearls)[0];
  for (const [i, kind] of ['midnight', 'violet', 'blood', 'aurora'].entries()) {
    const id = 'sample' + i;
    port.pearls[id] = { ...original, id, status: 'kept', offer: 40 + 20 * i, appraisal: { ...original.appraisal, kind } };
  }
  const final = act(port, 'depart', { route: 'local' });
  let scan = final;
  for (const cell of [1, 2, 3, 4]) {
    scan = act(scan, 'search', { cell });
    if (scan.activity.candidate) break;
  }
  const bench = act(scan, 'take', { id: scan.activity.candidate.id });
  bench.slingback.run.costs.harvest += remainingWindow(bench);
  const prepared = harvestWithGestures(bench, { depth: 3 });
  bench.activity.working.bench = prepared.bench;
  Object.assign(prepared.bench.harvest, { stage: 'pearl', appraisal: null, placement: 'seated' });
  return { home, bench, port };
}

try {
  await mkdir('playtest-results/payload', { recursive: true });
  await page.goto(url);
  const { home, bench, port } = fixture();
  await load(home, '?view=locker');
  await page.locator('[data-rack=watch]').selectOption('watch/wire');
  assert.match(await page.locator('.rack-row .hazard-text').textContent(), /Last drop/);
  await capture('condition', 320);
  await load(port, '?view=port');
  await heading('Prospecting port');
  await capture('port', 390);
  await tap('Board the pod early');
  await confirm.tap();
  await heading('Weigh station');
  assert.equal((await saved()).slingback.run.ticket.reason, 'early');
  await load(bench, '?bench=career');
  await heading('Harvest bench');
  await tap('Close case');
  await heading('Weigh station');
  assert.equal((await saved()).slingback.run.ticket.reason, 'window');
  assert.equal(await launch.isDisabled(), true);
  for (const width of [320, 390, 1180]) await capture('over', width);
  await page.setViewportSize({ width: 390, height: 844 });
  await tap('Tools first');
  assert.equal(await launch.isDisabled(), false);
  const selected = (await saved()).slingback.run.ticket.left;
  assert.ok(selected.some((id) => id.startsWith('pearl/')));
  await page.goto(new URL('?view=dealer&bench=practice', url).href);
  await heading('Weigh station');
  assert.deepEqual((await saved()).slingback.run.ticket.left, selected);
  await tap('Reset');
  await page.locator('[data-value="tool/case/4"]').tap();
  assert.deepEqual((await saved()).slingback.run.ticket.left, ['tool/case/4']);
  await page.locator('[data-value="tool/case/4"]').tap();
  assert.equal((await saved()).slingback.run.ticket.left.length, 0);
  await tap('Specimens first');
  await capture('ready', 390);
  const packed = await saved();
  const expected = quote(packed, weigh(packed), 'window');
  assert.ok(expected.entry.freight.left.some((item) => item.key));
  await launch.tap();
  await page.locator('#career-confirm [value="cancel"]').tap();
  assert.equal((await saved()).slingback.log.length, 0);
  await launch.tap();
  await confirm.tap();
  await heading('Slingback');
  await heading('Manifest filed');
  const final = await saved();
  assert.equal(final.slingback.log.length, 1);
  assert.deepEqual(final.slingback.hold, expected.hold);
  assert.deepEqual(final.slingback.log[0].freight.broken, ['watch/wire']);
  await capture('receipt', 390);

  // Unused specimen capacity must never serve as an extra tool mount.
  const reserved = structuredClone(port);
  reserved.slingback.run.manifest = 'collection';
  reserved.gear.drives = ['sled', 'mule', 'skiff'];
  await load(act(reserved, 'boardPod'), '?view=port');
  await heading('Weigh station');
  assert.equal(await launch.isDisabled(), true);
  assert.match(await page.locator('.scale-panel').textContent(), /Shed at least 4 kg of tools/);
  assert.match(await page.locator('.weigh-dock').textContent(), /Bonus met/);
  await capture('reserved', 320);
  await tap('Specimens first');
  assert.equal(await launch.isDisabled(), false);
  await page.locator('[data-value="pearl/sample0"]').tap();
  await page.locator('[data-value="pearl/sample1"]').tap();
  assert.match(await page.locator('.weigh-dock').textContent(), /No bonus/);
  assert.match(await page.locator('.ticket-terms').textContent(), /3 \/ 3 kinds aboard/);
  assert.deepEqual(errors, []);
  console.log('Mobile ticket passed from early boarding and the final case, with saved cargo, cancellation and a single settlement.');
} finally {
  await browser.close();
}
