// Interactive project sheet: spreadsheet grid on Mac, expandable glass cards on iPhone.
import * as S from './store.js';
import { rowTotal, parseNum, SHEET_FIELDS, parseTSV, rowsToTSV, applyCell, looksLikeHeader, parseDate, parseBool } from './calc.js';
import { esc, money, fmtDate, CURRENCIES, h, todayISO } from './util.js';
import { icon, toast, actionMenu } from './ui.js';
import { enableReorder } from './drag.js';

const wideMQ = matchMedia('(min-width: 820px)');
const fmtUnit = (v) => (v === null || v === undefined || v === '' ? '' : Number(v).toFixed(2));
const TEXT_FIELDS = new Set(['item', 'notes', 'qty', 'unit']);

export function createSheet(host, { onValues }) {
  const selected = new Set();
  const expanded = new Set();
  let anchorId = null;            // for shift-click range selection
  let selectMode = false;         // iPhone multi-select mode
  let editPending = false;        // undo checkpoint per editing session
  let clip = { text: null, rows: [] };
  let wide = wideMQ.matches;

  wideMQ.addEventListener('change', () => { wide = wideMQ.matches; render(); });

  const proj = () => S.active();
  const rowById = (id) => proj()?.rows.find((r) => r.id === id);
  const rowsInOrder = (ids) => proj().rows.filter((r) => ids.has(r.id));

  // ---------------------------------------------------------------- rendering
  function render(focus) {
    const p = proj();
    if (!p) { host.innerHTML = `<div class="empty glass"><p>No project selected.</p></div>`; return; }
    for (const id of [...selected]) if (!rowById(id)) selected.delete(id);
    host.classList.toggle('wide', wide);
    host.innerHTML = '';
    host.append(toolbar(p));
    const list = h('div', { class: wide ? 'grid' : 'cards', role: wide ? 'grid' : 'list', 'aria-label': 'Project items' });
    if (wide) list.append(gridHeader(p));
    const body = h('div', { class: 'rows' });
    p.rows.forEach((r, i) => body.append(wide ? gridRow(r, i, p) : card(r, i, p)));
    list.append(body);
    if (!p.rows.length) body.append(h('div', { class: 'rows-empty' }, 'No items yet — press ', h('b', {}, '+'), ' to add your first item or task.'));
    if (wide) list.append(h('button', { class: 'add-row', html: `${icon('plus')}<span>Add item</span><kbd>${navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'}↵</kbd>`, onclick: () => addRow() }));
    host.append(list);
    enableReorder(body, {
      item: '.row', handle: '.drag', enabled: () => !selectMode || wide,
      onMove: (from, to) => {
        S.checkpoint();
        const [r] = p.rows.splice(from, 1);
        p.rows.splice(to, 0, r);
        S.touch(p);
        render();
      },
    });
    updateSelectionUI();
    if (focus) focusCell(focus.id, focus.field);
  }

  function toolbar(p) {
    const cur = h('select', { class: 'field slim', 'aria-label': 'Currency', title: 'Currency' },
      ...CURRENCIES.map(([c, n]) => h('option', { value: c, selected: c === p.currency, title: n }, c)));
    cur.addEventListener('change', () => { S.checkpoint(); p.currency = cur.value; S.touch(p); render(); onValues(); });
    const bar = h('div', { class: 'sheet-bar' },
      h('div', { class: 'sheet-title' }, h('span', { class: 'eyebrow' }, 'Project sheet'), h('span', { class: 'count' }, `${p.rows.length} item${p.rows.length === 1 ? '' : 's'}`)),
      h('div', { class: 'sheet-tools' },
        h('div', { class: 'sel-tools' },
          h('span', { class: 'sel-count' }),
          tool('copy', 'Copy rows', () => copyRows()),
          tool('dup', 'Duplicate rows', () => duplicateRows()),
          tool('trash', 'Delete rows', () => deleteRows(), 'danger')),
        tool('paste', 'Paste rows', () => pasteFromButton()),
        wide ? null : h('button', { class: `chip ${selectMode ? 'on' : ''}`, onclick: () => toggleSelectMode() }, selectMode ? 'Done' : 'Select'),
        cur));
    return bar;
  }
  const tool = (ic, label, run, cls = '') => h('button', { class: `icon-btn ${cls}`, title: label, 'aria-label': label, html: icon(ic), onclick: run });

  function gridHeader(p) {
    const sym = p.currency;
    return h('div', { class: 'grid-head', role: 'row' },
      ...['', '✓', 'Date', 'Item', 'Qty', `Unit price · ${sym}`, `Total · ${sym}`, 'Notes', ''].map((t, i) =>
        h('div', { class: `hc ${[4, 5, 6].includes(i) ? 'num' : ''}`, role: 'columnheader' }, t)));
  }

  function gridRow(r, i, p) {
    const t = rowTotal(r);
    const el = h('div', { class: `row ${r.done ? 'done' : ''} ${selected.has(r.id) ? 'selected' : ''}`, 'data-id': r.id, role: 'row' });
    el.innerHTML = `
      <div class="c c-sel drag" title="Click to select · Shift/⌘-click for more · drag to reorder"><span class="grip">${icon('grip')}</span><span class="rn">${i + 1}</span></div>
      <div class="c c-done"><input type="checkbox" class="chk" data-f="done" ${r.done ? 'checked' : ''} aria-label="Complete"></div>
      <div class="c"><input type="date" data-f="date" value="${esc(r.date)}" aria-label="Date"></div>
      <div class="c"><input data-f="item" value="${esc(r.item)}" placeholder="Item or task" aria-label="Item" autocomplete="off"></div>
      <div class="c num"><input data-f="qty" value="${r.qty ?? ''}" inputmode="decimal" aria-label="Quantity" autocomplete="off"></div>
      <div class="c num"><input data-f="unit" value="${fmtUnit(r.unit)}" inputmode="decimal" aria-label="Unit price" autocomplete="off"></div>
      <div class="c num c-total"><output data-total>${t === null ? '' : esc(money(t, p.currency))}</output></div>
      <div class="c"><input data-f="notes" value="${esc(r.notes)}" placeholder="—" aria-label="Notes" autocomplete="off"></div>
      <div class="c c-act">
        <button class="icon-btn" data-act="dup" title="Duplicate row" aria-label="Duplicate row">${icon('dup')}</button>
        <button class="icon-btn danger" data-act="del" title="Delete row" aria-label="Delete row">${icon('trash')}</button>
      </div>`;
    return el;
  }

  function cardMeta(r, p) {
    const bits = [fmtDate(r.date)];
    const q = parseNum(r.qty), u = parseNum(r.unit);
    if (u !== null) bits.push(`${q === null ? 1 : q} × ${money(u, p.currency)}`);
    else if (r.notes) bits.push(r.notes);
    return bits.filter(Boolean).join(' · ');
  }

  function card(r, i, p) {
    const open = expanded.has(r.id) && !selectMode;
    const t = rowTotal(r);
    const el = h('div', { class: `row card glass-card ${r.done ? 'done' : ''} ${open ? 'open' : ''} ${selected.has(r.id) ? 'selected' : ''} ${selectMode ? 'selecting' : ''}`, 'data-id': r.id, role: 'listitem' });
    el.innerHTML = `
      <div class="card-head">
        ${selectMode
          ? `<span class="sel-dot" aria-hidden="true">${icon('check')}</span>`
          : `<label class="chk-wrap"><input type="checkbox" class="chk" data-f="done" ${r.done ? 'checked' : ''} aria-label="Complete"></label>`}
        <button class="card-main" data-act="toggle" aria-expanded="${open}">
          <span class="card-item ${r.item ? '' : 'ph'}">${esc(r.item || 'Untitled item')}</span>
          <span class="card-meta">${esc(cardMeta(r, p))}</span>
        </button>
        <span class="card-total" data-total>${t === null ? '' : esc(money(t, p.currency))}</span>
        <span class="drag grip" aria-label="Drag to reorder">${icon('grip')}</span>
      </div>
      ${open ? `
      <div class="card-body">
        <label class="fld full"><span>Item</span><input data-f="item" value="${esc(r.item)}" placeholder="Item or task" autocomplete="off"></label>
        <label class="fld"><span>Date</span><input type="date" data-f="date" value="${esc(r.date)}"></label>
        <label class="fld"><span>Quantity</span><input data-f="qty" value="${r.qty ?? ''}" inputmode="decimal" placeholder="1" autocomplete="off"></label>
        <label class="fld"><span>Unit price · ${esc(p.currency)}</span><input data-f="unit" value="${fmtUnit(r.unit)}" inputmode="decimal" placeholder="0.00" autocomplete="off"></label>
        <div class="fld"><span>Total</span><output data-total2>${t === null ? '—' : esc(money(t, p.currency))}</output></div>
        <label class="fld full"><span>Notes</span><textarea data-f="notes" rows="2" placeholder="Optional">${esc(r.notes)}</textarea></label>
        <div class="card-actions">
          <button class="btn ghost sm" data-act="dup">${icon('dup')}Duplicate</button>
          <button class="btn ghost sm" data-act="copy">${icon('copy')}Copy</button>
          <button class="btn ghost sm danger" data-act="del">${icon('trash')}Delete</button>
        </div>
      </div>` : ''}`;
    return el;
  }

  /** Update computed bits of one row without re-rendering (keeps focus while typing). */
  function refreshRow(id) {
    const r = rowById(id), p = proj();
    const el = host.querySelector(`.row[data-id="${id}"]`);
    if (!r || !el) return;
    const t = rowTotal(r);
    el.querySelector('[data-total]').textContent = t === null ? '' : money(t, p.currency);
    const t2 = el.querySelector('[data-total2]');
    if (t2) t2.textContent = t === null ? '—' : money(t, p.currency);
    el.classList.toggle('done', !!r.done);
    const it = el.querySelector('.card-item');
    if (it) { it.textContent = r.item || 'Untitled item'; it.classList.toggle('ph', !r.item); }
    const meta = el.querySelector('.card-meta');
    if (meta) meta.textContent = cardMeta(r, p);
  }

  // ---------------------------------------------------------------- editing
  host.addEventListener('focusin', (e) => { if (e.target.dataset?.f) editPending = true; });
  host.addEventListener('focusout', (e) => {
    const f = e.target.dataset?.f;
    if (!f) return;
    editPending = false;
    if (f === 'qty' || f === 'unit') {
      const r = rowById(e.target.closest('.row')?.dataset.id);
      if (r) e.target.value = f === 'unit' ? fmtUnit(r.unit) : (r[f] ?? '');
    }
  });

  function writeField(input) {
    const id = input.closest('.row')?.dataset.id;
    const r = rowById(id), p = proj();
    if (!r) return;
    const f = input.dataset.f;
    if (editPending || f === 'done') { S.checkpoint(); editPending = f === 'done' ? editPending : false; }
    if (f === 'done') r.done = input.checked;
    else if (f === 'qty' || f === 'unit') r[f] = parseNum(input.value);
    else r[f] = input.value;
    S.touch(p);
    refreshRow(id);
    onValues();
  }
  host.addEventListener('input', (e) => { if (e.target.dataset?.f && e.target.type !== 'checkbox') writeField(e.target); });
  host.addEventListener('change', (e) => { if (e.target.dataset?.f === 'done') writeField(e.target); });

  host.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]');
    const rowEl = e.target.closest('.row');
    const id = rowEl?.dataset.id;
    if (act && id) {
      const a = act.dataset.act;
      if (a === 'toggle') {
        if (selectMode) { toggleSel(id); return; }
        expanded.has(id) ? expanded.delete(id) : expanded.add(id);
        render();
        if (expanded.has(id)) host.querySelector(`.row[data-id="${id}"] [data-f="item"]`)?.focus({ preventScroll: true });
        return;
      }
      if (a === 'dup') return duplicateRows(new Set([id]));
      if (a === 'del') return deleteRows(new Set([id]));
      if (a === 'copy') return copyRows(new Set([id]));
    }
    if (e.target.closest('.c-sel') && id) {
      const additive = e.metaKey || e.ctrlKey;
      if (e.shiftKey && anchorId) selectRange(anchorId, id, additive);
      else if (additive) toggleSel(id);
      else { selected.clear(); selected.add(id); anchorId = id; updateSelectionUI(); }
      host.focus({ preventScroll: true });
    }
  });

  // Excel-style keyboard movement inside the grid
  host.addEventListener('keydown', (e) => {
    const input = e.target;
    const f = input.dataset?.f;
    if (!f) return;
    const id = input.closest('.row')?.dataset.id;
    const p = proj();
    const idx = p.rows.findIndex((r) => r.id === id);
    if (e.key === 'Enter' && !(e.metaKey || e.ctrlKey) && input.tagName !== 'TEXTAREA') {
      e.preventDefault();
      if (!wide) { input.blur(); return; }
      const next = idx + (e.shiftKey ? -1 : 1);
      if (next >= p.rows.length) addRow({ field: f });
      else if (next >= 0) focusCell(p.rows[next].id, f);
      return;
    }
    if (wide && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && TEXT_FIELDS.has(f) && !e.shiftKey && !e.altKey) {
      const next = idx + (e.key === 'ArrowDown' ? 1 : -1);
      if (next >= 0 && next < p.rows.length) { e.preventDefault(); focusCell(p.rows[next].id, f); }
    }
    if (e.key === 'Escape') { input.blur(); host.focus({ preventScroll: true }); }
  });

  function focusCell(id, field = 'item') {
    const el = host.querySelector(`.row[data-id="${id}"] [data-f="${field}"]`);
    if (el) { el.focus({ preventScroll: false }); el.select?.(); el.scrollIntoView({ block: 'nearest' }); }
  }

  // ---------------------------------------------------------------- selection
  function toggleSel(id) { selected.has(id) ? selected.delete(id) : selected.add(id); anchorId = id; updateSelectionUI(); }
  function selectRange(a, b, additive) {
    const rows = proj().rows;
    const i = rows.findIndex((r) => r.id === a), j = rows.findIndex((r) => r.id === b);
    if (i < 0 || j < 0) return;
    if (!additive) selected.clear();
    for (let k = Math.min(i, j); k <= Math.max(i, j); k++) selected.add(rows[k].id);
    updateSelectionUI();
  }
  function selectAll() { proj().rows.forEach((r) => selected.add(r.id)); updateSelectionUI(); }
  function clearSelection() { selected.clear(); updateSelectionUI(); }
  function toggleSelectMode(on = !selectMode) { selectMode = on; if (!on) selected.clear(); expanded.clear(); render(); }
  function updateSelectionUI() {
    host.querySelectorAll('.row').forEach((el) => el.classList.toggle('selected', selected.has(el.dataset.id)));
    const n = selected.size;
    host.classList.toggle('has-sel', n > 0);
    const c = host.querySelector('.sel-count');
    if (c) c.textContent = n ? `${n} selected` : '';
  }

  // ---------------------------------------------------------------- row operations
  function addRow({ field = 'item', after = null } = {}) {
    const p = proj();
    if (!p) return;
    S.checkpoint();
    const r = S.newRow({ date: todayISO() });
    const i = after ? p.rows.findIndex((x) => x.id === after) + 1 : p.rows.length;
    p.rows.splice(i, 0, r);
    S.touch(p);
    if (!wide) { expanded.clear(); expanded.add(r.id); selectMode = false; }
    render({ id: r.id, field });
    onValues();
    S.emit('projects');
    return r;
  }

  function targetIds(ids) { return ids && ids.size ? ids : selected; }

  function duplicateRows(ids) {
    ids = targetIds(ids);
    const p = proj();
    if (!ids.size) return;
    S.checkpoint();
    const src = rowsInOrder(ids);
    const last = p.rows.indexOf(src[src.length - 1]);
    const copies = src.map((r) => ({ ...r, id: S.newRow().id }));
    p.rows.splice(last + 1, 0, ...copies);
    selected.clear(); copies.forEach((c) => selected.add(c.id));
    S.touch(p); render(); onValues(); S.emit('projects');
    toast(`Duplicated ${copies.length} item${copies.length > 1 ? 's' : ''}`);
  }

  function deleteRows(ids) {
    ids = new Set(targetIds(ids));
    const p = proj();
    if (!ids.size) return;
    S.checkpoint();
    p.rows = p.rows.filter((r) => !ids.has(r.id));
    ids.forEach((id) => { selected.delete(id); expanded.delete(id); });
    S.touch(p); render(); onValues(); S.emit('projects');
    toast(`Deleted ${ids.size} item${ids.size > 1 ? 's' : ''}`, { action: 'Undo', onAction: () => S.undo() });
  }

  function setClip(rows) {
    clip = { text: rowsToTSV(rows), rows: rows.map((r) => ({ ...r })) };
    return clip.text;
  }
  async function copyRows(ids) {
    ids = targetIds(ids);
    if (!ids.size) return;
    const text = setClip(rowsInOrder(ids));
    try { await navigator.clipboard.writeText(text); } catch {}
    toast(`Copied ${ids.size} item${ids.size > 1 ? 's' : ''}`);
  }
  async function pasteFromButton() {
    let text = null;
    try { text = await navigator.clipboard.readText(); } catch {}
    if (!text && clip.text) text = clip.text;
    if (!text) { toast('Nothing to paste — copy some rows first'); return; }
    pasteRows(text);
  }

  /** Insert pasted text as new rows (after the selection, or at the end). */
  function pasteRows(text) {
    const p = proj();
    let newRows;
    if (clip.text && text.trim() === clip.text.trim()) {
      newRows = clip.rows.map((r) => ({ ...r, id: S.newRow().id }));
    } else {
      let grid = parseTSV(text);
      if (grid.length && looksLikeHeader(grid[0])) grid = grid.slice(1);
      newRows = grid.filter((c) => c.some((v) => v.trim())).map((cells) => {
        const r = S.newRow();
        const fields = cells.length >= 6 ? SHEET_FIELDS : SHEET_FIELDS.slice(2); // full sheet rows, or item-first
        cells.forEach((v, k) => fields[k] && applyCell(r, fields[k], v));
        return r;
      });
    }
    if (!newRows.length) return;
    S.checkpoint();
    const sel = p.rows.filter((r) => selected.has(r.id));
    const at = sel.length ? p.rows.indexOf(sel[sel.length - 1]) + 1 : p.rows.length;
    p.rows.splice(at, 0, ...newRows);
    selected.clear(); newRows.forEach((r) => selected.add(r.id));
    S.touch(p); render(); onValues(); S.emit('projects');
    toast(`Pasted ${newRows.length} item${newRows.length > 1 ? 's' : ''}`);
  }

  /** Spreadsheet paste starting at a cell; spreads across columns/rows, adding rows as needed. */
  function pasteGrid(startId, field, text) {
    const p = proj();
    let grid = parseTSV(text);
    if (grid.length > 1 && looksLikeHeader(grid[0])) grid = grid.slice(1);
    if (!grid.length) return;
    S.checkpoint();
    let idx = p.rows.findIndex((r) => r.id === startId);
    const col = SHEET_FIELDS.indexOf(field);
    grid.forEach((cells, k) => {
      if (!p.rows[idx + k]) p.rows.push(S.newRow());
      const r = p.rows[idx + k];
      cells.forEach((v, c) => { const f = SHEET_FIELDS[col + c]; if (f) applyCell(r, f, v); });
    });
    S.touch(p); render({ id: startId, field }); onValues(); S.emit('projects');
    if (grid.length > 1) toast(`Pasted ${grid.length} rows`);
  }

  // Document-level clipboard: copies rows/cells and pastes from Numbers, Excel, Sheets or this app.
  const inSheet = (el) => el && host.contains(el);
  function onCopy(e, cut = false) {
    const t = document.activeElement;
    const isField = inSheet(t) && t.dataset?.f;
    const hasTextSel = isField && typeof t.selectionStart === 'number' && t.selectionStart !== t.selectionEnd;
    if (hasTextSel) return; // native text copy
    if (selected.size && (!isField || !t.value)) {
      e.preventDefault();
      e.clipboardData.setData('text/plain', setClip(rowsInOrder(selected)));
      toast(`${cut ? 'Cut' : 'Copied'} ${selected.size} item${selected.size > 1 ? 's' : ''}`);
      if (cut) deleteRows();
      return;
    }
    if (isField && !cut) { // copy whole cell when nothing is highlighted
      e.preventDefault();
      const r = rowById(t.closest('.row').dataset.id);
      e.clipboardData.setData('text/plain', t.dataset.f === 'done' ? (r.done ? 'TRUE' : 'FALSE') : String(r[t.dataset.f] ?? ''));
    }
  }
  document.addEventListener('copy', (e) => onCopy(e));
  document.addEventListener('cut', (e) => onCopy(e, true));
  document.addEventListener('paste', (e) => {
    if (document.querySelector('#layer .backdrop')) return;
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (!text || !proj()) return;
    const t = document.activeElement;
    const tag = t?.tagName;
    if (inSheet(t) && t.dataset?.f) {
      const f = t.dataset.f, id = t.closest('.row').dataset.id;
      if (/[\t\n]/.test(text.replace(/\n$/, ''))) { e.preventDefault(); pasteGrid(id, f, text); return; }
      if (f === 'date' || f === 'done') {
        e.preventDefault();
        const r = rowById(id);
        S.checkpoint();
        if (f === 'date') r.date = parseDate(text) || r.date; else r.done = parseBool(text);
        S.touch(); render({ id, field: f }); onValues();
      }
      return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return;
    e.preventDefault();
    pasteRows(text);
  });

  host.tabIndex = -1;
  return {
    render, addRow, selectAll, clearSelection, focusCell,
    deleteSelected: () => deleteRows(), duplicateSelected: () => duplicateRows(),
    hasSelection: () => selected.size > 0,
    resetForProject() { selected.clear(); expanded.clear(); selectMode = false; anchorId = null; },
    actionMenu,
  };
}
