// qa/e2e.mjs — four phones play a whole game against the real server, with screenshots and checks at every screen.
// Usage: node qa/e2e.mjs [WxH] [--players 8]      (default 390x844; the brief's sizes: 360x640 375x667 390x844 430x932)
//   --players 8: eight phones play one full round and the scores (C3: nine captions on every list, no hidden rows,
//   compact standings), then leave. Default: the four-phone game below.
//
// What it plays (BRIEF §2, PROTOCOL.md): Nick hosts; Sam, Dana and Lee join by the /g/<CODE> link; Once around, 1 min.
// Round 1 (Nick deals, a living card): typo prompt, a >100-character caption refused, a copy refused, bets with a
//   Double Down, a chip held back, a try at one's own caption, +20 s, the drop, the forced steal, the flip, late chips
//   (one placed, one pass), the reveal with a framed caption, the scores.
// Round 2 (Sam deals, a plain card): the table skips the cartoon; Lee reloads mid-round; Dana closes her page during the
//   betting and comes back 5 s later with no code in the address.
// Round 3 (Dana deals): the dealer's page is closed; the host moves on without her; she returns; the server is killed and
//   started again at the scores and the phones restore the room from their sealed copies.
// Round 4 (Lee deals): a second framed caption. The ending: standings, verdicts (ratings applied once), the Caption of
//   the Night vote, Play again → the lobby with the same table, then everyone leaves.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const args = process.argv.slice(2);
const PLAYERS = args.includes('--players') ? Number(args[args.indexOf('--players') + 1]) : 4;
const [W, H] = (args.find((a) => /^\d+x\d+$/.test(a)) || '390x844').split('x').map(Number);
const VP = `${W}x${H}`;
const out = path.join(here, 'e2e', PLAYERS === 8 ? `${VP}-8p` : VP);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const LIVING_CARD = 143, PLAIN_CARD = 113;          // a card with living data, and one without
const CARDS = JSON.parse(fs.readFileSync(path.join(root, 'cards.json'), 'utf8'));
const realCaptionOf = (id) => { const c = (Array.isArray(CARDS) ? CARDS : CARDS.cards || []).find((x) => x.id === id); return c && (c.correct || c.real || c.caption); };
const DEALER_AWAY_MS = 8000;                          // shortened for the test (default 120 s)
const PLAY = new Set(['write', 'read', 'bets', 'drop', 'steal', 'stolen', 'flip', 'late', 'reveal', 'scores']);
const COLORS = ['#7A1E1E', '#1F3A5F', '#3F5A36', '#9A6B1E', '#5A2E5A', '#3B4A54', '#A24A1F', '#1F5F5A'];
const rgb = (hex) => `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;

const failures = [];
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
function fail(msg) { failures.push(msg); console.log('  FAIL', msg); }
function assert(cond, msg) { if (!cond) fail(msg); return !!cond; }
function must(cond, msg) { if (!cond) { fail(msg); throw new Error('stopped: ' + msg); } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── the server ── */
async function freePort() {
  return new Promise((resolve) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => resolve(p)); }); });
}
let serverProc = null, serverDown = false;
async function startServer(port) {
  serverProc = spawn(process.execPath, ['server.js'], {
    cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), RESTORE_KEY: 'test', TEST_HOOKS: '1', DEALER_AWAY_MS: String(DEALER_AWAY_MS), FORCE_CARD_IDS: `${LIVING_CARD},${PLAIN_CARD}`, STATS_FILE: path.join(out, 'stats.json') },
  });
  serverProc.stdout.on('data', (d) => { if (process.env.E2E_VERBOSE) process.stdout.write('  [server] ' + d); });
  serverProc.stderr.on('data', (d) => process.stderr.write('  [server] ' + d));
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/healthz`); if (r.ok) { serverDown = false; return; } } catch (e) { /* not yet */ }
    await sleep(100);
  }
  throw new Error('server did not start');
}
async function stopServer() {
  if (!serverProc) return;
  const p = serverProc; serverProc = null; serverDown = true;
  await new Promise((resolve) => { p.once('exit', resolve); p.kill('SIGTERM'); setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) { /* gone */ } }, 3000); });
}

/* ── the phones ── */
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
await startServer(port);

const launchOpts = { headless: true };
for (const exe of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (fs.existsSync(exe)) { launchOpts.executablePath = exe; break; }
let browser;
try { browser = await chromium.launch(launchOpts); } catch (e) { browser = await chromium.launch({ headless: true }); }

class Phone {
  constructor(name) { this.name = name; this.ctx = null; this.page = null; this.last = null; this.states = []; this.errors = []; this.pid = null; this.msgs = []; this.sent = []; }
  async open(url) {
    if (!this.ctx) this.ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
    this.page = await this.ctx.newPage();
    this.wire(this.page);
    await this.page.goto(base + url);
    return this.page;
  }
  wire(page) {
    page.on('pageerror', (e) => this.errors.push({ at: Date.now(), text: 'pageerror: ' + String(e.message || e) }));
    page.on('console', (m) => { if (m.type() === 'error') this.errors.push({ at: Date.now(), text: m.text(), down: serverDown }); });
    page.on('websocket', (ws) => {
      ws.on('framesent', (f) => { this.sent.push(String(f.payload).slice(0, 200)); if (this.sent.length > 40) this.sent.shift(); });
      ws.on('framereceived', (f) => {
        let m; try { m = JSON.parse(String(f.payload)); } catch (e) { return; }
        this.msgs.push(m);
        if (m.type === 'state') { this.last = m; this.pid = m.you; this.states.push(m); if (this.states.length > 200) this.states.shift(); }
      });
    });
  }
  get g() { return this.last && this.last.game; }
  async close() { await this.page.close(); this.page = null; }
  async reload() { this.last = null; await this.page.reload(); }
  // Wait until this phone's latest state satisfies pred
  async until(pred, what, ms = 20000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (this.g && pred(this.g)) return this.g; await sleep(60); }
    console.log(`  ${this.name} last sent:`, this.sent.slice(-4).join('\n    '));
    must(false, `${this.name}: timed out waiting for ${what} (phase ${this.g && this.g.phase}/${this.g && this.g.step})`);
  }
  async tap(selector, opts = {}) {
    const loc = this.page.locator(selector).first();
    await loc.waitFor({ state: 'visible', timeout: opts.timeout || 10000 });
    await loc.click({ timeout: opts.timeout || 10000 });
  }
  async tapText(text, opts = {}) { await this.tap(`button:has-text("${text}")`, opts); }
  async has(selector) { return (await this.page.locator(selector).count()) > 0; }
  async text(selector = 'body') { return this.page.locator(selector).first().innerText().catch(() => ''); }
  async textHas(str, ms = 8000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const t = await this.text(); if (t.includes(str)) return true; await sleep(100); }
    return false;
  }
  captions() { return (this.g && this.g.captions) || []; }
  mine() { return this.captions().find((c) => c.mine); }
  notMine(n = 0) { return this.captions().filter((c) => !c.mine && !c.faceDown)[n]; }
  rowOf(key) { return this.page.locator('.caps > li').nth(this.captions().findIndex((c) => c.key === key)); }
  async store(k) { return this.page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), k); }
}
const nick = new Phone('nick'), sam = new Phone('sam'), dana = new Phone('dana'), lee = new Phone('lee');
let phones = [nick, sam, dana, lee];
const all = (fn) => Promise.all(phones.filter((p) => p.page).map(fn));

/* ── screenshots and the layout checks (as qa/shots.mjs) ── */
let shotN = 0;
async function checks(page, play) {
  return page.evaluate((play) => {
    const se = document.scrollingElement;
    const over = se.scrollHeight - window.innerHeight;
    const els = [...document.querySelectorAll('button, a, input, [role=button]')]
      .filter((e) => !e.disabled || e.tagName === 'INPUT')
      .map((e) => {
        let r = e.getBoundingClientRect(); let p = e.parentElement;
        while (p && p !== document.body) {
          const o = getComputedStyle(p).overflowY;
          if (o === 'auto' || o === 'scroll' || o === 'hidden') {
            const c = p.getBoundingClientRect();
            r = { left: Math.max(r.left, c.left), top: Math.max(r.top, c.top), right: Math.min(r.right, c.right), bottom: Math.min(r.bottom, c.bottom) };
            r.width = Math.max(0, r.right - r.left); r.height = Math.max(0, r.bottom - r.top);
          }
          p = p.parentElement;
        }
        return { e, r, full: e.getBoundingClientRect() };
      })
      .filter((x) => x.r.width > 0 && x.r.height > 0 && getComputedStyle(x.e).visibility !== 'hidden');
    const overlaps = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i], b = els[j];
      if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (x > 1 && y > 1) overlaps.push(`${a.e.tagName.toLowerCase()}.${a.e.className.split(' ')[0]}×${b.e.tagName.toLowerCase()}.${b.e.className.split(' ')[0]}`);
    }
    const small = els.filter((x) => (x.full.height < 44 || x.full.width < 44) && !x.e.classList.contains('cap-tap') && !x.e.classList.contains('chipset'))
      .map((x) => `${x.e.tagName.toLowerCase()}.${x.e.className.split(' ')[0]} ${Math.round(x.full.width)}×${Math.round(x.full.height)}`);
    const off = play ? els.filter((x) => x.r.bottom > window.innerHeight + 1 || x.r.top < -1).map((x) => x.e.className.split(' ')[0]) : [];
    if (play) for (const el of document.querySelectorAll('.action > *, .strip')) {
      const b = el.getBoundingClientRect();
      if (b.height > 0 && b.bottom > window.innerHeight + 1 && getComputedStyle(el).overflowY !== 'auto') off.push('cut:' + (el.className.split(' ')[0] || el.tagName.toLowerCase()));
    }
    // Lists (C3): a caption row is shown whole or the list ends in an honest "n more below"; This round shows ≥ 3 rows
    const lists = [];
    if (play) {
      for (const ul of document.querySelectorAll('.caps')) {
        const box = ul.getBoundingClientRect(); const cue = ul.querySelector('.more-cue'); const cueH = cue ? cue.offsetHeight : 0;
        const rows = [...ul.children].filter((li) => li !== cue);
        const hidden = rows.filter((li) => (li.querySelector('.cap-body') || li).getBoundingClientRect().bottom > box.bottom - cueH + 1).length;
        const cueText = cue ? cue.textContent.trim() : '';
        if (hidden && !/^\d+ more below$/.test(cueText)) lists.push(`${hidden} caption rows cut with no cue`);
        if (!hidden && cueText) lists.push(`a cue with nothing hidden ("${cueText}")`);
        const pr = document.querySelector('.figure .print');
        if (hidden && pr && pr.offsetHeight > 0 && pr.getBoundingClientRect().height < 200) lists.push('the list scrolls beside a stamp-sized print');
      }
      const rl = document.querySelector('.round-list');
      if (rl) {
        const box = rl.getBoundingClientRect(); const cueEl = rl.querySelector('.more-cue'); const cueH = cueEl ? cueEl.offsetHeight : 0;
        const rows = [...rl.querySelectorAll('li:not(.more-cue)')];
        const shown = rows.filter((li) => (li.querySelector('.by') || li).getBoundingClientRect().bottom <= box.bottom - cueH + 1).length;
        if (shown < Math.min(3, rows.length)) lists.push(`This round shows ${shown} of ${rows.length} rows`);
        if (rows.length - shown > 0 && !/^\d+ more$/.test((cueEl || {}).textContent || '')) lists.push(`${rows.length - shown} fakes cut with no cue`);
        const seatedN = document.querySelectorAll('.table tbody tr').length;
        if (seatedN >= 6 && window.innerHeight <= 700 && [...document.querySelectorAll('.table th')].some((th) => th.textContent.trim() === 'Round')) lists.push('Round column at ≥ 6 seated under 700 px');
      }
    }
    return { over, overlaps, small, off, lists };
  }, play);
}
async function shot(phase, who = phones) {
  shotN++;
  const nn = String(shotN).padStart(2, '0');
  await Promise.all(who.filter((p) => p.page).map(async (p) => {
    const file = path.join(out, `${nn}_${phase}_${p.name}.png`);
    try {
      await p.page.evaluate(() => document.fonts.ready).catch(() => {});
      await p.page.screenshot({ path: file });
      const play = PLAY.has((p.g || {}).phase) && await p.page.locator('main.screen.play').count() > 0;
      const r = await checks(p.page, play);
      const problems = [];
      if (play && r.over > 0) problems.push(`overflow ${r.over}px`);
      if (r.overlaps.length) problems.push(`overlap ${r.overlaps.join(', ')}`);
      if (play && r.off.length) problems.push(`offscreen ${r.off.join(', ')}`);
      if (r.small.length) problems.push(`small ${r.small.join(', ')}`);
      if (r.lists && r.lists.length) problems.push(r.lists.join('; '));
      if (problems.length) fail(`${nn}_${phase}_${p.name}: ${problems.join('; ')}`);
    } catch (e) { fail(`${nn}_${phase}_${p.name}: screenshot failed: ${e.message.split('\n')[0]}`); }
  }));
  return nn;
}
const settle = (ms = 500) => sleep(ms);
async function write(p, text) {
  await p.page.fill('#caption', text);
  await p.tapText('Send');
  // A word the speller doubts gets "Fix the spelling?": keep it as written
  const t0 = Date.now();
  while (Date.now() - t0 < 2500) {
    const g = p.g; if (g && (g.phase !== 'write' || g.players.find((x) => x.id === p.pid).wrote)) break;
    if (await p.has('button:has-text("Keep it")')) { await p.tapText('Keep it'); break; }
    await sleep(100);
  }
  await p.until((g) => g.phase !== 'write' || g.players.find((x) => x.id === p.pid).wrote, `${p.name} wrote`);
}

/* ══════════════════════════════════════ eight players, one round (C3) ══════════════════════════════════════ */
async function playEight() {
  const names = ['Nick', 'Sam', 'Dana', 'Lee', 'Mia', 'Omar', 'June', 'Theo'];
  phones = names.map((n) => new Phone(n.toLowerCase()));
  const [host] = phones;
  log(`viewport ${VP}, eight phones, server ${base}`);
  await host.open('/');
  await host.tapText('Host a game');
  await host.page.fill('#name', 'Nick');
  await host.tapText('Open a room');
  await host.until((g) => g.phase === 'lobby', 'lobby');
  const CODE = host.g.code;
  for (let i = 1; i < 8; i++) {
    const p = phones[i];
    await p.open(`/g/${CODE}`);
    await p.page.waitForSelector('#code');
    await p.page.fill('#name', names[i]);
    await p.tapText('Join');
    await p.until((g) => g.phase === 'lobby', 'lobby after join');
  }
  await host.until((g) => g.players.length === 8, 'eight seats');
  await host.tap('.seg-opts button:has-text("Once around")');
  await host.tap('.seg-opts button:has-text("1 min")');
  await phones[7].until((g) => g.settings.timer === 60 && g.settings.length === 'once', 'settings reach the last seat');
  await settle(300);
  await shot('lobby8', [host, phones[7]]);
  // A ninth phone is refused
  const ninth = new Phone('ninth');
  await ninth.open(`/g/${CODE}`);
  await ninth.page.fill('#name', 'Ada');
  await ninth.tapText('Join');
  assert(await ninth.textHas('full', 5000), 'a ninth phone is told the table is full');
  await ninth.ctx.close();

  await host.tapText('Start');
  await all((p) => p.until((g) => g.phase === 'write' && g.round === 1, 'write'));
  const texts = ['He said the proof would be short', 'The trophy is for the equation', 'Bear with me, forty minutes', 'Nobody told him the Nobel was a banquet',
    'He insists the orchestra is in the wrong key', 'The committee asked for one slide', 'Applause is not peer review', 'They played him off at the second lemma and he kept going anyway'];
  for (let i = 0; i < 8; i++) await write(phones[i], texts[i]);
  await all((p) => p.until((g) => g.phase === 'read', 'read'));
  must(phones[0].g.captions.length === 9, `nine captions (${phones[0].g.captions.length})`);
  await settle(400);
  await shot('read8', phones);
  await host.tapText('Open the betting');
  await all((p) => p.until((g) => g.phase === 'bets', 'bets'));
  await settle(300);
  await shot('bets8', phones);
  // Everyone bets: the last-lettered captions must be reachable (they sit at the foot of a nine-row list)
  for (const p of phones) {
    const notMine = p.captions().filter((c) => !c.mine && !c.faceDown);
    const a = notMine[notMine.length - 1], b = notMine[0];
    await p.rowOf(a.key).locator('.cap-tap').scrollIntoViewIfNeeded();
    await p.rowOf(a.key).locator('.cap-tap').click();
    if (p === phones[1] || p === phones[2]) { await p.rowOf(a.key).locator('.cap-tap').click(); }   // two Double Downs
    else if (p !== phones[3]) { await p.rowOf(b.key).locator('.cap-tap').scrollIntoViewIfNeeded(); await p.rowOf(b.key).locator('.cap-tap').click(); }
    const hasBoth = p === phones[3] ? false : true;
    await p.page.locator(`button.btn-primary:has-text("${hasBoth ? 'Place both' : 'Place'}")`).click();
    await p.until((g) => g.myBet.placed || g.phase !== 'bets', `${p.name} placed`);
  }
  await all((p) => p.until((g) => g.phase === 'drop' || g.phase === 'steal', 'drop'));
  await sleep(300);
  await shot('drop8', phones);
  await all((p) => p.until((g) => g.phase === 'steal', 'steal'));
  await settle(300);
  await shot('steal8', phones);
  // The dealer takes the first stealable chip; the stolen chip changes color where it sits (C2)
  const target = await host.page.locator('button.chipset.stealable').first();
  const targetRow = await target.evaluate((el) => [...el.closest('.caps').children].indexOf(el.closest('li')));
  const before = await host.page.locator('.caps > li').nth(targetRow).locator('.chip').evaluateAll((cs) => cs.map((c) => getComputedStyle(c).backgroundColor));
  await target.click();
  await all((p) => p.until((g) => g.phase === 'stolen', 'stolen'));
  await sleep(1500);
  const after = await host.page.locator('.caps > li').nth(targetRow).locator('.chip').evaluateAll((cs) => cs.map((c) => getComputedStyle(c).backgroundColor));
  assert(after.length === before.length, `the stolen chip stays in its row (${before.length} chips before, ${after.length} after)`);
  const changed = after.map((c, i) => c !== before[i]).filter(Boolean).length;
  assert(changed === 1 && after.includes(rgb(COLORS[0])), `exactly one chip changed color, to the dealer’s, where it sat (${JSON.stringify({ before, after })})`);
  await shot('stolen8', phones);
  await host.tapText('Next', { timeout: 6000 });
  await all((p) => p.until((g) => g.phase === 'flip', 'flip'));
  await host.tapText('Flip the Closed Caption');
  await all((p) => p.until((g) => g.phase === 'late', 'late'));
  await settle(400);
  // C7: the flip's line survives the beat as the message line on the late-chips screen
  assert(await phones[4].textHas('The Closed Caption was the real one.', 1500) || !phones[4].g.captions.find((c) => c.faceDown).real, 'the flip line shows on the late-chips screen when the face-down one was real');
  await shot('late8', phones);
  // Lee holds one chip: Last chip. (he passes)
  assert((await phones[3].text('.tray .hint')).includes('Last chip.'), 'one chip in hand reads "Last chip."');
  await phones[3].tapText('Pass');
  await all((p) => p.until((g) => g.phase === 'reveal', 'reveal', 30000));
  for (let guard = 0; guard < 12 && host.g.phase === 'reveal'; guard++) {
    const g = host.g;
    await settle(250);
    if (guard === 0 || g.captions[g.step].real) await shot(`reveal8_${guard}`, [host, phones[5]]);
    const last = g.captions.filter((x) => x.revealed).length >= g.captions.length;
    await host.tapText(last ? 'Scores' : 'Next');
    await all((p) => p.until((gg) => gg.phase !== 'reveal' || gg.step !== g.step, 'reveal advances'));
  }
  await all((p) => p.until((g) => g.phase === 'scores', 'scores'));
  await settle(400);
  assert((await host.page.locator('.round-list li:not(.more-cue)').count()) === 8, 'the scores list eight fakes');
  if (H <= 700) {
    assert(!(await host.page.locator('.table th:has-text("Round")').count()), 'no Round column at eight seated under 700 px');
    assert((await host.page.locator('.table .rp').count()) === 8, 'round points follow the names');
  }
  await shot('scores8', phones);
  // Everyone leaves
  for (const p of phones) { await p.tapText('Leave').catch(() => {}); }
  await sleep(300);
}

/* ══════════════════════════════════════════ the game ══════════════════════════════════════════ */
try {
  if (PLAYERS === 8) { await playEight(); } else {
  /* ── Home / Host / Join ── */
  log(`viewport ${VP}, server ${base}`);
  await nick.open('/');
  await nick.page.waitForSelector('main.home');
  await shot('home', [nick]);
  await nick.tapText('Host a game');
  await nick.page.fill('#name', 'Nick');
  await shot('host', [nick]);
  await nick.tapText('Open a room');
  await nick.until((g) => g.phase === 'lobby', 'lobby');
  const CODE = nick.g.code;
  must(/^[A-Z]{4}$/.test(CODE), 'room code is four letters');
  log('room', CODE);

  // The invite link: /g/<CODE> goes straight to Join with the code filled
  for (const [p, name] of [[sam, 'Sam'], [dana, 'Dana'], [lee, 'Lee']]) {
    await p.open(`/g/${CODE}`);
    await p.page.waitForSelector('#code');
    assert((await p.page.inputValue('#code')) === CODE, `${p.name}: /g/${CODE} opens Join with the code filled`);
    assert(await p.page.locator('header .wordmark').innerText() === 'Join a game', `${p.name}: /g/ link lands on the Join screen`);
    if (p === sam) await shot('join', [sam]);
    await p.page.fill('#name', name);
    await p.tapText('Join');
    await p.until((g) => g.phase === 'lobby', 'lobby after join');
  }
  await nick.until((g) => g.players.length === 4, 'four seats');
  assert(nick.g.players.map((p) => p.name).join(',') === 'Nick,Sam,Dana,Lee', 'seats in join order');
  // No styling leaks from names (rendered as text, never HTML): the lobby shows the names as typed
  assert(await sam.textHas('Dana'), 'the lobby lists the others');
  await settle();
  // The invite: a QR of /g/<CODE>?via=qr, the link, a Copy (D6)
  const qrPath = await nick.page.locator('.invite .qr svg path').first().getAttribute('d').catch(() => null);
  assert(qrPath && qrPath.length > 200, 'the lobby renders the invite QR code');
  assert((await nick.text('.invite .link')).includes(`/g/${CODE}`), 'the invite shows the /g/<CODE> link');
  // Cache-busting: every script, style and module import carries ?v=<build>, and the build is not the placeholder
  const cb = await nick.page.evaluate(() => ({
    build: window.CC_BUILD,
    script: [...document.scripts].map((s) => s.src).filter(Boolean),
    style: [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => l.href),
    res: performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /\/(net|living|zoom|gallery|howto)\.js/.test(n)),
  }));
  assert(cb.build && cb.build !== '__CC_BUILD__', `window.CC_BUILD is injected by the server (${cb.build})`);
  assert(cb.script.every((u) => /[?&]v=/.test(u)) && cb.style.every((u) => /[?&]v=/.test(u)), `scripts and styles are cache-busted (${[...cb.script, ...cb.style].join(' ')})`);
  assert(cb.res.length >= 4 && cb.res.every((u) => /[?&]v=/.test(u)), `module imports are cache-busted through the import map (${cb.res.join(' ')})`);
  await shot('lobby', phones);

  // Host sets Length = Once around, Timer = 1 min
  await nick.tap('.seg-opts button:has-text("Once around")');
  await nick.until((g) => g.settings.length === 'once', 'length once');
  await nick.tap('.seg-opts button:has-text("1 min")');
  await nick.until((g) => g.settings.timer === 60, 'timer 60');
  await lee.until((g) => g.settings.timer === 60 && g.settings.length === 'once', 'settings reach the others');
  assert((await lee.text('.seg-static')).includes('1 min'), 'a guest sees the settings as static text');
  await shot('lobby_set', [nick, lee]);
  // Names are text, never HTML: a fifth phone joins with markup in its name, then leaves
  const max = new Phone('max');
  await max.open(`/g/${CODE}`);
  await max.page.fill('#name', '<b>Max</b> &amp;');
  await max.tapText('Join');
  await max.until((g) => g.phase === 'lobby', 'Max in the lobby');
  await nick.until((g) => g.players.length === 5, 'five seats');
  assert((await nick.text('.seats')).includes('<b>Max</b>'), 'the lobby shows the name as typed, as text');
  assert((await nick.page.locator('.seats b').count()) === 0, 'no markup from a name reaches the DOM');
  await max.tapText('Leave');
  await nick.until((g) => g.players.length === 4, 'Max left');
  await max.ctx.close();
  // Two Sams: the second is told apart in the first token everywhere a name shows (R15)
  const sam2 = new Phone('sam2');
  await sam2.open(`/g/${CODE}`);
  await sam2.page.fill('#name', 'Sam');
  await sam2.tapText('Join');
  await sam2.until((g) => g.phase === 'lobby', 'the second Sam in the lobby');
  await nick.until((g) => g.players.length === 5, 'five seats with two Sams');
  const samNames = await nick.page.locator('.seats .nm').allInnerTexts();
  const sams = samNames.map((t) => t.replace(/\s*you$/, '').trim()).filter((t) => /^Sam/.test(t));
  assert(sams.length === 2 && sams[0] !== sams[1], `two Sams are told apart in the lobby (${sams.join(' / ')})`);
  const p2 = nick.g.players.find((p) => p.id === sam2.pid);
  assert(p2 && p2.displayName && p2.displayName !== 'Sam', `the second Sam has a displayName (${p2 && p2.displayName})`);
  await shot('lobby_two_sams', [nick]);
  await sam2.tapText('Leave');
  await nick.until((g) => g.players.length === 4, 'the second Sam left');
  await sam2.ctx.close();

  /* ── Round 1: Nick deals; the living cartoon ── */
  await nick.tapText('Start');
  const t0 = Date.now();
  await nick.until((g) => g.phase === 'write', 'write');
  must(nick.g.cartoon && nick.g.cartoon.id === LIVING_CARD, `round 1 deals the forced living card (got ${nick.g.cartoon && nick.g.cartoon.id})`);
  must(!!nick.g.cartoon.living, 'the view carries living data for the card');
  await nick.page.waitForSelector('.print[data-cartoon]');
  const tPrint = Date.now();
  // The ink-in, proven: pause the WAAPI animations and step them to 400 / 1200 / 2500 / 7000 ms (OWNER_FINDINGS 2, D12; L1 timings)
  const paused = await nick.page.evaluate(() => { const a = document.querySelector('.print').getAnimations({ subtree: true }); a.forEach((x) => x.pause()); return a.length; });
  assert(paused >= 2, `the living card runs WAAPI animations (${paused})`);
  const coverage = async () => {
    const stage = nick.page.locator('.print .stage');
    const box = await stage.boundingBox();
    const png = await nick.page.screenshot({ clip: box });
    return nick.page.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      const paper = (i) => Math.abs(d[i] - 247) <= 3 && Math.abs(d[i + 1] - 244) <= 3 && Math.abs(d[i + 2] - 237) <= 3;
      const q = { tl: [0, 0], br: [0, 0], all: [0, 0] };
      for (let yy = 0; yy < c.height; yy += 2) for (let xx = 0; xx < c.width; xx += 2) {
        const i = (yy * c.width + xx) * 4; const p = paper(i) ? 1 : 0;
        q.all[0] += p; q.all[1]++;
        if (xx < c.width / 2 && yy < c.height / 2) { q.tl[0] += p; q.tl[1]++; }
        if (xx >= c.width / 2 && yy >= c.height / 2) { q.br[0] += p; q.br[1]++; }
      }
      return { tl: q.tl[0] / q.tl[1], br: q.br[0] / q.br[1], all: q.all[0] / q.all[1] };
    }, png.toString('base64'));
  };
  const frames = {};
  for (const ms of [400, 1200, 2500, 7000]) {
    await nick.page.evaluate((t) => document.querySelector('.print').getAnimations({ subtree: true }).forEach((a) => { a.currentTime = t; }), ms);
    await sleep(120);
    await nick.page.screenshot({ path: path.join(out, `living_paused_${ms}ms_nick.png`), clip: await nick.page.locator('.figure').boundingBox() });
    frames[ms] = await coverage();
    frames[ms].mask = await nick.page.evaluate(() => { const st = getComputedStyle(document.querySelector('.print .stage')); return st.maskPosition || st.webkitMaskPosition; });
  }
  log('ink-in coverage (paper fraction: top-left / bottom-right / all)', JSON.stringify(frames));
  assert(frames[400].br > 0.9 && frames[400].tl < 0.6 && frames[400].all > 0.3 && frames[400].all < 0.9,
    `400 ms: the top-left is inked in, the bottom-right is still paper (tl ${frames[400].tl.toFixed(2)}, br ${frames[400].br.toFixed(2)}, all ${frames[400].all.toFixed(2)})`);
  assert(frames[1200].all < 0.05 && frames[2500].all < 0.05 && frames[7000].all < 0.05, `1200 / 2500 / 7000 ms: the drawing is fully inked (${frames[1200].all.toFixed(2)} / ${frames[2500].all.toFixed(2)} / ${frames[7000].all.toFixed(2)})`);
  // The push (L1): the subject at 2.5 s is between its start and its hold, and the 7 s frame is tighter than the 2.5 s frame
  const scaleAt = async (ms) => {
    await nick.page.evaluate((t) => document.querySelector('.print').getAnimations({ subtree: true }).forEach((a) => { a.currentTime = t; }), ms);
    return nick.page.evaluate(() => { const m = getComputedStyle(document.querySelector('.print .subject')).transform.match(/matrix\(([\d.]+)/); return m ? Number(m[1]) : 0; });
  };
  const s25 = await scaleAt(2500), s70 = await scaleAt(7000);
  assert(s25 > 1.01 && s25 < 1.12 && s70 >= 1.149 && s70 <= 1.151, `living push: subject 2.5 s ${s25.toFixed(3)} (between 1.01 and 1.12), 7 s ${s70.toFixed(3)} (1.15)`);
  // Let the animations run to their end; the hold is checked below
  await nick.page.evaluate(() => document.querySelector('.print').getAnimations({ subtree: true }).forEach((a) => { a.play(); a.finish(); }));
  await sleep(200);
  const livingAt = async (ms, tag) => {
    const wait = tPrint + ms - Date.now(); if (wait > 0) await sleep(wait);
    const r = await nick.page.evaluate(() => {
      const cam = document.querySelector('.print .cam'), sub = document.querySelector('.print .subject'), bg = document.querySelector('.print .bg'), stage = document.querySelector('.print .stage');
      const anims = document.querySelector('.print').getAnimations({ subtree: true });
      return { cam: getComputedStyle(cam).transform, sub: sub && getComputedStyle(sub).transform, bg: bg && getComputedStyle(bg).transform,
        mask: getComputedStyle(stage).maskImage || getComputedStyle(stage).webkitMaskImage, running: anims.filter((a) => a.playState === 'running').length, n: anims.length };
    });
    r.at = Date.now() - tPrint;
    await nick.page.screenshot({ path: path.join(out, `living_${tag}_nick.png`), clip: await nick.page.locator('.figure').boundingBox() });
    return r;
  };
  const l55 = await livingAt(0, 'end');
  assert(l55.mask === 'none' || !l55.mask, 'living, at the end: the ink-in is over, no mask left');
  assert(l55.running === 0, `living, at the end: nothing is still running (${l55.running} of ${l55.n})`);
  const sub55 = l55.sub, bg55 = l55.bg;
  assert(/matrix\(1\.15/.test(sub55 || '') && /matrix\(1\.06/.test(bg55 || ''), `living, at the end: the hold is subject 1.15 / background 1.06 (${sub55} / ${bg55})`);
  log('living card timings taken', Math.round(tPrint - t0), 'ms after Start');
  // Captions: Sam first (a re-render arrives on Nick's phone while the still holds)
  await sam.page.fill('#caption', 'The dog has the better side of the bed');
  await sam.tapText('Send');
  await nick.until((g) => g.players.find((p) => p.name === 'Sam').wrote, 'Sam wrote');
  await sleep(300);
  const after = await nick.page.evaluate(() => {
    const sub = document.querySelector('.print .subject'), anims = document.querySelector('.print').getAnimations({ subtree: true });
    return { sub: getComputedStyle(sub).transform, running: anims.filter((a) => a.playState === 'running').length, mask: getComputedStyle(document.querySelector('.print .stage')).maskImage };
  });
  assert(after.sub === sub55 && after.running === 0 && (after.mask === 'none' || !after.mask), `a re-render does not restart the living cartoon (${JSON.stringify(after)})`);
  await nick.page.screenshot({ path: path.join(out, 'living_after-rerender_nick.png'), clip: await nick.page.locator('.figure').boundingBox() });

  await shot('write', phones);
  // Nick: a typo → "Fix the spelling?" → Fix it
  await nick.page.fill('#caption', 'He said teh proof would be short');
  await nick.tapText('Send');
  must(await nick.textHas('Fix the spelling?'), 'Nick sees "Fix the spelling?"');
  await shot('write_typo', [nick]);
  await nick.tapText('Fix it');
  await nick.until((g) => g.players.find((p) => p.name === 'Nick').wrote, 'Nick wrote');
  // Dana: over 100 characters is refused on the phone
  const long = 'This caption keeps going well past the limit of one hundred characters so that the phone must say no to it';
  must(long.length > 100, 'the long caption is over 100');
  await dana.page.fill('#caption', long);
  assert((await dana.page.inputValue('#caption')).length === 100, 'Dana: the field itself stops at 100 characters (maxlength)');
  await dana.page.evaluate(() => document.getElementById('caption').removeAttribute('maxlength'));   // a paste past the limit
  await dana.page.fill('#caption', long);
  await sleep(150);
  const sendDisabled = await dana.page.locator('#send').isDisabled();
  const count = await dana.text('#count');
  assert(sendDisabled && /\d+ over/.test(count), `Dana: a caption over 100 characters cannot be sent (send disabled: ${sendDisabled}, count "${count}")`);
  await shot('write_long', [dana]);
  // Dana: an exact copy of Sam's text is refused by the server, and the phone shows it
  await dana.page.fill('#caption', 'The dog has the better side of the bed');
  await dana.tapText('Send');
  must((await dana.textHas('Someone already wrote that one', 4000)) || (await dana.textHas('That one is taken', 1000)), 'Dana: a copy of another player’s caption is refused with the line');
  assert(await dana.has('#caption'), 'Dana: the field is back after the refusal (no stuck "Sent.")');
  await shot('write_taken', [dana]);
  await dana.page.fill('#caption', 'Nobody told him the pillow was taken');
  await dana.tapText('Send');
  await dana.until((g) => g.players.find((p) => p.name === 'Dana').wrote, 'Dana wrote');
  await shot('write_sent', [dana]);
  assert((await nick.text()).includes('Waiting for Lee'), 'Nick sees "Waiting for Lee"');
  await lee.page.fill('#caption', 'Bedtime is a negotiation, not an order');
  await lee.tapText('Send');
  await all((p) => p.until((g) => g.phase === 'read', 'read'));

  /* ── Read ── */
  const caps = nick.g.captions;
  const faceUp = caps.filter((c) => !c.faceDown);
  assert(faceUp.map((c) => c.letter).join('') === 'ABCDEFGH'.slice(0, faceUp.length), `letters run A, B, C… across the face-up captions (${caps.map((c) => c.letter).join(',')})`);
  assert(caps.filter((c) => c.faceDown).length === 1 && caps.find((c) => c.faceDown).letter === null && caps.find((c) => c.faceDown).text === null, 'one face-down slot, no letter, no text');
  assert(caps.every((c) => c.authorId === null && c.real === null && c.chips.length === 0), 'read: no authors, no reals, no chips in the view');
  const shownLetters = await sam.page.locator('.caps .cap-letter').allInnerTexts();
  assert(shownLetters.filter(Boolean).join('') === faceUp.map((c) => c.letter).join(''), `the list shows the letters continuously (${shownLetters.join('|')})`);
  assert(await sam.textHas('Nick is reading.'), 'Sam sees "Nick is reading."');
  await settle();
  await shot('read', phones);

  /* ── Bets ── */
  await nick.tapText('Open the betting');
  await all((p) => p.until((g) => g.phase === 'bets', 'bets'));
  await settle(300);
  await shot('bets', phones);
  // (h) a non-dealer phone's state during the bets: no other phone's bet, no identity
  const bv = sam.g;
  const bjson = JSON.stringify(bv);
  assert(bv.captions.every((c) => c.chips.length === 0), 'bets: captions carry no chips before the drop');
  assert(!bjson.includes('"ownerId"') && !bjson.includes('"ch_'), 'bets: no chip objects at all in the view');
  assert(bv.captions.every((c) => c.authorId === null && c.real === null), 'bets: no author or real flag before the reveal');
  assert(bv.captions.find((c) => c.faceDown).text === null, 'bets: the face-down text is withheld');
  assert(bv.captions.filter((c) => c.mine).length === 1, 'bets: exactly one caption is mine');
  // Lee: tries own caption (not tappable), then one chip, then +20 s, then a second chip on another caption
  const leeMine = lee.mine();
  const ownRow = lee.rowOf(leeMine.key).locator('.cap-tap');
  assert(await ownRow.evaluate((e) => e.tagName === 'DIV' || e.disabled), 'Lee: own caption is not a tappable target');
  await ownRow.dispatchEvent('click');
  await sleep(150);
  assert((await lee.page.locator('.chipset.staged .chip').count()) === 0, 'Lee: tapping own caption stages nothing');
  const leeA = lee.notMine(0), leeB = lee.notMine(1);
  await lee.rowOf(leeA.key).locator('.cap-tap').click();
  assert((await lee.page.locator('.chipset.staged .chip').count()) === 1, 'Lee: one chip staged');
  const clockBefore = lee.g.clockEnd;
  await lee.tapText('+20 s');
  await all((p) => p.until((g) => g.moreTimeUsed, '+20 s used'));
  assert(lee.g.clockEnd - clockBefore === 20000, `+20 s adds 20 s to the clock (${lee.g.clockEnd - clockBefore})`);
  assert(!(await nick.has('button:has-text("+20 s")')), '+20 s is gone from the other phones once used');
  await lee.rowOf(leeB.key).locator('.cap-tap').click();
  assert((await lee.page.locator('.chipset.staged .chip.ghost').count()) === 2, 'Lee: staged chips are ghost rings');
  const clockPx = await lee.page.locator('.tray .clock').evaluate((e) => parseFloat(getComputedStyle(e).fontSize)).catch(() => 0);
  assert(clockPx >= 24, `the betting clock is prominent in the tray (${clockPx}px)`);
  assert((await lee.page.locator('.caps .bravo').count()) === 0, 'no Bravo! in the caption list (R1)');
  await shot('bets_staged', [lee]);
  await lee.tapText('Place both');
  await lee.until((g) => g.myBet.placed, 'Lee placed');
  // Sam: Double Down
  const samA = sam.notMine(0);
  await sam.rowOf(samA.key).locator('.cap-tap').click();
  await sam.rowOf(samA.key).locator('.cap-tap').click();
  assert((await sam.text('.tray .hint')).includes('Double Down'), 'Sam sees "Double Down."');
  await shot('bets_double', [sam]);
  await sam.tapText('Place both');
  await sam.until((g) => g.myBet.placed && g.myBet.chips.length === 2 && g.myBet.chips[0] === g.myBet.chips[1], 'Sam double down placed');
  // Dana: one chip, holds the other back
  await dana.rowOf(dana.notMine(1).key).locator('.cap-tap').click();
  await dana.page.locator('button.btn-primary:has-text("Place")').click();
  await dana.until((g) => g.myBet.placed && g.myBet.chips.length === 1, 'Dana placed one');
  assert(await dana.textHas('Placed, one in hand.'), 'Dana (one chip held back) sees "Placed, one in hand."');
  await shot('bets_placed', [dana, nick]);
  // Nick (dealer): one chip
  await nick.rowOf(nick.notMine(0).key).locator('.cap-tap').click();
  await nick.page.locator('button.btn-primary:has-text("Place")').click();

  /* ── Drop → Steal ── */
  await all((p) => p.until((g) => g.phase === 'drop', 'drop'));
  await sleep(200);
  await shot('drop', phones);
  await all((p) => p.until((g) => g.phase === 'steal', 'steal'));
  assert(await sam.textHas('Nick is choosing a chip.'), 'Sam sees "Nick is choosing a chip."');
  assert(await nick.textHas('Take a chip'), 'Nick sees "Take a chip"');
  await settle(300);
  await shot('steal', phones);
  // Nick takes one of Sam's chips
  const samChipRow = nick.g.captions.find((c) => c.chips.some((ch) => ch.ownerId === sam.pid));
  const samSet = nick.rowOf(samChipRow.key).locator('button.chipset.stealable').filter({ hasText: 'Sam' });
  must(await samSet.count() === 1, 'Nick: Sam’s chips are a steal target');
  await samSet.click();
  await all((p) => p.until((g) => g.phase === 'stolen', 'stolen'));
  const st = nick.g.stolen;
  const tStolen = Date.now();
  assert(st && st.fromId === sam.pid, 'the stolen chip came from Sam');
  const nextBtn = nick.page.locator('button:has-text("Next")');
  if (Date.now() - tStolen < 2000) assert(!(await nextBtn.isVisible()), 'Next is held back for the 2.5 s beat');
  await shot('stolen_glide', phones);
  await sleep(1400);
  for (const p of phones) {
    const li = p.rowOf(st.captionKey);
    const colors = await li.locator('.chipset').evaluateAll((sets) => sets.map((s) => ({ who: (s.querySelector('.who') || {}).textContent, c: [...s.querySelectorAll('.chip')].map((i) => getComputedStyle(i).backgroundColor) })));
    const nickSet = colors.find((x) => x.who === 'Nick');
    assert(nickSet && nickSet.c.every((c) => c === rgb(COLORS[0])), `${p.name}: the stolen chip is Nick’s color where it sits (${JSON.stringify(colors)})`);
    const line = await p.text();
    assert(/Nick takes Sam[’']s chip\./.test(line), `${p.name}: shows "Nick takes Sam’s chip."`);
  }
  await shot('stolen', phones);
  await nick.tapText('Next', { timeout: 6000 });

  /* ── Flip → Late ── */
  await all((p) => p.until((g) => g.phase === 'flip', 'flip'));
  await settle(300);
  await shot('flip', phones);
  await nick.tapText('Flip the Closed Caption');
  await all((p) => p.until((g) => g.phase === 'flip' && g.flipped, 'flipping'));
  await sleep(600);
  await shot('flip_turning', phones);
  await all((p) => p.until((g) => g.phase === 'late', 'late'));
  assert(dana.g.captions.find((c) => c.faceDown).text, 'after the flip the face-down text is there');
  await settle(300);
  await shot('late', phones);
  // Nick passes; Dana places her last chip
  assert(await nick.has('button:has-text("Pass")'), 'Nick (one chip left) can pass');
  await nick.tapText('Pass');
  assert(!(await sam.has('button:has-text("Pass")')), 'Sam (no chips) has nothing to place');
  await dana.rowOf(dana.notMine(0).key).locator('.cap-tap').click();
  await dana.tapText('Place');
  await all((p) => p.until((g) => g.phase === 'reveal', 'reveal'));

  /* ── Reveal, with a frame ── */
  let framedKey = null, framedAuthor = null;
  for (let guard = 0; guard < 10 && nick.g.phase === 'reveal'; guard++) {
    const g = nick.g, c = g.captions[g.step];
    await settle(350);
    await shot(`reveal_${guard}`, phones);
    if (c.points && c.points.length && guard === 0) {
      const pts = await nick.text('.reveal .pts');
      assert(/, (blind|late|writer|returned|revenge)/.test(pts), `points are labelled by reason on the reveal ("${pts}")`);
    }
    if (!c.real && !framedKey) {
      // two of the three others give it a Bravo: a majority → framed
      const others = phones.filter((p) => p.pid !== c.authorId).slice(0, 2);
      for (const p of others) await p.tap('.reveal .bravo');
      await all((p) => p.until((gg) => gg.captions[gg.step] && gg.captions[gg.step].framed, 'framed'));
      framedKey = c.key; framedAuthor = c.authorId;
      for (const p of phones) assert(await p.textHas('Framed.'), `${p.name}: "Framed." appears`);
      await shot('reveal_framed', phones);
    }
    const last = g.captions.filter((x) => x.revealed).length >= g.captions.length;
    await nick.tapText(last ? 'Scores' : 'Next');
    await all((p) => p.until((gg) => gg.phase !== 'reveal' || gg.step !== g.step, 'reveal advances'));
  }
  await all((p) => p.until((g) => g.phase === 'scores', 'scores'));
  must(!!framedKey, 'a caption was framed in round 1');
  await settle(300);
  assert(await nick.textHas('Sam deals next.'), 'the scores say who deals next (R10)');
  assert((await nick.page.locator('.round-list li').count()) >= 3, 'the scores list this round’s fakes (R1, D3)');
  assert(await nick.textHas('Framed.'), 'the framed line shows inline on the scores list');
  // M1 (REVIEW3_DESIGN): with every fake's text on screen the cue says nothing — at four players the list must not scroll
  for (const p of [nick, dana]) {
    const m1 = await p.page.evaluate(() => {
      const rl = document.querySelector('.round-list'); if (!rl) return null;
      const box = rl.getBoundingClientRect();
      const rows = [...rl.querySelectorAll('li:not(.more-cue)')];
      const cut = rows.filter((li) => (li.querySelector('.by') || li).getBoundingClientRect().bottom > box.bottom + 1).length;
      return { n: rows.length, cut, cue: (rl.querySelector('.more-cue') || {}).textContent || '' };
    });
    const honest = m1 && m1.n === 4 && ((m1.cut === 0 && m1.cue.trim() === '') || (m1.cut > 0 && m1.cue.trim() === `${m1.cut} more`));
    assert(honest, `${p.name}: the This-round cue is honest — empty with all four fakes shown, else the count (M1) ${JSON.stringify(m1)}`);
    if (p === dana && W === 360 && H === 640) assert(m1.cut === 0 && m1.cue.trim() === '', `Dana at 360×640: all four fakes shown, no cue (M1) ${JSON.stringify(m1)}`);
  }
  await shot('scores', phones);
  await nick.tapText('Next round');

  /* ── Round 2: Sam deals; plain card push-in; skip; reload; close during bets ── */
  await all((p) => p.until((g) => g.phase === 'write' && g.round === 2, 'round 2'));
  must(sam.g.dealerId === sam.pid, 'the deal passed left to Sam');
  must(sam.g.cartoon.id === PLAIN_CARD && !sam.g.cartoon.living, 'round 2 deals the forced plain card');
  await sam.page.waitForSelector(`.print[data-cartoon="${PLAIN_CARD}"]`);
  const tP = Date.now();
  const plainAt = async (ms, tag) => {
    const wait = tP + ms - Date.now(); if (wait > 0) await sleep(wait);
    const r = await sam.page.evaluate(() => {
      const cam = document.querySelector('.print .cam'), stage = document.querySelector('.print .stage');
      const anims = document.querySelector('.print').getAnimations({ subtree: true });
      return { cam: getComputedStyle(cam).transform, mask: getComputedStyle(stage).maskImage, running: anims.filter((a) => a.playState === 'running').length };
    });
    r.at = Date.now() - tP;
    await sam.page.screenshot({ path: path.join(out, `plain_${tag}_sam.png`), clip: await sam.page.locator('.figure').boundingBox() });
    return r;
  };
  const p03 = await plainAt(300, '0.3s'), p1 = await plainAt(1000, '1s'), p3 = await plainAt(3000, '3s'), p55 = await plainAt(7500, '7.5s');
  if (p03.at < 850) assert(p03.mask !== 'none', `plain 0.3 s: ink-in mask on (read at ${p03.at} ms)`);
  assert(p1.cam !== p3.cam, 'plain: the camera pushes in between 1 s and 3 s');
  assert(p55.running === 0 && /matrix\(1\.1,/.test(p55.cam), `plain 7.5 s: held at scale 1.10 (${p55.cam})`);
  // Skip: Sam and Dana (2 of 4) → a new cartoon and the line
  await sam.tapText('Skip this cartoon');
  await all((p) => p.until((g) => g.skipVotes === 1, 'one skip vote'));
  assert(await dana.textHas('Skip this cartoon · 1 of 2'), 'Dana sees "Skip this cartoon · 1 of 2"');
  assert((await sam.page.locator('button[aria-pressed="true"]:has-text("Skip")').count()) === 1, 'Sam’s own skip vote shows as pressed');
  await shot('write_skipvote', [dana]);
  await dana.tapText('Skip this cartoon');
  await all((p) => p.until((g) => g.cartoon.id !== PLAIN_CARD && g.phase === 'write' && g.round === 2, 'new cartoon after skip'));
  assert(await lee.textHas('The table skipped that one.'), 'Lee sees "The table skipped that one."');
  await shot('write_skipped', phones);
  // Lee writes, then reloads mid-round: back to the seat with the same state
  await lee.page.fill('#caption', 'Round two, same chair');
  await lee.tapText('Send');
  await lee.until((g) => g.players.find((p) => p.id === lee.pid).wrote, 'Lee wrote');
  const leePid = lee.pid, leeSeat = await lee.store('cc.seat.' + CODE);
  await lee.reload();
  await lee.until((g) => g.phase === 'write' && g.round === 2, 'Lee back after reload');
  assert(lee.pid === leePid && lee.g.players.find((p) => p.id === leePid).wrote && lee.g.cartoon.id === nick.g.cartoon.id, 'Lee is back in the same seat with the same state');
  assert(JSON.stringify(await lee.store('cc.seat.' + CODE)) === JSON.stringify(leeSeat), 'the seat key is unchanged after a reload');
  assert(await lee.textHas('Sent.'), 'Lee sees "Sent." after the reload');
  await shot('write_reloaded', [lee]);
  await nick.page.fill('#caption', 'He is counting the sheep on the ceiling');
  await nick.tapText('Send');
  await sam.page.fill('#caption', 'Lights out means something else here');
  await sam.tapText('Send');
  await dana.page.fill('#caption', 'The lamp has opinions');
  await dana.tapText('Send');
  await all((p) => p.until((g) => g.phase === 'read' && g.round === 2, 'read 2'));
  await settle(300);
  await shot('read2', phones);
  await sam.tapText('Open the betting');
  await all((p) => p.until((g) => g.phase === 'bets' && g.round === 2, 'bets 2'));
  // Dana closes her page during the betting and comes back 5 s later with no code in the address (auto-return + Leave)
  await dana.close();
  await nick.until((g) => !g.players.find((p) => p.id === dana.pid).connected, 'Dana is off');
  await sleep(5000);
  await dana.open('/');
  await dana.page.waitForSelector('main.home');
  assert(await dana.textHas(`Back to room ${CODE}.`, 3000), 'Dana: a fresh load with no code goes back to the room by itself');
  assert(await dana.has('main.home button:has-text("Leave")'), 'Dana: a small Leave is offered during the automatic return');
  await shot('home_returning', [dana]);
  await dana.until((g) => g.phase === 'bets' && g.round === 2, 'Dana back in the betting');
  await dana.page.waitForSelector('main.play', { timeout: 5000 });
  await shot('bets2_returned', [dana]);
  // Three place both chips; Lee holds both back and the blind clock runs out (≤ 30 s)
  for (const p of [nick, sam, dana]) {
    await p.rowOf(p.notMine(0).key).locator('.cap-tap').click();
    await p.rowOf(p.notMine(1).key).locator('.cap-tap').click();
    await p.tapText('Place both');
  }
  await all((p) => p.until((g) => g.phase === 'steal' && g.round === 2, 'steal 2 (after the blind clock)', 45000));
  await sam.page.locator('button.chipset.stealable').first().click();
  await all((p) => p.until((g) => g.phase === 'stolen', 'stolen 2'));
  await sam.tapText('Next', { timeout: 6000 });
  await all((p) => p.until((g) => g.phase === 'flip', 'flip 2'));
  await sam.tapText('Flip the Closed Caption');
  await all((p) => p.until((g) => g.phase === 'late' && g.round === 2, 'late 2'));
  // Lee places two held chips late (R5)
  must(lee.g.players.find((p) => p.id === lee.pid).chipsLeft === 2, 'Lee holds two chips into the late phase');
  assert((await lee.page.locator('.tray .hand .chip').count()) === 2, 'Lee’s hand shows two chips');
  await lee.rowOf(lee.notMine(0).key).locator('.cap-tap').click();
  await lee.rowOf(lee.notMine(1).key).locator('.cap-tap').click();
  await shot('late_two', [lee]);
  await lee.tapText('Place');
  await lee.until((g) => g.phase === 'reveal' || (g.myBet.placed && g.myBet.chips.length === 2), 'Lee placed two late chips');
  await all((p) => p.until((g) => g.phase === 'reveal' && g.round === 2, 'reveal 2'));
  const lateChips = nick.g.captions.flatMap((c) => c.chips).filter((ch) => ch.ownerId === lee.pid);
  assert(lateChips.length === 2 && lateChips.every((ch) => !ch.blind), 'both of Lee’s chips are late');
  for (let guard = 0; guard < 10 && sam.g.phase === 'reveal'; guard++) {
    const g = sam.g;
    const last = g.captions.filter((x) => x.revealed).length >= g.captions.length;
    await sam.tapText(last ? 'Scores' : 'Next');
    await all((p) => p.until((gg) => gg.phase !== 'reveal' || gg.step !== g.step, 'reveal advances'));
  }
  await all((p) => p.until((g) => g.phase === 'scores', 'scores 2'));
  // Framing from the scores screen (R1): two others Bravo a fake by a third writer
  const fake2 = nick.g.captions.find((c) => !c.real && c.text && !c.framed && c.authorId !== framedAuthor);
  must(!!fake2, 'a fake to frame from the scores screen');
  const bravoers = phones.filter((p) => p.pid !== fake2.authorId).slice(0, 2);
  for (const p of bravoers) {
    const row = p.page.locator('.round-list li').nth(p.g.captions.filter((c) => !c.real && c.text).findIndex((c) => c.key === fake2.key));
    await row.locator('button.bravo').click();
  }
  await all((p) => p.until((g) => g.captions.find((c) => c.key === fake2.key).framed, 'framed from the scores screen'));
  assert(await dana.textHas('Framed.'), 'the framed line appears on the scores list on every phone');
  const framedAuthor2 = fake2.authorId;
  await settle(300);
  await shot('scores2', phones);
  await sam.tapText('Next round');

  /* ── Round 3: Dana deals; dealer away; server restart ── */
  await all((p) => p.until((g) => g.phase === 'write' && g.round === 3, 'round 3'));
  must(dana.g.dealerId === dana.pid, 'the deal passed to Dana');
  const texts3 = ['Third cartoon, third chair', 'The committee has <b>spoken</b>', 'Ask the cat', 'Nothing to see here, said the sign'];
  for (let i = 0; i < 4; i++) await write(phones[i], texts3[i]);
  await all((p) => p.until((g) => g.phase === 'read' && g.round === 3, 'read 3'));
  // The markup caption may be the face-down one this round (a fake is face-down ~85% of rounds); check it only when it is face-up
  if (nick.g.captions.some((c) => c.text && c.text.includes('<b>spoken</b>'))) assert(await nick.textHas('<b>spoken</b>') && (await nick.page.locator('.caps b').count()) === 0, 'a caption with markup is shown as text in the list');
  else assert((await nick.page.locator('.caps b').count()) === 0, 'no markup rendered in the list (the markup caption is face-down this round)');
  // The dealer's page closes; after DEALER_AWAY_MS the host sees "Move on without Dana"
  await dana.close();
  await nick.until((g) => g.dealerAway && g.moverId === nick.pid, 'dealer away', DEALER_AWAY_MS + 15000);
  must(await nick.textHas('Move on without Dana'), 'Nick sees "Move on without Dana"');
  assert(!(await sam.has('button:has-text("Move on")')), 'Sam (not the host) has no Move on button');
  assert(await sam.textHas('Dana’s phone has gone quiet.'), 'Sam sees "Dana’s phone has gone quiet." (R12)');
  await shot('dealer_away', [nick, sam]);
  await nick.tapText('Move on without Dana');
  await all((p) => p.until((g) => g.phase === 'bets' && g.round === 3, 'bets 3 opened by the host'));
  // Dana comes back and plays on as the dealer
  await dana.open(`/g/${CODE}`);
  await dana.until((g) => g.phase === 'bets' && g.round === 3, 'Dana is back');
  for (const p of phones) {
    await p.rowOf(p.notMine(0).key).locator('.cap-tap').click();
    await p.rowOf(p.notMine(1).key).locator('.cap-tap').click();
    await p.tapText('Place both');
  }
  await all((p) => p.until((g) => g.phase === 'steal' && g.round === 3, 'steal 3'));
  await dana.page.locator('button.chipset.stealable').first().click();
  await all((p) => p.until((g) => g.phase === 'stolen', 'stolen 3'));
  await dana.tapText('Next', { timeout: 6000 });
  await all((p) => p.until((g) => g.phase === 'flip', 'flip 3'));
  await dana.tapText('Flip the Closed Caption');
  await all((p) => p.until((g) => g.phase === 'reveal' && g.round === 3, 'reveal 3'));
  for (let guard = 0; guard < 10 && dana.g.phase === 'reveal'; guard++) {
    const g = dana.g;
    if ((g.captions[g.step].text || '').includes('<b>')) {
      const okText = await sam.textHas('<b>spoken</b>'), nB = await sam.page.locator('.reveal .big b').count();   // (.pts uses <b> for the numbers)
      assert(okText && nB === 0, `a caption with markup is shown as text on the reveal (text ${okText}, b elements ${nB}: ${(await sam.text('.reveal')).slice(0, 120)})`);
    }
    const last = g.captions.filter((x) => x.revealed).length >= g.captions.length;
    await dana.tapText(last ? 'Scores' : 'Next');
    await all((p) => p.until((gg) => gg.phase !== 'reveal' || gg.step !== g.step, 'reveal advances'));
  }
  await all((p) => p.until((g) => g.phase === 'scores' && g.round === 3, 'scores 3'));
  // Kill the server and start it again on the same port: the phones bring the room back from their sealed copies
  const scoresBefore = JSON.stringify(nick.g.players.map((p) => [p.id, p.score]));
  const sealBefore = await nick.store('cc.seal.' + CODE);
  must(sealBefore && sealBefore.data, 'the phone holds a sealed copy');
  log('restarting the server');
  await stopServer();
  await sleep(2600);
  // S10: a quiet "Reconnecting…" in the strip once the socket has been down for 2 s
  assert(await nick.textHas('Reconnecting', 1500), 'the strip says "Reconnecting…" while the socket is down');
  await shot('scores3_reconnecting', [nick]);
  for (const p of phones) p.last = null;
  await startServer(port);
  await all((p) => p.until((g) => g.phase === 'scores' && g.round === 3, 'restored after the restart', 40000));
  assert(JSON.stringify(nick.g.players.map((p) => [p.id, p.score])) === scoresBefore, 'the restored room has the same seats and scores');
  assert(nick.pid === nick.g.hostId, 'Nick is still the host after the restore');
  const restoredBoot = (await nick.store('cc.seal.' + CODE)).boot;
  assert(restoredBoot !== sealBefore.boot, 'the new server has a new boot id in the sealed copy');
  await settle(300);
  await shot('scores3_restored', phones);
  await dana.tapText('Next round');

  /* ── Round 4: Lee deals; a second frame; the ending ── */
  await all((p) => p.until((g) => g.phase === 'write' && g.round === 4, 'round 4'));
  must(lee.g.dealerId === lee.pid, 'the deal passed to Lee');
  const real4 = realCaptionOf(lee.g.cartoon.id);
  must(!!real4, `cards.json has the real caption of card ${lee.g.cartoon.id}`);
  const texts4 = ['Last call for captions', real4, 'Nobody asked the horse', 'A fourth round, as promised'];
  for (let i = 0; i < 4; i++) await write(phones[i], texts4[i]);
  await all((p) => p.until((g) => g.phase === 'read' && g.round === 4, 'read 4'));
  assert(lee.g.captions.length === 4, `Sam’s copy of the real caption is merged: four captions, not five (${lee.g.captions.length})`);
  assert(sam.g.captions.filter((c) => c.mine).length === 1 && sam.g.captions.every((c) => c.faceDown || c.text !== undefined), 'Sam’s own caption is the merged one (marked mine so he cannot bet on it)');
  await lee.tapText('Open the betting');
  await all((p) => p.until((g) => g.phase === 'bets' && g.round === 4, 'bets 4'));
  for (const p of phones) {
    await p.rowOf(p.notMine(0).key).locator('.cap-tap').click();
    await p.rowOf(p.notMine(1).key).locator('.cap-tap').click();
    await p.tapText('Place both');
  }
  await all((p) => p.until((g) => g.phase === 'steal' && g.round === 4, 'steal 4'));
  await lee.page.locator('button.chipset.stealable').first().click();
  await all((p) => p.until((g) => g.phase === 'stolen', 'stolen 4'));
  await lee.tapText('Next', { timeout: 6000 });
  await all((p) => p.until((g) => g.phase === 'flip', 'flip 4'));
  await lee.tapText('Flip the Closed Caption');
  await all((p) => p.until((g) => g.phase === 'reveal' && g.round === 4, 'reveal 4'));
  let framed4 = false;
  for (let guard = 0; guard < 10 && lee.g.phase === 'reveal'; guard++) {
    const g = lee.g, c = g.captions[g.step];
    if (c.real) {
      await settle(300);
      assert(c.alsoBy === sam.pid, `the real caption carries alsoBy = Sam (${c.alsoBy})`);
      assert(await nick.textHas('Sam wrote it too.'), 'the reveal says "The real caption. Sam wrote it too."');
      const othersOn = (c.chips || []).filter((ch) => (ch.placedBy || ch.ownerId) !== sam.pid).length;
      const samWriter = (c.points || []).filter((p) => p.pid === sam.pid && p.why === 'writer').reduce((a, p) => a + p.pts, 0);
      assert(samWriter === 2 * othersOn, `Sam earns the writer’s +2 per other player’s chip on the merged real caption (${othersOn} chips, +${samWriter})`);
      await shot('reveal_merged', phones);
    }
    if (!c.real && !framed4 && c.authorId !== framedAuthor && c.authorId !== framedAuthor2) {   // a different writer, so everyone has something to vote for
      const others = phones.filter((p) => p.pid !== c.authorId).slice(0, 2);
      for (const p of others) await p.tap('.reveal .bravo');
      await all((p) => p.until((gg) => gg.captions[gg.step] && gg.captions[gg.step].framed, 'framed 4'));
      framed4 = true;
    }
    const last = g.captions.filter((x) => x.revealed).length >= g.captions.length;
    await lee.tapText(last ? 'Scores' : 'Next');
    await all((p) => p.until((gg) => gg.phase !== 'reveal' || gg.step !== g.step, 'reveal advances'));
  }
  await all((p) => p.until((g) => g.phase === 'scores' && g.round === 4, 'scores 4'));
  assert(await lee.has('button:has-text("See the results")'), 'on the last round the dealer’s button reads "See the results" (R10)');
  assert(!(await lee.textHas('deals next', 300)), 'no "deals next" on the last round');
  await shot('scores4', phones);
  await lee.tapText('See the results');

  /* ── The ending ── */
  await all((p) => p.until((g) => g.phase === 'ending' && g.step === 0, 'ending 0'));
  const e = nick.g.ending;
  assert(e.framed.length === 3, `three framed captions tonight (${e.framed.length})`);
  assert(e.standings.length === 4 && e.winnerIds.length >= 1, 'standings and a winner');
  await settle(300);
  await shot('ending_standings', phones);
  // Verdicts: ratings applied once to cc.career on each phone; titles only from rating.js
  const TITLES = new Set(['Candidate', 'Master', 'Senior Master', 'Grandmaster']);
  await nick.tapText('Next');
  await all((p) => p.until((g) => g.phase === 'ending' && g.step === 1, 'ending 1'));
  await settle(300);
  for (const p of phones) {
    const v = p.g.ending.verdicts.find((x) => x.pid === p.pid);
    const career = await p.store('cc.career');
    assert(career && career.rating === v.rating && career.games === 1, `${p.name}: cc.career has the new rating once (${JSON.stringify(career)})`);
    assert(v.title === null || TITLES.has(v.title), `${p.name}: the title is one rating.js produces (${v.title})`);
    assert(v.title === null, `${p.name}: a first game is provisional, no title`);
    const row = await p.page.locator('.verdicts .rating').first().innerText();
    assert(/^[\d,]+\s+[+-−]?\d+$/.test(row.replace(/\s+/g, ' ').trim()), `${p.name}: the verdict row reads "1,234 +18" with no invented title ("${row}")`);
  }
  await shot('ending_verdicts', phones);
  // A reload during the ending does not apply the rating twice
  await lee.reload();
  await lee.until((g) => g.phase === 'ending' && g.step === 1, 'Lee back in the ending');
  const careerAgain = await lee.store('cc.career');
  assert(careerAgain.games === 1, `Lee: a reload does not apply the verdict again (games ${careerAgain.games})`);
  // C13 (REVIEW2_ENG 1): the server goes silent to Lee's socket for 60 s (protocol pings still flow, so the socket reads OPEN);
  // the phone must declare it dead and reseat itself within 70 s
  const mute = await (await fetch(`${base}/__test/mute?pid=${lee.pid}&ms=60000`)).json().catch(() => null);
  must(mute && mute.muted, 'the test hook muted Lee’s socket');
  const tMute = Date.now();
  lee.last = null;
  const wsOpens = [];
  lee.page.on('websocket', () => wsOpens.push(Date.now()));
  log('Lee’s socket muted for 60 s; waiting for the phone to reseat itself');
  await lee.until((g) => g.phase === 'ending', 'Lee reseated after a dead socket', 70000);
  const reseatedAfter = Date.now() - tMute;
  assert(reseatedAfter < 70000 && wsOpens.length >= 1, `Lee reseated on a fresh socket ${Math.round(reseatedAfter / 1000)} s after the mute (${wsOpens.length} new socket)`);
  log('reseated after', Math.round(reseatedAfter / 1000), 's');
  // Framed captions and the Caption of the Night
  await nick.tapText('Next');
  await all((p) => p.until((g) => g.phase === 'ending' && g.step === 2, 'ending 2'));
  await settle(400);
  assert((await sam.page.locator('.vote-list .print img').count()) === 3, 'step 2 shows each framed caption with its cartoon');
  // The vote is open: the host's Next waits, counts are hidden (R7)
  assert(sam.g.ending.voteOpen === true, 'the view says the vote is open');
  assert(await nick.page.locator('button.btn-primary:has-text("Next")').isDisabled(), 'the host’s Next is disabled while the vote is open');
  assert((await sam.page.locator('.vote-list .votes').count()) === 0, 'no vote counts while the vote is open');
  assert(await sam.textHas('to vote.'), 'a waiting line names the vote');
  const printW = await sam.page.locator('.vote-list .print').first().evaluate((el) => el.getBoundingClientRect().width / el.closest('button').getBoundingClientRect().width);
  assert(printW > 0.3 && printW < 0.42, `the small print is about 36% wide (${printW.toFixed(2)})`);
  await shot('ending_framed', phones);
  for (const p of phones) {
    const notOwn = p.page.locator('.vote-list button:not([disabled])').first();
    await notOwn.click();
  }
  await all((p) => p.until((g) => g.ending.voteOpen === false, 'the vote closes once everyone has voted'));
  assert(nick.g.ending.framed.reduce((a, f) => a + (f.votes || 0), 0) === 4, 'four votes are counted once the vote is closed');
  assert((await sam.page.locator('.vote-list .votes').count()) >= 1, 'counts show once the vote is closed');
  assert(!(await nick.page.locator('button.btn-primary:has-text("Next")').isDisabled()), 'the host’s Next is enabled once the vote is closed');
  await settle(300);
  await shot('ending_voted', phones);
  await nick.tapText('Next');
  await all((p) => p.until((g) => g.phase === 'ending' && g.step === 3, 'ending 3'));
  const nw = nick.g.ending.nightWinners || (nick.g.ending.nightWinner ? [nick.g.ending.nightWinner] : []);
  assert(nw.length >= 1, 'a Caption of the Night was chosen');
  assert(await sam.textHas('Caption of the Night'), 'the winner is shown framed on the last screen');
  await settle(300);
  await shot('ending_done', phones);
  // The Gallery holds all three frames on every phone
  for (const p of phones) {
    const gal = await p.store('cc.gallery');
    assert(gal && gal.length === 3, `${p.name}: the Gallery holds three framed captions (${gal && gal.length})`);
  }
  // Lee taps Done: home, out of the room (OWNER_FINDINGS 6)
  await lee.tapText('Done');
  await lee.page.waitForSelector('main.home');
  assert((await lee.store('cc.room')) === null, 'Done clears the room from the phone');
  await nick.until((g) => g.players.filter((p) => !p.gone).length === 3, 'Lee is gone after Done');
  // Play again → the lobby with the same table (minus Lee) and settings
  const rest = phones.filter((p) => p !== lee);
  await nick.tapText('Play again');
  await Promise.all(rest.map((p) => p.until((g) => g.phase === 'lobby', 'lobby again')));
  assert(nick.g.players.length === 3 && nick.g.settings.length === 'once' && nick.g.settings.timer === 60, 'Play again keeps the table and the settings');
  await settle(300);
  await shot('lobby_again', rest);
  // A fresh phone joining the table gets the server's Gallery merged into its own (OWNER_FINDINGS 5)
  const fresh = new Phone('fresh');
  await fresh.open(`/g/${CODE}`);
  await fresh.page.fill('#name', 'Ash');
  await fresh.tapText('Join');
  await fresh.until((g) => g.phase === 'lobby', 'a fresh phone joins');
  await sleep(400);
  const freshGal = await fresh.store('cc.gallery');
  // (the server's store is memory-only here and the server was restarted in round 3: the frames since the restart are what it holds)
  assert(freshGal && freshGal.length >= 1 && freshGal.some((f) => f.author && f.caption), `a fresh phone gets the server's framed captions on hello (${freshGal && freshGal.length})`);
  await fresh.tapText('Leave');
  await fresh.ctx.close();
  await dana.tap('.gallery, a:has-text("Gallery")');
  await dana.page.waitForSelector('.gallery-list');
  await shot('gallery', [dana]);
  // Everyone leaves
  await dana.tap('a:has-text("Back")');
  for (const p of rest) { await p.tapText('Leave'); await p.page.waitForSelector('main.home'); }
  assert((await nick.store('cc.room')) === null, 'leaving clears the room from the phone');
  await shot('home_after', phones);
  }
} catch (err) {
  console.error(err);
  if (!failures.length) fail('exception: ' + err.message);
  await shot('error', phones).catch(() => {});
}

/* ── console errors ── */
for (const p of phones) {
  const bad = p.errors.filter((e) => !(e.down && /WebSocket|net::ERR|Failed to load resource/.test(e.text)));
  if (bad.length) fail(`${p.name}: console errors: ${bad.slice(0, 3).map((e) => e.text.slice(0, 120)).join(' | ')}`);
}

await browser.close().catch(() => {});
await stopServer();
console.log(`\n${shotN} screens in ${path.relative(root, out)}/`);
if (failures.length) { console.log(`\n${failures.length} failure(s):`); for (const f of failures) console.log('  - ' + f); process.exit(1); }
console.log('All green.');
