// living.js — the living cartoon (BRIEF §5, retuned under RULINGS_R3 L1 so the motion reads on a phone).
// mountCartoon(container, cartoon) builds the print (frame + 12 px margin + layers), fits it to the
// container, and plays the 7 s choreography once per cartoon id. Later mounts show the held frame.
//   0–1.2 s   ink-in: a diagonal wipe, top-left to bottom-right, with a 20 % feathered edge
//   1.2–7 s   camera, ease-in-out: plain cards push 1.00 → 1.10 with a 2 % drift toward the upper centre;
//             masked cards: subject 1.00 → 1.15 with translateY(−1.5 %) and one breathe of ±0.4 %, background 1.00 → 1.06,
//             both about the subject's centroid (cx, cy) so the subject stays framed
//   after 7 s hold. Nothing runs afterwards. The zoom overlay shows the untransformed image (app.js openZoom).
const INK_MS = 1200;
const CAM_DELAY = 1200;
const CAM_MS = 5800;          // 1.2 s → 7.0 s
const PLAIN_SCALE = 1.10, PLAIN_DRIFT = 2;        // %, the image moves down: the camera drifts toward the upper centre
const SUBJECT_SCALE = 1.15, SUBJECT_LIFT = -1.5;  // %
const BG_SCALE = 1.06;
const BREATHE = 0.004;

const IMAGES = '/images/';
const LIVING = '/living/';
const played = new Set();
const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

// Numeric keyframes: push-in (ease-in-out) with a translate that eases in step, and an optional one-cycle breathe.
// The end frame equals heldTransform(), so the hold and the animation's fill agree to the digit.
function camFrames(to, tyPct, breathe) {
  const frames = [];
  const n = 32;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease-in-out
    let s = 1 + (to - 1) * e;
    if (breathe) s += BREATHE * Math.sin(2 * Math.PI * t);
    frames.push({ transform: camTransform(s, tyPct * e), offset: t });
  }
  return frames;
}
const camTransform = (s, tyPct) => `translate(0%, ${tyPct.toFixed(3)}%) scale(${s.toFixed(4)})`;
const heldTransform = (to, tyPct) => camTransform(to, tyPct);

export function mountCartoon(container, cartoon, opts = {}) {
  container.innerHTML = '';
  if (!cartoon) return null;
  const print = el('figure', 'print', { 'data-cartoon': cartoon.id, role: 'button', tabindex: '0', 'aria-label': 'Cartoon. Tap to enlarge.' });
  const stage = el('div', 'stage');
  print.appendChild(stage);
  container.appendChild(print);

  const replay = opts.replay === true;
  const live = (replay || !played.has(cartoon.id)) && !reduced() && opts.still !== true;
  played.add(cartoon.id);

  const origin = cartoon.living ? `${(cartoon.living.cx * 100).toFixed(1)}% ${(cartoon.living.cy * 100).toFixed(1)}%` : '50% 50%';
  let ratio = 2 / 3;
  const refit = () => fit(print.parentElement || container, print, ratio);
  const img = new Image();
  img.src = IMAGES + cartoon.image;
  img.alt = cartoon.title ? `Cartoon: ${cartoon.title}` : 'Cartoon';
  img.decoding = 'async';
  img.addEventListener('load', () => {
    if (img.naturalWidth && img.naturalHeight) { ratio = img.naturalWidth / img.naturalHeight; refit(); }
  }, { once: true });

  const anims = [];
  const cam = el('div', 'layer cam');
  cam.style.transformOrigin = origin;
  stage.appendChild(cam);

  if (cartoon.video) {
    const v = el('video', 'layer', { muted: '', playsinline: '', autoplay: '', preload: 'auto', poster: IMAGES + cartoon.image });
    v.muted = true; v.playsInline = true;
    v.src = IMAGES + cartoon.video;
    v.addEventListener('ended', () => v.pause());
    if (live) { v.play().catch(() => {}); } else { v.autoplay = false; v.removeAttribute('autoplay'); }
    cam.appendChild(v);
    if (!live) { // the final still is the poster
      cam.innerHTML = '';
      img.className = 'layer';
      cam.appendChild(img);
    }
  } else if (cartoon.living) {
    const bg = el('img', 'layer bg', { alt: '', 'aria-hidden': 'true' });
    bg.src = LIVING + cartoon.living.bg;
    bg.style.transformOrigin = origin;
    img.className = 'layer subject';
    img.style.transformOrigin = origin;
    const m = `url("${LIVING + cartoon.living.m}")`;
    img.style.webkitMaskImage = m; img.style.maskImage = m;
    cam.appendChild(bg); cam.appendChild(img);
    // A subject far off centre pulls the background's origin with it; the far edge then leaves the frame. Push the
    // background less there (card 1132: the second woman at the right edge kept her face).
    const offCentre = Math.abs((Number(cartoon.living.cx) || 0.5) - 0.5) > 0.2;
    const bgScale = offCentre ? 1.035 : BG_SCALE;
    if (live) {
      anims.push(bg.animate(camFrames(bgScale, 0, false), { delay: CAM_DELAY, duration: CAM_MS, fill: 'both' }));
      anims.push(img.animate(camFrames(SUBJECT_SCALE, SUBJECT_LIFT, true), { delay: CAM_DELAY, duration: CAM_MS, fill: 'both' }));
    } else {
      bg.style.transform = heldTransform(bgScale, 0); img.style.transform = heldTransform(SUBJECT_SCALE, SUBJECT_LIFT);
    }
  } else {
    img.className = 'layer';
    cam.appendChild(img);
    cam.style.transformOrigin = '50% 50%';
    if (live) anims.push(cam.animate(camFrames(PLAIN_SCALE, PLAIN_DRIFT, false), { delay: CAM_DELAY, duration: CAM_MS, fill: 'both' }));
    else cam.style.transform = heldTransform(PLAIN_SCALE, PLAIN_DRIFT);
  }

  if (live) {
    // The ink-in: a feathered diagonal wipe, top-left to bottom-right (L1). The mask is three frames wide, so the page sees
    // one third of the gradient at a time: a 6.7 % feather on the gradient is a 20 % feather on the page. The ink ends at
    // 60 % and the feather at 66.7 %, so at mask-position 100 % (the page sees 66.7–100 %) the page is still paper and at
    // 38 % (25–58 %) it is fully inked: the front is drawing across the page for the whole 1.2 s, no dead time at either end.
    const grad = 'linear-gradient(135deg, #000 0%, #000 60%, transparent 66.7%, transparent 100%)';
    stage.style.webkitMaskImage = grad; stage.style.maskImage = grad;
    stage.style.webkitMaskSize = '300% 300%'; stage.style.maskSize = '300% 300%';
    stage.style.webkitMaskRepeat = 'no-repeat'; stage.style.maskRepeat = 'no-repeat';
    const wipe = stage.animate(
      [{ webkitMaskPosition: '100% 100%', maskPosition: '100% 100%' }, { webkitMaskPosition: '38% 38%', maskPosition: '38% 38%' }],
      { duration: INK_MS, easing: 'cubic-bezier(0.25, 0.1, 0.5, 1)', fill: 'forwards' },
    );
    wipe.addEventListener('finish', () => {
      stage.style.webkitMaskImage = ''; stage.style.maskImage = '';
      stage.style.webkitMaskSize = ''; stage.style.maskSize = '';
      try { wipe.cancel(); } catch (e) { /* ignore */ }
    });
    anims.push(wipe);
  }
  print._anims = anims;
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

// Freeze a mounted cartoon on its final still (later screens).
export function freezeCartoon(print) {
  if (!print) return;
  for (const a of print._anims || []) {
    try { a.finish(); } catch (e) { /* already finished */ }
  }
  const v = print.querySelector('video');
  if (v) { try { v.pause(); if (v.duration) v.currentTime = v.duration; } catch (e) { /* ignore */ } }
}

export function unmountCartoon(print) {
  if (!print) return;
  if (print._ro) print._ro.disconnect();
  print.remove();
}

export function hasPlayed(id) { return played.has(id); }
export function imageUrl(cartoon) { return IMAGES + (cartoon.image || cartoon); }
