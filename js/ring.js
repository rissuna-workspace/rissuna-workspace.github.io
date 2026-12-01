// Holographic progress ring — fine concentric circles, radial measurement markings,
// segmented arc with animated gradient illumination, glow at 100%.
let n = 0;
const SEGMENTS = 60;
const R = 82;          // segment arc radius
const CX = 110;

function polar(r, deg) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(a), CX + r * Math.sin(a)];
}
function arc(r, a0, a1) {
  const [x0, y0] = polar(r, a0);
  const [x1, y1] = polar(r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

export function createRing(host) {
  const id = `ring${++n}`;
  const step = 360 / SEGMENTS;
  let ticks = '';
  for (let i = 0; i < 120; i++) {
    const major = i % 10 === 0, mid = i % 5 === 0;
    const [x0, y0] = polar(major ? 93 : mid ? 95 : 96.5, i * 3);
    const [x1, y1] = polar(99, i * 3);
    ticks += `<line x1="${x0.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${x1.toFixed(2)}" y2="${y1.toFixed(2)}" class="${major ? 'tk-major' : mid ? 'tk-mid' : ''}"/>`;
  }
  let base = '', lit = '';
  for (let i = 0; i < SEGMENTS; i++) {
    const d = arc(R, i * step + 0.9, (i + 1) * step - 0.9);
    base += `<path d="${d}"/>`;
    lit += `<path d="${d}" style="transition-delay:${(i * 9)}ms"/>`;
  }
  const inner = 2 * Math.PI * 71;
  host.innerHTML = `
  <svg class="holo" viewBox="0 0 220 220" role="img" aria-labelledby="${id}t">
    <title id="${id}t">Progress</title>
    <defs>
      <linearGradient id="${id}g" x1="20" y1="10" x2="200" y2="210" gradientUnits="userSpaceOnUse">
        <stop offset="0" style="stop-color:var(--accent-2)"/>
        <stop offset=".55" style="stop-color:var(--accent)"/>
        <stop offset="1" style="stop-color:var(--accent-2)"/>
      </linearGradient>
      <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" style="stop-color:var(--accent-2);stop-opacity:0"/>
        <stop offset=".5" style="stop-color:var(--accent-2);stop-opacity:.9"/>
        <stop offset="1" style="stop-color:var(--accent-2);stop-opacity:0"/>
      </linearGradient>
      <filter id="${id}f" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>
    </defs>
    <circle cx="110" cy="110" r="106" class="hr-frame"/>
    <g class="hr-ticks">${ticks}</g>
    <circle cx="110" cy="110" r="89" class="hr-fine"/>
    <g class="hr-base">${base}</g>
    <g class="hr-glow" filter="url(#${id}f)" stroke="url(#${id}g)">${lit}</g>
    <g class="hr-lit" stroke="url(#${id}g)">${lit}</g>
    <circle cx="110" cy="110" r="75" class="hr-fine"/>
    <circle cx="110" cy="110" r="71" class="hr-track"/>
    <circle cx="110" cy="110" r="71" class="hr-inner" stroke="url(#${id}g)"
      stroke-dasharray="${inner.toFixed(2)}" stroke-dashoffset="${inner.toFixed(2)}" transform="rotate(-90 110 110)"/>
    <circle cx="110" cy="110" r="64" class="hr-dash spin"/>
    <circle cx="110" cy="110" r="57" class="hr-fine faint"/>
    <g class="hr-sweep spin-slow"><path d="${arc(64, -20, 20)}" stroke="url(#${id}s)"/></g>
  </svg>
  <div class="ring-center">
    <div class="ring-pct"><span class="num">0</span><span class="unit">%</span></div>
    <div class="ring-label"></div>
  </div>`;

  const litEls = host.querySelectorAll('.hr-lit path, .hr-glow path');
  const innerEl = host.querySelector('.hr-inner');
  const numEl = host.querySelector('.num');
  const labelEl = host.querySelector('.ring-label');
  let shown = 0, raf;

  function update(pct, label = '', { over = false } = {}) {
    const has = pct !== null && pct !== undefined && isFinite(pct);
    const value = has ? Math.max(0, pct) : 0;
    const fill = Math.min(100, value);
    const litCount = (fill / 100) * SEGMENTS;
    litEls.forEach((el, k) => {
      const i = k % SEGMENTS;
      const o = i < Math.floor(litCount) ? 1 : i < litCount ? litCount - Math.floor(litCount) : 0;
      el.style.opacity = o.toFixed(2);
    });
    innerEl.style.strokeDashoffset = (2 * Math.PI * 71 * (1 - fill / 100)).toFixed(2);
    host.classList.toggle('complete', has && value >= 100 && !over);
    host.classList.toggle('over', over);
    host.classList.toggle('empty', !has);
    labelEl.textContent = label;
    // animated count
    cancelAnimationFrame(raf);
    const target = has ? value : 0;
    const from = shown, t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / 650);
      const e = 1 - Math.pow(1 - k, 3);
      shown = from + (target - from) * e;
      numEl.textContent = has ? Math.round(shown) : '–';
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  return { update };
}
