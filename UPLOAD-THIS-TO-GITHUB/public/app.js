// app.js — state → screen. One View in, one screen out. Screens as functions returning DOM.
import { mountCartoon, imageUrl } from './living.js';
import * as net from './net.js';
import { renderGallery } from './gallery.js';
import { startHowto, stopHowto } from './howto.js';
import { openZoom, closeZoom, zoomOpen, onZoom } from './zoom.js';
import { startNav } from './nav.js';
import { keepAwake } from './wake.js';
import { shareFramed, shareBest, shareNight, prewarmShare } from './share.js';
import { roomFromPage, coverCard } from './room.js';

const COLORS = ['#7A1E1E', '#1F3A5F', '#3F5A36', '#9A6B1E', '#5A2E5A', '#3B4A54', '#A24A1F', '#1F5F5A'];
const ROOT = document.getElementById('app');
const LIVE = document.getElementById('live');
const BUILD = window.CC_BUILD || '';

export const S = {
  route: 'home',          // home | join | host | gallery | howto | game | elsewhere (open in another tab)
  view: null, you: null,
  staged: [], stagedKey: null,     // staged bet chips and the phase/round they belong to
  error: null, busy: false,
  typo: null, draft: '',
  demo: false,            // rendering scripted views (How to play): no network
  demoTap: null,          // How to play: called after a demo tap on the bet list
  lastTap: {},            // same-control debounce (400 ms)
  shownRoute: null,       // the route on show (what leaving it takes with it: leftRoute)
  writeKey: null,         // the cartoon this phone's draft was written for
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
function go(route) { S.route = route; render(); }   // render() sees the change and clears up after the old screen (leftRoute)
// Whatever set S.route (a tap, a `state` message, the timed return to a table), the screen left behind is cleared up here, once:
// the lesson stops, the enlarged cartoon closes, and a form left while it was waiting lets go of its button and its call.
function leftRoute(from) {
  if (S.route !== 'howto') stopHowto();
  closeZoom();
  if (from !== 'join' && from !== 'host') return;
  if (S.busy && !S.view) net.disconnect();   // walked away from "Opening the room": it must not open under them later
  S.busy = false;
  if (S.route !== 'join' && S.route !== 'host') S.error = null;
}
// ---------- the phone's Back button (nav.js) ----------
// How many things Back can close from here: a table counts as one, a side screen one more, the enlarged cartoon one more.
let nav = null;
let firstRoute = null;   // a phone that came by the invite link starts on Join: that is its first screen, with nothing under it
const atTable = () => !!S.view && !S.returning;
function navDepth() {
  if (S.route !== firstRoute) firstRoute = null;
  const screen = S.route === 'home' || S.route === firstRoute ? 0 : S.route === 'game' || !atTable() ? 1 : 2;
  return screen + (zoomOpen() ? 1 : 0);
}
function navBack() {
  if (closeZoom()) return;
  if (S.route === 'game') { if (S.view) askLeave(); } else if (S.route !== 'home') go(atTable() ? 'game' : 'home');
}
onZoom(() => { if (nav) nav.sync(); });
// A second tap on the same control within 400 ms is the same tap (REVIEW_ENG 3).
function once(key, fn) {
  const t = Date.now();
  if (S.lastTap[key] && t - S.lastTap[key] < 400) return;
  S.lastTap[key] = t; fn();
}
// C12: a dealer's / host's step button is disabled for 500 ms after every step change, so the second tap of a quick double
// tap cannot advance the next step. The button keeps its look (`hold`); only the tap is refused. onTick lifts it.
const HOLD_MS = 500;
// The same for every other button: when a step changes, or your own Send or vote redraws the screen, whatever now lies under
// the finger ignores a tap for as long. Captions and chips stay live (picking one is undone by a second tap).
function holdTaps() { S.holdUntil = Date.now() + HOLD_MS; }
ROOT.addEventListener('click', (e) => {
  if (Date.now() < (S.capHold || 0) && e.target.closest && e.target.closest('.cap-tap, .hand')) { e.stopPropagation(); e.preventDefault(); return; }   // the second tap of the one that sent the big chips home
  if (S.demo || Date.now() >= (S.holdUntil || 0)) return;
  if (!e.target.closest || !e.target.closest('.btn, .write-foot .btn-text, .foot .btn-text, .vote-list button')) return;
  e.stopPropagation(); e.preventDefault();
}, true);
function holdAttrs(g) {
  const until = S.stepAt + HOLD_MS;
  if (S.demo || now() >= until) return {};
  return { disabled: true, class: 'btn btn-primary hold', 'data-enable-at': until };
}
// The dealer's Next through the reveal. Where the table needs a moment to read (the steal, the Closed Caption, the real
// caption) the server says when the dealer may move on (`nextAt`), and the button appears then, in room kept for it.
function DealerNext(g, label, from) {
  const tap = () => once('next:' + from, () => send({ type: 'next', from }));
  if (!g.nextAt) return StepBtn(g, label, tap);
  const ready = now() >= g.nextAt;
  return Primary(label, tap, { class: 'btn btn-primary appear' + (ready ? ' shown' : ''), disabled: !ready, 'data-enable-at': ready ? null : g.nextAt });
}
function StepBtn(g, label, onclick, attrs = {}) {
  // A button disabled for its own reason gets no hold, so onTick never re-enables it (REVIEW3_GAME 1).
  const hold = attrs.disabled ? {} : holdAttrs(g);
  return Primary(label, onclick, Object.assign({}, attrs, hold, attrs.disabled ? { disabled: true } : {}));
}

// The step a tap is meant for, by the names `next.from` uses: the server ignores a tap whose step is already over
const betStep = (g) => `${g.round}:${g.phase}`;   // which betting a bet was meant for
const stepOf = (g) => (g.phase === 'ending' ? `ending:${g.step || 0}` : g.phase === 'flip' && g.flipped ? 'flipped' : g.phase);
const cardId = () => (G() && G().cartoon ? G().cartoon.id : undefined);   // the cartoon a caption or a skip is meant for

// ---------- lookups ----------
const G = () => S.view;
const me = () => (G() ? G().players.find((p) => p.id === S.you) : null);
const byId = (pid) => (G() ? G().players.find((p) => p.id === pid) : null);
// The name a phone shows: the server's displayName (R15: "Sam B" / "Sam 2" when two Sams sit down), else the first name.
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

const netIsDown = () => !S.demo && !!S.netDown && Date.now() - S.netDown > 2000;

// ---------- render root ----------
let tick = null;
export function render() {
  if (S.route !== S.shownRoute) { const from = S.shownRoute; S.shownRoute = S.route; if (from) leftRoute(from); }
  const wasKey = S.stepKey;
  const active = document.activeElement;
  const keep = active && active.id && ROOT.contains(active)
    ? { id: active.id, value: active.value, s: active.selectionStart, e: active.selectionEnd } : null;
  const buttons = () => [...ROOT.querySelectorAll('button')];
  const cap = !keep && active && active.dataset && active.dataset.cap;   // a caption is found by its own key: Undo comes and goes beside it
  const at = !keep && !cap && active && active.tagName === 'BUTTON' ? buttons().indexOf(active) : -1, of = at < 0 ? 0 : buttons().length;
  const oldPrint = ROOT.querySelector('.print[data-cartoon]');
  if (S.route === 'game' && G()) {
    const sk = `${G().code}:${G().round}:${G().phase}:${G().step}:${G().flipped ? 1 : 0}:${G().cartoon ? G().cartoon.id : ''}`;
    if (sk !== S.stepKey) { if (String(S.stepKey).includes(':')) holdTaps(); S.stepKey = sk; S.stepAt = now(); closeZoom(); }   // an enlarged cartoon never covers the next step
  } else S.stepKey = S.route;
  const sameStep = S.stepKey === wasKey;   // the same step again (a tap, a message): what was typed and scrolled stays put
  const scrolled = sameStep ? takeScroll() : null;

  let screen;
  switch (S.route) {
    case 'home': screen = Home(); break;
    case 'join': screen = Join(false); break;
    case 'host': screen = Join(true); break;
    case 'gallery': screen = Gallery(); break;
    case 'howto': screen = Howto(); break;
    case 'elsewhere': screen = Elsewhere(); break;
    default: screen = G() ? Game(oldPrint) : Home();
  }
  const foot = netIsDown() && S.route === 'game' && G() && screen.querySelector('.lobby-foot, .ending > .foot');   // the play screens say it in their strip
  if (foot) foot.prepend(h('p', { class: 'note', style: 'text-align:center' }, 'Reconnecting…'));
  const key = `${S.route}:${S.route === 'game' && G() ? G().phase + (G().phase === 'ending' ? ':' + endingKind(G()) : '') : ''}`;
  if (key !== S.screenKey) { screen.classList.add('enter'); S.screenKey = key; }
  ROOT.replaceChildren(screen);
  document.body.dataset.route = S.route;
  fitPlay(screen);

  if (keep) {
    const el2 = document.getElementById(keep.id);
    if (el2 && 'value' in el2) {
      if (sameStep && el2.value !== keep.value) el2.value = keep.value;
      el2.focus({ preventScroll: true });
      try { el2.setSelectionRange(keep.s, keep.e); } catch (e) { /* not a text input */ }
    }
  }
  else if (cap && sameStep) { const el2 = buttons().find((b) => b.dataset.cap === cap); if (el2) el2.focus({ preventScroll: true }); }
  else if (at >= 0 && sameStep && buttons().length === of) buttons()[at].focus({ preventScroll: true });   // a keyboard or a screen reader stays where it was
  if (scrolled) putScroll(scrolled);
  fitLists();
  aimCall(ROOT);
  announce();
  keepAwake(!S.demo && !!S.view && S.view.phase !== 'lobby');
  if (nav) nav.sync();
  clearInterval(tick); tick = null;
  onTick();
  // The 250 ms tick runs only on a screen that has something to update (REVIEW2_ENG 12)
  if (ROOT.querySelector('[data-clock], [data-enable-at], [data-hide-at], [data-show-at]')) tick = setInterval(onTick, 250);
}

// The boxes that scroll, in page order. The screen is rebuilt on every render, so their place is carried over by hand.
const SCROLLERS = '.lobby-body, .caps, .votes-list, .points-list, .ending .body, .screen.scrolls';
const takeScroll = () => ({ page: window.scrollY || 0, boxes: [...ROOT.querySelectorAll(SCROLLERS)].map((el) => el.scrollTop) });
function putScroll(was) {
  ROOT.querySelectorAll(SCROLLERS).forEach((el, i) => { if (was.boxes[i]) el.scrollTop = was.boxes[i]; });
  if (was.page && window.scrollY !== was.page) window.scrollTo(0, was.page);
}
// The phone was turned, or its window changed size: measure the same screen again from nothing.
function refit() {
  const screen = ROOT.firstElementChild; if (!screen) return;
  const was = takeScroll();
  screen.classList.remove('full-list', 'whole-list', 'many', 'pinned-top', 'card-print');
  screen.style.removeProperty('--write-slack'); screen.style.removeProperty('--card-print');
  const fig = screen.querySelector('.figure'); if (fig) fig.style.flex = '';
  const strip = screen.querySelector('.strip.two'); if (strip) strip.style.minHeight = '';
  const see = screen.querySelector('.strip .see'); if (see) see.hidden = true;
  const label = screen.querySelector('.strip-label[data-full]'); if (label) label.textContent = label.dataset.full;
  settlePrint(fig && fig.querySelector('.print'));
  fitPlay(screen);
  putScroll(was);
  fitLists();
}
let refitTimer = null;
window.addEventListener('resize', () => { clearTimeout(refitTimer); refitTimer = setTimeout(refit, 150); });

// Layout decisions that need the screen measured (shared with the How to play demo, which mounts renderPlay itself).
// - The text screens (the real caption, the votes, the points) step their type down until the column fits (fitType).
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
// is reserved once per round for the tallest line any of those phases can show (C15: one line by construction; a long
// name wraps to two), measured in a hidden copy of the strip, so the instruction never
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
const TWO_ROW = new Set(['bets', 'late', 'drop', 'steal', 'flip', 'closed']);
// C33: on a play phase whose print is width-bound (the drawing narrower than it is tall is height-bound and untouched), the
// figure is pinned to the print's height so the drawing's top edge sits under the strip and the paper collects under the
// action, as Write does. Betting screens keep their S3 pin; Reveal keeps its block.
const TOP_PIN = new Set(['read', 'drop', 'steal', 'flip', 'closed']);
function pinTop(pr) {
  const screen = pr.closest('.screen'); const fig = pr.closest('.figure');
  if (!screen || !fig || !TOP_PIN.has(screen.dataset.phase) || screen.classList.contains('howto') || screen.classList.contains('full-list')) return;
  if (!pr.offsetHeight || pr.style.visibility === 'hidden') return;
  const widthBound = pr.offsetWidth >= fig.clientWidth - 2;
  const slack = fig.clientHeight - pr.offsetHeight;
  if (widthBound && slack >= 24) { fig.style.flex = `0 0 ${pr.offsetHeight + 2}px`; screen.classList.add('pinned-top'); fitLists(screen); }
}
// The largest type that fits, in six steps, seven for the votes (`data-fit`, style.css). The list scrolls, with its cue, only if
// the last still overflows.
const FIT_STEPS = 6, VOTES_FIT_STEPS = 7;
function fitType(screen) {
  if (!screen.dataset.fit) return;
  const act = screen.querySelector('.action'); const list = act && act.querySelector('.votes-list, .points-list'); const fig = screen.querySelector('.figure');
  const over = () => screen.scrollHeight > screen.clientHeight + 1 || (act && act.scrollHeight > act.clientHeight + 1) || (list && list.scrollHeight > list.clientHeight + 1)
    || (screen.dataset.phase === 'real' && fig && fig.clientHeight < REAL_FIG_MIN);
  const steps = screen.dataset.phase === 'votes' ? VOTES_FIT_STEPS : FIT_STEPS;
  for (let i = 0; i < steps; i++) { screen.dataset.fit = String(i); if (!over()) break; }
  const pr = fig && fig.querySelector('.print'); if (pr && pr._refit) pr._refit();
}
const REAL_FIG_MIN = 200;   // the real caption is shown under its cartoon, and the cartoon stays a cartoon
// Nothing scrolls in play (owner). A list that would still scroll with the room it has been given is set tighter, a step at a
// time (`data-tight`, style.css): smaller type down to 15 px, less air, then the chips run in after the caption, then dots
// without names. Remembered with the screen's other decisions, so a tap never changes it; a new chip can only tighten it.
const TIGHT_STEPS = 5;
function tighten(screen, caps, mem) {
  let n = (mem && mem.tight) || 0;
  if (n) screen.dataset.tight = String(n);
  while (n < TIGHT_STEPS && caps.scrollHeight > caps.clientHeight + 1) { n += 1; screen.dataset.tight = String(n); }
  if (mem) mem.tight = n;
}
export function fitPlay(screen) {
  paintTheme(screen);
  delete screen.dataset.tight;
  fitType(screen);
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
  const caps = screen.querySelector('.caps');
  const rowsN = caps ? caps.querySelectorAll('li:not(.more-cue)').length : 0;
  const howto = screen.classList.contains('howto');
  const play = screen.classList.contains('play');
  const phase = screen.dataset.phase;
  // The measured decisions below are made once per screen (room:round:phase at this viewport, row count) and reused by every
  // later render of it (a tap, a tick, a state update), so nothing jumps under the finger (REVIEW3_DESIGN M2, REVIEW4_DESIGN S3):
  // `cls` the full-list / whole-list class, `figH` the figure's pinned height.
  const g = G();
  const base = howto ? S.stagedKey : g ? `${g.code}:${g.round}:${g.phase}` : null;   // the lesson keys by its own step, also when it was opened from a room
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
      // A list that would scroll beside the print gives up the print: the print takes what the whole list leaves, or goes.
      cls = null;
      if (scrolls) {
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
  if (caps && play) tighten(screen, caps, mem);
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

// The bar around the page (the phone's status bar) wears the color of the full screens: red, black; paper after.
const THEME = { paper: '#F7F4ED', closed: '#B3201B', night: '#141414' };   // style.css :root
const TURN_MS = 1500, FLIP_TEXT_MS = 1900, FLIP_NOTE_MS = 2900, REAL_TEXT_MS = 2000;          // style.css, the takeovers
const lessMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
let themeTimer = null;
function paintTheme(screen) {
  clearTimeout(themeTimer);
  const meta = document.querySelector('meta[name="theme-color"]'); if (!meta) return;
  const set = (c) => { if (meta.content !== THEME[c]) meta.content = THEME[c]; };
  if (screen.classList.contains('real')) return set('night');
  if (!screen.classList.contains('cc')) return set('paper');
  const left = lessMotion() ? 0 : TURN_MS + (parseFloat(screen.style.getPropertyValue('--t')) || 0);   // --t: minus the time so far
  if (left <= 0) return set('paper');
  set('closed');
  themeTimer = setTimeout(() => { if (screen.isConnected && screen.classList.contains('cc')) set('paper'); }, left);
}

// The one live region: the plain line of the moment, nothing else (REVIEW_DESIGN 28, D11). On the reveal's screens it is the
// reveal instead (`data-say`): at the moment the text shows, not before, and once however often the screen is rebuilt.
const later = (at) => (now() >= at ? {} : { 'aria-hidden': 'true', 'data-show-at': at });
const saying = (g, at, text) => ({ 'data-say': text, 'data-say-at': at, 'data-say-id': `${g.code}:${g.round}:${g.phase}:${text}` });
function sayDue() {
  const el = ROOT.querySelector('[data-say]');
  if (!el || !LIVE) return !!el;
  if (now() >= Number(el.dataset.sayAt) && S.said !== el.dataset.sayId) { S.said = el.dataset.sayId; lastAnnounced = LIVE.textContent = el.dataset.say; }
  return true;
}
let lastAnnounced = '';
function announce() {
  if (!LIVE) return;
  if (!ROOT.querySelector('.message') && sayDue()) return;
  const el = ROOT.querySelector('.message, .instruct, .step-head .headline, .line, .next-up');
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
  ROOT.querySelectorAll('[data-show-at]').forEach((el) => {
    if (t >= Number(el.dataset.showAt)) { el.removeAttribute('data-show-at'); el.removeAttribute('aria-hidden'); }
  });
  sayDue();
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
  const t = li.querySelector('.by, .credit') || li.querySelector('.cap-text, .cap-body, .name') || li;
  if (t !== li) return t.getBoundingClientRect().bottom;
  const r = li.getBoundingClientRect();
  return r.bottom - (parseFloat(getComputedStyle(li).paddingBottom) || 0);
}
export function fitLists(root = ROOT) {
  root.querySelectorAll('.caps, .votes-list, .points-list').forEach((ul) => {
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
      cue.textContent = !fits && !atEnd && below > 0 ? `${below} more${' below'}` : '';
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
function leaveTable() { net.leaveRoom(); offTable(); S.error = null; go('home'); }
function askLeave() {   // the Leave control, and the phone's own Back at a table
  S.leaveAsk = now(); clearTimeout(S.leaveTimer);
  S.leaveTimer = setTimeout(() => { S.leaveAsk = 0; if (S.route === 'game') render(); }, LEAVE_ASK_MS);
  render();
}
function LeaveCtl() {
  if (S.route === 'howto' || !G()) return null;
  if (S.leaveAsk && now() - S.leaveAsk < LEAVE_ASK_MS) {
    return h('span', { class: 'leave-confirm', role: 'group', 'aria-label': 'Leave the table?' },
      h('span', { class: 'q' }, 'Leave the table?'),
      TextBtn('Leave', () => leaveTable(), { class: 'btn-text leave-go' }),
      h('span', { class: 'sep' }, '·'),
      TextBtn('Stay', () => { clearTimeout(S.leaveTimer); S.leaveAsk = 0; render(); }, { class: 'btn-text leave-stay' }));
  }
  return TextBtn('Leave', askLeave, { class: 'btn-text leave', 'aria-label': 'Leave the table' });
}

// The waiting line, unless the dealer's phone has gone quiet (R12, REVIEW_DESIGN 23)
const quietLine = () => { const d = byId(G().dealerId); return d && !d.gone ? `${poss(dealerName())} phone has gone quiet.` : `${d ? dealerName() : 'The dealer'} has left the table.`; };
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
const leaveNow = leaveTable;

// Whatever this phone still held of the table it is no longer at: the view, the clocks, the prompt; Join asks for a code again
function offTable() {
  clearTimeout(S.leaveTimer); clearTimeout(S.returnTimer); clearTimeout(S.netTimer);
  S.leaveAsk = 0; S.returning = null; S.netDown = 0; S.busy = false; S.errorSticky = false;
  S.view = null; S.serverView = null; S.typo = null; S.draft = ''; S.sentDraft = null;
  S.codeDraft = null; S.codeTyped = true; S.via = null;
}
// The same game, open twice on this phone: only one of them has the seat
function Elsewhere() {
  return h('main', { class: 'screen scrolls' },
    h('header', { class: 'head', style: 'justify-content:center' }, h('span', { class: 'wordmark' }, 'Closed Caption')),
    h('p', { class: 'line ink', style: 'margin-top:28px' }, 'This game is open in another tab.'),
    Primary('Use this one', () => {
      if (net.takeOver()) { S.returning = net.currentRoom(); S.returningSince = 0; S.returnLink = true; }   // the same way back as after a reload
      go('home');
    }, { style: 'margin-top:28px' }));
}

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
    S.busy = true; S.busyAt = Date.now(); S.error = null;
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
      Primary(S.busy ? (create ? 'Opening the room' : 'Joining') : (create ? 'Open a room' : 'Join'), submit, { type: 'submit', id: 'go', disabled: !can() || S.busy }),
      S.busy ? h('p', Object.assign({ class: 'note slow', role: 'status' }, later((S.busyAt || 0) + 5000 + (now() - Date.now()))), 'The game is waking up. This can take a minute.') : null),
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
function momentLine(g, demoOpts) {
  const msg = g.message && typeof g.message === 'object' ? g.message : g.message ? { text: g.message, at: g.messageAt || g.phaseAt } : null;
  const stale = msg && msg.at != null && msg.at < g.phaseAt - 50;
  if (msg && msg.text && !stale && g.phase !== 'stolen' && now() - (msg.at || g.phaseAt) < 4000) {
    return { text: msg.text, at: msg.at || g.phaseAt, error: false };
  }
  if (!demoOpts && S.error && S.errorAt && now() - S.errorAt < 4000) return { text: S.error, at: S.errorAt, error: true };
  return null;
}
// B22: the chip(s) a player still holds, in the strip's right slot from "Placed" through the steal card
const HAND_PHASES = new Set(['bets', 'drop', 'steal', 'stolen']);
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
    // The steps with no cartoon on them: the turned Closed Caption, the votes, the points
    const cc = g.phase === 'flip' && g.flipped; const real = g.phase === 'real';
    const noPrint = cc || g.phase === 'votes' || g.phase === 'scores';
    // B18: the dealer's Read is set for reading aloud.
    const screen = h('main', { class: 'screen play' + (noPrint ? ' no-print' : '') + (cc ? ' takeover cc' : real ? ' takeover real' : '') + (dealerRead ? ' read-dealer' : '') + (cardShown ? ' stolen-card' : ''), 'data-phase': g.phase,
      'data-fit': real || g.phase === 'votes' || g.phase === 'scores' ? '0' : null,
      style: cc || real || cardShown ? `--t:${-Math.max(0, now() - g.phaseAt)}ms` : null });   // the takeovers' clock: a re-render picks the turn up where it was
    const moment = momentLine(g, demoOpts);
    const stripMoment = moment && !(g.phase === 'write' && moment.error);
    S.stripText = stripMoment ? moment.text : null;
    // Strip: what this screen is · the writing clock. "Reconnecting…" while the socket has been down > 2 s (S10).
    let left;
    const down = netIsDown();
    const betting = (g.phase === 'bets' || g.phase === 'late') && !demoOpts;
    const bi = betting ? betInfo(g) : null;
    // F2: in a two-row phase the 4 s line takes the instruction row (which reserves two lines), not the label slot, where
    // at 360 it wrapped into the instruction beneath; the instruction returns when the line's time is up (data-hide-at)
    const twoRow = !demoOpts && TWO_ROW.has(g.phase) && !cc;
    const rowMoment = stripMoment && twoRow;
    if (stripMoment && !rowMoment) left = h('span', { class: 'message' + (moment.error ? ' error' : ''), style: `--t:${moment.at - now()}ms`, 'data-hide-at': moment.at + 4000 }, moment.text);
    else if (down) left = h('span', { class: 'net' }, 'Reconnecting…');
    // C15: on Bets and Late the dealer is irrelevant — the label slot holds the round until you have placed, then the
    // waiting list ("Waiting for Sam and Dana." · "Waiting for Sam and 3 more.")
    else if (betting && bi.done && !bi.sittingOut) left = h('span', { class: 'sc', 'data-waiting': bi.others.length }, waitingShort(bi.others));   // F4: narrowWait may shorten it
    else if (g.phase === 'write' || g.phase === 'read' || cc || real || g.phase === 'closed' || g.phase === 'votes' || g.phase === 'scores' || betting) left = h('span', { class: 'sc' }, `Round ${g.round}`);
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
    else if (g.cartoon && ((g.captions || []).length >= 5 || demoOpts || dealerSteal) && !noPrint && !real) {
      // C3: when the figure gives way to a full list, the print is one tap away (fitPlay unhides this); B6: the dealer's
      // steal list too, whenever it would scroll
      rightParts.push(TextBtn('See the cartoon', () => openZoom(imageUrl(g.cartoon), g.cartoon.title), { class: 'btn-text see', hidden: true }));
    }
    let right = rightParts.length === 1 ? rightParts[0] : h('span', { class: 'strip-right' }, rightParts.length ? rightParts : h('span', { class: 'clock' }, ''));
    if (asking) right = h('span', { class: 'strip-right' });   // the question has the row to itself for its 4 s
    // Betting (owner, Dec 26): the instruction, big and in ink, by the state of the bet, on a full-width line of its own under
    // the strip's first row (Leave · the label · the held chip / See the cartoon); fitPlay reserves its tallest height once
    // per round. The same two rows carry the drop ("The chips are down."), the dealer's steal ("You deal, so you
    // take one chip."), the table's ("The dealer, Nick, takes one chip."), the flip and the closed board, so the drawing's top
    // edge holds (C33).
    if (twoRow) screen.classList.add('two-row');   // F2: the one-row wrap rule (full-list) does not apply here
    screen.appendChild(twoRow
      ? h('div', { class: 'strip two' }, h('div', { class: 'strip-row' }, leftParts, right),
        rowMoment ? h('p', { class: 'headline instruct message' + (moment.error ? ' error' : ''), style: `--t:${moment.at - now()}ms`, 'data-hide-at': moment.at + 4000 }, moment.text) : h('p', { class: 'headline instruct' }, instructLine(g, bi)))
      : h('div', { class: 'strip' }, leftParts, right));

    // Figure: the print takes every pixel the action column does not need (none on Scores, B19)
    const fig = h('div', { class: 'figure' });
    const box = h('div', { class: 'box' });
    if (real) fig.appendChild(h('p', { class: 'take-label' }, 'The real caption'));
    fig.appendChild(box);
    screen.appendChild(fig);   // empty and hidden under `.no-print`; the How to play borrows it by selector
    let print = null;
    if (g.cartoon && !noPrint) {
      if (oldPrint && Number(oldPrint.dataset.cartoon) === g.cartoon.id) {
        print = oldPrint; adoptPrint(box, oldPrint);
      } else {
        print = mountCartoon(box, g.cartoon, { still: g.phase !== 'write' && !(demoOpts && demoOpts.live) });
        if (print) print.addEventListener('click', () => openZoom(imageUrl(g.cartoon), g.cartoon.title));
        if (print) print.addEventListener('animationend', () => print.classList.remove('appear'), { once: true });
      }
    }
    // Action
    const act = h('div', { class: 'action' });
    screen.appendChild(act);
    const parts = ({ write: Write, read: Read, bets: Bets, drop: Drop, steal: Steal, stolen: Stolen, flip: Flip, late: Late, closed: Closed, real: Real, votes: Votes, scores: Scores }[g.phase] || Unknown)(g, moment);
    for (const p of parts) if (p) act.appendChild(p);
    // F1: under the steal card the figure lives in the column, between the card and the dealer's Flip; fitPlay shows it when
    // the card leaves ≥ 170 px (fitCardPrint), hidden otherwise (360×640 with a long card)
    if (cardShown) { const card = act.querySelector('.steal-card'); if (card) card.after(fig); }
    if (betting && !bi.done && now() - g.phaseAt < CALL_MS && S.callSeen !== callKey(g)) screen.appendChild(BetCall(g, bi));
    if (g.dealerAway && (g.moverId ? g.moverId === S.you : isHost()) && !isDealer()) {
      const held = g.nextAt && now() < g.nextAt;   // the big moments hold for whoever moves the table on
      act.appendChild(Secondary(`Move on without ${dealerName()}`, () => once('move_on:' + stepOf(g), () => send({ type: 'move_on', from: stepOf(g) })), held ? { disabled: true, 'data-enable-at': g.nextAt } : {}));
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
// B28 / B15: the invite goes out through the phone's share sheet. The link is the end of the text, never the sheet's `url`:
// an iPhone's Messages has been seen to put another address in place of `url`. Some iPhones open the sheet once and refuse every
// later try until the page reloads, and used to do it without a word (Dec 30), so a refusal is the caller's to answer.
// Returns 'shared' (or put away) | 'refused'.
async function shareInvite(text) {
  try { await navigator.share({ text }); return 'shared'; } catch (e) { return e && e.name === 'AbortError' ? 'shared' : 'refused'; }
}
const onApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const canText = () => onApple() || /Android|Mobi/.test(navigator.userAgent) || !!S.demo;   // the sample screens show what a phone shows
const smsLink = (text) => `sms:${onApple() ? '&' : '?'}body=${encodeURIComponent(text)}`;   // a new message with the words in it, nobody picked yet
// B16: the lobby after Play again remembers the game just played
function lastGameLine(g) {
  const lg = g.lastGame;
  if (!lg || !Array.isArray(lg.winnerNames) || !lg.winnerNames.length) return null;
  const won = lg.winnerNames.length > 1 ? `${listNames(lg.winnerNames)} shared it.` : `${lg.winnerNames[0]} won.`;
  const night = lg.nightWinner && lg.nightWinner.author ? ` ${poss(lg.nightWinner.author)} caption was framed.` : '';
  return `Last game: ${won}${night}`;
}
const TIMER_WORD = { 60: '1 min', 120: '2 min', 180: '3 min', 0: 'No timer' };
const LENGTH_WORD = { once: 'Once around', twice: 'Twice around', to20: 'First to 20' };
const DECK_WORD = { family: 'Family', standard: 'Standard', everything: 'Everything' };
// What the picked deck holds, in one line under it, so a host with kids at the table knows (owner, Dec 29)
const DECK_NOTE = { family: 'Good with kids at the table.', standard: 'Grown-up jokes, but nothing racy.', everything: 'Racy and darker jokes. Not for kids.' };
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
  const link = net.joinLink(g.code), inviteWords = `Join my table at Closed Caption: ${link}`;   // /g/CODE says by itself that a link brought them
  const flash = (text) => { S.flash = text; render(); clearTimeout(S.flashTimer); S.flashTimer = setTimeout(() => { S.flash = null; if (S.route === 'game') render(); }, 2000); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); flash('Link copied.'); } catch (e) { S.inviteBy = 'hand'; render(); }
  };
  // B15: the invite goes out through the phone's share sheet ("Send the link"); without one, the link is copied. Where the sheet
  // will not open, the same place offers a text message and a copy; where even the copy is refused, the link itself, to press and hold.
  const canShare = typeof navigator.share === 'function' && !S.inviteBy;
  const invite = async () => {
    if (!canShare) return copy();
    if (await shareInvite(inviteWords) === 'refused') { S.inviteBy = 'text'; if (S.route === 'game') render(); }
  };
  const inviteRow = (label) => [
    h('div', { class: 'row' },
      S.inviteBy && !S.flash && canText() ? h('a', { class: 'btn-text', href: smsLink(inviteWords) }, 'Text the link') : null,
      TextBtn(S.flash || (S.inviteBy ? 'Copy the link' : label), invite)),
    S.inviteBy === 'hand' ? h('p', { class: 'note link' }, link) : null];
  const removeRow = (p) => (S.confirmRemove === p.id ? RemoveAsk(p)
    : h('button', { class: 'x', 'aria-label': `Remove ${shownName(p)}`, onclick: () => askRemove(p) }, '×'));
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
          inviteRow(canShare ? 'Send the link' : 'Copy the link'))
        : h('div', { class: 'invite' }, inviteRow('Invite'))),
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
      seg('Cartoons', [['family', 'Family'], ['standard', 'Standard'], ['everything', 'Everything']], g.settings.deck, 'deck'),
      h('p', { class: 'seg-note deck-note', 'aria-live': 'polite' }, DECK_NOTE[g.settings.deck] || ''))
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
// The host removes a player in two taps: the first asks, for four seconds (the lobby's ×; between rounds, a phone that is off)
function askRemove(p) {
  S.confirmRemove = p.id; render();
  clearTimeout(S.confirmTimer); S.confirmTimer = setTimeout(() => { if (S.confirmRemove === p.id) { S.confirmRemove = null; render(); } }, 4000);
}
const RemoveAsk = (p) => h('span', { class: 'confirm' },
  TextBtn(`Remove ${shownName(p)}`, () => { S.confirmRemove = null; send({ type: 'remove', pid: p.id }); render(); }, { class: 'btn-text danger' }),
  TextBtn('Keep', () => { S.confirmRemove = null; render(); }));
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
  if (m && m.sittingOut) return [Line('You join in the next round.')];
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
      S.captionCid = send({ type: 'caption', text: S.draft, cartoonId: cardId(), [fix ? 'fix' : 'keep']: true });
      holdTaps(); S.typo = null; S.sentDraft = tidyDraft(S.draft, fix ? t.typos : []); if (!S.demo && m) m.wrote = true; keepDraft(); render();
    };
    parts.push(h('div', { class: 'btn-row' }, Secondary('Keep it', () => answer(false)), Primary('Fix it', () => answer(true))));
    return parts;
  }
  const skipCtl = () => {
    const mySkip = m && m.skip;
    const label = g.skipVotes > 0 ? `Skip this cartoon · ${g.skipVotes} of ${g.skipNeeded || Math.ceil(seated(g).length / 2)}` : 'Skip this cartoon';
    return TextBtn(label, () => once('skip', () => {
      const on = !mySkip;
      send({ type: 'skip', on, cartoonId: cardId() });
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
    S.captionCid = send({ type: 'caption', text, cartoonId: cardId() });
    S.sentDraft = tidyDraft(text);
    if (S.demo) return;
    keepDraft();
    holdTaps(); m.wrote = true; render();   // optimistic: the waiting line until the state arrives
  };
  const left = 100 - cpLen(S.draft);
  parts.push(h('form', { onsubmit: submit, style: 'display:flex;flex-direction:column;gap:8px' },
    h('label', { class: 'sr', for: 'caption' }, 'Write a fake caption.'),
    h('textarea', { class: 'field', id: 'caption', name: 'caption', rows: '2', maxlength: '100', autocomplete: 'off', autocapitalize: 'sentences', placeholder: 'Write a fake caption.', enterkeyhint: 'send',
      onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } },
      oninput: (e) => {
        S.draft = e.target.value.replace(/\n/g, ' '); keepDraft();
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
// opts: { tap(c), tappable(c), staged: [keys], lift(c), showChips, stealable, steal(ch), dropAt }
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
  const li = h('li', { class: (opts.stage && (opts.staged || []).includes(c.key) ? 'picked ' : '') + (c.faceDown ? 'facedown ' : '') + (c.beat ? 'beat' : ''), style: opts.stage ? `--c:${colorOf(S.you)}` : null });
  const mineHere = (opts.staged || []).filter((k) => k === c.key).length;
  const row = h(tappable ? 'button' : 'div', { class: 'cap-tap', 'data-cap': tappable ? c.key : null, 'aria-pressed': tappable ? String(mineHere > 0) : null, onclick: tappable ? () => opts.tap(c) : c.mine && opts.own ? opts.own : null });
  row.appendChild(h('span', { class: 'cap-letter' }, c.faceDown ? '' : c.letter));
  const body = h('span', { class: 'cap-body' });
  if (c.faceDown) {
    // The Closed Caption heads the list on every phone, all round: a red block while it is hidden (owner, Dec 29), open paper in
    // the same red once it has turned over. Shut and open read without the color; green said "correct", and it is a fake most rounds.
    li.classList.add(c.text ? 'turned' : 'hidden');
    body.appendChild(h('span', { class: 'fd-label' }, 'The Closed Caption', c.mine && !opts.stage ? h('span', { class: 'you-tag' }, ' · yours') : null, c.text ? h('span', { class: 'you-tag' }, ' · real or fake?') : null));
    body.appendChild(c.text ? h('span', { class: 'cap-text' }, c.text) : h('span', { class: 'fd-hidden' }, c.mine ? 'Hidden from everyone else.' : opts.stage && opts.tap ? 'Hidden. Pays 5 a chip if it’s real.' : 'Hidden for now'));
  } else {
    body.appendChild(h('span', { class: 'cap-text' }, c.text));
  }
  // Chips: staged (ghost rings), then the dropped chips grouped by owner
  const meta = h('span', { class: 'cap-meta' });
  if (c.mine && !c.faceDown && !opts.stage) meta.appendChild(h('span', { class: 'you-tag' }, 'yours'));
  const staged = (opts.staged || []).filter((k) => k === c.key).length;
  let stage = null;
  if (opts.stage) {
    // REVIEW4_DESIGN S3: on Bets and Late your rings (ghost while staged, filled once placed, REVIEW2_DESIGN 19) live in a
    // fixed column at the right edge of every row, there from the first render, so no row ever changes height on a tap.
    stage = h('span', { class: 'cap-stage chipset' + (staged ? ' staged' : ''), onclick: staged && opts.lift ? (e) => { e.stopPropagation(); opts.lift(c); } : null });
    for (let i = 0; i < staged; i++) stage.appendChild(Chip(S.you));   // a chip on a caption looks like one
    if (c.mine) stage.appendChild(h('span', { class: 'you-tag' }, 'yours'));   // where a chip would go: not one to bet on
    if (staged) stage.appendChild(h('span', { class: 'sr' }, staged > 1 ? 'Two of your chips' : 'One of your chips'));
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
        const dropAt = opts.dropAt != null ? opts.dropAt : ch.blind ? null : opts.dropLateAt;
        const cls = (ch.blind ? '' : 'late ') + (dropAt != null && now() - dropAt < 1500 ? 'dropping ' : '');
        const extra = {};
        let style = `--c:${colorOf(ch.ownerId)}`;
        extra.class = 'chip ' + cls;
        if (dropAt != null) style += `;animation-delay:${-(now() - dropAt)}ms`;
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
// ---- Read ----
function Read(g) {
  const late = g.missed ? h('p', { class: 'line ink' }, 'The writing ended without your caption. You can still bet.') : null;
  if (!isDealer()) return [CaptionList(g), late || waitLine(`${dealerName()} reads them aloud.`)];   // C12: look up from the phone
  // B11: the dealer's job in one line, in the hint style; B18: the list is set at reading size (`.read-dealer`, style.css)
  return [CaptionList(g), late, h('p', { class: 'note dealer-hint' }, 'Read them aloud. Then open the betting.'),
    DealerNext(g, 'Open the betting', 'read')];
}

// ---- Bets ----
function stagedFor(g, max) {
  const key = `${g.code}:${g.round}:${g.phase}`;
  if (S.stagedKey !== key) { S.staged = ((g.myBet && g.myBet.picks) || []).slice(); S.stagedKey = key; }   // a page that was reloaded finds its chips where they were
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
  if (el && Number(el.dataset.waiting) >= 2) { el.dataset.full = el.textContent; el.textContent = waitingCount(Number(el.dataset.waiting)); }
}
// The instruction in the strip, state-driven: what to do now, in one sentence, one line (C15; C12 leads with the goal,
// C13 says what the last chip pays)
export function betLine(g, b = betInfo(g)) {
  if (b.sittingOut) return 'You join in the next round.';
  if (b.done) {
    const n = b.placed ? ((g.myBet && g.myBet.chips) || []).length : 0;
    if (n) return b.late ? 'Bet placed. Hidden until all are done.' : 'Bet placed.';
    return 'No chips in hand.';
  }
  const s = b.staged;
  if (s.length === 0) return 'Tap the one you think is real.';
  // The Closed Caption pays more while it is hidden (5 a chip), so its lines say so
  const cc = (k) => { const c = g.captions.find((x) => x.key === k); return !c || c.faceDown; };
  const at = (k) => (cc(k) ? (b.late ? 'the Closed Caption' : 'the hidden one') : g.captions.find((x) => x.key === k).letter);
  if (s.length >= 2) return s[0] === s[1] ? (b.late ? `2 chips on ${at(s[0])}.` : `Double Down. ${cc(s[0]) ? 10 : 4} points if it’s real.`) : cc(s[0]) || cc(s[1]) ? `1 on ${at(s[0])}, 1 on ${at(s[1])}.` : `1 on ${at(s[0])}, 1 on ${at(s[1])}. Tap one to undo.`;
  if (cc(s[0])) return b.late ? `1 chip on ${at(s[0])}.` : '5 points if it’s real. Tap again for 10.';
  return b.max === 1 ? `1 chip on ${at(s[0])}. Tap it to undo.` : `1 chip on ${at(s[0])}. Tap it again for 2.`;
}
// The instruction row of the two-row strip, by phase
function instructLine(g, b) {
  if (g.phase === 'bets' || g.phase === 'late') return betLine(g, b || betInfo(g));
  if (g.phase === 'drop') return 'The chips are down.';   // D8: the drop's line, for the beat
  if (g.phase === 'steal') {
    if (isDealer()) return STEAL_HEADLINE;
    if (g.dealerAway && S.stripText !== quietLine()) return quietLine();   // R12, never twice (C7 of R2)
    return `The dealer, ${dealerName()}, takes one chip.`;
  }
  if (g.phase === 'closed') return 'Betting is closed. The real one is next.';
  if (g.phase === 'flip') return isDealer() ? 'No chip to take. Flip the Closed Caption.' : (g.dealerAway && S.stripText !== quietLine() ? quietLine() : `${dealerName()} is flipping the Closed Caption.`);
  return '';
}
// Every instruction the two-row strip can show this round, for the height reserved once per round (fitPlay: no shift)
function stripLines(g) {
  const longest = g.players.map(shownName).sort((a, b) => b.length - a.length)[0] || 'Someone';
  return ['Bet placed. Hidden until all are done.', 'No chips in hand.', 'You join in the next round.',
    'Tap the one you think is real.', '1 chip on C. Tap it again for 2.', '5 points if it’s real. Tap again for 10.', 'Double Down. 10 points if it’s real.', '1 on the hidden one, 1 on C.', '1 on C, 1 on D. Tap one to undo.',
    '1 chip on the Closed Caption.', '1 on the Closed Caption, 1 on C.', '1 chip on C. Tap it to undo.',
    'The chips are down.', STEAL_HEADLINE, `The dealer, ${longest}, takes one chip.`, 'Betting is closed. The real one is next.', `${longest} is flipping the Closed Caption.`];
}
// It is your turn to bet (owner, Dec 29: "2 big chips, bet 1 or 2, then zoom out"): the chips in hand fill the screen with how
// many there are to bet, then shrink into the hand above the captions. A tap goes straight on. The clock is running, so it is
// short; a phone that comes to the step late starts at the captions.
const CALL_MS = 3000, CALL_ZOOM = 2450;   // the words go and the chips head home at CALL_ZOOM (style.css .bet-call has the same times)
const callKey = (g) => `${g.code}:${g.gameNo}:${betStep(g)}`;
function BetCall(g, b) {
  const over = () => { if (now() - g.phaseAt < 500) return;   // the second tap of a double one
    S.callSeen = callKey(g); render(); holdTaps(); S.capHold = Date.now() + HOLD_MS; };
  const head = !b.late ? 'You have 2 chips' : b.max === 1 ? 'One chip left' : 'Two chips left';
  const note = !b.late ? 'Bet 1 or 2 on the real caption.' : b.max === 1 ? 'Win 1 point if you pick the real one.' : 'Win 1 point for each on the real one.';
  const more = !b.late ? g.captions.some((c) => c.faceDown && !c.mine) ? 'The real one pays 2 points a chip, or 5 if it’s the Closed Caption.' : 'The real one pays 2 points a chip.' : '';
  const el = h('button', { class: 'bet-call', style: `--t:${-Math.max(0, now() - g.phaseAt)}ms;--c:${colorOf(S.you)}`, 'data-hide-at': g.phaseAt + CALL_MS, 'aria-label': `${head}. ${note} ${more}`.trim(), onclick: over },
    h('span', { class: 'call-head' }, head),
    h('span', { class: 'call-chips' }, Array.from({ length: b.max }, () => h('i', { class: 'big-chip' }))),
    h('span', { class: 'call-note' }, note, more ? h('span', { class: 'call-more' }, more) : null));
  // Once the captions show through, a tap is for them (with reduced motion nothing shows through until it is gone)
  if (!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) setTimeout(() => { el.style.pointerEvents = 'none'; }, Math.max(0, g.phaseAt + CALL_ZOOM - now()));
  return el;
}
// Where each big chip lands: on its small one in the hand
function aimCall(screen) {
  const big = [...screen.querySelectorAll('.big-chip')], small = [...screen.querySelectorAll('.tray .hand .chip')];
  big.forEach((b, i) => {
    if (!small[i]) return;
    const to = small[i].getBoundingClientRect(), box = b.offsetParent ? b.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
    if (!to.width || !b.offsetWidth) return;
    b.style.setProperty('--dx', `${to.left + to.width / 2 - box.left - b.offsetLeft - b.offsetWidth / 2}px`);
    b.style.setProperty('--dy', `${to.top + to.height / 2 - box.top - b.offsetTop - b.offsetHeight / 2}px`);
    b.style.setProperty('--s', to.width / b.offsetWidth);
  });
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
  // One tap on a caption is one chip, a second tap is two (owner, Dec 29). With the hand empty, a tap on a caption that has your
  // chips takes one back, and a tap on another moves a chip there. Undo, or a tap on the chip itself, takes the last one back. The server hears every change:
  // what is on a caption when the clock runs out is the bet.
  const changed = () => { if (!S.demo) send({ type: 'pick', chips: staged.slice(), at: betStep(g) }); refresh(); };
  const tap = (c) => {
    if (c.mine) return;
    if (staged.length < max) staged.push(c.key);
    else if (staged.includes(c.key)) staged.splice(staged.lastIndexOf(c.key), 1);
    else { staged.shift(); staged.push(c.key); }
    changed();
  };
  const own = () => { if (S.demo) return; S.error = 'That one is yours. Bet on another.'; S.errorAt = now(); render(); };
  const lift = (c) => { const i = staged.lastIndexOf(c.key); if (i >= 0) staged.splice(i, 1); changed(); };
  const liftLast = () => { staged.pop(); changed(); };
  const left = max - staged.length;
  const place = () => once('bet', () => { send({ type: 'bet', chips: staged.slice(), at: betStep(g) }); if (!S.demo) { g.myBet = { placed: true, chips: staged.slice() }; render(); } });
  // The button says what it bets; with nothing on a caption it waits, disabled, and says how many there are to bet
  const placeLabel = staged.length === 2 ? 'Bet 2 chips' : staged.length === 1 ? 'Bet 1 chip' : max === 1 ? 'Bet 1 chip' : 'Bet 1 or 2 chips';
  return [
    h('div', { class: 'tray' },
      h('button', { class: 'hand', 'aria-label': 'Your chips. Tap to take the last one back.', onclick: staged.length ? liftLast : null },
        Array.from({ length: max }, (_, i) => Chip(S.you, i < left ? '' : 'ghost'))),
      staged.length ? TextBtn('Undo', liftLast, { class: 'btn-text plain undo' }) : null,
      more,
      clock),
    CaptionList(g, { staged, tap, own, lift, tappable: (c) => !c.mine, showChips: late, stage: true }),
    Primary(placeLabel, place, { disabled: staged.length === 0 }),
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
// disabled button.
const STEAL_NOTE = 'Any chip but your own. On the real caption it pays you.';
const STEAL_STAKES = 'Real: the points are yours. Fake: nothing.';
function Steal(g) {
  if (isDealer()) {
    const st = stealStaged(g);
    const chip = st.chipId ? g.captions.flatMap((c) => c.chips || []).find((ch) => ch.id === st.chipId) : null;
    if (!chip) st.chipId = null;
    const owner = chip ? poss(nameOf(chip.ownerId)) : null;
    const stage = (ch) => { st.chipId = st.chipId === ch.id ? null : ch.id; refresh(); };
    const take = () => once('steal', () => { if (st.chipId) send({ type: 'steal', chipId: st.chipId }); });
    return [CaptionList(g, { showChips: true, stealable: true, stagedChip: st.chipId, steal: stage }),
      h('p', { class: 'line steal-note' }, chip ? STEAL_STAKES : ''),
      chip ? Primary(`Take ${owner} chip`, take) : h('p', { class: 'line steal-slot' }, STEAL_NOTE)];
  }
  return [CaptionList(g, { showChips: true })];   // the line is the strip's instruction row
}
// The steal, told once and plainly on every phone: whose chip, off which caption, and what it changes. No banter (owner, Dec 29:
// "Forget about the verbiage"). The card holds until the dealer's tap, which is the flip itself (B2).
const STEAL_HEADLINE = 'You deal, so you take one chip.';
export function StealCard(g) {
  const st = g.stolen; if (!st) return null;
  const dealer = dealerName(), victim = nameOf(st.fromId);
  const on = g.captions.find((c) => c.key === st.captionKey || (c.chips || []).some((ch) => ch.id === st.chipId));
  const big = st.fromId === S.you ? `${dealer} took your chip.` : isDealer() ? `You took ${poss(victim)} chip.` : `${dealer} took ${poss(victim)} chip.`;
  const to = isDealer() ? 'you' : dealer;
  return h('section', Object.assign({ class: 'steal-card' }, saying(g, g.phaseAt, `${big}${on ? ` It was on ${on.faceDown ? 'the Closed Caption.' : on.text}` : ''}`)),
    h('p', { class: 'big' }, big),
    on ? h('p', { class: 'sc on-label' }, 'It was on') : null,
    on ? (on.faceDown ? h('p', { class: 'on closed' }, 'The Closed Caption') : h('p', { class: 'on' }, on.text)) : null,
    h('p', { class: 'stakes' }, `If that is the real one, its points go to ${to}.`));
}
function Stolen(g) {
  const parts = g.stolen ? [StealCard(g)] : [CaptionList(g, { showChips: true })];
  if (isDealer()) parts.push(DealerNext(g, 'Flip the Closed Caption', 'stolen'));
  return parts;
}

// ---- The flip: the Closed Caption, full screen ----
// Red, a beat and a half; then the red lifts and leaves its text on paper, as big as the phone allows, and it stays until the dealer has
// seen everyone read it (style.css times the turn from `--t`). Open paper says "turned over" and nothing about real or fake.
function Flip(g) {
  if (!g.flipped) {   // nobody had a chip to take: the dealer's own tap turns it
    return [CaptionList(g, { showChips: true }),
      isDealer() ? DealerNext(g, 'Flip the Closed Caption', 'flip') : null];   // the strip says who flips it
  }
  const c = g.captions.find((x) => x.faceDown);
  const more = g.players.some((p) => !p.gone && !p.sittingOut && p.chipsLeft > 0);
  const at = g.phaseAt + FLIP_TEXT_MS;
  return [h('section', Object.assign({ class: 'take' }, saying(g, at, `The Closed Caption: ${c ? c.text : ''}`)),
    h('p', { class: 'take-label' }, 'The Closed Caption'),
    h('div', { class: 'take-turn' },
      h('p', { class: 'take-cover', 'aria-hidden': 'true' }, 'Turning over'),
      h('p', Object.assign({ class: 'take-text' + sizeOf(c && c.text) }, later(at)), c ? c.text : '')),
    h('p', Object.assign({ class: 'take-note' }, later(g.phaseAt + FLIP_NOTE_MS)), 'It may be real. It may be a fake.')),
  isDealer() ? DealerNext(g, more ? 'Start the last bets' : 'Back to the captions', 'flipped')
    : waitLine(more ? `${dealerName()} starts the last bets.` : `${dealerName()} goes back to the captions.`)];
}
// A caption's size on a full screen, by its length
const sizeOf = (t) => { const n = cpLen(t || ''); return n > 80 ? ' long' : n > 45 ? ' mid' : ''; };

// ---- Betting closed: the whole board, once, before the answer ----
function Closed(g) {
  return [CaptionList(g, { showChips: true, dropLateAt: g.phaseAt }),   // the last chips were secret: they land here
    isDealer() ? DealerNext(g, 'Reveal the real caption', 'closed') : waitLine(`${dealerName()} reveals the real caption.`)];
}

// ---- The real caption: full screen, alone, under its cartoon ----
// Two seconds of "The real caption is", then the answer in black and gold. Nothing else in the game looks like this.
function voterNames(c) { const v = c.votes || []; return v.includes(S.you) ? ['You', ...v.filter((p) => p !== S.you).map(nameOf)] : v.map(nameOf); }
function Real(g) {
  const c = g.captions.find((x) => x.real); if (!c) return [Line('')];
  const who = voterNames(c); const at = g.phaseAt + REAL_TEXT_MS;
  const stolen = (c.chips || []).filter((ch) => ch.stolen && ch.fromId);
  const also = c.alsoBy || [];
  const by = also.length ? `${listNames([...(also.includes(S.you) ? ['You'] : []), ...also.filter((p) => p !== S.you).map(nameOf)])} wrote the same caption, word for word.` : null;
  return [h('p', { class: 'real-wait', 'aria-hidden': 'true' }, 'The real caption is'),
    h('section', Object.assign({ class: 'take real-show' }, later(at), saying(g, at, `The real caption: ${c.text}`)),
      h('p', { class: 'take-text' + sizeOf(c.text) }, c.text),
      c.faceDown ? h('p', { class: 'cc-tag' }, 'It was the Closed Caption') : null,
      h('p', { class: 'take-note' }, who.length ? `${listNames(who)} picked it.` : 'Nobody picked it.',
        stolen.length ? ` ${stolen[0].ownerId === S.you ? 'You' : nameOf(stolen[0].ownerId)} stole ${stolen[0].fromId === S.you ? 'your' : poss(nameOf(stolen[0].fromId))} chip, and its points.` : null),
      by ? h('p', { class: 'take-note' }, by) : null),
    isDealer() ? DealerNext(g, 'See who wrote what', 'real') : waitLine(`${dealerName()} shows who wrote what.`)];
}

// ---- The votes: who wrote what, most votes first ----
// The real caption sits in the list in its black and gold, so what is above it beat it.
function Votes(g) {
  const n = (c) => (c.votes || []).length;
  const rows = g.captions.map((c, i) => ({ c, i })).sort((a, b) => n(b.c) - n(a.c) || (b.c.real ? 1 : 0) - (a.c.real ? 1 : 0) || a.i - b.i).map((x) => x.c);
  const beat = rows.filter((c) => c.beat);   // only a tag here: one of the night's best is framed at the end
  const authors = beat.map((c) => (c.authorId === S.you ? 'you' : nameOf(c.authorId)));
  const uniq = authors.filter((a, i) => authors.indexOf(a) === i).sort((a, b) => (b === 'you') - (a === 'you'));
  const real = rows.find((c) => c.real); const crowd = beat.length > 3;   // a box round nearly every row marks nothing: with more than three, the headline says it
  const head = !beat.length ? 'No fake beat the real caption.'
    : beat.length > 2 ? `${['Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][beat.length - 3] || beat.length} fakes beat the real caption.`
      : beat.length > 1 ? `Fakes by ${listNames(uniq)} beat the real caption.` : `${uniq[0] === 'you' ? 'Your' : poss(uniq[0])} fake beat the real caption.`;
  const sub = !beat.length ? 'A fake needs more votes than the real one.'
    : `${real && !n(real) ? 'Nobody picked the real one.' : beat.length > 1 ? 'They got more votes.' : 'It got more votes.'} The night’s best come back at the end.`;
  const list = h('ul', { class: 'votes-list', 'aria-label': 'Who wrote what' }, rows.map((c) => {
    const voters = c.votes || [];
    return h('li', { class: (c.real ? 'real ' : '') + (c.beat && !crowd ? 'beat ' : '') + (voters.length ? '' : 'none') },
      h('span', { class: 'n num' }, h('b', null, n(c)), h('span', { class: 'sc' }, n(c) === 1 ? 'vote' : 'votes')),
      h('div', { class: 'body' },
        c.real || (c.beat && !crowd) || c.faceDown ? h('p', { class: 'tags' }, c.real ? h('span', { class: 'tag gold' }, 'The real caption') : null, c.beat && !crowd ? h('span', { class: 'tag beat' }, 'Beat the real one') : null, c.faceDown ? h('span', { class: 'tag cc' }, 'Closed Caption') : null) : null,
        h('p', { class: 'cap-text' }, c.text),
        h('p', { class: 'by' }, c.real ? null : h('b', null, c.authorId === S.you ? 'You wrote it' : `${nameOf(c.authorId)} wrote it`),
          voters.length ? h('span', { class: 'pb' }, 'Picked by') : null,
          // a dot for every chip they put on it: a vote is a person, the points are by the chip
          voters.map((pid) => h('span', { class: 'voter' }, (c.chips || []).filter((ch) => ch.placedBy === pid).map(() => Chip(pid)), h('span', { class: 'vn' }, pid === S.you ? 'You' : nameOf(pid)))))));
  }), h('li', { class: 'more-cue sc', 'aria-hidden': 'true' }));
  return [h('div', { class: 'step-head' }, h('p', { class: 'headline' }, head), h('p', { class: 'sub' }, sub)), list,
    isDealer() ? DealerNext(g, 'See the points', 'votes') : waitLine(`${dealerName()} shows the points.`)];
}

// ---- The points: who got the most this round, and why ----
function pointsWhy(g, pid) {
  const out = []; const mine = pid === S.you;
  for (const c of g.captions) {
    for (const p of c.points || []) if (p.pid === pid) {
      if (p.why === 'writer') out.push({ pts: p.pts, text: c.real ? 'wrote the same caption as the real one' : `for ${(c.chips || []).length === 1 ? '1 chip' : `${(c.chips || []).length} chips`} on ${mine ? 'your' : 'their'} fake` });
      if (p.why === 'revenge') out.push({ pts: p.pts, text: 'nobody else picked the real one' });
    }
    if (!c.real) continue;
    let own = 0; const val = (ch) => (ch.blind === false ? 1 : c.faceDown ? 5 : 2);
    for (const ch of c.chips || []) if (ch.ownerId === pid) { if (ch.stolen) out.push({ pts: val(ch), text: `with ${ch.fromId === S.you ? 'your' : poss(nameOf(ch.fromId))} stolen chip` }); else own += val(ch); }
    if (own) out.unshift({ pts: own, text: c.faceDown && (c.chips || []).some((ch) => ch.ownerId === pid && !ch.stolen && ch.blind !== false) ? 'picked the real one while it was hidden' : 'picked the real one' });
  }
  return out;
}
function Scores(g) {
  const rp = (p) => g.roundScores[p.id] || 0;
  const rows = seated(g).slice().sort((a, b) => rp(b) - rp(a) || b.score - a.score);
  const best = rows.length ? rp(rows[0]) : 0;
  const top = best > 0 ? rows.filter((p) => rp(p) === best) : [];
  const names = (ps) => { const n = ps.map((p) => (p.id === S.you ? 'You' : shownName(p))).sort((a, b) => (b === 'You') - (a === 'You')); return listNames(n); };
  const hero = h('div', { class: 'hero' + (top.length > 2 ? ' many' : '') },
    h('p', { class: 'hero-label' }, best > 0 ? 'Most points this round' : 'This round'),
    best > 0 ? h('p', { class: 'hero-name' }, names(top)) : h('p', { class: 'hero-name' }, 'Nobody scored'),
    best > 0 ? h('p', { class: 'hero-pts num' }, `+${best}`, top.length > 1 ? h('span', { class: 'each' }, ' each') : null) : null);
  const list = h('ul', { class: 'points-list', 'aria-label': 'Points' },
    h('li', { class: 'th sc', 'aria-hidden': 'true' }, h('span', null, ''), h('span', { class: 'r' }, 'Round'), h('span', { class: 'r' }, 'Total')),
    rows.map((p) => {
      const why = pointsWhy(g, p.id);
      return h('li', { class: (p.id === S.you ? 'you ' : '') + (best > 0 && rp(p) === best ? 'top' : '') },
        h('div', { class: 'who' }, h('p', { class: 'name' }, Chip(p.id), p.id === S.you ? 'You' : shownName(p)),
          why.length ? h('p', { class: 'why' }, why.map((w) => `+${w.pts} ${w.text}`).join(', ')) : null),
        h('span', { class: 'r num round' }, rp(p) > 0 ? `+${rp(p)}` : '0'),
        h('span', { class: 'r num' }, p.score));
    }), h('li', { class: 'more-cue sc', 'aria-hidden': 'true' }));
  const last = lastRound(g); const nd = nextDealerId(g);
  const high = Math.max(...rows.map((p) => p.score)); const lead = rows.filter((p) => p.score === high);
  const leads = last && high > 0 ? `That was the last round. ${names(lead)} ${lead.length > 1 || lead[0].id === S.you ? 'finish' : 'finishes'} on ${high}.` : high > 0 ? `${names(lead)} ${lead.length > 1 || lead[0].id === S.you ? 'lead' : 'leads'} the game with ${high}.` : '';
  const deals = !last && nd ? ` ${nd === S.you ? 'You deal' : `${nameOf(nd)} deals`} next.` : '';
  // The host may take someone whose phone has been off a while out of the game, so nothing waits for them again
  const off = isHost() && !last ? rows.filter((p) => p.off && p.id !== S.you) : [];
  const away = off.length ? h('p', { class: 'off-line' }, off.map((p) => (S.confirmRemove === p.id ? RemoveAsk(p)
    : h('span', null, `${poss(shownName(p))} phone is off. `, TextBtn('Remove', () => askRemove(p), { 'aria-label': `Remove ${shownName(p)}` }))))) : null;
  return [hero, list, h('p', { class: 'next-up' }, (leads + deals).trim()), away,
    isDealer() ? DealerNext(g, last ? 'See the results' : 'Next round', 'scores') : waitLine(`Waiting for ${dealerName()}.`)];
}
function Unknown() { return [Line('One moment.')]; }

// ---- Ending ----
// The ending's three screens: "The verdicts" (the winner, the standings folded into the verdict rows), the vote for the one
// that gets framed (two or three finalists; skipped with fewer), and the last screen. The server counts four steps
// (0 standings · 1 verdicts · 2 the vote · 3 final): step 1 renders as step 0 and the host's phone moves past it by itself, and
// once the vote closes at step 2 the phone shows the last screen and moves on by itself (`autoAdvance`, below). The kind, not
// the step, keys the screen's fade.
function endingKind(g) {
  const e = g.ending || {}; const step = g.step || 0;
  if (step <= 1) return 'verdicts';
  return step === 2 && e.voteOpen === true ? 'vote' : 'final';
}
function autoAdvance(g) {
  if (S.demo || !g || g.phase !== 'ending') return;
  const step = g.step || 0; const e = g.ending || {};
  const skip = step === 1 || (step === 2 && e.voteOpen === false);
  if (!skip) return;
  const key = `${g.code}:${g.gameNo || 0}:${step}`;
  if (S.autoKey === key) return;
  const mover = g.dealerAway && g.moverId === S.you;
  if (!(g.hostId === S.you || mover)) return;
  S.autoKey = key;
  send(mover ? { type: 'move_on', from: `ending:${step}` } : { type: 'next', from: `ending:${step}` });
}
// B28: four lines of plain text, house voice; only fakes are ever quoted
function nightText(g) {
  const e = g.ending || {};
  const d = new Date(now());
  const date = d.toLocaleString('en-US', { month: 'long', day: 'numeric' });
  const standings = (e.standings || []).map((s) => `${nameOf(s.pid)} ${s.score}`).join(' · ');
  const w = e.framed;
  const lines = [`Closed Caption · ${date}`, standings];
  if (w && w.caption) lines.push(`Framed tonight: “${w.caption}” — ${w.author || 'Someone'}`);
  lines.push(`${location.origin}/`);
  return lines.join('\n');
}
// B27: share.js renders the print with its caption and credit to a PNG and opens the share sheet (copy-link fallback)
async function shareFramedEntry(entry, opts, btn) {
  let r = null;
  try { r = await shareFramed(entry, opts); } catch (e) { r = null; }
  if ((r === 'copied' || r === 'downloaded') && btn) { btn.textContent = r === 'copied' ? 'Copied' : 'Saved'; setTimeout(() => { btn.textContent = 'Share'; }, 2000); }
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
  const finalists = e.finalists || []; const winner = e.framed || null;
  const kind = endingKind(g);
  const vote = kind === 'vote';   // R7: it closes by itself, so nobody has a button under it; no count shows while it is open
  const last = kind === 'final';
  // the picture is warm by the time the control is tapped (the share sheet needs the gesture)
  if (winner) { try { prewarmShare(winner); } catch (er) { /* a picture that will not warm still shares */ } }
  const screen = h('main', { class: 'screen ending ' + (last ? 'fixed' : vote ? 'fixed vote' : 'scrolls') });   // D11: the vote's body scrolls inside the screen if it must
  const title = kind === 'verdicts' ? 'The verdicts' : vote ? 'Which one gets framed?' : winner ? 'Framed tonight' : 'Closed Caption';
  const ask = LeaveCtl();   // Leave on the ending too (owner, Dec 26); Done below leaves without the question
  const asking = ask && ask.classList.contains('leave-confirm');
  screen.appendChild(h('header', { class: 'head' }, ask || h('span', { style: 'width:44px' }), h('span', { class: 'wordmark' }, asking ? '' : title), h('span', { style: 'width:44px' })));
  const body = h('div', { class: 'body' + (last ? ' centered' : '') });
  screen.appendChild(body);

  if (kind === 'verdicts') {
    // B33: the winner line, then one row per player — name with "30 points · fooled others 12 times" beneath, rating and delta on the right,
    // the verdict line under — winner first, then by finish. B32(b): the winner's best fake, quoted, under the winner line.
    const w = (e.winnerIds || []).map(nameOf);
    const winnerBlock = h('div', { class: 'winner' },
      h('p', { class: 'nm' }, w.length > 1 ? `${listNames(w)} share it.` : `${w[0] || ''} wins.`),
      h('p', { class: 'sub' }, g.round > 1 ? `${g.round} rounds.` : ''));
    // Level on points, one winner: say what settled it (the chips on their fakes), or the two equal totals below make no sense
    const winner1 = w.length === 1 && (e.standings || []).find((s) => s.pid === e.winnerIds[0]);
    if (winner1 && e.standings.some((s) => s.pid !== winner1.pid && s.score === winner1.score)) winnerBlock.appendChild(h('p', { class: 'sub' }, 'Tied on points. More chips on their fakes.'));
    const best = bestFake(e, (e.winnerIds || [])[0]);
    if (best && best.caption) winnerBlock.appendChild(h('p', { class: 'best' }, h('span', { class: 'caption' }, `“${best.caption}”`), h('span', { class: 'sc credit' }, `${w.length > 1 ? `${w[0]} · ` : ''}fooled ${numWord(best.fooled)}`)));
    body.appendChild(winnerBlock);
    const standings = e.standings || [];
    const order = standings.length ? standings.map((s) => s.pid) : (e.verdicts || []).map((v) => v.pid);
    const vOf = (pid) => (e.verdicts || []).find((v) => v.pid === pid);
    const sOf = (pid) => standings.find((s) => s.pid === pid);
    body.appendChild(h('ul', { class: 'verdicts' }, order.map((pid) => {
      const v = vOf(pid); const st = sOf(pid);
      const you = pid === S.you;   // D10: the reader's own row is marked, as on the scores
      const fooledN = st ? (typeof st.fooledPeople === 'number' ? st.fooledPeople : st.fooled) : 0;   // C32: people, not chips
      // F5: the per-player count is people summed over rounds, so it reads as events — "fooled others 9 times", never "9 fooled" at a four-seat table
      const beat = st && st.beat > 0 ? ` · beat the real one ${timesWord(st.beat)}` : '';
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
  } else if (vote) {
    // Everyone taps one favorite of the night's best three, never their own (owner, Dec 29). It closes into the last screen.
    const canVote = (id) => finalists.some((f) => f.authorId !== id);
    const pendingIds = g.players.filter((p) => !p.gone && p.connected !== false && p.voted === false && canVote(p.id)).map((p) => p.id);
    const meLeft = pendingIds.includes(S.you);
    const pending = pendingIds.filter((id) => id !== S.you).map(nameOf);
    const lead = `These are the night’s best ${finalists.length === 2 ? 'two' : 'three'}.`;
    body.appendChild(h('p', { class: 'vote-lead' }, `${lead} ${!canVote(S.you) ? 'They are all yours, so the others pick.' : finalists.length === 2 && finalists.some((f) => f.authorId === S.you) ? 'One is yours, so your vote can only go to the other.' : 'Tap your favorite, not your own.'}`));
    body.appendChild(h('ul', { class: 'vote-list' + (finalists.length >= 3 ? ' three' : ' two') }, finalists.map((f) => {
      const own = f.authorId === S.you;
      const src = imageUrl(f.image || `card_${f.cartoonId}.jpg`);
      return h('li', null, h('button', { class: own ? 'own' : null, 'aria-pressed': String(!!f.myVote), disabled: own, 'aria-label': `${own ? 'Your caption' : `Vote for ${poss(f.author || 'Someone')} caption`}: ${f.caption}`,
        onclick: () => once('vote', () => { finalists.forEach((x) => { x.myVote = false; }); f.myVote = true; send({ type: 'finale_vote', cartoonId: f.cartoonId, caption: f.caption }); render(); }) },
      h('span', { class: 'print poster' }, h('img', { src, alt: '' })),
      h('span', { class: 'caption' }, f.caption),
      h('span', { class: 'by' }, own ? 'yours' : f.myVote ? `${f.author || 'Someone'} · your vote` : (f.author || 'Someone'))));   // D8: the vote is marked in ink and words, never the accent
    })));
    body.appendChild(h('p', { class: 'line vote-line' }, h('span', null, pending.length ? `Waiting for ${listNames(meLeft ? ['you', ...pending] : pending)} to vote.` : meLeft ? 'Everyone else has voted. Tap your favorite.' : 'Waiting for the table to vote.'), e.voteEnds ? h('span', { class: 'clock num', 'data-clock': e.voteEnds }, '') : null));
  } else {
    // The last screen: the night's one framed caption, in its frame. C30: one Share, the picture with the night's four lines as its text
    const night = nightText(g);
    const w = (e.winnerIds || []).map(nameOf);
    const won = w.length > 1 ? `${listNames(w)} shared the win.` : `${w[0] || 'Someone'} won the game.`;
    if (winner) {
      const by = winner.cast > 0 ? `${winner.author || 'Someone'} · ${winner.votes} of ${winner.cast} ${winner.cast === 1 ? 'vote' : 'votes'}` : winner.author || 'Someone';
      const why = finalists.length < 2 ? 'The only fake anyone picked tonight.'
        : !winner.cast ? 'Nobody voted, so the tie-break picked this one.'
          : winner.tied ? 'The vote was tied. This one won the tie-break.' : null;
      body.appendChild(FramedCard(winner, null, null, { share: true, by, text: night }));
      if (why) body.appendChild(h('p', { class: 'note framed-why' }, why));
      body.appendChild(h('p', { class: 'note framed-why' }, won));
    } else {
      // C29(a): no fake beat the real one tonight, so nothing is framed: the winner's best fake closes the show, in a plain ink
      // line (never "Framed"), with its print, the caption, "Nick · fooled four" and the one Share
      const best = bestFake(e, (e.winnerIds || [])[0]);
      body.appendChild(h('p', { class: 'headline', style: 'text-align:center' }, won));
      body.appendChild(h('p', { class: 'note framed-why', style: 'margin-bottom:12px' }, 'Nobody picked a fake tonight, so nothing is framed.'));
      if (best && best.caption && best.cartoonId != null) {
        const entry = { cartoonId: best.cartoonId, image: best.image || `card_${best.cartoonId}.jpg`, caption: best.caption, author: w[0] || 'Someone', at: now(), fooled: best.fooled,
          table: seated(g).filter((p) => p.id !== (e.winnerIds || [])[0]).map(shownName) };
        try { prewarmShare(entry); } catch (er) { /* shares anyway */ }
        body.appendChild(FramedCard(entry, null, null, { share: true, kind: 'best', by: `${entry.author} · fooled ${numWord(best.fooled || 0)}`, text: night }));
      } else {
        const sb = TextBtn('Share', () => once('share:night', () => shareNightText(night, sb)));
        body.appendChild(h('p', { class: 'by with-share lone', style: 'text-align:center' }, sb));
      }
    }
  }

  const foot = h('div', { class: 'foot' });
  if (!last) {
    // The vote closes by itself (everyone has voted, or the clock), so nobody has a button under it
    if (vote) { /* nothing to tap but a caption */ }
    else if (hostMe) foot.appendChild(StepBtn(g, 'Next', next));
    else if (g.dealerAway && g.moverId === S.you) {
      // REVIEW4_ENG S1: the host's phone has been off DEALER_AWAY_MS in the ending; this phone may move the table on
      foot.appendChild(Secondary(`Move on without ${nameOf(g.hostId)}`, () => once('move_on', () => send({ type: 'move_on', from: stepOf(g) })), {}));
    } else foot.appendChild(Line(`Waiting for ${nameOf(g.hostId)}.`));   // M2: the vote line already says what the table waits on
  } else {
    if (hostMe) foot.appendChild(Primary('Play again', () => once('play_again', () => send({ type: 'play_again' }))));
    else foot.appendChild(Line(`Waiting for ${nameOf(g.hostId)} to play again.`));   // B35(a)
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
const fooledTimes = (n) => (n === 0 ? 'fooled nobody' : `fooled others ${timesWord(n)}`);   // F5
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
// What this phone was writing belongs to one cartoon. A skip deals another in the same round and phase, and the old draft, the
// sent line and the spelling question go with the old one.
function dropOldDraft(g) {
  const key = g.phase === 'write' && g.cartoon ? `${g.code}:${g.gameNo || 0}:${g.round}:${g.cartoon.id}` : null;
  if (key === S.writeKey) return;
  S.writeKey = key; S.typo = null; S.captionCid = null;
  if (key) { S.draft = ''; S.sentDraft = null; }
}
// A half-written caption outlives the page: phones drop one that is out of sight, and a pull can reload it. (This tab only.)
const draftNow = () => { const g = S.view; return g && g.phase === 'write' && g.cartoon ? { code: g.code, cartoonId: g.cartoon.id, draft: S.draft, sentDraft: S.sentDraft, captionCid: S.captionCid } : null; };
function keepDraft() { if (!S.demo) try { sessionStorage.setItem('cc.draft', JSON.stringify(draftNow())); } catch (e) { /* kept in memory only */ } }
// Another player's move can arrive while this phone's own is still on its way: what was just sent stays sent on the screen
function stillSending(g) {
  const p = g.players.find((x) => x.id === S.you);
  for (const m of net.unanswered()) {
    if (m.type === 'caption' && g.phase === 'write' && g.cartoon && m.cartoonId === g.cartoon.id) { if (p) p.wrote = true; }
    else if (m.type === 'bet' && m.at === betStep(g) && g.myBet && !g.myBet.placed) g.myBet = { placed: true, chips: m.chips || [] };
  }
}
// The chips on this phone's captions and the ones the server holds are the same, or it hears again (it may have restarted)
function pickAgain(g) {
  if (S.stagedKey !== `${g.code}:${g.round}:${g.phase}` || !g.myBet || g.myBet.placed || net.unanswered().some((m) => m.type === 'pick')) return;
  if (S.staged.join() !== (g.myBet.picks || []).join()) send({ type: 'pick', chips: S.staged.slice(), at: betStep(g) });
}
// Did it land after all? The table's own state says so
function landed(g, m) {
  const p = g && g.players.find((x) => x.id === S.you);
  if (!p) return true;
  if (m.type === 'caption') return g.phase === 'write' && g.cartoon && g.cartoon.id === m.cartoonId ? !!p.wrote : true;   // the writing is over: the next screen says if it ended without theirs
  if (m.at === betStep(g)) return !!(g.myBet && g.myBet.placed);
  if (!(g.captions || []).length || !String(m.at).startsWith(`${g.round}:`)) return true;   // that round's board is gone: nothing here says either way
  return g.captions.some((c) => (c.chips || []).some((ch) => ch.placedBy === S.you && ch.blind === String(m.at).endsWith(':bets')));
}
// The Gallery is open while nothing is being played: in the lobby and at the end. When a game starts it is over.
const inGallery = () => S.route === 'gallery' && !!S.view && (S.view.phase === 'lobby' || S.view.phase === 'ending');
function wire() {
  net.on('state', (m) => {
    S.you = m.you; S.view = m.game; S.busy = false;
    // A refusal clears with the next state; the "didn't go through" notice (S10) keeps its four seconds
    if (!(S.errorSticky && S.errorAt && now() - S.errorAt < 4000)) { S.error = null; S.errorAt = null; S.errorSticky = false; }
    S.serverView = JSON.stringify(m.game);
    stillSending(m.game);
    pickAgain(m.game);
    if (S.netDown) { S.netDown = 0; clearTimeout(S.netTimer); }
    dropOldDraft(m.game);
    if (S.returning) {
      // An automatic return gets a short beat on the home screen ("Back to room WXYZ." with Leave) before the table
      takeCarried(m.game);
      const left = 1500 - (Date.now() - S.returningSince);
      if (left > 0) {
        clearTimeout(S.returnTimer);
        S.returnTimer = setTimeout(() => { if (!S.returning) return; S.returning = null; if (inGallery()) render(); else go('game'); }, left);
        if (S.route !== 'howto') render();
        return;
      }
      S.returning = null;
    }
    // C24 / D9: a phone in the Gallery stays there until the game starts; a phone in the How to play stays in the demo while the room is in the
    // lobby (the demo re-reads nothing), and is brought to the game through go() the moment the phase moves on, so the
    // demo's timers stop. render() is never called under the demo.
    if (S.route === 'howto') {
      if (m.game.phase === 'lobby') { autoAdvance(m.game); return; }
      go('game'); autoAdvance(m.game); return;
    }
    if (!inGallery()) S.route = 'game';
    autoAdvance(m.game);
    render();
  });
  net.on('error', (m) => {
    if (m.refused) { notSeated(m); return; }
    S.busy = false; S.error = m.message || 'That didn’t take. Try again.'; S.errorAt = now(); S.errorSticky = false;
    if (S.view && S.serverView) S.view = JSON.parse(S.serverView);   // undo any optimistic tap the server refused
    render();
  });
  // The server will not seat this phone (net.js has let go of the seat and the address). Off a table, or back from a link: Join,
  // with the reason. A quiet return to the last room from the home screen stays home. A first try stays on its form.
  function notSeated(m) {
    const quiet = !!S.returning && !S.returnLink, was = !!S.view || !!S.returning;
    const why = m.held && m.reason === 'no_room' ? `Room ${m.room} has closed.` : m.message || 'That didn’t take. Try again.';
    S.busy = false;
    if (was) offTable();
    if (m.held && m.reason !== 'no_room') S.codeDraft = m.room;   // the table is still there (full): the code stays in the box
    if (m.reason === 'no_room') S.codeTyped = true;   // the greeted table is gone: the code field comes back
    S.error = quiet ? null : why; S.errorAt = now();
    if (was && !quiet) go('join'); else render();
  }
  // Mid-caption the page reloaded itself for an update, or another tab had the seat: what was typed comes back, if its cartoon is still up
  function takeCarried(g) {
    const c = S.carry; S.carry = null;
    if (!c || g.phase !== 'write' || c.code !== g.code || !g.cartoon || c.cartoonId !== g.cartoon.id) return;
    S.draft = c.draft || ''; S.sentDraft = c.sentDraft || null; S.captionCid = c.captionCid || null;
    if (S.sentDraft && !me().wrote && !S.captionCid) S.sentDraft = null;
  }
  net.on('replaced', () => { S.carry = draftNow(); offTable(); S.error = null; go('elsewhere'); });
  net.on('reload', (carry) => { carry.app = draftNow(); });
  net.on('ack', (m) => { if (m && m.text && S.captionCid && m.cid === S.captionCid) { S.sentDraft = m.text; if (S.route === 'game') render(); } });
  net.on('kicked', () => { offTable(); S.error = 'The host removed you from the table.'; go('join'); });   // go(): a demo under it stops (D9)
  // The answer to this phone's last send and no other: a question about a skipped cartoon's caption is dropped
  net.on('caption_check', (m) => { if (m.cid && m.cid !== S.captionCid) return; S.typo = m; render(); });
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
    if (!m || !m.msg || !['caption', 'bet'].includes(m.msg.type) || landed(S.view, m.msg)) return;
    S.error = m.msg.type !== 'caption' && m.msg.at !== betStep(S.view) ? 'Your bet didn’t go through.' : 'That didn’t go through. Try again.'; S.errorAt = now(); S.errorSticky = true;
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
      if (params.get('invite')) S.inviteBy = params.get('invite');   // the share sheet (text) or the copy (hand) refused
      if (params.get('remove')) S.confirmRemove = params.get('remove');   // the host's Remove, asked once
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
  const carry = net.carried;                                  // this page reloaded itself for an update
  S.carry = (carry && carry.app) || net.inTab('cc.draft', null);   // or the phone dropped the page while its player was elsewhere
  const going = (carry && carry.want) || null;                 // where it was going: back to a seat, or a first hello
  const code = (going && going.code) || urlCode;
  const back = code ? (seatFor(code) ? code : null) : going ? null : (seatFor(room) ? room : null);
  if (back && net.getName()) {
    S.returning = back; S.returningSince = carry ? 0 : Date.now(); S.returnLink = !!code;
    net.hello({ name: net.getName(), code: back, create: false });
  } else if (going) {
    S.route = going.create ? 'host' : 'join'; S.codeDraft = going.code; S.nameDraft = going.name; S.busy = true;
    net.hello(going);
  } else if (urlCode) { S.route = 'join'; S.codeDraft = urlCode; }
  firstRoute = S.route;
  render();
  nav = startNav({ depth: navDepth, back: navBack });
  window.addEventListener('hashchange', () => {
    const r = location.hash.replace(/^#\/?/, '');
    if (['join', 'host', 'gallery', 'howto'].includes(r)) go(r); else if (r === '') go(S.view ? 'game' : 'home');
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.route === 'game') render(); });
}
boot();
