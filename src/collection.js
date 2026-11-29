import { createAppraisalView } from './appraisal-view.js';
import { nodeCode, nodeFor } from './nodes.js';
import { drawRecordedPearl, pearlColorName } from './pearl-render.js';

export function createCollection(dialog) {
  const tray = dialog.querySelector('#collection-tray');
  const list = tray.querySelector('#collection-list');
  const count = tray.querySelector('#collection-count');
  const record = dialog.querySelector('#collection-record');
  const heading = record.querySelector('#record-heading');
  const nodeLabel = record.querySelector('#record-node');
  const scroll = dialog.querySelector('.sheet-content');
  const appraisalView = createAppraisalView(record);
  let selected = null;
  let drawer = [];
  let trayScroll = 0;

  function showRecord(slot) {
    selected = slot;
    trayScroll = scroll.scrollTop;
    tray.hidden = true;
    record.hidden = false;
    nodeLabel.textContent = nodeCode(slot.seed);
    heading.textContent = pearlColorName(slot.pearl, slot.appraisal);
    appraisalView.show(slot.pearl, slot.appraisal);
    scroll.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }

  record.querySelector('#back-to-tray').addEventListener('click', () => {
    record.hidden = true;
    tray.hidden = false;
    scroll.scrollTop = trayScroll;
    selected.button.focus({ preventScroll: true });
    selected = null;
  });

  function makeSlot({ seed, appraisal }) {
    const { pearl } = nodeFor(seed);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pearl-slot';

    const well = document.createElement('span');
    well.className = 'pearl-well';
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 180;
    canvas.setAttribute('aria-hidden', 'true');
    well.append(canvas);

    const label = document.createElement('span');
    label.className = 'pearl-slot-label';
    const name = document.createElement('strong');
    name.textContent = pearlColorName(pearl, appraisal);
    const summary = document.createElement('span');
    summary.textContent = `${appraisal.diameter} mm · ${appraisal.outcome}`;
    label.append(name, summary);
    button.append(well, label);

    const item = document.createElement('li');
    item.append(button);
    const slot = { seed, appraisal, pearl, canvas, button, item };
    button.addEventListener('click', () => showRecord(slot));
    return slot;
  }

  function redrawArt() {
    if (!dialog.open) return;
    if (selected) appraisalView.show(selected.pearl, selected.appraisal);
    else for (const { canvas, pearl, appraisal } of drawer) drawRecordedPearl(canvas, pearl, appraisal);
  }

  return {
    redrawArt,
    show(entries) {
      selected = null;
      record.hidden = true;
      tray.hidden = false;
      count.textContent = entries.length
        ? `${entries.length} root ${entries.length === 1 ? 'pearl' : 'pearls'}`
        : 'Harvest and store a root pearl to add it to your collection.';
      drawer = entries.map(makeSlot);
      list.replaceChildren(...drawer.map(({ item }) => item));
      dialog.showModal();
      scroll.scrollTop = 0;
      redrawArt();
    },
  };
}
