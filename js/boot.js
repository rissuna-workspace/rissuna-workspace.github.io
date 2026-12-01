// Start-up: show the lock screen when the workspace is encrypted, then load the app.
import * as S from './store.js';
import { brandHTML } from './logo.js';
import { h } from './util.js';

function lockScreen() {
  return new Promise((resolve) => {
    const input = h('input', { class: 'field lock-input', type: 'password', autocomplete: 'current-password', placeholder: 'Passcode', 'aria-label': 'Passcode', enterkeyhint: 'go' });
    const err = h('p', { class: 'form-error', role: 'alert' });
    const btn = h('button', { type: 'submit', class: 'btn primary' }, 'Unlock');
    const form = h('form', { class: 'lock-card glass', onsubmit: async (e) => {
      e.preventDefault();
      if (!input.value) return;
      btn.disabled = true; btn.textContent = 'Unlocking…'; err.textContent = '';
      try {
        await S.unlock(input.value);
        wrap.classList.add('out');
        setTimeout(() => { wrap.remove(); resolve(); }, 350);
      } catch {
        err.textContent = 'Incorrect passcode.';
        form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
        input.select();
        btn.disabled = false; btn.textContent = 'Unlock';
      }
    } },
      h('div', { class: 'lock-ic', html: '<svg class="ic" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>' }),
      h('p', { class: 'lock-msg' }, 'Your workspace is encrypted. Enter your passcode to open it.'),
      input, err, btn,
      h('button', { type: 'button', class: 'link-btn', onclick: forgot }, 'Forgot passcode?'));
    const wrap = h('div', { class: 'lock-screen' }, h('div', { html: brandHTML() }), form);
    document.body.append(wrap);
    setTimeout(() => input.focus(), 100);

    async function forgot() {
      const msg = 'Your data is encrypted with your passcode and cannot be recovered without it — not even by the developer.\n\nYou can erase this device’s workspace and start again (then restore an encrypted backup if you have one).\n\nType ERASE to confirm.';
      form.replaceChildren(
        h('p', { class: 'lock-msg', style: { whiteSpace: 'pre-line', textAlign: 'left' } }, msg),
        h('input', { class: 'field', id: 'erase-confirm', placeholder: 'Type ERASE', autocomplete: 'off', 'aria-label': 'Type ERASE to confirm' }),
        h('div', { class: 'sheet-actions' },
          h('button', { type: 'button', class: 'btn ghost', onclick: () => location.reload() }, 'Back'),
          h('button', { type: 'button', class: 'btn danger', onclick: async () => {
            if (document.getElementById('erase-confirm').value.trim() !== 'ERASE') return;
            await S.eraseEverything(); location.reload();
          } }, 'Erase workspace')));
    }
  });
}

(async () => {
  if (S.isLocked()) await lockScreen();
  await import('./app.js');
})();
