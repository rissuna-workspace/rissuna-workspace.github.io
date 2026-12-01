// RISSUNA WORKSPACE — application bootstrap and layout wiring.
import * as S from './store.js';
import { summarize, progressFor, parseNum } from './calc.js';
import { money, h, esc, CURRENCIES, modKey, isMac, fmtStamp } from './util.js';
import { brandHTML } from './logo.js';
import { createRing } from './ring.js';
import { createSheet } from './sheet.js';
import { createProjectList, newProjectFlow, renameFlow, projectMenu } from './projects.js';
import { applyTheme, openStudio } from './appearance.js';
import { exportCSV, exportPDF, backup, restoreFromFile } from './exporter.js';
import { icon, openSheet, toast, actionMenu, closeMenus, passphraseDialog, confirmDialog } from './ui.js';

S.load();
const $ = (s) => document.querySelector(s);
const MOD = isMac ? '⌘' : 'Ctrl';

// ------------------------------------------------------------------ static chrome
$('#brand').innerHTML = brandHTML();
document.querySelectorAll('[data-icon]').forEach((el) => { el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)); });

const ringHost = $('#ring');
const ring = createRing(ringHost);
const sheet = createSheet($('#sheet'), { onValues: updateValues });

const sideList = createProjectList($('#side-projects'), { openTheme: (s) => openStudio(s) });

// ------------------------------------------------------------------ project header
function renderProjectBar() {
  const p = S.active();
  $('#proj-name').textContent = p ? p.name : 'No project';
  $('#proj-dates').textContent = p ? `Created ${fmtStamp(p.createdAt)} · Edited ${fmtStamp(p.updatedAt)}` : '';
  document.title = p ? `${p.name} · RISSUNA Workspace` : 'RISSUNA Workspace';
}

// ------------------------------------------------------------------ summary + ring
const summaryEl = $('#summary');
summaryEl.innerHTML = `
  <div class="stat glass-card budget-tile">
    <label for="budget-input" class="stat-k">Target budget <em>optional</em></label>
    <div class="stat-input"><span class="cur"></span><input id="budget-input" inputmode="decimal" placeholder="Set budget" autocomplete="off"></div>
  </div>
  <div class="stat glass-card"><span class="stat-k">Estimated cost</span><b class="stat-v" data-v="estimated"></b><small>all items</small></div>
  <div class="stat glass-card"><span class="stat-k">Remaining budget</span><b class="stat-v" data-v="remaining"></b><small data-v="remainingHint"></small></div>
  <div class="stat glass-card"><span class="stat-k">Grand total</span><b class="stat-v" data-v="grand"></b><small>completed items</small></div>
  <div class="stat glass-card completion"><span class="stat-k">Completion</span><b class="stat-v" data-v="completion"></b>
    <div class="bar"><i data-v="completionBar"></i></div><small data-v="completionHint"></small></div>`;

const budgetInput = $('#budget-input');
let budgetEditing = false;
budgetInput.addEventListener('focus', () => { budgetEditing = true; S.checkpoint(); });
budgetInput.addEventListener('blur', () => { budgetEditing = false; const p = S.active(); budgetInput.value = p?.budget ?? ''; });
budgetInput.addEventListener('input', () => { const p = S.active(); if (!p) return; p.budget = parseNum(budgetInput.value); S.touch(p); updateValues(); });
budgetInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') budgetInput.blur(); });

// ring mode + savings inputs
const ringSide = $('#ring-side');
ringSide.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (!b) return;
  const p = S.active(); if (!p) return;
  p.progressMode = b.dataset.mode; S.touch(p); renderRingSide(); updateValues();
});
function renderRingSide() {
  const p = S.active();
  const mode = p?.progressMode || 'tasks';
  ringSide.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  $('#savings-fields').hidden = mode !== 'savings';
  if (p) {
    for (const k of ['savingsGoal', 'savedAmount']) {
      const el = $(`#${k}`);
      if (document.activeElement !== el) el.value = p[k] ?? '';
    }
  }
}
for (const k of ['savingsGoal', 'savedAmount']) {
  const el = $(`#${k}`);
  el.addEventListener('focus', () => S.checkpoint());
  el.addEventListener('input', () => { const p = S.active(); if (!p) return; p[k] = parseNum(el.value); S.touch(p); updateValues(); });
}

function setRingCollapsed(c) {
  S.state.prefs.ringCollapsed = c; S.save();
  $('#ring-panel').classList.toggle('collapsed', c);
  $('#ring-toggle').setAttribute('aria-expanded', String(!c));
  $('#ring-toggle').title = c ? 'Expand progress ring' : 'Collapse progress ring';
}
$('#ring-toggle').addEventListener('click', () => setRingCollapsed(!S.state.prefs.ringCollapsed));
$('#ring-inline').addEventListener('click', () => setRingCollapsed(false));

function updateValues() {
  const p = S.active();
  const cur = p?.currency || 'GBP';
  const s = p ? summarize(p) : summarize({ rows: [] });
  const m = (n) => money(n, cur);
  const set = (k, v) => summaryEl.querySelectorAll(`[data-v="${k}"]`).forEach((el) => { el.textContent = v; });
  summaryEl.querySelector('.cur').textContent = new Intl.NumberFormat('en-GB', { style: 'currency', currency: cur }).formatToParts(0).find((x) => x.type === 'currency')?.value || cur;
  if (!budgetEditing) budgetInput.value = p?.budget ?? '';
  set('estimated', m(s.estimated));
  set('remaining', s.remaining === null ? '—' : m(s.remaining));
  set('remainingHint', s.remaining === null ? 'no budget set' : s.remaining < 0 ? 'over budget' : 'after all items');
  summaryEl.querySelector('[data-v="remaining"]').classList.toggle('neg', s.remaining !== null && s.remaining < 0);
  set('grand', m(s.grandTotal));
  set('completion', `${Math.round(s.taskPct)}%`);
  set('completionHint', `${s.done} of ${s.count} items complete`);
  summaryEl.querySelector('[data-v="completionBar"]').style.width = `${Math.min(100, s.taskPct)}%`;

  const pr = p ? progressFor(p, s) : { pct: 0, label: '', mode: 'tasks' };
  const over = pr.mode === 'budget' && pr.pct > 100;
  const label = pr.hint || (pr.mode === 'savings' ? `${m(s.saved)} of ${m(s.goal)}` : pr.mode === 'budget' ? `${m(s.grandTotal)} of ${m(s.budget)}` : pr.label);
  ring.update(pr.hint ? null : pr.pct, label, { over });
  const modeName = { tasks: 'Tasks', budget: 'Budget', savings: 'Savings' }[pr.mode];
  $('#ring-inline-text').innerHTML = `<b>${pr.hint || pr.pct === null ? '–' : Math.round(pr.pct) + '%'}</b><span>${esc(modeName)} · ${esc(label)}</span>`;
  $('#ring-mini').style.setProperty('--p', pr.pct ? Math.min(100, pr.pct) : 0);

  // fixed totals
  $('#tb-grand').textContent = m(s.grandTotal);
  $('#tb-est').textContent = `of ${m(s.estimated)} estimated`;
  $('#tb-count').textContent = `${s.count} item${s.count === 1 ? '' : 's'}`;
  sideListRenderSoon();
}
let sideTimer;
function sideListRenderSoon() { clearTimeout(sideTimer); sideTimer = setTimeout(() => { sideList.render(); renderProjectBar(); }, 400); }

// ------------------------------------------------------------------ undo/redo buttons
function updateHistoryButtons() {
  document.querySelectorAll('[data-cmd=undo]').forEach((b) => (b.disabled = !S.canUndo()));
  document.querySelectorAll('[data-cmd=redo]').forEach((b) => (b.disabled = !S.canRedo()));
}

// ------------------------------------------------------------------ commands
const commands = {
  undo: () => { if (!S.undo()) toast('Nothing to undo'); },
  redo: () => { if (!S.redo()) toast('Nothing to redo'); },
  add: () => sheet.addRow(),
  appearance: () => openStudio('global'),
  projects: () => openProjectsSheet(),
  more: () => openMore(),
  export: (btn) => actionMenu(btn, [
    { label: 'Export PDF', icon: 'export', hint: `${MOD}P`, run: () => exportPDF() },
    { label: 'Export CSV', icon: 'grid', hint: `⇧${MOD}E`, run: () => exportCSV() },
    '-',
    { label: 'Backup all data', icon: 'folder', run: () => backup() },
  ]),
  sidebar: () => setSidebar(!S.state.prefs.sidebarCollapsed),
  projswitch: () => (matchMedia('(min-width: 820px)').matches ? commands.rename() : openProjectsSheet()),
  rename: () => S.active() && renameFlow(S.active().id),
  projmenu: (btn) => S.active() && projectMenu(btn, S.active().id, { openTheme: (s) => openStudio(s) }),
  shortcuts: () => openShortcuts(),
  lock: () => lockNow(),
};

// ------------------------------------------------------------------ lock & auto-lock
async function lockNow() {
  if (!S.isEncrypted()) return;
  S.save.flush();
  await S.saveNow();
  location.reload(); // drops the key from memory and shows the lock screen
}
function updateLockButton() { document.querySelectorAll('[data-cmd=lock]').forEach((b) => (b.hidden = !S.isEncrypted())); }
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (!S.isEncrypted()) return;
  if (document.hidden) { hiddenAt = Date.now(); return; }
  const min = S.state.prefs.autoLockMin ?? 5;
  if (hiddenAt && Date.now() - hiddenAt >= min * 60000) lockNow();
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cmd]');
  if (b && commands[b.dataset.cmd]) commands[b.dataset.cmd](b);
});

function setSidebar(collapsed) {
  S.state.prefs.sidebarCollapsed = collapsed; S.save();
  document.body.classList.toggle('side-collapsed', collapsed);
}

function openProjectsSheet() {
  const host = h('div', { class: 'projects-sheet' });
  const s = openSheet({ title: 'Projects', body: host });
  const list = createProjectList(host, { onPick: () => s.close(), openTheme: (sc) => { s.close(); openStudio(sc); } });
  const off = S.subscribe((k) => { if (k === 'projects') list.render(); });
  const obs = new MutationObserver(() => { if (!host.isConnected) { off(); obs.disconnect(); } });
  obs.observe(document.getElementById('layer'), { childList: true });
}

let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });

function openMore() {
  const p = S.active();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const body = h('div', { class: 'more' });
  const encOn = S.isEncrypted();
  const al = S.state.prefs.autoLockMin ?? 5;
  body.innerHTML = `
    <div class="more-group security ${encOn ? 'on' : ''}">
      <div class="lbl">Privacy &amp; security</div>
      ${encOn ? `
        <p class="sec-status">${icon('shield')}<span><b>Encrypted &amp; locked with a passcode.</b> Your projects and photos are stored encrypted on this device.</span></p>
        <label class="lbl" for="auto-lock">Lock automatically</label>
        <select id="auto-lock" class="field">${[[0, 'Every time I leave the app'], [1, 'After 1 minute away'], [5, 'After 5 minutes away'], [15, 'After 15 minutes away'], [60, 'After 1 hour away']]
          .map(([v, t]) => `<option value="${v}" ${v === al ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <div class="more-grid">
          <button class="btn primary" data-m="lock">${icon('lock')}Lock now</button>
          <button class="btn ghost" data-m="change-pass">Change passcode</button>
        </div>
        <button class="btn ghost sm danger" data-m="disable-enc">Turn off encryption</button>`
      : `
        <p class="muted tiny">Protect this workspace with a passcode. Your projects and photos will be encrypted on this device (AES-256) and the app will ask for the passcode when opened.</p>
        <button class="btn primary" data-m="enable-enc">${icon('lock')}Set passcode &amp; encrypt</button>`}
    </div>
    <div class="more-group">
      <div class="lbl">Export “${esc(p?.name || '')}”</div>
      <div class="more-grid">
        <button class="btn ghost" data-m="pdf">${icon('export')}PDF</button>
        <button class="btn ghost" data-m="csv">${icon('grid')}CSV</button>
      </div>
    </div>
    <div class="more-group">
      <div class="lbl">Backup &amp; restore</div>
      <p class="muted tiny">Everything saves automatically on this device. Backups are encrypted with a passphrase — keep them in iCloud Drive to move data between your iPhone and Mac.</p>
      <div class="more-grid">
        <button class="btn ghost" data-m="backup">${icon('export')}Back up</button>
        <label class="btn ghost file-btn">${icon('folder')}<span>Restore</span><input type="file" accept="application/json,.json" data-m="restore" hidden></label>
      </div>
    </div>
    <div class="more-group">
      <label class="lbl" for="def-cur">Default currency for new projects</label>
      <select id="def-cur" class="field">${CURRENCIES.map(([c, n]) => `<option value="${c}" ${c === S.state.prefs.currency ? 'selected' : ''}>${c} — ${n}</option>`).join('')}</select>
    </div>
    <div class="more-group">
      <div class="lbl">Install</div>
      ${standalone ? '<p class="muted tiny">Installed — running as an app.</p>' : `
      <p class="muted tiny"><b>iPhone:</b> open in Safari → Share → <i>Add to Home Screen</i>.<br>
      <b>Mac:</b> Safari → File → <i>Add to Dock</i>, or use the install icon in Chrome’s address bar.</p>
      ${installEvt ? '<button class="btn primary sm" data-m="install">Install app</button>' : ''}`}
    </div>
    <div class="more-group row-links">
      <button class="btn ghost sm" data-m="appearance">${icon('palette')}Appearance Studio</button>
      <button class="btn ghost sm desk-only" data-m="shortcuts">${icon('keyboard')}Keyboard shortcuts</button>
    </div>
    <p class="muted tiny center">RISSUNA Workspace · works offline · data stays on this device</p>`;
  const s = openSheet({ title: 'More', body });
  body.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m === 'pdf') { s.close(); exportPDF(); }
    if (m === 'csv') exportCSV();
    if (m === 'backup') backup();
    if (m === 'appearance') { s.close(); openStudio(); }
    if (m === 'shortcuts') { s.close(); openShortcuts(); }
    if (m === 'install' && installEvt) { installEvt.prompt(); installEvt = null; }
    if (m === 'lock') lockNow();
    if (m === 'enable-enc') {
      const pass = await passphraseDialog({ title: 'Set passcode', twice: true, confirm: 'Encrypt workspace',
        message: '<b>Important:</b> if you forget this passcode your data cannot be recovered. Keep an encrypted backup somewhere safe.' });
      if (!pass) return;
      await S.enableEncryption(pass);
      toast('Workspace encrypted'); s.close(); updateLockButton();
    }
    if (m === 'change-pass') {
      const old = await passphraseDialog({ title: 'Current passcode', minLength: 1, confirm: 'Next', check: (p) => S.verifyPasscode(p) });
      if (!old) return;
      const next = await passphraseDialog({ title: 'New passcode', twice: true, confirm: 'Change passcode' });
      if (!next) return;
      if (await S.changePasscode(old, next)) { toast('Passcode changed'); s.close(); }
    }
    if (m === 'disable-enc') {
      const ok = await confirmDialog({ title: 'Turn off encryption?', message: 'Your workspace will be stored unencrypted on this device and will no longer ask for a passcode.', confirm: 'Turn off', danger: true });
      if (!ok) return;
      const pass = await passphraseDialog({ title: 'Confirm passcode', minLength: 1, confirm: 'Turn off encryption', check: (p) => S.verifyPasscode(p) });
      if (pass && await S.disableEncryption(pass)) { toast('Encryption turned off'); s.close(); updateLockButton(); }
    }
  });
  body.addEventListener('change', async (e) => {
    if (e.target.id === 'auto-lock') { S.state.prefs.autoLockMin = +e.target.value; S.save(); toast('Auto-lock updated'); }
    if (e.target.id === 'def-cur') { S.state.prefs.currency = e.target.value; S.save(); toast(`New projects will use ${e.target.value}`); }
    if (e.target.dataset.m === 'restore' && e.target.files[0]) { if (await restoreFromFile(e.target.files[0])) s.close(); }
  });
}

function openShortcuts() {
  const rows = [
    [`${MOD} Z`, 'Undo'], [`⇧ ${MOD} Z`, 'Redo'], [`${MOD} ↵`, 'Add item'],
    ['↵ / ⇧↵', 'Next / previous row (adds a row at the end)'], ['↑ ↓', 'Move between rows'], ['Tab', 'Next cell'],
    ['Click row number', 'Select row · ⇧ range · ⌘ add'], [`${MOD} A`, 'Select all rows (outside a cell)'],
    [`${MOD} C / X / V`, 'Copy, cut, paste rows or cells (works with Numbers & Excel)'], [`${MOD} D`, 'Duplicate selected rows'],
    ['⌫ Delete', 'Delete selected rows'], ['Esc', 'Clear selection'], [`${MOD} \\`, 'Toggle sidebar'],
    [`${MOD} K`, 'Search projects'], [`⌥ ${MOD} N`, 'New project'], [`${MOD} P`, 'Export PDF'], [`⇧ ${MOD} E`, 'Export CSV'],
    [`⌥ ${MOD} A`, 'Appearance Studio'], ['?', 'Show this list'],
  ];
  openSheet({ title: 'Keyboard shortcuts', body: `<div class="kbd-list">${rows.map(([k, d]) => `<div><kbd>${esc(k)}</kbd><span>${esc(d)}</span></div>`).join('')}</div>` });
}

// ------------------------------------------------------------------ keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (document.querySelector('#layer .backdrop')) return; // a dialog handles its own keys
  const t = e.target;
  const typing = t.tagName === 'INPUT' && !['checkbox', 'button'].includes(t.type) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT';
  const mod = modKey(e);
  const k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? commands.redo() : commands.undo(); return; }
  if (mod && k === 'y' && !isMac) { e.preventDefault(); commands.redo(); return; }
  if (mod && e.key === 'Enter') { e.preventDefault(); sheet.addRow(); return; }
  if (mod && k === 'd') { e.preventDefault(); sheet.duplicateSelected(); return; }
  if (mod && e.key === '\\') { e.preventDefault(); commands.sidebar(); return; }
  if (mod && k === 'k') { e.preventDefault(); if (matchMedia('(min-width: 820px)').matches) { setSidebar(false); sideList.focusSearch(); } else openProjectsSheet(); return; }
  if (mod && e.altKey && e.code === 'KeyN') { e.preventDefault(); newProjectFlow(); return; }
  if (mod && e.altKey && e.code === 'KeyA') { e.preventDefault(); openStudio(); return; }
  if (mod && k === 'p') { e.preventDefault(); exportPDF(); return; }
  if (mod && e.shiftKey && k === 'e') { e.preventDefault(); exportCSV(); return; }
  if (typing) return;
  if (mod && k === 'a') { e.preventDefault(); sheet.selectAll(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sheet.hasSelection()) { e.preventDefault(); sheet.deleteSelected(); return; }
  if (e.key === 'Escape') { closeMenus(); sheet.clearSelection(); return; }
  if (e.key === '?') { openShortcuts(); }
});

// ------------------------------------------------------------------ store subscriptions
let lastActive = S.state.activeId;
let savedTimer;
S.subscribe((kind) => {
  if (kind === 'structure') {
    if (S.state.activeId !== lastActive) { lastActive = S.state.activeId; sheet.resetForProject(); }
    sheet.render(); renderRingSide(); updateValues(); renderProjectBar(); updateHistoryButtons();
  }
  if (kind === 'values') { updateValues(); renderProjectBar(); }
  if (kind === 'projects') { sideList.render(); renderProjectBar(); }
  if (kind === 'theme') applyTheme();
  if (kind === 'history') updateHistoryButtons();
  if (kind === 'saved') {
    const el = $('#save-state');
    el.textContent = 'Saved'; el.classList.add('pulse');
    clearTimeout(savedTimer); savedTimer = setTimeout(() => el.classList.remove('pulse'), 900);
  }
  if (kind === 'save-error') toast('Could not save — storage may be full. Make a backup.', { ms: 6000 });
});
addEventListener('pagehide', () => S.save.flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) S.save.flush(); });

// ------------------------------------------------------------------ boot
setSidebar(!!S.state.prefs.sidebarCollapsed);
setRingCollapsed(!!S.state.prefs.ringCollapsed);
applyTheme();
sheet.render();
renderRingSide();
renderProjectBar();
updateValues();
updateHistoryButtons();
updateLockButton();
requestAnimationFrame(() => document.body.classList.add('ready'));

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW registration failed', err));
}
window.__rissuna = { S, sheet }; // handy for debugging & automated tests
