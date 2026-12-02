// End-to-end test of the running app (Mac + iPhone layouts).
// Usage: node tests/e2e.cjs [baseUrl] [screenshotDir]
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://localhost:8080/';
const OUT = process.argv[3] || path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });

let passed = 0, failed = 0, curPage = null;
async function step(name, fn) {
  try { await fn(); passed++; console.log('  ✓', name); }
  catch (e) { failed++; console.log('  ✗', name, '\n     ', e.message.split('\n')[0]); await curPage?.screenshot({ path: path.join(OUT, `fail-${failed}.png`) }).catch(() => {}); }
}
function eq(a, b, msg = '') { if (a !== b) throw new Error(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
function ok(v, msg) { if (!v) throw new Error(msg || 'assertion failed'); }

const text = (p, sel) => p.locator(sel).first().innerText();
const rowCount = (p) => p.locator('#sheet .rows .row').count();
const project = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.__rissuna.S.active())));

// Test fixture: a project with known figures (the shipped example project has none).
async function installFixture(page) {
  await page.goto(BASE + 'robots.txt'); // same site, no app running (the app saves on close)
  await page.evaluate(() => {
    localStorage.clear(); indexedDB.deleteDatabase('rissuna-workspace');
    const d = new Date();
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const row = (o) => ({ id: Math.random().toString(36).slice(2, 12), done: false, date, item: '', qty: null, unit: null, notes: '', ...o });
    const p = { id: 'fixture1', name: 'Studio Refresh', createdAt: Date.now(), updatedAt: Date.now(), currency: 'GBP', budget: 1500,
      savingsGoal: null, savedAmount: null, progressMode: 'tasks', themeEnabled: false, theme: null, rows: [
        row({ item: 'Oak desk', qty: 1, unit: 420, done: true, notes: 'Collected Saturday' }),
        row({ item: 'Desk lamp', qty: 2, unit: 64.5 }),
        row({ item: 'Acoustic panels', qty: 6, unit: 32 }),
        row({ item: 'Book the electrician', notes: 'Task — no cost yet' })] };
    localStorage.setItem('rissuna.workspace.v1', JSON.stringify({ version: 1, projects: [p], activeId: p.id, prefs: {} }));
  });
  await page.goto(BASE);
}

async function paste(p, selector, data) {
  await p.evaluate(([sel, d]) => {
    const el = sel ? document.querySelector(sel) : document.body;
    if (sel) el.focus(); else document.activeElement?.blur();
    const dt = new DataTransfer(); dt.setData('text/plain', d);
    (sel ? el : document).dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, [selector, data]);
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  // =========================================================== MAC
  console.log('\nMac layout (1440×900)');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, locale: 'en-GB' });
  const p = await ctx.newPage(); curPage = p;
  p.on('pageerror', (e) => errors.push('mac: ' + e.message));
  await p.goto(BASE);
  await p.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase('rissuna-workspace'); });
  await p.reload();
  await p.waitForSelector('#sheet .grid');

  await step('first run shows a generic example project with no figures', async () => {
    const pr = await project(p);
    eq(pr.name, 'Example project');
    eq(pr.budget, null);
    ok(pr.rows.every((r) => r.qty === null && r.unit === null), 'no quantities or prices');
    eq(await text(p, '[data-v=estimated]'), '£0.00');
    eq(await text(p, '[data-v=remaining]'), '—');
  });

  await installFixture(p);
  await p.waitForSelector('#sheet .grid');

  await step('seeded project loads with branding, ring and 4 rows', async () => {
    eq(await rowCount(p), 4);
    ok(await p.locator('.brand-name').first().isVisible(), 'brand visible');
    eq((await text(p, '.brand-name')).trim(), 'RISSUNA');
    eq(await p.locator('.holo .hr-base path').count(), 60, 'ring segments');
  });

  await step('add item: today’s date, automatic row total and summary', async () => {
    await p.click('.add-row');
    eq(await rowCount(p), 5);
    const last = p.locator('#sheet .rows .row').nth(4);
    const today = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
    eq(await last.locator('[data-f=date]').inputValue(), today, 'date');
    ok(await last.locator('[data-f=item]').evaluate((el) => el === document.activeElement), 'item focused');
    await p.keyboard.type('Monitor arm');
    await last.locator('[data-f=qty]').fill('3');
    await last.locator('[data-f=unit]').fill('£25.50');
    eq(await last.locator('[data-total]').innerText(), '£76.50');
    eq(await text(p, '[data-v=estimated]'), '£817.50'); // 741 + 76.50
    eq(await text(p, '[data-v=remaining]'), '£682.50'); // 1500 − 817.50
  });

  await step('completion checkbox drives ring, grand total and completion', async () => {
    await p.locator('#sheet .rows .row').nth(1).locator('[data-f=done]').check();
    eq(await text(p, '[data-v=grand]'), '£549.00');
    eq(await text(p, '[data-v=completion]'), '40%');
    await p.waitForTimeout(800);
    eq(await text(p, '.ring-pct .num'), '40');
    eq(await text(p, '#tb-grand'), '£549.00');
  });

  await step('undo / redo (⌘Z / ⇧⌘Z)', async () => {
    await p.locator('body').click({ position: { x: 700, y: 870 } }).catch(() => {});
    await p.evaluate(() => document.activeElement.blur());
    await p.keyboard.press('Control+z');
    eq(await text(p, '[data-v=completion]'), '20%');
    await p.keyboard.press('Control+Shift+z');
    eq(await text(p, '[data-v=completion]'), '40%');
    await p.click('[data-cmd=undo]:visible');
    eq(await text(p, '[data-v=completion]'), '20%');
    await p.click('[data-cmd=redo]:visible');
    eq(await text(p, '[data-v=completion]'), '40%');
  });

  await step('duplicate and delete individual rows', async () => {
    const row = p.locator('#sheet .rows .row').nth(2);
    await row.hover();
    await row.locator('[data-act=dup]').click();
    eq(await rowCount(p), 6);
    const pr = await project(p);
    eq(pr.rows[3].item, pr.rows[2].item, 'copy below original');
    await p.locator('#sheet .rows .row').nth(3).hover();
    await p.locator('#sheet .rows .row').nth(3).locator('[data-act=del]').click();
    eq(await rowCount(p), 5);
  });

  await step('multi-row selection + copy/paste rows', async () => {
    await p.locator('#sheet .rows .row').nth(0).locator('.c-sel').click();
    await p.locator('#sheet .rows .row').nth(1).locator('.c-sel').click({ modifiers: ['Shift'] });
    eq(await p.locator('#sheet .row.selected').count(), 2);
    ok((await text(p, '.sel-count')).includes('2 selected'));
    const copied = await p.evaluate(() => {
      const dt = new DataTransfer();
      const ev = new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true });
      document.dispatchEvent(ev);
      return dt.getData('text/plain');
    });
    ok(copied.split('\n').length === 2 && copied.includes('Oak desk'), 'TSV copied: ' + copied);
    await paste(p, null, copied);
    eq(await rowCount(p), 7);
    const pr = await project(p);
    eq(pr.rows[2].item, 'Oak desk'); // pasted after selection
  });

  await step('keyboard: Delete removes selected rows, Escape clears', async () => {
    eq(await p.locator('#sheet .row.selected').count(), 2);
    await p.keyboard.press('Delete');
    eq(await rowCount(p), 5);
    await p.keyboard.press('Control+z');
    eq(await rowCount(p), 7);
    await p.keyboard.press('Escape');
    eq(await p.locator('#sheet .row.selected').count(), 0);
    await p.keyboard.press('Control+z'); // back to 5 rows (undo the paste)
    eq(await rowCount(p), 5);
  });

  await step('spreadsheet paste from Numbers/Excel spreads across cells and adds rows', async () => {
    const before = await rowCount(p);
    await paste(p, '#sheet .rows .row:last-child [data-f=item]', 'Cable tray\t4\t12.5\nPlant\t1\t30\nRug\t1\t199');
    eq(await rowCount(p), before + 2);
    const pr = await project(p);
    const last3 = pr.rows.slice(-3).map((r) => [r.item, r.qty, r.unit]);
    eq(JSON.stringify(last3), JSON.stringify([['Cable tray', 4, 12.5], ['Plant', 1, 30], ['Rug', 1, 199]]));
  });

  await step('Enter moves down, ⌘↵ adds a row, ↑ moves up', async () => {
    const n = await rowCount(p);
    await p.locator('#sheet .rows .row').nth(0).locator('[data-f=item]').focus();
    await p.keyboard.press('Enter');
    eq(await p.evaluate(() => document.activeElement.closest('.row') === document.querySelectorAll('#sheet .rows .row')[1]), true);
    await p.keyboard.press('ArrowUp');
    eq(await p.evaluate(() => document.activeElement.closest('.row') === document.querySelectorAll('#sheet .rows .row')[0]), true);
    await p.keyboard.press('Control+Enter');
    eq(await rowCount(p), n + 1);
    await p.keyboard.press('Escape');
    await p.keyboard.press('Control+z');
    eq(await rowCount(p), n);
  });

  await step('drag and drop reorders rows', async () => {
    const before = (await project(p)).rows.map((r) => r.item);
    const h = p.locator('#sheet .rows .row').nth(0).locator('.c-sel');
    const target = p.locator('#sheet .rows .row').nth(2);
    const a = await h.boundingBox(), b = await target.boundingBox();
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await p.mouse.down();
    for (let i = 1; i <= 10; i++) await p.mouse.move(a.x + a.width / 2, a.y + (b.y + b.height * 0.8 - a.y) * (i / 10));
    await p.mouse.up();
    const after = (await project(p)).rows.map((r) => r.item);
    eq(after[2], before[0], 'first row moved to third');
    eq(after[0], before[1]);
  });

  await step('budget target is optional and editable; budget-mode ring', async () => {
    await p.fill('#budget-input', '');
    eq(await text(p, '[data-v=remaining]'), '—');
    await p.fill('#budget-input', '2000');
    await p.click('[data-mode=budget]');
    const s = await p.evaluate(() => document.querySelector('.ring-label').textContent);
    ok(s.includes('of £2,000.00'), s);
  });

  await step('savings mode with goal and amount saved', async () => {
    await p.click('[data-mode=savings]');
    await p.fill('#savingsGoal', '400');
    await p.fill('#savedAmount', '100');
    await p.waitForTimeout(800);
    eq(await text(p, '.ring-pct .num'), '25');
    await p.click('[data-mode=tasks]');
  });

  await step('currency change (GBP → EUR) reformats values', async () => {
    await p.selectOption('.sheet-bar select', 'EUR');
    ok((await text(p, '[data-v=estimated]')).startsWith('€'));
    await p.selectOption('.sheet-bar select', 'GBP');
  });

  await step('progress ring collapses and expands (remembered)', async () => {
    await p.click('#ring-toggle');
    ok(await p.locator('#ring-panel.collapsed').count());
    ok(await p.locator('#ring-inline').isVisible());
    await p.click('#ring-inline');
    eq(await p.locator('#ring-panel.collapsed').count(), 0);
  });

  await step('projects: create, rename, duplicate, search, reorder, delete', async () => {
    await p.click('.side-projects .new-proj');
    await p.fill('.sheet input.field', 'Kitchen plan');
    await p.click('.sheet .btn.primary');
    await p.waitForTimeout(300);
    eq((await project(p)).name, 'Kitchen plan');
    eq(await rowCount(p), 0);
    eq(await p.locator('.side-projects .pitem').count(), 2);
    // rename via title click
    await p.click('.proj-switch');
    await p.fill('.sheet input.field', 'Kitchen renovation');
    await p.click('.sheet .btn.primary');
    await p.waitForTimeout(300);
    eq(await text(p, '#proj-name'), 'Kitchen renovation');
    // duplicate Studio Refresh via menu
    await p.locator('.side-projects .pitem', { hasText: 'Studio Refresh' }).locator('[data-act=more]').click();
    await p.click('.menu-item:has-text("Duplicate")');
    await p.waitForTimeout(200);
    eq((await project(p)).name, 'Studio Refresh copy');
    eq(await p.locator('.side-projects .pitem').count(), 3);
    // search
    await p.fill('.side-projects input[type=search]', 'kitchen');
    eq(await p.locator('.side-projects .pitem').count(), 1);
    await p.fill('.side-projects input[type=search]', '');
    // reorder by drag (move first to last)
    const names = () => p.evaluate(() => window.__rissuna.S.state.projects.map((x) => x.name));
    const before = await names();
    const g = await p.locator('.side-projects .pitem .grip').nth(0).boundingBox();
    const last = await p.locator('.side-projects .pitem').nth(2).boundingBox();
    await p.mouse.move(g.x + 5, g.y + 5); await p.mouse.down();
    for (let i = 1; i <= 8; i++) await p.mouse.move(g.x + 5, g.y + (last.y + last.height - g.y) * (i / 8));
    await p.mouse.up();
    const after = await names();
    eq(after[2], before[0], 'project reordered');
    // delete the copy
    await p.locator('.side-projects .pitem', { hasText: 'Studio Refresh copy' }).locator('[data-act=more]').click();
    await p.click('.menu-item:has-text("Delete")');
    await p.click('.sheet .btn.danger');
    await p.waitForTimeout(300);
    eq(await p.locator('.side-projects .pitem').count(), 2);
    await p.locator('.side-projects .pitem', { hasText: 'Studio Refresh' }).click();
    eq((await project(p)).name, 'Studio Refresh');
  });

  await step('automatic local saving survives reload', async () => {
    const before = await project(p);
    await p.waitForTimeout(500);
    await p.reload();
    await p.waitForSelector('#sheet .grid');
    const after = await project(p);
    eq(JSON.stringify(after.rows), JSON.stringify(before.rows));
    eq(after.budget, 2000);
    ok(after.createdAt && after.updatedAt >= after.createdAt, 'timestamps');
  });

  await step('CSV export downloads a valid file', async () => {
    const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => import('./js/exporter.js').then((m) => m.exportCSV()))]);
    const f = path.join(OUT, dl.suggestedFilename()); await dl.saveAs(f);
    const csv = fs.readFileSync(f, 'utf8');
    ok(csv.includes('Complete,Date,Item,Quantity,Unit price (GBP),Total (GBP),Notes'), 'header');
    ok(csv.includes('Oak desk'), 'content');
  });

  await step('PDF export renders a print document', async () => {
    await p.evaluate(() => { window.print = () => { window.__printed = true; }; });
    await p.click('[data-cmd=export]');
    await p.click('.menu-item:has-text("Export PDF")');
    await p.waitForTimeout(200);
    ok(await p.evaluate(() => window.__printed), 'print invoked');
    ok((await p.locator('#print-root table tbody tr').count()) >= 5, 'rows in print view');
    await p.emulateMedia({ media: 'print' });
    await p.pdf({ path: path.join(OUT, 'export.pdf'), format: 'A4', landscape: true });
    await p.emulateMedia({ media: 'screen' });
  });

  await step('Appearance Studio: preset, sliders, light mode, saved', async () => {
    await p.click('.tb-right [data-cmd=appearance]');
    await p.click('.preset[title=Nebula]');
    eq(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '#a78bfa');
    await p.locator('input[data-k=glass]').fill('0.2');
    eq(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--glass-a').trim()), '0.2');
    await p.screenshot({ path: path.join(OUT, 'mac-studio.png') });
    await p.click('[data-mode=light]');
    eq(await p.evaluate(() => document.documentElement.dataset.mode), 'light');
    await p.waitForTimeout(400);
    await p.reload(); await p.waitForSelector('#sheet .grid');
    eq(await p.evaluate(() => document.documentElement.dataset.mode), 'light');
    await p.screenshot({ path: path.join(OUT, 'mac-light.png') });
  });

  await step('wallpaper photo + per-project theme', async () => {
    // make a small gradient PNG to upload
    const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 400, 300); gr.addColorStop(0, '#0f766e'); gr.addColorStop(1, '#1e1b4b'); g.fillStyle = gr; g.fillRect(0, 0, 400, 300); return c.toDataURL('image/png'); });
    const file = path.join(OUT, 'wall.png'); fs.writeFileSync(file, Buffer.from(png.split(',')[1], 'base64'));
    await p.click('.tb-right [data-cmd=appearance]');
    await p.click('.preset[title=Emerald]');
    await p.setInputFiles('input[data-k=wallpaperFile]', file);
    await p.waitForFunction(() => document.body.classList.contains('has-photo'));
    await p.click('[data-scope=project]');
    await p.check('input[data-k=projectOn]');
    await p.click('.preset[title=Solar]');
    eq(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '#f59e0b');
    await p.keyboard.press('Escape');
    await p.locator('.side-projects .pitem', { hasText: 'Kitchen' }).click();
    await p.waitForTimeout(200);
    eq(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '#34d399', 'other project uses main theme');
    await p.locator('.side-projects .pitem', { hasText: 'Studio Refresh' }).click();
    await p.waitForTimeout(200);
    eq(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '#f59e0b', 'project theme restored');
  });

  let backupFile;
  await step('backup is encrypted; restore needs the passphrase', async () => {
    await p.click('.side-foot [data-cmd=more]');
    await p.click('[data-m=backup]');
    await p.fill('.backdrop.open .pass-form input >> nth=0', 'backup-pass-1');
    await p.fill('.backdrop.open .pass-form input >> nth=1', 'backup-pass-1');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.backdrop.open .pass-form .btn.primary')]);
    backupFile = path.join(OUT, dl.suggestedFilename()); await dl.saveAs(backupFile);
    const raw = fs.readFileSync(backupFile, 'utf8');
    const data = JSON.parse(raw);
    eq(data.encrypted, true);
    ok(!raw.includes('Oak desk') && !raw.includes('Studio Refresh'), 'no readable project data in backup');
    await p.keyboard.press('Escape');
    // wreck the data, then restore
    await p.evaluate(() => { const S = window.__rissuna.S; S.deleteProject(S.state.projects[0].id); });
    eq(await p.locator('.side-projects .pitem').count(), 1);
    await p.click('.side-foot [data-cmd=more]');
    await p.setInputFiles('input[data-m=restore]', backupFile);
    await p.fill('.backdrop.open .pass-form input', 'wrong-passphrase');
    await p.click('.backdrop.open .pass-form .btn.primary');
    await p.waitForSelector('.form-error:has-text("not correct")');
    await p.fill('.backdrop.open .pass-form input', 'backup-pass-1');
    await p.click('.backdrop.open .pass-form .btn.primary');
    await p.click('.sheet .btn.danger:has-text("Restore")');
    await p.waitForTimeout(600);
    eq(await p.locator('.side-projects .pitem').count(), 2);
    ok(await p.evaluate(async () => !!(await window.__rissuna.S.idbGet('wallpaper'))?.size), 'wallpaper restored');
  });

  await step('set passcode: data and photos encrypted at rest', async () => {
    await p.keyboard.press('Escape').catch(() => {});
    await p.click('.side-foot [data-cmd=more]');
    await p.click('[data-m=enable-enc]');
    await p.fill('.backdrop.open .pass-form input >> nth=0', 'orbit-2026');
    await p.fill('.backdrop.open .pass-form input >> nth=1', 'orbit-2026');
    await p.click('.backdrop.open .pass-form .btn.primary');
    await p.waitForSelector('#toast.show:has-text("Workspace encrypted")');
    const stored = await p.evaluate(async () => {
      const ls = { plain: localStorage.getItem('rissuna.workspace.v1'), enc: localStorage.getItem('rissuna.workspace.enc') };
      const db = await new Promise((r) => { const q = indexedDB.open('rissuna-workspace'); q.onsuccess = () => r(q.result); });
      const recs = await new Promise((r) => { const q = db.transaction('blobs').objectStore('blobs').getAll(); q.onsuccess = () => r(q.result); });
      return { ...ls, imgs: recs.map((x) => !!x.enc) };
    });
    eq(stored.plain, null, 'plain copy removed');
    ok(stored.enc && !stored.enc.includes('Studio') && !stored.enc.includes('Oak'), 'vault unreadable');
    ok(stored.imgs.length && stored.imgs.every(Boolean), 'images encrypted');
    ok(await p.locator('.tb-right [data-cmd=lock]').isVisible(), 'lock button shown');
  });

  await step('lock screen: wrong passcode rejected, right one opens', async () => {
    await p.click('.tb-right [data-cmd=lock]');
    await p.waitForSelector('.lock-screen');
    eq(await p.locator('#sheet .grid').count(), 0, 'app hidden while locked');
    await p.screenshot({ path: path.join(OUT, 'mac-lock.png') });
    await p.fill('.lock-input', 'nope-nope');
    await p.click('.lock-card .btn.primary');
    await p.waitForSelector('.form-error:has-text("Incorrect")');
    await p.fill('.lock-input', 'orbit-2026');
    await p.click('.lock-card .btn.primary');
    await p.waitForSelector('#sheet .grid');
    eq(await p.locator('.side-projects .pitem').count(), 2);
    ok(await p.evaluate(async () => (await window.__rissuna.S.idbGet('wallpaper'))?.type === 'image/jpeg'), 'photo decrypts');
  });

  await step('edits save encrypted and survive relock', async () => {
    await p.locator('#sheet .rows .row').nth(0).locator('[data-f=notes]').fill('secret note');
    await p.waitForTimeout(600);
    ok(!(await p.evaluate(() => localStorage.getItem('rissuna.workspace.enc'))).includes('secret note'), 'note not readable');
    await p.reload();
    await p.fill('.lock-input', 'orbit-2026');
    await p.press('.lock-input', 'Enter');
    await p.waitForSelector('#sheet .grid');
    eq(await p.locator('#sheet .rows .row').nth(0).locator('[data-f=notes]').inputValue(), 'secret note');
  });

  await step('change passcode, then turn encryption off', async () => {
    await p.click('.side-foot [data-cmd=more]');
    await p.click('[data-m=change-pass]');
    await p.fill('.backdrop.open .pass-form input', 'orbit-2026');
    await p.click('.backdrop.open .pass-form .btn.primary');
    await p.waitForSelector('.sheet-title:has-text("New passcode")');
    await p.fill('.backdrop.open .pass-form input >> nth=0', 'nebula-77');
    await p.fill('.backdrop.open .pass-form input >> nth=1', 'nebula-77');
    await p.click('.backdrop.open .pass-form .btn.primary');
    await p.waitForSelector('#toast.show:has-text("Passcode changed")');
    await p.reload();
    await p.fill('.lock-input', 'orbit-2026'); await p.press('.lock-input', 'Enter');
    await p.waitForSelector('.form-error:has-text("Incorrect")');
    await p.fill('.lock-input', 'nebula-77'); await p.press('.lock-input', 'Enter');
    await p.waitForSelector('#sheet .grid');
    await p.click('.side-foot [data-cmd=more]');
    await p.click('[data-m=disable-enc]');
    await p.click('.sheet.small .btn.danger:has-text("Turn off")');
    await p.fill('.backdrop.open .pass-form input', 'nebula-77');
    await p.click('.backdrop.open .pass-form .btn.primary');
    await p.waitForSelector('#toast.show:has-text("Encryption turned off")');
    eq(await p.evaluate(() => localStorage.getItem('rissuna.workspace.enc')), null);
    await p.reload(); await p.waitForSelector('#sheet .grid');
    eq(await p.locator('.lock-screen').count(), 0);
    ok(await p.evaluate(async () => (await window.__rissuna.S.idbGet('wallpaper')) instanceof Blob), 'photo decrypted back to plain');
  });

  await step('works offline after first load (service worker)', async () => {
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload(); await p.waitForTimeout(500);
    await ctx.setOffline(true);
    await p.reload();
    await p.waitForSelector('#sheet .grid', { timeout: 5000 });
    eq(await p.locator('.side-projects .pitem').count(), 2);
    await ctx.setOffline(false);
  });

  await step('manifest is installable', async () => {
    const m = await (await p.request.get(BASE + 'manifest.webmanifest')).json();
    eq(m.display, 'standalone');
    ok(m.icons.some((i) => i.sizes === '512x512'));
    for (const i of m.icons) eq((await p.request.get(BASE + i.src)).status(), 200, i.src);
  });

  // reset to default emerald for screenshots
  await p.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase('rissuna-workspace'); });
  await p.reload(); await p.waitForTimeout(900);
  await p.screenshot({ path: path.join(OUT, 'mac.png') });
  await ctx.close();

  // =========================================================== IPHONE
  console.log('\niPhone layout (iPhone 15 Pro)');
  const ictx = await browser.newContext({ ...devices['iPhone 15 Pro'], locale: 'en-GB' });
  const m = await ictx.newPage();
  m.on('pageerror', (e) => errors.push('iphone: ' + e.message));
  await m.goto(BASE);
  await m.waitForSelector('#sheet .cards');
  await m.screenshot({ path: path.join(OUT, 'iphone-example.png') });
  await installFixture(m);
  await m.waitForSelector('#sheet .cards');
  await m.waitForTimeout(800);
  await m.screenshot({ path: path.join(OUT, 'iphone.png') });

  await step('no horizontal scrolling; nav, totals and + visible', async () => {
    const [sw, iw] = await m.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    ok(sw <= iw, `scrollWidth ${sw} > ${iw}`);
    ok(await m.locator('.bottomnav').isVisible());
    ok(await m.locator('#totalbar').isVisible());
    ok(await m.locator('.fab').isVisible());
    eq(await m.locator('.sidebar').isVisible(), false);
  });

  await step('+ adds an expanded card; editing updates totals live', async () => {
    await m.tap('.fab');
    eq(await rowCount(m), 5);
    const card = m.locator('#sheet .card.open');
    eq(await card.count(), 1);
    await card.locator('[data-f=item]').fill('Paint');
    await card.locator('[data-f=qty]').fill('2');
    await card.locator('[data-f=unit]').fill('18');
    eq(await card.locator('[data-total]').innerText(), '£36.00');
    eq(await card.locator('.card-item').innerText(), 'Paint');
    await m.screenshot({ path: path.join(OUT, 'iphone-editing.png') });
    await card.locator('.card-main').tap();
    eq(await m.locator('#sheet .card.open').count(), 0);
  });

  await step('tick an item on iPhone', async () => {
    await m.locator('#sheet .card').nth(1).locator('.chk').tap();
    eq(await text(m, '[data-v=grand]'), '£549.00');
  });

  await step('select mode: duplicate and delete several cards', async () => {
    await m.tap('.sheet-bar .chip');
    await m.locator('#sheet .card .card-main').nth(0).tap();
    await m.locator('#sheet .card .card-main').nth(1).tap();
    eq(await m.locator('#sheet .card.selected').count(), 2);
    await m.tap('.sel-tools [aria-label="Duplicate rows"]');
    eq(await rowCount(m), 7);
    await m.tap('.sel-tools [aria-label="Delete rows"]');
    eq(await rowCount(m), 5);
    await m.tap('.sheet-bar .chip');
  });

  await step('project dropdown opens the project sheet', async () => {
    await m.tap('.proj-switch');
    await m.waitForSelector('.sheet .pitem');
    await m.screenshot({ path: path.join(OUT, 'iphone-projects.png') });
    await m.tap('.sheet .icon-btn[aria-label=Close]');
  });

  await step('bottom navigation: Appearance and More open', async () => {
    await m.tap('.nav-btn[data-cmd=appearance]');
    await m.waitForSelector('.studio');
    await m.screenshot({ path: path.join(OUT, 'iphone-studio.png') });
    await m.tap('.sheet .icon-btn[aria-label=Close]');
    await m.waitForTimeout(300);
    await m.tap('.nav-btn[data-cmd=more]');
    await m.waitForSelector('.more');
    await m.tap('.sheet .icon-btn[aria-label=Close]');
  });

  await step('collapsed ring gives more working space', async () => {
    const h1 = await m.locator('#ring-panel').boundingBox();
    await m.tap('#ring-toggle');
    const h2 = await m.locator('#ring-panel').boundingBox();
    ok(h2.height < h1.height / 3, `${h2.height} vs ${h1.height}`);
    await m.screenshot({ path: path.join(OUT, 'iphone-collapsed.png') });
  });

  await ictx.close();
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  if (errors.length) console.log('Page errors:', errors);
  process.exit(failed || errors.length ? 1 : 0);
})();
