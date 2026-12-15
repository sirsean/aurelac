import './style.css';
import './career/career.css';
import './career/contracts.css';
import './career/slingback.css';
import './career/freight.css';
import { updateSlingbackGauge } from './career/slingback-view.js';
import { slingbackView } from './career/slingback.js';
import { openCareerStore } from './career/store.js';
import { createFeedback, createFeedbackSettings } from './feedback.js';

const params = new URLSearchParams(location.search);
const store = await openCareerStore();
const gauge = document.querySelector('#slingback-gauge');
const updateGauge = () => updateSlingbackGauge(gauge, store.state);
updateGauge();
store.subscribe(updateGauge);
const alert = document.querySelector('#career-save-status');
const retry = alert.querySelector('button');
function showSaveStatus() {
  alert.hidden = !store.problem;
  alert.querySelector('p').textContent = store.problem;
}
store.subscribe(showSaveStatus);
retry.addEventListener('click', async () => {
  retry.disabled = true;
  await store.retry();
  retry.disabled = false;
});
showSaveStatus();

const mode = params.get('bench');
const view = slingbackView(store.state, params.get('view'));
const inFlight = view === 'drop' || view === 'ascent';
const practice = !inFlight && view !== 'weigh' && (mode === 'practice' || params.has('playtest'));
const career = !inFlight && mode === 'career' && store.state.slingback?.run && store.state.activity?.working;
const settings = createFeedbackSettings(store.state.settings);
const effects = createFeedback(settings);
document.addEventListener('click', effects.activate, { capture: true });

async function openCareer() {
  const { startCareerUI } = await import('./career/ui.js');
  startCareerUI(store, params, effects, settings);
  const guide = document.querySelector('#guide');
  document.querySelector('#open-guide').addEventListener('click', () => guide.showModal());
  document.querySelector('#haptics-option').hidden = !navigator.vibrate;
  for (const name of ['sound', 'haptics']) {
    const control = document.querySelector(`#${name}`);
    control.checked = settings[name];
    control.addEventListener('change', () => {
      try {
        settings[name] = control.checked;
        if (name === 'sound') effects.activate();
        store.dispatch({ type: 'preferences', name, value: control.checked });
      } catch {
        control.checked = settings[name] = store.state.settings[name];
        if (name === 'sound') effects.activate();
      }
    });
  }
}

if (practice || career) {
  const { startBench } = await import('./main.js');
  startBench({ store, mode: career ? 'career' : 'practice', effects, settings, onAscent: openCareer });
} else {
  if (!inFlight && mode === 'career' && store.state.slingback?.run && !store.state.activity && store.state.receipts.length) {
    params.set('view', 'receipt');
  }
  await openCareer();
}
