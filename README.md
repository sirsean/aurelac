# Aurelac

A prospecting career set on Bakhroma Green. Load a parcel pod on the freighter, choose ground or book a shift at port, and extract **root pearls** on the overhead harvest bench. Sell or retain finds, build a kit, and earn invitations through crew work. Practice has its own bench and tool state.

## Run the bench

Use Node 22.12 or later.

```sh
npm ci
npm run dev
npm test
npm run build
```

While the dev or preview server is running, use `npm run test:browser` to exercise pointer and touch input in Chromium. The test uses the installed system Chromium when available. Otherwise run `npx playwright install chromium` or set `AURELAC_CHROMIUM` to a browser binary. Set `AURELAC_TEST_URL` to test a published build. Screenshots go to the ignored `playtest-results/` directory.

## Play the career

The opening freighter offers four **Slingback** manifests. Equip a pod, sign a manifest and drop to Bakhroma Green with a 32-unit pickup window. Most drops fit three or four harvests. There is no wall-clock deadline on the bench. Pods already in flight retain their original window. The pickup lamps advance as you book passage, scan, or commit a specimen. When the last passage closes with time left, a final harvest tally or Dealer dispatch haul holds the pod for settlement. The second pass takes your pod back to Central and files your score in the ship’s local flight log. The freighter also has a practice bench with separate saves and no expedition rewards.

**Ship locker.** Tools and coins stay safe in orbit unless you pack them. Start with three mounts and up to 90 coins. Each drop resets surface standing to the pod’s allowance, starts with free tools and clears the chemical locker. The ship account and flight log live on this browser. The ship buys returning pearls and credits the purse. Rare and exceptional pearls earn 25% above ordinary appraisal, rounded to the nearest coin. Independent cargo pays 30 coins at docking per full solo case of at least four delivered to port. Selling the pearls later preserves that payment. Dealer dispatch pays 18 coins per filled order at docking. The extracted-value score excludes the original stake, scrap and docking fees.

**Wear and replacement.** Each mounted upgrade wears once per Slingback with at least one outing. Tools work through their last drop and break at pickup. Gear bought or found during a flight starts with full life next time. Sharpening and battery charges are separate. Basic gear is always available. Case and kit upgrades rebuild the fitted frame. The ship keeps the fresher of duplicate tools and pays 25% of list price for the spare, rounded down. Shipyard plans survive breakage, abandonment and spores, so rebuilding a commission costs half the original price.

**Weigh station.** Each refit adds 1 kg of return capacity, from 9 to 17 kg. The specimen manifest adds a 5 kg rack reserved for pearls. Small and medium packed pearls weigh 1 kg each, large pearls weigh 2 kg. Coins, basic tools, worn-out equipment and rewards issued in orbit travel free. Before pickup you can sell excess pearls at port. During early boarding or automatic pickup an overweight pod waits at the scales. Try the two packing suggestions or toggle items individually. The preview recalculates the payout, score and job from the selected freight. Leaving gear, salvage or pearls becomes permanent when you confirm launch. Reloading restores the ticket.

**Progression.** Score at least 50 to earn a seal. The signed manifest has a separate bonus job worth another seal and a piece of hardware. Each seal pays 22 coins. Partial bonus jobs resume when you sign the same manifest again. Only distinct kinds count toward a variety target. Standing is checked at pickup. The main score always covers just the current flight. Three missed jobs scoring at least 50 on the same manifest trigger a quota review. After twelve jobs on a manifest, paired master jobs rotate. Pay for eight permanent refits to carry more and start with better standing. Shipyard commissions unlock at refits four, five and seven. The independent berth lets you buy a permanent stake in each line of work.

**Roads.** The outfitter receives a different shipment each drop. A receiver reads all return routes for a single departure. Changing instruments draws on the same battery. Use protection, burn 9 units on a detour or accept a loss. Spores destroy the most valuable deployed tool. Bandits take the best pearl on that outing or demand 55% of the purse. With cargo, they refuse payments below 15 coins. Local Ground and crew convoys are safe. Land a pearl from a marked wreck to recover a tool. Leave room to carry it home.

Run `npm run test:freight-browser` against a running server for the mobile locker, map, damage and settlement checks. Run `npm run test:payload-browser` for last-pull overload, cargo selection and launch. The [economic balance report](docs/payload-economy.md) compares the revised loop with the [original 50-flight playtest](docs/freighter-playtest.md).

The [short-flight playtest](docs/short-slingbacks.md) covers 150 careers, a separate learning experiment and the timing model. The original calibration is recorded in [slingback-time-units.csv](docs/slingback-time-units.csv). Run `npm run test:slingback-browser` to exercise detachment, the pickup lamps, launch, and the flight log through the touch UI.

From port, choose **Solo**, **Local Ground**, and **Depart**. Search, inspect the first node, then harvest and pack the pearl. Review the return receipt and take the haul to the dealer. The first pristine broad pearl can fund the second case slot.

The **Contracts** board rotates on return from solo and crew work. Harvest fixers issue supplies and set terms for volume, clarity, or rarity. Survey fixers provide a resonator and pay for the traces you report. A harvest receipt lists the haul and any patron’s share you earned. Before your next outing you may try once to slip a pearl past the tally lamps. Rehearsals carry no stake. A real attempt gives up an open patron’s offer, and getting caught costs more standing than the shift earned.

The passage chart starts with five destinations. The Channel permit adds Black Channel at 40 standing. Local Ground uses a 3 × 3 grid, Root Flats and Deep Folds use 4 × 4 grids, and the chartered grounds use 5 × 5 grids. Vermilion Shelf opens at 10 standing and Blackridge at 24. Root beds improve detection and ridges favor rare echoes. A cell adds two bands of wear whenever it is scanned, up to four. Each four scans on other grounds remove one band. The Outfitter's resonators improve detection and can reveal several candidates from one scan.

The Dealer posts several orders at once. **Hunt** pins an order and opens its recommended grounds on the chart. Echoes narrow the search before the pearl's kind and extraction quality are confirmed at appraisal. Orders can pay a markup, a fixed bounty, standing, or a tool. A tool order pays its listed coin equivalent if the tool is already owned.

The starter supply kit holds 4 doses of each chemical. Buy kits for 8, 12, or 18 doses at the Outfitter. Each upgrade raises the number of free Basic doses at passage. The grade comparison shows how Standard and Premium change the wetting, drying, and spray window, and links to the practice bench.

The version 2 career snapshot is under `aurelac.career.v2`. On first load it imports the previous bench's owned pearls, settings, blade wear, and any unfinished specimen. Original keys are preserved. Pre-Slingback careers remain archived. Older flights in progress can return their equipment and earnings. Already sealed scores remain unchanged. Career spending and settlement commit with their resulting gear, cargo, wallet, or standing in one snapshot. Career writes use Web Locks in current browsers. One tab holds the writer lock and every write checks the revision. Practice and the practice replay links use separate working state.

[freight.js](src/career/freight.js) validates equipment, reserves the load and settles the ship account. [payload.js](src/career/payload.js) weighs return freight and computes the same quote for the preview and the actual launch. [roads.js](src/career/roads.js) commits route hazards and resolves the return crossing. [riders.js](src/career/riders.js) defines the bonus ladders. [equipment.js](src/career/equipment.js) defines receivers, guards and transport.

Content is tuned in [src/career/content.js](src/career/content.js). Routes, conditions, nest presentations, supply grades, gear, and contracts have stable IDs. [contracts.js](src/career/contracts.js) handles posting rolls and shift compensation. [lift.js](src/career/lift.js) defines the tally game and replays the input when settling a real attempt. [economy.js](src/career/economy.js) covers appraisal valuation and dealer order eligibility. [model.js](src/career/model.js) owns the validated career actions, while [store.js](src/career/store.js) owns migration and atomic browser saves. The bench takes a committed encounter and returns a terminal appraisal to the career.

The 14 pearl kinds and their values live in [pearls.js](src/career/pearls.js). [survey.js](src/career/survey.js) defines resonators, terrain, and recovery. Route pearl pools and dealer requests live in [content.js](src/career/content.js). Existing career saves retain their open order, collection, and active specimen, and start with a Hand resonator and fresh survey charts.

Run `npm run test:career-browser` alongside the regular harvest regression suite. The scripted touch route takes a fresh file from port to a paid shift. `npm run test:crew-browser` checks survey, honest shares, and winning and losing the tally game. `node scripts/playtest-career.mjs --story --profiles --contracts` compares route, loadout, and contract decisions. The [fixture deck and playtest notes](docs/career-playtest.md) contain the balance results and reproducible story. [Career implementation plan](https://chatgpt.com/space/page_ae5061c107b48191bab5a4b851f7f392)

## Code layout

- The incision lips and tools share a seed-derived crease and ordered attachments. The same layout also places the blisters inside the opening. [geometry.js](src/geometry.js)
- Cut, wetness, peel, and tear are derived from input positions. Specimen data is independent of browser state and rendering. [specimen.js](src/specimen.js)
- Seeded blister placement and timing live in [blisters.js](src/blisters.js). The harvest model handles the blade trace, coating, placement and appraisal. The renderers use the same fold and coating geometry, and rotate local damage with the clean pearl. [harvest.js](src/harvest.js) · [harvest-render.js](src/harvest-render.js) · [pearl-render.js](src/pearl-render.js)
- The renderer clips deeper tissue to the opening and animates recoil. Append `?debug=1` to see opening width, hit regions, and pull load. [render.js](src/render.js)
- Curated specimen geometry, intrinsic pearl properties, and blister timing live in node profiles. Blade wear is shared across harvests. The save module restores the active bench and appends one collection record per successful run. [nodes.js](src/nodes.js) · [blade.js](src/blade.js) · [save.js](src/save.js)
- The browser controller handles tool selection, pointer capture, cancellation, resizing, and the field guide. It maps CSS pixels to the tray, even when a finger moves past the canvas. [main.js](src/main.js)
- Tool feedback plays ElevenLabs recordings and uses the browser vibration API where available. [feedback.js](src/feedback.js)

The source pages define the milestone gates, the inked specimen art, and the in-world terminology and order of operations. [Gameplay specification](https://chatgpt.com/space/page_6c29719eb03c81918cc830afdc78cc83) · [Art direction](https://chatgpt.com/space/page_963f32e48dd08191b1b68d933026e251) · [Prospecting guide](https://chatgpt.com/space/page_4b477d5814148191b38d358d447f4819)

## Field manual artwork

The generated WebP illustrations live in [public/art](public/art). Each husk is a transparent, tightly cropped plate selected by the node profile. The canvas centers it over the shared work area, draws the live incision and tissue inside the husk silhouette, and lets detached pieces travel over the bench. Check the original crease and several generated layouts on all three nodes when replacing a husk. The raw material textures sit under the live wetness, blister, coating, and damage rendering.

The guide uses the nest cutaway and broad husk. The appraisal uses the case line drawing and renders the actual pearl from the run, including its color, inclusions, and surface damage.

The original Green Moon Regular OTF by Jay Lucien supplies the A in the masthead mark, guide lettering, and stamps. The mark is a generated print design with the font glyph rasterized over the red disc. The browser-tab versions are 16 px and 32 px PNGs of the same mark. Barlow keeps titles, controls, and game numbers readable. The fonts and the Barlow license are bundled in [public/fonts](public/fonts). [Green Moon art direction](https://chatgpt.com/space/page_963f32e48dd08191b1b68d933026e251)

The canvas fits the space between the specimen selector and tool dock. The dock reserves the finishing row for all stages and moves alongside the board on short, wide screens. The pearl reveal is a presentation transition. Saves resume directly at the prep bench after the final blister, and reduced motion uses the same immediate handoff.

## Generate game audio

Bind `ELEVENLABS_API_KEY` as a secret in the generation environment with Sound Effects access. Generate one cue to try the key, or generate the complete set.

```sh
npm run audio:generate -- fold
npm run audio:generate
```

The generator writes MP3s to `public/audio/` and updates `src/audio-library.json`. Existing clips are reused by default. To replace a particular clip, run `npm run audio:generate -- --replace fold`. Commit the audio and catalog together. The browser mixes the bundled recordings and crossfades ambience between the freighter, port, field, and bench. The pod’s engine bed rises with turbulence. [ElevenLabs Sound Effects API](https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert)

## Deploy to Cloudflare

Authenticate Wrangler with access to Workers and Custom Domains on `sirsean.me`. Check out the branch you intend to deploy, then run `npm run deploy -- <branch>`. The script builds static assets and uses a different Worker for each branch.

- `main` uses `aurelac.sirsean.me`.
- `peel-prototype` uses `peel-prototype.aurelac.sirsean.me`.
- `complete-harvest` uses `complete-harvest.aurelac.sirsean.me`.
- `specimens-and-collection` uses `specimens-and-collection.aurelac.sirsean.me`.
- `workbench-tuning` uses `workbench-tuning.aurelac.sirsean.me`.
- Other branches use the same preview scheme. Names that need normalization get a stable hash suffix so similarly named branches deploy independently.

Cloudflare manages DNS and certificates for these exact Worker Custom Domains. Deployments are explicit.

## Prototype playtest

Run `/?playtest=catch` on a portrait phone with first-time players. It opens the same short incision and wet curl for everyone, with Grip selected and captions hidden. Tap Reset node just before handing over the phone. Ask, “Can you expose the orange lobe without leaving pink tissue behind?” Record what they think is holding the flap and whether they extend or rewet the opening unaided. This scenario uses temporary progress. Use `/?playtest=intact` for the separate closed-husk check and note how they find the crease. The earlier `/?playtest=starter` link opens the same caption-free intact bench.

The proposed gate is at least three uncoached recoveries among five new players. Record device, browser, whether they used one or two fingers, and any missed grab. Show a clean section and a tear separately and ask which left tissue behind.

### Verification on 2026-11-26

The model suite covers short-slit recovery from either end, dry catches, outward pulls, localized remnants, nicks, and sparse versus dense input sampling. Chromium 156 was exercised at 1280 × 900 with mouse input, at a narrow 320 × 640 viewport, and at 390 × 844 and 375 × 800 with touch emulation. The browser test completed a clean peel, interrupted a two-finger gesture, forced a tear, resized mid-stroke, and completed the damaged peel without resetting. A manual run on the published starter bench still caught after the first extension. Cutting the opposite end and rewetting the margin freed the flap. Fresh-player results and physical-phone performance are pending.

The diffuser splashes on the exposed membrane. The sheen weakens as the fold dries, and the lip settles. Each section has its own exposed fold to wet. A fully soaked fold starts falling below the safe wetness threshold after about six seconds. A steady pull in the direction of the raised curl releases one section. The fold bunches under a wrong-way tug and tears if the pull continues hard enough. A sharp yank or a pull on a brittle fold also leaves a ragged remnant.

Model tests cover the closed start, one section per grip, timed drying and refreshing, and clean and torn pulls in both directions. Browser checks exercise the closed start and reset, the fade and dry tear, recovery after a wrong-way tear, and three clean sections with mouse and emulated touch.

## Complete harvest

Four to seven carrom blisters surround the root pearl. Trace each pale fold end to end at its own angle. Its length varies and the bright edge fades as the tissue tightens. Each blister swells on an independent, irregular rhythm. Pausing preserves the cut. A cut blister follows Grip and stays out when released clear of the opening. Each removal exposes more of the pearl inside the husk.

Fazer gradually treats the sticky amber coating while the spray is held over it or swept across it. The goop turns green when Wipe can lift it. Some pearls have a thicker patch that reveals more amber goop as the treated surface comes off. That patch needs another spray and wipe. Once clean, the pearl can be rolled under the work light so a nick's local acid haze rotates into view. The case appraisal records size, amber depth, and clarity. Residual coating and closing on the rim can lower the appraisal.

If a blister ruptures, the cutting bench stays in view. The torn tissue deflates, gas spreads out from the cut, and the exposed pearl softens into residue in the husk. Record loss appears when the scene settles, about five and a half seconds after the tear. With reduced motion, the bench shows the aftermath immediately.

Chromium 156 completed pristine, flawed, and ruined harvests on BG–107. Checks covered the five angled cuts, dragging a blister clear, spraying and wiping the pearl in stages, and the closed-start peel with mouse and emulated touch.

## Specimens and repeat harvests

Select the broad, small, or rare node at the top of the tray. Shape, pearl size, intrinsic amber and clarity, and blister placement vary by node. The rare node has a shorter settled window and a subtler fold. The starting properties determine pearl size and amber depth. Handling and damage affect the clarity appraisal.

Each fresh crease can arch, hook to one side, reverse through an S or follow a scalloped wave. Its tilt, depth and skew vary. The peel has two to four sections. Section length affects how far you need to pull. The exposed curl shows the pull direction and angle. Reloading retains the layout and existing tissue state. Reset node starts a fresh layout for the selected node type.

The broad node yields honey amber, the small node cloud white, and the rare node smoky violet. Inclusions vary by harvest. The Work light brings out the color within the stone, and reflections shift across its faces as it rolls. The rounded shapes, cloudy translucency, and amber inclusions draw on the film's practical props. [Aurelac case trailer still and prop photos](https://sionnachstudios.com/prospect-behind-the-scenes-part-one-aurelac-case/)

The Blade gradually dulls through repeated cuts. When the husk starts to bunch, select Stone and draw the blade back and forth on it. Reloading the bench preserves the incision, damage, harvest stage, and blade condition. The membrane continues drying while the bench is closed. Collection shows stored pearls at a common scale in a specimen tray. Open a pearl to inspect its source node, appraisal, and recorded surface details. Earlier entries retain their measurements and written observations. Ruined pearls appear in the loss appraisal.

Sound and Haptics start on when no preference is saved. Toggle them independently in the Field guide. The bench remembers both choices in the current browser, and vibration is available on supported devices.

### Workbench tuning playtest

1. Have players complete a broad-node harvest on the standard bench. Ask what signaled readiness for the next tool. If they get a flawed appraisal, have them point to the action that caused it.
2. Once they know the tools, give them a rare node. Ask what changed in the fold just before the cut and what they would do after a missed cut. Watch for repeated strokes on swollen tissue, difficulty seating the pearl, or trouble reaching tools.
3. Compare one-handed and two-finger peels on a small and a larger phone. Try one run with Sound and Haptics on and one with both off. Swap the order between players. Ask which cues they could distinguish by touch or sound and which cues they still noticed with feedback off.
4. After repeat harvests, observe when players first notice blade drag, whether they choose Stone on their own, and whether the same damaged specimen still feels playable after sharpening.

Record the device, browser, feedback settings, node, first missed or repeated action, and what the player tried next. Physical-phone and fresh-player observations are pending.

### Workbench checks on 2026-11-27

Chromium 156 verified the caught-peel recovery, one- and two-finger releases, blade drag and sharpening, pristine and damaged appraisals, and feedback toggles at desktop and phone widths. A separate 320 × 640 touch run cut all five rare blisters with sound and haptics off, inspected the pearl, and recovered a rim placement before closing the case on a pristine 27 mm pearl.

All 288 simulated peels finished cleanly with the same moderate input at 30, 60, and 120 samples per second, with and without pinning. One 90-frame Chromium sample at 375 px wide, device pixel ratio 3, and 4× CPU throttling measured five frames over 20 ms before caching the membrane grain and zero after. These checks used browser emulation.
