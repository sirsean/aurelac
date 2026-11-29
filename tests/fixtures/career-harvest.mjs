import assert from 'node:assert/strict';
import { beginGesture, exposed, moveGesture, peelFront, peelHandle } from '../../src/specimen.js';
import {
  CASE_CENTER, PEARL_CENTER, beginHarvestGesture, blisterFold, dragClearsOpening, finishHarvestGesture,
  moveHarvestGesture, openBlisters, pearlIsClean, readyToLift, storeHarvest,
} from '../../src/harvest.js';
import { layoutFor, point } from '../../src/geometry.js';
import { beginSharpening, sharpenBlade } from '../../src/blade.js';
import { GRADES } from '../../src/career/content.js';
import { applyCareer, CareerRuleError } from '../../src/career/model.js';

export function lastContact(harvest, center) {
  return [43, 332, 22, 357].map((y) => point(center.x, y))
    .find((position) => dragClearsOpening(harvest, position));
}

// Runs the same contact functions as pointer input. The solver follows known folds,
// so timing and yield here bound the economy and do not estimate player skill.
export function harvestWithGestures(state, {
  diffuser = ['basic', 'standard', 'premium'], fazer = ['basic', 'standard', 'premium'],
  aim = 'careful', depth = 1, gradeOverride, waitCost = 0, now = 0,
} = {}) {
  const source = state.activity;
  const bench = structuredClone(source.working.bench);
  const { specimen, harvest, blade, id } = bench;
  const { seam, anchors } = layoutFor(specimen);
  const preferred = { diffuser, fazer };
  let time = now;
  const start = time;
  const results = [];
  let application = 0;
  function remember(result) {
    if (result && results.at(-1) !== result) results.push(result);
  }

  function choose(chemical) {
    if (source.kind === 'crew') return 'standard';
    return preferred[chemical].find((grade) => state.activity.packed[chemical][grade]);
  }

  function touchChemical(chemical, grade = choose(chemical)) {
    const spec = GRADES[gradeOverride ?? grade ?? 'basic'];
    return {
      grade: spec, remaining: chemical === 'diffuser' ? spec.diffuserBudget : spec.sprayBudget,
      take() {
        if (!grade) return false;
        try {
          if (source.kind === 'solo' && state.activity.selected[chemical] !== grade) {
            state = applyCareer(state, { type: 'selectGrade', id, chemical, grade }, time);
          }
          state = applyCareer(state, { type: 'dose', id, chemical, grade, application: `fixture-${++application}` }, time);
          return true;
        } catch (error) {
          if (!(error instanceof CareerRuleError)) throw error;
          return false;
        }
      },
    };
  }

  if (blade.wear > 0.56) {
    const hone = beginSharpening(point(86, 326));
    for (const x of [267, 86]) sharpenBlade(blade, hone, point(x, 326));
    time += 1000;
  }
  const cut = beginGesture(specimen, 'blade', seam[0], time, blade);
  for (const sample of seam.slice(1)) remember(moveGesture(specimen, cut, sample, time += 18));
  if (aim === 'careless' || aim === 'nick') {
    const middle = seam[38];
    const nick = point(middle.x + middle.normal.x * 16, middle.y + middle.normal.y * 16);
    const gesture = beginGesture(specimen, 'blade', nick, time += 15, blade);
    remember(moveGesture(specimen, gesture, point(nick.x + 7, nick.y), time += 40));
  }
  while (!exposed(specimen)) {
    const index = peelFront(specimen);
    const anchor = anchors[index];
    const first = Math.round(anchor.seamT * 64);
    const last = Math.round(anchors[anchor.end - 1].seamT * 64);
    const app = touchChemical('diffuser');
    if (aim !== 'rushed') {
      const path = [...seam.slice(last - 4, first + 5)].reverse();
      const wet = beginGesture(specimen, 'diffuser', path[0], time += 15, blade, app);
      for (const p of [...path.slice(1), ...path.slice(0, -1).reverse()]) {
        remember(moveGesture(specimen, wet, p, time += 13));
      }
    }
    const handle = peelHandle(specimen);
    const grip = beginGesture(specimen, 'grip', handle, time += 24, blade);
    assert.ok(grip, 'the released fold can be reached');
    for (let i = 1; i <= 27 && !grip.finished; i++) {
      const reach = Math.min(66, i * 3.3);
      remember(moveGesture(specimen, grip, point(handle.x + anchor.direction.x * reach, handle.y + anchor.direction.y * reach),
        time += 19));
    }
    assert.ok(grip.finished, `fold ${index} gives or tears in ${source.route ?? source.contract}/${source.seed} (${grip.pull.catch}, cut ${specimen.cut.filter(Boolean).length})`);
  }

  openBlisters(harvest, specimen, time);
  for (const blister of harvest.blisters) {
    if (aim === 'ruin' || (aim === 'careless' && blister.index === 1)) {
      const at = (distance) => point(blister.center.x + distance * blister.axis.x, blister.center.y + distance * blister.axis.y);
      const miss = beginHarvestGesture(harvest, 'blade', at(-12), blade, time);
      remember(moveHarvestGesture(harvest, miss, at(8), time += 49));
      if (aim === 'ruin') remember(moveHarvestGesture(harvest, miss, at(-12), time += 49));
      if (harvest.rupture) break;
    }
    const { cycle, stagger, slack } = blister.timing;
    const phase = (time - blister.started + stagger * blister.index) % cycle;
    if (phase > slack / 2) time += cycle - phase + 50;
    const path = Array.from({ length: 13 }, (_, index) => blisterFold(blister, index / 12));
    const bladeGesture = beginHarvestGesture(harvest, 'blade', path[0], blade, time);
    for (const p of path.slice(1)) remember(moveHarvestGesture(harvest, bladeGesture, p, time += 13));
    assert.ok(readyToLift(blister), `settled fold ${blister.index} can be traced`);
    const grip = beginHarvestGesture(harvest, 'grip', blister.center, blade, time);
    moveHarvestGesture(harvest, grip, lastContact(harvest, blister.center), time += 430);
    remember(finishHarvestGesture(harvest, grip));
  }

  if (!harvest.rupture) {
    function wipe() {
      for (const y of [-23, -12, -1, 10, 21, 28]) {
        const from = point(PEARL_CENTER.x - 23 * harvest.pearl.scale, PEARL_CENTER.y + y * harvest.pearl.scale);
        const to = point(PEARL_CENTER.x + 23 * harvest.pearl.scale, from.y);
        const cloth = beginHarvestGesture(harvest, 'wipe', from, blade, time += 65);
        if (!cloth) continue;
        for (const x of [to, from, to, from]) remember(moveHarvestGesture(harvest, cloth, x, time += 110));
      }
    }
    const centers = [point(0, -9), point(0, 13), point(16, 15), point(-13, -10)];
    for (let pass = 0; pass < depth && !pearlIsClean(harvest); pass++) {
      const grade = choose('fazer');
      if (!grade) break;
      const app = touchChemical('fazer', grade);
      const center = grade === 'premium' ? point(0, 0) : centers[pass % centers.length];
      const contact = point(PEARL_CENTER.x + center.x * harvest.pearl.scale,
        PEARL_CENTER.y + center.y * harvest.pearl.scale);
      const spray = beginHarvestGesture(harvest, 'fazer', contact, blade, time, app);
      while (app.remaining > 0) {
        // Recalculate against the budget on each contact. No time replenishes after release.
        moveHarvestGesture(harvest, spray, contact, time += 50);
        if (!spray.sprayContact || app.remaining <= 0) break;
      }
      wipe();
    }
    const grip = beginHarvestGesture(harvest, 'case', PEARL_CENTER, blade, time += 50);
    moveHarvestGesture(harvest, grip, CASE_CENTER, time += 480);
    assert.equal(finishHarvestGesture(harvest, grip), 'seated');
  }

  const appraisal = storeHarvest(harvest);
  bench.clock = time;
  bench.wall = time;
  const duration = time - start + waitCost;
  state = applyCareer(state, { type: 'finish', id, bench }, start + duration);
  return { state, appraisal, duration, results, bench };
}
