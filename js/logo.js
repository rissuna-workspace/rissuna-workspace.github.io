// RISSUNA orbital logo — pure SVG, colours follow the active theme (CSS variables).
let n = 0;

export function orbitSVG(cls = '') {
  const id = `orb${++n}`;
  // Two pairs of intersecting elliptical rings and one small planet travelling the first ring.
  return `
<svg class="orbit ${cls}" viewBox="-120 -60 240 120" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" style="stop-color:var(--accent);stop-opacity:0"/>
      <stop offset=".35" style="stop-color:var(--accent-2);stop-opacity:.85"/>
      <stop offset=".65" style="stop-color:var(--accent);stop-opacity:.6"/>
      <stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/>
    </linearGradient>
    <radialGradient id="${id}p" cx=".35" cy=".35" r=".7">
      <stop offset="0" style="stop-color:#fff;stop-opacity:.95"/>
      <stop offset=".45" style="stop-color:var(--accent-2)"/>
      <stop offset="1" style="stop-color:var(--accent);stop-opacity:.5"/>
    </radialGradient>
    <radialGradient id="${id}c" cx=".5" cy=".5" r=".5">
      <stop offset="0" style="stop-color:var(--accent);stop-opacity:.22"/>
      <stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/>
    </radialGradient>
  </defs>
  <ellipse rx="70" ry="40" fill="url(#${id}c)"/>
  <g fill="none" stroke="url(#${id}r)" vector-effect="non-scaling-stroke">
    <ellipse class="o1" rx="112" ry="24" transform="rotate(-11)" stroke-width=".7"/>
    <ellipse class="o2" rx="112" ry="24" transform="rotate(11)" stroke-width=".7"/>
    <ellipse class="o3" rx="84" ry="38" transform="rotate(-32)" stroke-width=".45" opacity=".55"/>
    <ellipse class="o4" rx="84" ry="38" transform="rotate(32)" stroke-width=".45" opacity=".55"/>
    <ellipse rx="56" ry="56" stroke-width=".35" opacity=".25" stroke-dasharray="1 5"/>
  </g>
  <g transform="rotate(-11)">
    <circle r="3.4" fill="url(#${id}p)" class="planet">
      <animateMotion dur="18s" repeatCount="indefinite" path="M112,0 A112,24 0 1,1 -112,0 A112,24 0 1,1 112,0"/>
    </circle>
  </g>
  <circle r="1.1" cx="-74" cy="-30" class="star"/>
  <circle r=".8" cx="88" cy="34" class="star"/>
  <circle r=".7" cx="30" cy="-44" class="star"/>
</svg>`;
}

/** Full brand lock-up: orbit behind the RISSUNA / WORKSPACE wordmark. */
export function brandHTML(size = '') {
  return `<div class="brand ${size}" aria-label="RISSUNA Workspace">
    ${orbitSVG()}
    <div class="brand-word"><span class="brand-name">RISSUNA</span><span class="brand-sub">WORKSPACE</span></div>
  </div>`;
}
