// living.js — the cartoon print. Owner's ruling (Dec 26): no tilt and no movement, the cartoon is still.
// mountCartoon(container, cartoon) builds the print (frame + 12 px margin + the plain image), fits it to the container
// at the image's aspect, and fires a 'fit' event on the print each time (Write places itself around the print).
// The first mount of a cartoon fades in over 240 ms (.print.appear, the UI's ease; nothing under reduced motion);
// later mounts of the same cartoon simply appear. A video card (kept for later) plays once, muted, and holds its last frame.
// Nothing here transforms the print or the image; the zoom overlay shows the same image (app.js openZoom).
const IMAGES = '/images/';
const shown = new Set();

function el(tag, cls, attrs) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
}

// Keep the print at the cartoon's aspect inside whatever box the figure gives it.
function fit(container, print, ratio) {
  const cw = container.clientWidth, ch = container.clientHeight;
  if (!cw || !ch) return;
  const pad = 26; // 12 px margin + 1 px frame, each side
  let w = cw - pad, h = w / ratio;
  if (h > ch - pad) { h = ch - pad; w = h * ratio; }
  // Too small to read is worse than absent: a loose figure (scores) shows the print only from 100 px wide (the app
  // drops it under 170 px tall; see fitPlay)
  const min = container.closest && container.closest('.figure.loose') ? 100 : 40;
  if (w < min || h < min) { print.style.width = '0px'; print.style.height = '0px'; print.style.visibility = 'hidden'; return; }
  print.style.visibility = '';
  print.style.width = Math.round(w + pad) + 'px';
  print.style.height = Math.round(h + pad) + 'px';
  print.dispatchEvent(new Event('fit'));   // the screen may place itself around the print (Write on a square card)
}

export function mountCartoon(container, cartoon, opts = {}) {
  container.innerHTML = '';
  if (!cartoon) return null;
  const print = el('figure', 'print', { 'data-cartoon': cartoon.id, role: 'button', tabindex: '0', 'aria-label': 'Cartoon. Tap to enlarge.' });
  const stage = el('div', 'stage');
  print.appendChild(stage);
  container.appendChild(print);

  const first = !shown.has(cartoon.id) && opts.still !== true;
  shown.add(cartoon.id);
  if (first) print.classList.add('appear');

  let ratio = 2 / 3;
  const refit = () => fit(print.parentElement || container, print, ratio);
  const img = new Image();
  img.src = IMAGES + cartoon.image;
  img.alt = cartoon.title ? `Cartoon: ${cartoon.title}` : 'Cartoon';
  img.decoding = 'async';
  img.className = 'layer';
  img.addEventListener('load', () => {
    if (img.naturalWidth && img.naturalHeight) { ratio = img.naturalWidth / img.naturalHeight; refit(); }
  }, { once: true });

  if (cartoon.video && first) {
    const v = el('video', 'layer', { muted: '', playsinline: '', autoplay: '', preload: 'auto', poster: IMAGES + cartoon.image });
    v.muted = true; v.playsInline = true;
    v.src = IMAGES + cartoon.video;
    v.addEventListener('ended', () => v.pause());   // plays once and holds the last frame
    v.play().catch(() => {});
    stage.appendChild(v);
  } else {
    stage.appendChild(img);   // a video card seen again shows its poster, the still
  }
  print._refit = refit;

  refit();
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(refit);
    ro.observe(container);
    print._ro = ro;
  } else {
    window.addEventListener('resize', refit);
  }
  return print;
}

// Nothing moves any more, so there is nothing to freeze; kept so a later screen may still call it.
export function freezeCartoon(print) { void print; }

export function unmountCartoon(print) {
  if (!print) return;
  if (print._ro) print._ro.disconnect();
  print.remove();
}

export function imageUrl(cartoon) { return IMAGES + (cartoon.image || cartoon); }
