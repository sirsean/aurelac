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
    assert.equal(row.spent, 200, 'Expected a full flight.');
    const last = rows[index - 1];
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
