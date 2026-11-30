import './style.css';
import './career/career.css';
import './career/contracts.css';
import './career/slingback.css';
import { updateSlingbackGauge } from './career/slingback-view.js';
import { openCareerStore } from './career/store.js';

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
const practice = mode === 'practice' || params.has('playtest');
const legacy = mode === 'legacy' && store.state.legacy;
const career = mode === 'career' && store.state.activity?.working;
if (practice || legacy || career) {
  const { startBench } = await import('./main.js');
  startBench({ store, mode: career ? 'career' : legacy ? 'legacy' : 'practice' });
} else {
  if (mode === 'career' && !store.state.activity && store.state.receipts.length) params.set('view', 'receipt');
  const { startCareerUI } = await import('./career/ui.js');
  startCareerUI(store, params);
  const guide = document.querySelector('#guide');
  const settings = { ...store.state.settings };
  document.querySelector('#open-guide').addEventListener('click', () => guide.showModal());
  document.querySelector('#haptics-option').hidden = !navigator.vibrate;
  for (const name of ['sound', 'haptics']) {
    const control = document.querySelector(`#${name}`);
    control.checked = settings[name];
    control.addEventListener('change', () => {
      try {
        store.dispatch({ type: 'preferences', name, value: control.checked });
        settings[name] = control.checked;
      } catch {
        control.checked = settings[name];
      }
    });
  }
}
