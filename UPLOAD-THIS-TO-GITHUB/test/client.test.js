// test/client.test.js — the parts of the phone that can be tested without a browser: the Back button's bookkeeping (nav.js),
// the screen wake lock (wake.js), and the promises the style sheet and app.js have to keep together.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const PUB = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-client-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
async function load(f) {   // the pages are modules without a build step; Node wants .mjs
  const to = path.join(dir, f.replace(/\.js$/, '.mjs'));
  fs.writeFileSync(to, read(f));
  return import(pathToFileURL(to).href);
}
const soon = () => new Promise((r) => setTimeout(r, 5));

// A browser's session history, as far as nav.js uses it; `outside` counts the times Back left the site.
function browser(url = 'https://t/') {
  const ls = [];
  const list = [{ state: null, url }]; let i = 0;
  const win = {
    outside: 0, pushes: 0, list,
    location: { get href() { return list[i].url; } },
    addEventListener(t, fn) { if (t === 'popstate') ls.push(fn); },
    history: {
      get state() { return list[i].state; },
      pushState(s, _t, u) { win.pushes += 1; list.length = i + 1; list.push({ state: s, url: u }); i += 1; },
      replaceState(s, _t, u) { list[i] = { state: s, url: u || list[i].url }; },
      go(n) { setTimeout(() => { if (i + n < 0) { win.outside += 1; return; } i += n; for (const fn of ls) fn({ state: list[i].state }); }, 0); },
    },
    press: async () => { win.history.go(-1); await soon(); },
    get at() { return i; },
  };
  return win;
}
// An app with the same rules as app.js: a table is one deep, a side screen one more, the enlarged cartoon one more
async function app(win) {
  const { startNav } = await load('nav.js');
  const a = { screen: 'home', table: false, zoom: false, asked: 0 };
  const depth = () => (a.screen === 'home' ? 0 : a.screen === 'game' || !a.table ? 1 : 2) + (a.zoom ? 1 : 0);
  const back = () => { if (a.zoom) a.zoom = false; else if (a.screen === 'game') a.asked += 1; else a.screen = a.table ? 'game' : 'home'; a.nav.sync(); };
  a.nav = startNav({ depth, back }, win);
  a.show = async (o) => { Object.assign(a, o); a.nav.sync(); await soon(); };
  return a;
}

test('Back: a side screen and the enlarged cartoon each close on their own press, and only then is the site left', async () => {
  const w = browser(); const a = await app(w);
  for (const s of ['host', 'join', 'howto', 'gallery']) {
    await a.show({ screen: s }); assert.equal(w.at, 1);
    await w.press(); assert.equal(a.screen, 'home'); assert.equal(w.at, 0);
  }
  await a.show({ screen: 'gallery' }); await a.show({ zoom: true }); assert.equal(w.at, 2);
  await w.press(); assert.deepEqual([a.zoom, a.screen, w.at], [false, 'gallery', 1]);
  await w.press(); assert.equal(a.screen, 'home');
  assert.equal(w.outside, 0);
  await w.press(); assert.equal(w.outside, 1);
});

test('Back: the on-screen Back takes its entry off, so no press is wasted', async () => {
  const w = browser(); const a = await app(w);
  await a.show({ screen: 'join' }); await a.show({ screen: 'home' });
  assert.equal(w.at, 0); assert.equal(a.asked, 0);
});

test('Back: at a table it never leaves, however often; the address stays the room’s', async () => {
  const w = browser(); const a = await app(w);
  await a.show({ screen: 'host' });
  w.history.replaceState(null, '', 'https://t/g/ABCD');   // the connection code puts the room in the address, and knows nothing of nav.js
  await a.show({ screen: 'game', table: true });
  for (let k = 1; k <= 4; k++) { await w.press(); assert.equal(a.asked, k); assert.equal(a.screen, 'game'); assert.equal(w.location.href, 'https://t/g/ABCD'); }
  assert.equal(w.outside, 0); assert.ok(w.list.length <= 2, 'the history does not grow');
  await a.show({ screen: 'gallery' }); await w.press();
  assert.deepEqual([a.screen, w.location.href], ['game', 'https://t/g/ABCD']);
  await a.show({ screen: 'gallery', zoom: true });         // the game starts under the Gallery and the enlarged cartoon
  await a.show({ screen: 'game', zoom: false }); assert.equal(w.at, 1);
  w.history.replaceState(null, '', 'https://t/');          // left the table: the address is cleared first
  await a.show({ screen: 'home', table: false });
  assert.deepEqual([w.at, w.location.href], [0, 'https://t/']);
});

test('Back: after a reload at a table the first press still finds the table', async () => {
  const w = browser('https://t/g/ABCD'); w.history.pushState({ cc: 1 }, '', 'https://t/g/ABCD');
  const a = await app(w);
  await a.show({ screen: 'game', table: true });
  await w.press(); await w.press(); await w.press();
  assert.deepEqual([a.asked, a.screen, w.outside], [3, 'game', 0]);
});

test('wake lock: taken for a game, taken again after the page was hidden or a tap, let go in the lobby, silent without it', async () => {
  const on = {}; const locks = []; let refuse = true;
  const lock = () => { const l = { on: true, addEventListener(_t, f) { l.gone = f; }, async release() { l.on = false; l.gone(); } }; locks.push(l); return l; };
  const doc = { hidden: false, addEventListener(t, f) { on[t] = f; } };
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const nav = (v) => Object.defineProperty(globalThis, 'navigator', { value: v, configurable: true });
  globalThis.document = doc;
  try {
    nav({});
    const { keepAwake } = await load('wake.js');
    keepAwake(true); await soon(); keepAwake(false);
    nav({ wakeLock: { async request() { if (refuse) throw new Error('needs a tap'); return lock(); } } });
    await on.click(); assert.equal(locks.length, 0, 'nothing is asked for outside a game');
    keepAwake(true); await soon(); assert.equal(locks.length, 0);
    refuse = false; await on.click(); assert.equal(locks.filter((l) => l.on).length, 1);
    await on.click(); assert.equal(locks.length, 1, 'one is enough');
    locks[0].release(); doc.hidden = true; await on.visibilitychange(); assert.equal(locks.length, 1);
    doc.hidden = false; await on.visibilitychange(); assert.equal(locks.filter((l) => l.on).length, 1);
    keepAwake(false); await soon(); assert.equal(locks.filter((l) => l.on).length, 0);
  } finally { delete globalThis.document; if (had) Object.defineProperty(globalThis, 'navigator', had); }
});

test('style: app.js and style.css agree on the turn’s times and colors, and the turn never blends the two', () => {
  const css = read('style.css'), js = read('app.js');
  const ms = (k) => Number(js.match(new RegExp(`${k} = (\\d+)`))[1]);
  assert.match(css, new RegExp(`\\.takeover\\.cc::after \\{[^}]*cc-turn \\d+ms [\\w-]+ calc\\(var\\(--t, 0ms\\) \\+ ${ms('TURN_MS')}ms\\)`));
  assert.match(css, new RegExp(`\\.takeover\\.cc \\.take-text \\{[^}]*\\+ ${ms('FLIP_TEXT_MS')}ms`));
  assert.match(css, new RegExp(`\\.takeover\\.cc \\.take-note \\{[^}]*\\+ ${ms('FLIP_NOTE_MS')}ms`));
  assert.match(css, new RegExp(`\\.takeover\\.real \\.real-show \\{[^}]*\\+ ${ms('REAL_TEXT_MS')}ms`));
  assert.doesNotMatch(css.match(/@keyframes cc-turn \{.*\}/)[0], /background|color|opacity/);
  const theme = js.match(/const THEME = \{([^}]*)\}/)[1];
  for (const [, k, v] of theme.matchAll(/(\w+): '(#\w+)'/g)) assert.match(css, new RegExp(`--${k}: ${v}`));
});

test('style: no list step sets a caption under 15 px', () => {
  const css = read('style.css');
  const sizes = [...css.matchAll(/--(?:tight-)?cap: ([\d.]+)px/g)].map((m) => Number(m[1]));
  assert.ok(sizes.length > 6 && Math.min(...sizes) >= 15, sizes.join());
});

test('every module a page asks for is in the import map, so a new build is never mixed with an old one', () => {
  const map = JSON.parse(read('index.html').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  for (const f of fs.readdirSync(PUB).filter((x) => x.endsWith('.js') && map['/' + x])) {
    for (const [, dep] of read(f).matchAll(/^import .* from '\.\/([\w/]+\.js)';/gm)) assert.ok(map['/' + dep], `${f} → ${dep}`);
  }
});
