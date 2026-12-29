// zoom.js — tap a cartoon, see it full screen. Pinch and double-tap to zoom; tap the margin to close.
let overlay = null;
let changed = () => {};
export const zoomOpen = () => !!overlay;
export const onZoom = (fn) => { changed = fn; };   // opened or closed: the app gives it a history entry (nav.js)

export function openZoom(src, title) {
  closeZoom();
  const img = document.createElement('img');
  img.src = src; img.alt = title ? `Cartoon: ${title}` : 'Cartoon'; img.draggable = false;
  const close = document.createElement('button');
  close.className = 'close'; close.textContent = 'Close'; close.setAttribute('aria-label', 'Close');
  overlay = document.createElement('div');
  overlay.className = 'zoom'; overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-label', 'Cartoon, enlarged');
  overlay.append(img, close);
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';

  let scale = 1, tx = 0, ty = 0;
  const pointers = new Map();
  let start = null; // pinch/drag start
  let lastTap = 0;
  let closing = false;
  const apply = () => { img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; };
  const clamp = () => {
    scale = Math.min(4, Math.max(1, scale));
    if (scale === 1) { tx = 0; ty = 0; }
    apply();
  };
  // Zoom about a viewport point (relative to the image's untransformed box).
  const zoomAt = (factor, px, py) => {
    const r = img.getBoundingClientRect();
    const ns = Math.min(4, Math.max(1, scale * factor));
    const f = ns / scale;
    // keep the image point under the finger where it is (transform-origin is the box's top-left)
    tx = px - (r.left - tx) - (px - r.left) * f;
    ty = py - (r.top - ty) - (py - r.top) * f;
    scale = ns; clamp();
  };

  const onDown = (e) => {
    if (e.target === close) return;   // its own click closes; capturing the pointer would take that click away
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    img.setPointerCapture && overlay.setPointerCapture(e.pointerId);
    if (pointers.size === 1) start = { x: e.clientX, y: e.clientY, tx, ty, moved: false, target: e.target };
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      start = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, tx, ty, moved: true };
    }
  };
  const onMove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && start && start.dist) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const ns = Math.min(4, Math.max(1, start.scale * (d / start.dist)));
      const f = ns / start.scale;
      tx = mx - (start.mx - start.tx) * f; ty = my - (start.my - start.ty) * f;
      scale = ns; clamp();
    } else if (pointers.size === 1 && start && scale > 1) {
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) start.moved = true;
      tx = start.tx + dx; ty = start.ty + dy; apply();
    }
  };
  const onUp = (e) => {
    const wasSingle = pointers.size === 1;
    pointers.delete(e.pointerId);
    if (!wasSingle && pointers.size === 1) { const [p] = pointers.values(); start = { x: p.x, y: p.y, tx, ty, moved: true, target: null }; return; }   // one finger of the pinch lifted: the other drags on
    if (!start || start.moved) { start = null; return; }
    const t = Date.now();
    if (t - lastTap < 320) { // double tap
      lastTap = 0;
      if (scale > 1) { scale = 1; clamp(); } else { scale = 1; tx = 0; ty = 0; apply(); zoomAt(2.5, e.clientX, e.clientY); }
      return;
    }
    lastTap = t;
    closing = start.target !== img && scale === 1;   // closed by the click that follows, so the tap never lands on what is underneath
    start = null;
  };
  overlay.addEventListener('click', () => { if (closing) closeZoom(); });
  overlay.addEventListener('pointerdown', onDown);
  overlay.addEventListener('pointermove', onMove);
  overlay.addEventListener('pointerup', onUp);
  overlay.addEventListener('pointercancel', onUp);
  overlay.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
  close.addEventListener('click', (e) => { e.stopPropagation(); closeZoom(); });
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeZoom(); });
  close.focus({ preventScroll: true });
  changed();
}

export function closeZoom() {
  if (!overlay) return false;
  overlay.remove(); overlay = null;
  document.body.style.overflow = '';
  changed();
  return true;
}
