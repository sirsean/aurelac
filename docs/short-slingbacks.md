# Short Slingbacks

A short drop fits a median three attempts, with a median modeled duration of **3 minutes 14 seconds**. Five of 7,500 flights took longer than five minutes. The longest took 5 minutes 12 seconds. These are estimates for active play. Reading, interruptions, or a careful player taking extra time at the bench can extend a session.

## The pickup window

The action budget for a new drop is 32 units. An existing 200-unit drop keeps its window and return weight. The lamps follow the actual budget, including when loading an older bench. Once committed, a pull always has time to finish.

| Action | Units |
| --- | ---: |
| Solo or crew passage including clearance | 4–10 before transport savings |
| Scan, including a survey report | 1 |
| Solo pull | 4–5 |
| Crew pull, including delivery to the bench | 5–6 |
| Attempt to lift a pearl | 1 |
| Road detour | 9 |

Dry ground, a tight whorl, a rare shell or seven blisters adds one unit to a pull. These conditions do not stack. Passage reserves room for at least one difficult pull, or a single scan on a survey. Returning with fewer than ten units closes bookings. With a lamp still lit, a crew harvest tally or Dealer dispatch shipment can settle before boarding. Unused time at final pickup goes to standby.

## Why the short loop changed

A 100-flight spot check of the previous 200-unit window took about 21 minutes at the median, including both pod flights. Simply compressing the window squeezed out several choices. In a first 750-flight trial the crew pilots completed zero bonus jobs. The test policy repeatedly chose one fixer and a single long shift could skip the tally entirely.

- Harvest shifts now run two or three specimens. A pilot can mix a survey with a paid pull or leave room to try a theft. The pilot checks which fixers already count toward the current bonus.
- The score measures one drop. Longer jobs travel with a manifest across drops. The clerk records distinct kinds, postings, grounds and captains by identity. A weigh preview never banks progress. Shorter quotas, seal pay and lower refit costs let the first useful tool and permanent refit arrive early.
- Short trips left most of the old return bay empty. A 9–17 kg bay plus 5 kg for specimen work kept packing decisions in 1,456 flights. Of these, 1,191 involved both pearls and equipment. The original stakes stay in orbit unless loaded. Scanning the roads consumes one of one, two or three sweeps.
- The dealer pilots trailed the others on earnings. Paying 18 coins at docking per order on the signed trade manifest makes even a standing or equipment order help fund the next trip. Trade remains the hardest route to an independent berth.

## Results

The main set has 100 pilots. A second set adds 50 fresh pilots with new seeds. Each set ran for 50 consecutive drops with no deadline imposed by the simulator. All 5,000 flights in the first set finished within five modeled minutes. The five longer flights came from the second set, all on the fixed beginner profile. Together the sets covered 11,000 outings and 25,172 harvest attempts, including 6,258 flights with three or four attempts. The 95th percentile was **4 minutes 13 seconds**.

| Style | Median seconds | 95th percentile | Median net coins | Final berth by 50 | Partnership by 50 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bulk cargo | 202 | 259 | 62.5 | 18 / 30 | 11 / 30 |
| Dealer orders | 206 | 257 | 53 | 12 / 30 | 6 / 30 |
| Collection | 199 | 255 | 61.5 | 18 / 30 | 11 / 30 |
| Crew | 156 | 216 | 65 | 20 / 30 | 13 / 30 |
| Rotating | 196 | 254 | 64 | 19 / 30 | 8 / 30 |

A first unlock counts a new equipment model, the first deployment of a commission, a refit or a partnership. Advancement also counts completing a bonus job. Both columns count pilots with at least one such event during the five drops ending at the checkpoint. Repeat purchases and increases in cash alone do not count.

| Drop | Median tools | Median refit | Median jobs completed | First unlock | Advanced |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 5 | 1 | 2 | 150 / 150 | 150 / 150 |
| 10 | 6 | 2 | 3.5 | 150 / 150 | 150 / 150 |
| 25 | 8 | 5 | 6 | 133 / 150 | 136 / 150 |
| 50 | 9 | 8 | 13 | 124 / 150 | 138 / 150 |

There were 139 master-job wins, 529 flights bringing back Black Channel pearls, 564 flights with a road loss and 1,398 flights that returned less cash than the outbound stake. Net cash includes surface purchases and docking fees. It excludes spending in orbit and the cost of replacing broken tools.

## How much does learning matter?

The fixed beginner policy starts each flight with the same high mistake rate and extra thinking time. It still reached a median sixth refit, but only 3 of 50 pilots reached the independent berth. A separate 2,500-flight replay used the same 50 starts and switched those pilots to steady handling after ten drops. The median refit reached eight, 27 reached the berth and nine bought a share. This is a sensitivity test. Actual skill improvement and the desire to play another round need human observation. The first things to watch on a phone are whether people notice the fading folds and whether they can afford to alternate between collecting and selling.

## Reproduction

The pilots use public game actions, the actual seeded folds, simulated blade and drag paths, and scripted errors. The timing model includes route planning and travel, waits for open folds, supplies, wiping, an allowance for mistakes, both pod sequences (23 seconds), seven seconds for staging and signoff, and another 12 seconds on an overweight return. It assumes the pilot recognizes a safe interval. The browser suite separately exercises real touch events and animation timing.

```sh
mkdir -p playtest-results
node scripts/evaluate-career.mjs --slingback --flights=50 --count=150 --output=playtest-results/short.json
node scripts/summarize-flights.mjs playtest-results/short.json
node -e 'console.log(JSON.stringify(Array.from({length:150}, (_,i) => i).filter(i => Math.floor(i/5)%3 === 0)))' >playtest-results/learners.json
node scripts/evaluate-career.mjs --slingback --practice --flights=50 --count=150 --indices=playtest-results/learners.json --output=playtest-results/practice.json
node scripts/summarize-flights.mjs playtest-results/practice.json
```

Run `npm test` for the model and geometry checks. With the built site running, the six browser scripts listed in package.json cover touch and pointer harvests, the locker, contracts, pickup, freight and the full route through the dealer.
