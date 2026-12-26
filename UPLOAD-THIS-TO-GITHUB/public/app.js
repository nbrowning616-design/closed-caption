// app.js — state → screen. One View in, one screen out. Screens as functions returning DOM.
import { mountCartoon, freezeCartoon, imageUrl } from './living.js';
import * as net from './net.js';
import { renderGallery } from './gallery.js';
import { startHowto, stopHowto } from './howto.js';
import { openZoom } from './zoom.js';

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

function send(msg) { if (!S.demo) net.send(msg); }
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
function holdAttrs(g) {
  const until = S.stepAt + HOLD_MS;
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
  const key = `${S.route}:${S.route === 'game' && G() ? G().phase + (G().phase === 'ending' ? ':' + G().step : '') : ''}`;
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
export function fitPlay(screen) {
  autosize(screen.querySelector('textarea#caption'));
  fitLists(screen);
  // Write on a square card (REVIEW2_DESIGN 9): the print is width-bound and would float mid-figure; pin the figure to the
  // print's height so the field follows the drawing, and let the paper collect under the skip control as margin.
  if (screen.dataset.phase === 'write') {
    const pr = screen.querySelector('.figure .print');
    if (pr && !pr._pinWired) { pr._pinWired = true; pr.addEventListener('fit', () => pinWrite(pr)); }
    if (pr) pinWrite(pr);
  }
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
  const squeezed = () => (rl && fakesN >= 3 && shownRows() < 3) || screen.scrollHeight > screen.clientHeight + 1;
  if (squeezed() && loose) { dropPrint(); if (printTooSmall()) dropPrint(); }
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
      if (screen.scrollHeight > screen.clientHeight + 1) { rl.style.minHeight = was; fitLists(screen); }   // no room: the honest cue stays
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
        // The list shows whole and the print takes what is left; when that is no print at all (under 110 px) or the whole
        // list cannot fit, the figure goes and the list gets the screen (C3), with the print one tap away.
        screen.classList.add('whole-list'); cls = 'whole-list';
        settlePrint(pr);   // zeroed first: a print still at its old size holds the box open and would be measured against itself
        const h2 = pr ? pr.getBoundingClientRect().height : 0;
        if (h2 < 110 || screen.scrollHeight > screen.clientHeight + 1) { screen.classList.remove('whole-list'); cls = 'full-list'; }
      }
    }
    apply(cls);
    if (mem) mem.cls = cls;
    fitLists(screen);   // the cue follows the new layout
  }
  // S3: while the list takes taps, the figure is pinned at the height the first render gave it, so a tap that changes the
  // column (the tray's line, a late chip arriving) is absorbed by the list, never by the print.
  // Once the bet is placed there is nothing left to tap: the figure is free again and takes the room the Place button leaves.
  if (mem && betting && !screen.classList.contains('full-list') && caps.querySelector('button.cap-tap:not([disabled])')) {
    const fig = screen.querySelector('.figure'); const pr = fig && fig.querySelector('.print');
    if (fig && pr && pr.offsetHeight) {
      if (mem.figH == null) { settlePrint(pr); mem.figH = Math.round(fig.getBoundingClientRect().height); }
      fig.style.flex = `0 0 ${mem.figH}px`;
      if (pr._refit) pr._refit();
      fitLists(screen);
    }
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
    el.textContent = fmtClock(left);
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
function fmtClock(s) { return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}`; }
// The bottom of a row's text (the last caption line or credit), ignoring the row's bottom padding and rule
function rowBottom(li) {
  const t = li.querySelector('.by, .credit') || li.querySelector('.cap-text, .cap-body') || li;
  if (t !== li) return t.getBoundingClientRect().bottom;
  const r = li.getBoundingClientRect();
  return r.bottom - (parseFloat(getComputedStyle(li).paddingBottom) || 0);
}
export function fitLists(root = ROOT) {
  root.querySelectorAll('.caps, .round-list').forEach((ul) => {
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
  return h('main', { class: 'screen home' + (returning ? ' returning' : '') },
    h('div', null,
      h('h1', { class: 'wordmark' }, 'Closed', h('br'), 'Caption'),
      h('p', { class: 'tag', style: 'margin-top:18px' }, 'Think you’re clever? Prove it.')),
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
      : rating ? h('p', { class: 'rating num' }, rating) : h('p', { class: 'rating' }, ''));
}
function leaveNow() { S.returning = null; clearTimeout(S.returnTimer); net.leaveRoom(); S.view = null; S.error = null; go('home'); }

// ---------- Join / Host ----------
function Join(create) {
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
  return h('main', { class: 'screen scrolls' },
    Head(create ? 'Host a game' : 'Join a game'),
    h('form', { onsubmit: submit, style: 'display:flex;flex-direction:column;gap:28px;margin-top:18px' },
      h('div', null,
        h('label', { class: 'field-label sc', for: 'name' }, 'Your name'),
        h('input', { class: 'field', id: 'name', name: 'name', value: name, maxlength: '20', autocomplete: 'given-name', autocapitalize: 'words', placeholder: 'First name', required: true,
          oninput: (e) => { S.nameDraft = e.target.value; S.busy = false; sync(); } })),
      !create && h('div', null,
        h('label', { class: 'field-label sc', for: 'code' }, 'Room code'),
        h('input', { class: 'field code', id: 'code', name: 'code', value: code, maxlength: '4', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABCD', inputmode: 'text',
          oninput: (e) => { S.codeDraft = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); e.target.value = S.codeDraft; S.busy = false; sync(); } })),
      S.error && h('p', { class: 'line', style: 'color:var(--accent);text-align:left' }, S.error),
      Primary(S.busy ? (create ? 'Opening the room' : 'Joining') : (create ? 'Open a room' : 'Join'), submit, { type: 'submit', id: 'go', disabled: !can() || S.busy })),
    h('p', { class: 'note', style: 'margin-top:28px' }, create ? 'Three to eight phones at one table. Friends on a call work too.' : 'The code is on the host’s phone, four letters.'));
}

// ---------- Gallery ----------
function Gallery() {
  return h('main', { class: 'screen scrolls' }, Head('The Gallery', S.view ? 'game' : 'home'), renderGallery(h));
}

// ---------- How to play ----------
function Howto() {
  const wrap = h('main', { class: 'screen play howto' });
  startHowto(wrap, { h, renderPlay, go, listNames });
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
const FLIP_LINE = 'The Closed Caption was the real one.';
function momentLine(g, demoOpts) {
  const msg = g.message && typeof g.message === 'object' ? g.message : g.message ? { text: g.message, at: g.messageAt || g.phaseAt } : null;
  const stale = msg && msg.at != null && msg.at < g.phaseAt - 50;
  // C7: one sentence per beat. The framed line is in the body on the reveal and the scores; the revenge line's sentence
  // ("Nobody found it.") is the body of the real caption's step, so the strip stays quiet there.
  const dup = msg && (g.phase === 'reveal' || g.phase === 'scores') && (/^Framed\./.test(msg.text || '') || (g.phase === 'reveal' && /^Nobody found it\./.test(msg.text || '')));
  // C7: the flip's line must survive the 2.4 s turn-over: it is the message line on the late-chips screen (and on the
  // reveal when there were no late chips) for 6 s from that screen's start.
  if (msg && msg.text === FLIP_LINE && (g.phase === 'late' || (g.phase === 'reveal' && g.step === 0 && msg.at >= g.phaseAt - 3000)) && msg.at >= g.phaseAt - 60000) {
    const from = Math.max(msg.at || 0, g.phaseAt);
    if (now() - from < 6000) return { text: msg.text, at: from + 2000, error: false };   // data-hide-at = at + 4000 → 6 s
  }
  if (msg && msg.text && !stale && !dup && g.phase !== 'stolen' && now() - (msg.at || g.phaseAt) < 4000) {
    return { text: msg.text, at: msg.at || g.phaseAt, error: false };
  }
  if (!demoOpts && S.error && S.errorAt && now() - S.errorAt < 4000) return { text: S.error, at: S.errorAt, error: true };
  return null;
}

// renderPlay is shared with the How to play demo: pure function of (view, you).
export function renderPlay(g, you, oldPrint, demoOpts) {
  const prevView = S.view, prevYou = S.you;
  S.view = g; S.you = you;
  try {
    const screen = h('main', { class: 'screen play', 'data-phase': g.phase });
    const moment = momentLine(g, demoOpts);
    const stripMoment = moment && !(g.phase === 'write' && moment.error);
    S.stripText = stripMoment ? moment.text : null;
    // Strip: what this screen is · the writing clock. "Reconnecting…" while the socket has been down > 2 s (S10).
    let left;
    const down = !S.demo && S.netDown && Date.now() - S.netDown > 2000;
    if (stripMoment) left = h('span', { class: 'message' + (moment.error ? ' error' : ''), 'data-hide-at': moment.at + 4000 }, moment.text);
    else if (down) left = h('span', { class: 'net' }, 'Reconnecting…');
    else if (g.phase === 'steal' && isDealer()) left = h('span', { class: 'headline' }, 'Take a chip.');
    else if (g.phase === 'write' || g.phase === 'read' || g.phase === 'scores') left = h('span', { class: 'sc' }, `Round ${g.round}`);
    else left = h('span', { class: 'sc' }, `${dealerName()} deals`);
    let right;
    if (g.phase === 'write' && g.timerEnd) right = h('span', { class: 'clock num', 'data-clock': g.timerEnd }, '');
    else if (g.phase === 'write') right = h('span', { class: 'clock off sc' }, g.timerPaused ? 'Paused' : 'No timer');
    else if (g.cartoon && ((g.captions || []).length >= 5 || demoOpts) && g.phase !== 'reveal' && g.phase !== 'scores') {
      // C3: when the figure gives way to a full list, the print is one tap away (fitPlay unhides this)
      right = TextBtn('See the cartoon', () => openZoom(imageUrl(g.cartoon), g.cartoon.title), { class: 'btn-text see', hidden: true });
    } else right = h('span', { class: 'clock' }, '');
    screen.appendChild(h('div', { class: 'strip' }, left, right));

    // Figure: the print takes every pixel the action column does not need
    const fig = h('div', { class: 'figure' + (g.phase === 'scores' ? ' loose' : '') });
    const box = h('div', { class: 'box' });
    fig.appendChild(box);
    screen.appendChild(fig);
    let print = null;
    if (g.cartoon) {
      if (oldPrint && Number(oldPrint.dataset.cartoon) === g.cartoon.id) {
        print = oldPrint; adoptPrint(box, oldPrint);
        if (g.phase !== 'write') freezeCartoon(oldPrint);
      } else {
        print = mountCartoon(box, g.cartoon, { still: g.phase !== 'write' && !(demoOpts && demoOpts.live) });
        if (print) print.addEventListener('click', () => openZoom(imageUrl(g.cartoon), g.cartoon.title));
      }
    }
    // Action
    const act = h('div', { class: 'action' });
    screen.appendChild(act);
    if (g.phase === 'scores') {
      // The keepsake lives in the column, not the figure, so dropping the print never drops the real caption (C5)
      const real = (g.captions || []).find((c) => c.real && c.text);
      if (real) act.appendChild(h('p', { class: 'keepsake' }, h('span', { class: 'sc' }, 'The real caption'), real.text));
    }
    const parts = ({ write: Write, read: Read, bets: Bets, drop: Drop, steal: Steal, stolen: Stolen, flip: Flip, late: Late, reveal: Reveal, scores: Scores }[g.phase] || Unknown)(g, moment);
    for (const p of parts) if (p) act.appendChild(p);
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
// Rounds × (timer + 2.5 min), rounded to five minutes (R11)
function lengthEstimate(g) {
  const n = Math.max(3, seated(g).length);
  const rounds = g.settings.length === 'twice' ? 2 * n : g.settings.length === 'to20' ? 6 : n;
  const timer = g.settings.timer ? g.settings.timer / 60 : 2;
  const mins = Math.max(5, Math.round((rounds * (timer + 2.5)) / 5) * 5);
  return `About ${mins} minutes.`;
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
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); S.flash = 'Link copied.'; render(); setTimeout(() => { S.flash = null; render(); }, 2000); } catch (e) { /* ignore */ }
  };
  const invite = async () => {
    const data = { title: 'Closed Caption', text: `Join my table. Room ${g.code}.`, url: link };
    try { if (navigator.share) { await navigator.share(data); return; } } catch (e) { return; }
    copy();
  };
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
  return h('main', { class: 'screen scrolls lobby' },
    h('header', { class: 'head' },
      TextBtn('Leave', () => { net.leaveRoom(); S.view = null; go('home'); }, { style: 'margin-left:-8px' }),
      h('span', { class: 'wordmark' }, 'Closed Caption'),
      h('a', { class: 'btn-text', href: '#/gallery', style: 'display:inline-flex;align-items:center', onclick: (e) => { e.preventDefault(); go('gallery'); } }, 'Gallery')),
    h('section', { style: 'text-align:center;margin:0 0 16px' },
      h('p', { class: 'sc muted' }, 'Room code'),
      h('p', { class: 'code-big num', style: 'margin:6px 0 12px' }, g.code),
      h('div', { class: 'invite' },
        QR(net.joinLink(g.code, 'qr')),
        h('p', { class: 'link num' }, `${location.host}/g/${g.code}`),
        h('div', { class: 'row' },
          navigator.share ? TextBtn('Invite', invite) : null,
          TextBtn(S.flash || 'Copy link', copy)))),
    h('ul', { class: 'seats', 'aria-label': 'Seats' }, seated(g).map((p) => h('li', null,
      Chip(p.id),
      h('span', { class: 'nm' }, shownName(p), p.id === S.you ? h('span', { class: 'you-tag' }, ' you') : null),
      p.id === g.hostId ? h('span', { class: 'tag sc' }, 'host') : null,
      !p.connected ? h('span', { class: 'tag sc' }, 'away') : null,
      hostMe && p.id !== S.you ? removeRow(p) : null))),
    n < 3 ? h('p', { class: 'note', style: 'margin:8px 0 0' }, `${n} of 3 needed. Up to 8.`) : null,
    // The settings follow the seats' last rule directly: one hairline, not two (REVIEW2_DESIGN 11)
    h('section', { class: 'settings' + (n < 3 ? ' after-note' : '') },
      seg('Timer', [[60, '1 min'], [120, '2 min'], [180, '3 min'], [0, 'None']], g.settings.timer, 'timer'),
      seg('Length', [['once', 'Once around'], ['twice', 'Twice around'], ['to20', 'First to 20']], g.settings.length, 'length'),
      h('p', { class: 'seg-note num' }, lengthEstimate(g)),
      seg('Cartoons', [['family', 'Family'], ['standard', 'Standard'], ['everything', 'Everything']], g.settings.deck, 'deck')),
    h('div', { style: 'margin-top:auto' },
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
function Write(g, moment) {
  const m = me();
  const parts = [];
  const footMoment = moment && moment.error ? h('span', { class: 'message error', 'data-hide-at': moment.at + 4000 }, moment.text) : null;
  if (m && m.sittingOut) return [Line('You deal in from the next round.')];
  if (S.typo) {
    const t = S.typo;
    parts.push(h('p', { class: 'line ink' }, 'Fix the spelling? ', t.typos.map((x, i) => h('span', null, i ? ', ' : '', h('i', null, x.from), ' → ', h('i', null, x.to)))));
    parts.push(h('div', { class: 'btn-row' },
      Secondary('Keep it', () => { send({ type: 'caption', text: S.draft, keep: true }); S.typo = null; S.sentDraft = S.draft; render(); }),
      Primary('Fix it', () => { send({ type: 'caption', text: S.draft, fix: true }); S.typo = null; S.sentDraft = S.draft; render(); })));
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
    parts.push(Line(waiting.length ? `Sent. Waiting for ${listNames(waiting)}.` : 'Sent.'));
    // The writer's own caption stays readable while waiting (REVIEW2_DESIGN 23); the skip control sits centred under it (24)
    if (S.sentDraft) parts.push(h('p', { class: 'sent-caption' }, S.sentDraft));
    parts.push(h('div', { class: 'write-foot sent' }, skipCtl()));
    return parts;
  }
  const submit = (e) => {
    if (e) e.preventDefault();
    const text = S.draft.trim();
    if (!text || cpLen(S.draft) > 100) return;
    send({ type: 'caption', text });
    S.sentDraft = text;
    if (S.demo) return;
    m.wrote = true; render();   // optimistic: the waiting line until the state arrives
  };
  const left = 100 - cpLen(S.draft);
  parts.push(h('form', { onsubmit: submit, style: 'display:flex;flex-direction:column;gap:8px' },
    h('label', { class: 'sr', for: 'caption' }, 'Your caption'),
    h('textarea', { class: 'field', id: 'caption', name: 'caption', rows: '2', maxlength: '100', autocomplete: 'off', autocapitalize: 'sentences', placeholder: 'Write the caption.', enterkeyhint: 'send',
      onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } },
      oninput: (e) => {
        S.draft = e.target.value.replace(/\n/g, ' ');
        autosize(e.target);
        const n = 100 - cpLen(S.draft);
        const c = document.getElementById('count'); if (c) { c.textContent = countText(n); c.classList.toggle('over', n < 0); }
        const b = document.getElementById('send'); if (b) b.disabled = n < 0 || !S.draft.trim();
      } }, S.draft),
    Primary('Send', submit, { type: 'submit', id: 'send', disabled: left < 0 || !S.draft.trim() })));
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
    const flipper = h('span', { class: 'cap-text flipper' }, h('span', { class: 'fd-label' }, 'The Closed Caption'));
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
  if (c.mine) meta.appendChild(h('span', { class: 'you-tag' }, 'yours'));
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
    const groups = [];
    for (const ch of c.chips) {
      const last = groups[groups.length - 1];
      if (last && last.owner === ch.ownerId) last.chips.push(ch);
      else groups.push({ owner: ch.ownerId, chips: [ch] });
    }
    for (const gr of groups) {
      const canSteal = opts.stealable && gr.owner !== S.you;
      const set = h(canSteal ? 'button' : 'span', { class: 'chipset' + (canSteal ? ' stealable' : ''), 'aria-label': canSteal ? `Take ${poss(nameOf(gr.owner))} chip` : null,
        onclick: canSteal ? () => once('steal', () => opts.steal(gr.chips[0])) : null });
      for (const ch of gr.chips) {
        const cls = (ch.blind ? '' : 'late ') + (opts.dropAt != null && now() - opts.dropAt < 1500 ? 'dropping ' : '');
        const extra = {};
        let style = `--c:${colorOf(ch.ownerId)}`;
        if (opts.glide && opts.glide.chipId === ch.id && now() - opts.glide.at < 1200) {
          style += `;--from:${colorOf(opts.glide.fromId)};animation-delay:${-(now() - opts.glide.at)}ms`;
          extra.class = 'chip gliding ' + cls;
        } else extra.class = 'chip ' + cls;
        if (opts.dropAt != null) style += `;animation-delay:${-(now() - opts.dropAt)}ms`;
        extra.style = style;
        set.appendChild(h('i', extra));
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
function Bravo(c) {
  return h('button', { class: 'bravo', 'aria-pressed': String(!!c.bravoMine), 'aria-label': `Bravo for ${c.letter ? 'caption ' + c.letter : 'the Closed Caption'}`,
    onclick: () => once('bravo:' + c.key, () => {
      const on = !c.bravoMine;
      c.bravoMine = on; c.bravos = Math.max(0, (c.bravos || 0) + (on ? 1 : -1));
      send({ type: 'bravo', key: c.key, on });
      refresh();
    }) },
  h('span', { class: 'w' }, 'Bravo!'), h('span', { class: 'n num' }, c.bravos > 0 ? c.bravos : ''));
}

// ---- Read ----
function Read(g) {
  return [CaptionList(g),
    isDealer() ? StepBtn(g, 'Open the betting', () => once('next:read', () => send({ type: 'next', from: 'read' }))) : waitLine(`${dealerName()} is reading.`)];
}

// ---- Bets ----
function stagedFor(g, max) {
  const key = `${g.code}:${g.round}:${g.phase}`;
  if (S.stagedKey !== key) { S.staged = []; S.stagedKey = key; }
  if (S.staged.length > max) S.staged = S.staged.slice(0, max);
  return S.staged;
}
function BetUI(g) {
  const m = me();
  const late = g.phase === 'late';
  const max = late ? Math.min(2, (m && m.chipsLeft) || 0) : 2;
  const placed = g.myBet && g.myBet.placed;
  const others = g.players.filter((p) => !p.placed && p.connected && !p.gone && !p.sittingOut && (!late || p.chipsLeft > 0)).map(shownName);
  const clock = g.clockEnd ? h('span', { class: 'clock num', 'data-clock': g.clockEnd }, '') : null;
  const more = g.phase === 'bets' && !g.moreTimeUsed ? TextBtn('+20 s', () => once('more_time', () => send({ type: 'more_time' })), { class: 'btn-text plain' }) : null;
  const waiting = others.length ? `Waiting for ${listNames(others)}.` : 'Waiting.';
  if (m && m.sittingOut) {
    return [h('div', { class: 'tray' }, h('span', { class: 'hint' }, 'You deal in from the next round.'), clock),
      CaptionList(g, { showChips: late, stage: true })];
  }
  if (placed || (late && max === 0)) {
    const mineKeys = (g.myBet && g.myBet.chips) || [];
    // "Placed, one in hand." reminds a bettor of the chip held back (REVIEW2_GAME 13)
    const inHand = !late && placed && mineKeys.length === 1 && m && (m.chipsLeft == null || m.chipsLeft >= 1);
    return [
      h('div', { class: 'tray' }, h('span', { class: 'hint' }, placed && mineKeys.length ? `${inHand ? 'Placed, one in hand.' : 'Placed.'} ${waiting}` : waiting), clock, more),
      CaptionList(g, { staged: mineKeys, placed: true, showChips: late, stage: true }),
    ];
  }
  const staged = stagedFor(g, max);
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
  const both = staged.length === 2 && staged[0] === staged[1];
  const hint = late
    ? (staged.length === 0 ? (max === 1 ? 'Last chip.' : 'Last chips.') : 'Place, or pass.')
    : staged.length === 0 ? 'Tap a caption to bet.'
      : both ? (g.captions.find((c) => c.key === staged[0] && c.faceDown) ? 'Blind Double Down.' : 'Double Down.')
        : left ? 'One more, or place.' : 'Place when ready.';
  const place = () => once('bet', () => { send({ type: 'bet', chips: staged.slice() }); if (!S.demo) { g.myBet = { placed: true, chips: staged.slice() }; render(); } });
  return [
    h('div', { class: 'tray' },
      h('button', { class: 'hand', 'aria-label': 'Your chips. Tap to take the last one back.', onclick: staged.length ? liftLast : null },
        Array.from({ length: max }, (_, i) => Chip(S.you, i < left ? '' : 'ghost'))),
      clock,
      h('span', { class: 'hint' }, hint),
      more),
    CaptionList(g, { staged, tap, lift, tappable: (c) => !c.mine, showChips: late, stage: true }),
    late
      ? h('div', { class: 'btn-row' },
        Secondary('Pass', () => once('pass', () => { send({ type: 'pass' }); if (!S.demo) { g.myBet = { placed: true, chips: [] }; render(); } })),
        Primary('Place', place, { disabled: staged.length === 0 }))
      : Primary(staged.length === 2 ? 'Place both' : 'Place', place, { disabled: staged.length === 0 }),
  ];
}
function Bets(g) { return BetUI(g); }
function Late(g) { return BetUI(g); }

// ---- Drop ----
function Drop(g) {
  return [CaptionList(g, { showChips: true, dropAt: g.phaseAt })];
}

// ---- Steal ----
function Steal(g) {
  if (isDealer()) {
    return [CaptionList(g, { showChips: true, stealable: true, steal: (ch) => send({ type: 'steal', chipId: ch.id }) }),
      Line('Tap a chip that isn’t yours.')];
  }
  return [CaptionList(g, { showChips: true }), waitLine(`${dealerName()} is choosing a chip.`)];
}
function Stolen(g) {
  const st = g.stolen;
  const line = st ? `${dealerName()} takes ${poss(nameOf(st.fromId))} chip.` : '';
  const parts = [CaptionList(g, { showChips: true, glide: st ? { chipId: st.chipId, fromId: st.fromId, at: g.phaseAt } : null }), Line(line, true)];
  if (isDealer()) {
    const ready = now() - g.phaseAt >= 2500;
    parts.push(Primary('Next', () => once('next:stolen', () => send({ type: 'next', from: 'stolen' })), { class: 'btn btn-primary appear' + (ready ? ' shown' : ''), disabled: !ready, 'data-enable-at': ready ? null : g.phaseAt + 2500 }));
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
const WHY = { blind: 'blind', blind_fd: 'blind, face-down', 'blind-face-down': 'blind, face-down', late: 'late', writer: 'writer', returned: 'returned', consolation: 'returned', revenge: 'revenge' };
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
export function RevealBlock(g, c) {
  const shown = g.captions.filter((x) => x.revealed).length;
  const total = g.captions.length;
  const also = c.alsoBy || (c.real && c.authorId && c.authorId !== 'real' ? c.authorId : null);
  // C6: the real caption's step is marked by the small-caps label (ink), not the accent; the frame goes ink too.
  // A fake that was the Closed Caption says so (REVIEW2_GAME 10).
  const who = c.real
    ? h('p', { class: 'who real' }, h('span', { class: 'sc' }, 'The real caption'), also ? h('span', { class: 'also' }, ` ${also === S.you ? 'You' : nameOf(also)} wrote it too.`) : null)
    : h('p', { class: 'who' }, c.authorId === S.you ? 'You wrote it.' : `${nameOf(c.authorId)} wrote it.`, c.faceDown ? ' The Closed Caption.' : '');
  // REVIEW5_DESIGN M1: every slot is rendered on every step (empty when unused, each with its min-height in CSS), the framed
  // line in a slot of its own, so the block's height does not depend on the step and the print above it never moves.
  const block = h('section', { class: 'reveal' },
    h('p', { class: 'progress sc' }, `${shown} of ${total}`),
    h('p', { class: 'big' }, c.text),
    who);
  if (c.chips && c.chips.length) {
    block.appendChild(h('div', { class: 'chips-line' }, c.chips.map((ch) => h('span', { class: 'chipset' }, Chip(ch.ownerId, ch.blind ? '' : 'late'), h('span', { class: 'who' }, chipLabel(ch))))));
  } else block.appendChild(h('div', { class: 'chips-line' }, h('span', { class: 'muted' }, c.real ? 'Nobody found it.' : 'Nobody fell for it.')));
  block.appendChild(h('div', { class: 'pts num' }, (c.points || []).map((p) =>
    h('span', null, h('b', null, (p.pts > 0 ? '+' : '') + p.pts), ' ', p.pid === S.you ? 'you' : nameOf(p.pid), WHY[p.why] ? `, ${WHY[p.why]}` : ''))));
  block.appendChild(h('div', { class: 'framed' }, c.framed ? h('span', { class: 'framed-line' }, 'Framed. It hangs in the Gallery.') : null));
  block.appendChild(h('div', { class: 'foot' }, (!c.mine && !c.real && c.authorId !== S.you) ? Bravo(c) : null));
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
    const stand = Object.assign({}, c, { revealed: true, text: c.text || '', authorId: c.authorId || S.you, real: !!c.real, points, framed: true });
    const b = RevealBlock(g, stand); probe.appendChild(b);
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
  return [RevealBlock(g, c),
    isDealer() ? StepBtn(g, last ? 'Scores' : 'Next', () => once('next:reveal', () => send({ type: 'next', from: `reveal:${g.step}` }))) : waitLine(`${dealerName()} is reading.`)];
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
  const fakes = (g.captions || []).filter((c) => !c.real && c.text);
  const list = fakes.length ? h('div', { class: 'round-list' + (fakes.length >= 6 ? ' many' : '') },
    h('p', { class: 'h sc' }, 'This round'),
    // REVIEW5_DESIGN L1: your own row has no control; its count reads "Bravo! 2", muted, at the right of the by-line, so the
    // caption keeps the full measure (a column-wide blank cost the 360×640 list its fourth row)
    h('ul', null, fakes.map((c) => { const own = c.mine || c.authorId === S.you; return h('li', null,
      h('span', { class: 'cap' },
        h('span', { class: 'cap-text' }, c.text),
        h('span', { class: 'by sc' }, c.authorId === S.you ? 'You wrote it' : `${nameOf(c.authorId)} wrote it`, c.framed ? h('span', { class: 'framed-line' }, 'Framed.') : null,
          own && c.bravos > 0 ? h('span', { class: 'bravo plain', 'aria-hidden': 'true' }, h('span', { class: 'w' }, 'Bravo!'), h('span', { class: 'n num' }, c.bravos)) : null)),
      own ? null : Bravo(c)); }),
    h('li', { class: 'more-cue sc', 'aria-hidden': 'true' }))) : null;
  const last = lastRound(g);
  const nd = nextDealerId(g);
  return [table, list,
    !last && nd ? h('p', { class: 'deals-next' }, `${nameOf(nd)} deals next.`) : null,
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
function Ending(oldPrint) {
  const g = G(); const e = g.ending || {}; const step = g.step || 0;
  const hostMe = isHost();
  const next = () => once('next:ending', () => send({ type: 'next', from: `ending:${step}` }));
  const framed = e.framed || [];
  const voteOpen = framed.length > 1 && e.voteOpen === true;   // R7: the host's Next waits for the vote; counts show when it closes
  const winners = nightWinners(e);
  const screen = h('main', { class: 'screen ending ' + (step === 3 ? 'fixed' : 'scrolls') });
  const title = ['Final standings', 'The verdicts', framed.length > 1 ? 'Caption of the Night' : 'Framed tonight', 'Closed Caption'][step];
  screen.appendChild(h('header', { class: 'head' }, h('span', { style: 'width:44px' }), h('span', { class: 'wordmark' }, title), h('span', { style: 'width:44px' })));
  const body = h('div', { class: 'body' + (step === 0 || step === 3 ? ' centered' : '') });
  screen.appendChild(body);

  if (step === 0) {
    const w = (e.winnerIds || []).map(nameOf);
    body.appendChild(h('div', { class: 'winner' },
      h('p', { class: 'nm' }, w.length > 1 ? `${listNames(w)} share it.` : `${w[0] || ''} wins.`),
      h('p', { class: 'sub' }, g.round > 1 ? `${g.round} rounds.` : '')));
    body.appendChild(h('table', { class: 'table num' },
      h('thead', null, h('tr', null, h('th', null, ''), h('th', { class: 'r' }, 'Points'), h('th', { class: 'r' }, 'Fooled'))),
      h('tbody', null, (e.standings || []).map((s) => h('tr', { class: (e.winnerIds || []).includes(s.pid) ? 'win' : '' },
        h('td', null, h('span', { class: 'name' }, Chip(s.pid), nameOf(s.pid))),
        h('td', { class: 'r' }, s.score), h('td', { class: 'r muted' }, s.fooled))))));
  } else if (step === 1) {
    body.appendChild(h('ul', { class: 'verdicts' }, (e.verdicts || []).map((v) => h('li', null,
      h('div', { class: 'row' },
        // The chip in its own cell, the name as text, so name and rating share a baseline (REVIEW2_DESIGN 22)
        h('span', { class: 'name' }, h('span', { class: 'chipcell' }, Chip(v.pid)), nameOf(v.pid)),
        h('span', { class: 'rating num' }, h('b', null, v.rating.toLocaleString('en-US')), v.title ? ` · ${v.title} ` : ' ', h('span', { class: 'delta' + (v.delta > 0 ? ' up' : '') }, v.delta > 0 ? `+${v.delta}` : String(v.delta)))),
      h('p', { class: 'vline' }, v.line),
      v.extra ? h('p', { class: 'note' }, v.extra) : null))));
  } else if (step === 2) {
    if (framed.length === 0) body.appendChild(h('p', { class: 'empty' }, 'Nothing beat the real one tonight.'));
    else if (framed.length === 1) body.appendChild(FramedCard(framed[0], null));
    else {
      const closed = !voteOpen;
      const wonKeys = winners.map((w) => `${w.cartoonId}|${w.caption}`);
      // C14: the server says who has voted (`players[].voted`, or `ending.waitingOn`); the line names who is left
      // REVIEW5_DESIGN M2: the line never waits for the reader — the others are named; when only you are left, it says so
      const pendingIds = Array.isArray(e.waitingOn) ? e.waitingOn
        : g.players.filter((p) => !p.gone && !p.sittingOut && p.connected !== false && p.voted === false).map((p) => p.id);
      const meLeft = pendingIds.includes(S.you);
      const pending = pendingIds.filter((id) => id !== S.you).map(nameOf);
      // C15: the masthead already says Caption of the Night; the closed line is the name alone ("Lee." / "Shared.")
      body.appendChild(h('p', { class: 'note', style: 'text-align:center;margin-bottom:12px' },
        closed ? (winners.length > 1 ? 'Shared.' : winners.length ? `${winners[0].author || 'Someone'}.` : noVotesLine(framed.length)) : 'Pick one. Not your own.'));
      body.appendChild(h('ul', { class: 'vote-list' }, framed.map((f) => {
        const own = f.authorId === S.you;
        const won = closed && wonKeys.includes(`${f.cartoonId}|${f.caption}`);
        const src = imageUrl(f.image || `card_${f.cartoonId}.jpg`);
        return h('li', { class: won ? 'won' : '' }, h('button', { class: own ? 'own' : null, 'aria-pressed': String(!!f.myVote && !closed), disabled: own || closed, 'aria-label': own ? 'Your caption' : `Vote for ${poss(f.author || 'Someone')} caption`,
          onclick: () => once('vote', () => { framed.forEach((x) => { x.myVote = false; }); f.myVote = true; send({ type: 'finale_vote', cartoonId: f.cartoonId, caption: f.caption }); render(); }) },
        h('span', { class: 'print poster' }, h('img', { src, alt: 'Cartoon' })),
        h('span', { class: 'caption' }, f.caption),
        h('span', { class: 'by' }, own ? 'yours' : (f.author || 'Someone'), closed && f.votes != null ? h('span', { class: 'votes num' }, ` · ${f.votes}`) : null)));
      })));
      if (voteOpen) body.appendChild(h('p', { class: 'line vote-line' }, h('span', null, pending.length ? `Waiting for ${listNames(pending)} to vote.` : meLeft ? 'Your vote closes it.' : 'Waiting for the table to vote.'), e.voteEnds ? h('span', { class: 'clock num', 'data-clock': e.voteEnds }, '') : null));
    }
  } else {
    if (winners.length === 1) body.appendChild(FramedCard(framedFor(e, winners[0]), 'Caption of the Night'));
    else if (winners.length > 1) {
      body.appendChild(h('p', { class: 'sc accent', style: 'text-align:center;margin-bottom:10px' }, 'Caption of the Night · Shared'));
      body.appendChild(h('div', { style: 'display:flex;flex-direction:column;gap:14px;min-height:0;overflow:hidden' }, winners.map((w) => FramedCard(framedFor(e, w), null, 'small'))));
    } else {
      const w = (e.winnerIds || []).map(nameOf);
      body.appendChild(h('p', { class: 'headline', style: 'text-align:center' }, w.length > 1 ? `${listNames(w)} shared it.` : `${w[0] || 'Someone'} took it.`));
    }
  }

  const foot = h('div', { class: 'foot' });
  if (step < 3) {
    if (hostMe) foot.appendChild(StepBtn(g, 'Next', next, { disabled: step === 2 && voteOpen }));
    else if (g.dealerAway && g.moverId === S.you) {
      // REVIEW4_ENG S1: the host's phone has been off DEALER_AWAY_MS in the ending; this phone may move the table on
      // (step 2 still waits for the vote to close on its own clock, so the button waits with it)
      foot.appendChild(Secondary(`Move on without ${nameOf(g.hostId)}`, () => once('move_on', () => send({ type: 'move_on' })), step === 2 && voteOpen ? { disabled: true } : {}));
    } else if (!(step === 2 && voteOpen)) foot.appendChild(Line(`Waiting for ${nameOf(g.hostId)}.`));   // M2: the vote line already says what the table waits on
  } else {
    if (hostMe) foot.appendChild(Primary('Play again', () => once('play_again', () => send({ type: 'play_again' }))));
    else foot.appendChild(Line(`Waiting for ${nameOf(g.hostId)} to deal again.`));
    foot.appendChild(Secondary('Done', () => { net.leaveRoom(); S.view = null; go('home'); }));
  }
  screen.appendChild(foot);
  return screen;
}
function FramedCard(f, label, size) {
  const img = h('img', { src: imageUrl(f.image || `card_${f.cartoonId}.jpg`), alt: 'Cartoon' });
  const print = h('figure', { class: 'print poster accent', role: 'button', tabindex: '0', onclick: () => openZoom(imageUrl(f.image || `card_${f.cartoonId}.jpg`)) }, img);
  return h('div', { class: 'framed-card' + (size ? ' ' + size : '') },
    label ? h('p', { class: 'sc', style: 'color:var(--accent);margin-bottom:10px' }, label) : null,
    print,
    h('p', { class: 'caption' }, f.caption),
    h('p', { class: 'by' }, f.author || 'Someone'));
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
    if (S.route !== 'gallery') S.route = 'game';
    render();
  });
  net.on('error', (m) => {
    S.busy = false; S.error = m.message || 'Something went wrong.'; S.errorAt = now(); S.errorSticky = false;
    if (S.view && S.serverView) S.view = JSON.parse(S.serverView);   // undo any optimistic tap the server refused
    if (S.returning) { S.returning = null; clearTimeout(S.returnTimer); net.disconnect(); }   // the room is gone: stay home, quietly
    else if (S.route === 'game' && !S.view) S.route = 'join';
    render();
  });
  net.on('kicked', () => { S.view = null; S.error = 'The host removed you from the table.'; go('join'); });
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
      if (f.screen) { S.route = f.screen; render(); return; }
      S.view = f.game; S.you = f.you; S.demoNow = f.now; S.route = 'game';
      // Fixtures carry a frozen clock; let it run from there.
      const start = Date.now();
      S.demoNowBase = f.now;
      Object.defineProperty(S, 'demoNow', { get: () => S.demoNowBase + (Date.now() - start), configurable: true });
      if (params.get('draft')) S.draft = params.get('draft');
      if (params.get('error')) { S.error = params.get('error'); S.errorAt = f.now; }
      if (params.get('staged')) { S.staged = params.get('staged').split(','); S.stagedKey = `${f.game.code}:${f.game.round}:${f.game.phase}`; }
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
