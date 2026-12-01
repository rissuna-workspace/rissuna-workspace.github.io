// CSV export, PDF export (via the system print dialog → Save as PDF), backup and restore.
import * as S from './store.js';
import { rowsToCSV, rowTotal, summarize, progressFor } from './calc.js';
import { download, safeName, money, fmtDate, esc, todayISO } from './util.js';
import { orbitSVG } from './logo.js';
import { toast, confirmDialog } from './ui.js';
import { forgetWallpaperCache, applyTheme } from './appearance.js';

export function exportCSV(p = S.active()) {
  if (!p) return;
  // BOM so Excel/Numbers read £ and other symbols correctly
  download(`${safeName(p.name)}-${todayISO()}.csv`, '﻿' + rowsToCSV(p.rows, p.currency), 'text/csv;charset=utf-8');
  toast('CSV exported');
}

export function buildPrintHTML(p) {
  const s = summarize(p);
  const pr = progressFor(p, s);
  const m = (n) => esc(money(n, p.currency));
  const rows = p.rows.map((r, i) => {
    const t = rowTotal(r);
    return `<tr class="${r.done ? 'done' : ''}"><td>${i + 1}</td><td class="ck">${r.done ? '✓' : ''}</td><td>${esc(fmtDate(r.date))}</td>
      <td>${esc(r.item)}</td><td class="n">${r.qty ?? ''}</td><td class="n">${r.unit === null || r.unit === '' || r.unit === undefined ? '' : m(r.unit)}</td>
      <td class="n">${t === null ? '' : m(t)}</td><td>${esc(r.notes)}</td></tr>`;
  }).join('');
  return `
    <header class="pr-head">
      <div class="pr-brand">${orbitSVG()}<div><div class="pr-name">RISSUNA</div><div class="pr-sub">WORKSPACE</div></div></div>
      <div class="pr-meta">Exported ${esc(fmtDate(todayISO()))}</div>
    </header>
    <h1>${esc(p.name)}</h1>
    <div class="pr-sum">
      <div><span>Target budget</span><b>${s.budget === null ? '—' : m(s.budget)}</b></div>
      <div><span>Estimated cost</span><b>${m(s.estimated)}</b></div>
      <div><span>Remaining</span><b>${s.remaining === null ? '—' : m(s.remaining)}</b></div>
      <div><span>Grand total (completed)</span><b>${m(s.grandTotal)}</b></div>
      <div><span>Complete</span><b>${Math.round(s.taskPct)}%</b></div>
      ${pr.mode === 'savings' && s.goal ? `<div><span>Savings</span><b>${m(s.saved)} / ${m(s.goal)}</b></div>` : ''}
    </div>
    <table>
      <thead><tr><th>#</th><th>✓</th><th>Date</th><th>Item</th><th class="n">Qty</th><th class="n">Unit price</th><th class="n">Total</th><th>Notes</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="8">No items</td></tr>'}</tbody>
      <tfoot><tr><td colspan="6">Estimated cost (all items)</td><td class="n">${m(s.estimated)}</td><td></td></tr>
      <tr><td colspan="6">Grand total (completed items)</td><td class="n">${m(s.grandTotal)}</td><td></td></tr></tfoot>
    </table>
    <footer class="pr-foot">Created ${esc(new Date(p.createdAt).toLocaleDateString('en-GB'))} · Last edited ${esc(new Date(p.updatedAt).toLocaleString('en-GB'))}</footer>`;
}

export function exportPDF(p = S.active()) {
  if (!p) return;
  const root = document.getElementById('print-root');
  root.innerHTML = buildPrintHTML(p);
  const prevTitle = document.title;
  document.title = `${p.name} — RISSUNA Workspace`; // becomes the PDF file name
  const restore = () => { document.title = prevTitle; window.removeEventListener('afterprint', restore); };
  window.addEventListener('afterprint', restore);
  setTimeout(() => { window.print(); setTimeout(restore, 1500); }, 60);
}

// ---- Backup / restore ---------------------------------------------------------
const blobToDataURL = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });

export async function backup({ includeImages = true } = {}) {
  const wallpapers = {};
  if (includeImages) {
    try {
      for (const k of await S.idbKeys()) { const b = await S.idbGet(k); if (b) wallpapers[k] = await blobToDataURL(b); }
    } catch {}
  }
  const data = { app: 'rissuna-workspace', version: S.SCHEMA_VERSION, exportedAt: new Date().toISOString(), state: S.state, wallpapers };
  download(`rissuna-backup-${todayISO()}.json`, JSON.stringify(data), 'application/json');
  toast('Backup saved');
}

export async function restoreFromFile(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { toast('That file could not be read'); return false; }
  if (data?.app !== 'rissuna-workspace' || !data.state?.projects) { toast('Not a RISSUNA Workspace backup'); return false; }
  const n = data.state.projects.length;
  const ok = await confirmDialog({
    title: 'Restore backup?',
    message: `This replaces everything on this device with the backup from ${new Date(data.exportedAt).toLocaleString('en-GB')} (${n} project${n === 1 ? '' : 's'}).`,
    confirm: 'Restore', danger: true,
  });
  if (!ok) return false;
  try {
    for (const k of await S.idbKeys()) await S.idbDel(k);
    for (const [k, url] of Object.entries(data.wallpapers || {})) await S.idbSet(k, await (await fetch(url)).blob());
  } catch {}
  forgetWallpaperCache();
  S.replaceState(data.state);
  applyTheme();
  toast('Backup restored');
  return true;
}
