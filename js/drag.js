// Pointer-based drag-to-reorder for lists (works with mouse, trackpad and touch).
// Items move live as you drag; onMove(fromIndex, toIndex) is called on drop.

export function enableReorder(container, { item, handle, onMove, enabled = () => true }) {
  container.addEventListener('pointerdown', (e) => {
    const hnd = e.target.closest(handle);
    if (!hnd || !container.contains(hnd) || !enabled()) return;
    if (e.button !== undefined && e.button !== 0) return;
    const el = hnd.closest(item);
    if (!el) return;
    e.preventDefault();
    start(e, el);
  });

  function start(e, el) {
    const items = [...container.querySelectorAll(item)];
    const from = items.indexOf(el);
    if (from < 0) return;
    const scrollEl = document.scrollingElement;
    const startScroll = scrollEl.scrollTop;
    const startY = e.clientY;
    const rects = items.map((n) => n.getBoundingClientRect()).map((r) => ({ top: r.top + startScroll, h: r.height }));
    const gap = items.length > 1 ? Math.max(0, rects[1].top - (rects[0].top + rects[0].h)) : 0;
    const size = rects[from].h + gap;
    let to = from, lastY = e.clientY, raf;

    el.classList.add('dragging');
    container.classList.add('is-dragging');

    const layout = () => {
      const dy = lastY - startY + (scrollEl.scrollTop - startScroll);
      el.style.transform = `translateY(${dy}px)`;
      const center = rects[from].top + rects[from].h / 2 + dy;
      to = from;
      for (let i = 0; i < items.length; i++) {
        if (i === from) continue;
        const mid = rects[i].top + rects[i].h / 2;
        if (i > from && center > mid) to = Math.max(to, i);
        if (i < from && center < mid) to = Math.min(to, i);
      }
      items.forEach((n, i) => {
        if (i === from) return;
        let shift = 0;
        if (from < to && i > from && i <= to) shift = -size;
        if (from > to && i >= to && i < from) shift = size;
        n.style.transform = shift ? `translateY(${shift}px)` : '';
      });
    };
    const autoScroll = () => {
      const edge = 70;
      const v = lastY < edge ? -(edge - lastY) / 4 : lastY > innerHeight - edge ? (lastY - (innerHeight - edge)) / 4 : 0;
      if (v) { scrollEl.scrollTop += v; layout(); }
      raf = requestAnimationFrame(autoScroll);
    };
    raf = requestAnimationFrame(autoScroll);

    let moved = false;
    const onMoveEv = (ev) => { lastY = ev.clientY; if (Math.abs(lastY - startY) > 4) moved = true; layout(); };
    const end = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMoveEv);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      items.forEach((n) => { n.style.transform = ''; });
      el.classList.remove('dragging');
      container.classList.remove('is-dragging');
      if (moved) { // swallow the click that follows a real drag
        const stop = (ce) => { ce.stopPropagation(); ce.preventDefault(); };
        window.addEventListener('click', stop, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50);
      }
      if (to !== from) onMove(from, to);
    };
    window.addEventListener('pointermove', onMoveEv);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }
}
