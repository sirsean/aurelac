# Return weight, wear and the ship economy

## What changed

The original locker held a median 30 of 31 tool models after 50 flights. Refitting a single case and kit could leave six spare frames. Each upgrade now rebuilds its frame, each working drop consumes a unit of life on mounted hardware, and salvage competes with unsold pearls for lift. A duplicate replaces a worn copy if fresher. The crew issues bonus hardware after docking so a job reward can seed the next run even when the pod is full.

In the revised test the median locker held 20.5 models after 50 flights. The fullest locker held 25. The median pilot still reached the eighth refit. There was a cost to progression. By flight 50, 67 pilots had reached the final berth and 45 had bought a partnership, down from 77 and 60 in the [baseline](freighter-playtest.md).

## Progression and earnings

The main sample used 100 fresh careers of 50 consecutive Slingbacks each, with 43,733 outings and 166,090 harvest attempts. Tool counts include reserve models. A new unlock means acquiring a new model, first mounting a commission, refitting or buying a partnership. Advancement also includes completing a bonus job. The last three columns look at the five flights ending at each checkpoint.

| Flight | Median tools before | Median tools now | Median refit | Median bank | New unlock, pilots | Advancement, pilots | Overweight returns |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 18 | 12 | 2 | 1,202.5 | 100 | 100 | 252 / 500 |
| 10 | 21 | 14 | 3 | 1,872 | 100 | 100 | 204 / 500 |
| 25 | 26 | 17 | 6 | 2,986 | 92 | 97 | 92 / 500 |
| 50 | 30 | 20.5 | 8 | 4,369.5 | 67 | 95 | 85 / 500 |

Of 5,000 returns, 1,231 needed a decision at the scales. Of those, 1,197 held both tools and pearls. Pilots left tools behind on 1,121 returns and pearls on 583, with both on 473. That cost 1,940 pieces of equipment and 1,222 pearls worth 54,347 coins aboard. Another 2,578 tools expired and spores took 943. Each tool lost to spores is removed from the wear ledger, so that loss is counted once.

Across the main sample, median net cash over a career fell from 55,270.5 to 52,190 coins. Median spending on the ship was 47,287.5 coins. The balance at docking includes unspent reserves. Net cash is the credit on return minus the outbound stake. It includes surface expenses, the value of freight actually delivered, fees and scrap. It excludes ship purchases and the replacement cost of lost equipment. Only 11 flights returned less cash than the amount packed. The main economic risk is losing equipment and future opportunities.

## Different ways to play

Each row covers 20 pilots and 1,000 flights. The protected bulk row is a separate replay of the same 20 bulk starts. The road column counts flights with at least one loss to spores or bandits. A stop at the scales only occurs on overload.

| Pilot | Median net per flight | Scales | Road loss | Median tools at 50 | Final berth | Bought a share |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bulk, no precautions | 736.5 | 209 | 695 | 18 | 0 | 0 |
| Bulk, protected | 795.5 | 230 | 131 | 20 | 9 | 5 |
| Orders | 1,200 | 271 | 224 | 21 | 17 | 13 |
| Collector | 1,264.5 | 492 | 254 | 21.5 | 18 | 12 |
| Crew first | 964.5 | 0 | 2 | 14.5 | 19 | 13 |
| Rotating | 1,002 | 259 | 235 | 22 | 13 | 7 |

- **Collectors.** With a shared bay alone, 399 of 400 collector flights in the first multi-profile trial exceeded the limit. The median locker held two tools. An extra 9 kg and discounted rebuilds helped, but 372 of 400 returns still needed unpacking. The final specimen rack reserves 16 kg for pearls and keeps the original tool limit. The specimen suggestion prioritizes distinct kinds and protects expensive scanners and commissions. These changes were tested together. Large specimens are heavy, and scarce kinds earn a 25% export premium.
- **Bulk.** The same protected pilots earned a median 726.5 coins per flight before full-case pay, with seven final berths and one partner. Paying 30 coins per full solo case of four or more delivered to port moved those figures to 795.5, nine and five. The 20 protected pilots earned 73,920 coins in fees across their 1,000 flights. The bonus remains payable after a sale. It cannot inflate the extracted-value score.
- **Recovery.** The crew-first strategy gave up much of the opportunity to collect gear in exchange for reliable wages. It never overloaded. The free route, free tools and free basic doses remain available even if all eight mounted tools expire together.
- **Longer careers.** The median score was 90 at both 10 and 50 flights. In the last five flights, 28 pilots completed a job without a first-time unlock. Four held all four partnerships by flight 50. Watch for the point when replacements feel like chores, particularly for bulk players who keep recommissioning expensive tools after a loss. The scripts cannot determine whether players want to start another flight.

## Method and replay

The simulation uses 20 seed groups across five play styles. Each controlled pilot loads the pod, buys gear, acts on the map, plays the gesture fixture, resolves hazards, packs the return and settles through the game model. The fixture knows the folds. Skill, decision noise and strategy are scripted. Collectors use the specimen suggestion and other pilots use the tool suggestion. Neither suggestion models a human revising individual choices. The protected replay changes purchases, routing, sweeps and detours together. Both test groups use the full 200-unit flight window.

Run these commands from the project root. For parallelism, split each evaluation with `--shards=4` and one of `--shard=0` through `--shard=3`, writing a separate file per process and passing all four paths to the summarizer. Use the earlier checkout at `a582fc5` to reproduce the baseline.

```sh
mkdir -p playtest-results
node scripts/evaluate-career.mjs --slingback --flights=50 --count=100 --output=playtest-results/returns.json
node scripts/summarize-flights.mjs playtest-results/returns.json
node -e 'console.log(JSON.stringify(Array.from({length:20}, (_,i) => i * 5)))' > playtest-results/bulk-indices.json
node scripts/evaluate-career.mjs --slingback --flights=50 --count=100 --protect-bulk --indices=playtest-results/bulk-indices.json --output=playtest-results/protected.json
node scripts/summarize-flights.mjs playtest-results/protected.json
```

The summarizer checks each pilot's sequence, time budget, both mass limits and the cash ledger. Use `--pack=tools` or `--pack=collection` on the evaluator to override the pilot's usual packing choice. Run `npm test` for the model regressions and `npm run test:payload-browser` with a local build running to check mobile boarding, reloads and the last harvest.
