import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { applyGameAction, createCareer } from '../src/career/model.js';
import { CAREER_KEY } from '../src/career/store.js';
import { CATALOG, emptyHold, REFITS } from '../src/career/freight.js';
import { harvestWithGestures } from './fixtures/career-harvest.mjs';

const url = process.env.AURELAC_TEST_URL ?? 'http://127.0.0.1:3000';
const browser = await chromium.launch({
  executablePath: process.env.AURELAC_CHROMIUM ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const errors = [];
const act = (state, type, fields) => applyGameAction(state, { type, ...fields });
const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
const tap = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).tap();
const choose = (kind, item) => page.locator(`select[data-rack="${kind}"]`).selectOption(kind + '/' + item);
const heading = (name) => page.getByRole('heading', { name, exact: true }).waitFor();
page.on('pageerror', (error) => errors.push(error.message));
async function capture(name, width) {
  await page.setViewportSize({ width, height: 850 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `playtest-results/freight/${name}-${width}.png`, fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
}
async function load(state, view) {
  await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)), [CAREER_KEY, state]);
  await page.goto(new URL('?view=' + view, url).href);
}
function roadFixture(type) {
  const gear = ['case/3', 'scanner/spectral', 'watch/wire'];
  for (let seed = 1; seed < 500; seed++) {
    const home = { ...createCareer(seed), slingback: { log: [], serial: 0, hold: { ...emptyHold(), gear, coins: 100 } } };
    const flight = act(home, 'startSlingback', { manifest: 'cargo', seed, load: { coins: 80, gear } });
    const port = act(flight, 'landSlingback', { id: 1 });
    const field = act(port, 'depart', { route: 'flats' });
    if (field.activity.danger === type) return field;
  }
  throw new Error('No hazard found');
}
try {
  await mkdir('playtest-results/freight', { recursive: true });
  await page.goto(url);
  await heading('Central–BG Line');
  await tap('Equip pod');
  await heading('Ship locker');
  await capture('empty', 320);
  const home = { ...createCareer(1), slingback: { log: [], serial: 0, hold: {
    ...emptyHold(), gear: Object.keys(CATALOG).filter((key) => !CATALOG[key].refit), coins: 15000, refit: 7, seals: 60,
  } } };
  await load(home, 'locker');
  await page.getByRole('slider').fill('51');
  assert.equal((await saved()).slingback.plan.coins, 51);
  await tap('Unload all');
  await tap('Pack ten coins');
  await tap('Pack ten coins');
  await choose('watch', 'wire');
  await choose('case', '5');
  await choose('kit', '2');
  await choose('scanner', 'spectral');
  await page.reload();
  await heading('Ship locker');
  assert.equal((await saved()).slingback.plan.coins, 20);
  assert.equal(await page.locator('[data-rack="case"]').inputValue(), 'case/5');
  await capture('locker', 390);
  await capture('locker', 1180);
  await tap(`Fit · ${REFITS[8].cost} coins`);
  await tap(`${CATALOG['drive/courier'].price} coins`);
  await page.locator('#career-confirm [value=confirm]').tap();
  await choose('drive', 'courier');
  await capture('partnerships', 320);
  await tap('Manifests');
  await tap('Sign Independent cargo and detach');
  await heading('Prospecting port');
  const landed = await saved();
  assert.equal(landed.capacity, 5);
  assert.equal(landed.kitTier, 2);
  assert.equal(landed.wallet, 20);
  assert.equal(landed.gear.drive, 'courier');
  assert.equal(landed.slingback.hold.coins, 15000 - REFITS[8].cost - CATALOG['drive/courier'].price - 20);
  await tap(/^Solo /);
  await tap('Sweep map');
  const read = await saved();
  assert.equal(read.slingback.run.sweeps, 1);
  await page.reload();
  await heading('Solo expedition');
  assert.equal(await page.locator('.chart-reading').count(), 6);
  assert.equal((await saved()).slingback.run.sweeps, 1);
  for (const width of [320, 390, 640, 900, 1180]) {
    await capture('map', width);
    const fits = await page.locator('.field-chart').evaluate((chart) => {
      const frame = chart.getBoundingClientRect();
      const sites = [...chart.querySelectorAll('.chart-site,.chart-port')].map((site) => site.getBoundingClientRect());
      return sites.every((r, i) => r.left >= frame.left && r.top >= frame.top && r.right <= frame.right && r.bottom <= frame.bottom
        && sites.slice(0, i).every((prev) => r.right <= prev.left || r.left >= prev.right || r.top >= prev.bottom || r.bottom <= prev.top));
    });
    assert.ok(fits, 'No map overlaps at ' + width);
  }
  await page.setViewportSize({ width: 390, height: 840 });
  await tap('Port');
  await tap(/^Outfitter /);
  await capture('outfitter', 320);
  const bandits = roadFixture('bandits');
  const scan = act(bandits, 'search', { cell: 1 });
  const pulled = harvestWithGestures(act(scan, 'take', { id: scan.activity.candidate.id }), { depth: 3 }).state;
  await load(pulled, 'field');
  await tap('Return to port');
  await heading('Bandit patrol');
  await page.reload();
  await heading('Bandit patrol');
  await capture('bandits', 390);
  await tap(/^Give up /);
  assert.equal((await saved()).receipts.at(-1).finds.length, 0);
  assert.match(await page.locator('.career-inline-note').first().textContent(), /Sweep map/);
  await load(act(roadFixture('spores'), 'search'), 'field');
  await tap('Return to port');
  await heading('Corrosive spores');
  await capture('spores', 320);
  await tap('Sacrifice Spectral array');
  const damaged = await saved();
  assert.equal(damaged.gear.scanner, 'hand');
  await tap('Port');
  await tap('Board the pod early');
  await page.locator('#career-confirm [value=confirm]').tap();
  await heading('Manifest filed');
  await capture('return', 390);
  assert.equal((await saved()).slingback.hold.gear.includes('scanner/spectral'), false);
  await tap('Ship locker');
  await tap('Reload last kit');
  assert.deepEqual((await saved()).slingback.plan.gear, ['case/3', 'watch/wire']);
  assert.deepEqual(errors, []);
  console.log('Pod loading, refit, commissioning, charged map, bandits, spores, ascent and restaging passed.');
} finally {
  await browser.close();
}
