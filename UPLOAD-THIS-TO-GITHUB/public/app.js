// app.js — state → screen. One View in, one screen out. Screens as functions returning DOM.
import { mountCartoon, freezeCartoon, imageUrl } from './living.js';
import * as net from './net.js';
import { renderGallery } from './gallery.js';
import { startHowto, stopHowto } from './howto.js';
import { openZoom } from './zoom.js';
import { shareFramed, shareBest, shareNight, prewarmShare } from './share.js';
import { roomFromPage, coverCard } from './room.js';

const COLORS = ['#7A1E1E', '#1F3A5F', '#3F5A36', '#9A6B1E', '#5A2E5A', '#3B4A54', '#A24A1F', '#1F5F5A'];
const ROOT = document.getElementById('app');
const LIVE = document.getElementById('live');
const BUILD = window.CC_BUILD || '';

export const S = {
  route: 'home',          // home | join | host | gallery | howto | game
  view: null, you: null,
  staged: [], stagedKey: null,     // staged bet chips and the phase/round they belong to
  error: null, busy: false,
  typo: null, draft: '',
  demo: false,            // rendering scripted views (How to play): no network
  demoTap: null,          // How to play: called after a demo tap on the bet list
  lastTap: {},            // same-control debounce (400 ms)
  screenKey: null,        // route + phase of the screen on show (the fade plays on a change only)
  stepKey: null, stepAt: 0,   // the dealer's Next is held 500 ms after every step change (C12, REVIEW2_ENG 4)
  netDown: 0,             // when the socket closed (0 = up); "Reconnecting…" shows after 2 s (S10)
};

// ---------- tiny DOM helpers ----------
// Everything is text: h() never sets innerHTML, so a name or a caption can never be markup.
export function h(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'style') n.style.cssText = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    n.appendChild(typeof kid === 'string' || typeof kid === 'number' ? document.createTextNode(String(kid)) : kid);
  }
  return n;
}
const first = (name) => (name || '').trim().split(/\s+/)[0] || 'Someone';
export function listNames(names) {
  const n = names.slice();
  if (n.length === 0) return '';
  if (n.length === 1) return n[0];
  if (n.length === 2) return `${n[0]} and ${n[1]}`;
  return `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}
const poss = (f) => (f.endsWith('s') ? `${f}’` : `${f}’s`);
const now = () => (S.demo ? S.demoNow || Date.now() : net.serverNow());

function send(msg) { if (!S.demo) return net.send(msg); return null; }
const refresh = () => { if (S.route !== 'howto') render(); else if (S.demoTap) S.demoTap(); };
function go(route) { S.route = route; if (route !== 'howto') stopHowto(); render(); }
// A second tap on the same control within 400 ms is the same tap (REVIEW_ENG 3).
function once(key, fn) {
  const t = Date.now();
  if (S.lastTap[key] && t - S.lastTap[key] < 400) return;
  S.lastTap[key] = t; fn();
}
// C12: a dealer's / host's step button is disabled for 500 ms after every step change, so the second tap of a quick double
// tap cannot advance the next step. The button keeps its look (`hold`); only the tap is refused. onTick lifts it.
const HOLD_MS = 500;
const HOLD_REAL_MS = 1500;   // the real caption's reveal step holds the dealer's Next longer: the table reads it (owner, Dec 26)
function holdAttrs(g) {
  const real = g && g.phase === 'reveal' && g.captions && (shownCaption(g) || {}).real;
  const until = S.stepAt + (real ? HOLD_REAL_MS : HOLD_MS);
  if (S.demo || now() >= until) return {};
  return { disabled: true, class: 'btn btn-primary hold', 'data-enable-at': until };
}
function StepBtn(g, label, onclick, attrs = {}) {
  // A button disabled for its own reason (R7: the vote is open) gets no hold, so onTick never re-enables it (REVIEW3_GAME 1).
  const hold = attrs.disabled ? {} : holdAttrs(g);
  return Primary(label, onclick, Object.assign({}, attrs, hold, attrs.disabled ? { disabled: true } : {}));
}

// ---------- lookups ----------
const G = () => S.view;
const me = () => (G() ? G().players.find((p) => p.id === S.you) : null);
const byId = (pid) => (G() ? G().players.find((p) => p.id === pid) : null);
// The name a phone shows: the server's displayName (R15: "Sam B." / "Sam 2" when two Sams sit down), else the first name.
function shownName(p) {
  if (!p) return 'Someone';
  if (p.displayName) return p.displayName;
  const f = first(p.name);
  const twins = G() ? G().players.filter((q) => q.id !== p.id && first(q.name) === f) : [];
  return twins.length ? (p.name || f).trim() : f;
}
const nameOf = (pid) => shownName(byId(pid));
const colorOf = (pid) => { const p = byId(pid); return COLORS[p ? p.color % 8 : 0]; };
const isDealer = () => G().dealerId === S.you;
const isHost = () => G().hostId === S.you;
const dealerName = () => nameOf(G().dealerId);
const seated = (g) => g.players.filter((p) => !p.gone);
function nextDealerId(g) {
  if (g.nextDealerId) return g.nextDealerId;
  const s = seated(g); const i = s.findIndex((p) => p.id === g.dealerId);
  return s.length ? s[(i + 1) % s.length].id : null;
}
function lastRound(g) {
  if (typeof g.lastRound === 'boolean') return g.lastRound;
  if (g.settings && g.settings.length === 'to20') return g.players.some((p) => p.score >= 20);
  const s = seated(g); const i = s.findIndex((p) => p.id === g.dealerId);
  return g.lap >= g.laps && i === s.length - 1;
}

// ---------- render root ----------
let tick = null;
export function render() {
  const active = document.activeElement;
  const keep = active && active.id && ROOT.contains(active)
    ? { id: active.id, value: active.value, s: active.selectionStart, e: active.selectionEnd } : null;
  const oldPrint = ROOT.querySelector('.print[data-cartoon]');
  if (S.route === 'game' && G()) {
    const sk = `${G().code}:${G().round}:${G().phase}:${G().step}:${G().flipped ? 1 : 0}`;
    if (sk !== S.stepKey) { S.stepKey = sk; S.stepAt = now(); }
  }

  let screen;
  switch (S.route) {
    case 'home': screen = Home(); break;
    case 'join': screen = Join(false); break;
    case 'host': screen = Join(true); break;
    case 'gallery': screen = Gallery(); break;
    case 'howto': screen = Howto(); break;
    default: screen = G() ? Game(oldPrint) : Home();
  }
  const key = `${S.route}:${S.route === 'game' && G() ? G().phase + (G().phase === 'ending' ? ':' + endingKind(G()) : '') : ''}`;
  if (key !== S.screenKey) { screen.classList.add('enter'); S.screenKey = key; }
  ROOT.replaceChildren(screen);
  document.body.dataset.route = S.route;
  fitPlay(screen);

  if (keep) {
    const el2 = document.getElementById(keep.id);
    if (el2 && 'value' in el2) {
      if (el2.value !== keep.value && el2.dataset.keep !== 'no') el2.value = keep.value;
      el2.focus({ preventScroll: true });
      try { el2.setSelectionRange(keep.s, keep.e); } catch (e) { /* not a text input */ }
    }
  }
  fitLists();
  announce();
  clearInterval(tick); tick = null;
  onTick();
  // The 250 ms tick runs only on a screen that has something to update (REVIEW2_ENG 12)
  if (ROOT.querySelector('[data-clock], [data-enable-at], [data-hide-at]')) tick = setInterval(onTick, 250);
}

// Layout decisions that need the screen measured (shared with the How to play demo, which mounts renderPlay itself).
// - Scores: a print under 200 px would be a stamp; drop it and start the column at the top (REVIEW_DESIGN 3, C5).
//   The keepsake (the real caption) stays unless the column truly cannot fit it.
// - Eight players on a short phone (C3): with ≥ 7 captions and under 700 px the list gets the screen; the figure is hidden
//   and "See the cartoon" opens the zoom. Done here, not in CSS, so the rule is "would the list scroll?", not a guess.
// The print's size and the figure's size depend on each other (the figure's flex basis is the print; the print is fitted to
// the figure), so an adopted print carries the last screen's size into this one and the ResizeObserver converges later.
// Measure the converged layout now: size the print to nothing, let the column take its natural room, refit into what is left.
const LOOSE_MIN = 170;
function settlePrint(pr) {
  if (!pr || !pr._refit) return;
  pr.style.width = '0px'; pr.style.height = '0px';
  pr._refit();
}
function pinWrite(pr) {
  const screen = pr.closest('.screen'); const fig = pr.closest('.figure');
  if (!screen || !fig || screen.dataset.phase !== 'write' || !pr.offsetHeight || pr.style.visibility === 'hidden') return;
  const widthBound = pr.offsetWidth >= fig.clientWidth - 2;
  const slack = fig.clientHeight - pr.offsetHeight;
  if (widthBound && slack > 24) { fig.style.flex = `0 1 ${pr.offsetHeight + 2}px`; screen.style.setProperty('--write-slack', `${slack - 2}px`); }
}
// The two-row strip (Bets, Late, Drop, Steal, Flip): the instruction row changes with every tap and every phase. Its height
// is reserved once per round for the tallest line any of those phases can show (C15: one line by construction; two at 360
// for "One chip placed. Add another, or tap Place."), measured in a hidden copy of the strip, so the instruction never
// moves the print or the list (the no-shift rule) and the drawing's top edge holds from the bets to the last chips (C33).
function reserveStrip(screen, g) {
  const strip = screen.querySelector('.strip.two');
  if (!strip || !g || !TWO_ROW.has(g.phase)) return;
  const key = `${g.code}:${g.round}:${window.innerWidth}x${window.innerHeight}`;
  if (!(S.stripH && S.stripH.key === key)) {
    const probe = strip.cloneNode(false);
    probe.style.cssText = `position:absolute;left:0;top:0;width:${strip.clientWidth}px;visibility:hidden;pointer-events:none;min-height:0`;
    const label = h('p', { class: 'headline instruct' }, '');
    probe.append(h('div', { class: 'strip-row' }, TextBtn('Leave', null, { class: 'btn-text leave' }), h('span', { class: 'sc strip-label' }, 'Sam deals'), h('span', { class: 'clock' }, '')), label);
    screen.appendChild(probe);
    let max = 0;
    for (const line of stripLines(g)) { label.textContent = line; max = Math.max(max, probe.getBoundingClientRect().height); }
    probe.remove();
    S.stripH = { key, h: Math.ceil(max) };
  }
  strip.style.minHeight = S.stripH.h + 'px';
}
const TWO_ROW = new Set(['bets', 'late', 'drop', 'steal', 'flip']);
// C33: on a play phase whose print is width-bound (the drawing narrower than it is tall is height-bound and untouched), the
// figure is pinned to the print's height so the drawing's top edge sits under the strip and the paper collects under the
// action, as Write does. Betting screens keep their S3 pin; Reveal keeps its block.
const TOP_PIN = new Set(['read', 'drop', 'steal', 'flip']);
function pinTop(pr) {
  const screen = pr.closest('.screen'); const fig = pr.closest('.figure');
  if (!screen || !fig || !TOP_PIN.has(screen.dataset.phase) || screen.classList.contains('howto') || screen.classList.contains('full-list')) return;
  if (!pr.offsetHeight || pr.style.visibility === 'hidden') return;
  const widthBound = pr.offsetWidth >= fig.clientWidth - 2;
  const slack = fig.clientHeight - pr.offsetHeight;
  if (widthBound && slack >= 24) { fig.style.flex = `0 0 ${pr.offsetHeight + 2}px`; screen.classList.add('pinned-top'); fitLists(screen); }
}
export function fitPlay(screen) {
  autosize(screen.querySelector('textarea#caption'));
  if (screen.classList.contains('play') && !screen.classList.contains('howto')) reserveStrip(screen, G());
  fitLists(screen);
  // Write on a square card (REVIEW2_DESIGN 9): the print is width-bound and would float mid-figure; pin the figure to the
  // print's height so the field follows the drawing, and let the paper collect under the skip control as margin.
  if (screen.dataset.phase === 'write') {
    const pr = screen.querySelector('.figure .print');
    if (pr && !pr._pinWired) { pr._pinWired = true; pr.addEventListener('fit', () => pinWrite(pr)); }
    if (pr) pinWrite(pr);
  }
  // C33: the same for every width-bound print from Read to the flip (after the list decisions below; see the end of fitPlay)
  const topPr = TOP_PIN.has(screen.dataset.phase) ? screen.querySelector('.figure .print') : null;
  if (topPr && !topPr._topWired) { topPr._topWired = true; topPr.addEventListener('fit', () => pinTop(topPr)); }
  // Scores (C5): the print shows only when it is a print (≥ 170 px tall: a spot illustration over the keepsake, not a stamp);
  // it is the first thing to go, the keepsake the last.
  const loose = screen.querySelector('.figure.loose .box');
  const loosePrint = loose && loose.querySelector('.print');
  const printTooSmall = () => {
    if (!loose) return false;
    settlePrint(loosePrint);
    return loose.clientHeight < LOOSE_MIN || !loosePrint || loosePrint.style.visibility === 'hidden' || loosePrint.offsetHeight < LOOSE_MIN;
  };
  const dropPrint = () => { if (!screen.classList.contains('no-print')) { screen.classList.add('no-print'); fitLists(screen); } };
  const keep = screen.querySelector('.action > .keepsake');
  const rl = screen.querySelector('.round-list');
  const shownRows = () => {
    if (!rl) return 99;
    const box = rl.getBoundingClientRect(); const cue = rl.querySelector('.more-cue'); const cueH = cue ? cue.offsetHeight : 0;
    const rows = [...rl.querySelectorAll('li:not(.more-cue)')];
    return rows.length - rows.filter((li) => li.getBoundingClientRect().bottom > box.bottom - cueH + 1).length;   // whole rows, rule included
  };
  const fakesN = rl ? rl.querySelectorAll('li:not(.more-cue)').length : 0;
  const threeRows = () => {   // the height "This round" needs for its label, three rows and the cue
    const rows = [...rl.querySelectorAll('li:not(.more-cue)')].slice(0, 3);
    return Math.ceil(rows[rows.length - 1].getBoundingClientRect().bottom - rl.getBoundingClientRect().top + 24 + 2);
  };
  if (loose && printTooSmall() && rl && fakesN > 3) {
    // A list at full length may be what keeps the print under 200 px: hold the list at three rows (it scrolls, with the cue)
    // and see whether the print is a print then; if not, the list has its length back and the print goes.
    rl.style.maxHeight = threeRows() + 'px'; fitLists(screen);
    if (printTooSmall()) { rl.style.maxHeight = ''; fitLists(screen); }
  }
  if (printTooSmall()) dropPrint();
  // The column is the flex child that clips: a column taller than its box is an overflow the screen's own scrollHeight misses
  const actEl = screen.querySelector('.action');
  const overflows = () => screen.scrollHeight > screen.clientHeight + 1 || (actEl && actEl.scrollHeight > actEl.clientHeight + 1);
  const squeezed = () => (rl && fakesN >= 3 && shownRows() < 3) || overflows();
  if (squeezed() && loose) { dropPrint(); if (printTooSmall()) dropPrint(); }
  // The keepsake is the real caption (owner, Dec 26: "make sure the real one is prominent"): before it goes, the list is held
  // at three rows (it scrolls, with the cue); the keepsake leaves only when the column still cannot hold the three rows
  if (squeezed() && keep && rl && fakesN > 3) { rl.style.maxHeight = threeRows() + 'px'; fitLists(screen); if (squeezed()) rl.style.maxHeight = ''; fitLists(screen); }
  // C11(b): the keepsake's by-line (who found it) goes before the keepsake itself does
  if (squeezed() && keep && keep.querySelector('.by')) { keep.querySelector('.by').remove(); fitLists(screen); }
  if (squeezed() && keep) { keep.remove(); fitLists(screen); }
  if (squeezed() && rl && fakesN >= 3) {
    // Still under three rows: give the list what three rows need (the column, not the list, takes the squeeze)
    rl.style.minHeight = threeRows() + 'px';
    fitLists(screen);
  }
  if (loose && printTooSmall()) dropPrint();   // the list may have taken the print's room
  // A list short by less than one row's padding (the last rule a few pixels under the fold) gets that remainder, not a cue (M1)
  if (rl && !rl.style.maxHeight) {
    const rows = [...rl.querySelectorAll('li:not(.more-cue)')];
    const need = rows.length ? Math.ceil(rows[rows.length - 1].getBoundingClientRect().bottom - rl.getBoundingClientRect().top + rl.scrollTop) : 0;   // the rows, rule included, no cue
    const short = need - rl.clientHeight;
    if (short > 0 && short <= 24) {
      const was = rl.style.minHeight;
      rl.style.minHeight = need + 'px'; fitLists(screen);
      if (overflows()) { rl.style.minHeight = was; fitLists(screen); }   // no room: the honest cue stays
    }
  }
  const caps = screen.querySelector('.caps');
  const rowsN = caps ? caps.querySelectorAll('li:not(.more-cue)').length : 0;
  const howto = screen.classList.contains('howto');
  const play = screen.classList.contains('play');
  const phase = screen.dataset.phase;
  // REVIEW5_DESIGN M1: on Reveal the block holds the tallest step's height for the whole sequence, so the print never moves on Next
  const rv = phase === 'reveal' && play && !howto ? screen.querySelector('.action > .reveal') : null;
  const gr = G();
  if (rv && gr && gr.captions) {
    rv.style.minHeight = revealHeight(screen, gr) + 'px';
    const pr = screen.querySelector('.figure .print'); if (pr && pr._refit) pr._refit();
  }
  // The measured decisions below are made once per screen (room:round:phase at this viewport, row count) and reused by every
  // later render of it (a tap, a tick, a state update), so nothing jumps under the finger (REVIEW3_DESIGN M2, REVIEW4_DESIGN S3):
  // `cls` the full-list / whole-list class, `figH` the figure's pinned height.
  const g = G();
  const base = g ? `${g.code}:${g.round}:${g.phase}` : howto ? S.stagedKey : null;   // the demo keys by its own stagedKey
  const key = caps && play && base ? `${base}:${window.innerWidth}x${window.innerHeight}:${rowsN}` : null;
  const mem = key ? (S.listCls && S.listCls.key === key ? S.listCls : { key, cls: undefined, figH: null }) : null;
  if (mem) S.listCls = mem;
  if (caps && rowsN >= 7) screen.classList.add('many');
  // S3: on Bets and Late the staged rings live in a fixed column of every row (CaptionRow, `.caps.stage`), so a tap never
  // changes a row's height; the figure is pinned below so nothing else can move the print either.
  const betting = phase === 'bets' || phase === 'late';
  // B6: on the dealer's steal screen the whole board is in view — whenever the list would scroll, the print gives way
  // (the C3 full-list rule, any row count) and "See the cartoon" is in the strip
  if (caps && play && !howto && phase === 'steal' && g && g.dealerId === S.you && !screen.classList.contains('full-list')) {
    const see = screen.querySelector('.strip .see'); const pr = screen.querySelector('.figure .print');
    let cls = mem ? mem.cls : undefined;
    if (cls === undefined) { settlePrint(pr); cls = caps.scrollHeight > caps.clientHeight + 1 ? 'full-list' : null; }
    if (cls) { screen.classList.add(cls); if (see) see.hidden = false; }
    if (mem) mem.cls = cls;
    fitLists(screen);
  }
  if (caps && rowsN >= (howto ? 4 : 5) && play && !screen.classList.contains('full-list')) {
    const see = screen.querySelector('.strip .see');
    const short = window.innerHeight <= 700;
    const apply = (cls) => { if (cls) screen.classList.add(cls); if (cls === 'full-list' && see) see.hidden = false; };
    let cls = mem ? mem.cls : undefined;
    const pr = screen.querySelector('.figure .print');
    if (cls === undefined && howto && short && phase !== 'read') cls = 'full-list';   // the lesson: flat rule, no measuring (REVIEW4_DESIGN N4 measured and left: see CLIENT_NOTES)
    else if (cls === undefined && rowsN >= 7 && short) cls = 'full-list';                     // C3 at a full table, no stamp (S1)
    if (cls !== 'full-list') settlePrint(pr);   // an adopted print carries its old size; the cue below is measured against the settled one
    if (cls === undefined) {
      const scrolls = caps.scrollHeight > caps.clientHeight + 1;
      // A list that would scroll beside a stamp-sized print (under 200 px) gives up the print: under 700 px the list gets the
      // screen (C3; compact rows from seven captions), on a taller phone the print takes what the whole list leaves.
      const stamp = !pr || pr.getBoundingClientRect().height < 200;
      cls = null;
      if (scrolls && stamp) {
        // The list shows whole and the print takes what is left; when that is a stamp (under 170 px: the cartoon is the star
        // or it is one tap away, Dec 26) or the whole list cannot fit, the figure goes and the list gets the screen (C3).
        screen.classList.add('whole-list'); cls = 'whole-list';
        settlePrint(pr);   // zeroed first: a print still at its old size holds the box open and would be measured against itself
        const h2 = pr ? pr.getBoundingClientRect().height : 0;
        if (h2 < LOOSE_MIN || screen.scrollHeight > screen.clientHeight + 1) { screen.classList.remove('whole-list'); cls = 'full-list'; }
      }
    }
    apply(cls);
    if (mem) mem.cls = cls;
    fitLists(screen);   // the cue follows the new layout
  }
  // S3 / C14: on Bets and Late the figure is pinned at the height the first render gave it for the whole phase, placed or
  // not, so a tap that changes the column (the tray's line, a late chip arriving, the Place button going) is absorbed by
  // the column, never by the print. Nothing moves on Place.
  if (mem && betting && !screen.classList.contains('full-list')) {
    const fig = screen.querySelector('.figure'); const pr = fig && fig.querySelector('.print');
    if (fig && pr && pr.offsetHeight) {
      if (mem.figH == null) { settlePrint(pr); mem.figH = Math.round(fig.getBoundingClientRect().height); }
      fig.style.flex = `0 0 ${mem.figH}px`;
      if (pr._refit) pr._refit();
      fitLists(screen);
    }
  }
  if (topPr) pinTop(topPr);
  fitCardPrint(screen);
  narrowWait(screen);
  // D4: a list that scrolls is clipped at the last whole row's rule, so the cue's paper band never slices a by-line; the
  // remainder goes to the column (on Scores, above "deals next")
  if (rl && !howto) clipToRows(rl);
}
// F1: the print under the steal card. The card is first and pinned; the Flip's 48 px slot is in the column from the start
// (hidden until 2.5 s), so the figure is measured against the room both leave and nothing moves when the Flip appears. Under
// 170 px the drawing would be a stamp (LOOSE_MIN, the Scores rule) and the figure stays hidden. Decided once per phase at a
// viewport (S.cardFig), as the list decisions are, so a tick or a state update never resizes it.
function fitCardPrint(screen) {
  if (!screen.classList.contains('stolen-card')) return;
  const act = screen.querySelector('.action'); const card = act && act.querySelector(':scope > .steal-card');
  const fig = screen.querySelector('.figure'); const pr = fig && fig.querySelector('.print');
  if (!act || !card || !fig || !pr) return;
  const g = G();
  const key = g && !screen.classList.contains('howto') ? `${g.code}:${g.round}:stolen:${window.innerWidth}x${window.innerHeight}` : null;
  let hgt = key && S.cardFig && S.cardFig.key === key ? S.cardFig.h : null;
  if (hgt == null) {
    screen.classList.remove('card-print');
    const cs = getComputedStyle(act);
    const gap = parseFloat(cs.rowGap || cs.gap) || 12;
    const btn = act.querySelector(':scope > .btn');
    const room = act.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    hgt = Math.floor(room - card.offsetHeight - gap - (btn ? btn.offsetHeight + gap : 0));
    if (key && !(document.fonts && document.fonts.status !== 'loaded')) S.cardFig = { key, h: hgt };   // measured in the real face, or not kept
  }
  if (hgt >= LOOSE_MIN) {
    screen.style.setProperty('--card-print', hgt + 'px');
    screen.classList.add('card-print');
    if (pr._refit) pr._refit();
  } else screen.classList.remove('card-print');
}
function clipToRows(ul) {
  const cue = ul.querySelector('.more-cue');
  if (!cue || ul.scrollHeight <= ul.clientHeight + 1) return;
  const box = ul.getBoundingClientRect();
  const rows = [...ul.querySelectorAll('li:not(.more-cue)')];
  if (!rows.some((li) => rowBottom(li) > box.bottom + 1)) return;   // a hairline of sub-pixel overflow is not a cut row (the honest test, M1)
  const cueH = cue.offsetHeight || 24;
  const whole = rows.filter((li) => li.getBoundingClientRect().bottom <= box.bottom - cueH + 1);
  if (whole.length < 1 || whole.length === rows.length) return;
  const want = Math.floor(whole[whole.length - 1].getBoundingClientRect().bottom - box.top + ul.scrollTop + cueH);
  if (want < ul.clientHeight - 1) {
    const min = parseFloat(ul.style.minHeight) || 0;
    ul.style.maxHeight = Math.max(want, min) + 'px';
    fitLists(ul.closest('.screen') || ROOT);
  }
}

// The one live region: the plain line of the moment, nothing else (REVIEW_DESIGN 28, D11)
let lastAnnounced = '';
function announce() {
  if (!LIVE) return;
  const el = ROOT.querySelector('.message, .line, .deals-next');
  const text = el ? el.textContent.trim() : '';
  if (text !== lastAnnounced) { lastAnnounced = text; LIVE.textContent = text; }
}

// Clocks and time-gated controls update in place; no re-render.
function onTick() {
  if (document.hidden) return;
  const t = now();
  ROOT.querySelectorAll('[data-clock]').forEach((el) => {
    const end = Number(el.dataset.clock);
    const left = Math.max(0, Math.ceil((end - t) / 1000));
    el.textContent = fmtClock(left, el.dataset.fmt === 'mss');
    el.classList.toggle('urgent', left <= 10 && left > 0);
  });
  ROOT.querySelectorAll('[data-enable-at]').forEach((el) => {
    if (t >= Number(el.dataset.enableAt)) { el.disabled = false; el.removeAttribute('data-enable-at'); el.classList.add('shown'); }
  });
  let rerender = false;
  ROOT.querySelectorAll('[data-hide-at]').forEach((el) => {
    if (t >= Number(el.dataset.hideAt)) { el.remove(); rerender = true; }
  });
  if (rerender && S.route === 'game') render();
}
// B25: one clock shape on the writing clock (m:ss); the betting clocks are bare seconds
function fmtClock(s, mss) { return s >= 60 || mss ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}`; }
// The bottom of a row's text (the last caption line or credit), ignoring the row's bottom padding and rule
function rowBottom(li) {
  const t = li.querySelector('.by, .credit') || li.querySelector('.cap-text, .cap-body') || li;
  if (t !== li) return t.getBoundingClientRect().bottom;
  const r = li.getBoundingClientRect();
  return r.bottom - (parseFloat(getComputedStyle(li).paddingBottom) || 0);
}
export function fitLists(root = ROOT) {
  root.querySelectorAll('.caps, .round-list, .frame-list').forEach((ul) => {
    const fits = ul.scrollHeight <= ul.clientHeight + 1;
    ul.classList.toggle('fits', fits);
    const cue = ul.querySelector('.more-cue');
    if (!cue) return;
    // The honest cue: how many rows sit below the fold (cut rows count), until the list has been scrolled to its end (C3)
    const update = () => {
      const box = ul.getBoundingClientRect();
      const rows = [...ul.querySelectorAll('li:not(.more-cue)')];
      const cueH = cue.offsetHeight;
      // A row is "below" only when its text is cut, not when its bottom padding and rule sit under the fold (REVIEW3_DESIGN M1).
      // The cue itself takes 24 px of the box, so first ask whether any text would be cut with no cue at all; only then is a cue
      // due, and it counts the rows cut beside it.
      const cutBare = rows.some((li) => rowBottom(li) > box.bottom + 1);
      const below = cutBare ? rows.filter((li) => rowBottom(li) > box.bottom - cueH + 1).length : 0;
      const atEnd = ul.scrollTop + ul.clientHeight >= ul.scrollHeight - 2;
      cue.textContent = !fits && !atEnd && below > 0 ? `${below} more${ul.classList.contains('caps') ? ' below' : ''}` : '';
    };
    if (!ul._cueWired) { ul._cueWired = true; ul.addEventListener('scroll', update, { passive: true }); }
    update();
  });
}

// ---------- shared pieces ----------
function Head(title, back = 'home') {
  return h('header', { class: 'head' },
    h('a', { class: 'back sc', href: '#/' + (back === 'home' ? '' : back), onclick: (e) => { e.preventDefault(); go(back); } }, '‹ Back'),
    h('span', { class: 'wordmark' }, title || 'Closed Caption'),
    h('span', { style: 'width:44px' }));
}
function Primary(label, onclick, attrs = {}) { return h('button', Object.assign({ class: 'btn btn-primary', onclick }, attrs), label); }
function Secondary(label, onclick, attrs = {}) { return h('button', Object.assign({ class: 'btn btn-secondary', onclick }, attrs), label); }
function TextBtn(label, onclick, attrs = {}) { return h('button', Object.assign({ class: 'btn-text', onclick }, attrs), label); }
function Line(text, ink) { return h('p', { class: 'line' + (ink ? ' ink' : '') }, text); }
function Chip(pid, cls = '', extra = {}) {
  return h('i', Object.assign({ class: 'chip ' + cls, style: `--c:${colorOf(pid)}` }, extra));
}
// Leave (owner, Dec 26): a small text control at the top-left of every in-room screen, lobby through ending. A tap asks
// inline — "Leave the table? Leave · Stay" — for 4 s; the second Leave sends `leave`, clears the seat and goes Home.
// A host leaving passes the host (the server); a dealer leaving is the dealer-away flow. Not in the How to play.
const LEAVE_ASK_MS = 4000;
function leaveTable() { clearTimeout(S.leaveTimer); clearTimeout(S.returnTimer); S.leaveAsk = 0; S.returning = null; net.leaveRoom(); S.view = null; S.error = null; go('home'); }
function LeaveCtl() {
  if (S.route === 'howto' || !G()) return null;
  if (S.leaveAsk && now() - S.leaveAsk < LEAVE_ASK_MS) {
    return h('span', { class: 'leave-confirm', role: 'group', 'aria-label': 'Leave the table?' },
      h('span', { class: 'q' }, 'Leave the table?'),
      TextBtn('Leave', () => leaveTable(), { class: 'btn-text leave-go' }),
      h('span', { class: 'sep' }, '·'),
      TextBtn('Stay', () => { clearTimeout(S.leaveTimer); S.leaveAsk = 0; render(); }, { class: 'btn-text leave-stay' }));
  }
  return TextBtn('Leave', () => {
    S.leaveAsk = now(); clearTimeout(S.leaveTimer);
    S.leaveTimer = setTimeout(() => { S.leaveAsk = 0; if (S.route === 'game') render(); }, LEAVE_ASK_MS);
    render();
  }, { class: 'btn-text leave', 'aria-label': 'Leave the table' });
}

// The waiting line, unless the dealer's phone has gone quiet (R12, REVIEW_DESIGN 23)
const quietLine = () => `${poss(dealerName())} phone has gone quiet.`;
function waitLine(text) {
  const g = G();
  // C7: never the same sentence twice — while the strip carries the quiet line, the line under the list stays as it was
  const inStrip = S.stripText === quietLine();
  return Line(g.dealerAway && !inStrip ? quietLine() : text);
}

// ---------- Home ----------
function Home() {
  const career = net.store.get('cc.career', null);
  // C9: never a bare number. With its title; "· provisional" for the first three games; "Rating 1,350" once settled without one.
  let rating = null;
  if (career && career.rating) {
    const n = career.rating.toLocaleString('en-US');
    rating = career.title ? `${n} · ${career.title}` : (career.games || 0) < 3 ? `${n} · provisional` : `Rating ${n}`;
  }
  const returning = !!S.returning;   // C10: while "Back to room WXYZ." shows, Host and Join are not live; Leave is
  // B17: one still print between the tagline and the buttons — a cover card deck.js keeps out of play (room.js), rotating per visit
  // C35: when this phone's Gallery has an entry, the cover is the newest framed caption — its caption under the print, the
  // credit in small caps, a tap opens the Gallery (room.js decides; a framed fake, never a real caption)
  const cover = coverCard();
  const fromGallery = !!(cover && cover.kind === 'gallery' && cover.caption);
  const coverEl = cover ? h('figure', { class: 'print poster cover' + (fromGallery ? ' remembered' : ''), role: 'button', tabindex: '0', 'aria-label': fromGallery ? 'The newest framed caption. Tap to open the Gallery.' : 'Cartoon. Tap to enlarge.',
    onclick: () => (fromGallery ? go('gallery') : openZoom(imageUrl({ image: cover.image }), cover.title)) },
  h('img', { src: imageUrl({ image: cover.image }), alt: cover.title ? `Cartoon: ${cover.title}` : 'Cartoon', decoding: 'async' }),
  fromGallery ? h('figcaption', null, h('span', { class: 'caption' }, cover.caption), h('span', { class: 'sc credit' }, cover.credit || cover.author || '')) : null) : null;
  return h('main', { class: 'screen home' + (returning ? ' returning' : '') },
    h('div', null,
      h('h1', { class: 'wordmark' }, 'Closed', h('br'), 'Caption'),
      h('p', { class: 'tag', style: 'margin-top:18px' }, 'Think you’re clever? Prove it.')),
    coverEl,
    h('div', { class: 'stack' },
      Primary('Host a game', () => go('host'), returning ? { disabled: true } : {}),
      Secondary('Join a game', () => go('join'), returning ? { disabled: true } : {})),
    h('nav', { class: 'links sc' },
      h('a', { href: '#/howto', onclick: (e) => { e.preventDefault(); go('howto'); } }, 'How to play'),
      h('span', { class: 'sep' }, '·'),
      h('a', { href: '#/gallery', onclick: (e) => { e.preventDefault(); go('gallery'); } }, 'The Gallery'),
      h('span', { class: 'sep' }, '·'),
      h('a', { href: '/rules.html' }, 'Rules')),
    returning
      ? h('p', { class: 'rating returning-line', style: 'display:flex;justify-content:center;align-items:center;gap:4px' }, `Back to room ${S.returning}.`, TextBtn('Leave', leaveNow))
      : rating ? h('p', { class: 'rating num' }, h('a', { href: '/rules.html#rating', 'aria-label': `${rating}. What the rating means` }, rating)) : h('p', { class: 'rating' }, ''));   // B34(a): the number explains itself one tap away
}
function leaveNow() { S.returning = null; clearTimeout(S.returnTimer); net.leaveRoom(); S.view = null; S.error = null; go('home'); }

// ---------- Join / Host ----------
function Join(create) {
  // B12(b): a phone that arrived by the invite link is greeted as "Nick’s table." — the code as static text, the name focused
  const arrived = !create && !S.codeTyped ? roomFromPage() : null;
  const code = (S.codeDraft != null ? S.codeDraft : (net.codeFromUrl() || '')).toUpperCase().slice(0, 4);
  const name = S.nameDraft != null ? S.nameDraft : net.getName();
  const can = () => (S.nameDraft != null ? S.nameDraft : net.getName()).trim().length > 0 && (create || (S.codeDraft != null ? S.codeDraft : code).length === 4);
  const submit = (e) => {
    if (e) e.preventDefault();
    if (!can() || S.busy) return;
    S.busy = true; S.error = null;
    const nm = (S.nameDraft != null ? S.nameDraft : net.getName()).trim().slice(0, 20);
    const cd = S.codeDraft != null ? S.codeDraft : code;
    net.hello({ name: nm, code: create ? null : cd, create, via: create ? null : (S.via || net.viaFromUrl() || 'code') });
    render();
  };
  // Keystrokes update the one button in place; no re-render (REVIEW_DESIGN 17)
  const sync = () => { const b = document.getElementById('go'); if (b) b.disabled = !can() || S.busy; };
  const nameField = h('input', { class: 'field', id: 'name', name: 'name', value: name, maxlength: '20', autocomplete: 'given-name', autocapitalize: 'words', placeholder: 'First name', required: true,
    oninput: (e) => { S.nameDraft = e.target.value; S.busy = false; sync(); } });
  if (arrived && !S.joinFocused) { S.joinFocused = true; setTimeout(() => { if (nameField.isConnected && !document.activeElement.id) nameField.focus({ preventScroll: true }); }, 50); }
  return h('main', { class: 'screen scrolls' },
    Head(create ? 'Host a game' : arrived ? arrived.heading : 'Join a game'),
    h('form', { onsubmit: submit, style: 'display:flex;flex-direction:column;gap:28px;margin-top:18px' },
      h('div', null, h('label', { class: 'field-label sc', for: 'name' }, 'Your name'), nameField),
      !create && (arrived
        ? h('div', null,
          h('p', { class: 'field-label sc' }, 'Room code'),
          h('p', { class: 'code-static num', id: 'code', 'data-code': arrived.code }, arrived.code))
        : h('div', null,
          h('label', { class: 'field-label sc', for: 'code' }, 'Room code'),
          h('input', { class: 'field code', id: 'code', name: 'code', value: code, maxlength: '4', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABCD', inputmode: 'text',
            oninput: (e) => { S.codeDraft = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); e.target.value = S.codeDraft; S.busy = false; sync(); } }))),
      S.error && h('p', { class: 'line', style: 'color:var(--accent);text-align:left' }, S.error),
      Primary(S.busy ? (create ? 'Opening the room' : 'Joining') : (create ? 'Open a room' : 'Join'), submit, { type: 'submit', id: 'go', disabled: !can() || S.busy })),
    h('p', { class: 'note', style: 'margin-top:28px' }, create ? 'Three to eight phones at one table. Friends on a call work too.' : arrived ? arrived.note : 'The code is on the host’s phone, four letters.'));
}

// ---------- Gallery ----------
function Gallery() {
  return h('main', { class: 'screen scrolls' }, Head('The Gallery', S.view ? 'game' : 'home'), renderGallery(h));
}

// ---------- How to play ----------
function Howto() {
  const wrap = h('main', { class: 'screen play howto' });
  startHowto(wrap, { h, renderPlay, go, listNames }, { returnTo: S.view ? 'game' : 'home' });   // C24(b): from a room, every way out is the table
  return wrap;
}

// ---------- Game ----------
function Game(oldPrint) {
  const g = G();
  if (g.phase === 'lobby') return Lobby();
  if (g.phase === 'ending') return Ending(oldPrint);
  return renderPlay(g, S.you, oldPrint);
}

// The message of the moment: the server's plain line or this phone's refusal, for four seconds, never from an earlier step.
// B1: the flip itself is silent. That the Closed Caption was the real one is said once, in the body of the real caption's
// reveal step (the who line, "The Closed Caption.", when the view marks it `wasFaceDown`); the strip says nothing there (F7:
// the 37-character line truncated beside Leave, and the body already says it). An old server's flip line is suppressed.
const FD_REAL_LINE = 'The Closed Caption was the real one.';
function momentLine(g, demoOpts) {
  const msg = g.message && typeof g.message === 'object' ? g.message : g.message ? { text: g.message, at: g.messageAt || g.phaseAt } : null;
  const stale = msg && msg.at != null && msg.at < g.phaseAt - 50;
  // C7: one sentence per beat. The framed line is in the body on the reveal and the scores; the revenge line's sentence
  // ("Nobody found it.") is the body of the real caption's step, so the strip stays quiet there. An old server's flip line
  // is never shown (B1).
  const dup = msg && (msg.text === FD_REAL_LINE || ((g.phase === 'reveal' || g.phase === 'frame' || g.phase === 'scores') && (/^Framed\./.test(msg.text || '') || (g.phase === 'reveal' && /^Nobody found it\./.test(msg.text || '')))));
  if (msg && msg.text && !stale && !dup && g.phase !== 'stolen' && now() - (msg.at || g.phaseAt) < 4000) {
    return { text: msg.text, at: msg.at || g.phaseAt, error: false };
  }
  if (!demoOpts && S.error && S.errorAt && now() - S.errorAt < 4000) return { text: S.error, at: S.errorAt, error: true };
  return null;
}
// B22: the chip(s) a player still holds, in the strip's right slot from "Placed" through the flip
const HAND_PHASES = new Set(['bets', 'drop', 'steal', 'stolen', 'flip']);
function inHand(g) {
  const m = me();
  if (!m || m.sittingOut || !HAND_PHASES.has(g.phase)) return null;
  if (g.phase === 'bets' && !(g.myBet && g.myBet.placed)) return null;
  const n = Math.min(2, m.chipsLeft == null ? 0 : m.chipsLeft);
  if (n <= 0) return null;
  return h('span', { class: 'in-hand' }, Array.from({ length: n }, () => Chip(S.you)), h('span', { class: 'sc' }, 'in hand'));
}

// renderPlay is shared with the How to play demo: pure function of (view, you).
export function renderPlay(g, you, oldPrint, demoOpts) {
  const prevView = S.view, prevYou = S.you;
  S.view = g; S.you = you;
  try {
    const dealerSteal = g.phase === 'steal' && isDealer();
    const dealerRead = g.phase === 'read' && isDealer();
    const cardShown = g.phase === 'stolen' && !!g.stolen;   // C2(b): the steal card leads the screen; the figure steps back
    // B19: Scores has no print on any phone; the keepsake carries the round's wit. B18: the dealer's Read is set for reading aloud.
    const screen = h('main', { class: 'screen play' + (g.phase === 'scores' || g.phase === 'frame' ? ' no-print' : '') + (dealerRead ? ' read-dealer' : '') + (cardShown ? ' stolen-card' : ''), 'data-phase': g.phase });
    const moment = momentLine(g, demoOpts);
    const stripMoment = moment && !(g.phase === 'write' && moment.error);
    S.stripText = stripMoment ? moment.text : null;
    // Strip: what this screen is · the writing clock. "Reconnecting…" while the socket has been down > 2 s (S10).
    let left;
    const down = !S.demo && S.netDown && Date.now() - S.netDown > 2000;
    const betting = (g.phase === 'bets' || g.phase === 'late') && !demoOpts;
    const bi = betting ? betInfo(g) : null;
    // F2: in a two-row phase the 4 s line takes the instruction row (which reserves two lines), not the label slot, where
    // at 360 it wrapped into the instruction beneath; the instruction returns when the line's time is up (data-hide-at)
    const twoRow = !demoOpts && TWO_ROW.has(g.phase);
    const rowMoment = stripMoment && twoRow;
    if (stripMoment && !rowMoment) left = h('span', { class: 'message' + (moment.error ? ' error' : ''), 'data-hide-at': moment.at + 4000 }, moment.text);
    else if (down) left = h('span', { class: 'net' }, 'Reconnecting…');
    // C15: on Bets and Late the dealer is irrelevant — the label slot holds the round until you have placed, then the
    // waiting list ("Waiting for Sam and Dana." · "Waiting for Sam and 3 more.")
    else if (betting && bi.done && !bi.sittingOut) left = h('span', { class: 'sc', 'data-waiting': bi.others.length }, waitingShort(bi.others));   // F4: narrowWait may shorten it
    else if (g.phase === 'write' || g.phase === 'read' || g.phase === 'frame' || g.phase === 'scores' || betting) left = h('span', { class: 'sc' }, `Round ${g.round}`);
    else left = h('span', { class: 'sc' }, `${dealerName()} deals`);
    // The confirm takes the whole left slot for its 4 s; otherwise Leave sits left of the label (the label moves right of it).
    // The label stays the strip's first child when there is no Leave (the How to play writes its own title into it).
    left.classList.add('strip-label');
    const ask = LeaveCtl();
    const asking = !!(ask && ask.classList.contains('leave-confirm'));
    const leftParts = asking ? [ask] : [ask, left];
    const rightParts = [];
    const hand = inHand(g);
    if (hand) rightParts.push(hand);
    // B25: the writing clock reads m:ss throughout (0:52, never a bare 52); the betting clocks in the tray stay bare numbers
    if (g.phase === 'write' && g.timerEnd) rightParts.push(h('span', { class: 'clock num', 'data-clock': g.timerEnd, 'data-fmt': 'mss' }, ''));
    else if (g.phase === 'write') rightParts.push(h('span', { class: 'clock off sc' }, g.timerPaused ? 'Paused' : 'No timer'));
    else if (g.phase === 'frame' && g.clockEnd) rightParts.push(h('span', { class: 'clock num', 'data-clock': g.clockEnd }, ''));   // the Frame moment's 20 s
    else if (g.cartoon && ((g.captions || []).length >= 5 || demoOpts || dealerSteal) && g.phase !== 'reveal' && g.phase !== 'scores') {
      // C3: when the figure gives way to a full list, the print is one tap away (fitPlay unhides this); B6: the dealer's
      // steal list too, whenever it would scroll
      rightParts.push(TextBtn('See the cartoon', () => openZoom(imageUrl(g.cartoon), g.cartoon.title), { class: 'btn-text see', hidden: true }));
    }
    let right = rightParts.length === 1 ? rightParts[0] : h('span', { class: 'strip-right' }, rightParts.length ? rightParts : h('span', { class: 'clock' }, ''));
    if (asking) right = h('span', { class: 'strip-right' });   // the question has the row to itself for its 4 s
    // Betting (owner, Dec 26): the instruction, big and in ink, by the state of the bet, on a full-width line of its own under
    // the strip's first row (Leave · the label · the held chip / See the cartoon); fitPlay reserves its tallest height once
    // per round. The same two rows carry the drop ("The chips are down."), the dealer's steal ("Take a chip. Choose your
    // enemy."), the table's steal (C7: "Nick is eyeing Sam’s chip.") and the flip, so the drawing's top edge holds (C33).
    if (twoRow) screen.classList.add('two-row');   // F2: the one-row wrap rule (full-list) does not apply here
    screen.appendChild(twoRow
      ? h('div', { class: 'strip two' }, h('div', { class: 'strip-row' }, leftParts, right),
        rowMoment ? h('p', { class: 'headline instruct message' + (moment.error ? ' error' : ''), 'data-hide-at': moment.at + 4000 }, moment.text) : h('p', { class: 'headline instruct' }, instructLine(g, bi)))
      : h('div', { class: 'strip' }, leftParts, right));

    // Figure: the print takes every pixel the action column does not need (none on Scores, B19)
    const fig = h('div', { class: 'figure' });
    const box = h('div', { class: 'box' });
    fig.appendChild(box);
    screen.appendChild(fig);   // on Scores it stays empty and hidden (`.no-print`); the How to play borrows it by selector
    let print = null;
    if (g.cartoon && g.phase !== 'scores' && g.phase !== 'frame') {
      if (oldPrint && Number(oldPrint.dataset.cartoon) === g.cartoon.id) {
        print = oldPrint; adoptPrint(box, oldPrint);
        if (g.phase !== 'write') freezeCartoon(oldPrint);
      } else {
        print = mountCartoon(box, g.cartoon, { still: g.phase !== 'write' && !(demoOpts && demoOpts.live) });
        if (print) print.addEventListener('click', () => openZoom(imageUrl(g.cartoon), g.cartoon.title));
        if (print) print.addEventListener('animationend', () => print.classList.remove('appear'), { once: true });
      }
    }
    // Action
    const act = h('div', { class: 'action' });
    screen.appendChild(act);
    if (g.phase === 'scores') {
      // The keepsake lives in the column, not the figure, so dropping the print never drops the real caption (C5)
      const real = (g.captions || []).find((c) => c.real && c.text);
      // Set apart (owner, Dec 26): a hairline above and below, the label in ink, the caption at 22 px — never confusable with a fake
      // C11(b): a small-caps by-line under it — FOUND BY DANA AND LEE · SAM’S CHIP, TAKEN BY NICK / NOBODY FOUND IT · NICK TAKES FOUR
      if (real) act.appendChild(h('p', { class: 'keepsake' }, h('span', { class: 'sc' }, 'The real caption'), real.text,
        h('span', { class: 'by sc' }, foundSentences(real).map((t) => t.replace(/\.$/, '')).join(' · '))));
    }
    const parts = ({ write: Write, read: Read, bets: Bets, drop: Drop, steal: Steal, stolen: Stolen, flip: Flip, late: Late, reveal: Reveal, frame: Frame, scores: Scores }[g.phase] || Unknown)(g, moment);
    for (const p of parts) if (p) act.appendChild(p);
    // F1: under the steal card the figure lives in the column, between the card and the dealer's Flip; fitPlay shows it when
    // the card leaves ≥ 170 px (fitCardPrint), hidden otherwise (360×640 with a long card)
    if (cardShown) { const card = act.querySelector('.steal-card'); if (card) card.after(fig); }
    // C6: one accent, one meaning — the accent frame marks a framed fake; the real caption's step gets an ink frame
    if (print) {
      const c = g.phase === 'reveal' ? shownCaption(g) : null;
      print.classList.toggle('accent', !!(c && c.framed && !c.real));
      print.classList.toggle('real', !!(c && c.real));
    }
    if (g.dealerAway && (g.moverId ? g.moverId === S.you : isHost()) && !isDealer()) {
      act.appendChild(Secondary(`Move on without ${dealerName()}`, () => once('move_on', () => send({ type: 'move_on' }))));
    }
    return screen;
  } finally {
    if (demoOpts) { S.view = prevView; S.you = prevYou; }
  }
}

function adoptPrint(box, print) {
  // D1: the fade-in belongs to a cartoon's first sight only. The node is re-appended on every render, which restarts a
  // running CSS animation, so the class comes off before the print is adopted (and on animationend, below, for the first screen).
  print.classList.remove('appear');
  box.appendChild(print);
  if (print._ro) { print._ro.disconnect(); print._ro.observe(box); }
  if (print._refit) print._refit();
  const v = print.querySelector('video');
  if (v && !v.ended && v.paused && v.currentTime > 0) v.play().catch(() => {});
}

// ---- Lobby ----
let qrLib = null;
function loadQr() {
  if (qrLib) return Promise.resolve(qrLib);
  if (window.qrcode) { qrLib = window.qrcode; return Promise.resolve(qrLib); }
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = '/qrcode.js' + (BUILD ? `?v=${encodeURIComponent(BUILD)}` : '');
    s.onload = () => { qrLib = window.qrcode || null; resolve(qrLib); };
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
}
function QR(text) {
  const holder = h('div', { class: 'qr', role: 'img', 'aria-label': 'Invite QR code' });
  loadQr().then((lib) => {
    if (!lib || !holder.isConnected) return;
    try {
      const q = lib(0, 'M'); q.addData(text); q.make();
      const n = q.getModuleCount();
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', `0 0 ${n} ${n}`); svg.setAttribute('shape-rendering', 'crispEdges');
      let d = '';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', d); p.setAttribute('fill', '#141414');
      svg.appendChild(p); holder.replaceChildren(svg);
    } catch (e) { /* no QR; the link and the code remain */ }
  });
  return holder;
}
// B14: the honest estimate comes from the server (`estimateMin`); the same formula stands in only when a view has none
// (the dev fixtures): rounds × (timer + 1.5 min + 20 s × players), rounded to five minutes.
function lengthEstimate(g) {
  let mins = g.estimateMin;
  if (typeof mins !== 'number') {
    const n = Math.max(3, seated(g).length);
    const rounds = g.settings.length === 'twice' ? 2 * n : g.settings.length === 'to20' ? 6 : n;
    const timer = g.settings.timer ? g.settings.timer / 60 : 2;
    mins = Math.max(5, Math.round((rounds * (timer + 1.5 + n / 3)) / 5) * 5);
  }
  return `About ${mins} minutes.`;
}
// B28 / B15: the phone's share sheet, with the clipboard as the fallback. Returns 'shared' | 'copied' | null.
async function shareText(data) {
  try { if (navigator.share) { await navigator.share(data); return 'shared'; } } catch (e) { return e && e.name === 'AbortError' ? 'shared' : null; }
  try { await navigator.clipboard.writeText(data.url ? (data.text ? `${data.text} ${data.url}` : data.url) : data.text); return 'copied'; } catch (e) { return null; }
}
// B16: the lobby after Play again remembers the game just played
function lastGameLine(g) {
  const lg = g.lastGame;
  if (!lg || !Array.isArray(lg.winnerNames) || !lg.winnerNames.length) return null;
  const won = lg.winnerNames.length > 1 ? `${listNames(lg.winnerNames)} shared it.` : `${lg.winnerNames[0]} won.`;
  const night = lg.nightWinner && lg.nightWinner.author ? ` ${lg.nightWinner.author} took Caption of the Night.` : '';
  return `Last game: ${won}${night}`;
}
const TIMER_WORD = { 60: '1 min', 120: '2 min', 180: '3 min', 0: 'No timer' };
const LENGTH_WORD = { once: 'Once around', twice: 'Twice around', to20: 'First to 20' };
const DECK_WORD = { family: 'Family', standard: 'Standard', everything: 'Everything' };
function settingsLine(g) {
  const s = g.settings || {};
  return [TIMER_WORD[s.timer] || `${s.timer} s`, LENGTH_WORD[s.length] || s.length, DECK_WORD[s.deck] || s.deck, lengthEstimate(g)].filter(Boolean).join(' · ');
}
function Lobby() {
  const g = G();
  const hostMe = isHost();
  const set = (k, v) => send({ type: 'settings', [k]: v });
  const seg = (name, opts, cur, key) => h('div', { class: 'seg' },
    h('span', { class: 'seg-name sc' }, name),
    hostMe ? h('div', { class: 'seg-opts', role: 'group', 'aria-label': name },
      opts.map(([v, label]) => h('button', { 'aria-pressed': String(cur === v), onclick: () => set(key, v) }, label)))
      : h('span', { class: 'seg-static' }, (opts.find(([v]) => v === cur) || [])[1] || ''));
  const n = seated(g).length;
  const link = net.joinLink(g.code, 'link');
  const flash = (text) => { S.flash = text; render(); clearTimeout(S.flashTimer); S.flashTimer = setTimeout(() => { S.flash = null; render(); }, 2000); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); flash('Link copied.'); } catch (e) { /* ignore */ }
  };
  // B15: the invite goes out through the phone's share sheet ("Send the link"); without one, the link is copied
  const invite = async () => {
    const r = await shareText({ title: 'Closed Caption', text: 'Join my table at Closed Caption:', url: link });
    if (r === 'copied') flash('Link copied.');
  };
  const canShare = typeof navigator.share === 'function';
  const removeRow = (p) => {
    if (S.confirmRemove === p.id) {
      return h('span', { class: 'confirm' },
        TextBtn(`Remove ${shownName(p)}`, () => { S.confirmRemove = null; send({ type: 'remove', pid: p.id }); render(); }, { class: 'btn-text danger' }),
        TextBtn('Keep', () => { S.confirmRemove = null; render(); }));
    }
    return h('button', { class: 'x', 'aria-label': `Remove ${shownName(p)}`, onclick: () => {
      S.confirmRemove = p.id; render();
      clearTimeout(S.confirmTimer); S.confirmTimer = setTimeout(() => { if (S.confirmRemove === p.id) { S.confirmRemove = null; render(); } }, 4000);
    } }, '×');
  };
  const ask = LeaveCtl();   // the same Leave → "Leave the table? Leave · Stay" as every in-room screen; the title steps aside for it
  const asking = ask && ask.classList.contains('leave-confirm');
  return h('main', { class: 'screen lobby' },
    h('header', { class: 'head' },
      ask,
      h('span', { class: 'wordmark' }, asking ? '' : 'Closed Caption'),
      // C24(b): a guest who arrived by the link never passed the Home — the demo is one tap away while they wait (it returns here)
      h('nav', { class: 'head-links' },
        hostMe ? null : h('a', { class: 'btn-text', href: '#/howto', onclick: (e) => { e.preventDefault(); go('howto'); } }, 'How to play'),
        hostMe ? null : h('span', { class: 'sep' }, '·'),
        h('a', { class: 'btn-text', href: '#/gallery', onclick: (e) => { e.preventDefault(); go('gallery'); } }, 'Gallery'))),
    h('div', { class: 'lobby-body' },
    // B15(b): the host's phone keeps the QR and the printed link under the code, with "Send the link" (the share sheet) or
    // "Copy link"; a guest's lobby is the code, one Invite control and who is here.
    h('section', { class: 'room' + (hostMe ? ' host' : ' guest') },
      h('p', { class: 'sc muted' }, 'Room code'),
      h('p', { class: 'code-big num' }, g.code),
      hostMe
        ? h('div', { class: 'invite' },
          QR(net.joinLink(g.code, 'qr')),   // C27: no printed URL — the QR, the big code and the share control say it
          h('div', { class: 'row' }, TextBtn(S.flash || (canShare ? 'Send the link' : 'Copy link'), canShare ? invite : copy)))
        : h('div', { class: 'invite' }, h('div', { class: 'row' }, TextBtn(S.flash || 'Invite', invite)))),
    h('ul', { class: 'seats', 'aria-label': 'Seats' }, seated(g).map((p) => h('li', null,
      Chip(p.id),
      h('span', { class: 'nm' }, shownName(p), p.id === S.you ? h('span', { class: 'you-tag' }, ' you') : null),
      p.id === g.hostId ? h('span', { class: 'tag sc' }, 'host') : null,
      !p.connected ? h('span', { class: 'tag sc' }, 'away') : null,
      hostMe && p.id !== S.you ? removeRow(p) : null))),
    // Under the seats, in the hint style: the dealer's job in one line (B11), the last game (B16), and "Three to play." (D13)
    h('div', { class: 'seat-notes' },
      h('p', { class: 'note' }, `${nameOf(g.hostId)} deals first.`),
      lastGameLine(g) ? h('p', { class: 'note last-game' }, lastGameLine(g)) : null,
      n < 3 ? h('p', { class: 'note' }, 'Three to play. Eight at most.') : null),
    hostMe ? h('section', { class: 'settings after-note' },
      seg('Timer', [[60, '1 min'], [120, '2 min'], [180, '3 min'], [0, 'None']], g.settings.timer, 'timer'),
      seg('Length', [['once', 'Once around'], ['twice', 'Twice around'], ['to20', 'First to 20']], g.settings.length, 'length'),
      h('p', { class: 'seg-note num' }, lengthEstimate(g)),
      seg('Cartoons', [['family', 'Family'], ['standard', 'Standard'], ['everything', 'Everything']], g.settings.deck, 'deck'))
      // C26: a guest's lobby has one job, who is here — the host's settings are one muted line, live as the host changes them
      : h('p', { class: 'note settings-line num' }, settingsLine(g))),
    // D4: the code, seats and settings scroll in their own box; Start stays at the foot, so it never sits below the fold at a full table
    h('div', { class: 'lobby-foot' },
      hostMe ? Primary('Start', () => once('start', () => send({ type: 'start' })), { disabled: n < 3 })
        : Line(`Waiting for ${nameOf(g.hostId)} to start.`)));
}

// ---- Write ----
const countText = (n) => (n < 0 ? `${-n} over.` : n <= 20 ? String(n) : '');
const cpLen = (s) => [...s].length;   // code points, as the server counts (R6)
// C1: the field is two lines and grows to three for a long caption; the first line is never clipped
export function autosize(el) {
  if (!el) return;
  el.style.height = '66px';
  const want = Math.min(92, Math.max(66, el.scrollHeight));
  el.style.height = want + 'px';
}
// D9: the sent line shows the caption as the table will see it. The server's own polish is the truth (an ack that carries
// `text` replaces this); until then the same mechanical tidy: spaces, the first capital, the closing period, the curly apostrophe.
function tidyDraft(text, typos = []) {
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  for (const x of typos || []) if (x && x.from) t = t.split(x.from).join(x.to);
  t = t.replace(/'/g, '’');
  if (t && /\p{L}/u.test(t[0])) t = t[0].toUpperCase() + t.slice(1);
  if (t && !/[.!?…"’”)\]]$/.test(t)) t += '.';
  return t;
}
function firstGame(g) {
  if (typeof g.firstGame === 'boolean') return g.firstGame;
  if (S.demo) return false;
  const career = net.store.get('cc.career', null);
  return !career || !(career.games > 0);
}
function Write(g, moment) {
  const m = me();
  const parts = [];
  const footMoment = moment && moment.error ? h('span', { class: 'message error', 'data-hide-at': moment.at + 4000 }, moment.text) : null;
  if (m && m.sittingOut) return [Line('You deal in from the next round.')];
  if (S.typo) {
    // B24: the caption stays in view, each doubted word underlined in accent, and the prompt sits beneath it
    const t = S.typo;
    const words = new Set((t.typos || []).map((x) => x.from));
    const marked = S.draft.split(/(\s+)/).map((w) => {
      const core = w.replace(/^[^\p{L}\p{N}’']+|[^\p{L}\p{N}’']+$/gu, '');
      return core && words.has(core) ? h('span', { class: 'typo' }, w) : w;
    });
    parts.push(h('p', { class: 'sent-caption asking' }, marked));
    parts.push(h('p', { class: 'line ink' }, 'Fix the spelling? ', t.typos.map((x, i) => h('span', null, i ? ', ' : '', h('i', null, x.from), ' → ', h('i', null, x.to)))));
    const answer = (fix) => {
      S.captionCid = send({ type: 'caption', text: S.draft, [fix ? 'fix' : 'keep']: true });
      S.typo = null; S.sentDraft = tidyDraft(S.draft, fix ? t.typos : []); render();
    };
    parts.push(h('div', { class: 'btn-row' }, Secondary('Keep it', () => answer(false)), Primary('Fix it', () => answer(true))));
    return parts;
  }
  const skipCtl = () => {
    const mySkip = m && m.skip;
    const label = g.skipVotes > 0 ? `Skip this cartoon · ${g.skipVotes} of ${g.skipNeeded || Math.ceil(seated(g).length / 2)}` : 'Skip this cartoon';
    return TextBtn(label, () => once('skip', () => {
      const on = !mySkip;
      send({ type: 'skip', on });
      if (!S.demo && m) { m.skip = on; g.skipVotes = Math.max(0, (g.skipVotes || 0) + (on ? 1 : -1)); render(); }
    }), { 'aria-pressed': String(!!mySkip), style: 'margin-left:-8px' });
  };
  if (m && m.wrote) {
    const waiting = g.players.filter((p) => !p.wrote && p.connected && !p.gone && !p.sittingOut).map(shownName);
    // C23: the caption leads — what the player made, as the table will see it — then the waiting line, then the skip control
    if (S.sentDraft) parts.push(h('p', { class: 'sent-caption lead' }, S.sentDraft));
    parts.push(Line(waiting.length ? `Sent. Waiting for ${listNames(waiting)}.` : 'Sent.'));
    parts.push(h('div', { class: 'write-foot sent' }, skipCtl()));
    return parts;
  }
  const submit = (e) => {
    if (e) e.preventDefault();
    const text = S.draft.trim();
    if (!text || cpLen(S.draft) > 100) return;
    S.captionCid = send({ type: 'caption', text });
    S.sentDraft = tidyDraft(text);
    if (S.demo) return;
    m.wrote = true; render();   // optimistic: the waiting line until the state arrives
  };
  const left = 100 - cpLen(S.draft);
  parts.push(h('form', { onsubmit: submit, style: 'display:flex;flex-direction:column;gap:8px' },
    h('label', { class: 'sr', for: 'caption' }, 'Write a fake caption.'),
    h('textarea', { class: 'field', id: 'caption', name: 'caption', rows: '2', maxlength: '100', autocomplete: 'off', autocapitalize: 'sentences', placeholder: 'Write a fake caption.', enterkeyhint: 'send',
      onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } },
      oninput: (e) => {
        S.draft = e.target.value.replace(/\n/g, ' ');
        autosize(e.target);
        const n = 100 - cpLen(S.draft);
        const c = document.getElementById('count'); if (c) { c.textContent = countText(n); c.classList.toggle('over', n < 0); }
        const b = document.getElementById('send'); if (b) b.disabled = n < 0 || !S.draft.trim();
      } }, S.draft),
    Primary('Send', submit, { type: 'submit', id: 'send', disabled: left < 0 || !S.draft.trim() })));
  // C22: a first game's first round, one line under Send — the whole game in a sentence (gone from round 2 and for any phone with a game behind it)
  if (firstGame(g) && g.round === 1) parts.push(h('p', { class: 'note first-note' }, 'Make it sound like the real one. The table bets on it.'));
  parts.push(h('div', { class: 'write-foot' }, footMoment || skipCtl(), h('span', { class: 'count num' + (left < 0 ? ' over' : ''), id: 'count' }, countText(left))));
  return parts;
}

// ---- Caption list ----
// opts: { tap(c), tappable(c), staged: [keys], lift(c), showChips, stealable, steal(ch), dropAt, glide: {chipId, fromId, at}, flipAt }
function CaptionList(g, opts = {}) {
  const dense = g.captions.length >= 6;
  const ul = h('ul', { class: 'caps' + (dense ? ' dense' : '') + (opts.stealable ? ' steal' : '') + (opts.stage ? ' stage' : ''), 'aria-label': 'Captions' });
  for (const c of g.captions) ul.appendChild(CaptionRow(g, c, opts));
  // The honest cue at the list's foot when it scrolls ("2 more below", C3): sticky, so it stays until the end is reached
  ul.appendChild(h('li', { class: 'more-cue sc', 'aria-hidden': 'true' }));
  return ul;
}
function CaptionRow(g, c, opts) {
  const tappable = opts.tappable && opts.tappable(c);
  const li = h('li', { class: (c.mine ? 'mine ' : '') + (c.faceDown ? 'facedown ' : '') + (c.framed ? 'framed' : '') });
  const row = h(tappable ? 'button' : 'div', { class: 'cap-tap', onclick: tappable ? () => opts.tap(c) : null, disabled: tappable ? null : (opts.tappable ? true : null) });
  row.appendChild(h('span', { class: 'cap-letter' }, c.faceDown ? '' : c.letter));
  const body = h('span', { class: 'cap-body' });
  if (c.faceDown) {
    const flipping = opts.flipAt != null && c.text && now() - opts.flipAt < 2400;
    // C16: your own face-down caption is marked on the label line — THE CLOSED CAPTION · YOURS — not on a line of its own
    const flipper = h('span', { class: 'cap-text flipper' }, h('span', { class: 'fd-label' }, 'The Closed Caption', c.mine ? h('span', { class: 'you-tag' }, ' · yours') : null));
    if (c.text && !flipping) flipper.appendChild(h('span', { class: 'cap-text', style: 'display:block' }, c.text));
    else if (flipping) {
      flipper.appendChild(h('span', { class: 'fd-bar turning', style: `animation-delay:${-(now() - opts.flipAt)}ms` }));
      flipper.appendChild(h('span', { class: 'cap-text turned', style: `display:block;animation-delay:${1200 - (now() - opts.flipAt)}ms` }, c.text));
    } else flipper.appendChild(h('span', { class: 'fd-bar' }));
    body.appendChild(flipper);
  } else {
    body.appendChild(h('span', { class: 'cap-text' }, c.text));
  }
  // Chips: staged (ghost rings), then the dropped chips grouped by owner
  const meta = h('span', { class: 'cap-meta' });
  if (c.mine && !c.faceDown) meta.appendChild(h('span', { class: 'you-tag' }, 'yours'));
  const staged = (opts.staged || []).filter((k) => k === c.key).length;
  let stage = null;
  if (opts.stage) {
    // REVIEW4_DESIGN S3: on Bets and Late your rings (ghost while staged, filled once placed, REVIEW2_DESIGN 19) live in a
    // fixed column at the right edge of every row, there from the first render, so no row ever changes height on a tap.
    stage = h('span', { class: 'cap-stage chipset' + (staged ? ' staged' : ''), onclick: staged && opts.lift ? (e) => { e.stopPropagation(); opts.lift(c); } : null });
    for (let i = 0; i < staged; i++) stage.appendChild(Chip(S.you, opts.placed ? '' : 'ghost'));
  } else if (staged) {
    const set = h('span', { class: 'chipset staged' });
    for (let i = 0; i < staged; i++) set.appendChild(Chip(S.you, opts.placed ? '' : 'ghost'));
    meta.appendChild(set);
  }
  if (opts.showChips && c.chips && c.chips.length) {
    // C2: chips stay in the server's order; only *runs* of one owner share a name. A stolen chip changes color where it
    // sits ("● NICK ● SAM · ● NICK"), it never moves to the dealer's group.
    // C10: on the dealer's steal screen every chip carries its owner's name — no run-sharing where the dealer is choosing a person
    const groups = [];
    for (const ch of c.chips) {
      const last = groups[groups.length - 1];
      if (last && last.owner === ch.ownerId && !opts.stealable) last.chips.push(ch);
      else groups.push({ owner: ch.ownerId, chips: [ch] });
    }
    meta.classList.add('chips');   // B23: dropped chips always start a line of their own under the caption
    for (const gr of groups) {
      const canSteal = opts.stealable && gr.owner !== S.you;
      const set = h('span', { class: 'chipset' + (canSteal ? ' stealable' : '') });
      for (const ch of gr.chips) {
        const cls = (ch.blind ? '' : 'late ') + (opts.dropAt != null && now() - opts.dropAt < 1500 ? 'dropping ' : '');
        const extra = {};
        let style = `--c:${colorOf(ch.ownerId)}`;
        if (opts.glide && opts.glide.chipId === ch.id && now() - opts.glide.at < 1200) {
          style += `;--from:${colorOf(opts.glide.fromId)};animation-delay:${-(now() - opts.glide.at)}ms`;
          extra.class = 'chip gliding ' + cls;
        } else extra.class = 'chip ' + cls;
        if (opts.dropAt != null) style += `;animation-delay:${-(now() - opts.dropAt)}ms`;
        // B6: on the dealer's steal list every chip is its own 44 px target; a tap stages it (the dealer's ghost ring where it
        // sits), a second tap on the staged chip clears it; the button under the list commits.
        if (canSteal) {
          // D12: the staged chip stays the owner's filled chip, inside a ring in the dealer's color
          const stagedHere = opts.stagedChip === ch.id;
          if (stagedHere) style += `;--ring:${colorOf(S.you)}`;
          extra.style = style;
          set.appendChild(h('button', { class: 'chip-tap' + (stagedHere ? ' staged' : ''), 'aria-pressed': String(stagedHere), 'aria-label': `${stagedHere ? 'Put back' : 'Take'} ${poss(nameOf(gr.owner))} chip`,
            onclick: () => opts.steal(ch) }, h('i', extra)));   // staging is local: a second tap on the staged chip clears it
        } else {
          // C7: the chip the dealer is eyeing, ringed in the dealer's color on every other phone
          if (opts.eyeChip && opts.eyeChip === ch.id) { style += `;--ring:${colorOf(G().dealerId)}`; extra.class += ' eyed'; }
          extra.style = style; set.appendChild(h('i', extra));
        }
      }
      set.appendChild(h('span', { class: 'who' }, nameOf(gr.owner)));
      meta.appendChild(set);
    }
  }
  if (meta.childNodes.length) body.appendChild(meta);
  row.appendChild(body);
  if (stage) row.appendChild(stage);
  li.appendChild(row);
  return li;
}
// ---- The Frame moment (owner, Dec 27: "not sure anyone really understands the Bravo") ----
// One clear moment after the real caption, before the Scores, on every phone (the dealer's too): "Frame one?", the round's
// fakes as tappable rows (not your own), one tap = your frame vote ("Frame it" sends the wire's `bravo {key, on:true}`; a new
// tap moves it), None at the foot (`frame_none`). A majority of the other players frames it on the spot: the full-width line
// on every phone, "Your caption is framed." on the writer's. The engine ends the step when everyone has tapped or passed,
// or at 20 s.
function Frame(g) {
  const m = me();
  const fr = g.frame || { done: [], myVote: null };
  const sitting = !!(m && m.sittingOut);
  const fakes = (g.captions || []).filter((c) => !c.real && c.text);
  const mineVote = fr.myVote || null;
  const framedNow = fakes.filter((c) => c.framed);
  const myFramed = framedNow.find((c) => c.mine || c.authorId === S.you);
  const done = sitting || (fr.done || []).includes(S.you);
  const vote = (c) => once('frame:' + c.key, () => {
    for (const x of fakes) { if (x.bravoMine) { x.bravoMine = false; x.bravos = Math.max(0, (x.bravos || 0) - 1); } }
    c.bravoMine = true; c.bravos = (c.bravos || 0) + 1;
    g.frame = Object.assign({}, fr, { myVote: c.key, done: [...new Set([...(fr.done || []), S.you])] });
    send({ type: 'bravo', key: c.key, on: true });
    refresh();
  });
  const none = () => once('frame:none', () => {
    for (const x of fakes) { if (x.bravoMine) { x.bravoMine = false; x.bravos = Math.max(0, (x.bravos || 0) - 1); } }
    g.frame = Object.assign({}, fr, { myVote: null, done: [...new Set([...(fr.done || []), S.you])] });
    send({ type: 'frame_none' });
    refresh();
  });
  const head = h('div', { class: 'frame-head' },
    h('p', { class: 'headline' }, 'Frame one?'),
    framedNow.length
      ? h('p', { class: 'framed-now' + (myFramed ? ' ink' : '') }, myFramed ? 'Your caption is framed.' : 'Framed. It hangs in the Gallery.')
      : h('p', { class: 'sub' }, sitting ? 'You deal in from the next round.' : 'If a fake beat the real caption, frame it. A majority hangs it in the Gallery.'));
  const list = h('ul', { class: 'frame-list' + (fakes.length >= 6 ? ' many' : ''), 'aria-label': 'This round’s fakes' }, fakes.map((c) => {
    const own = c.mine || c.authorId === S.you;
    const picked = !own && mineVote === c.key;
    const tappable = !own && !sitting;
    const votes = c.bravos > 0 ? c.bravos : 0;
    return h('li', { class: (own ? 'own ' : '') + (picked ? 'picked ' : '') + (c.framed ? 'framed' : '') },
      h(tappable ? 'button' : 'div', { class: 'frame-tap', 'aria-pressed': tappable ? String(picked) : null, 'aria-label': tappable ? `Frame ${c.letter ? 'caption ' + c.letter : 'this one'}` : null, onclick: tappable ? () => vote(c) : null },
        h('span', { class: 'cap-text' }, c.text),
        h('span', { class: 'by sc' },
          h('span', { class: 'by-text' }, own ? 'You wrote it' : `${nameOf(c.authorId)} wrote it`,
            c.beatReal ? h('span', { class: 'beat-line' }, ' ·\u00a0Beat the real one.') : null,
            c.framed ? h('span', { class: 'framed-line' }, ' ·\u00a0Framed.') : null),
          h('span', { class: 'pick num' }, picked ? 'Your frame' : '', votes ? h('span', { class: 'n' }, picked ? ` · ${votes}` : String(votes)) : null))));
  }));
  list.appendChild(h('li', { class: 'more-cue sc', 'aria-hidden': 'true' }));
  const others = g.players.filter((p) => !(fr.done || []).includes(p.id) && p.connected && !p.gone && !p.sittingOut && p.id !== S.you).map(shownName);
  const foot = sitting ? waitLine(waitingFor(others))
    : done ? h('div', { class: 'frame-foot' }, waitLine(others.length ? waitingFor(others) : 'Waiting.'), mineVote ? Secondary('None', none) : null)
    : h('div', { class: 'frame-foot' }, Secondary('None', none));
  return [head, list, foot];
}

// ---- Read ----
function Read(g) {
  if (!isDealer()) return [CaptionList(g), waitLine(`${dealerName()} reads them aloud.`)];   // C12: look up from the phone
  // B11: the dealer's job in one line, in the hint style; B18: the list is set at reading size (`.read-dealer`, style.css)
  return [CaptionList(g), h('p', { class: 'note dealer-hint' }, 'Read them aloud. Then open the betting.'),
    StepBtn(g, 'Open the betting', () => once('next:read', () => send({ type: 'next', from: 'read' })))];
}

// ---- Bets ----
function stagedFor(g, max) {
  const key = `${g.code}:${g.round}:${g.phase}`;
  if (S.stagedKey !== key) { S.staged = []; S.stagedKey = key; }
  if (S.staged.length > max) S.staged = S.staged.slice(0, max);
  return S.staged;
}
// The state of this phone's bet, shared by the strip's instruction and the tray (owner, Dec 26: "if I should be betting,
// make that clear, and one or two")
function betInfo(g) {
  const m = me();
  const late = g.phase === 'late';
  const max = late ? Math.min(2, (m && m.chipsLeft) || 0) : 2;
  const placed = !!(g.myBet && g.myBet.placed);
  const sittingOut = !!(m && m.sittingOut);
  const done = placed || (late && max === 0) || sittingOut;
  const others = g.players.filter((p) => !p.placed && p.connected && !p.gone && !p.sittingOut && p.id !== S.you && (!late || p.chipsLeft > 0)).map(shownName);
  const staged = done ? [] : stagedFor(g, max);
  return { m, late, max, placed, sittingOut, done, others, staged };
}
const waitingFor = (names) => (names.length ? `Waiting for ${listNames(names)}.` : 'Waiting.');
// C15: the waiting list in the strip's label slot — two names in full, past two "Sam and 3 more"
// F4: at ≤ 375 with the list on the screen (full-list: the chip and See the cartoon beside the slot) the names would truncate
// ("WAITING FOR DANA …"), so from two names it is the count: "Waiting for 2."
const waitingShort = (names) => (names.length <= 2 ? waitingFor(names) : `Waiting for ${names[0]} and ${names.length - 1} more.`);
const waitingCount = (n) => `Waiting for ${n}.`;
function narrowWait(screen) {   // after fitPlay has decided full-list (measured), so the label is rewritten, never re-rendered
  if (window.innerWidth > 375 || !screen.classList.contains('full-list')) return;
  const el = screen.querySelector('.strip-row > .strip-label[data-waiting]');
  if (el && Number(el.dataset.waiting) >= 2) el.textContent = waitingCount(Number(el.dataset.waiting));
}
// The instruction in the strip, state-driven: what to do now, in one sentence, one line (C15; C12 leads with the goal,
// C13 says what the last chip pays)
export function betLine(g, b = betInfo(g)) {
  if (b.sittingOut) return 'You deal in from the next round.';
  if (b.done) {
    const n = b.placed ? ((g.myBet && g.myBet.chips) || []).length : 0;
    if (n) return 'Placed.';
    return b.placed ? 'Passed.' : 'No chips in hand.';
  }
  const s = b.staged;
  if (s.length === 0) return b.late ? (b.max === 1 ? 'Last chip. It pays one. Place it, or pass.' : 'Last chips. One each. Place them, or pass.') : 'Which one is real? Place one or two chips.';
  if (s.length >= 2) {
    if (s[0] === s[1]) return g.captions.find((c) => c.key === s[0] && c.faceDown) ? 'Blind Double Down. Tap Place.' : 'Double Down. Tap Place.';
    return 'Both chips placed. Tap Place.';
  }
  return b.max === 1 ? 'Last chip placed. Tap Place.' : 'One chip placed. Add another, or tap Place.';
}
// C7: the chip the dealer has staged, as every other phone sees it (`eye` in the view during the steal; cleared by the steal)
function eyeChipId(g) {
  if (g.phase !== 'steal') return null;
  const e = g.eye != null ? g.eye : g.stealEye;
  if (!e) return null;
  return typeof e === 'string' ? e : e.chipId || null;
}
function eyeLine(g) {
  const id = eyeChipId(g);
  const ch = id ? g.captions.flatMap((c) => c.chips || []).find((x) => x.id === id) : null;
  if (!ch) return `${dealerName()} is choosing a chip.`;
  return ch.ownerId === S.you ? `${dealerName()} is eyeing your chip.` : `${dealerName()} is eyeing ${poss(nameOf(ch.ownerId))} chip.`;
}
// The instruction row of the two-row strip, by phase
function instructLine(g, b) {
  if (g.phase === 'bets' || g.phase === 'late') return betLine(g, b || betInfo(g));
  if (g.phase === 'drop') return 'The chips are down.';   // D8: the drop's line, for the beat
  if (g.phase === 'steal') {
    if (isDealer()) return STEAL_HEADLINE;
    if (g.dealerAway && S.stripText !== quietLine()) return quietLine();   // R12, never twice (C7 of R2)
    return eyeLine(g);
  }
  if (g.phase === 'flip' && !g.flipped) return isDealer() ? '' : (g.dealerAway && S.stripText !== quietLine() ? quietLine() : `${dealerName()} is flipping the Closed Caption.`);
  return '';   // the flip's turn-over says nothing (B1); the row keeps its height so the drawing holds
}
// Every instruction the two-row strip can show this round, for the height reserved once per round (fitPlay: no shift)
function stripLines(g) {
  const longest = g.players.map(shownName).sort((a, b) => b.length - a.length)[0] || 'Someone';
  return ['Placed.', 'Passed.', 'No chips in hand.', 'You deal in from the next round.',
    'Which one is real? Place one or two chips.', 'One chip placed. Add another, or tap Place.',
    'Last chip. It pays one. Place it, or pass.', 'Last chips. One each. Place them, or pass.', 'Last chip placed. Tap Place.',
    'Blind Double Down. Tap Place.', 'Double Down. Tap Place.', 'Both chips placed. Tap Place.',
    'The chips are down.', STEAL_HEADLINE, `${longest} is eyeing ${poss(longest)} chip.`, `${longest} is flipping the Closed Caption.`];
}
function BetUI(g) {
  const b = betInfo(g);
  const { late, max, placed, staged } = b;
  const clock = g.clockEnd ? h('span', { class: 'clock num', 'data-clock': g.clockEnd }, '') : null;
  const more = g.phase === 'bets' && !g.moreTimeUsed ? TextBtn('+20 s', () => once('more_time', () => send({ type: 'more_time' })), { class: 'btn-text plain' }) : null;
  // The tray carries the chips, the clock and +20 s; the words are in the strip (owner, Dec 26). C14: the row is constant
  // through the phase — the hand on the left (spent chips as ghost rings once placed), +20 s, the clock at the right end.
  const slot = h('div', { class: 'btn-slot', 'aria-hidden': 'true' });   // C14: the Place button's room, kept once it is gone
  if (b.sittingOut) {
    return [h('div', { class: 'tray' }, h('span', { class: 'hand' }), more, clock), CaptionList(g, { showChips: late, stage: true }), slot];
  }
  if (b.done) {
    const mineKeys = placed ? ((g.myBet && g.myBet.chips) || []) : [];
    return [
      // F3: a chip still in hand stays filled; only the spent ones are ghost rings (one chip placed of two: ● ◯)
      h('div', { class: 'tray' }, h('span', { class: 'hand spent', 'aria-label': mineKeys.length < max ? 'Your chips: one placed, one in hand' : 'Your chips, placed' }, Array.from({ length: max }, (_, i) => Chip(S.you, i < max - mineKeys.length ? '' : 'ghost'))), more, clock),
      CaptionList(g, { staged: mineKeys, placed: true, showChips: late, stage: true }),
      slot,
    ];
  }
  // Tap a caption to stage a chip; tap your chip (or the caption, once your hand is empty) to take it back (§3).
  const tap = (c) => {
    if (c.mine) return;
    if (staged.length < max) staged.push(c.key);
    else { const i = staged.lastIndexOf(c.key); if (i >= 0) staged.splice(i, 1); }
    refresh();
  };
  const lift = (c) => { const i = staged.lastIndexOf(c.key); if (i >= 0) staged.splice(i, 1); refresh(); };
  const liftLast = () => { staged.pop(); refresh(); };
  const left = max - staged.length;
  const place = () => once('bet', () => { send({ type: 'bet', chips: staged.slice() }); if (!S.demo) { g.myBet = { placed: true, chips: staged.slice() }; render(); } });
  // The button says what it places: "Place one chip" / "Place two chips"; with nothing staged it waits, disabled
  const placeLabel = staged.length === 2 ? 'Place two chips' : staged.length === 1 ? 'Place one chip' : 'Place';
  return [
    h('div', { class: 'tray' },
      h('button', { class: 'hand', 'aria-label': 'Your chips. Tap to take the last one back.', onclick: staged.length ? liftLast : null },
        Array.from({ length: max }, (_, i) => Chip(S.you, i < left ? '' : 'ghost'))),
      more,
      clock),
    CaptionList(g, { staged, tap, lift, tappable: (c) => !c.mine, showChips: late, stage: true }),
    late
      ? h('div', { class: 'btn-row' },
        Secondary('Pass', () => once('pass', () => { send({ type: 'pass' }); if (!S.demo) { g.myBet = { placed: true, chips: [] }; render(); } })),
        Primary(placeLabel, place, { disabled: staged.length === 0 }))
      : Primary(placeLabel, place, { disabled: staged.length === 0 }),
  ];
}
function Bets(g) { return BetUI(g); }
function Late(g) { return BetUI(g); }

// ---- Drop ----
function Drop(g) {
  return [CaptionList(g, { showChips: true, dropAt: g.phaseAt })];
}

// ---- Steal ----
// B6: the steal is staged, then taken. A tap on a chip stages it (`S.stealStage`, per round); the button commits.
function stealStaged(g) {
  const key = `${g.code}:${g.round}:steal`;
  if (!S.stealStage || S.stealStage.key !== key) S.stealStage = { key, chipId: null };
  return S.stealStage;
}
// C4 / C9: under the list, two reserved rows — a muted note and the button's 48 px slot. Nothing staged: the note is empty
// and the slot carries "Any chip but your own. On the real caption it pays you."; staged: the note says the stakes
// ("Real: the points are yours. Fake: nothing.") and the slot holds the one button, "Take Sam’s chip". No question, no
// disabled button. C7: staging tells the table (`steal_eye`), so every other phone sees the ring and the line.
const STEAL_NOTE = 'Any chip but your own. On the real caption it pays you.';
const STEAL_STAKES = 'Real: the points are yours. Fake: nothing.';
function Steal(g) {
  if (isDealer()) {
    const st = stealStaged(g);
    const chip = st.chipId ? g.captions.flatMap((c) => c.chips || []).find((ch) => ch.id === st.chipId) : null;
    if (!chip) st.chipId = null;
    const owner = chip ? poss(nameOf(chip.ownerId)) : null;
    const stage = (ch) => { st.chipId = st.chipId === ch.id ? null : ch.id; send({ type: 'steal_eye', chipId: st.chipId }); refresh(); };
    const take = () => once('steal', () => { if (st.chipId) send({ type: 'steal', chipId: st.chipId }); });
    return [CaptionList(g, { showChips: true, stealable: true, stagedChip: st.chipId, steal: stage }),
      h('p', { class: 'line steal-note' }, chip ? STEAL_STAKES : ''),
      chip ? Primary(`Take ${owner} chip`, take) : h('p', { class: 'line steal-slot' }, STEAL_NOTE)];
  }
  return [CaptionList(g, { showChips: true, eyeChip: eyeChipId(g) })];   // the line is the strip's instruction row (C7)
}
// B2: one tap after the steal — the held button (after the 2.5 s glide) is the flip itself; the server turns the Closed
// Caption over on `next { from: "stolen" }`.
// The steal is a moment (owner, Dec 26: "it should piss someone off"). For the first 4 s of the stolen phase every phone
// gets a full-width card in place of the list: the victim "Nick took your chip.", the table "Nick took Sam’s chip.", the dealer
// "You took Sam’s chip." — the caption it sat on, and one dry line. The lines rotate by round (the same line on every phone
// at the table); the dealer's Flip waits the 4 s. No exclamation marks, the house voice.
const STEAL_HEADLINE = 'Take a chip. Choose your enemy.';
const STEAL_MS = 2500;   // the dealer's Flip appears under the card after 2.5 s (the server's own hold); the card itself stays until the flip (C3)
const STEAL_VICTIM = [
  'You were using that.', '{dealer} will be hearing about this.', 'It was a good chip.', 'Nobody saw anything.',
  'Consider it a loan.', 'Dealers. Honestly.', 'It is not coming back.', 'Remember this when you deal.',
  'The chip knew too much.', 'Let it go. Or don’t.', 'Breathe.', 'There is no appeals process.',
];
// C8: lines with memory, from `steals` (every steal this game: { round, dealerId, fromId }); they come before the pool
const STEAL_MEMORY = {
  payback: { victim: 'You had this coming.', table: 'Payback. {victim} started this.' },
  type: { victim: '{dealer} has a type. It is you.', table: '{dealer} has a type.' },
  again: { victim: 'Again. {dealer} has a favorite.', table: '{dealer}, again. {victim}, again.' },
  marked: { victim: 'Again. The table has found its mark.', table: '{victim}, again. Different dealer, same idea.' },
};
function stealMemory(g, dealerId, victimId) {
  const hist = (g.steals || []).filter((s) => s && s.round < g.round);
  if (hist.some((s) => s.dealerId === victimId && s.fromId === dealerId)) return 'payback';
  const same = hist.filter((s) => s.dealerId === dealerId && s.fromId === victimId).length;
  if (same >= 2) return 'type';
  if (same === 1) return 'again';
  if (hist.some((s) => s.fromId === victimId)) return 'marked';
  return null;
}
const STEAL_TABLE = [
  '{victim} had plans for that one.', 'A word with {dealer}, later.', 'The table notes it.', '{victim} is taking it well. Outwardly.',
  'Somebody check on {victim}.', 'The deal passes left. So does the grudge.', '{dealer} chose {victim}. Draw your own conclusions.',
  '{victim} will remember this.', 'Nobody is surprised.', 'That one had {victim}’s name on it. Had.',
  '{dealer}, with the confidence of a dealer.', '{victim} is counting to ten.',
];
const STEAL_DEALER = 'If that caption is the real one, the points are yours.';
export function stealLine(pool, g, dealer, victim) {
  let seed = 0; for (const ch of String(g.code || '')) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
  const line = pool[(seed + (g.gameNo || 0) * 5 + (g.round || 0)) % pool.length];
  return line.replace(/\{dealer\}/g, dealer).replace(/\{victim\}/g, victim);
}
// The card (C2 b): it leads the screen on every phone, the print stepped back; the headline names the letter (C6), the
// caption the chip sat on ("yours" when it is the reader's own fake, D10), the victim's stakes (C5 a), one dry line.
export function StealCard(g) {
  const st = g.stolen; if (!st) return null;
  const dealer = dealerName(), victim = nameOf(st.fromId);
  const on = g.captions.find((c) => c.key === st.captionKey || (c.chips || []).some((ch) => ch.id === st.chipId));
  const chip = on ? (on.chips || []).find((ch) => ch.id === st.chipId) : null;
  const role = st.fromId === S.you ? 'victim' : isDealer() ? 'dealer' : 'table';
  const off = on ? (on.faceDown ? ' off the Closed Caption' : on.letter ? ` off ${on.letter}` : '') : '';
  const big = role === 'victim' ? `${dealer} took your chip${off}.` : role === 'dealer' ? `You took ${poss(victim)} chip${off}.` : `${dealer} took ${poss(victim)} chip${off}.`;
  const mem = stealMemory(g, g.dealerId, st.fromId);
  const fill = (s) => s.replace(/\{dealer\}/g, dealer).replace(/\{victim\}/g, victim);
  const dry = role === 'dealer' ? STEAL_DEALER
    : mem ? fill(STEAL_MEMORY[mem][role]) : stealLine(role === 'victim' ? STEAL_VICTIM : STEAL_TABLE, g, dealer, victim);
  // C5(a): what the victim stands to lose — the chip's price on the real caption
  const pts = chip && chip.blind === false ? 'that point is' : chip && on && on.faceDown && chip.blind ? 'those five points are' : 'those two points are';
  const stakes = role === 'victim' ? `If that one is real, ${pts} ${poss(dealer)} now.` : null;
  return h('section', { class: 'steal-card ' + role, role: 'status' },
    h('p', { class: 'big' }, big),
    on && on.text ? h('p', { class: 'on' }, on.text, on.mine ? h('span', { class: 'you-tag' }, 'yours') : null) : on && on.faceDown ? h('p', { class: 'on sc' }, 'The Closed Caption') : null,
    stakes ? h('p', { class: 'stakes' }, stakes) : null,
    h('p', { class: 'dry' }, dry));
}
// C3: the card holds on every phone until the dealer flips; the dealer's Flip comes under it after 2.5 s (B2: it is the
// flip itself). The list with the recolored chip returns at the flip, where the last chips need it.
function Stolen(g) {
  const st = g.stolen;
  const parts = st ? [StealCard(g)] : [CaptionList(g, { showChips: true })];
  if (isDealer()) {
    const ready = now() - g.phaseAt >= STEAL_MS;
    parts.push(Primary('Flip the Closed Caption', () => once('next:stolen', () => send({ type: 'next', from: 'stolen' })), { class: 'btn btn-primary appear' + (ready ? ' shown' : ''), disabled: !ready, 'data-enable-at': ready ? null : g.phaseAt + STEAL_MS }));
  }
  return parts;
}

// ---- Flip ----
function Flip(g) {
  if (!g.flipped) {
    return [CaptionList(g, { showChips: true }),
      isDealer() ? StepBtn(g, 'Flip the Closed Caption', () => once('next:flip', () => send({ type: 'next', from: 'flip' }))) : waitLine(`${dealerName()} is flipping the Closed Caption.`)];
  }
  return [CaptionList(g, { showChips: true, flipAt: g.phaseAt })];
}

// ---- Reveal ----
const WHY = { blind: 'blind', blind_fd: 'blind, face-down', 'blind-face-down': 'blind, face-down', late: 'late', writer: 'writer', revenge: 'revenge' };   // C1: no `returned`
// C11: who found the real caption (by original placer) and whose chip was taken from whom — from the view, else from the chips
function foundBy(c) {
  if (Array.isArray(c.foundBy) && (c.foundBy.length || !(c.chips || []).length)) return c.foundBy;
  const seen = [];
  for (const ch of c.chips || []) { const p = ch.placedBy || (ch.stolen ? ch.fromId : ch.ownerId); if (p && !seen.includes(p)) seen.push(p); }
  return seen;
}
function takenFrom(c) {
  if (Array.isArray(c.takenFrom) && c.takenFrom.length) return c.takenFrom;
  return (c.chips || []).filter((ch) => ch.stolen && ch.fromId).map((ch) => ({ chipId: ch.id, fromId: ch.fromId, byId: ch.ownerId }));
}
const youFirst = (pids) => { const names = pids.filter((p) => p !== S.you).map(nameOf); if (pids.includes(S.you)) names.unshift('you'); return names; };
// The sentences: "Found by Dana and Lee." · "You found it." · "Nobody found it. Nick takes four." · "Sam’s chip, taken by Nick."
function foundSentences(c) {
  const out = [];
  const f = foundBy(c);
  // F6: on the dealer's own phone, second person — "Nobody found it. You take four." (beside "+4 you, revenge")
  if (!f.length) out.push((c.points || []).some((p) => p.why === 'revenge') ? (isDealer() ? 'Nobody found it. You take four.' : `Nobody found it. ${dealerName()} takes four.`) : 'Nobody found it.');
  else if (f.length === 1 && f[0] === S.you) out.push('You found it.');
  else out.push(`Found by ${listNames(youFirst(f))}.`);
  for (const t of takenFrom(c)) out.push(`${t.fromId === S.you ? 'Your' : poss(nameOf(t.fromId))} chip, taken by ${t.byId === S.you ? 'you' : nameOf(t.byId)}.`);
  return out;
}
// C19: this phone's own chips on a fake, by the chips placed by it (the view's flag says so; the count is in `chips[]`)
function fellForIt(c) {
  if (c.real || !c.revealed) return { n: 0, late: false };
  const mine = (c.chips || []).filter((ch) => (ch.placedBy ? ch.placedBy === S.you : (ch.stolen ? ch.fromId === S.you : ch.ownerId === S.you)));
  if (!mine.length && c.youFellForIt !== true) return { n: 0, late: false };
  return { n: Math.max(1, mine.length), late: mine.length > 0 && mine.every((ch) => ch.blind === false) };
}
function shownCaption(g) {
  let c = g.captions[g.step];
  if (!c || !c.revealed) { const rev = g.captions.filter((x) => x.revealed); c = rev[rev.length - 1] || c; }
  return c;
}
function chipLabel(ch) {
  const owner = ch.ownerId === S.you ? 'yours' : poss(nameOf(ch.ownerId));
  if (ch.stolen && ch.fromId) return `${ch.fromId === S.you ? 'yours' : poss(nameOf(ch.fromId))}, now ${owner}`;
  return ch.ownerId === S.you ? 'you' : nameOf(ch.ownerId);
}
export function RevealBlock(g, c, opts = {}) {
  const shown = g.captions.filter((x) => x.revealed).length;
  const total = g.captions.length;
  const also = c.alsoBy || (c.real && c.authorId && c.authorId !== 'real' ? c.authorId : null);
  // C17(a) / C18: the kicker names the letter on every step ("C · 4 of 5"; the face-down one "The Closed Caption · 2 of 5");
  // the real caption's step carries THE REAL CAPTION there, in ink, with no counter (it is always last).
  const kicker = c.real ? 'The real caption' : `${c.faceDown ? 'The Closed Caption' : c.letter || ''} · ${shown} of ${total}`;
  // The who line keeps only what is new: a fake's writer (C19: "You fell for it." on the phone whose chip sits on it); on the
  // real caption's step "The Closed Caption." (B1) and "Sam wrote it too." (R3)
  let who;
  if (c.real) {
    const bits = [];
    if (c.wasFaceDown) bits.push('The Closed Caption.');
    if (also) bits.push(`${also === S.you ? 'You' : nameOf(also)} wrote it too.`);
    who = h('p', { class: 'who real' }, bits.join(' '));
  } else {
    const fell = fellForIt(c);
    const second = fell.n >= 2 ? ' You fell for it twice.' : fell.n === 1 ? (fell.late ? ' You fell for it late.' : ' You fell for it.') : '';
    who = h('p', { class: 'who' + (fell.n ? ' ink' : '') }, (c.authorId === S.you ? 'You wrote it.' : `${nameOf(c.authorId)} wrote it.`) + second);
  }
  // REVIEW5_DESIGN M1: every slot is rendered on every step (empty when unused, each with its min-height in CSS), the framed
  // line in a slot of its own, so the block's height does not depend on the step and the print above it never moves.
  const block = h('section', { class: 'reveal' + (c.real ? ' real' : '') },   // the real caption's step is set heavier (owner, Dec 26)
    h('p', { class: 'progress sc' + (c.real ? ' ink' : '') }, kicker),
    h('p', { class: 'big' }, c.text),
    who);
  if (c.real) {
    // C11: who found it, and whose chip was taken from whom, in ink, in place of the chips
    block.appendChild(h('div', { class: 'chips-line found' }, foundSentences(c).join(' ')));
  } else if (c.chips && c.chips.length) {
    block.appendChild(h('div', { class: 'chips-line' }, c.chips.map((ch) => h('span', { class: 'chipset' }, Chip(ch.ownerId, ch.blind ? '' : 'late'), h('span', { class: 'who' }, chipLabel(ch))))));
  } else block.appendChild(h('div', { class: 'chips-line' }, c.framed ? null : h('span', { class: 'muted' }, 'Nobody fell for it.')));   // B35(f): a framed fake keeps its framed line alone
  // Points by reason; a stolen chip's points on the real caption read "+2 Nick, Sam’s chip" (C11)
  const taken = c.real ? takenFrom(c).slice() : [];
  const whyOf = (p) => {
    if (c.real && ['blind', 'blind_fd', 'late'].includes(p.why)) {
      const i = taken.findIndex((t) => t.byId === p.pid);
      if (i >= 0) { const t = taken.splice(i, 1)[0]; return `${t.fromId === S.you ? 'your' : poss(nameOf(t.fromId))} chip`; }
    }
    return WHY[p.why] || '';
  };
  block.appendChild(h('div', { class: 'pts num' }, (c.points || []).map((p) => { const w = whyOf(p);
    return h('span', null, h('b', null, (p.pts > 0 ? '+' : '') + p.pts), ' ', p.pid === S.you ? 'you' : nameOf(p.pid), w ? `, ${w}` : ''); })));
  // Two honors (owner, Dec 27): BEAT THE REAL ONE (ink, automatic: more of the table than the real caption) above the framed
  // line (accent, the Bravo majority); both in the one reserved slot, each its own line
  block.appendChild(h('div', { class: 'framed' },
    c.beatReal ? h('span', { class: 'beat-line' }, 'Beat the real one.') : null,
    c.framed ? h('span', { class: 'framed-line' }, 'Framed. It hangs in the Gallery.') : null));
  // C20: the wait line sits above the Bravo! button on the other phones; the dealer's Next follows the block
  if (opts.wait) block.appendChild(h('div', { class: 'wait' }, opts.wait));
  // (the Bravo! foot left the reveal, owner Dec 27: one Frame moment after the real caption instead)
  return block;
}
// M1: the one thing the slots cannot reserve is wrapping (a three-line caption, a chips line or a points line that wraps on a
// narrow phone). Once per reveal sequence the block is measured for every caption of the round (text and chips are known
// from the bets; the points of an unrevealed caption are stood in for by one entry per chip plus the writer's, which is what
// the engine awards at most) and the tallest becomes the block's min-height for the whole sequence.
function revealHeight(screen, g) {
  const key = `${g.code}:${g.round}:reveal:${window.innerWidth}x${window.innerHeight}`;
  if (S.revealH && S.revealH.key === key) return S.revealH.h;
  const act = screen.querySelector('.action');
  const probe = h('div', { style: `position:absolute;left:0;top:0;width:${act ? act.clientWidth : screen.clientWidth}px;visibility:hidden;pointer-events:none` });
  screen.appendChild(probe);
  let max = 0;
  for (const c of g.captions) {
    const chips = c.chips || [];
    const points = c.revealed ? c.points : [...chips.map((ch) => ({ pid: ch.ownerId, pts: 2, why: ch.blind ? 'blind' : 'late' })), { pid: c.authorId || S.you, pts: 1, why: 'writer' }];
    const stand = Object.assign({}, c, { revealed: true, text: c.text || '', authorId: c.authorId || S.you, real: !!c.real, points, framed: true, beatReal: !c.real });   // both honors stood in, so the slot's two lines are reserved
    const b = RevealBlock(g, stand, isDealer() ? {} : { wait: waitLine(`${dealerName()} is revealing.`) }); probe.appendChild(b);
    max = Math.max(max, b.getBoundingClientRect().height); b.remove();
  }
  probe.remove();
  S.revealH = { key, h: Math.ceil(max) };
  return S.revealH.h;
}
function Reveal(g) {
  const c = shownCaption(g);
  if (!c) return [Line('')];
  const last = g.captions.filter((x) => x.revealed).length >= g.captions.length;
  if (isDealer()) return [RevealBlock(g, c), StepBtn(g, 'Next', () => once('next:reveal', () => send({ type: 'next', from: `reveal:${g.step}` })))];   // the last Next opens the Frame moment (Dec 27), so no "Scores" label
  return [RevealBlock(g, c, { wait: waitLine(`${dealerName()} is revealing.`) })];
}

// ---- Scores ----
function Scores(g) {
  const rows = seated(g).slice().sort((a, b) => b.score - a.score || b.fooled - a.fooled);
  // C3: six or more seated → compact standings; under 700 px the Round column goes and the round points follow the name
  const compact = rows.length >= 6;
  const inline = compact && window.innerHeight <= 700;
  const rp = (p) => ((g.roundScores[p.id] || 0) > 0 ? '+' + g.roundScores[p.id] : '0');
  const table = h('table', { class: 'table num' + (compact ? ' compact' : '') },
    h('thead', null, h('tr', null, h('th', null, ''), inline ? null : h('th', { class: 'r' }, 'Round'), h('th', { class: 'r' }, 'Total'))),
    h('tbody', null, rows.map((p) => h('tr', { class: p.id === S.you ? 'you' : '' },
      h('td', null, h('span', { class: 'name' }, Chip(p.id), shownName(p), inline ? h('span', { class: 'rp num' }, rp(p)) : null)),
      inline ? null : h('td', { class: 'r muted' }, rp(p)),
      h('td', { class: 'r' }, p.score)))));
  // B9(a) / C32: the fakes by people fooled, most first (ties: framed first, then Bravo count, then list order); the count on
  // the by-line. An old server sends no `fooled`: then the by-line counts chips and says so (D13).
  const people = (g.captions || []).some((c) => typeof c.fooled === 'number');
  const fooledOf = (c) => (typeof c.fooled === 'number' ? c.fooled : (c.chips || []).length);
  const fooledText = (n) => (people ? ` · fooled ${n}` : ` · ${n} ${n === 1 ? 'chip' : 'chips'}`);
  const fakes = (g.captions || []).filter((c) => !c.real && c.text)
    .map((c, i) => ({ c, i })).sort((a, b) => fooledOf(b.c) - fooledOf(a.c) || (b.c.framed ? 1 : 0) - (a.c.framed ? 1 : 0) || (b.c.bravos || 0) - (a.c.bravos || 0) || a.i - b.i).map((x) => x.c);
  const list = fakes.length ? h('div', { class: 'round-list' + (fakes.length >= 6 ? ' many' : '') },
    h('p', { class: 'h sc' }, 'This round'),
    // B20: one column — the caption spans the full measure and the Bravo! control (or your own row's muted count, L1) sits
    // on the by-line, right-aligned on its baseline
    h('ul', null, fakes.map((c) => { const own = c.mine || c.authorId === S.you; const n = fooledOf(c); return h('li', null,
      h('span', { class: 'cap' },
        h('span', { class: 'cap-text' }, c.text),
        h('span', { class: 'by sc' }, h('span', { class: 'by-text' }, c.authorId === S.you ? 'You wrote it' : `${nameOf(c.authorId)} wrote it`, n > 0 ? fooledText(n) : '',
          // the stolen chip that paid this writer, named in ink (owner, Dec 26: the steal is a moment)
          ...(c.chips || []).filter((ch) => ch.stolen && ch.fromId).slice(0, 1).map((ch) => h('span', { class: 'stolen-from' }, ` · stolen from ${ch.fromId === S.you ? 'you' : nameOf(ch.fromId)}`)),
          c.beatReal ? h('span', { class: 'beat-line' }, ' ·\u00a0Beat the real one.') : null,   // two honors: automatic, in ink
          c.framed ? h('span', { class: 'framed-line' }, ' ·\u00a0Framed.') : null)))); }),   // no frame control here (owner, Dec 27): the Frame moment came before
    h('li', { class: 'more-cue sc', 'aria-hidden': 'true' }))) : null;
  const last = lastRound(g);
  const nd = nextDealerId(g);
  return [table, list,
    !last && nd ? h('p', { class: 'deals-next' + (nd === S.you ? ' ink' : '') }, nd === S.you ? 'You deal next.' : `${nameOf(nd)} deals next.`) : null,   // C28(a)
    isDealer() ? StepBtn(g, last ? 'See the results' : 'Next round', () => once('next:scores', () => send({ type: 'next', from: 'scores' }))) : waitLine(`Waiting for ${dealerName()}.`)].filter(Boolean);
}
function Unknown() { return [Line('One moment.')]; }

// ---- Ending ----
function nightWinners(e) {
  if (Array.isArray(e.nightWinners)) return e.nightWinners;
  return e.nightWinner ? [e.nightWinner] : [];
}
function framedFor(e, w) {
  return (e.framed || []).find((x) => x.caption === w.caption && (w.cartoonId == null || x.cartoonId === w.cartoonId)) || Object.assign({ image: `card_${w.cartoonId}.jpg` }, w);
}
// Nobody voted at all: no Caption of the Night, but every frame still hangs (the Gallery took them when they were framed)
const noVotesLine = (n) => `No votes. ${n === 2 ? 'Both' : 'All ' + (['', '', '', 'three', 'four', 'five', 'six', 'seven', 'eight'][n] || n)} hang in the Gallery.`;
// The ending's three screens (B33 / B30(a)): "The verdicts" (the winner, the standings folded into the verdict rows), the
// framed step (one framed caption, or the Caption of the Night vote while it is open), and the last screen. The server still
// counts four steps (0 standings · 1 verdicts · 2 framed/vote · 3 final): step 1 renders as step 0 and the host's phone moves
// past it by itself, and once the vote closes at step 2 the phone shows the last screen and moves on by itself, so the
// closed tally is never a screen (`autoAdvance`, below). The kind, not the step, keys the screen's fade.
function endingKind(g) {
  const e = g.ending || {}; const framed = e.framed || []; const step = g.step || 0;
  if (step <= 1) return 'verdicts';
  if (step === 2) return framed.length === 1 || (framed.length > 1 && e.voteOpen === true) ? 'framed' : 'final';
  return 'final';
}
function autoAdvance(g) {
  if (S.demo || !g || g.phase !== 'ending') return;
  const step = g.step || 0; const e = g.ending || {}; const framed = e.framed || [];
  const skip = step === 1 || (step === 2 && framed.length > 1 && e.voteOpen === false);
  if (!skip) return;
  const key = `${g.code}:${g.gameNo || 0}:${step}`;
  if (S.autoKey === key) return;
  const mover = g.dealerAway && g.moverId === S.you;
  if (!(g.hostId === S.you || mover)) return;
  S.autoKey = key;
  send(mover ? { type: 'move_on' } : { type: 'next', from: `ending:${step}` });
}
// B28: four lines of plain text, house voice; only fakes are ever quoted
function nightText(g) {
  const e = g.ending || {};
  const d = new Date(now());
  const date = d.toLocaleString('en-US', { month: 'long', day: 'numeric' });
  const standings = (e.standings || []).map((s) => `${nameOf(s.pid)} ${s.score}`).join(' · ');
  const w = nightWinners(e)[0];
  const lines = [`Closed Caption · ${date}`, standings];
  if (w && w.caption) lines.push(`Caption of the Night: “${w.caption}” — ${w.author || 'Someone'}`);
  lines.push(`${location.origin}/`);
  return lines.join('\n');
}
// B27: share.js renders the print with its caption and credit to a PNG and opens the share sheet (copy-link fallback)
async function shareFramedEntry(entry, opts, btn) {
  let r = null;
  try { r = await shareFramed(entry, opts); } catch (e) { r = null; }
  if ((r === 'copied' || r === 'downloaded') && btn) { btn.textContent = r === 'copied' ? 'Link copied' : 'Saved'; setTimeout(() => { btn.textContent = 'Share'; }, 2000); }
}
async function shareNightText(text, btn) {
  let r = null;
  try { r = await shareNight(text); } catch (e) { r = null; }
  if (r === 'copied' && btn) { btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Share'; }, 2000); }
}
function ShareBtn(entry, opts) {
  const b = TextBtn('Share', () => once('share:' + (entry.cartoonId || '') + entry.caption, () => shareFramedEntry(entry, opts, b)), { class: 'btn-text share' });
  return b;
}
async function shareBestEntry(entry, opts, btn) {
  let r = null;
  try { r = await shareBest(entry, opts); } catch (e) { r = null; }
  if ((r === 'copied' || r === 'downloaded') && btn) { btn.textContent = r === 'copied' ? 'Copied' : 'Saved'; setTimeout(() => { btn.textContent = 'Share'; }, 2000); }
}
const fmtRating = (v) => v.rating.toLocaleString('en-US');
const fmtDelta = (d) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0');   // D2: the house minus (U+2212), never a hyphen
function Ending(oldPrint) {
  const g = G(); const e = g.ending || {}; const step = g.step || 0;
  const hostMe = isHost();
  const next = () => once('next:ending', () => send({ type: 'next', from: `ending:${step}` }));
  const framed = e.framed || [];
  const voteOpen = framed.length > 1 && e.voteOpen === true;   // R7: the host's Next waits for the vote; counts show when it closes
  const winners = nightWinners(e);
  const kind = endingKind(g);
  const last = kind === 'final';
  // the picture is warm by the time the control is tapped (the share sheet needs the gesture)
  for (const w of winners.slice(0, 2)) { try { prewarmShare(framedFor(e, w)); } catch (er) { /* a picture that will not warm still shares */ } }
  const vote = kind === 'framed' && framed.length > 1;
  const screen = h('main', { class: 'screen ending ' + (last ? 'fixed' : vote ? 'fixed vote' : 'scrolls') });   // D11: the vote's body scrolls, Next stays at the foot
  const title = kind === 'verdicts' ? 'The verdicts' : kind === 'framed' ? (framed.length > 1 ? 'Caption of the Night' : 'Framed tonight') : 'Closed Caption';
  const ask = LeaveCtl();   // Leave on the ending too (owner, Dec 26); Done below leaves without the question
  const asking = ask && ask.classList.contains('leave-confirm');
  screen.appendChild(h('header', { class: 'head' }, ask || h('span', { style: 'width:44px' }), h('span', { class: 'wordmark' }, asking ? '' : title), h('span', { style: 'width:44px' })));
  const body = h('div', { class: 'body' + (last ? ' centered' : '') });
  screen.appendChild(body);

  if (kind === 'verdicts') {
    // B33: the winner line, then one row per player — name with "30 points · fooled 12 times" beneath, rating and delta on the right,
    // the verdict line under — winner first, then by finish. B32(b): the winner's best fake, quoted, under the winner line.
    const w = (e.winnerIds || []).map(nameOf);
    const winnerBlock = h('div', { class: 'winner' },
      h('p', { class: 'nm' }, w.length > 1 ? `${listNames(w)} share it.` : `${w[0] || ''} wins.`),
      h('p', { class: 'sub' }, g.round > 1 ? `${g.round} rounds.` : ''));
    const best = bestFake(e, (e.winnerIds || [])[0]);
    if (best && best.caption) winnerBlock.appendChild(h('p', { class: 'best' }, h('span', { class: 'caption' }, `“${best.caption}”`), h('span', { class: 'sc credit' }, `fooled ${numWord(best.fooled)}`)));
    body.appendChild(winnerBlock);
    const standings = e.standings || [];
    const order = standings.length ? standings.map((s) => s.pid) : (e.verdicts || []).map((v) => v.pid);
    const vOf = (pid) => (e.verdicts || []).find((v) => v.pid === pid);
    const sOf = (pid) => standings.find((s) => s.pid === pid);
    body.appendChild(h('ul', { class: 'verdicts' }, order.map((pid) => {
      const v = vOf(pid); const st = sOf(pid);
      const you = pid === S.you;   // D10: the reader's own row is marked, as on the scores
      const fooledN = st ? (typeof st.fooledPeople === 'number' ? st.fooledPeople : st.fooled) : 0;   // C32: people, not chips
      // F5: the per-player count is people summed over rounds, so it reads as events — "fooled 9 times", never "9 fooled" at a four-seat table
      const beat = st && st.beatReal > 0 ? ` · beat the real one ${timesWord(st.beatReal)}` : '';   // two honors: omitted at 0
      const tally = st ? `${st.score} ${st.score === 1 ? 'point' : 'points'} · ${fooledTimes(fooledN)}${beat}` : '';
      return h('li', { class: you ? 'you' : '' },
        h('div', { class: 'row' },
          h('span', { class: 'name' }, h('span', { class: 'chipcell' }, Chip(pid)), nameOf(pid)),
          // C31(a): "1,212 +12" while provisional (the footnote says so once); "1,412 · Candidate +24" once settled with a title
          v ? h('span', { class: 'rating num' }, h('b', null, fmtRating(v)), !v.provisional && v.title ? ` · ${v.title} ` : ' ', h('span', { class: 'delta' + (v.delta > 0 ? ' up' : '') }, fmtDelta(v.delta))) : null),
        tally ? h('p', { class: 'tally num' }, tally) : null,
        v ? h('p', { class: 'vline' }, v.line) : null,
        v && v.extra ? h('p', { class: 'note' }, v.extra) : null);
    })));
    if ((e.verdicts || []).some((v) => v.provisional)) body.appendChild(h('p', { class: 'note provisional-note' }, 'Ratings are provisional for the first three games.'));
  } else if (kind === 'framed') {
    if (framed.length === 1) body.appendChild(FramedCard(framed[0], null, null, { share: true }));
    else {
      // The vote, while it is open (B30(a): it closes into the last screen; there is no closed tally)
      const pendingIds = Array.isArray(e.waitingOn) ? e.waitingOn
        : g.players.filter((p) => !p.gone && !p.sittingOut && p.connected !== false && p.voted === false).map((p) => p.id);
      const meLeft = pendingIds.includes(S.you);
      const pending = pendingIds.filter((id) => id !== S.you).map(nameOf);
      body.appendChild(h('p', { class: 'note', style: 'text-align:center;margin-bottom:12px' }, 'Pick one. Not your own.'));
      body.appendChild(h('ul', { class: 'vote-list' + (framed.length >= 3 ? ' three' : '') }, framed.map((f) => {
        const own = f.authorId === S.you;
        const src = imageUrl(f.image || `card_${f.cartoonId}.jpg`);
        return h('li', null, h('button', { class: own ? 'own' : null, 'aria-pressed': String(!!f.myVote), disabled: own, 'aria-label': own ? 'Your caption' : `Vote for ${poss(f.author || 'Someone')} caption`,
          onclick: () => once('vote', () => { framed.forEach((x) => { x.myVote = false; }); f.myVote = true; send({ type: 'finale_vote', cartoonId: f.cartoonId, caption: f.caption }); render(); }) },
        h('span', { class: 'print poster' }, h('img', { src, alt: 'Cartoon' })),
        h('span', { class: 'caption' }, f.caption),
        h('span', { class: 'by' }, own ? 'yours' : f.myVote ? `${f.author || 'Someone'} · your vote` : (f.author || 'Someone'))));   // D8: the vote is marked in ink and words, never the accent
      })));
      body.appendChild(h('p', { class: 'line vote-line' }, h('span', null, pending.length ? `Waiting for ${listNames(pending)} to vote.` : meLeft ? 'Your vote closes it.' : 'Waiting for the table to vote.'), e.voteEnds ? h('span', { class: 'clock num', 'data-clock': e.voteEnds }, '') : null));
    }
  } else {
    // C30: one Share on the last screen — the picture with the night's four lines as its text
    const cast = framed.reduce((a, f) => a + (f.votes || 0), 0);
    const night = nightText(g);
    const w = (e.winnerIds || []).map(nameOf);
    const took = w.length > 1 ? `${listNames(w)} shared it.` : `${w[0] || 'Someone'} took it.`;
    if (winners.length === 1) {
      // B30(a): the tally rides on the by-line, winner only — "Dana · 3 of 4 votes"; a single frame (B31) was never voted on
      const f = framedFor(e, winners[0]);
      const by = framed.length > 1 && cast > 0 ? `${f.author || 'Someone'} · ${f.votes != null ? f.votes : cast} of ${cast} ${cast === 1 ? 'vote' : 'votes'}` : null;
      body.appendChild(FramedCard(f, 'Caption of the Night', null, { share: true, by, text: night }));
    } else if (winners.length > 1) {
      const each = winners.map((w2) => framedFor(e, w2)); const n = each[0].votes;
      body.appendChild(h('p', { class: 'sc accent', style: 'text-align:center;margin-bottom:4px' }, 'Caption of the Night · Shared'));
      body.appendChild(h('p', { class: 'note', style: 'text-align:center;margin-bottom:10px' }, `${listNames(each.map((f) => f.author || 'Someone'))}${n ? ` · ${n} each` : ''}`));
      body.appendChild(h('div', { style: 'display:flex;flex-direction:column;gap:14px;min-height:0;overflow:hidden' }, each.map((f, i) => FramedCard(f, null, 'small', { share: i === 0, text: night }))));
    } else {
      // C29(a): nothing framed tonight — the winner's best fake closes the show, in an ink frame (never "Framed"), with its
      // print, the caption, "Nick · fooled four" and the one Share; "Nick took it." is the small-caps label over the card
      const best = bestFake(e, (e.winnerIds || [])[0]);
      if (best && best.caption && best.cartoonId != null) {
        const entry = { cartoonId: best.cartoonId, image: best.image || `card_${best.cartoonId}.jpg`, caption: best.caption, author: w[0] || 'Someone', at: now(), fooled: best.fooled,
          table: seated(g).filter((p) => p.id !== (e.winnerIds || [])[0]).map(shownName) };
        try { prewarmShare(entry); } catch (er) { /* shares anyway */ }
        body.appendChild(FramedCard(entry, took, null, { share: true, kind: 'best', by: `${entry.author} · fooled ${numWord(best.fooled || 0)}`, text: night }));
      } else {
        body.appendChild(h('p', { class: 'headline', style: 'text-align:center' }, took));
        const sb = TextBtn('Share', () => once('share:night', () => shareNightText(night, sb)));
        body.appendChild(h('p', { class: 'by with-share lone', style: 'text-align:center' }, sb));
      }
      if (framed.length > 1) body.appendChild(h('p', { class: 'note', style: 'text-align:center;margin-top:10px' }, noVotesLine(framed.length)));
    }
  }

  const foot = h('div', { class: 'foot' });
  if (!last) {
    const waits = kind === 'framed' && voteOpen;
    if (hostMe) foot.appendChild(StepBtn(g, 'Next', next, { disabled: waits }));
    else if (g.dealerAway && g.moverId === S.you) {
      // REVIEW4_ENG S1: the host's phone has been off DEALER_AWAY_MS in the ending; this phone may move the table on
      // (the vote step still waits for the vote to close on its own clock, so the button waits with it)
      foot.appendChild(Secondary(`Move on without ${nameOf(g.hostId)}`, () => once('move_on', () => send({ type: 'move_on' })), waits ? { disabled: true } : {}));
    } else if (!waits) foot.appendChild(Line(`Waiting for ${nameOf(g.hostId)}.`));   // M2: the vote line already says what the table waits on
  } else {
    if (hostMe) foot.appendChild(Primary('Play again', () => once('play_again', () => send({ type: 'play_again' }))));
    else foot.appendChild(Line(`${nameOf(g.hostId)} has the deck.`));   // B35(a)
    foot.appendChild(Secondary('Done', () => leaveTable()));   // D14: the same path as Leave — the returning beat and its timer cleared
    // C30: the foot's text row is the Gallery alone (the one Share is on the card's by-line)
    foot.appendChild(h('div', { class: 'links sc text-row' },
      h('a', { class: 'btn-text', href: '#/gallery', onclick: (ev) => { ev.preventDefault(); go('gallery'); } }, 'The Gallery')));
  }
  screen.appendChild(foot);
  return screen;
}
// B32(b): the winner's fake that collected the most chips tonight — from `ending.best[pid]` or `standings[].best`
// (`{ caption, fooled }`) when the engine sends it; nothing when it does not.
function bestFake(e, pid) {
  if (!pid) return null;
  if (e.best && e.best[pid]) return e.best[pid];
  const s = (e.standings || []).find((x) => x.pid === pid);
  return s && s.best && s.best.fooled > 0 ? s.best : null;
}
const timesWord = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const fooledTimes = (n) => (n === 0 ? 'fooled nobody' : `fooled ${timesWord(n)}`);   // F5
const numWord = (n) => ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] || String(n);
function FramedCard(f, label, size, opts = {}) {
  const best = opts.kind === 'best';   // C29: the ink frame, the ink label; the accent is for a frame
  const img = h('img', { src: imageUrl(f.image || `card_${f.cartoonId}.jpg`), alt: 'Cartoon' });
  const print = h('figure', { class: 'print poster ' + (best ? 'real' : 'accent'), role: 'button', tabindex: '0', onclick: () => openZoom(imageUrl(f.image || `card_${f.cartoonId}.jpg`)) }, img);
  let share = null;
  if (opts.share) {
    share = best ? TextBtn('Share', () => once('share:best', () => shareBestEntry(f, { text: opts.text }, share)), { class: 'btn-text share' })
      : ShareBtn(f, { label, text: opts.text });
  }
  return h('div', { class: 'framed-card' + (size ? ' ' + size : '') + (best ? ' best' : '') },
    label ? h('p', { class: 'sc', style: (best ? 'color:var(--ink);' : 'color:var(--accent);') + 'margin-bottom:10px' }, label) : null,
    print,
    h('p', { class: 'caption' }, f.caption),
    // B27: the by-line carries the Share control, so Play again / Done stay in view on a short phone (D3: the dot is a span)
    h('p', { class: 'by' + (opts.share ? ' with-share' : '') }, h('span', null, opts.by || f.author || 'Someone'), share ? h('span', { class: 'sep', 'aria-hidden': 'true' }, '·') : null, share));
}

// ---------- network wiring ----------
function wire() {
  net.on('state', (m) => {
    const prev = S.view;
    S.you = m.you; S.view = m.game; S.busy = false;
    // A refusal clears with the next state; the "didn't go through" notice (S10) keeps its four seconds
    if (!(S.errorSticky && S.errorAt && now() - S.errorAt < 4000)) { S.error = null; S.errorAt = null; S.errorSticky = false; }
    S.serverView = JSON.stringify(m.game);
    if (S.netDown) { S.netDown = 0; clearTimeout(S.netTimer); }
    if (!prev || prev.phase !== m.game.phase || prev.round !== m.game.round) { S.typo = null; if (m.game.phase === 'write' && (!prev || prev.round !== m.game.round)) { S.draft = ''; S.sentDraft = null; } }
    if (S.returning) {
      // An automatic return gets a short beat on the home screen ("Back to room WXYZ." with Leave) before the table
      const left = 1500 - (Date.now() - S.returningSince);
      if (left > 0) {
        clearTimeout(S.returnTimer);
        S.returnTimer = setTimeout(() => { if (!S.returning) return; S.returning = null; if (S.route !== 'gallery' && S.view) S.route = 'game'; render(); }, left);
        render(); return;
      }
      S.returning = null;
    }
    // C24 / D9: a phone in the Gallery stays there; a phone in the How to play stays in the demo while the room is in the
    // lobby (the demo re-reads nothing), and is brought to the game through go() the moment the phase moves on, so the
    // demo's timers stop. render() is never called under the demo.
    if (S.route === 'howto') {
      if (m.game.phase === 'lobby') { autoAdvance(m.game); return; }
      go('game'); autoAdvance(m.game); return;
    }
    if (S.route !== 'gallery') S.route = 'game';
    autoAdvance(m.game);
    render();
  });
  net.on('error', (m) => {
    S.busy = false; S.error = m.message || 'That didn’t take. Try again.'; S.errorAt = now(); S.errorSticky = false;
    if (S.view && S.serverView) S.view = JSON.parse(S.serverView);   // undo any optimistic tap the server refused
    if (S.returning) { S.returning = null; clearTimeout(S.returnTimer); net.disconnect(); }   // the room is gone: stay home, quietly
    else if (S.route === 'game' && !S.view) S.route = 'join';
    if (S.route === 'join' && m.reason === 'no_room') S.codeTyped = true;   // the greeted table is gone: the code field comes back
    render();
  });
  net.on('ack', (m) => { if (m && m.text && S.captionCid && m.cid === S.captionCid) { S.sentDraft = m.text; if (S.route === 'game') render(); } });
  net.on('kicked', () => { S.view = null; S.error = 'The host removed you from the table.'; go('join'); });   // go(): a demo under it stops (D9)
  net.on('caption_check', (m) => { S.typo = m; render(); });
  net.on('gallery', () => { if (S.route === 'gallery') render(); });
  // S10: a quiet "Reconnecting…" in the strip once the socket has been down for 2 s; it clears on the next state
  net.on('close', () => {
    if (S.netDown) return;
    S.netDown = Date.now();
    clearTimeout(S.netTimer);
    S.netTimer = setTimeout(() => { if (S.netDown && S.route === 'game') render(); }, 2100);
  });
  net.on('open', () => { /* the first state clears the line */ });
  // S10: an unacked caption or bet older than 15 s is not replayed; say so once, so the rollback explains itself
  net.on('dropped', (m) => {
    if (!m || !m.msg || !['caption', 'bet', 'pass'].includes(m.msg.type)) return;
    S.error = 'That didn’t go through. Try again.'; S.errorAt = now(); S.errorSticky = true;
    if (S.view && S.serverView) S.view = JSON.parse(S.serverView);
    if (S.route === 'game') render();
  });
}

// ---------- boot ----------
export function boot() {
  const params = new URLSearchParams(location.search);
  const fixture = params.get('fixture');
  if (fixture != null) {
    S.demo = true;
    import('./dev/fixtures.js').then(({ fixtures }) => {
      const f = fixtures[fixture];
      if (!f) { ROOT.textContent = `No fixture named ${fixture}.`; return; }
      // C35: a Home that remembers the Gallery — the harness seeds one framed entry
      if (params.get('gallery')) net.store.set('cc.gallery', [{ cartoonId: 565, image: 'card_565.jpg', caption: 'We lost the dog to a rival show.', author: 'Dana', at: f.now || Date.now(), table: ['Nick', 'Sam', 'Lee'] }]);
      if (f.screen) { S.route = f.screen; render(); return; }
      S.view = f.game; S.you = f.you; S.demoNow = f.now; S.route = 'game';
      // Fixtures carry a frozen clock; let it run from there.
      const start = Date.now();
      S.demoNowBase = f.now;
      Object.defineProperty(S, 'demoNow', { get: () => S.demoNowBase + (Date.now() - start), configurable: true });
      if (params.get('draft')) S.draft = params.get('draft');
      if (params.get('error')) { S.error = params.get('error'); S.errorAt = f.now; }
      if (params.get('staged')) { S.staged = params.get('staged').split(','); S.stagedKey = `${f.game.code}:${f.game.round}:${f.game.phase}`; }
      if (params.get('leave')) S.leaveAsk = f.now;   // the inline "Leave the table?" confirm, for the shots
      if (params.get('steal')) S.stealStage = { key: `${f.game.code}:${f.game.round}:steal`, chipId: params.get('steal') };
      if (params.get('typo')) S.typo = { typos: params.get('typo').split(',').map((t) => { const [from, to] = t.split(':'); return { from, to }; }) };
      render();
    });
    return;
  }
  wire();
  const hash = location.hash.replace(/^#\/?/, '');
  const urlCode = net.codeFromUrl();
  S.via = net.viaFromUrl();
  if (['join', 'host', 'gallery', 'howto'].includes(hash)) S.route = hash;
  // Back to a seat this phone holds: the room in the address, or (no code in the address) the last room
  const room = net.store.get('cc.room', null);
  const seatFor = (c) => c && net.store.get('cc.seat.' + c, null);
  const back = urlCode ? (seatFor(urlCode) ? urlCode : null) : (seatFor(room) ? room : null);
  if (back && net.getName()) {
    S.returning = back; S.returningSince = Date.now();
    net.hello({ name: net.getName(), code: back, create: false });
  } else if (urlCode) { S.route = 'join'; S.codeDraft = urlCode; }
  render();
  window.addEventListener('hashchange', () => {
    const r = location.hash.replace(/^#\/?/, '');
    if (['join', 'host', 'gallery', 'howto'].includes(r)) go(r); else if (r === '') go(S.view ? 'game' : 'home');
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.route === 'game') render(); });
}
boot();
