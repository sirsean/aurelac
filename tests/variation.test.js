import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutFor, distance, offset, openingLip, openingAt, randomFrom } from '../src/geometry.js';
import { beginGesture, createSpecimen, moveGesture } from '../src/specimen.js';
import { createHarvest, openBlisters, beginHarvestGesture, blisterFold, blisterPose, moveHarvestGesture } from '../src/harvest.js';
import { restoreWorkbench } from '../src/save.js';
import { NODES } from '../src/nodes.js';

function specimenFor(index) {
  return createSpecimen({
    layoutSeed: Math.imul(index, 2654435761) >>> 0,
    seed: NODES[index % NODES.length].seed,
    presentation: ['tight', 'broad', 'buried'][index % 3],
  });
}

function expose(specimen, time) {
  const harvest = createHarvest(specimen.seed);
  specimen.attachments.forEach((item) => { item.state = 'released'; });
  openBlisters(harvest, specimen, time);
  return harvest;
}

test('different blade paths tolerate sparse finger input in both directions, without skipping bends', () => {
  const shapes = new Set();
  const random = randomFrom(57322);
  for (let index = 0; index < 400; index++) {
    const specimen = specimenFor(index);
    const { seam, shape } = layoutFor(specimen);
    shapes.add(shape);
    const path = seam.filter((_, i) => i % 4 === 0).map((sample) => offset(sample, 8 * random() - 4));
    if (index % 2) path.reverse();
    const cut = beginGesture(specimen, 'blade', path[0]);
    for (const p of path.slice(1)) moveGesture(specimen, cut, p);
    assert.ok(openingAt(specimen.cut, 0.5)?.fraction > 0.88, 'trace ' + index);
    assert.equal(specimen.nicks.length, 0);
    assert.deepEqual(layoutFor(structuredClone(specimen)).seam, seam);
  }
  assert.equal(shapes.size, 4);
});

test('long and short cuts stay inside the lips and target the intended bead from either end', () => {
  const counts = new Set();
  const lengths = new Set();
  for (let index = 0; index < 600; index++) {
    const specimen = specimenFor(index);
    specimen.cut.fill(true, 13, index % 2 ? 52 : 64);
    const harvest = expose(specimen, 0);
    const { seam } = layoutFor(specimen);
    const { opening, blisters } = harvest;
    counts.add(blisters.length);
    assert.ok(blisters.some((b) => blisterPose(b, 0).settled));
    for (const b of blisters) {
      lengths.add(b.length);
      for (const end of [0, 1]) {
        const tip = blisterFold(b, end);
        assert.equal(beginHarvestGesture(harvest, 'blade', tip).blister, b);
        const normal = seam[0].across;
        const along = (tip.x - seam[0].x) * normal.y - (tip.y - seam[0].y) * normal.x;
        const segment = Math.round(along / distance(seam[0], seam.at(-1)) * (seam.length - 1));
        const center = openingLip(seam, opening, segment, 0);
        const rim = openingLip(seam, opening, segment, 1);
        assert.ok(distance(center, tip) < distance(center, rim) - 3, 'fold clipped at ' + index);
      }
      const t = blisterPose(b, 0).next + 70;
      const cut = beginHarvestGesture(harvest, 'blade', blisterFold(b, 1));
      assert.equal(moveHarvestGesture(harvest, cut, blisterFold(b, 0), t), 'blister-cut');
      assert.equal(b.acid, 0);
    }
  }
  assert.deepEqual([...counts].sort(), [4, 5, 6, 7]);
  assert.equal(lengths.size, 12);
});

test('independent windows change length and spacing, remain readable and resume after a long pause', () => {
  const specimen = specimenFor(31);
  specimen.cut.fill(true);
  const harvest = expose(specimen, 100);
  const snapshot = { version: 1, id: 'watch', specimen, harvest, blade: { wear: 0 }, clock: 500, wall: 10000 };
  const elapsed = 24 * 3600 * 1000;
  const restored = restoreWorkbench(structuredClone(snapshot), 23, snapshot.wall + elapsed);
  const starts = new Set();
  for (const b of harvest.blisters) {
    const durations = new Set();
    const gaps = new Set();
    let clock = 100;
    starts.add(blisterPose(b, clock).next);
    for (let i = 0; i < 16; i++) {
      clock += blisterPose(b, clock).next + 1;
      const pose = blisterPose(b, clock);
      assert.ok(pose.settled && pose.slackLeft >= 558 && pose.next > pose.duration);
      assert.ok(!blisterPose(b, clock + pose.duration).settled);
      durations.add(pose.duration);
      gaps.add(Math.round(pose.next));
    }
    assert.ok(durations.size >= 5 && gaps.size >= 5);
    assert.deepEqual(blisterPose(restored.harvest.blisters[b.index], 23), blisterPose(b, 500 + elapsed));
  }
  assert.equal(starts.size, harvest.blisters.length);
  assert.deepEqual(layoutFor(restored.harvest).seam, layoutFor(specimen).seam);
});
