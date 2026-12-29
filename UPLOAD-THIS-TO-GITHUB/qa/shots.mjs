// qa/shots.mjs — screenshot every fixture at the four phone viewports and check the play screens.
// Usage: node qa/shots.mjs [fixtureFilter]
// Not run in a browser since the Dec 29 changes (the rebuilt reveal, one framed winner a night, the picked/placed wording, the
// tighter lists): written to the new fields and strings and checked with `node --check` only.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const pub = path.join(root, 'public');
const out = path.join(here, 'shots');
if (!filterArg()) fs.rmSync(out, { recursive: true, force: true });   // F10: a full run starts clean, so no stale shot outlives the fixture that made it
fs.mkdirSync(out, { recursive: true });
function filterArg() { return process.argv[2] || ''; }

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(pub, p);
  if (!file.startsWith(pub) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

const VIEWPORTS = [[360, 640], [375, 667], [390, 844], [430, 932]];
const PLAY = new Set(['write', 'read', 'bets', 'drop', 'steal', 'stolen', 'flip', 'late', 'closed', 'real', 'votes', 'scores']);
const filter = process.argv[2] || '';

// Read fixture names from the module (it is plain ESM).
const { fixtures } = await import(path.join(pub, 'dev', 'fixtures.js'));
const names = Object.keys(fixtures).filter((n) => n.includes(filter));

const launchOpts = { headless: true };
for (const exe of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
  if (fs.existsSync(exe)) { launchOpts.executablePath = exe; break; }
}
let browser;
try { browser = await chromium.launch(launchOpts); } catch (e) { browser = await chromium.launch({ headless: true }); }

const failures = [];
const rows = [];
for (const name of names) {
  for (const [w, hgt] of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message || e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const extra = fixtures[name].params ? '&' + fixtures[name].params : '';
    await page.goto(`http://127.0.0.1:${port}/dev/index.html?fixture=${name}&w=${w}&h=${hgt}&bare=1${extra}`);
    const frameEl = await page.waitForSelector('iframe');
    const frame = await frameEl.contentFrame();
    await frame.waitForSelector('#app > *', { timeout: 10000 }).catch(() => {});
    await frame.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; })));
    }).catch(() => {});
    // flip_red and real_wait are the takeovers' first beat (red; "The real caption is"): their animations are held at the start
    const early = name === 'flip_red' || name === 'real_wait';
    if (early) await frame.evaluate(() => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = 0; } });
    await page.waitForTimeout(name === 'howto' ? 2600 : early ? 100 : 1400);
    const file = path.join(out, `${name}_${w}x${hgt}.png`);
    await page.screenshot({ path: file });

    const fx = fixtures[name];
    const phase = fx.game ? fx.game.phase : fx.screen;
    const problems = [];
    const fixed = PLAY.has(phase) || phase === 'howto' || (phase === 'ending' && fx.game.step >= 2);   // the vote and the last screen do not scroll
    {
      const r = await frame.evaluate((early) => {
        const se = document.scrollingElement;
        const over = se.scrollHeight - window.innerHeight;
        const els = [...document.querySelectorAll('button, a, input, [role=button]')]
          .filter((e) => !e.disabled || e.tagName === 'INPUT')
          .map((e) => {
            // clip to the nearest scroll container (the caption list may scroll internally)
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
        // A list set tighter (data-tight, app.js `tighten`) gives the dealer's steal chips 34 px of height from its third step
        const tight = Number((document.querySelector('.screen.play') || { dataset: {} }).dataset.tight) || 0;
        const small = els.filter((x) => (x.full.height < (tight >= 3 && x.e.classList.contains('chip-tap') ? 34 : 44) || x.full.width < 44) && !x.e.classList.contains('cap-tap') && !x.e.classList.contains('chipset'))
          .map((x) => `${x.e.tagName.toLowerCase()}.${x.e.className.split(' ')[0]} ${Math.round(x.r.width)}×${Math.round(x.r.height)}`);
        const off = els.filter((x) => x.r.bottom > window.innerHeight + 1 || x.r.top < -1).map((x) => x.e.className.split(' ')[0]);
        // Nothing in the column may be pushed past the bottom of the screen, text included (the screen clips, it never scrolls)
        for (const el of document.querySelectorAll('.action > *, .howto-foot, .strip')) {
          const b = el.getBoundingClientRect();
          if (b.height > 0 && b.bottom > window.innerHeight + 1 && getComputedStyle(el).overflowY !== 'auto') off.push('cut:' + (el.className.split(' ')[0] || el.tagName.toLowerCase()));
        }
        // The print fills the figure: when it is height-limited, no more than ~40 px of paper may sit between it and the list
        let gap = null;
        const print = document.querySelector('.figure .print'), action = document.querySelector('.action'), fig = document.querySelector('.figure');
        if (print && action && fig && print.offsetWidth) {
          const pr = print.getBoundingClientRect(), fr = fig.getBoundingClientRect();
          const widthLimited = pr.width >= fr.width - 2;
          if (!widthLimited) gap = Math.round(action.getBoundingClientRect().top - pr.bottom);
        }
        // Lists (C3): every caption row shows whole, or the list ends in an honest "n more below" cue; never a silent cut.
        // The votes and the points (Dec 29): the same rule, by each row's last line of text.
        const lists = [];
        for (const ul of document.querySelectorAll('.caps, .votes-list, .points-list')) {
          const box = ul.getBoundingClientRect();
          const cue = ul.querySelector('.more-cue');
          const cueH = cue ? cue.offsetHeight : 0;
          const rows = [...ul.children].filter((li) => li !== cue);
          const hidden = rows.filter((li) => (li.querySelector('.cap-body, .by, .name') || li).getBoundingClientRect().bottom > box.bottom - cueH + 1).length;
          const cueText = cue ? cue.textContent.trim() : '';
          if (hidden && !/^\d+ more below$/.test(cueText)) lists.push(`${ul.className.split(' ')[0]}: ${hidden} rows cut with no cue ("${cueText}")`);
          if (!hidden && cueText) lists.push(`a cue with nothing hidden ("${cueText}")`);
          if (hidden && cueText && parseInt(cueText, 10) !== hidden) lists.push(`cue says ${cueText}, ${hidden} hidden`);
        }
        // The eight-player list on a short phone gives up the figure (C3): the print is hidden and "See the cartoon" shows
        const caps = document.querySelector('.caps');
        if (caps && caps.querySelectorAll('li:not(.more-cue)').length >= 5) {
          const fig = document.querySelector('.figure');
          const see = document.querySelector('.strip .see');
          const pr = document.querySelector('.figure .print');
          const stamp = !pr || pr.getBoundingClientRect().height < 200;
          if (fig && fig.offsetHeight > 0 && caps.scrollHeight > caps.clientHeight + 1 && (window.innerHeight <= 700 || stamp)) lists.push('the list scrolls while a stamp-sized print still shows');
          if (pr && pr.offsetHeight > 0 && pr.getBoundingClientRect().height < 100) lists.push(`a ${Math.round(pr.getBoundingClientRect().height)} px print`);
          if (fig && fig.offsetHeight === 0 && !(see && see.offsetHeight > 0) && !document.querySelector('.leave-confirm')) lists.push('the print is hidden with no "See the cartoon"');   // the Leave question has the row to itself for its 4 s
        }
        // Dec 26 (owner): caption type — 20 px base, 18 px dense (≥ 6), 16 px only in the nine-row compact tier under 700 px;
        // 22 px on the dealer's Read. A list that would still scroll is set tighter by steps (Dec 29): 17, 16, 16, 15, 15 px, never less
        const type = [];
        for (const ul of document.querySelectorAll('.caps')) {
          const t = ul.querySelector('.cap-text'); if (!t) continue;
          const fs = parseFloat(getComputedStyle(t).fontSize);
          const screen = ul.closest('.screen');
          const want = tight ? [17, 16, 16, 15, 15][tight - 1] : screen.classList.contains('read-dealer') ? 22 : screen.classList.contains('many') && window.innerHeight <= 700 ? 16 : ul.classList.contains('dense') || (ul.classList.contains('stage') && window.innerHeight <= 700) ? 18 : 20;
          if (fs < want) type.push(`caption ${fs}px (want ≥ ${want})`);
        }
        // The reveal (Dec 29). The Closed Caption heads every list, red while hidden, green once turned. Colors: style.css :root.
        const RED = 'rgb(179, 32, 27)', GREEN = 'rgb(27, 107, 56)', GOLD = 'rgb(240, 194, 75)', NIGHT = 'rgb(20, 20, 20)';
        const px = (el) => parseFloat(getComputedStyle(el).fontSize);
        for (const ul of document.querySelectorAll('.caps')) {
          const fd = ul.querySelector('li.facedown');
          if (!fd) { type.push('no Closed Caption in the list'); continue; }
          if (fd !== ul.firstElementChild) type.push('the Closed Caption is not first in the list');
          const bg = getComputedStyle(fd).backgroundColor, want = fd.classList.contains('hidden') ? RED : GREEN;
          if (bg !== want) type.push(`the Closed Caption is ${bg}, not ${want}`);
        }
        const phase = (document.querySelector('.screen.play') || { dataset: {} }).dataset.phase;
        const over2 = document.querySelector('.screen.takeover');
        if (over2) {   // full screen: one caption, big, on its own color; the dealer's button or the waiting line in reach
          const cc = over2.classList.contains('cc');
          // The Closed Caption's red is ::before; its green is ::after, which comes down over it like a blind (scaleY 0 → 1)
          const blind = getComputedStyle(over2, '::after'), down = blind.transform === 'none' || blind.transform === 'matrix(1, 0, 0, 1, 0, 0)';
          const bg = cc && down ? blind.backgroundColor : getComputedStyle(over2, '::before').backgroundColor;
          const want = cc ? (early ? RED : GREEN) : NIGHT;
          if (bg !== want) type.push(`the takeover is ${bg}, not ${want}`);
          const label = over2.querySelector('.take-label'), text = over2.querySelector('.take-text');
          if (!label || !text || !text.textContent.trim()) type.push('the takeover has no label or no caption');
          else {
            if (text.scrollWidth > text.clientWidth + 1) type.push('the takeover caption is wider than the screen');
            if (px(text) < (cc ? 27 : 21)) type.push(`takeover caption ${px(text)}px`);
            if (!cc && getComputedStyle(label).color !== GOLD) type.push('the real caption’s label is not gold');
            if (!early && Number(getComputedStyle(text.closest('.real-show') || text).opacity) < 1) type.push('the takeover caption has not appeared');
          }
          const pr = over2.querySelector('.figure .print');
          if (cc && pr && pr.offsetHeight > 0) type.push('a cartoon on the turned Closed Caption');
          if (!cc && (!pr || pr.offsetHeight < 140)) type.push(`the real caption’s cartoon is ${pr ? pr.offsetHeight : 0}px`);
        }
        if (phase === 'real' || phase === 'votes' || phase === 'scores') {
          const sc = document.querySelector('.screen.play');
          if (!(phase === 'votes' ? /^[0-6]$/ : /^[0-5]$/).test(sc.dataset.fit || '')) type.push(`no data-fit on ${phase}`);
          const act = sc.querySelector('.action');
          if (act && act.scrollHeight > act.clientHeight + 1) type.push(`the ${phase} column overflows at fit ${sc.dataset.fit}`);
        }
        const vl = document.querySelector('.votes-list');
        if (vl) {
          const n = [...vl.querySelectorAll('li:not(.more-cue)')].map((li) => ({ n: Number(li.querySelector('.n b').textContent), real: li.classList.contains('real'), beat: li.classList.contains('beat') && /Beat the real one/.test(li.textContent), bg: getComputedStyle(li).backgroundColor }));
          const real = n.filter((x) => x.real);
          if (real.length !== 1 || real[0].bg !== NIGHT) type.push(`the real row: ${JSON.stringify(real)}`);
          if (n.some((x, i) => i && n[i - 1].n < x.n)) type.push('the votes do not run most first');
          if (real.length === 1 && n.some((x) => !x.real && x.beat !== (x.n > real[0].n))) type.push('"Beat the real one" is not "more votes than the real one"');
          if (px(vl.querySelector('.cap-text')) < 15) type.push(`votes caption ${px(vl.querySelector('.cap-text'))}px`);
        }
        if (phase === 'scores') {
          const hero = document.querySelector('.hero .hero-name');
          if (!hero || px(hero) < 28) type.push(`the round’s winner is ${hero ? px(hero) + 'px' : 'missing'}`);
          if (!document.querySelector('.points-list li:not(.th):not(.more-cue)')) type.push('no points list');
        }
        // The ending (Dec 29): the vote between the best two or three, then the one that is framed
        const end = document.querySelector('.screen.ending');
        if (end) {
          const head = (end.querySelector('.head .wordmark') || {}).textContent, votes = end.querySelectorAll('.vote-list button').length, cards = end.querySelectorAll('.framed-card').length;
          if (end.classList.contains('vote')) {
            if (head !== 'Which one gets framed?' || votes < 2 || votes > 3) type.push(`the vote: "${head}", ${votes} fakes`);
            if (end.querySelector('.foot .btn')) type.push('a button under the vote');
          } else if (end.classList.contains('fixed')) {
            const framed = head === 'Framed tonight', best = !!end.querySelector('.framed-card.best');
            if (votes || cards !== 1 || framed === best || (!framed && head !== 'Closed Caption')) type.push(`the last screen: "${head}", ${cards} cards${best ? ', the best fake' : ''}`);
          } else if (head !== 'The verdicts') type.push(`the first ending screen: "${head}"`);
        }
        // Leave (Dec 26): on every in-room screen, a 44 px target that never overlaps the round label, the headline or the clock
        const leave = document.querySelector('.leave, .leave-confirm');
        const inRoom = document.querySelector('.screen.play:not(.howto), .screen.lobby, .screen.ending');
        if (inRoom && !leave) type.push('no Leave control');
        if (leave && leave.classList.contains('leave')) {
          const lb = leave.getBoundingClientRect();
          if (lb.width < 44 || lb.height < 44) type.push(`Leave target ${Math.round(lb.width)}×${Math.round(lb.height)}`);
          for (const el of document.querySelectorAll('.strip .strip-label, .strip .clock, .strip .headline, .strip .message, .strip .net, .strip .in-hand, .head .wordmark')) {
            const b = el.getBoundingClientRect(); if (!b.width) continue;
            const x = Math.min(lb.right, b.right) - Math.max(lb.left, b.left), y = Math.min(lb.bottom, b.bottom) - Math.max(lb.top, b.top);
            if (x > 1 && y > 1) type.push(`Leave overlaps .${el.className.split(' ')[0]}`);
          }
        }
        if (leave && leave.classList.contains('leave-confirm') && !/Leave the table\?/.test(leave.textContent)) type.push('the confirm has no question');
        // Bets, Late and the closed board: the instruction is in the strip, whole (never clipped), and the strip's height is reserved
        const instruct = document.querySelector('.strip .instruct');
        if ((phase === 'bets' || phase === 'late' || phase === 'closed') && !document.querySelector('.howto')) {
          if (!instruct || !instruct.textContent.trim()) type.push('no instruction in the strip');
          else {
            const sb = instruct.closest('.strip').getBoundingClientRect(), ib = instruct.getBoundingClientRect();
            if (ib.bottom > sb.bottom + 1) type.push('the instruction runs past the strip');
            if (!instruct.closest('.strip').style.minHeight) type.push('the strip height is not reserved');
            if (parseFloat(getComputedStyle(instruct).fontSize) < 19) type.push(`instruction ${getComputedStyle(instruct).fontSize}`);
            if (getComputedStyle(instruct).color !== 'rgb(20, 20, 20)') type.push('the instruction is not ink');
          }
          if (document.querySelector('.tray .hint')) type.push('a hint still in the tray');
        }
        return { over, overlaps, small, off, gap, lists, type };
      }, early);
      for (const t of r.type) problems.push(t);   // type, Leave and the betting instruction: every screen
      if (fixed) {   // the fixed play screens: nothing scrolls, nothing is cut, nothing overlaps
        for (const l of r.lists) problems.push(l);
        if (r.gap != null && r.gap > 40) problems.push(`gap ${r.gap}px under the print`);
        if (r.over > 0) problems.push(`overflow ${r.over}px`);
        if (r.overlaps.length) problems.push(`overlap ${r.overlaps.join(', ')}`);
        if (r.off.length) problems.push(`offscreen ${r.off.join(', ')}`);
        if (r.small.length) problems.push(`small ${r.small.join(', ')}`);
      } else if (r.overlaps.length) problems.push(`overlap ${r.overlaps.join(', ')}`);
    }
    if (errors.length) problems.push(`console: ${errors[0].slice(0, 80)}`);
    rows.push({ name, vp: `${w}x${hgt}`, ok: problems.length === 0, problems });
    if (problems.length) failures.push({ name, vp: `${w}x${hgt}`, problems });
    await ctx.close();
  }
  process.stdout.write('.');
}
await browser.close();
server.close();

console.log(`\n${rows.length} shots in qa/shots/`);
if (failures.length) {
  console.log('\nFailures:');
  console.log('fixture'.padEnd(20) + 'viewport'.padEnd(10) + 'problem');
  for (const f of failures) console.log(f.name.padEnd(20) + f.vp.padEnd(10) + f.problems.join('; '));
  process.exitCode = 1;
} else console.log('No failures.');
