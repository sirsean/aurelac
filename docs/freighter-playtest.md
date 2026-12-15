# Freighter careers over 50 Slingbacks

This is the original baseline at commit `a582fc5`. See the [return weight and wear study](payload-economy.md) for the current rules and results.

## What lasted

The strongest long-term decision was whether to risk expensive gear on a fast road. Pilots who protected their tools reached permanent ship upgrades much sooner. The score alone stopped showing much change by flight 10.

The main test followed 100 new careers for 50 complete, 200-unit Slingbacks each. The 5,000 flights included 42,823 outings from port and 167,684 harvest attempts. Each row counts the five flights ending at that checkpoint. The first four numeric columns after flight are medians at that flight.

| Flight | Tools held of 31 | Pod refit of 8 | Bonus jobs completed | Flight score | Careers with a new unlock | Careers with an unlock or completed job |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 18 | 2 | 5 | 87 | 100 | 100 |
| 10 | 21 | 3 | 8 | 90.5 | 100 | 100 |
| 25 | 26 | 6 | 15 | 92 | 91 | 99 |
| 50 | 30 | 8 | 28.5 | 91 | 75 | 98 |

An unlock means a tool acquired for the first time, a shipyard commission mounted for the first time, a permanent refit or a partnership. The job measure also credits rotating master jobs. Neither measure counts coins, seals, high scores or replacement tools alone. Tool counts include reserves and earlier case and kit tiers.

By flight 25 nobody had paid for the independent berth. By flight 50, 77 pilots had it, 60 had a partnership and 14 owned all four. Across all careers, 90 tried a paired master job and 1,135 flights landed a Black Channel pearl.

## Where the strategies diverged

Each group includes 20 pilots and 1,000 flights. The first two columns cover flights 46–50. The last column counts flights with a real loss of gear, money or a pearl anywhere in the flight.

| Play style | New unlock | Unlock or job | Final refit | Partnership | Flights with loss |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bulk, no precautions | 5 | 19 | 0 | 0 | 676 |
| Orders | 19 | 20 | 20 | 20 | 135 |
| Collector | 15 | 19 | 20 | 17 | 174 |
| Crew first | 18 | 20 | 20 | 18 | 2 |
| Rotating | 18 | 20 | 17 | 5 | 202 |

Of 3,297 road incidents, protection stopped 1,251 and pilots took 321 detours. The rest cost 820 tools, 754 pearls and 151 payments. Some flights had several losses. In total 1,189 flights had at least one. Only three flights brought back less cash than the amount packed. Cash excludes the replacement value of destroyed tools and purchases aboard the ship. The largest docked save was 167,326 bytes.

**Matched replay.** Repeating the same 20 bulk careers with receivers, guards, route changes and detours produced another 1,000 flights. Flights with loss fell from 676 to 67. Tools destroyed fell from 531 to 34. Thirteen pilots reached the final refit, up from zero. Sixteen saw a new unlock in the final five flights, up from five. Median jobs completed fell from 27 to 25.5. The comparison measures the whole protective strategy. The pilots also changed shopping and rack priorities.

## Design consequences and limits

- The map shows the most expensive tool at risk and the cost of replacing it. Loss receipts point to an available sweep, the receiver counter or a safe way home. Crew convoys and Local Ground let a player rebuild.
- The late game adds permanent line partnerships and pairs tasks after the twelve jobs on each manifest. The pairs rotate through six combinations per manifest. After three missed attempts with qualifying scores the clerk starts lowering quotas.
- Repeating jobs can mask a plateau. In the final five runs 23 pilots completed a job without earning any first-time unlock. Gear collection alone has little room to grow by flight 50. Track whether players switch manifests or voluntarily start another drop after earning a berth.
- The simulations use reproducible career actions, a scripted harvest fixture with knowledge of the folds and simulated learning, steady and expert inputs. There are 20 seed groups, each played with all five strategies. The rotating pilot changes styles across flights. These are progression and balance checks. They cannot establish human enjoyment, retention or real play time.
- Separate browser checks exercised a mobile loadout, refitting, a shipyard order, scanning, a bandit encounter, a permanent spore loss, ascent, reloading saves and preparing the next pod. Seeded fixtures make the rare events repeatable.

## Reproduce

Use Node 22.12 or later from the repository root. The summarizer expects exactly 50 flights per pilot. For parallel runs, pass `--shards=4` and one of `--shard=0` through `--shard=3` per process with different output paths. Supply all four files together to the summarizer.

```sh
mkdir -p playtest-results
node scripts/evaluate-career.mjs --slingback --flights=50 --count=100 --output=playtest-results/flights.json
node scripts/summarize-flights.mjs playtest-results/flights.json

node -e 'console.log(JSON.stringify(Array.from({length:20}, (_,i) => i * 5)))' > playtest-results/bulk-indices.json
node scripts/evaluate-career.mjs --slingback --flights=50 --count=100 --protect-bulk --indices=playtest-results/bulk-indices.json --output=playtest-results/cover.json
node scripts/summarize-flights.mjs playtest-results/cover.json
```

Run `npm test` for model regressions. With the game running locally, use `npm run test:freight-browser` for the touch checks.
