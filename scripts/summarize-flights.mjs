// node scripts/summarize-flights.mjs playtest-results/flights*.json
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { shipyard } from '../src/career/freight.js';

const shards = await Promise.all(process.argv.slice(2).map(async (path) => JSON.parse(await readFile(path, 'utf8'))));
const careers = shards.flatMap((bundle) => bundle.careers);
assert.ok(careers.length && careers.length === (shards[0].cohortSize ?? shards[0].count), 'Supply every shard from one evaluation.');
assert.equal(new Set(careers.map((c) => c.index)).size, careers.length);
const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
const jobs = (row) => sum(Object.values(row.ranks));
const median = (numbers) => {
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return (sorted[middle] + sorted[sorted.length - 1 - middle]) / 2;
};

for (const { rows } of careers) {
  assert.equal(rows.length, 50);
  const seen = new Set();
  for (const [index, row] of rows.entries()) {
    assert.equal(row.id, index + 1);
    assert.equal(row.spent, row.budget ?? 200, 'Expected a full flight.');
    const last = rows[index - 1];
    if (row.discarded) {
      assert.ok(row.weight <= row.limit && row.toolKg <= row.bay && row.toolKg <= row.weight);
      assert.ok(row.coins >= 0 && row.items >= 0);
      assert.ok((last?.coins ?? 0) + row.net >= row.coins, 'Unexpected credit between flights.');
    }
    const firstFind = row.gained.some((key) => !seen.has(key));
    for (const key of row.gained) seen.add(key);
    // Shipyard purchases happen before departure. Ground acquisitions are recorded on return.
    const commission = row.kit.some((key) => shipyard.includes(key) && !seen.has(key));
    for (const key of row.kit) seen.add(key);
    row.unlock = firstFind || commission || row.refit > (last?.refit ?? 0) || row.shares > (last?.shares ?? 0);
    row.progress = row.unlock || jobs(row) > (last ? jobs(last) : 0);
  }
}

function checkpoint(group, flight) {
  const current = group.map((c) => c.rows[flight - 1]);
  const recent = group.map((c) => c.rows.slice(flight - 5, flight));
  return {
    flight, players: group.length, tools: median(current.map((r) => r.items)), refit: median(current.map((r) => r.refit)),
    jobs: median(current.map(jobs)), bank: median(current.map((r) => r.coins)), score: median(current.map((r) => r.score)),
    unlocks: recent.filter((set) => set.some((r) => r.unlock)).length,
    advanced: recent.filter((set) => set.some((r) => r.progress)).length,
    earnedBonus: recent.filter((set) => set.some((r) => r.rider.met)).length,
    finalBerth: current.filter((r) => r.refit === 8).length, partners: current.filter((r) => r.shares > 0).length,
  };
}
console.table([5, 10, 25, 50].map((flight) => checkpoint(careers, flight)));
console.table([...new Set(careers.map((c) => c.profile))].sort().map((profile) => {
  const group = careers.filter((c) => c.profile === profile);
  const rows = group.flatMap((c) => c.rows);
  return { profile, ...checkpoint(group, 50), hit: rows.filter((r) => r.lost > 0).length };
}));
const all = careers.flatMap(({ rows }) => rows);
if (all.every((row) => Number.isFinite(row.seconds))) {
  const timings = (group) => {
    const rows = group.flatMap((c) => c.rows);
    const times = rows.map((r) => r.seconds).sort((a, b) => a - b);
    return {
      count: times.length, p50: median(times), p95: times[Math.ceil(times.length * .95) - 1],
      max: times.at(-1), over300: times.filter((s) => s > 300).length,
      pulls: median(rows.map((r) => r.attempts)), outings: median(rows.map((r) => r.outings)),
      score: median(rows.map((r) => r.score)), net: median(rows.map((r) => r.net)),
      jobs: rows.filter((r) => r.rider.met).length, noWork: rows.filter((r) => !r.attempts && !r.fixers).length,
    };
  };
  console.table(Object.fromEntries(['all', ...new Set(careers.map(c => c.profile)), 'learning', 'steady', 'expert']
    .map((name) => [name, careers.filter((c) => name === 'all' || c.profile === name || c.skill === name)])
    .filter(([, group]) => group.length).map(([name, group]) => [name, timings(group)])));
}
const incidents = all.flatMap(({ hazards }) => hazards);
console.log({
  flights: all.length, outings: sum(all.map((r) => r.outings)), attempts: sum(all.map((r) => r.attempts)),
  sweeps: sum(all.map((r) => r.sweeps)), incidents: incidents.length,
  outcomes: Object.fromEntries(['gear', 'coins', 'pearl', 'detour', 'block'].map((choice) =>
    [choice, incidents.filter((key) => key === choice).length])),
  lossFlights: all.filter((r) => r.lost).length, negativeCash: all.filter((r) => r.net < 0).length,
  maxSaveBytes: Math.max(...all.map((r) => r.size)), masterWins: all.filter((r) => r.rider.master && r.rider.met).length,
  channelHauls: all.filter((r) => r.channel > 0).length,
});

if (all.every((row) => row.discarded)) {
  function ledger(group) {
    const rows = group.flatMap((c) => c.rows);
    const left = rows.flatMap((r) => r.discarded);
    const tools = left.filter((i) => i.key);
    return {
      flights: rows.length,
      overweight: rows.filter((r) => r.discarded.length).length,
      mixedLoads: rows.filter((r) => r.discarded.length && (r.cargo || r.discarded.some(i => !i.key))
        && (r.tools || r.discarded.some(i => i.key))).length,
      haulCoins: sum(rows.map((r) => r.haulPay ?? 0)),
      broken: sum(rows.map((r) => r.broken.length)),
      leftTools: tools.length, leftPearls: left.length - tools.length,
      lostAppraisal: sum(left.map((i) => i.value ?? 0)),
      commissionLoss: tools.filter((i) => shipyard.includes(i.key)).length,
      shipSpend: median(group.map((c) => sum(c.rows.map((r) => r.net)) - c.rows.at(-1).coins)),
      spent: median(group.map((c) => sum(c.rows.map((r) => r.purchases)))),
      medianNet: median(rows.map((r) => r.net)), poor: rows.filter((r) => r.net < 0).length,
      medianIncome: median(group.map((c) => sum(c.rows.map((r) => r.net)))),
      lowStock: rows.filter((r) => r.items <= 2).length,
    };
  }
  console.table([5, 10, 25, 50].map((flight) => {
    const rows = all.filter((r) => r.id <= flight && r.id > flight - 5);
    return { flight, flights: rows.length, overweight: rows.filter((r) => r.discarded.length).length,
      broken: sum(rows.map((r) => r.broken.length)), medianNet: median(rows.map((r) => r.net)) };
  }));
  console.table(Object.fromEntries(['all', ...new Set(careers.map(c => c.profile))].map((name) =>
    [name, ledger(careers.filter((c) => name === 'all' || c.profile === name))])));
}
