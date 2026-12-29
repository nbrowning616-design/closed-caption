// qa/e2e.mjs — four phones play a whole game against the real server, with screenshots and checks at every screen.
// Usage: node qa/e2e.mjs [WxH] [--players 8]      (default 390x844; the brief's sizes: 360x640 375x667 390x844 430x932)
//   --players 8: eight phones play one full round and the points (C3: nine captions on every list, no hidden rows),
//   then leave. Default: the four-phone game below.
// Not run in a browser since the Dec 29 changes (the rebuilt reveal, one framed winner a night, the plain steal, the
// picked/placed wording): written to the new fields and strings and checked with `node --check` only.
//
// What it plays (BRIEF §2, PROTOCOL.md): Nick hosts; Sam, Dana and Lee join by the /g/<CODE> link; Once around, 1 min.
// Round 1 (Nick deals, a card with layer data: the print stays still): typo prompt, a >100-character caption refused, a copy refused, bets with a
//   Double Down, a chip held back, a try at one's own caption, +20 s, the drop, the forced steal, then the reveal:
//   the Closed Caption full screen (red, then green), late chips (one placed, one pass), the closed board, the real caption
//   full screen, who wrote what with the ones that beat it, the points.
// Round 2 (Sam deals, a plain card): the table skips the cartoon; Lee reloads mid-round; Dana closes her page during the
//   betting and comes back 5 s later with no code in the address. The table bets so that one chosen fake beats the real one.
// Round 3 (Dana deals): the dealer's page is closed; the host moves on without her; she returns; everyone finds the real one, so
//   nothing beats it; the server is killed and
//   started again at the scores and the phones restore the room from their sealed copies.
// Round 4 (Lee deals): another writer's fake beats the real one. The ending: standings, verdicts (ratings applied once), the
//   vote between the best two or three, the one that is framed, Play again → the lobby with the same table, then everyone leaves.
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

const LIVING_CARD = 143, PLAIN_CARD = 120;          // a card with layer data in the view (unused since Dec 26), and one without (113 is detail 1 since Dec 26: out of every deck)
const CARDS = JSON.parse(fs.readFileSync(path.join(root, 'cards.json'), 'utf8'));
const realCaptionOf = (id) => { const c = (Array.isArray(CARDS) ? CARDS : CARDS.cards || []).find((x) => x.id === id); return c && (c.correct || c.real || c.caption); };
const DEALER_AWAY_MS = 8000;                          // shortened for the test (default 120 s)
const PLAY = new Set(['write', 'read', 'bets', 'drop', 'steal', 'stolen', 'flip', 'late', 'closed', 'real', 'votes', 'scores']);
const COLORS = ['#7A1E1E', '#1F3A5F', '#3F5A36', '#9A6B1E', '#5A2E5A', '#3B4A54', '#A24A1F', '#1F5F5A'];
// The reveal's three colors (style.css :root)
const RED = '#B3201B', GREEN = '#1B6B38', GOLD = '#F0C24B', NIGHT = '#141414';
const rgb = (hex) => `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;

// The print is still: neither the figure nor its image carries a transform (owner's ruling, Dec 26)
const stillAt = async (phone, id, at) => {
  const wait = at - Date.now(); if (wait > 0) await sleep(wait);
  return phone.page.evaluate((cid) => {
    const pr = document.querySelector(`.print[data-cartoon="${cid}"]`); if (!pr) return { ok: false, missing: true };
    const layers = [...pr.querySelectorAll('.layer')];
    const tf = [pr, pr.querySelector('.stage'), ...layers].map((e) => getComputedStyle(e).transform);
    const st = getComputedStyle(pr.querySelector('.stage'));
    return { ok: tf.every((t) => t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)'), tf, layers: layers.length,
      mask: (st.maskImage || st.webkitMaskImage || 'none') === 'none' ? '' : st.maskImage, running: pr.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length };
  }, id);
};
const stillPrint = async (phone, id) => (await stillAt(phone, id, 0)).ok;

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
    env: { ...process.env, PORT: String(port), RESTORE_KEY: 'test', BUILD: 'e2e', RENDER_GIT_COMMIT: '',   // one build throughout: a restart is not an update, so no page reloads itself
      TEST_HOOKS: '1', DEALER_AWAY_MS: String(DEALER_AWAY_MS), FORCE_CARD_IDS: `${LIVING_CARD},${PLAIN_CARD}`, STATS_FILE: path.join(out, 'stats.json') },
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
  constructor(name) { this.name = name; this.ctx = null; this.page = null; this.last = null; this.states = []; this.errors = []; this.pid = null; this.msgs = []; this.sent = []; this.living = []; }
  async open(url) {
    if (!this.ctx) this.ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
    this.page = await this.ctx.newPage();
    this.wire(this.page);
    await this.page.goto(base + url);
    return this.page;
  }
  wire(page) {
    page.on('request', (r) => { if (/\/living\//.test(r.url())) this.living.push(r.url()); });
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
    const tight = Number((document.querySelector('.screen.play') || { dataset: {} }).dataset.tight) || 0;   // from the third step the dealer's steal chips are 34 px high
    const small = els.filter((x) => (x.full.height < (tight >= 3 && x.e.classList.contains('chip-tap') ? 34 : 44) || x.full.width < 44) && !x.e.classList.contains('cap-tap') && !x.e.classList.contains('chipset'))
      .map((x) => `${x.e.tagName.toLowerCase()}.${x.e.className.split(' ')[0]} ${Math.round(x.full.width)}×${Math.round(x.full.height)}`);
    const off = play ? els.filter((x) => x.r.bottom > window.innerHeight + 1 || x.r.top < -1).map((x) => x.e.className.split(' ')[0]) : [];
    if (play) for (const el of document.querySelectorAll('.action > *, .strip')) {
      const b = el.getBoundingClientRect();
      if (b.height > 0 && b.bottom > window.innerHeight + 1 && getComputedStyle(el).overflowY !== 'auto') off.push('cut:' + (el.className.split(' ')[0] || el.tagName.toLowerCase()));
    }
    // Lists (C3): a caption row is shown whole or the list ends in an honest "n more below"; the votes and the points the same
    const lists = [];
    if (play) {
      for (const ul of document.querySelectorAll('.caps, .votes-list, .points-list')) {
        const box = ul.getBoundingClientRect(); const cue = ul.querySelector('.more-cue'); const cueH = cue ? cue.offsetHeight : 0;
        const rows = [...ul.children].filter((li) => li !== cue);
        const hidden = rows.filter((li) => (li.querySelector('.cap-body, .by, .name') || li).getBoundingClientRect().bottom > box.bottom - cueH + 1).length;
        const cueText = cue ? cue.textContent.trim() : '';
        if (hidden && !/^\d+ more below$/.test(cueText)) lists.push(`${ul.className.split(' ')[0]}: ${hidden} rows cut with no cue`);
        if (!hidden && cueText) lists.push(`a cue with nothing hidden ("${cueText}")`);
        const pr = document.querySelector('.figure .print');
        if (hidden && pr && pr.offsetHeight > 0 && pr.getBoundingClientRect().height < 200) lists.push('the list scrolls beside a stamp-sized print');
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
// B6: the dealer stages a chip (a tap on the chip), then takes it with the button under the list
async function steal(p, target) {
  const chip = target || p.page.locator('.chipset.stealable .chip-tap').first();
  await chip.click();
  await p.page.locator('.chipset.stealable .chip-tap.staged').waitFor({ timeout: 3000 });
  await p.page.locator('button.btn-primary:has-text("chip")').click();
}
/* ── the reveal (Dec 29): each step checked on every phone, then the dealer's tap ── */
const cap1 = (p) => p.name[0].toUpperCase() + p.name.slice(1);
const nameOfPid = (pid) => { const p = phones[0].g.players.find((x) => x.id === pid); return p ? p.displayName || p.name : '?'; };   // a player who left still wrote a caption
const listNames = (a) => (a.length < 2 ? a.join('') : a.length === 2 ? `${a[0]} and ${a[1]}` : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
// Each phone marks its own caption, so before the reveal the table together knows who wrote what: the one nobody claims is the real one
const writerOf = (key) => phones.find((p) => p.captions().some((c) => c.key === key && c.mine)) || null;
const unclaimed = () => { const c = phones[0].captions().find((x) => !writerOf(x.key)); must(!!c, 'one caption is nobody’s: the real one'); return c.key; };
const placersOf = (c) => [...new Set((c.chips || []).map((ch) => ch.placedBy))];
// The color of a full screen. The Closed Caption's red is ::before; its green is ::after, which comes down over it like a blind
const screenBg = (p) => p.page.evaluate(() => {
  const el = document.querySelector('.screen.takeover'); if (!el) return null;
  const blind = getComputedStyle(el, '::after');
  const down = el.classList.contains('cc') && (blind.transform === 'none' || blind.transform === 'matrix(1, 0, 0, 1, 0, 0)');
  return down ? blind.backgroundColor : getComputedStyle(el, '::before').backgroundColor;
});
const dealerBtn = (p, label) => p.page.locator(`.action button.btn-primary:has-text("${label}")`);
// The dealer's button is in its place but hidden until the view's `nextAt`, then opens by itself
async function held(p, label, ms, what) {
  const g = p.g;
  assert(g.nextAt && Math.abs(g.nextAt - g.phaseAt - ms) <= 5, `${what}: the view holds the dealer ${ms} ms (${g.nextAt - g.phaseAt})`);
  if (Date.now() < g.nextAt - 700) assert(!(await dealerBtn(p, label).isVisible()), `${what}: "${label}" is not there yet`);
  await sleep(Math.max(0, g.nextAt - Date.now() + 500));
  assert((await dealerBtn(p, label).isVisible()) && !(await dealerBtn(p, label).isDisabled()), `${what}: "${label}" opens after the hold`);
}
async function waitsFor(dealer, line, what) {
  for (const p of phones) if (p !== dealer) assert((await p.text('.action > .line')).trim() === line, `${p.name}: ${what} reads "${line}" ("${(await p.text('.action > .line')).trim()}")`);
}
// Stolen → the Closed Caption, full screen: red, then green with its text; the dealer moves on after 5 s. Ends at `late` or `closed`.
async function turnOver(dealer, label, shotName) {
  await dealer.tapText('Flip the Closed Caption', { timeout: 8000 });
  await all((p) => p.until((g) => g.phase === 'flip' && g.flipped, `${label}: the Closed Caption turns over`));
  await Promise.all(phones.map((p) => p.page.waitForSelector('main.takeover.cc', { timeout: 3000 })));
  const g = dealer.g, cc = g.captions[0];
  assert(cc.faceDown && !!cc.text, `${label}: the Closed Caption heads the list and its text is there`);
  assert(g.captions.every((c) => c.authorId === null && c.real === null), `${label}: nothing says yet whether it is the real one`);
  const first = await screenBg(phones[1]);
  if (Date.now() - g.phaseAt < 1300) assert(first === rgb(RED), `${label}: it is red first (${first})`);
  if (shotName && Date.now() - g.phaseAt < 1000) await shot(`${shotName}_red`, [phones[1]]);
  await sleep(Math.max(0, g.phaseAt + 3600 - Date.now()));
  for (const p of phones) {
    const v = await p.page.evaluate(() => { const t = document.querySelector('.take-text'), n = document.querySelector('.take-note'); return { label: document.querySelector('.take-label').textContent, text: t.textContent, op: getComputedStyle(t).opacity, fs: parseFloat(getComputedStyle(t).fontSize), note: n.textContent, list: !!document.querySelector('.caps'), print: !!(document.querySelector('.figure .print') || {}).offsetHeight }; });
    assert((await screenBg(p)) === rgb(GREEN), `${p.name}: ${label} the screen has turned green`);
    assert(v.label === 'The Closed Caption' && v.text === cc.text && v.op === '1' && v.fs >= 27 && v.note === 'It may be real. It may be a fake.' && !v.list && !v.print, `${p.name}: ${label} the Closed Caption has the whole screen (${JSON.stringify({ ...v, text: v.text === cc.text })})`);
  }
  const more = g.players.some((p) => !p.gone && !p.sittingOut && p.chipsLeft > 0);
  await waitsFor(dealer, more ? `${cap1(dealer)} starts the last bets.` : `${cap1(dealer)} goes back to the captions.`, `${label}: the turned Closed Caption`);
  if (shotName) await shot(shotName, phones);
  const btn = more ? 'Start the last bets' : 'Back to the captions';
  await held(dealer, btn, 5000, `${label}: the turned Closed Caption`);
  await dealer.tapText(btn);
  await all((p) => p.until((x) => x.phase === (more ? 'late' : 'closed'), `${label}: ${more ? 'the last bets' : 'back to the captions'}`));
}
// Betting closed → the real caption → the votes → the points. Returns the fakes that beat the real one. `opts.shot`: a suffix for the screens.
async function reveal(dealer, label, opts = {}) {
  const tag = opts.shot || '';
  // The whole board, the Closed Caption a green block at its head
  await all((p) => p.until((g) => g.phase === 'closed', `${label}: betting closed`, 30000));
  await settle(350);
  for (const p of phones) {
    assert((await instruction(p)).trim() === 'Betting is closed. Which one is real?', `${p.name}: ${label} the strip says the betting is closed ("${(await instruction(p)).trim()}")`);
    const row = await p.page.locator('.caps > li').first().evaluate((li) => ({ turned: li.classList.contains('facedown') && li.classList.contains('turned'), bg: getComputedStyle(li).backgroundColor }));
    assert(row.turned && row.bg === rgb(GREEN), `${p.name}: ${label} the Closed Caption heads the board, green (${JSON.stringify(row)})`);
    assert(p.g.captions.every((c) => c.authorId === null && c.real === null && c.votes.length === 0), `${p.name}: ${label} the view gives nothing away before the real one`);
  }
  await waitsFor(dealer, `${cap1(dealer)} reveals the real caption.`, `${label}: the closed board`);
  if (tag) await shot('closed' + tag, phones);
  const scoreWas = JSON.stringify(dealer.g.players.map((p) => p.score));
  await sleep(300);
  await dealer.tapText('Reveal the real caption');

  // The real caption, alone: black and gold, under its cartoon
  await all((p) => p.until((g) => g.phase === 'real', `${label}: the real caption`));
  await Promise.all(phones.map((p) => p.page.waitForSelector('main.takeover.real', { timeout: 3000 })));
  const g = dealer.g, real = g.captions.find((c) => c.real);
  must(!!real && real.authorId === 'real', `${label}: the view names the real caption`);
  assert(g.captions.every((c) => c === real || (c.authorId === null && c.real === null && c.votes.length === 0 && c.points.length === 0)), `${label}: the fakes stay sealed at the real caption`);
  assert(JSON.stringify(g.players.map((p) => p.score)) === scoreWas, `${label}: no score moves at the real caption`);
  if (tag && Date.now() - g.phaseAt < 1000) await shot('real_wait' + tag, [phones[1]]);
  await sleep(Math.max(0, g.phaseAt + 2900 - Date.now()));
  const finders = placersOf(real);
  assert(JSON.stringify(finders.slice().sort()) === JSON.stringify(real.votes.slice().sort()), `${label}: the real caption's votes are the people who placed a chip on it (${finders.length} / ${real.votes.length})`);
  for (const p of phones) {
    const v = await p.page.evaluate(() => { const q = (x) => document.querySelector(x); const t = q('.take-text'), l = q('.take-label'), pr = q('.figure .print'); return { fit: q('.screen').dataset.fit, label: l.textContent, lcol: getComputedStyle(l).color, text: t.textContent, op: getComputedStyle(q('.real-show')).opacity, fs: parseFloat(getComputedStyle(t).fontSize), note: q('.take-note').textContent, tag: q('.cc-tag') ? q('.cc-tag').textContent : '', print: pr ? pr.offsetHeight : 0, frame: pr ? getComputedStyle(pr).borderTopColor : '', list: !!q('.caps') }; });
    assert((await screenBg(p)) === rgb(NIGHT) && v.lcol === rgb(GOLD) && v.frame === rgb(GOLD), `${p.name}: ${label} the real caption is in black and gold (${v.lcol}, ${v.frame})`);
    assert(v.label === 'The real caption' && v.text === real.text && v.op === '1' && v.fs >= 21 && /^[0-5]$/.test(v.fit) && v.print >= 140 && !v.list, `${p.name}: ${label} the real caption is alone under its cartoon (${JSON.stringify({ ...v, text: v.text === real.text })})`);
    const names = real.votes.includes(p.pid) ? ['You', ...real.votes.filter((x) => x !== p.pid).map(nameOfPid)] : real.votes.map(nameOfPid);
    assert(v.note.startsWith(names.length ? `${listNames(names)} picked it.` : 'Nobody picked it.'), `${p.name}: ${label} who picked it ("${v.note}")`);
    const stolen = real.chips.find((ch) => ch.stolen);
    if (stolen) assert(/ stole (your|\w+’s) chip, and its points\.$/.test(v.note), `${p.name}: ${label} the stolen chip on it is named ("${v.note}")`);
    assert(v.tag === (real.faceDown ? 'It was the Closed Caption' : ''), `${p.name}: ${label} it says it was the Closed Caption exactly when it was ("${v.tag}")`);
  }
  if (opts.atReal) await opts.atReal(real);
  await waitsFor(dealer, `${cap1(dealer)} shows who wrote what.`, `${label}: the real caption`);
  if (tag) await shot('real' + tag, phones);
  await held(dealer, 'See who wrote what', 6000, `${label}: the real caption`);
  await dealer.tapText('See who wrote what');

  // Who wrote what: most votes first; `beat` is "more votes than the real one", nothing else, and nothing is framed yet
  await all((p) => p.until((x) => x.phase === 'votes', `${label}: the votes`));
  await settle(400);
  const caps = dealer.g.captions, realC = caps.find((c) => c.real);
  for (const c of caps) {
    assert(c.revealed && c.authorId && JSON.stringify(c.votes.slice().sort()) === JSON.stringify(placersOf(c).sort()), `${label}: every caption is revealed, its votes the people who placed on it`);
    assert(c.beat === (!c.real && c.votes.length > realC.votes.length), `${label}: beat iff more votes than the real one (${c.votes.length} to ${realC.votes.length}, beat ${c.beat})`);
  }
  const beat = caps.filter((c) => c.beat);
  for (const p of phones) {
    const rows = await p.page.locator('.votes-list > li:not(.more-cue)').evaluateAll((ls) => ls.map((li) => ({ n: Number(li.querySelector('.n b').textContent), text: li.querySelector('.cap-text').textContent, real: li.classList.contains('real'), beat: li.classList.contains('beat') && (li.querySelector('.tag.beat') || {}).textContent === 'Beat the real one', gold: !!li.querySelector('.tag.gold'), green: !!li.querySelector('.tag.green'), by: (li.querySelector('.by b') || {}).textContent || '', bg: getComputedStyle(li).backgroundColor, markup: li.querySelectorAll('.cap-text *').length })));
    assert(rows.length === caps.length && rows.every((x, i) => i === 0 || rows[i - 1].n >= x.n), `${p.name}: ${label} every caption is listed, most votes first (${rows.map((x) => x.n).join(' ')})`);
    for (const x of rows) {
      const c = caps.find((y) => y.text === x.text);
      assert(!!c && x.n === c.votes.length && x.real === !!c.real && x.gold === !!c.real && x.beat === !!c.beat && x.green === c.faceDown && x.markup === 0, `${p.name}: ${label} a row says what the view says (${JSON.stringify({ ...x, text: undefined })})`);
      if (c) assert(x.by === (c.real ? '' : c.authorId === p.pid ? 'You wrote it' : `${nameOfPid(c.authorId)} wrote it`), `${p.name}: ${label} the writer is named ("${x.by}")`);
      if (x.real) assert(x.bg === rgb(NIGHT), `${p.name}: ${label} the real row is black (${x.bg})`);
    }
    const head = (await p.text('.step-head .headline')).trim();
    const authors = [...new Set(beat.map((c) => c.authorId))];
    assert(beat.length ? / beat the real caption\.$/.test(head) && authors.every((a) => (a === p.pid ? /\byou(r fake)?\b/i.test(head) : head.includes(nameOfPid(a)))) : head === 'No fake beat the real caption.', `${p.name}: ${label} the headline names who beat it ("${head}")`);
    const fit6 = (await p.page.locator('main.screen').getAttribute('data-fit')) === '6';   // the tightest step drops the line under it
    const sub = (await p.page.locator('.step-head .sub').textContent()).trim();
    assert(fit6 || sub === (beat.length ? 'More votes than the real one. The best three come back at the end.' : 'A fake needs more votes than the real one.'), `${p.name}: ${label} the line under it ("${sub}")`);
    assert(/^[0-6]$/.test(await p.page.locator('main.screen').getAttribute('data-fit')) && !(await p.page.locator('.figure .print').count()), `${p.name}: ${label} the votes have the screen to themselves`);
  }
  await waitsFor(dealer, `${cap1(dealer)} shows the points.`, `${label}: the votes`);
  if (tag) await shot('votes' + tag, phones);
  await sleep(300);
  await dealer.tapText('See the points');

  // The points: who got the most, big; then everyone's
  await all((p) => p.until((x) => x.phase === 'scores', `${label}: the points`));
  await settle(400);
  const seated = dealer.g.players.filter((p) => !p.gone && !p.sittingOut), rs = dealer.g.roundScores;
  const best = Math.max(...seated.map((p) => rs[p.id] || 0));
  const paid = {}; for (const c of caps) for (const x of c.points) paid[x.pid] = (paid[x.pid] || 0) + x.pts;
  assert(seated.every((p) => (rs[p.id] || 0) === (paid[p.id] || 0)), `${label}: the round's points are the captions' points (${JSON.stringify(rs)} / ${JSON.stringify(paid)})`);
  for (const p of phones) {
    const v = await p.page.evaluate(() => ({ name: document.querySelector('.hero .hero-name').textContent, pts: (document.querySelector('.hero .hero-pts') || {}).textContent || '', fs: parseFloat(getComputedStyle(document.querySelector('.hero .hero-name')).fontSize), rows: [...document.querySelectorAll('.points-list > li:not(.th):not(.more-cue)')].map((li) => Number(li.querySelector('.round').textContent.replace('+', ''))), print: document.querySelectorAll('.figure .print').length, fit: document.querySelector('main.screen').dataset.fit }));
    const top = seated.filter((x) => (rs[x.id] || 0) === best).map((x) => (x.id === p.pid ? 'You' : nameOfPid(x.id)));
    assert(best > 0 ? top.every((n) => v.name.includes(n)) && v.pts.startsWith(`+${best}`) : v.name === 'Nobody scored', `${p.name}: ${label} the round's winner leads the screen ("${v.name}" ${v.pts})`);
    assert(v.rows.length === seated.length && v.rows.every((n, i) => i === 0 || v.rows[i - 1] >= n) && v.fs >= 28 && !v.print && /^[0-5]$/.test(v.fit), `${p.name}: ${label} everyone is on the points, most this round first (${JSON.stringify(v)})`);
  }
  if (tag) await shot('scores' + tag, phones);
  return beat;
}
// Both chips on one caption: one vote. A round is decided by who doubles down on what (rounds 2 to 4)
const doubleDown = async (p, key) => {
  for (let i = 0; i < 2; i++) { const t = p.rowOf(key).locator('.cap-tap'); await t.scrollIntoViewIfNeeded(); await t.click(); await sleep(60); }
  await p.tapText('Place two chips');
};
// Leave (Dec 26): the control at the top-left asks "Leave the table? Leave · Stay"; the second Leave goes
async function leave(p) {
  await p.tap('button.leave');
  await p.page.locator('.leave-confirm').waitFor({ timeout: 3000 });
  await p.page.locator('.leave-confirm button.leave-go').click();
}
const instruction = (p) => p.text('.strip .instruct');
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
    await p.page.waitForSelector('#name');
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
  const texts = ['He said the proof would be short', 'The trophy is for the equation', 'Please hold your applause', 'Nobody told him the Nobel was a banquet',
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
    if (p === phones[7]) {
      // Theo leaves mid-bets by the Leave control (Dec 26): he lands Home, the table plays on without him
      await leave(p);
      await p.page.waitForSelector('main.home', { timeout: 5000 });
      assert((await p.store('cc.room')) === null, 'Theo: Leave clears the room from the phone');
      await host.until((g) => g.players.find((x) => x.id === p.pid).gone, 'Theo is gone from the table');
      continue;
    }
    await p.page.locator(`button.btn-primary:has-text("${hasBoth ? 'Place two chips' : 'Place one chip'}")`).click();
    await p.until((g) => g.myBet.placed || g.phase !== 'bets', `${p.name} placed`);
  }
  phones = phones.slice(0, 7);   // Theo is home
  await all((p) => p.until((g) => g.phase === 'drop' || g.phase === 'steal', 'drop'));
  await sleep(300);
  await shot('drop8', phones);
  await all((p) => p.until((g) => g.phase === 'steal', 'steal'));
  await settle(300);
  await shot('steal8', phones);
  // The dealer takes the first stealable chip; the stolen chip changes color where it sits (C2)
  const target = await host.page.locator('.chipset.stealable .chip-tap').first();
  const targetRow = await target.evaluate((el) => [...el.closest('.caps').children].indexOf(el.closest('li')));
  const before = await host.page.locator('.caps > li').nth(targetRow).locator('.chip').evaluateAll((cs) => cs.map((c) => getComputedStyle(c).backgroundColor));
  await steal(host, target);
  await all((p) => p.until((g) => g.phase === 'stolen', 'stolen'));
  await settle(400);
  // C3: the card holds until the flip; the recolored chip is on the list that comes back for the last bets
  assert(await phones[4].has('.steal-card') && !(await phones[4].has('.caps')), 'the steal card holds on the table’s phones until the flip');
  await shot('stolen8', phones);
  await turnOver(host, 'eight players', 'turned8');
  await settle(400);
  const after = await host.page.locator('.caps > li').nth(targetRow).locator('.chip').evaluateAll((cs) => cs.map((c) => getComputedStyle(c).backgroundColor));
  assert(after.length === before.length, `the stolen chip stays in its row (${before.length} chips before, ${after.length} after)`);
  const changed = after.map((c, i) => c !== before[i]).filter(Boolean).length;
  assert(changed === 1 && after.includes(rgb(COLORS[0])), `exactly one chip changed color, to the dealer’s, where it sat (${JSON.stringify({ before, after })})`);
  await shot('late8', phones);
  // Lee holds one chip, and passes
  assert((await instruction(phones[3])).trim() === 'Last chip. 1 point if it’s on the real one.', 'one chip in hand: the strip reads "Last chip. 1 point if it’s on the real one." (C13 a)');
  await phones[3].tapText('Pass');
  await reveal(host, 'eight players', { shot: '8' });
  assert((await host.page.locator('.points-list > li:not(.th):not(.more-cue)').count()) === 7, 'seven on the points (Theo left)');
  // Everyone leaves
  for (const p of phones) { await leave(p).catch(() => {}); }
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
    // B12(b): the link arrival is greeted as "Nick’s table.", the code as static text, the name field focused
    assert((await p.text('#code')).trim() === CODE, `${p.name}: /g/${CODE} opens Join with the code shown`);
    assert(await p.page.locator('header .wordmark').innerText() === 'Nick’s table.', `${p.name}: /g/ link lands on "Nick’s table." (${await p.page.locator('header .wordmark').innerText()})`);
    assert(await p.page.waitForFunction(() => document.activeElement && document.activeElement.id === 'name', null, { timeout: 1500 }).then(() => true, () => false), `${p.name}: the name field is focused`);   // the focus lands 50 ms after the paint
    assert(await p.textHas('Your first name is all it needs.'), `${p.name}: the greeted Join carries its note`);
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
  assert(!(await nick.has('.invite .link')), 'C27: no printed URL under the host’s QR');
  // B15(b): the guest lobby has no QR, URL or Copy link — one Invite control; B11 / B14: the dealer line and the server's estimate
  assert(!(await sam.has('.invite .qr')) && !(await sam.has('.invite .link')) && (await sam.has('button:has-text("Invite")')), 'B15: a guest lobby shows one Invite control and no QR or link');
  // C24(b): the guest's header has How to play · Gallery; the demo returns to the lobby. C26: the settings are one muted line.
  assert((await sam.has('header .head-links a:has-text("How to play")')) && (await sam.has('header .head-links a:has-text("Gallery")')), 'C24(b): the guest lobby header reads How to play · Gallery');
  assert(!(await nick.has('header .head-links a:has-text("How to play")')), 'the host’s header keeps Gallery alone');
  assert((await sam.has('.settings-line')) && !(await sam.has('.seg')) && /min · .+ around · .+ · About \d+ minutes\./.test(await sam.text('.settings-line')), `C26: a guest sees the settings as one line ("${(await sam.text('.settings-line')).trim()}")`);
  await sam.tap('header .head-links a:has-text("How to play")');
  await sam.page.waitForSelector('main.howto', { timeout: 5000 });
  assert(await sam.has('main.howto'), 'C24: How to play opens from the lobby');
  await sleep(1200);
  assert(await sam.has('main.howto'), 'C24: a state message while the room is in the lobby does not pull the phone out of the demo');
  await sam.tap('main.howto .howto-foot button:has-text("Back")').catch(() => {});   // disabled on step 1: the left third goes back from step 2; use the route instead
  await sam.page.evaluate(() => { location.hash = '#/'; });
  await sam.page.waitForSelector('main.lobby', { timeout: 5000 });
  assert(await sam.has('main.lobby'), 'C24: the way out of the demo is the lobby');
  assert((await nick.has('button:has-text("Copy link")')) || (await nick.has('button:has-text("Send the link")')), 'B15: the host has Send the link / Copy link');
  assert(await nick.textHas('Nick deals first.'), 'B11: the lobby says who deals first');
  assert(typeof nick.g.estimateMin === 'number' && (await nick.text('.seg-note')).includes(`About ${nick.g.estimateMin} minutes.`), `B14: the lobby shows the server’s estimate (${nick.g.estimateMin})`);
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
  assert((await lee.text('.settings-line')).includes('1 min') && (await lee.text('.settings-line')).includes('Once around'), 'C26: the guest’s settings line follows the host live');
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
  await leave(max);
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
  await leave(sam2);
  await nick.until((g) => g.players.length === 4, 'the second Sam left');
  await sam2.ctx.close();

  /* ── Round 1: Nick deals; the still cartoon ── */
  await nick.tapText('Start');
  const t0 = Date.now();
  await nick.until((g) => g.phase === 'write', 'write');
  must(nick.g.cartoon && nick.g.cartoon.id === LIVING_CARD, `round 1 deals the forced living card (got ${nick.g.cartoon && nick.g.cartoon.id})`);
  must(!!nick.g.cartoon.living, 'the view may still carry layer data for the card (harmless; the client ignores it)');
  await nick.page.waitForSelector('.print[data-cartoon]');
  const tPrint = Date.now();
  // The cartoon is still (owner, Dec 26): no transform on the print or the image at 1 s and 8 s after the deal, nothing
  // running but the 240 ms fade-in, and nothing asked of /living/ (the layered planes are gone from the client)
  const s1 = await stillAt(nick, LIVING_CARD, tPrint + 1000), s8 = await stillAt(nick, LIVING_CARD, tPrint + 8000);
  assert(s1.ok, `1 s after the deal the print has no transform (${JSON.stringify(s1)})`);
  assert(s8.ok && s8.running === 0, `8 s after the deal the print has no transform and nothing runs (${JSON.stringify(s8)})`);
  assert(s1.layers === 1 && !s1.mask, `one plain image, no mask (${s1.layers} layers, mask ${s1.mask})`);
  assert(phones.every((p) => p.living.length === 0), `no phone requested /living/* (${phones.flatMap((p) => p.living).join(' ')})`);
  await nick.page.screenshot({ path: path.join(out, 'still_8s_nick.png'), clip: await nick.page.locator('.figure').boundingBox() });
  log('still-cartoon checks taken', Math.round(tPrint - t0), 'ms after Start');
  // Captions: Sam first (a re-render arrives on Nick's phone while the still holds)
  await sam.page.fill('#caption', 'The dog has the better side of the bed');
  await sam.tapText('Send');
  await nick.until((g) => g.players.find((p) => p.name === 'Sam').wrote, 'Sam wrote');
  await sleep(300);
  assert(await stillPrint(nick, LIVING_CARD), 'a re-render keeps the print still');

  await shot('write', phones);
  {
    const clock = (await nick.text('.strip .clock')).trim();
    assert(/^\d:\d\d$/.test(clock), `B25: the writing clock reads m:ss ("${clock}")`);
    assert((await nick.page.getAttribute('#caption', 'placeholder')) === 'Write a fake caption.', 'C21: the field asks for a fake');
    // C22: first game, first round — every phone here is new (no cc.career) and the view says so
    assert(nick.g.firstGame === true && (await nick.textHas('Make it sound like the real one. The table bets on it.')), 'C22: the first-game line under Send');
    // C23: Sam has sent — his caption leads, 20 px ink, then the waiting line
    const sent = await sam.page.evaluate(() => { const c = document.querySelector('.sent-caption.lead'), l = document.querySelector('.action .line'); if (!c || !l) return null; return { fs: parseFloat(getComputedStyle(c).fontSize), color: getComputedStyle(c).color, order: c.getBoundingClientRect().top < l.getBoundingClientRect().top, line: l.textContent }; });
    assert(sent && sent.fs >= 20 && sent.color === 'rgb(20, 20, 20)' && sent.order && /^Sent\. Waiting for /.test(sent.line), `C23: the caption leads after Send (${JSON.stringify(sent)})`);
  }
  // Nick: a typo → "Fix the spelling?" → Fix it (B24: the caption stays in view, the word underlined)
  await nick.page.fill('#caption', 'He said teh proof would be short');
  await nick.tapText('Send');
  must(await nick.textHas('Fix the spelling?'), 'Nick sees "Fix the spelling?"');
  assert((await nick.text('.sent-caption.asking')).includes('teh') && (await nick.page.locator('.sent-caption .typo').count()) === 1, 'B24: the caption is shown with the doubted word marked');
  await shot('write_typo', [nick]);
  await nick.tapText('Fix it');
  await nick.until((g) => g.players.find((p) => p.name === 'Nick').wrote, 'Nick wrote');
  assert((await nick.text('.sent-caption')).trim() === 'He said the proof would be short.', `D9: the sent line shows the polished text ("${(await nick.text('.sent-caption')).trim()}")`);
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
  await lee.page.fill('#caption', 'Bedtime is a negotiation, not an order, and tonight the monster is losing');   // two lines at every size (S3)
  await lee.tapText('Send');
  await all((p) => p.until((g) => g.phase === 'read', 'read'));

  /* ── Read ── */
  const caps = nick.g.captions;
  const faceUp = caps.filter((c) => !c.faceDown);
  assert(faceUp.map((c) => c.letter).join('') === 'ABCDEFGH'.slice(0, faceUp.length), `letters run A, B, C… across the face-up captions (${caps.map((c) => c.letter).join(',')})`);
  assert(caps.filter((c) => c.faceDown).length === 1 && caps.find((c) => c.faceDown).letter === null && caps.find((c) => c.faceDown).text === null, 'one face-down slot, no letter, no text');
  assert(caps.every((c) => c.authorId === null && c.real === null && c.chips.length === 0), 'read: no authors, no reals, no chips in the view');
  const shownLetters = await sam.page.locator('.caps .cap-letter').allInnerTexts();
  assert(caps[0].faceDown, 'the Closed Caption heads the list');
  for (const p of phones) {
    const fd = await p.page.locator('.caps > li').first().evaluate((li) => ({ hidden: li.classList.contains('facedown') && li.classList.contains('hidden'), bg: getComputedStyle(li).backgroundColor, text: li.textContent }));
    assert(fd.hidden && fd.bg === rgb(RED) && /The Closed Caption/.test(fd.text) && /Hidden for now/.test(fd.text), `${p.name}: it is a red block, "Hidden for now" (${JSON.stringify(fd)})`);
  }
  assert(shownLetters.filter(Boolean).join('') === faceUp.map((c) => c.letter).join(''), `the list shows the letters continuously (${shownLetters.join('|')})`);
  assert(await sam.textHas('Nick reads them aloud.'), 'C12: Sam sees "Nick reads them aloud."');
  await settle();
  await shot('read', phones);

  /* ── Bets ── */
  await nick.tapText('Open the betting');
  await all((p) => p.until((g) => g.phase === 'bets', 'bets'));
  await settle(300);
  await shot('bets', phones);
  // Dec 26 (owner): the strip's instruction is the state of the bet, big and in ink; the caption type is ≥ 20 px (≥ 18 in the
  // dense metric on a short phone); the Place button says what it places
  for (const p of phones) assert((await instruction(p)).trim() === 'Which one is real? Place 1 or 2 chips.', `${p.name}: the strip reads "Which one is real? Place 1 or 2 chips." (C12) ("${(await instruction(p)).trim()}")`);
  assert(!(await sam.textHas('Nick deals', 200)), 'C15: no "Nick deals" on the bets');
  {
    // C16: the face-down row of the phone whose caption it is reads THE CLOSED CAPTION · YOURS on the label line
    const fdOwner = phones.find((p) => p.captions().find((c) => c.faceDown && c.mine));
    if (fdOwner) assert(/yours/i.test(await fdOwner.page.locator('.caps li.facedown .fd-label').innerText()) && !(await fdOwner.page.locator('.caps li.facedown .cap-meta .you-tag').count()), 'C16: THE CLOSED CAPTION · YOURS on one line');
  }
  {
    const t = await sam.page.locator('.caps .cap-text').first().evaluate((e) => ({ fs: parseFloat(getComputedStyle(e).fontSize), color: getComputedStyle(e.closest('.screen').querySelector('.strip .instruct')).color, ifs: parseFloat(getComputedStyle(e.closest('.screen').querySelector('.strip .instruct')).fontSize), dense: e.closest('.caps').classList.contains('dense'), tight: Number(e.closest('.screen').dataset.tight) || 0 }));
    const want = t.tight ? [17, 16, 16, 15, 15][t.tight - 1] : H <= 700 || t.dense ? 18 : 20;   // a list that would still scroll is set tighter by steps, never under 15 px
    assert(t.fs >= want, `the captions on the bets are ≥ ${want} px at ${VP} (${t.fs}px)`);
    assert(t.color === 'rgb(20, 20, 20)' && t.ifs >= 19, `the instruction is ink and big (${t.color}, ${t.ifs}px)`);
    assert(!(await sam.has('.tray .hint')), 'no words left in the tray');
    assert(await sam.page.locator('button.btn-primary:has-text("Place")').isDisabled(), 'Place waits, disabled, with nothing staged');
    // Leave: Sam asks and stays — the question is in the strip, nothing is sent, the table is untouched
    await sam.tap('button.leave');
    assert(await sam.textHas('Leave the table?'), 'Leave asks "Leave the table?" in the strip');
    await shot('bets_leave_ask', [sam]);
    await sam.tap('.leave-confirm button.leave-stay');
    assert(!(await sam.has('.leave-confirm')) && sam.g.phase === 'bets' && !sam.g.players.find((x) => x.id === sam.pid).gone, 'Stay keeps the seat');
  }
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
  assert((await instruction(lee)).trim() === 'One chip picked. Add one, or tap Place.', `Lee: one staged → "One chip picked. Add one, or tap Place." ("${(await instruction(lee)).trim()}")`);
  assert(await lee.has('button.btn-primary:has-text("Place one chip")'), 'Lee: the button reads "Place one chip"');
  const clockBefore = lee.g.clockEnd;
  await lee.tapText('+20 s');
  await all((p) => p.until((g) => g.moreTimeUsed, '+20 s used'));
  assert(lee.g.clockEnd - clockBefore === 20000, `+20 s adds 20 s to the clock (${lee.g.clockEnd - clockBefore})`);
  assert(!(await nick.has('button:has-text("+20 s")')), '+20 s is gone from the other phones once used');
  await lee.rowOf(leeB.key).locator('.cap-tap').click();
  assert((await lee.page.locator('.chipset.staged .chip.ghost').count()) === 2, 'Lee: staged chips are ghost rings');
  const clockPx = await lee.page.locator('.tray .clock').evaluate((e) => parseFloat(getComputedStyle(e).fontSize)).catch(() => 0);
  assert(clockPx >= 24, `the betting clock is prominent in the tray (${clockPx}px)`);
  assert((await instruction(lee)).trim() === 'Two chips picked. Tap Place.', `Lee: two staged on two captions → "Two chips picked. Tap Place." ("${(await instruction(lee)).trim()}")`);
  await shot('bets_staged', [lee]);
  await lee.tapText('Place two chips');
  await lee.until((g) => g.myBet.placed, 'Lee placed');
  // Sam: Double Down on the widest caption he can bet on (the one whose rings wrap to a chip line of their own).
  // REVIEW4_DESIGN S3: the page must not breathe on the tap — the print and every row keep their boxes (±1 px) through
  // the first and the second tap; the rings land in the room the row reserved on the screen's first render.
  const boxes = () => sam.page.evaluate(() => {
    const r = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.left), Math.round(b.right)]; };
    const pr = document.querySelector('.figure .print');
    return { print: pr ? r(pr) : null, rows: [...document.querySelectorAll('.caps > li:not(.more-cue)')].map(r), tray: r(document.querySelector('.tray')) };
  });
  const widest = await sam.page.evaluate(() => {
    const rows = [...document.querySelectorAll('.caps > li:not(.more-cue)')];
    let best = -1, w = -1;
    rows.forEach((li, i) => { const t = li.querySelector('.cap-text'); if (li.classList.contains('mine') || li.classList.contains('facedown') || !t) return; const b = t.getBoundingClientRect(); const bw = b.width + (b.height > 30 ? 1000 : 0); if (bw > w) { w = bw; best = i; } });   // a two-line caption first
    return best;
  });
  const samA = sam.captions()[widest];
  must(samA && !samA.mine, 'Sam has a widest caption to bet on');
  const b0 = await boxes();
  // At 360x640 a five-row list whose rows need their chip lines can leave no room for a print: then the list has the screen
  // and "See the cartoon" is in the strip (C3); on a taller phone the print stays, a touch smaller, and must not move.
  const printH = b0.print ? b0.print[1] - b0.print[0] : 0;
  const nineRule = b0.rows.length >= 7 && H <= 700;   // C3: seven or more rows on a short phone give the list the screen
  // Dec 26: with the bigger type a five-row list at 360×640 takes the screen (C3) and the print is one tap away
  const fullList = await sam.page.locator('main.screen.full-list').count() > 0;
  if (nineRule || fullList) assert(await sam.page.locator('.strip .see').isVisible(), `S3/C3: no print beside the list at ${VP} → "See the cartoon" is in the strip`);
  else assert(printH >= 170, `S3: the cartoon is the star — the print beside the bets is ≥ 170 px at ${VP} with ${b0.rows.length} rows (${printH} px)`);
  await sam.rowOf(samA.key).locator('.cap-tap').click();
  await sleep(150);
  const b1 = await boxes();
  await sam.rowOf(samA.key).locator('.cap-tap').click();
  await sleep(150);
  const b2 = await boxes();
  const same = (a, b) => (a == null || b == null) ? a === b : a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= 1);
  const still = (x, y, what) => assert(same(x.print, y.print) && same(x.tray, y.tray) && x.rows.length === y.rows.length && x.rows.every((r, i) => same(r, y.rows[i])),
    `S3: nothing moves on ${what} (print ${JSON.stringify(x.print)} → ${JSON.stringify(y.print)}; rows ${JSON.stringify(x.rows.map((r) => r[0] + '-' + r[1]))} → ${JSON.stringify(y.rows.map((r) => r[0] + '-' + r[1]))})`);
  still(b0, b1, 'the first tap'); still(b1, b2, 'the second tap');
  const inColumn = await sam.rowOf(samA.key).evaluate((li) => { const t = li.querySelector('.cap-text'), c = li.querySelector('.cap-stage.staged'); return !!(t && c) && c.getBoundingClientRect().left >= t.getBoundingClientRect().right - 1 && c.querySelectorAll('.chip').length === 2; });
  assert(inColumn, 'S3: the two rings sit in the fixed column at the right edge of the row');
  log(`S3: two rings in the column; print ${printH ? printH + ' px' : 'none (full list)'}, rows ${JSON.stringify(b0.rows.map((r) => r[0] + '-' + r[1]))}, still through both taps`);
  assert((await instruction(sam)).trim() === 'Double Down. Tap Place.', `Sam sees "Double Down. Tap Place." ("${(await instruction(sam)).trim()}")`);
  await shot('bets_double', [sam]);
  await sam.tapText('Place two chips');
  await sam.until((g) => g.myBet.placed && g.myBet.chips.length === 2 && g.myBet.chips[0] === g.myBet.chips[1], 'Sam double down placed');
  // Dana: one chip, holds the other back
  await dana.rowOf(dana.notMine(1).key).locator('.cap-tap').click();
  await dana.page.locator('button.btn-primary:has-text("Place")').click();
  await dana.until((g) => g.myBet.placed && g.myBet.chips.length === 1, 'Dana placed one');
  assert((await instruction(dana)).trim() === 'Placed.' && /^Waiting for .+\.$/.test((await dana.text('.strip-row .strip-label')).trim()), `C15: Dana reads "Placed." with the waiting list in the label slot ("${(await instruction(dana)).trim()}" / "${(await dana.text('.strip-row .strip-label')).trim()}")`);
  assert((await dana.page.locator('.strip .in-hand .chip').count()) === 1, 'B22: the held chip is in the strip');
  {
    // C14: nothing moved on Place — the print, the tray's row and every caption row hold their boxes; the clock is at the right end
    const danaBoxes = await dana.page.evaluate(() => { const r = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; }; const pr = document.querySelector('.figure .print'); const tray = document.querySelector('.tray'); const clock = tray && tray.querySelector('.clock'); return { print: pr ? r(pr) : null, tray: r(tray), rows: [...document.querySelectorAll('.caps > li:not(.more-cue)')].map(r), clockRight: clock ? Math.abs(clock.getBoundingClientRect().right - tray.getBoundingClientRect().right) : null, spent: document.querySelectorAll('.tray .hand.spent .chip.ghost').length, held: document.querySelectorAll('.tray .hand.spent .chip:not(.ghost)').length }; });
    assert(danaBoxes.tray[1] - danaBoxes.tray[0] >= 40 && danaBoxes.clockRight != null && danaBoxes.clockRight <= 1 && danaBoxes.spent === 1 && danaBoxes.held === 1, `C14 / F3: after Place the tray keeps its row, the spent chip a ghost ring and the held one filled, the clock at the right (${JSON.stringify(danaBoxes)})`);
  }
  await shot('bets_placed', [dana, nick]);
  // Nick (dealer): one chip
  await nick.rowOf(nick.notMine(0).key).locator('.cap-tap').click();
  await nick.page.locator('button.btn-primary:has-text("Place")').click();

  /* ── Drop → Steal ── */
  await all((p) => p.until((g) => g.phase === 'drop', 'drop'));
  await sleep(200);
  assert(await sam.textHas('The chips are down.', 800), 'D8: the drop shows "The chips are down."');
  assert((await dana.page.locator('.strip .in-hand .chip').count()) === 1, 'B22: the held chip stays in the strip through the drop');
  await shot('drop', phones);
  await all((p) => p.until((g) => g.phase === 'steal', 'steal'));
  assert((await instruction(sam)).trim() === 'The dealer, Nick, takes one chip.', `Sam’s instruction row reads "The dealer, Nick, takes one chip." ("${(await instruction(sam)).trim()}")`);
  assert((await instruction(nick)).trim() === 'You deal, so you take one chip.', `Nick sees "You deal, so you take one chip." ("${(await instruction(nick)).trim()}")`);
  await settle(300);
  await shot('steal', phones);
  // B6: Nick stages one of Sam's chips, restages Dana's, clears it, stages Sam's again and takes it with the button
  assert((await nick.text('.steal-slot')).trim() === 'Any chip but your own. On the real caption it pays you.' && !(await nick.has('.action .btn-primary')), 'C4(a) / C9: the stakes line in the button’s slot, no disabled button');
  {
    // C10: every chip on the dealer's steal list carries its owner's name
    const named = await nick.page.evaluate(() => [...document.querySelectorAll('.caps .chipset')].every((s) => s.querySelectorAll('.chip').length === 1 && s.querySelector('.who') && s.querySelector('.who').textContent.trim()));
    assert(named, 'C10: every chip on the dealer’s steal screen is named');
  }
  const samChipRow = nick.g.captions.find((c) => c.chips.some((ch) => ch.ownerId === sam.pid));
  const samChip = nick.rowOf(samChipRow.key).locator('.chipset.stealable').filter({ hasText: 'Sam' }).locator('.chip-tap').first();
  must(await samChip.count() === 1, 'Nick: Sam’s chip is a steal target');
  const everyChip = await nick.page.locator('.chipset.stealable .chip-tap').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  const chipH = Number(await nick.page.locator('main.screen').getAttribute('data-tight')) >= 3 ? 34 : 44;
  assert(everyChip.length >= 2 && everyChip.every(([w, h]) => w >= 44 && h >= chipH), `B6: every stealable chip is its own 44 px target (${JSON.stringify(everyChip)})`);
  await samChip.click();
  assert((await nick.text('.steal-note')).trim() === 'Real: the points are yours. Fake: nothing.' && (await nick.has('button.btn-primary:has-text("Take Sam’s chip")')) && !(await nick.textHas('Take Sam’s chip?', 200)), 'C4(b) / C9: staged → the stakes line and the one button, no question');
  assert(nick.g.phase === 'steal' && !nick.g.stolen, 'B6: staging sends nothing');
  // D12: the staged chip is Sam's filled chip inside Nick's ring
  const stagedLook = await nick.page.locator('.chip-tap.staged .chip').evaluate((e) => ({ bg: getComputedStyle(e).backgroundColor, shadow: getComputedStyle(e).boxShadow }));
  assert(stagedLook.bg === rgb(COLORS[1]) && stagedLook.shadow.includes(rgb(COLORS[0])), `D12: the staged chip keeps Sam’s fill inside Nick’s ring (${JSON.stringify(stagedLook)})`);
  assert((await instruction(sam)).trim() === 'The dealer, Nick, takes one chip.', 'the table is not told which chip before it is taken');
  const danaChip = nick.page.locator('.chipset.stealable').filter({ hasText: 'Dana' }).locator('.chip-tap').first();
  if (await danaChip.count()) {
    await danaChip.click();
    assert(await nick.has('button.btn-primary:has-text("Take Dana’s chip")'), 'B6: another chip restages');
    await danaChip.click();
    assert((await nick.text('.steal-slot')).includes('Any chip but your own.') && !(await nick.has('.action .btn-primary')), 'B6 / C9: tapping the staged chip clears it — the slot line is back, no button');
    await samChip.click();
  }
  await shot('steal_staged', [nick]);
  await nick.tapText('Take Sam’s chip');
  const tTap = Date.now();
  await all((p) => p.until((g) => g.phase === 'stolen', 'stolen'));
  const st = nick.g.stolen;
  const tStolen = Date.now();
  assert(st && st.fromId === sam.pid, 'the stolen chip came from Sam');
  // The steal, plainly (owner, Dec 29): whose chip, off which caption, and where its points go, the same on every phone
  const onCap = nick.g.captions.find((c) => c.key === st.captionKey);
  assert(await sam.textHas('Nick took your chip.', Math.max(100, 1000 - (Date.now() - tTap))), `the victim sees "Nick took your chip." within 1 s (${Date.now() - tTap} ms)`);
  assert((await dana.text('.steal-card .big')).trim() === 'Nick took Sam’s chip.', `the table sees "Nick took Sam’s chip." ("${(await dana.text('.steal-card .big')).trim()}")`);
  assert((await nick.text('.steal-card .big')).trim() === 'You took Sam’s chip.', 'the dealer sees "You took Sam’s chip."');
  for (const p of phones) {
    const on = (await p.text('.steal-card .on')).trim(), stakes = (await p.text('.steal-card .stakes')).trim();
    assert(on === (onCap.faceDown ? 'The Closed Caption' : onCap.text), `${p.name}: the card carries the caption the chip was on`);
    assert(stakes === `If that is the real one, its points go to ${p === nick ? 'you' : 'Nick'}.`, `${p.name}: the card says where the points go ("${stakes}")`);
    assert((await p.page.locator('.steal-card > p').count()) === 4, `${p.name}: the card says nothing more`);
  }
  // C2(b): the card leads the screen on every phone — the headline at the top at 34 px (30 at ≤ 375). F1: the print sits under
  // the card when the card (and the dealer's Flip slot) leave it ≥ 170 px; otherwise the figure stays hidden.
  const cardGeom = (p) => p.page.evaluate(() => {
    const b = document.querySelector('.steal-card .big'), card = document.querySelector('.steal-card'), pr = document.querySelector('.figure .print'); if (!b) return null;
    const shown = !!(pr && pr.offsetHeight > 0 && getComputedStyle(pr.closest('.figure')).display !== 'none');
    const r = shown ? pr.getBoundingClientRect() : null;
    return { fs: parseFloat(getComputedStyle(b).fontSize), top: Math.round(b.getBoundingClientRect().top), cardBottom: Math.round(card.getBoundingClientRect().bottom), print: shown, printTop: r ? Math.round(r.top) : null, printH: r ? Math.round(r.height) : null, foot: window.innerHeight };
  });
  const cards0 = {};
  for (const p of phones) {
    const card = await cardGeom(p); cards0[p.name] = card;
    assert(card && card.fs >= (W <= 375 ? 30 : 34) && card.top < 140, `${p.name}: C2(b) the card leads the screen (${JSON.stringify(card)})`);
    if (card.print) assert(card.printTop >= card.cardBottom && card.printH >= 170, `${p.name}: F1 the print sits under the card, ≥ 170 px (${JSON.stringify(card)})`);
    else assert(card.foot - card.cardBottom < 170 + 48 + 24 + 40, `${p.name}: F1 the print is hidden only when it could not have ≥ 170 px (${JSON.stringify(card)})`);
  }
  const nextBtn = nick.page.locator('button:has-text("Flip the Closed Caption")');
  if (Date.now() - tStolen < 2000) assert(!(await nextBtn.isVisible()), 'B2: the Flip is held back for the 2.5 s beat');
  await shot('stolen_card', phones);
  await sleep(Math.max(0, 2800 - (Date.now() - tStolen)));
  assert(await nextBtn.isVisible(), 'C3: the dealer’s Flip is under the card after 2.5 s');
  for (const p of phones) {   // F1: nothing moved when the Flip appeared
    const c1 = await cardGeom(p); const c0 = cards0[p.name];
    assert(c1 && c1.top === c0.top && c1.print === c0.print && c1.printTop === c0.printTop && c1.printH === c0.printH, `${p.name}: F1 the card and the print hold when the Flip appears (${JSON.stringify(c0)} → ${JSON.stringify(c1)})`);
  }
  // C3: the card holds — 6 s in, nobody has moved on and every phone still shows it
  await sleep(Math.max(0, 6000 - (Date.now() - tStolen)));
  for (const p of phones) assert((await p.has('.steal-card')) && !(await p.has('.caps')), `${p.name}: C3 the card holds until the flip (6 s in)`);
  await shot('stolen', phones);

  /* ── The Closed Caption turns over (one tap, from the Stolen screen) → the last bets ── */
  await turnOver(nick, 'round 1', 'turned');
  for (const p of phones) {
    const li = p.rowOf(st.captionKey);
    await li.waitFor({ timeout: 3000 });
    const colors = await li.locator('.chipset').evaluateAll((sets) => sets.map((s) => ({ who: (s.querySelector('.who') || {}).textContent, c: [...s.querySelectorAll('.chip')].map((i) => getComputedStyle(i).backgroundColor) })));
    const nickSet = colors.find((x) => x.who === 'Nick');
    assert(nickSet && nickSet.c.every((c) => c === rgb(COLORS[0])), `${p.name}: the stolen chip is Nick’s color where it sits, on the list that returns for the last bets (${JSON.stringify(colors)})`);
  }
  assert(dana.g.captions.find((c) => c.faceDown).text, 'after the flip the face-down text is there');
  assert((await dana.page.locator('.caps > li').first().evaluate((li) => (li.classList.contains('turned') ? getComputedStyle(li).backgroundColor : ''))) === rgb(GREEN), 'the last bets: the Closed Caption is a green block at the head of the list');
  assert((await instruction(dana)).trim() === 'Last chip. 1 point if it’s on the real one.', `C13(a): the late strip reads "Last chip. 1 point if it’s on the real one." ("${(await instruction(dana)).trim()}")`);
  assert((await instruction(sam)).trim() === 'No chips in hand.' && /^Waiting for .+\.$/.test((await sam.text('.strip-row .strip-label')).trim()), `C15: Sam (no chips) reads "No chips in hand." with the waiting list in the label slot ("${(await instruction(sam)).trim()}")`);
  await settle(300);
  await shot('late', phones);
  // Nick passes; Dana places her last chip
  assert(await nick.has('button:has-text("Pass")'), 'Nick (one chip left) can pass');
  await nick.tapText('Pass');
  assert(!(await sam.has('button:has-text("Pass")')), 'Sam (no chips) has nothing to place');
  await dana.rowOf(dana.notMine(0).key).locator('.cap-tap').click();
  assert((await instruction(dana)).trim() === 'Last chip picked. Tap Place.', `Dana: the last chip staged → "Last chip picked. Tap Place." ("${(await instruction(dana)).trim()}")`);
  await dana.tapText('Place one chip');

  /* ── Betting closed → the real caption → the votes → the points ── */
  let beatTotal = (await reveal(nick, 'round 1', { shot: '1' })).length;   // whatever round 1's bets made of it: the rule is asserted, not the count
  log(`round 1: ${beatTotal} beat the real one`);
  assert(/ Sam deals next\.$/.test((await nick.text('.next-up')).trim()) && / You deal next\.$/.test((await sam.text('.next-up')).trim()), `the points say who deals next (R10, C28 a) ("${(await nick.text('.next-up')).trim()}" / "${(await sam.text('.next-up')).trim()}")`);
  {
    const text = (await Promise.all(phones.map((p) => p.text()))).join(' ');
    assert(!/Bravo|Frame one|Beat the real one\.|keepsake/i.test(text), 'nothing of the old reveal is on the screen');
  }
  await nick.tapText('Next round');

  /* ── Round 2: Sam deals; plain card, still; skip; reload; close during bets ── */
  await all((p) => p.until((g) => g.phase === 'write' && g.round === 2, 'round 2'));
  must(sam.g.dealerId === sam.pid, 'the deal passed left to Sam');
  must(sam.g.cartoon.id === PLAIN_CARD && !sam.g.cartoon.living, 'round 2 deals the forced plain card');
  await sam.page.waitForSelector(`.print[data-cartoon="${PLAIN_CARD}"]`);
  assert(await stillPrint(sam, PLAIN_CARD), 'round 2: the plain card is still too (no transform on the print or the image)');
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
  // One fake is to beat the real one: everyone but its writer doubles down on it, its writer on the real one (three votes to one).
  // Three place now; Lee holds both chips back and the blind clock runs out (≤ 30 s)
  const real2 = unclaimed();
  const target2 = nick.captions().find((c) => !c.faceDown && c.key !== real2).key, writer2 = writerOf(target2);
  for (const p of [nick, sam, dana]) await doubleDown(p, p === writer2 ? real2 : target2);
  await all((p) => p.until((g) => g.phase === 'steal' && g.round === 2, 'steal 2 (after the blind clock)', 45000));
  await steal(sam);
  await all((p) => p.until((g) => g.phase === 'stolen', 'stolen 2'));
  {
    const st2 = sam.g.stolen; const victim2 = phones.find((p) => p.pid === st2.fromId); const other2 = phones.find((p) => p !== sam && p !== victim2);
    assert(await victim2.textHas('Sam took your chip.', 1500), `${victim2.name} (the victim) sees "Sam took your chip."`);
    await shot('stolen_card2', [victim2, other2]);
  }
  await turnOver(sam, 'round 2');
  // Lee places two held chips late (R5)
  must(lee.g.players.find((p) => p.id === lee.pid).chipsLeft === 2, 'Lee holds two chips into the late phase');
  assert((await lee.page.locator('.tray .hand .chip').count()) === 2, 'Lee’s hand shows two chips');
  assert((await instruction(lee)).trim() === 'Last chips. 1 point each on the real one.', `C13(a): Lee (two in hand) reads "Last chips. 1 point each on the real one." ("${(await instruction(lee)).trim()}")`);
  await shot('late_two', [lee]);
  await doubleDown(lee, lee === writer2 ? real2 : target2);
  await all((p) => p.until((g) => g.phase === 'closed' && g.round === 2, 'betting closed 2'));
  const lateChips = nick.g.captions.flatMap((c) => c.chips).filter((ch) => ch.ownerId === lee.pid);
  assert(lateChips.length === 2 && lateChips.every((ch) => !ch.blind), 'both of Lee’s chips are late');
  const beat2 = await reveal(sam, 'round 2', { shot: '2' });
  assert(beat2.length === 1 && beat2[0].key === target2 && beat2[0].votes.length === 3, `round 2: the fake three people voted for beats it, and nothing else does (${beat2.map((c) => c.votes.length).join(' ')})`);
  assert(beat2.length === 1 && nick.g.players.find((p) => p.id === writer2.pid).beat >= 1, 'round 2: it is counted for its writer');
  beatTotal += beat2.length;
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
  // Everyone finds the real one: nothing beats it. Every chip is down, so there are no last bets.
  const real3 = unclaimed();
  for (const p of phones) await doubleDown(p, real3);
  await all((p) => p.until((g) => g.phase === 'steal' && g.round === 3, 'steal 3'));
  await steal(dana);
  await all((p) => p.until((g) => g.phase === 'stolen', 'stolen 3'));
  await turnOver(dana, 'round 3');
  assert(dana.g.phase === 'closed', 'round 3: nobody holds a chip, so the betting is closed at once');
  assert((await nick.page.locator('.caps b').count()) === 0, 'no markup rendered on the closed board');
  const beat3 = await reveal(dana, 'round 3', { shot: '3' });   // the votes list shows the markup caption as text (asserted per row)
  assert(beat3.length === 0, `round 3: nothing beats four votes (${beat3.length})`);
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

  /* ── Round 4: Lee deals; a second fake beats the real one; the ending ── */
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
  // Another writer's fake beats the real one, so everyone has something to vote for in the ending. The real one is the one Sam wrote too.
  const merged4 = sam.mine().key;
  const target4 = (lee.captions().find((c) => !c.faceDown && c.key !== merged4 && writerOf(c.key) !== writer2) || {}).key;
  must(!!target4, 'a face-up fake by another writer in round 4');
  const writer4 = writerOf(target4);
  for (const p of phones) await doubleDown(p, p === writer4 ? merged4 : target4);
  await all((p) => p.until((g) => g.phase === 'steal' && g.round === 4, 'steal 4'));
  await steal(lee);
  await all((p) => p.until((g) => g.phase === 'stolen', 'stolen 4'));
  await turnOver(lee, 'round 4');
  const beat4 = await reveal(lee, 'round 4', { shot: '4', atReal: async (c) => {
    assert(JSON.stringify(c.alsoBy) === JSON.stringify([sam.pid]), `the real caption carries alsoBy = [Sam] (${JSON.stringify(c.alsoBy)})`);
    assert(await nick.textHas('Sam wrote the same caption, word for word.') && await sam.textHas('You wrote the same caption, word for word.'), 'the real caption says Sam wrote it too');
    const othersOn = c.chips.filter((ch) => ch.placedBy !== sam.pid).length;
    const samWriter = c.points.filter((p) => p.pid === sam.pid && p.why === 'writer').reduce((a, p) => a + p.pts, 0);
    assert(samWriter === 2 * othersOn, `Sam earns the writer’s +2 per other player’s chip on the merged real caption (${othersOn} chips, +${samWriter})`);
  } });
  assert(beat4.length === 1 && beat4[0].key === target4, `round 4: the chosen fake beats the real one (${beat4.length})`);
  beatTotal += beat4.length;
  assert(await lee.has('button:has-text("See the results")'), 'on the last round the dealer’s button reads "See the results" (R10)');
  assert(!(await lee.textHas('deals next', 300)) && !(await lee.textHas('deal next', 100)), 'no "deals next" on the last round');
  await lee.tapText('See the results');

  /* ── The ending: three screens (B33 · the vote while open · the last screen, B30a) ── */
  await all((p) => p.until((g) => g.phase === 'ending' && g.step === 0, 'ending 0'));
  const e = nick.g.ending;
  const finalistN = Math.min(3, beatTotal);
  assert(e.beatCount === beatTotal && beatTotal >= 2, `the ending counts every fake that beat the real one tonight (${e.beatCount} / ${beatTotal})`);
  assert(e.finalists.length === finalistN && e.finalists.every((f) => f.author && f.caption && f.votes === undefined), `the best three come back, or two, with no counts (${e.finalists.length})`);
  assert(e.framed === null && e.voteOpen === false, 'nothing is framed before the vote');
  assert(e.standings.length === 4 && e.winnerIds.length >= 1, 'standings and a winner');
  await settle(300);
  // B33: the first screen is "The verdicts" with the winner line and the standings folded into the rows (D10: own row marked)
  assert((await nick.text('header .wordmark')).trim() === 'The verdicts', 'B33: the first ending screen is The verdicts');
  assert(await nick.textHas(' wins.') || await nick.textHas(' share it.'), 'B33: the winner line is on the verdicts screen');
  assert((await nick.page.locator('.verdicts li').count()) === 4 && (await nick.page.locator('.verdicts .tally').count()) === 4, 'B33: four verdict rows, each with its points and fooled');
  assert((await nick.page.locator('.verdicts li.you').count()) === 1, 'D10: the reader’s own verdict row is marked');
  const TITLES = new Set(['Candidate', 'Master', 'Senior Master', 'Grandmaster']);
  for (const p of phones) {
    const v = p.g.ending.verdicts.find((x) => x.pid === p.pid);
    const career = await p.store('cc.career');
    assert(career && career.rating === v.rating && career.games === 1, `${p.name}: cc.career has the new rating once (${JSON.stringify(career)})`);
    assert(v.title === null || TITLES.has(v.title), `${p.name}: the title is one rating.js produces (${v.title})`);
    assert(v.title === null && v.provisional === true, `${p.name}: a first game is provisional, no title`);
    const row = await p.page.locator('.verdicts .rating').first().innerText();
    assert(/^[\d,]+ (\+\d+|−\d+|0)$/.test(row.replace(/\s+/g, ' ').trim()), `${p.name}: C31(a) the provisional row reads "1,212 +12" with the house minus (D2) ("${row}")`);
    const tallyEl = await p.page.locator('.verdicts li').first().locator('.tally').innerText();
    const st0 = p.g.ending.standings[0];
    const fp = st0.fooledPeople != null ? st0.fooledPeople : st0.fooled;
    const word = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
    const timesWord = (fp === 0 ? 'fooled nobody' : `fooled others ${word(fp)}`) + (st0.beat > 0 ? ` · beat the real one ${word(st0.beat)}` : '');
    assert(tallyEl.includes(timesWord) && !/\d+ fooled/.test(tallyEl), `C32 / F5: the verdict tally reads "fooled others N times · beat the real one N times" ("${tallyEl}")`);
  }
  assert((await nick.text('.provisional-note')).trim() === 'Ratings are provisional for the first three games.' && (await nick.page.locator('.provisional-note').count()) === 1, 'C31(a): "provisional" once, as a footnote');
  await shot('ending_verdicts', phones);
  // A reload during the ending does not apply the rating twice
  await lee.reload();
  await lee.until((g) => g.phase === 'ending' && g.step === 0, 'Lee back in the ending');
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
  // REVIEW4_ENG S1: the host's phone dies on the first ending screen. After DEALER_AWAY_MS the first seated connected non-host
  // phone (Sam) gets "Move on without Nick"; the server's verdicts step (1) is passed by itself (B33) and the vote opens.
  await nick.close();
  await sam.until((g) => g.dealerAway && g.moverId === sam.pid, 'host away in the ending', DEALER_AWAY_MS + 15000);
  must(await sam.textHas('Move on without Nick'), 'Sam sees "Move on without Nick" in the ending');
  assert(!(await dana.has('button:has-text("Move on")')), 'Dana (not first in seat order) has no Move on button');
  assert(await dana.textHas('Waiting for Nick.'), 'Dana still sees "Waiting for Nick."');
  await shot('ending_host_away', [sam, dana]);
  await sam.tapText('Move on without Nick');
  await Promise.all([sam, dana, lee].map((p) => p.until((g) => g.phase === 'ending' && g.step === 2, 'ending 2 (the vote) without the host, past the server’s verdicts step by itself')));
  assert(sam.g.ending.voteOpen === true, 'the vote opens without the host');
  await settle(300);
  assert((await sam.page.locator('.ending .foot .btn').count()) === 0, 'no Move on under the vote: it closes by itself');
  await shot('ending_moved_on', [sam]);
  await nick.open('/');
  await nick.until((g) => g.phase === 'ending' && g.step === 2, 'Nick is back for the vote');
  await nick.page.waitForSelector('main.ending', { timeout: 5000 });
  assert(nick.g.hostId === nick.pid && !nick.g.dealerAway, 'Nick is the host again and nobody is away');
  assert(!(await sam.has('button:has-text("Move on")')), 'Sam’s Move on is gone once Nick is back');
  // The vote: which one gets framed
  await all((p) => p.until((g) => g.phase === 'ending' && g.step === 2, 'ending 2'));
  await settle(400);
  assert((await sam.page.locator('.vote-list .print img').count()) === finalistN, 'the vote shows each finalist with its cartoon');
  assert((await sam.text('header .wordmark')).trim() === 'Which one gets framed?', 'the vote is headed "Which one gets framed?"');
  const lead = `${beatTotal > finalistN ? 'These three beat the real caption by the most tonight.' : `${finalistN === 2 ? 'Two' : 'Three'} fakes beat the real caption tonight.`} Tap your favorite, not your own.`;
  for (const p of phones) assert((await p.text('.vote-lead')).trim() === lead, `${p.name}: the vote says what it is between ("${(await p.text('.vote-lead')).trim()}")`);
  // The vote is open: it closes by itself, so nobody has a button, and counts are hidden (R7)
  assert(sam.g.ending.voteOpen === true, 'the view says the vote is open');
  for (const p of phones) assert((await p.page.locator('.ending .foot .btn').count()) === 0, `${p.name}: no button under the vote, the host’s phone included`);
  assert(sam.g.ending.framed === null, 'nothing is framed while the vote is open');
  assert((await sam.page.locator('.vote-list .votes').count()) === 0, 'no vote counts while the vote is open');
  assert(await sam.textHas('to vote.'), 'a waiting line names the vote');
  // REVIEW5_DESIGN M2: the line never names the reader, non-hosts get no second "Waiting for Nick." while the vote is open,
  // the clock sits at the right of the line, tabular
  for (const p of phones) {
    const vl = await p.text('.vote-line');
    assert(!new RegExp(`\\b${p.name}\\b`).test(vl), `${p.name}: the vote line does not wait for the reader ("${vl.trim()}")`);
    if (p !== nick) assert(!(await p.textHas('Waiting for Nick.')), `${p.name}: no "Waiting for Nick." under the open vote`);
  }
  {
    const vlb = await sam.page.evaluate(() => { const l = document.querySelector('.vote-line'), c = l && l.querySelector('.clock'); if (!l || !c) return null; const a = l.getBoundingClientRect(), b = c.getBoundingClientRect(); return { right: Math.abs(a.right - b.right), fs: getComputedStyle(c).fontSize, tab: getComputedStyle(c).fontVariantNumeric }; });
    assert(vlb && vlb.right <= 1 && vlb.fs === '20px' && /tabular/.test(vlb.tab), `M2: the vote clock is right-aligned, 20 px, tabular (${JSON.stringify(vlb)})`);
  }
  const printW = await sam.page.locator('.vote-list .print').first().evaluate((el) => el.getBoundingClientRect().width);
  const wantW = finalistN === 2 ? Math.min(168, H * 0.25) : Math.min(124, H * 0.17);   // style.css --thumb
  assert(Math.abs(printW - wantW) <= 2, `the finalists’ cartoons are ${Math.round(wantW)} px beside their captions (${Math.round(printW)})`);
  await shot('ending_vote', phones);
  // B30(a): the closed tally is never a screen — a watcher on Dana's phone records whether a vote count ever renders
  await dana.page.evaluate(() => { window.__sawCounts = false; new MutationObserver(() => { if (document.querySelector('.vote-list .votes')) window.__sawCounts = true; }).observe(document.getElementById('app'), { childList: true, subtree: true }); });
  for (const p of phones) {
    if (p === phones[phones.length - 1]) {   // the last voter is told so (M2)
      await p.until((g) => g.players.filter((x) => x.voted === false).length === 1, 'only one vote left');
      await settle(250);
      assert(await p.textHas('Your vote closes it.'), `${p.name}: the last voter reads "Your vote closes it."`);
      await shot('ending_last_vote', [p]);
    }
    const notOwn = p.page.locator('.vote-list button:not([disabled])').first();
    await notOwn.click();
    if (p !== phones[phones.length - 1]) {   // the last vote closes the vote and the screen moves on
      await sleep(150);
      const mark = await p.page.locator('.vote-list button[aria-pressed="true"]').evaluate((b) => ({ by: b.querySelector('.by').textContent, frame: getComputedStyle(b.querySelector('.print')).borderColor, color: getComputedStyle(b.querySelector('.caption')).color })).catch(() => null);
      assert(mark && /your vote/.test(mark.by) && mark.frame === 'rgb(20, 20, 20)' && mark.color === 'rgb(20, 20, 20)', `${p.name}: D8 the vote is marked in ink with "your vote" (${JSON.stringify(mark)})`);
    }
  }
  await all((p) => p.until((g) => g.ending.voteOpen === false, 'the vote closes once everyone has voted'));
  const won = nick.g.ending.framed;
  must(!!won, 'one fake is framed once the vote is closed');
  assert(won.cast === 4 && won.votes >= 1 && nick.g.ending.finalists.some((f) => f.caption === won.caption && f.cartoonId === won.cartoonId), `four votes are counted, and the winner is a finalist (${won.votes} of ${won.cast}, tied ${won.tied})`);
  // B30(a): nobody taps — the host's phone moves the table to the last screen the moment the vote closes
  await all((p) => p.until((g) => g.phase === 'ending' && g.step === 3, 'the last screen follows the closed vote by itself', 8000));
  assert(!(await dana.page.evaluate(() => window.__sawCounts)), 'B30(a): no closed tally was ever rendered on the vote screen');
  assert((await sam.text('header .wordmark')).trim() === 'Framed tonight', 'the last screen is headed "Framed tonight"');
  assert((await sam.page.locator('.framed-card').count()) === 1 && (await sam.text('.framed-card .caption')).trim() === won.caption, 'one caption is framed, the winner');
  await settle(300);
  {
    // B30(a): the tally rides on the winner's by-line, winner only; B27 / B28: the Share controls and the Gallery link
    const by = (await sam.text('.framed-card .by')).replace(/\s+/g, ' ').trim();
    assert(by.startsWith(`${won.author} · ${won.votes} of ${won.cast} votes`), `B30(a): the by-line reads "Dana · 3 of 4 votes" ("${by}")`);
    const notes = (await sam.page.locator('.framed-why').allInnerTexts()).map((t) => t.trim());
    assert(notes.includes('The vote was tied. This one beat the real caption by more.') === won.tied, `the tie is explained exactly when there was one (${JSON.stringify(notes)})`);
    assert(/ (won the game|shared the win)\.$/.test(notes[notes.length - 1] || ''), `the last screen says who won the game (${JSON.stringify(notes)})`);
    assert((await sam.page.locator('button:has-text("Share")').count()) === 1 && (await sam.page.locator('.framed-card .btn-text.share').count()) === 1, 'C30: one Share on the last screen, on the card’s by-line');
    assert(!(await sam.has('button:has-text("Share the night")')) && (await sam.has('a:has-text("The Gallery")')), 'C30: the foot’s text row is The Gallery alone');
    // D3: the dot before Share sits on the by-line's baseline (a span, not a ::before inside the control)
    const dot = await sam.page.evaluate(() => { const s = document.querySelector('.framed-card .by .sep'), n = document.querySelector('.framed-card .by > span:first-child'); if (!s || !n) return null; const a = s.getBoundingClientRect(), b = n.getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2); });
    assert(dot != null && dot <= 3, `D3: the middle dot sits on the by-line (${dot})`);
    assert(await dana.textHas('Waiting for Nick to play again.'), 'B35(a): a guest’s last screen reads "Waiting for Nick to play again."');
    const s360 = await sam.page.evaluate(() => { const d = document.querySelector('.ending .foot .btn-secondary'); const r = d.getBoundingClientRect(); return r.bottom <= window.innerHeight + 1; });
    assert(s360, 'B27: Play again / Done stay in view on the last screen');
  }
  await shot('ending_done', phones);
  // The Gallery holds the night's one framed caption on every phone
  for (const p of phones) {
    const gal = await p.store('cc.gallery');
    assert(gal && gal.length === 1 && gal[0].caption === won.caption, `${p.name}: the Gallery holds tonight’s framed caption and no other (${gal && gal.length})`);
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
  {
    const lg = nick.g.lastGame;
    const line = await nick.text('.last-game');
    assert(lg && lg.winnerNames && /^Last game: .+ (won|shared it)\./.test(line.trim()) && lg.nightWinner && lg.nightWinner.caption === won.caption && line.trim().endsWith(' caption was framed.'), `B16: the lobby remembers the last game ("${line.trim()}")`);
  }
  await shot('lobby_again', rest);
  // A fresh phone joining the table gets the server's Gallery merged into its own (OWNER_FINDINGS 5)
  const fresh = new Phone('fresh');
  await fresh.open(`/g/${CODE}`);
  await fresh.page.fill('#name', 'Ash');
  await fresh.tapText('Join');
  await fresh.until((g) => g.phase === 'lobby', 'a fresh phone joins');
  await sleep(400);
  const freshGal = await fresh.store('cc.gallery');
  // (the server's store is memory-only here; the one frame of the night was made after the restart in round 3)
  assert(freshGal && freshGal.length >= 1 && freshGal.some((f) => f.author && f.caption), `a fresh phone gets the server's framed caption on hello (${freshGal && freshGal.length})`);
  await leave(fresh);
  await fresh.ctx.close();
  await dana.tap('.gallery, a:has-text("Gallery")');
  await dana.page.waitForSelector('.gallery-list');
  assert((await dana.page.locator('.gallery-item button:has-text("Share")').count()) >= 1, 'B27: each Gallery item has a Share control');
  {
    const gal = await dana.store('cc.gallery');
    assert(gal.some((f) => Array.isArray(f.table) && f.table.length >= 2 && typeof f.at === 'number'), `B29: cc.gallery carries the table and the time (${JSON.stringify(gal[0])})`);
  }
  await shot('gallery', [dana]);
  // Everyone leaves
  await dana.tap('a:has-text("Back")');
  for (const p of rest) { await leave(p); await p.page.waitForSelector('main.home'); }
  assert((await nick.store('cc.room')) === null, 'leaving clears the room from the phone');
  await settle(400);
  for (const p of phones) {
    // D14: Home at full ink after Done / Leave — no returning dim, the fade finished; C35: the Gallery's newest frame is the cover
    const home = await p.page.evaluate(() => ({ returning: document.querySelector('main.home').classList.contains('returning'), disabled: !!document.querySelector('main.home .stack .btn[disabled]'), opacity: getComputedStyle(document.querySelector('main.home')).opacity, cover: !!document.querySelector('.print.cover.remembered figcaption .caption') }));
    assert(!home.returning && !home.disabled && home.opacity === '1', `${p.name}: D14 the Home is at full ink (${JSON.stringify(home)})`);
    assert(home.cover, `${p.name}: C35 the Home cover is the newest framed caption`);
  }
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
