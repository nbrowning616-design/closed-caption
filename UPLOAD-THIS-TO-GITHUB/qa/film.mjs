// qa/film.mjs — films the first 8 s of a dealt cartoon on a 390×844 phone and proves the living choreography (RULINGS_R3 L1).
// Usage: node qa/film.mjs [cardId ...]   (default: the six cards of the ruling — masked 1090, 1132, 1007; plain 878, 1106, 1116)
// For each card: qa/film/card_<id>.webm (the recording) and qa/film/card_<id>_sheet.png — the recorded frames at
// 0.4, 1.0, 2.5, 5.0 and 7.5 s beside the untransformed image, each frame labelled with its time.
// Timing comes from the recording itself: a 4 px black bar at the screen's right edge (film-only, injected by this script)
// grows 1 px per 10 ms from the moment the print mounts, so a frame's time is read off its own pixels, not the clock.
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CARDS = process.argv.slice(2).length ? process.argv.slice(2) : ['1090', '1132', '1007', '878', '1106', '1116'];
const TIMES = [0.4, 1.0, 2.5, 5.0, 7.5];
const W = 390, H = 844, SCALE = 2;
const out = path.resolve('qa/film'); fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function freePort() { return new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); }); }

// The film-only time bar: appended when the print mounts; height = ms since mount / 10
const TIME_BAR = `(() => {
  const start = (print) => {
    const t0 = performance.now();
    const bar = document.createElement('div');
    bar.id = 'film-bar';
    bar.style.cssText = 'position:fixed;top:0;right:0;width:4px;height:0;background:#000;z-index:99999;pointer-events:none';
    document.body.appendChild(bar);
    const tick = () => { bar.style.height = ((performance.now() - t0) / 10) + 'px'; requestAnimationFrame(tick); };
    tick();
  };
  const now = document.querySelector('.print[data-cartoon]');
  if (now) { start(now); return; }
  const mo = new MutationObserver(() => { const p = document.querySelector('.print[data-cartoon]'); if (p) { mo.disconnect(); start(p); } });
  mo.observe(document.body, { childList: true, subtree: true });
})()`;

async function film(browser, card) {
  const port = await freePort();
  const srv = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), RESTORE_KEY: 'film', FORCE_CARD_IDS: card }, stdio: 'ignore' });
  await sleep(1200);
  const base = `http://127.0.0.1:${port}`;
  const mk = (video) => browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true,
    ...(video ? { recordVideo: { dir: out, size: { width: W, height: H } } } : {}) });
  const hostCtx = await mk(true); const host = await hostCtx.newPage();
  await host.goto(base + '/'); await host.click('button:has-text("Host a game")'); await host.fill('#name', 'Nick'); await host.click('button:has-text("Open a room")');
  await host.waitForSelector('.code, .room-code, header', { timeout: 10000 });
  const code = await host.evaluate(() => (document.body.innerText.match(/\b[A-Z]{4}\b/) || [])[0]);
  const guests = [];
  for (const n of ['Sam', 'Dana']) { const c = await mk(false); const p = await c.newPage(); await p.goto(`${base}/g/${code}`); await p.fill('#name', n); await p.click('button:has-text("Join")'); guests.push(c); }
  await sleep(800);
  await host.evaluate(TIME_BAR);
  await host.click('button:has-text("Start")');
  await host.waitForSelector('.print[data-cartoon]');
  const info = await host.evaluate(() => { const p = document.querySelector('.print[data-cartoon]'); const img = p.querySelector('img.subject, img.layer'); return { id: p.dataset.cartoon, masked: !!p.querySelector('.subject'), src: img && img.getAttribute('src') }; });
  await sleep(8600);
  const v = host.video(); await hostCtx.close(); for (const c of guests) await c.close();
  const file = await v.path();
  const dst = path.join(out, `card_${card}.webm`); fs.renameSync(file, dst);
  srv.kill();
  return { dst, info };
}

function sheet(card, webm, info) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'film-'));
  const FPS = 25, vw = W, vh = H;   // the recording is at viewport pixels
  // 1. The bar column of every frame, as raw grey bytes: the black run from the top is the time (1 px = 10 ms at 1×)
  const col = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', webm, '-vf', `fps=${FPS},scale=${vw}:${vh},crop=1:${vh}:${vw - 2}:0,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 });
  const n = Math.floor(col.length / vh);
  const times = [];
  for (let k = 0; k < n; k++) { let y = 0; while (y < vh && col[k * vh + y] < 60) y++; times.push(y * 10); }
  if (!times.some((t) => t > 0)) throw new Error(`card ${card}: the time bar never appeared in the recording`);
  const picks = TIMES.map((t) => {
    let best = -1;
    for (let k = 0; k < n; k++) if (times[k] > 0 && (best < 0 || Math.abs(times[k] - t * 1000) < Math.abs(times[best] - t * 1000))) best = k;
    return { t, k: best, ms: times[best] };
  });
  // 2. Those frames, cropped to the figure (the top 62 % of the phone), the bar column cut off
  const fh = Math.round(vh * 0.62);
  picks.forEach((p, i) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', webm, '-vf', `fps=${FPS},scale=${vw}:${vh},select='eq(n\\,${p.k})',crop=${vw - 8}:${fh}:0:0`, '-frames:v', '1', path.join(tmp, `f${i}.png`)]));
  // 3. The untransformed image (what the zoom shows) at the same height, then one row with labels
  const raw = path.join(tmp, 'raw.png');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.resolve('public/images', `card_${card}.jpg`), '-vf', `scale=-2:${fh - 40},pad=${vw - 8}:${fh}:(ow-iw)/2:20:white`, raw]);
  const inputs = []; picks.forEach((_, i) => inputs.push('-i', path.join(tmp, `f${i}.png`))); inputs.push('-i', raw);
  const labels = picks.map((p, i) => `[${i}:v]pad=iw:ih+26:0:26:white,drawtext=text='${p.t.toFixed(1)} s  (recorded frame ${(p.ms / 1000).toFixed(2)} s)':x=6:y=6:fontsize=15:fontcolor=black[v${i}]`)
    .concat([`[${picks.length}:v]pad=iw:ih+26:0:26:white,drawtext=text='untransformed · card ${card} (${info.masked ? 'masked' : 'plain'})':x=6:y=6:fontsize=15:fontcolor=black[v${picks.length}]`]);
  const stack = picks.map((_, i) => `[v${i}]`).join('') + `[v${picks.length}]hstack=inputs=${picks.length + 1}[out]`;
  const png = path.join(out, `card_${card}_sheet.png`);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...inputs, '-filter_complex', labels.join(';') + ';' + stack, '-map', '[out]', png]);
  fs.rmSync(tmp, { recursive: true, force: true });
  return { png, picks: picks.map((p) => `${p.t}s→${(p.ms / 1000).toFixed(2)}s`) };
}

const browser = await chromium.launch({ headless: true });
for (const card of CARDS) {
  const { dst, info } = await film(browser, card);
  const r = sheet(card, dst, info);
  console.log(`card ${card} (${info.masked ? 'masked' : 'plain'}): ${dst} → ${r.png} [${r.picks.join(', ')}]`);
}
await browser.close();
