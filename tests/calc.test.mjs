import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNum, rowTotal, summarize, progressFor, parseDate, parseTSV, rowsToTSV, rowsToCSV, applyCell, parseBool, looksLikeHeader } from '../js/calc.js';

test('parseNum handles currency, commas and blanks', () => {
  assert.equal(parseNum('£1,200.50'), 1200.5);
  assert.equal(parseNum(' 42 '), 42);
  assert.equal(parseNum('-3.5'), -3.5);
  assert.equal(parseNum('(10)'), -10);
  assert.equal(parseNum(''), null);
  assert.equal(parseNum('abc'), null);
  assert.equal(parseNum(null), null);
  assert.equal(parseNum(7), 7);
  assert.equal(parseNum('1.2.3'), 1.23);
});

test('rowTotal: qty × unit, qty defaults to 1, tasks have no total', () => {
  assert.equal(rowTotal({ qty: 2, unit: 64.5 }), 129);
  assert.equal(rowTotal({ qty: null, unit: 10 }), 10);
  assert.equal(rowTotal({ qty: 3, unit: null }), null);
  assert.equal(rowTotal({ qty: 3, unit: 0.1 }), 0.3); // no float noise
  assert.equal(rowTotal({ qty: '1.5', unit: '£2.00' }), 3);
});

test('summarize: estimated, grand total, remaining, percentages', () => {
  const p = {
    budget: 1000, savingsGoal: 500, savedAmount: 125,
    rows: [
      { done: true, item: 'A', qty: 1, unit: 420 },
      { done: false, item: 'B', qty: 2, unit: 64.5 },
      { done: false, item: 'Task only', qty: null, unit: null },
      { done: false, item: '', qty: null, unit: null, notes: '' }, // blank row ignored for completion
    ],
  };
  const s = summarize(p);
  assert.equal(s.estimated, 549);
  assert.equal(s.grandTotal, 420);
  assert.equal(s.remaining, 451);
  assert.equal(s.count, 3);
  assert.equal(s.done, 1);
  assert.ok(Math.abs(s.taskPct - 33.333) < 0.01);
  assert.equal(s.budgetPct, 42);
  assert.equal(s.savingsPct, 25);
});

test('summarize: no budget → remaining null; empty project → 0%', () => {
  const s = summarize({ rows: [] });
  assert.equal(s.remaining, null);
  assert.equal(s.taskPct, 0);
  assert.equal(s.budgetPct, null);
});

test('progressFor modes', () => {
  const p = { progressMode: 'budget', budget: 200, rows: [{ done: true, item: 'x', unit: 300 }] };
  assert.equal(progressFor(p).pct, 150);
  p.progressMode = 'savings';
  assert.ok(progressFor(p).hint);
  p.progressMode = 'tasks';
  assert.equal(progressFor(p).pct, 100);
});

test('dates, booleans and TSV parsing', () => {
  assert.equal(parseDate('2026-03-04'), '2026-03-04');
  assert.equal(parseDate('04/03/2026'), '2026-03-04'); // UK day-first
  assert.equal(parseDate('4.3.26'), '2026-03-04');
  assert.equal(parseDate(''), null);
  assert.ok(parseBool('TRUE') && parseBool('✓') && parseBool('yes'));
  assert.ok(!parseBool('FALSE') && !parseBool(''));
  assert.deepEqual(parseTSV('a\tb\r\nc\td\n'), [['a', 'b'], ['c', 'd']]);
  assert.ok(looksLikeHeader(['Complete', 'Date', 'Item', 'Quantity']));
});

test('TSV round trip through applyCell', () => {
  const rows = [{ done: true, date: '2026-01-02', item: 'Lamp\twith tab', qty: 2, unit: 5, notes: 'n' }];
  const tsv = rowsToTSV(rows);
  const cells = parseTSV(tsv)[0];
  const fields = ['done', 'date', 'item', 'qty', 'unit', 'total', 'notes'];
  const r = {};
  cells.forEach((v, i) => applyCell(r, fields[i], v));
  assert.deepEqual(r, { done: true, date: '2026-01-02', item: 'Lamp with tab', qty: 2, unit: 5, notes: 'n' });
});

test('CSV escapes quotes and commas', () => {
  const csv = rowsToCSV([{ done: false, date: '2026-01-01', item: 'Desk, "oak"', qty: 1, unit: 10, notes: '' }], 'GBP');
  assert.match(csv, /"Desk, ""oak"""/);
  assert.match(csv.split('\r\n')[0], /Unit price \(GBP\)/);
});
