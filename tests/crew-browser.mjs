import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { applyCareer } from '../src/career/model.js';
import { muster } from '../src/career/contracts.js';
import { liftPocket, liftTray, LIFT_WIDTH, LIFT_HEIGHT } from '../src/career/lift.js';
import { CAREER_KEY } from '../src/career/store.js';
import { visibleCandidates } from '../src/career/survey.js';
import { harvestWithGestures } from './fixtures/career-harvest.mjs';
import { landedSlingback } from './fixtures/landed-slingback.mjs';
import { observeRecordedAudio } from './fixtures/recorded-audio.mjs';

const url = process.env.AURELAC_TEST_URL ?? 'http://127.0.0.1:3000';
const browser = await chromium.launch({
  executablePath: process.env.AURELAC_CHROMIUM ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const audio = await observeRecordedAudio(page);
const touch = await page.context().newCDPSession(page);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const button = (label) => page.getByRole('button', { name: label, exact: typeof label === 'string' });
const tap = (label) => button(label).tap();
const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), CAREER_KEY);
const act = (state, type, fields, now = 0) => applyCareer(state, { type, ...fields }, now);

async function open(state, view) {
  await page.goto(url);
  await page.evaluate(([key, save]) => localStorage.setItem(key, JSON.stringify(save)), [CAREER_KEY, state]);
  await page.goto(`${url}/?view=${view}`);
}

async function screenshot(name) {
  await page.screenshot({ path: `playtest-results/crew-${name}.png` });
}

async function testSurvey() {
  const fresh = landedSlingback(57);
  await open(fresh, 'contracts');
  await page.getByRole('heading', { name: 'Contracts' }).waitFor();
  assert.equal(await page.locator('.fixer-board article').count(), 5);
  await screenshot('board-touch');
  await page.reload();
  assert.deepEqual((await saved()).crewBoard, fresh.crewBoard);
  await tap('Take survey job');
  await audio.ready('scan-hit', 'ledger-stamp');
  await page.getByRole('heading', { name: 'Channel Soundings' }).waitFor();
  assert.equal(await page.locator('.survey-grid button').count(), 16);
  const state = await saved();
  for (const cell of [1, 4, 8, 10, 13]) {
    await page.locator(`[data-act="search"][data-value="${cell}"]`).tap();
    const candidates = visibleCandidates((await saved()).activity).sort((a, b) => b.family - a.family);
    if (candidates.length) {
      await page.locator(`[data-act="report-nest"][data-value="${candidates[0].id}"]`).tap();
    }
  }
  await tap('Return to port');
  await audio.heard('scan-hit', 'ledger-stamp');
  await page.getByRole('heading', { name: 'Filed traces' }).waitFor();
  const returned = await saved();
  assert.ok(returned.receipts.at(-1).totals.accepted > 0);
  assert.ok(returned.reputation > 0);
  assert.equal(await button('Try to lift').count(), 0);
  assert.equal(returned.crewBoard.rotation, state.crewBoard.rotation + 1);
  assert.equal(Object.keys(returned.pearls).length, 0);
  await screenshot('survey-receipt');
  console.log('Survey touch playtest', returned.receipts.at(-1).totals);
}

function earnedCharter() {
  for (let seed = 0; seed < 40; seed++) {
    let state = landedSlingback(seed);
    state.reputation = 75;
    state.crewBoard = muster(state);
    if (!state.crewBoard.posted.includes('crown')) continue;
    state = act(state, 'hire', { contract: 'crown' });
    let now = 0;
    while (state.activity && state.activity.results.length < 3) {
      const node = visibleCandidates(state.activity).sort((a, b) => b.family - a.family)[0];
      state = act(state, 'take', { id: node.id }, now);
      const harvest = harvestWithGestures(state, { now, depth: 3 });
      state = harvest.state;
      now += harvest.duration + 1000;
    }
    if (state.activity) state = act(state, 'leave', {}, now);
    if (state.receipts.at(-1).award?.choices.length > 1) return state;
  }
  throw new Error('No charter fixture earned through the bench');
}

async function beginLift(pearl) {
  await page.locator('[data-act="begin-lift"]').filter({ visible: true })
    .and(page.locator(`[data-value$="|${pearl}"]`)).tap();
  await page.locator('#career-confirm [value="confirm"]').tap();
  await page.locator('[data-lift-table]').waitFor();
}

async function movePearl(careful) {
  const table = page.locator('[data-lift-table]');
  await table.scrollIntoViewIfNeeded();
  const box = await table.boundingBox();
  const at = (x, y) => ({ x: box.x + x * box.width / LIFT_WIDTH, y: box.y + y * box.height / LIFT_HEIGHT });
  const gesture = (type, points) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await gesture('touchStart', [at(liftTray.x, liftTray.y)]);
  try {
    if (!careful) {
      await gesture('touchMove', [at(18, 170)]);
      return await page.locator('[data-lift-outcome="caught"]').first().waitFor({ timeout: 4500 });
    }
    for (let move = 0; move < 180; move++) {
      const scene = await page.evaluate(() => {
        const table = document.querySelector('[data-lift-table]');
        if (!table || table.dataset.liftOutcome) return null;
        return {
          x: parseFloat(table.style.getPropertyValue('--pearl-x')) * 4,
          y: parseFloat(table.style.getPropertyValue('--pearl-y')) * 4.6,
          radius: parseFloat(table.querySelector('.lift-piece').style.getPropertyValue('--pearl-size')) * 4 / 2.9,
          beams: [...table.querySelectorAll('.lift-beam')].map((beam) => {
            const half = parseFloat(beam.style.height) * 4.6 / 2;
            const left = parseFloat(beam.style.getPropertyValue('--left-light')) * 4;
            const right = 400 - parseFloat(beam.style.getPropertyValue('--right-light')) * 4;
            return { y: parseFloat(beam.style.top) * 4.6 + half, half, x: (left + right) / 2, gap: (right - left) / 2 };
          }),
        };
      });
      if (!scene) return;
      const { x, y, radius, beams } = scene;
      const beam = beams.find((lamp) => y > lamp.y - lamp.half - radius - 5);
      if (!beam) await gesture('touchMove', [at(liftPocket.x, liftPocket.y)]);
      else {
        const staging = beam.y + beam.half + radius + 8;
        const aligned = Math.abs(beam.x - x) <= beam.gap - radius - 13;
        await gesture('touchMove', [at(beam.x, y >= staging && !aligned ? staging : beam.y - beam.half - radius - 9)]);
      }
      await new Promise((resolve) => setTimeout(resolve, 32));
    }
  } finally {
    await gesture('touchEnd', []);
  }
}

try {
  await mkdir('playtest-results', { recursive: true });
  await testSurvey();
  const charter = earnedCharter();
  const receipt = charter.receipts.at(-1);
  const id = receipt.id;
  const pearl = receipt.award.choices[0];
  await open(charter, 'receipt');
  await page.getByRole('heading', { name: 'The tally tray' }).waitFor();
  assert.equal(await page.locator('.tally-pearl').count(), receipt.results.length);
  await screenshot('charter-tally');
  await tap('Take 85 coins');
  assert.equal((await saved()).wallet - charter.wallet, 85);
  assert.equal(await button('Try to lift').count(), 0);

  await open(charter, 'receipt');
  await button('Take as share').first().tap();
  assert.equal((await saved()).pearls[pearl].origin, 'gift');
  assert.equal(await button('Try to lift').count(), 0);

  await open(charter, 'receipt');
  await button('Rehearse').first().tap();
  await page.locator('[data-lift-table]').waitFor();
  await screenshot('lift-mobile');
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => parseFloat(document.querySelector('.lift-table').style.getPropertyValue('--pearl-x')) < 40);
  await page.keyboard.up('ArrowLeft');
  await tap('Back to tally');
  assert.deepEqual(await saved(), charter);

  await beginLift(pearl);
  await movePearl(true);
  await page.locator('.lift-verdict[data-lift-outcome="lifted"]').waitFor({ timeout: 6000 }).catch(async (error) => {
    await screenshot('lift-diagnosis');
    console.log('Lift settlement', (await saved()).receipts.at(-1).lift, errors);
    throw error;
  });
  const lifted = await saved();
  await audio.heard('lift-clear');
  assert.equal(lifted.pearls[pearl].origin, 'lifted');
  assert.equal(lifted.receipts.at(-1).award.status, 'forfeited');
  assert.equal(lifted.reputation, charter.reputation);
  await screenshot('lift-success');

  await open(charter, 'receipt');
  await beginLift(pearl);
  await movePearl(false);
  await page.locator('.lift-verdict[data-lift-outcome="caught"]').waitFor();
  const caught = await saved();
  await audio.heard('lift-caught');
  assert.ok(caught.reputation < 75 && caught.reputation < charter.reputation);
  assert.equal(caught.pearls[pearl], undefined);
  assert.equal(await button('Try to lift').count(), 0);
  await screenshot('lift-caught');

  await open(charter, 'receipt');
  await beginLift(pearl);
  await page.reload();
  await page.locator('.lift-verdict[data-lift-outcome="caught"]').waitFor();
  assert.equal((await saved()).receipts.find((item) => item.id === id).lift.loss, caught.receipts.at(-1).lift.loss);
  await page.reload();
  assert.equal((await saved()).reputation, caught.reputation);
  assert.deepEqual(errors, []);
  console.log(`Security-5 touch playtest: gifted and lifted a ${lifted.pearls[pearl].appraisal.kind}; caught and interrupted attempts each cost ${caught.receipts.at(-1).lift.loss} standing once.`);
} finally {
  await browser.close();
}
