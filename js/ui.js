// Reusable UI primitives: glass sheets/modals, confirm, prompt, action menus, toasts, icons.
import { h, esc } from './util.js';

export const icon = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  paste: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 11h6M9 15h4"/>',
  dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/><path d="M14 11v6M11 14h6"/>',
  trash: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  grid: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M3.5 9.5h17M3.5 15h17M9.5 3.5v17"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.1-1.6-1.1-2.8 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  export: '<path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/>',
  select: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M14 7h7M14 17h7"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  ring: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8.5 7 10 4-1.5 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/>',
};

const layer = () => document.getElementById('layer');

/** Open a glass sheet (bottom sheet on iPhone, centred panel on Mac). Returns { el, close }. */
export function openSheet({ title, body, className = '', onClose, wide = false }) {
  const backdrop = h('div', { class: 'backdrop' });
  const panel = h('div', { class: `sheet glass ${wide ? 'wide' : ''} ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  const head = h('div', { class: 'sheet-head' },
    h('div', { class: 'sheet-grabber' }),
    h('h2', { class: 'sheet-title' }, title),
    h('button', { class: 'icon-btn', 'aria-label': 'Close', html: icon('close'), onclick: () => close() }));
  const content = h('div', { class: 'sheet-body' });
  if (typeof body === 'string') content.innerHTML = body; else if (body) content.append(body);
  panel.append(head, content);
  backdrop.append(panel);
  layer().append(backdrop);
  requestAnimationFrame(() => backdrop.classList.add('open'));
  const prevFocus = document.activeElement;
  let closed = false;
  function close() {
    if (closed) return; closed = true;
    backdrop.classList.remove('open');
    document.removeEventListener('keydown', onKey, true);
    setTimeout(() => backdrop.remove(), 260);
    onClose?.();
    prevFocus?.focus?.({ preventScroll: true });
  }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
  document.addEventListener('keydown', onKey, true);
  backdrop.addEventListener('pointerdown', (e) => { if (e.target === backdrop) backdrop._down = true; });
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop && backdrop._down) close(); backdrop._down = false; });
  return { el: content, panel, close };
}

export function confirmDialog({ title, message, confirm = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const body = h('div', {},
      h('p', { class: 'muted' }, message),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn ghost', onclick: () => finish(false) }, 'Cancel'),
        h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, onclick: () => finish(true) }, confirm)));
    const s = openSheet({ title, body, className: 'small', onClose: () => !done && resolve(false) });
    function finish(v) { done = true; resolve(v); s.close(); }
    setTimeout(() => body.querySelector('.btn:last-child').focus(), 50);
  });
}

export function promptDialog({ title, label, value = '', confirm = 'Save', placeholder = '' }) {
  return new Promise((resolve) => {
    let done = false;
    const input = h('input', { class: 'field', value, placeholder, 'aria-label': label || title, maxlength: 120 });
    const form = h('form', { onsubmit: (e) => { e.preventDefault(); finish(input.value.trim() || null); } },
      label ? h('label', { class: 'lbl' }, label) : null, input,
      h('div', { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'btn ghost', onclick: () => finish(null) }, 'Cancel'),
        h('button', { type: 'submit', class: 'btn primary' }, confirm)));
    const s = openSheet({ title, body: form, className: 'small', onClose: () => !done && resolve(null) });
    function finish(v) { done = true; resolve(v); s.close(); }
    setTimeout(() => { input.focus(); input.select(); }, 60);
  });
}

/** Small action menu anchored to an element (popover on Mac, action sheet on iPhone). */
export function actionMenu(anchor, items) {
  closeMenus();
  const menu = h('div', { class: 'menu glass', role: 'menu' });
  for (const it of items) {
    if (it === '-') { menu.append(h('div', { class: 'menu-sep' })); continue; }
    menu.append(h('button', {
      class: `menu-item ${it.danger ? 'danger' : ''}`, role: 'menuitem', disabled: it.disabled,
      html: `${it.icon ? icon(it.icon) : ''}<span>${esc(it.label)}</span>${it.hint ? `<kbd>${esc(it.hint)}</kbd>` : ''}`,
      onclick: () => { closeMenus(); it.run(); },
    }));
  }
  const scrim = h('div', { class: 'menu-scrim', onclick: closeMenus });
  layer().append(scrim, menu);
  const r = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  let left = Math.min(window.innerWidth - mw - 10, Math.max(10, r.right - mw));
  let top = r.bottom + 6;
  if (top + mh > window.innerHeight - 10) top = Math.max(10, r.top - mh - 6);
  Object.assign(menu.style, { left: `${left}px`, top: `${top}px` });
  requestAnimationFrame(() => menu.classList.add('open'));
  menu.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
  menu.addEventListener('keydown', (e) => {
    const btns = [...menu.querySelectorAll('button:not([disabled])')];
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
    if (e.key === 'Escape') { e.stopPropagation(); closeMenus(); anchor.focus(); }
  });
}
export function closeMenus() {
  document.querySelectorAll('#layer .menu, #layer .menu-scrim').forEach((m) => m.remove());
}

let toastTimer;
export function toast(msg, { action, onAction, ms = 2600 } = {}) {
  let t = document.getElementById('toast');
  if (!t) { t = h('div', { id: 'toast', class: 'toast glass', role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
  t.innerHTML = `<span>${esc(msg)}</span>`;
  if (action) t.append(h('button', { class: 'toast-btn', onclick: () => { onAction?.(); t.classList.remove('show'); } }, action));
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/** Ask for a passcode/passphrase. With twice=true the user must type it twice. Resolves to the string or null. */
export function passphraseDialog({ title, message = '', twice = false, confirm = 'Continue', minLength = 6, label = 'Passcode', check }) {
  return new Promise((resolve) => {
    let done = false;
    const a = h('input', { class: 'field', type: 'password', autocomplete: twice ? 'new-password' : 'current-password', 'aria-label': label, placeholder: label });
    const b = twice ? h('input', { class: 'field', type: 'password', autocomplete: 'new-password', 'aria-label': `Repeat ${label.toLowerCase()}`, placeholder: `Repeat ${label.toLowerCase()}` }) : null;
    const err = h('p', { class: 'form-error', role: 'alert' });
    const submit = h('button', { type: 'submit', class: 'btn primary' }, confirm);
    const form = h('form', { class: 'pass-form', onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      if (a.value.length < minLength) { err.textContent = `Use at least ${minLength} characters.`; return; }
      if (b && a.value !== b.value) { err.textContent = 'The two entries don’t match.'; return; }
      if (check) {
        submit.disabled = true;
        const ok = await check(a.value);
        submit.disabled = false;
        if (!ok) { err.textContent = 'That passcode is not correct.'; a.select(); return; }
      }
      finish(a.value);
    } },
      message ? h('p', { class: 'muted', html: message }) : null, a, b, err,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => finish(null) }, 'Cancel'), submit));
    const s = openSheet({ title, body: form, className: 'small', onClose: () => !done && resolve(null) });
    function finish(v) { done = true; resolve(v); s.close(); }
    setTimeout(() => a.focus(), 60);
  });
}
