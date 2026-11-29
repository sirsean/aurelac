export const escape = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

export function button(label, action, { value, disabled, primary, extra = '' } = {}) {
  return `<button type="button" class="reset-button${primary ? ' action-button' : ''}" data-act="${action}"${value !== undefined ? ` data-value="${escape(value)}"` : ''}${disabled ? ' disabled' : ''} ${extra}>${escape(label)}</button>`;
}

export function confirmLeave(title, text, label, confirmed) {
  const dialog = document.querySelector('#career-confirm');
  dialog.querySelector('h2').textContent = title;
  dialog.querySelector('p').textContent = text;
  dialog.querySelector('[value="confirm"]').textContent = label;
  dialog.returnValue = '';
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'confirm') confirmed();
  }, { once: true });
  dialog.showModal();
}

export function goToBench(mode, id) {
  const suffix = id ? `&find=${encodeURIComponent(id)}` : '';
  location.assign(`?bench=${mode}${suffix}`);
}
