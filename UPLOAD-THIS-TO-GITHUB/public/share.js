// share.js — a framed caption as a picture (B27 a), the night as four lines (B28), and the credit line (B29).
//
//   shareFramed(entry, opts)  entry: { cartoonId, image, caption, author, month?, at?, table? }
//                             renders a 1080×1350 PNG (paper, the print in its hairline frame, the caption in Newsreader
//                             italic, the credit in small caps, a quiet wordmark at the foot) and hands it to the phone's
//                             share sheet (navigator.share with files); else downloads the PNG and copies the line;
//                             else copies the line. Resolves 'shared' | 'downloaded' | 'copied' | null (user cancelled
//                             or nothing worked). Call it from a tap: the share sheet needs the gesture.
//                             opts.text replaces the line beside the picture (C30: the night's four lines); opts.kind
//                             'best' renders the best-fake card instead (see shareBest).
//   shareBest(entry, opts)    C29/C30: the night's best fake when nothing was framed. entry: { cartoonId, image?, caption,
//                             author, at?, fooled? }. The same picture with an ink frame (never the accent) and the credit
//                             "Lee · best fake of the night · December 27"; the line beside it "Fooled four at Closed
//                             Caption." The word Framed never appears on this card. Same result values as shareFramed.
//   shareNight(text)          the share sheet with plain text; clipboard fallback. 'shared' | 'copied' | null.
//   creditLine(entry, kind)   "Dana · December 26 · with Nick, Sam and Lee" (date form when the entry carries the table
//                             or a time); "Dana · December 2026" for older entries that carry only the month;
//                             kind 'best': "Lee · best fake of the night · December 27".
//   prewarmShare(entry)       loads the fonts and decodes the image ahead of the tap, so the sheet opens inside the gesture.
//   renderFramedPng(entry, kind)  the PNG as a Blob, for a test or a preview; kind 'framed' (default) | 'best'.
//
// Never a real caption: callers pass Gallery entries (framed fakes) or a player's best fake. No styles are added to the page.

const IMAGES = '/images/';
const W = 1080, H = 1350;
const PAPER = '#F7F4ED', INK = '#141414', RULE = '#D8D2C4', MUTED = '#6E6A61';
const FAMILY = '"Newsreader", "Iowan Old Style", "Palatino Linotype", Georgia, serif';

// ---------- names and the credit ----------
export function listNames(names) {
  const n = (names || []).filter(Boolean);
  if (n.length === 0) return '';
  if (n.length === 1) return n[0];
  if (n.length === 2) return `${n[0]} and ${n[1]}`;
  return `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}
export function dateLine(at) {
  const d = new Date(typeof at === 'number' ? at : Date.now());
  return d.toLocaleString('en-US', { month: 'long', day: 'numeric' });
}
export function creditLine(entry, kind = 'framed') {
  const who = (entry && entry.author) || 'Someone';
  if (kind === 'best') return `${who} · best fake of the night · ${dateLine(entry && entry.at)}`;
  const table = Array.isArray(entry && entry.table) ? entry.table.filter(Boolean) : [];
  // The table's night is dated ("December 26"); an older entry that carries only its month keeps the month form.
  if (table.length) return `${who} · ${dateLine(entry.at)} · with ${listNames(table)}`;
  return `${who} · ${(entry && entry.month) || dateLine(entry && entry.at)}`;
}
// The plain-text form, the last fallback and the text beside the picture.
export function shareLine(entry, kind = 'framed') {
  if (kind === 'best') {
    const n = Number(entry.fooled);
    const tail = n > 0 ? `Fooled ${numWord(n)} at Closed Caption.` : 'Closed Caption.';
    return `“${entry.caption}” — ${creditLine(entry, 'best')}. ${tail} ${location.origin}/`;
  }
  return `“${entry.caption}” — ${creditLine(entry)}. Framed at Closed Caption. ${location.origin}/`;
}
const numWord = (n) => ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] || String(n);

// ---------- fonts and the image ----------
let fontsReady = null;
function loadFonts() {
  if (fontsReady) return fontsReady;
  fontsReady = (async () => {
    if (!('fonts' in document)) return;
    const want = ['italic 400 44px "Newsreader"', '500 22px "Newsreader"', '600 36px "Newsreader"'];
    const have = want.every((f) => { try { return document.fonts.check(f); } catch (e) { return false; } });
    if (!have && typeof FontFace === 'function') {
      // The self-hosted faces, the same files style.css declares; added only if the page has not loaded them yet.
      const faces = [
        new FontFace('Newsreader', 'url(/fonts/newsreader.woff2) format("woff2")', { weight: '200 800', style: 'normal' }),
        new FontFace('Newsreader', 'url(/fonts/newsreader-italic.woff2) format("woff2")', { weight: '200 800', style: 'italic' }),
      ];
      await Promise.all(faces.map((f) => f.load().then((l) => document.fonts.add(l)).catch(() => {})));
    }
    await Promise.all(want.map((f) => document.fonts.load(f).catch(() => {})));
  })();
  return fontsReady;
}
const images = new Map();
function loadImage(src) {
  if (images.has(src)) return images.get(src);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
  images.set(src, p);
  p.catch(() => images.delete(src));
  return p;
}
const srcOf = (entry) => IMAGES + (entry.image || `card_${entry.cartoonId}.jpg`);
export function prewarmShare(entry) {
  loadFonts();
  if (entry) loadImage(srcOf(entry)).catch(() => {});
}

// ---------- drawing ----------
function wrap(ctx, text, maxW) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width <= maxW || !line) line = t; else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines;
}
// Lines of near-equal length (text-wrap: balance): narrow the measure until one more line would be needed.
function balance(ctx, text, maxW) {
  const lines = wrap(ctx, text, maxW);
  if (lines.length < 2) return lines;
  let best = lines, w = maxW;
  for (let i = 0; i < 24; i += 1) {
    w -= maxW * 0.03;
    const t = wrap(ctx, text, w);
    if (t.length > lines.length) break;
    best = t;
  }
  return best;
}
// Small caps by hand: capitals at the size, the rest as capitals at four fifths, tracked 0.06 em (the .sc role).
function smallCaps(ctx, text, cx, y, size, color) {
  const big = `500 ${size}px ${FAMILY}`, small = `500 ${Math.round(size * 0.8)}px ${FAMILY}`;
  const track = size * 0.06;
  const chars = Array.from(String(text));
  const widths = chars.map((c) => { ctx.font = /[a-z]/.test(c) ? small : big; return ctx.measureText(c.toUpperCase()).width + track; });
  const total = widths.reduce((a, b) => a + b, 0) - track;
  let x = cx - total / 2;
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  chars.forEach((c, i) => { ctx.font = /[a-z]/.test(c) ? small : big; ctx.fillText(c.toUpperCase(), x, y); x += widths[i]; });
}

export async function renderFramedPng(entry, kind = 'framed') {
  const best = kind === 'best';
  await loadFonts();
  const img = await loadImage(srcOf(entry));
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);

  const M = 84;                         // page margin
  const colW = W - M * 2;               // 912
  const footY = H - 72;                 // the wordmark's baseline
  const capSize = 42, capLH = Math.round(capSize * 1.35);
  const creditSize = 24;

  // The caption's measure: the column, at most 28 em
  const capMaxW = Math.min(colW, 28 * capSize);
  ctx.font = `italic 400 ${capSize}px ${FAMILY}`;
  const capLines = balance(ctx, entry.caption, capMaxW).slice(0, 5);
  const textH = capLines.length * capLH + 22 + creditSize;   // caption block + gap + credit

  // The print: frame 2 px (a hairline at this scale) + 24 px margin inside, the picture at its aspect
  const pad = 24 + 2;
  const maxPrintH = footY - 96 - M - textH - 56;             // what is left above the text and the foot
  const ratio = (img.naturalWidth || 2) / (img.naturalHeight || 3);
  let pw = colW - pad * 2, ph = pw / ratio;
  if (ph > maxPrintH - pad * 2) { ph = maxPrintH - pad * 2; pw = ph * ratio; }
  const printW = pw + pad * 2, printH = ph + pad * 2;
  // Centre the composition (print + text) in the page above the wordmark
  const blockH = printH + 56 + textH;
  const top = Math.max(M, (footY - 96 - blockH) / 2 + 24);
  const px = (W - printW) / 2;

  ctx.fillStyle = PAPER; ctx.fillRect(px, top, printW, printH);
  // The frame: a hairline on a framed caption; the best fake wears an ink frame (C29) so nobody mistakes it for one
  ctx.strokeStyle = best ? INK : RULE; ctx.lineWidth = best ? 3 : 2;
  ctx.strokeRect(px + ctx.lineWidth / 2, top + ctx.lineWidth / 2, printW - ctx.lineWidth, printH - ctx.lineWidth);
  ctx.fillStyle = '#fff'; ctx.fillRect(px + pad, top + pad, pw, ph);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, px + pad, top + pad, pw, ph);

  // The caption, centred, italic
  let y = top + printH + 56 + capSize;
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = `italic 400 ${capSize}px ${FAMILY}`;
  for (const line of capLines) { ctx.fillText(line, W / 2, y); y += capLH; }

  // The credit, small caps, muted
  y += 22 - capLH + capSize * 0.35 + creditSize;
  smallCaps(ctx, creditLine(entry, kind), W / 2, y, creditSize, MUTED);

  // The foot: a short rule and the wordmark, quiet
  ctx.strokeStyle = RULE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W / 2 - 36, footY - 58); ctx.lineTo(W / 2 + 36, footY - 58); ctx.stroke();
  ctx.fillStyle = INK; ctx.textAlign = 'center';
  ctx.font = `600 34px ${FAMILY}`;
  ctx.fillText('Closed Caption', W / 2, footY);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
}

// ---------- sharing ----------
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
}
function download(blob, name) {
  try {
    const a = document.createElement('a');
    if (!('download' in a)) return false;
    const url = URL.createObjectURL(blob);
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return true;
  } catch (e) { return false; }
}
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'framed';

export async function shareFramed(entry, opts = {}) {
  if (!entry || !entry.caption) return null;
  const kind = opts.kind === 'best' ? 'best' : 'framed';
  const text = opts.text || shareLine(entry, kind);
  const title = opts.title || 'Closed Caption';
  let blob = null;
  try { blob = await renderFramedPng(entry, kind); } catch (e) { blob = null; }
  let saved = false;
  if (blob) {
    const file = new File([blob], `closed-caption-${slug(entry.author)}.png`, { type: 'image/png' });
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title, text }); return 'shared'; } catch (e) {
        if (e && e.name === 'AbortError') return null;   // the sheet was dismissed: not a failure, nothing else to do
      }
    }
    // C30: where the picture cannot go through the sheet it is offered for download, and the text still goes through share
    saved = download(blob, file.name);
  }
  if (navigator.share) {
    try { await navigator.share({ title, text }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return null; }
  }
  const copied = await copy(text);
  return saved ? 'downloaded' : copied ? 'copied' : null;
}
// C29/C30: the best fake of a night with nothing framed. The same sheet, the ink-framed card, the best-fake credit.
export function shareBest(entry, opts = {}) {
  return shareFramed(entry, Object.assign({}, opts, { kind: 'best' }));
}

export async function shareNight(text) {
  if (!text) return null;
  if (navigator.share) {
    try { await navigator.share({ title: 'Closed Caption', text }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return null; }
  }
  return (await copy(text)) ? 'copied' : null;
}
