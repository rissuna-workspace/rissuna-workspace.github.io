// Appearance Studio: accent + background colours, gradients, wallpapers, glass, blur, light/dark,
// per-project themes, live preview, automatic saving.
import * as S from './store.js';
import { h, hexToRgb, esc } from './util.js';
import { openSheet, icon, toast } from './ui.js';
import { createRing } from './ring.js';
import { brandHTML } from './logo.js';

const urlCache = new Map(); // idb key -> object URL

export function effective() {
  const p = S.active();
  if (p?.themeEnabled && p.theme) return { theme: p.theme, key: `wallpaper:${p.id}`, scope: 'project' };
  return { theme: S.state.prefs.theme, key: 'wallpaper', scope: 'global' };
}

export async function applyTheme() {
  const { theme: t, key } = effective();
  const root = document.documentElement;
  const [r, g, b] = hexToRgb(t.accent);
  const [r2, g2, b2] = hexToRgb(t.accent2);
  root.dataset.mode = t.mode;
  const set = (k, v) => root.style.setProperty(k, v);
  set('--accent', t.accent);
  set('--accent-2', t.accent2);
  set('--accent-rgb', `${r},${g},${b}`);
  set('--accent2-rgb', `${r2},${g2},${b2}`);
  set('--bg-1', t.bg1);
  set('--bg-2', t.gradient ? t.bg2 : t.bg1);
  set('--glass-a', String(t.glass));
  set('--blur', `${t.blur}px`);
  set('--dim', String(t.dim));
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.bg1);

  const photo = document.querySelector('.bg-photo');
  if (!photo) return;
  if (t.wallpaper) {
    let url = urlCache.get(key);
    if (!url) {
      try {
        const blob = await S.idbGet(key);
        if (blob) { url = URL.createObjectURL(blob); urlCache.set(key, url); }
      } catch {}
    }
    if (effective().key !== key) return; // project changed while loading
    photo.style.backgroundImage = url ? `url("${url}")` : '';
    document.body.classList.toggle('has-photo', !!url);
  } else {
    photo.style.backgroundImage = '';
    document.body.classList.remove('has-photo');
  }
}

async function processImage(file) {
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read that image'));
    i.src = URL.createObjectURL(file);
  });
  const max = 2560;
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', 0.86));
}

export async function setWallpaper(key, theme, file) {
  const blob = await processImage(file);
  await S.idbSet(key, blob);
  if (urlCache.has(key)) { URL.revokeObjectURL(urlCache.get(key)); urlCache.delete(key); }
  theme.wallpaper = true;
}
async function clearWallpaper(key, theme) {
  theme.wallpaper = false;
  try { await S.idbDel(key); } catch {}
  if (urlCache.has(key)) { URL.revokeObjectURL(urlCache.get(key)); urlCache.delete(key); }
}
export function forgetWallpaperCache() { urlCache.forEach((u) => URL.revokeObjectURL(u)); urlCache.clear(); }

// ------------------------------------------------------------------ Studio panel
export function openStudio(initialScope = 'global') {
  let scope = initialScope;
  const body = h('div', { class: 'studio' });
  const sheet = openSheet({ title: 'Appearance Studio', body, wide: true, className: 'studio-sheet' });

  const target = () => {
    const p = S.active();
    if (scope === 'project' && p) return { theme: p.theme, key: `wallpaper:${p.id}`, p };
    return { theme: S.state.prefs.theme, key: 'wallpaper', p: null };
  };
  const commit = () => { const p = S.active(); if (scope === 'project' && p) S.touch(p); S.save(); applyTheme(); S.emit('projects'); syncInputs(); };

  function draw() {
    const p = S.active();
    const projOn = !!(p?.themeEnabled && p.theme);
    body.innerHTML = `
      <div class="studio-grid">
        <div class="studio-preview">
          <div class="pv glass">
            ${brandHTML('sm')}
            <div class="pv-ring ring-host"></div>
            <div class="pv-card glass-card"><span class="chk-fake"></span><span>Preview item</span><b>£128.00</b></div>
            <div class="pv-btns"><span class="btn primary sm">Primary</span><span class="chip on">Chip</span></div>
          </div>
          <p class="muted tiny">Changes preview live and save automatically.</p>
        </div>
        <div class="studio-controls">
          <div class="seg" role="tablist" aria-label="Theme scope">
            <button role="tab" data-scope="global" aria-selected="${scope === 'global'}">All projects</button>
            <button role="tab" data-scope="project" aria-selected="${scope === 'project'}" ${p ? '' : 'disabled'}>This project</button>
          </div>
          ${scope === 'project' ? `
            <label class="switch-row"><span><b>Custom theme for “${esc(p?.name)}”</b><small>Off = follows your main theme</small></span>
              <input type="checkbox" class="switch" data-k="projectOn" ${projOn ? 'checked' : ''}></label>` : ''}
          <fieldset class="studio-set" ${scope === 'project' && !projOn ? 'disabled' : ''}>
            <div class="st-group"><div class="lbl">Presets</div><div class="presets">
              ${S.PRESETS.map((pr, i) => `<button class="preset" data-preset="${i}" title="${pr.name}" style="--p1:${pr.accent};--p2:${pr.accent2};--b1:${pr.bg1};--b2:${pr.bg2}"><span></span><em>${pr.name}</em></button>`).join('')}
            </div></div>
            <div class="st-group"><div class="lbl">Mode</div>
              <div class="seg small"><button data-mode="dark">Dark</button><button data-mode="light">Light</button></div></div>
            <div class="st-row">
              <div class="st-group"><div class="lbl">Accent colours</div>
                <div class="colors"><label class="color"><input type="color" data-k="accent"><span>Primary</span></label>
                <label class="color"><input type="color" data-k="accent2"><span>Gradient</span></label></div></div>
              <div class="st-group"><div class="lbl">Background</div>
                <div class="colors"><label class="color"><input type="color" data-k="bg1"><span>Base</span></label>
                <label class="color"><input type="color" data-k="bg2"><span>Glow</span></label></div>
                <label class="switch-row compact"><span>Gradient background</span><input type="checkbox" class="switch" data-k="gradient"></label></div>
            </div>
            <div class="st-group"><div class="lbl">Wallpaper</div>
              <div class="wall-row">
                <label class="btn ghost sm file-btn">${icon('image')}<span>Choose photo</span><input type="file" accept="image/*" data-k="wallpaperFile" hidden></label>
                <button class="btn ghost sm" data-k="wallpaperClear">Remove</button>
              </div>
              <label class="slider"><span>Photo dimming</span><input type="range" min="0" max="0.9" step="0.01" data-k="dim"><output></output></label>
            </div>
            <div class="st-group"><div class="lbl">Glass</div>
              <label class="slider"><span>Panel opacity</span><input type="range" min="0" max="0.4" step="0.01" data-k="glass"><output></output></label>
              <label class="slider"><span>Background blur</span><input type="range" min="0" max="40" step="1" data-k="blur"><output></output></label>
            </div>
            <div class="sheet-actions left"><button class="btn ghost sm" data-k="reset">Reset to default</button></div>
          </fieldset>
        </div>
      </div>`;
    const ring = createRing(body.querySelector('.pv-ring'));
    ring.update(72, 'Preview');
    syncInputs();
  }

  function syncInputs() {
    const { theme } = target();
    const t = theme || S.state.prefs.theme;
    body.querySelectorAll('input[data-k]').forEach((el) => {
      const k = el.dataset.k;
      if (!(k in t)) return;
      if (el.type === 'checkbox') el.checked = !!t[k];
      else el.value = t[k];
      const out = el.parentElement.querySelector('output');
      if (out) out.textContent = k === 'blur' ? `${t[k]}px` : `${Math.round(t[k] * 100)}%`;
    });
    body.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === t.mode)));
    body.querySelector('[data-k=wallpaperClear]')?.toggleAttribute('disabled', !t.wallpaper);
  }

  body.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.scope) { scope = b.dataset.scope; draw(); return; }
    const { theme, key } = target();
    if (!theme) return;
    if (b.dataset.preset) {
      const pr = S.PRESETS[+b.dataset.preset];
      Object.assign(theme, { mode: pr.mode, accent: pr.accent, accent2: pr.accent2, bg1: pr.bg1, bg2: pr.bg2, gradient: true });
      return commit();
    }
    if (b.dataset.mode) {
      if (theme.mode === b.dataset.mode) return;
      theme.mode = b.dataset.mode;
      Object.assign(theme, theme.mode === 'light' ? S.LIGHT_BG : S.DARK_BG);
      return commit();
    }
    if (b.dataset.k === 'wallpaperClear') { await clearWallpaper(key, theme); return commit(); }
    if (b.dataset.k === 'reset') {
      const had = theme.wallpaper;
      Object.assign(theme, { ...S.DEFAULT_THEME, wallpaper: had });
      return commit();
    }
  });

  body.addEventListener('input', (e) => {
    const el = e.target, k = el.dataset.k;
    if (!k || el.type === 'file' || el.type === 'checkbox') return;
    const { theme } = target();
    if (!theme) return;
    theme[k] = el.type === 'range' ? parseFloat(el.value) : el.value;
    commit();
  });

  body.addEventListener('change', async (e) => {
    const el = e.target, k = el.dataset.k;
    if (k === 'projectOn') {
      const p = S.active();
      p.themeEnabled = el.checked;
      if (el.checked && !p.theme) {
        p.theme = { ...S.state.prefs.theme, wallpaper: false };
      }
      S.touch(p); applyTheme(); S.emit('projects'); draw();
      return;
    }
    const { theme, key } = target();
    if (!theme) return;
    if (k === 'gradient') { theme.gradient = el.checked; commit(); }
    if (k === 'wallpaperFile' && el.files?.[0]) {
      try { await setWallpaper(key, theme, el.files[0]); if (theme.dim < 0.3) theme.dim = 0.55; commit(); toast('Wallpaper set'); }
      catch (err) { toast(err.message || 'Could not use that image'); }
      el.value = '';
    }
  });

  draw();
  return sheet;
}
