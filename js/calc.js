// Pure calculation logic (no DOM) — unit tested in tests/calc.test.mjs

export function parseNum(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v).trim();
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s.replace(/[^\d.\-]/g, ''));
  s = s.replace(/[^\d.]/g, '');
  if (!s || s === '.') return null;
  // keep only the first decimal point
  const i = s.indexOf('.');
  if (i !== -1) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, '');
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Row total = quantity × unit price. Missing quantity counts as 1. No unit price → no financial value. */
export function rowTotal(row) {
  const unit = parseNum(row.unit);
  if (unit === null) return null;
  const qty = parseNum(row.qty);
  return round2((qty === null ? 1 : qty) * unit);
}

export function isBlankRow(row) {
  return !String(row.item || '').trim() && parseNum(row.unit) === null && parseNum(row.qty) === null && !String(row.notes || '').trim() && !row.done;
}

/**
 * Financial summary for a project.
 *  estimated  — total of every item in the sheet
 *  grandTotal — total of completed (ticked) items
 *  remaining  — target budget − estimated (null when no budget set)
 */
export function summarize(project) {
  const rows = project.rows || [];
  let estimated = 0, grandTotal = 0, done = 0, count = 0, priced = 0;
  for (const r of rows) {
    const t = rowTotal(r);
    if (t !== null) { estimated += t; priced++; if (r.done) grandTotal += t; }
    if (isBlankRow(r)) continue;
    count++;
    if (r.done) done++;
  }
  estimated = round2(estimated);
  grandTotal = round2(grandTotal);
  const budget = parseNum(project.budget);
  const goal = parseNum(project.savingsGoal);
  const saved = parseNum(project.savedAmount) ?? 0;
  const remaining = budget === null ? null : round2(budget - estimated);
  const taskPct = count ? (done / count) * 100 : 0;
  const budgetPct = budget && budget > 0 ? (grandTotal / budget) * 100 : null;
  const savingsPct = goal && goal > 0 ? (saved / goal) * 100 : null;
  return { estimated, grandTotal, remaining, budget, goal, saved, done, count, priced, taskPct, budgetPct, savingsPct };
}

export function progressFor(project, s = summarize(project)) {
  const mode = project.progressMode || 'tasks';
  if (mode === 'budget') {
    return { mode, pct: s.budgetPct, label: 'Budget used', hint: s.budget ? null : 'Set a target budget' };
  }
  if (mode === 'savings') {
    return { mode, pct: s.savingsPct, label: 'Saved', hint: s.goal ? null : 'Set a savings goal' };
  }
  return { mode: 'tasks', pct: s.taskPct, label: `${s.done} of ${s.count} complete`, hint: s.count ? null : 'Add your first item' };
}

// ---- Clipboard / CSV helpers -------------------------------------------------

export const SHEET_FIELDS = ['done', 'date', 'item', 'qty', 'unit', 'total', 'notes'];
export const SHEET_HEADERS = ['Complete', 'Date', 'Item', 'Quantity', 'Unit price', 'Total', 'Notes'];

export function parseBool(v) {
  return /^(true|yes|y|x|✓|✔|1|done|complete|completed)$/i.test(String(v ?? '').trim());
}

/** Accepts yyyy-mm-dd, dd/mm/yyyy, dd-mm-yy etc. Returns ISO date or null. */
export function parseDate(v) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; return iso(y, +m[2], +m[1]); }
  const d = new Date(s);
  if (!isNaN(d)) return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return null;
}
function iso(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Parse tab/newline separated text (from Numbers, Excel, Sheets or this app). */
export function parseTSV(text) {
  const t = String(text ?? '').replace(/\r\n?/g, '\n').replace(/\n$/, '');
  if (!t) return [];
  return t.split('\n').map((line) => line.split('\t'));
}

export function rowsToTSV(rows, withHeader = false) {
  const clean = (s) => String(s ?? '').replace(/[\t\n\r]+/g, ' ');
  const lines = rows.map((r) => [r.done ? 'TRUE' : 'FALSE', r.date || '', clean(r.item), r.qty ?? '', r.unit ?? '', rowTotal(r) ?? '', clean(r.notes)].join('\t'));
  if (withHeader) lines.unshift(SHEET_HEADERS.join('\t'));
  return lines.join('\n');
}

export function rowsToCSV(rows, currency) {
  const q = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = [...SHEET_HEADERS.slice(0, 4), `Unit price (${currency})`, `Total (${currency})`, 'Notes'];
  const lines = [head.map(q).join(',')];
  for (const r of rows) {
    lines.push([r.done ? 'Yes' : 'No', r.date || '', r.item || '', r.qty ?? '', r.unit ?? '', rowTotal(r) ?? '', r.notes || ''].map(q).join(','));
  }
  return lines.join('\r\n');
}

/** Apply one pasted cell value to a row field. Returns true if the field was applied. */
export function applyCell(row, field, raw) {
  const v = String(raw ?? '').trim();
  switch (field) {
    case 'done': row.done = parseBool(v); return true;
    case 'date': { const d = parseDate(v); if (d) row.date = d; else if (!v) row.date = ''; return true; }
    case 'item': row.item = v; return true;
    case 'notes': row.notes = v; return true;
    case 'qty': row.qty = parseNum(v); return true;
    case 'unit': row.unit = parseNum(v); return true;
    default: return false; // total is computed
  }
}

/** Header row detection when pasting a copied sheet with headers */
export function looksLikeHeader(cells) {
  const joined = cells.join(' ').toLowerCase();
  return /item/.test(joined) && /(quantity|qty|unit|price|total|date)/.test(joined);
}
