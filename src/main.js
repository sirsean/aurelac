import { BOARD, TUNING, distance, point } from './geometry.js';
import {
  COATING_PATCHES, RUPTURE_DURATION, beginHarvestGesture, createHarvest, finishHarvestGesture, moveHarvestGesture,
  openBlisters, pearlIsClean, pearlSurface, storeHarvest,
} from './harvest.js';
import { beginGesture, continuePeel, createSpecimen, dryMembrane, exposed, moveGesture, peelIsWet } from './specimen.js';
import { COMMON_NODE, nodeCode, nodeFor } from './nodes.js';
import { beginSharpening, bladeDrag, createBlade, sharpenBlade } from './blade.js';
import { loadWorkbench, restoreWorkbench, saveWorkbench } from './save.js';
import { createRenderer, PEARL_REVEAL_DURATION } from './render.js';
import { createAppraisalView } from './appraisal-view.js';
import { createCollection } from './collection.js';
import { CHEMICALS, CONDITIONS, GRADES } from './career/content.js';
import { gradeOf, offerFor } from './career/economy.js';
import { acceptsDelivery } from './career/contracts.js';

export function startBench({ store, mode, effects, settings, onAscent }) {
  const params = new URLSearchParams(location.search);
  const playtest = params.get('playtest');
  const catchDrill = playtest === 'catch';
  const debug = params.get('debug') === '1';
  if (['starter', 'intact', 'catch'].includes(playtest)) document.documentElement.classList.add('playtest');

  const workbench = document.querySelector('.workbench');
  workbench.hidden = false;
  const controls = new AbortController();
  const port = document.querySelector('#open-port');
  port.hidden = false;
  const career = mode === 'career';
  const practice = mode === 'practice';
  const activity = career ? store.state.activity : null;
  const supplyShortages = new Set(activity?.working?.bench.supplyShortages);
  const drill = Object.hasOwn(GRADES, params.get('grade')) ? params.get('grade') : null;
  const replay = practice ? store.state.journal[params.get('find')] : null;
  const benchMargin = document.querySelector('#career-bench-margin');
  const supplies = document.querySelector('#bench-supplies');
  const reset = document.querySelector('#reset');
  if (!practice) {
    reset.textContent = 'Leave bench';
    document.querySelector('#node-select').hidden = true;
    document.querySelector('.bench-heading .eyebrow').textContent = activity.terms.name;
  }
  if (career || drill) {
    document.body.dataset.careerBench = '';
    benchMargin.hidden = !career;
  }
  if (practice) document.querySelector('.bench-heading .eyebrow').textContent = 'Practice bench';
  const canvas = document.querySelector('#specimen');
  const feedback = document.querySelector('#feedback');
  const note = document.querySelector('#bench-note');
  const tools = [...document.querySelectorAll('[data-tool]')];
  const guide = document.querySelector('#guide');
  const benchView = document.querySelector('.bench-view');
  const instrument = document.querySelector('.instrument');
  const tray = document.querySelector('.tool-tray');
  const pearlActions = document.querySelector('#pearl-actions');
  const lightButton = document.querySelector('#work-light');
  const closeButton = document.querySelector('#close-case');
  const appraisalPanel = document.querySelector('#appraisal');
  const appraisalHeading = document.querySelector('#appraisal-heading');
  const appraisalView = createAppraisalView(appraisalPanel);
  const nextNode = document.querySelector('#next-node');
  const appraisalTerms = document.createElement('p');
  appraisalTerms.className = 'career-appraisal-terms';
  appraisalTerms.hidden = !career;
  appraisalView.details.append(appraisalTerms, nextNode);
  const nodeSelect = document.querySelector('#node-select');
  const nodeId = document.querySelector('#node-id');
  const bladeFlat = document.querySelector('#blade-flat');
  const wipeLabel = document.querySelector('[data-wipe-label]');
  const wipeGlyph = document.querySelector('[data-wipe-glyph]');
  const rollGlyph = document.querySelector('[data-roll-glyph]');
  const collection = createCollection(document.querySelector('#collection'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = createRenderer(canvas, { debug, reducedMotion, onArtReady: () => {
    if (harvest.appraisal && !harvest.rupture) paintAppraisal(harvest.appraisal);
    collection.redrawArt();
    requestRender();
  } });
  let specimen = createSpecimen();
  let harvest = createHarvest();
  let blade = createBlade();
  let runId = null;
  let tool = 'blade';
  let gesture = null;
  let primary = null;
  let anchor = null;
  let frame = null;
  let dryingTimer = null;
  let revealStart = null;
  let storage = null;
  try {
    if (practice && !catchDrill && !replay && !drill) storage = {
      getItem: (key) => localStorage.getItem(`practice/${key}`),
      setItem: (key, value) => localStorage.setItem(`practice/${key}`, value),
    };
  } catch { /* Practice is available even without browser storage. */ }
  let hornPlayed = false;

  const materialCues = {
    cut: 'cut', 'blade-drag': 'drag', nick: 'tear', wet: 'spray',
    peeled: 'release', piece: 'release', tear: 'tear', 'dry-tear': 'tear', 'reverse-tear': 'tear',
    'cut-part': 'fold', 'blister-cut': 'fold', 'acid-nick': 'acid-leak', rupture: 'rupture',
    'blister-lifted': 'blister-out', 'pearl-revealed': 'blister-out',
    'blister-in-husk': 'grip-snag', seated: 'pearl-seat', rim: 'rim',
    'coating-wiped': 'wipe', 'coating-undercoat': 'wipe', 'pearl-clean': 'pearl-ready',
  };
  const toolChanges = new Set(['pearl-revealed', 'pearl-clean', 'seated', 'rim', 'tray', 'rupture']);

  const messages = {
    cut: 'Pink tissue is exposed. Sweep it with the diffuser.',
    nick: 'The blade nicked the membrane. Keep the next cut on the crease.',
    wet: 'The membrane shines where it is wet. Sweep toward any matte patches.',
    soaked: 'The fold is glossy and the edge has lifted.',
    dried: 'The sheen has faded. Wet the fold again before pulling.',
    husk: 'The flap caught on the husk. Extend the slit from either end.',
    dry: 'The matte fold feels brittle. Reapply diffuser.',
    angle: 'The fold bunches under the grip.',
    grab: 'Grab the raised pink edge.',
    peeled: 'The membrane is free. The carrom lobe is exposed.',
    piece: 'One section came free. Wet the next fold.',
    tear: 'The section tears and leaves a ragged remnant.',
    'dry-tear': 'The dry section tears and leaves a ragged remnant.',
    'reverse-tear': 'The bunched fold tears and leaves a ragged remnant.',
    swollen: 'The blister is swollen. Wait for the pale fold to return.',
    'cut-part': 'The cut holds. Continue when the blister settles.',
    'acid-nick': 'Acid leaked from a nick in the blister.',
    'blister-cut': 'The fold is free. Grip the blister and drag it past the lip.',
    'blister-attached': 'The fold still holds the blister.',
    'blister-in-husk': 'Drag the cut blister clear of the opening.',
    'pearl-revealed': 'The root pearl is exposed. Spray the coating with Fazer.',
    rupture: 'The blister ruptures. Gas escapes into the opening.',
    loss: 'The root pearl is gone.',
    fazer: 'Hold the spray on the amber goop until it turns green.',
    'coating-wiped': 'The treated coating is lifting off.',
    'coating-sticky': 'The amber coating is still sticky. Spray it with Fazer.',
    'coating-undercoat': 'More amber goop showed through. Spray that patch again.',
    'film-rolled': 'Fazer flows across the coating as the pearl turns.',
    'pearl-clean': 'The pearl is clean. Inspect it under the light or put it in the case.',
    seated: 'The pearl sits flat in the padded recess.',
    rim: 'The pearl rocks on the rim. Re-seat it before closing.',
    tray: 'Place the pearl in the padded recess.',
    'blade-drag': 'The husk bunches under the blade.',
    sharp: 'The blade draws cleanly again.',
  };

  const toolHints = {
    membrane: {
      blade: 'Trace the dark crease with the blade.',
      diffuser: 'Sweep the diffuser over the exposed pink tissue.',
      grip: 'Take the raised pink edge.',
      stone: 'Draw the blade back and forth along the stone.',
    },
    blisters: {
      blade: 'Cut a pale fold when the blister settles.',
      grip: 'Drag each cut blister clear of the opening.',
      stone: 'Draw the blade back and forth along the stone.',
    },
    pearl: {
      fazer: 'Hold or sweep Fazer slowly over the amber coating until it turns green.',
      wipe: 'Rub the green coating to lift it off.',
      roll: 'Roll the pearl to spread the Fazer that is already on it.',
      case: 'Lift the pearl into the padded recess.',
    },
    ruined: {},
    stored: {},
  };

  const benchDescriptions = {
    membrane: 'Overhead view of an Aurelac node',
    blisters: 'Exposed carrom blisters on the harvest bench',
    pearl: 'Root pearl and padded storage case',
    ruined: 'The ruptured Aurelac node on the harvest bench',
    stored: 'The appraisal view of the root pearl and its case',
  };

  function report(text) {
    if (feedback.textContent !== text) feedback.textContent = text;
    if (note.textContent !== text) note.textContent = text;
  }

  function lossReady(time = performance.now()) {
    return harvest.stage === 'ruined' && (reducedMotion || time - harvest.rupture.at >= RUPTURE_DURATION);
  }

  function render(time) {
    frame = null;
    if (revealStart !== null && time - revealStart >= PEARL_REVEAL_DURATION) {
      revealStart = null;
      report(messages['pearl-revealed']);
      updateTool(time);
    }
    const wasWet = peelIsWet(specimen);
    const drying = dryMembrane(specimen, time);
    if (wasWet && !peelIsWet(specimen)) report(messages.dried);
    if (gesture?.pull && !gesture.finished) reportInteraction(continuePeel(specimen, gesture, time), time);
    if (gesture?.sprayContact && moveHarvestGesture(harvest, gesture, gesture.last, time)) sprayFazer(time);
    const animating = renderer.draw(specimen, harvest, gesture, time, tool, revealStart);
    if (pearlActions.hidden && lossReady(time)) {
      report(messages.loss);
      updateTool(time);
    }
    if (animating || gesture?.pull?.settling || gesture?.sprayContact) requestRender();
    else if (drying) dryingTimer = setTimeout(requestRender, 65);
  }

  function requestRender() {
    if (workbench.hidden) return;
    clearTimeout(dryingTimer);
    dryingTimer = null;
    frame ??= requestAnimationFrame(render);
  }

  function updateTool(time) {
    const ruined = harvest.stage === 'ruined';
    const canRecord = lossReady(time);
    const revealing = revealStart !== null;
    const stage = revealing ? 'blisters' : harvest.stage;
    const clean = pearlIsClean(harvest);
    const activeRoll = Boolean((career || drill) && stage === 'pearl' && !clean);
    const options = { ...toolHints[ruined ? 'blisters' : stage] };
    if (!activeRoll) delete options.roll;
    if (!Object.hasOwn(options, tool)) tool = Object.keys(options)[0];
    instrument.dataset.stage = stage;
    instrument.toggleAttribute('data-active-roll', activeRoll);
    const appraised = harvest.stage === 'stored' && !harvest.rupture;
    benchView.hidden = appraised;
    canvas.setAttribute('aria-label', benchDescriptions[harvest.rupture ? 'ruined' : stage]);
    bladeFlat.setAttribute('opacity', String(bladeDrag(blade)));
    nodeSelect.value = String(specimen.seed);
    nodeSelect.disabled = catchDrill || !practice || Boolean(replay);
    nodeId.textContent = nodeCode(specimen.seed);
    tray.hidden = canRecord || Object.keys(options).length === 0;
    for (const button of tools) {
      button.hidden = !Object.hasOwn(options, button.dataset.tool);
      button.disabled = ruined || revealing || !practice && Boolean(store.problem);
      button.setAttribute('aria-pressed', String(button.dataset.tool === tool));
    }
    wipeLabel.textContent = clean ? 'Roll' : 'Wipe';
    wipeGlyph.toggleAttribute('hidden', clean);
    rollGlyph.toggleAttribute('hidden', !clean);
    pearlActions.hidden = stage !== 'pearl' && !canRecord;
    lightButton.hidden = stage !== 'pearl';
    lightButton.setAttribute('aria-pressed', String(harvest.light));
    closeButton.textContent = ruined ? 'Record loss' : 'Close case';
    closeButton.disabled = (!practice && Boolean(store.problem)) || (ruined ? !canRecord : harvest.placement === 'tray');
    appraisalPanel.hidden = harvest.stage !== 'stored';
    note.parentElement.hidden = harvest.stage === 'stored';
    nextNode.textContent = practice ? 'New practice harvest' : 'Continue';
    nextNode.disabled = !practice && Boolean(store.problem);
    drawMargin();
    drawSupplies();
  }

  function drawMargin() {
    if (!career) return;
    const run = store.state.activity;
    if (!run || run.id !== activity.id) return;
    if (run.kind === 'solo') {
      benchMargin.textContent = `${run.remaining} searches · Case ${run.cargo.length}/${store.state.capacity} · ${CONDITIONS[run.condition].name}`;
    } else if (run.quota) {
      benchMargin.textContent = `Crew bench · Specimen ${run.results.length + 1} / ${run.quota}`;
    } else {
      const seconds = Math.max(0, Math.ceil((run.endAt - Date.now()) / 1000));
      const time = seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : 'Last specimen';
      benchMargin.textContent = `${time} · ${run.results.filter(({ grade }) => grade !== 'ruined').length} delivered`;
      if (!seconds && !hornPlayed) {
        hornPlayed = true;
        effects.play('horn');
        feedback.textContent = 'The horn has sounded. Finish this last specimen.';
      }
    }
  }

  function drawSupplies() {
    const run = career ? store.state.activity : null;
    const chemical = Object.hasOwn(CHEMICALS, tool) ? tool : null;
    supplies.hidden = !chemical || !(run?.working || drill);
    if (supplies.hidden) return;
    const grade = drill ?? run.selected[chemical];
    const label = CHEMICALS[chemical];
    const { name, traits } = GRADES[grade];
    const trait = `<small>${traits[chemical]}</small>`;
    if (drill || run.kind !== 'solo') {
      supplies.innerHTML = `<span>${name} ${label} · ${drill ? 'Practice supply' : 'Crew issue'}${trait}</span>`;
      return;
    }
    const counts = run.packed[chemical];
    const options = Object.entries(counts).filter(([id, count]) => count || id === grade);
    supplies.innerHTML = `<div><label for="supply-grade">${label}</label>${trait}</div><select id="supply-grade" aria-label="${label} grade">
      ${options.map(([id, count]) => `<option value="${id}" ${id === grade ? 'selected' : ''}>${GRADES[id].name} · ${count} left</option>`).join('')}
      </select>`;
    supplies.querySelector('select').addEventListener('change', ({ target }) => {
      finishGesture();
      if (commit({ type: 'selectGrade', id: runId, chemical, grade: target.value })) effects.play('kit-load');
    });
  }

  function commit(action) {
    try {
      store.dispatch(action);
      return true;
    } catch (error) {
      report(error.message);
      return false;
    }
  }

  function applicationFor(chemical) {
    if (!(career || drill) || !Object.hasOwn(CHEMICALS, chemical)) return undefined;
    const grade = drill ?? store.state.activity?.selected[chemical];
    if (!grade) return undefined;
    const application = crypto.randomUUID();
    return {
      grade: GRADES[grade],
      remaining: chemical === 'diffuser' ? GRADES[grade].diffuserBudget : GRADES[grade].sprayBudget,
      take() {
        if (drill) return true;
        const run = store.state.activity;
        if (run?.kind === 'solo' && !run.packed[chemical][grade]) {
          effects.play('pump-empty');
          if (Object.values(run.packed[chemical]).some(Boolean)) {
            report(`${GRADES[grade].name} ${CHEMICALS[chemical]} is empty. Switch grades.`);
          } else {
            supplyShortages.add(chemical);
            report(`No ${CHEMICALS[chemical]} left in the kit.`);
          }
          return false;
        }
        return commit({ type: 'dose', id: runId, chemical, grade, application });
      },
    };
  }

  function benchSnapshot() {
    const snapshot = { version: 1, clock: performance.now(), wall: Date.now(), id: runId, specimen, harvest, blade, settings };
    if (supplyShortages.size) snapshot.supplyShortages = [...supplyShortages];
    return snapshot;
  }

  function persist() {
    if (!runId) return;
    const bench = benchSnapshot();
    if (practice) saveWorkbench(storage, bench, bench.clock, bench.wall);
    else if (!harvest.appraisal) commit({ type: 'saveBench', id: runId, bench });
  }

  function finishGesture() {
    const worked = Boolean(gesture);
    const pointers = [primary, anchor];
    primary = null;
    anchor = null;
    gesture = null;
    for (const pointer of pointers) {
      if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    }
    if (worked) {
      bladeFlat.setAttribute('opacity', String(bladeDrag(blade)));
      persist();
    }
    requestRender();
  }

  function startNode(seed) {
    finishGesture();
    revealStart = null;
    const node = nodeFor(seed);
    const layoutSeed = replay?.layoutSeed ?? (drill ? 11805 : catchDrill ? undefined : Math.floor(Math.random() * 0x100000000));
    specimen = createSpecimen({ ...replay, seed: node.seed, layoutSeed });
    if (catchDrill) {
      specimen.cut.fill(true, 22, 44);
      specimen.attachments.slice(0, TUNING.attachmentsPerSection).forEach((item) => { item.wetness = 1; });
      specimen.wetnessTime = performance.now();
    }
    const undercoatPatch = !drill && Math.random() < 1 / 3 ? Math.floor(Math.random() * COATING_PATCHES.length) : -1;
    const pattern = drill ? 11805 : Math.floor(Math.random() * 0x100000000);
    harvest = createHarvest(node.seed, replay ?? { undercoatPatch, pattern });
    runId = crypto.randomUUID();
    tool = catchDrill ? 'grip' : 'blade';
    feedback.textContent = catchDrill ? messages.soaked : 'The specimen is intact.';
    note.textContent = toolHints[harvest.stage][tool];
    renderer.clearMotion();
    updateTool();
    persist();
    requestRender();
  }

  function toBoard(event, rect) {
    return point(
      (event.clientX - rect.left) * BOARD.width / rect.width,
      (event.clientY - rect.top) * BOARD.height / rect.height,
    );
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || revealStart !== null || !practice && store.problem) return;
    effects.activate();
    const location = toBoard(event, canvas.getBoundingClientRect());
    if (primary === null) {
      const next = tool === 'stone'
        ? beginSharpening(location)
        : harvest.stage === 'membrane'
          ? beginGesture(specimen, tool, location, event.timeStamp, blade, applicationFor(tool))
          : beginHarvestGesture(harvest, tool, location, blade, event.timeStamp, applicationFor(tool));
      if (!next) {
        if (tool === 'grip' && !exposed(specimen) && specimen.cut.some(Boolean)) report(messages.grab);
        return;
      }
      gesture = next;
      primary = event.pointerId;
      if (next.diffusing) reportInteraction('wet', event.timeStamp);
      if (next.sprayContact) sprayFazer(event.timeStamp);
    } else if (harvest.stage === 'membrane' && gesture?.tool === 'grip' && anchor === null
        && distance(location, point(197, 207)) <= TUNING.pinRadius) {
      anchor = event.pointerId;
      gesture.pinned = true;
    } else {
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    requestRender();
  });

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== primary || !gesture || !practice && store.problem) return;
    const rect = canvas.getBoundingClientRect();
    const samples = event.getCoalescedEvents?.();
    const membrane = harvest.stage === 'membrane';
    let result = null;
    for (const sample of samples?.length ? samples : [event]) {
      const location = toBoard(sample, rect);
      const event = gesture.tool === 'stone'
        ? sharpenBlade(blade, gesture, location)
        : membrane
          ? moveGesture(specimen, gesture, location, sample.timeStamp)
          : moveHarvestGesture(harvest, gesture, location, sample.timeStamp);
      if (event === 'coating-undercoat') result = event;
      else if (event && result !== 'coating-undercoat' && (event !== 'swollen' || !result)) result = event;
    }
    if (gesture.tool === 'stone') {
      if (result) effects.play('stone');
      if (result === 'sharp') report(messages.sharp);
    } else if (membrane) {
      reportInteraction(result, event.timeStamp);
    } else if (result === 'fazer') {
      sprayFazer(event.timeStamp);
    } else if (result) {
      reportHarvestInteraction(result);
    }
    requestRender();
  });

  function sprayFazer(time) {
    effects.play('fazer');
    renderer.splash(gesture.sprayContact, time, 'fazer');
    report(messages.fazer);
  }

  function reportHarvestInteraction(result) {
    if (result === 'blister-attached') {
      if (!gesture.snagged) effects.play('grip-snag');
      gesture.snagged = true;
    } else if (materialCues[result]) effects.play(materialCues[result]);
    if (result === 'pearl-revealed' && !reducedMotion) {
      revealStart = performance.now();
      report('The last blister comes free.');
      updateTool();
      return;
    }
    if (result === 'blister-lifted') {
      const left = harvest.blisters.filter(({ removed }) => !removed).length;
      report(left === harvest.blisters.length - 1
        ? `The pearl is showing through. ${left} blisters left.` : `The blister is out. ${left} left.`);
    } else report(result === 'rupture' && lossReady() ? messages.loss : messages[result]);
    if (result === 'rupture') finishGesture();
    if (toolChanges.has(result)) updateTool();
  }

  function reportInteraction(result, time) {
    const pull = gesture.pull;
    const caught = !gesture.finished && pull?.catch && pull.load >= 0.14;
    if (result === 'cut' && gesture.bunch > 0.18) effects.play('drag');
    else if (materialCues[result]) effects.play(materialCues[result]);
    else if (caught && !gesture.caught) effects.play('grip-snag');
    gesture.caught = Boolean(caught);
    if (result === 'peeled' || result === 'piece') {
      renderer.detach(pull);
      const damaged = result === 'peeled' && specimen.attachments.some(({ state }) => state === 'torn');
      report(damaged ? 'Carrom lobe exposed. Ragged remnants remain.' : messages[result]);
    } else if (result === 'tear' || result === 'dry-tear' || result === 'reverse-tear') {
      renderer.detach(pull, true);
      report(exposed(specimen) ? 'The last section tears. The carrom lobe is exposed with ragged remnants.' : messages[result]);
    } else if (caught) {
      report(messages[pull.catch]);
    } else if (result === 'wet') {
      renderer.splash(gesture.wetContact, time);
      report(peelIsWet(specimen) ? messages.soaked : messages.wet);
    } else if (result === 'cut' || result === 'nick' || result === 'blade-drag') {
      report(messages[result]);
    }
    if (harvest.stage === 'membrane' && exposed(specimen)) {
      openBlisters(harvest, specimen, time);
      if (harvest.stage === 'blisters') report(`${feedback.textContent} ${harvest.blisters.length} blisters.`);
      updateTool();
    }
  }

  function endPointer(event) {
    if (event.pointerId === primary) {
      if (event.type === 'pointerup') {
        effects.activate();
        if (gesture.tool === 'fazer') {
          moveHarvestGesture(harvest, gesture, toBoard(event, canvas.getBoundingClientRect()), event.timeStamp);
        }
        const result = finishHarvestGesture(harvest, gesture);
        if (result) reportHarvestInteraction(result);
      }
      finishGesture();
    } else if (event.pointerId === anchor) {
      anchor = null;
      gesture.pinned = false;
      if (gesture.pull) gesture.pull.pinned = false;
      requestRender();
    }
  }

  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, endPointer);
  }

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('blur', finishGesture);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) finishGesture();
  });

  function selectTool(next) {
    effects.activate();
    if (next === tool || !Object.hasOwn(toolHints[harvest.stage], next)) return;
    finishGesture();
    tool = next;
    effects.play('tool-pick');
    updateTool();
    note.textContent = tool === 'wipe' && pearlIsClean(harvest)
      ? 'Roll the clean pearl under the work light.'
      : toolHints[harvest.stage][tool];
  }

  function onBenchPress(button, press) {
    let touchRelease = -Infinity;
    button.addEventListener('click', (event) => {
      const touchClick = event.pointerType ? event.pointerType === 'touch' : event.detail > 0;
      if (!touchClick || event.timeStamp - touchRelease > 500) press();
    });
    button.addEventListener('pointerup', (event) => {
      // Chromium can suppress the synthetic click when a tap follows a quick swipe.
      if (event.pointerType !== 'touch' || !event.isPrimary || button.disabled) return;
      const target = document.elementFromPoint(event.clientX, event.clientY);
      if (button.contains(target)) {
        touchRelease = event.timeStamp;
        press();
      }
    });
  }

  for (const button of tools) onBenchPress(button, () => selectTool(button.dataset.tool));

  nodeSelect.addEventListener('change', () => startNode(Number(nodeSelect.value)));
  function leaveBench() {
    finishGesture();
    if (!practice && store.problem) return;
    if (ascentScheduled) return;
    location.assign(store.state.slingback?.run ? (store.state.activity ? '?view=field' : '?view=receipt') : '?view=freighter');
  }
  reset.addEventListener('click', () => {
    if (practice) startNode(specimen.seed);
    else leaveBench();
  });
  port.addEventListener('click', leaveBench);
  nextNode.addEventListener('click', () => {
    if (!practice) return leaveBench();
    startNode(specimen.seed);
    nodeSelect.focus();
  });
  onBenchPress(lightButton, () => {
    effects.activate();
    harvest.light = !harvest.light;
    effects.play('work-light');
    if (harvest.light && !pearlIsClean(harvest)) {
      report('The work light shows coating still on the pearl.');
    }
    updateTool();
    persist();
    requestRender();
  });
  function paintAppraisal(appraisal) {
    appraisalPanel.toggleAttribute('data-loss', Boolean(harvest.rupture));
    document.querySelector('#appraisal-node').textContent = nodeCode(specimen.seed);
    appraisalView.show(harvest.intrinsic, { ...appraisal, surface: appraisal.surface ?? pearlSurface(harvest) });
    if (activity?.kind === 'solo') appraisalTerms.textContent = appraisal.outcome === 'Ruined'
      ? 'Case slot remains empty.' : `Dealer value · ${offerFor(appraisal)} coins`;
    else if (activity?.kind === 'crew') {
      const grade = gradeOf(appraisal);
      appraisalTerms.textContent = grade === 'ruined' ? 'Loss recorded for the crew.'
        : acceptsDelivery(activity.terms, grade) ? `Delivered to ${activity.terms.name} · ${grade} condition`
          : `${grade} condition · below the crew’s delivery standard`;
    }
  }

  function showAppraisal(appraisal) {
    paintAppraisal(appraisal);
    report(appraisal.observation);
    updateTool();
  }

  onBenchPress(closeButton, () => {
    if (harvest.stage === 'ruined' && !lossReady()) return;
    effects.activate();
    finishGesture();
    const appraisal = storeHarvest(harvest);
    if (!appraisal) return;
    harvest.light = !harvest.rupture;
    const saved = practice || commit({ type: 'finish', id: runId, bench: benchSnapshot() });
    if (saved && appraisal.outcome !== 'Ruined') effects.play('case');
    showAppraisal(appraisal);
    appraisalHeading.focus();
    persist();
  });

  document.querySelector('#open-collection').addEventListener('click', () => {
    finishGesture();
    collection.show(Object.values(store.state.pearls).filter(({ status }) => status === 'kept').reverse());
  }, { signal: controls.signal });
  document.querySelector('#open-guide').addEventListener('click', () => {
    finishGesture();
    guide.showModal();
  }, { signal: controls.signal });

  new ResizeObserver(([entry]) => {
    if (!entry.contentRect.width) return;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    const width = Math.max(1, Math.round(entry.contentRect.width * dpr));
    const height = Math.max(1, Math.round(entry.contentRect.height * dpr));
    if (width === canvas.width && height === canvas.height) return;
    finishGesture();
    canvas.width = width;
    canvas.height = height;
    requestRender();
  }).observe(canvas);

  const saved = practice ? loadWorkbench(storage, performance.now())
    : restoreWorkbench(structuredClone(activity.working.bench), performance.now());
  if (saved) {
    ({ id: runId, specimen, harvest, blade } = saved);
    Object.assign(settings, saved.settings);
    updateTool();
    if (harvest.appraisal) showAppraisal(harvest.appraisal);
    else if (harvest.stage === 'ruined') report(lossReady() ? messages.loss : messages.rupture);
    else report(specimen.cut.some(Boolean) ? 'Harvest resumed.' : 'The specimen is intact.');
    requestRender();
  } else {
    if (practice) startNode(replay?.seed ?? COMMON_NODE.seed);
    else report('The saved specimen could not be opened. Return to port to review it.');
  }
  effects.setAmbience('bench');

  for (const name of ['sound', 'haptics']) {
    const input = document.querySelector(`#${name}`);
    input.checked = settings[name];
    input.addEventListener('change', () => {
      if (practice || commit({ type: 'preferences', name, value: input.checked })) settings[name] = input.checked;
      else input.checked = settings[name];
      if (name === 'sound') effects.activate();
      if (practice) persist();
    }, { signal: controls.signal });
  }
  document.querySelector('#haptics-option').hidden = !navigator.vibrate;
  const marginTimer = career && setInterval(drawMargin, 250);
  let ascentScheduled = false;
  const unsubscribe = career && store.subscribe(() => {
    updateTool();
    if (!ascentScheduled && (store.state.slingback?.arrival || store.state.slingback?.run?.ticket)) {
      ascentScheduled = true;
      effects.play('horn');
      setTimeout(() => {
        unsubscribe();
        controls.abort();
        clearInterval(marginTimer);
        cancelAnimationFrame(frame);
        clearTimeout(dryingTimer);
        workbench.hidden = true;
        port.hidden = true;
        delete document.body.dataset.careerBench;
        onAscent();
      }, 950);
    }
  });
}
