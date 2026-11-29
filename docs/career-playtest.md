# Career playtest and balance notes

The playable build follows the four checkpoints in the [career and expedition implementation plan](https://chatgpt.com/space/page_ae5061c107b48191bab5a4b851f7f392). Checks used Chromium 156 on Linux with emulated touch at 375 × 812 and the existing pointer and touch regression suite at desktop and phone sizes. Scripted decisions below are test-player choices. They establish which decisions, consequences, and follow-up actions work in the build. First-time player observations and a physical-phone feel test remain open.

## Run the deck

With the dev server or built preview running, run the browser suites and model comparisons.

```sh
npm test
npm run build
npm run test:browser
npm run test:career-browser
node scripts/playtest-career.mjs --story --profiles
```

`AURELAC_TEST_URL` can point either browser suite at a preview. Use `AURELAC_FIRST_TRIP=1` for the shorter touch run through the second slot. The automated deck loads fixture snapshots in separate browser contexts. Normal play starts at port and offers the same actions and rewards using the player's own save. The dev build records action names and activity IDs locally in session storage for looking at playtest choices.

| Checkpoint and seed | Decision and evidence | Consequence to verify |
| --- | --- | --- |
| First clean sale · account 11805, first Local Ground search | Take the guaranteed open plates. Follow the long crease, use one diffuser application per fold, and use two careful Fazer applications. The dry-ground forecast is already visible before packing. | 96 clarity, 23 coins, then an 18-coin second slot and 5 coins left. Reload the dealer before the sale and after. The sold discovery remains in the journal. |
| Profitable salvage · 11805, same encounter | Keep the torn folds moving and pack with one Fazer pass. The dull coating and ragged membrane are visible before choosing to return. | 78 clarity and a 12-coin offer. The sale can fund paid stock. The free Local Ground departure stays available when the wallet is empty. |
| Pass on the margin · account 0 with first-trip guarantee already used | Broad candidate layout 95141024 appears with one search left. Inspect its plates, then pass and spend the last search. Compare a matched run that takes the candidate with room in a second slot. | The last search is empty. The passed record stays filed and the trip can return for zero. The alternative branch lets the player claim the readable candidate. Account 93 gives four empty searches after the guarantee has been used. |
| Mixed dry rescue · account 6, Root Flats, layout 2559894020 | Keep standard diffuser in reserve. The forecast predicts tighter dry edges and the deep-set whorl signals a third section. | Two basic and one standard diffuser doses yield 92 clarity and a pristine small pearl. The matched basic-only run loses clarity. A separate run with a visible nick remains flawed after standard supplies. The receipt tracks used doses apart from retained or sold value. |
| Repeat from a dry-trip receipt · same account and layout | Pack two Basic doses of each chemical. Inspect the dry tear after returning, then use **Review repeat loadout** and add one Standard Diffuser dose. | The receipt links to the 88-clarity whorl and flags Diffuser as the short supply. Fazer also used both doses, but its coating was cleared. Replay the matched layout with the reviewed loadout and obtain a pristine 92. |
| Ruin then recover · account 4347, Survey Crew | Open the first blister while swollen to repeat the wound. On the next node, accept a minor nick and recover the rest carefully. | The first specimen stays on the bench during collapse and records the wound. The second delivery comes in sound and earns pay. The foreman and journal use the actual recorded outcome. |
| Tempting late node · account 64, Survey Crew | First four arrivals are broad common, broad common, tight unusual, and broad rare. The rare silhouette is visible before taking it. Use the clock-boundary test to take a node just before the horn and finish it afterward. | A node already accepted can count once after the horn. A new take at the horn is closed. Leaving early with an unfinished node keeps the stated loss of standing. |
| Six-slot bulk haul · account 11805 with six slots, Root Flats | Review the dry-ground report, take the largest supply kit with Basic and Standard doses, and use the longer loop. | Six pearls from seven available searches. The haul is worth 84 coins. The fare and used supplies cost 15 coins, leaving 69 if every pearl sells at its ordinary offer. |
| Selective order · the same six-slot haul | At the dealer select the two matching flats finds. Compare their base offers with the displayed bonus. Leave a separate kept pearl out of the selection. | The selected items are sold exactly once. Their discoveries remain visible. The unselected pearl stays in the tray after reload. |

## Changes replayed against the same fixtures

1. **First sale and field choice.** The one-slot run returns as soon as it packs a pearl. The two-slot replay can consider the next candidate with space left. The encounter now shows when passing leaves one uncertain search, and the final candidate gets a distinct pass action with no promise of another find. Empty ground keeps Search and Return in the same place.
2. **Outfitting and material response.** With the initial basic Fazer radius, the careful seed 11805 run finished at 92 clarity with two outer patches untreated. A reach multiplier of 1.18 gives the same run 96 clarity without allowing instant treatment. Rolling spreads only the Fazer film already on the pearl. The matched touch shift rolls the coated pearl and keeps its dose count. Case and locker balances are explained by logged sales and actual doses. The tighter crease originally left small gaps at some sample spacings. Matching blade contact spacing to the shorter seam made the same fold trace continuously.
3. **Shift pressure.** A matched Survey solver banking one pristine node earns 7 coins and +3 standing. Taking every workable late arrival earns 42 and +18 in the seeded expert run, including one start with 2 seconds left. The final decision remains visible on the specimen card and during the last harvest. The reviewed crew is now shown first when returning through Another shift, with the terms visible before committing.
4. **Late-career routes and orders.** Five searches can never fill a six-slot case. The short Flats loop stays at five for smaller cases and offers seven searches with the full case. Replaying the bulk fixture filled six slots. Receipt review separates unclaimed offers, spent supply value, and realized net, so kept finds are still meaningful without counting as cash.

## Balance sample

The economy harness drives the same incision, wetting, timing, spray, wiping, and case functions as the browser. Its pointer model knows the correct fold locations. Times and yields give comparison bounds for these scripts, not estimates for a human player.

Each row uses 24 matched account seeds. One-slot cases use the starter supply kit, two-slot cases use the 8-dose kit, and six-slot cases use the 18-dose kit. Net subtracts fare and the price of consumed paid doses from realized sales. The odds regression uses 1,500 fixed seeds per route and crew to check both find frequency and conditional family distributions.

| Free-issue route | One-slot mean net | Six-slot mean net | Six-slot mean haul |
| --- | ---: | ---: | ---: |
| Local Ground | 15.6 | 36.1 | 2.5 |
| Root Flats | 11.5 | 73.3 | 5.6 |
| Deep Folds | 6.0 | 23.0 | 1.8 |

| Root Flats with two slots | Pristine out of 48 | Mean net | Median clean time | Median flawed time | Losing trips |
| --- | ---: | ---: | ---: | ---: | ---: |
| Basic only | 42 | 27.3 | 22.6 s | 27.5 s | 0 |
| Mixed | 42 | 25.5 | 22.6 s | 27.5 s | 0 |
| Standard-heavy | 48 | 11.9 | 23.4 s | — | 2 |
| Premium-heavy | 48 | 1.3 | 19.0 s | — | 8 |

Basic has the highest average margin in the matched Flats run. Paid doses improved the pristine rate. In the kit upgrade fixture, account 6 fills a two-slot case with two pristine Flats pearls using five Basic diffuser doses and four Basic Fazer doses. The Deep Folds trophy profile used a three-slot case and premium supplies, passed 12 ordinary opportunities across 24 trips, saw 10 rare nodes, packed 31 pearls, and lost coin on 13 trips. The hired profile reached 15 standing on a Survey shift and reached 36 through Freight using actual model gestures. In the precision profile it brought the jeweler two pristine pearls and earned 28 coins in the 60-second booking.

## One career story

Account seed 11805 sold the first Local Ground harvest for 23 coins and fitted slot two for 18. Root Flats trip seeds 3269603551 and 1978867380 each brought back one sound find and one clouded find. The player kept one sound pearl, then explicitly selected both sound pearls for the posted commission. The wallet reached 38 coins after settlement. Buying the fine blade for 30 left 8. A Survey delivery with the new blade paid 7 for a pristine pearl, ending at 15 coins and 6 standing. The two commissioned discoveries and the crew-owned find remain in the field journal.

A Chromium touch run also took the fresh account through a 23-coin sale, the second slot, a deliberately flawed 5-coin Survey delivery, and isolated practice from a crew discovery. Its scripted harvest times were 21.4 seconds for the clean solo run and 18.9 seconds for the flawed shift delivery. The browser checks also cover a 39-coin commission selected through the actual UI from a six-pearl fixture, a writer handoff between tabs, and retrying a failed purchase save.

## Human observations still to collect

Use a physical phone with the tool captions available for the first trip and hidden for a repeat on the same fold. Ask what each player expected before passing a node, spending a paid dose, or taking the late arrival. At the receipt, record whether they voluntarily begin another trip, which action they choose, and their reason. The scripted decisions and balance figures above provide seeds and expected ledger changes for those sessions.

## Targeted hunting and survey rotation

The new hunt fixtures use Root Flats seed 36 for a Channel opal and its Twin-coil reward, Local Ground seed 2 for the Rustseed standing reward, and Blackridge seed 11 for the Eclipse heart bounty. Reopening a three-echo scan produces the same choices. Only the claimed nest reaches the workbench.

In 1,600 matched fresh-cell Blackridge scans per tool, the Hand resonator revealed an Aurora crown five times. The Twin-coil revealed 17 and the Spectral array 45. On a separate Twin-coil run across 48 seeds, revisiting the same four cells on five successive outings dropped detection from 79% on the first outing to 23% on the fifth. Three outings on other grounds restored the cells and returned detection to 73% across that sample.

## Crew board and tally room

`node scripts/playtest-career.mjs --contracts` runs each fixer across 36 seeds and follows 12 fresh careers for each advancement path. All three paths reached the Archive Charter’s 75-standing threshold in all 12 runs. Harvest averaged 7 shifts and 255 coins. Survey averaged 18.8 shifts and 160 coins, reaching the threshold sooner in active time. A mixed path earned 223 coins across 8.6 shifts. These are scripted session results using the game’s harvest gestures and selected survey cells.

Meret Vale offered a share on 25 of 36 shifts. On nine of those shifts a qualifying pearl beat the 64-coin share at ordinary appraisal. Commodore Kest offered a share on 26 of 36 shifts. On three, a pearl beat the 85-coin alternative at appraisal. Dealer orders and collection goals can change the choice.

The first tally tuning often caught a careful touch drag when the second lamp moved faster than the pearl could follow diagonally. Slowing the sweep gave players time to read both gaps. The regression suite compares careful and rushed movement over fixed seeds at security 1, 3, and 5. The Chromium touch run checks rehearsal, a clean lift at security 5, a caught lift, a reload during an attempt, and both patron rewards. The tested caught attempt cost 29 standing on a shift that earned 15. An early-career test verifies that standing earned later repays any shortfall.
