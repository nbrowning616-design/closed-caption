// howto.js — How to play: a self-playing demo made of the real screens (renderPlay) and scripted Views.
// A table of four: Nick (host, dealer), Sam, Dana and you. Ten beats, one idea per screen. Tap the right of the screen
// to go on, the left to go back; the betting beat waits for your taps on a caption.
//
//   startHowto(wrap, api, opts)   api: { h, renderPlay, go }; opts.returnTo: 'home' (default) | 'game' (C24: opened from the
//                                 lobby — the end card reads "Back to the table" and every way out goes to the room).
//   stopHowto()                   stops the timers; safe to call twice. The demo also stops itself when the route moves on
//                                 or its screen leaves the page (Defect 9), so a `state` message cannot leave it ticking.
import { S, fitPlay } from './app.js';
import { zoomOpen } from './zoom.js';

const CARTOON = { id: 878, image: 'card_878.jpg', video: null, living: null, title: 'Played Off' };
const P = [
  { id: 'p_nick', name: 'Nick', color: 0 }, { id: 'p_sam', name: 'Sam', color: 1 },
  { id: 'p_dana', name: 'Dana', color: 2 }, { id: 'p_you', name: 'You', color: 3 },
];
const YOU = 'p_you';
const players = (o = {}) => P.map((p) => Object.assign({ score: 0, connected: true, away: false, wrote: false, placed: false, chipsLeft: 2, skip: false, fooled: 0 }, p, o[p.id] || {}));
const cap = (key, letter, text, o = {}) => Object.assign({ key, letter, text, mine: false, faceDown: false, authorId: null, real: null, chips: [], votes: [], beat: false, revealed: false, points: [] }, o);
const chip = (id, ownerId, o = {}) => Object.assign({ id, ownerId, placedBy: ownerId, blind: true, stolen: false, fromId: null }, o);

// The round, by stage: 0 read · 1 dropped · 2 stolen · 3 the Closed Caption turned, and the last chips · 4 the real one ·
// 5 the votes. Your caption B is yours from the first list on.
// Blind bets: Dana on B (yours); you both on C (the real one); Sam on B; Nick on the Closed Caption (Sam's fake).
// Nick steals Dana's chip off B. Late: Nick goes on B too, so B has three people to the real one's one, and beats it.
function captions(stage) {
  const l = [
    cap('k2', null, null, { faceDown: true }),
    cap('k1', 'A', 'He said the proof would be short.'),
    cap('k3', 'B', 'The trophy is for the equation. The cane is for the lecture.', { mine: true }),
    cap('k4', 'C', 'Please hold your applause until the second board.'),
  ];
  const [cc, , b, c] = l;
  if (stage >= 1) {
    b.chips = [chip('c1', 'p_dana'), chip('c2', 'p_sam')];
    c.chips = [chip('c3', YOU), chip('c4', YOU)];
    cc.chips = [chip('c5', 'p_nick')];
  }
  if (stage >= 2) b.chips[0] = chip('c1', 'p_nick', { stolen: true, fromId: 'p_dana', placedBy: 'p_dana' });
  if (stage >= 3) cc.text = 'Nobody told him the Nobel was a banquet.';
  if (stage >= 4) b.chips.push(chip('c6', 'p_nick', { blind: false }));   // secret until the betting closed
  if (stage >= 4) Object.assign(c, { authorId: 'real', revealed: true, real: true, votes: [YOU], points: [{ pid: YOU, pts: 4, why: 'blind' }] });
  if (stage >= 5) {
    Object.assign(l[1], { authorId: 'p_dana', revealed: true, real: false });
    Object.assign(cc, { authorId: 'p_sam', revealed: true, real: false, votes: ['p_nick'], points: [{ pid: 'p_sam', pts: 2, why: 'writer' }] });
    Object.assign(b, { authorId: YOU, revealed: true, real: false, beat: true, votes: ['p_nick', 'p_sam', 'p_dana'], points: [{ pid: YOU, pts: 6, why: 'writer' }] });
  }
  return l;
}

function view(o) {
  const t = Date.now();
  return Object.assign({
    code: 'DEMO', phase: 'write', step: 0, phaseAt: t, round: 1, lap: 1, laps: 1,
    settings: { timer: 120, length: 'once', deck: 'standard' },
    hostId: 'p_nick', dealerId: 'p_nick', nextDealerId: 'p_sam', lastRound: false, players: players(), cartoon: CARTOON,
    timerEnd: null, clockEnd: null, moreTimeUsed: false, skipVotes: 0, skipNeeded: 2,
    captions: [], myBet: { placed: false, chips: [] }, stolen: null, flipped: false,
    roundScores: {}, dealerAway: false, ending: null, message: null,
  }, o);
}

// Each step: ms (auto-advance), idea (a line, or a function of the staged chips), v (the View), and optionally draft /
// staged / live / tappable. Clocks are durations (`timer`, `clock`, ms) and start when the step mounts, so the lesson never
// shows a clock that has already run out (REVIEW3_DESIGN M3).
// Ten beats: the deal and the write · the Closed Caption and the reading · the blind bets (waits for your taps) · the steal ·
// the Closed Caption turned over · the last bets · the real caption · who wrote what · the points · the end.
function steps() {
  const done = { p_nick: { score: 0 }, p_sam: { score: 2 }, p_dana: { score: 0 }, p_you: { score: 10 } };
  const bet = (staged) => staged.length >= 2
    ? 'Tap Place. Bets stay secret until the betting closes.'
    : staged.length === 1 ? 'Add another, or tap Place and keep one for later. Two on one caption is a Double Down.'
      : 'Two chips. Bet one or both on the caption you think is real, not your own.';
  return [
    { ms: 9000, live: true, draft: 'The trophy is for the equation. The cane is for the lecture.',
      idea: 'Everyone sees the same cartoon and writes a fake. The real one gets mixed in.',
      timer: 120000, v: view({ players: players({ p_sam: { wrote: true } }) }) },
    { ms: 10000, idea: 'One is hidden, in red: the Closed Caption. It’s usually a fake. Nick, the dealer, reads the rest aloud.',
      v: view({ phase: 'read', captions: captions(0) }) },
    // The betting waits for you: one tap stages a chip, a second on the same caption is the Double Down.
    { ms: 24000, tappable: true, staged: [], idea: bet,
      clock: 40000, v: view({ phase: 'bets', captions: captions(0) }) },
    { ms: 11000, fresh: true, idea: 'Say you put both on C. The dealer, Nick, now steals one chip: Dana’s.',
      v: view({ phase: 'stolen', captions: captions(2), myBet: { placed: true, chips: ['k4', 'k4'] }, stolen: { chipId: 'c1', fromId: 'p_dana', captionKey: 'k3' }, players: players({ p_you: { placed: true, chipsLeft: 0 }, p_nick: { placed: true, chipsLeft: 1 }, p_dana: { placed: true, chipsLeft: 1 }, p_sam: { placed: true, chipsLeft: 1 } }) }) },
    { ms: 11000, fresh: true, idea: 'The Closed Caption turns from red to green. It could still be real or fake.',
      v: view({ phase: 'flip', flipped: true, captions: captions(2).map((c) => (c.faceDown ? Object.assign(c, { text: 'Nobody told him the Nobel was a banquet.' }) : c)), players: players({ p_you: { chipsLeft: 0 }, p_nick: { chipsLeft: 1 } }) }) },
    { ms: 11000, idea: 'Kept a chip? Bet it now. It stays hidden until everyone is done, and pays 1 point.',
      clock: 20000, v: view({ phase: 'late', flipped: true, captions: captions(3), myBet: { placed: true, chips: [] }, players: players({ p_you: { chipsLeft: 0, placed: true }, p_nick: { chipsLeft: 1, placed: true }, p_dana: { chipsLeft: 1 }, p_sam: { chipsLeft: 1 } }) }) },
    { ms: 11000, fresh: true, idea: 'Then the real caption, in black and gold. An early chip on it pays 2, or 5 if it was the hidden one. A late chip pays 1.',
      v: view({ phase: 'real', flipped: true, captions: captions(4) }) },
    { ms: 13000, idea: 'A vote is a person, not a chip: your two chips on C are one vote.',
      v: view({ phase: 'votes', flipped: true, captions: captions(5) }) },
    { ms: 11000, idea: 'Two points for every chip on your fake. The dealer gets 4 if nobody else picks the real one.',
      v: view({ phase: 'scores', flipped: true, captions: captions(5), roundScores: { p_nick: 0, p_sam: 2, p_dana: 0, p_you: 10 }, players: players(done) }) },
  ];
}

let timer = null;
let running = false;

export function startHowto(wrap, api, opts = {}) {
  stopHowto();
  running = true;
  S.demo = true;
  const list = steps();
  let i = 0;
  const { h, renderPlay, go } = api;
  const returnTo = opts.returnTo === 'game' ? 'game' : 'home';
  let mounted = false;
  // Defect 9: a route set under the demo (a `state` message, a hash change) ends it — no timer fires under the game
  const alive = () => running && S.route === 'howto' && (!mounted || wrap.isConnected);
  // The lesson waits while its cartoon is enlarged: a step that moved on underneath would be missed
  const auto = (ms) => { timer = setTimeout(() => (zoomOpen() ? auto(1500) : step(1)), ms); };
  const step = (d) => { if (!alive()) { stopHowto(); return; } i += d; show(); };

  const show = (keepStaged) => {
    if (!alive()) { stopHowto(); return; }
    clearTimeout(timer);
    const old = wrap.querySelector('.print[data-cartoon]');
    wrap.replaceChildren();
    S.demoTap = null;
    if (i >= list.length) {
      S.demo = false;
      wrap.className = 'screen home howto'; delete wrap.dataset.phase; delete wrap.dataset.fit; wrap.style.cssText = '';
      // C24(b): from a room the way out is the table, not a new game
      wrap.append(
        h('div', null, h('p', { class: 'headline', style: 'font-size:34px' }, 'That’s it.'),
          h('p', { class: 'note', style: 'margin-top:12px;font-size:16px' }, 'Three to eight phones. Most points wins. At the end, the three best fakes come back. The table votes, and one gets framed.')),
        h('div', { class: 'stack' },
          returnTo === 'game'
            ? h('button', { class: 'btn btn-primary', onclick: () => go('game') }, 'Back to the table')
            : h('button', { class: 'btn btn-primary', onclick: () => go('host') }, 'Host a game'),
          returnTo === 'game' ? null : h('button', { class: 'btn-text', onclick: () => go('home') }, 'Back')));
      return;
    }
    const st = list[i];
    // The step's clocks start now, at the moment it mounts (M3); a re-render of the same step (a tap) keeps them running
    if (!keepStaged) { if (st.timer) st.v.timerEnd = Date.now() + st.timer; if (st.clock) st.v.clockEnd = Date.now() + st.clock; if (st.fresh) st.v.phaseAt = Date.now(); }
    S.draft = st.draft || '';
    S.stagedKey = `${st.v.code}:${st.v.round}:${st.v.phase}`;
    if (!keepStaged) S.staged = (st.staged || []).slice();
    const play = renderPlay(st.v, YOU, old, { live: !!st.live });
    const strip = play.querySelector('.strip'); strip.querySelector(':scope > :first-child').textContent = 'How to play';
    wrap.className = play.className + ' howto' + (st.tappable ? ' tappable' : '');   // a takeover, a list, a table: the lesson looks like the real step
    wrap.style.cssText = play.style.cssText;
    if (play.dataset.fit != null) wrap.dataset.fit = '0'; else delete wrap.dataset.fit;
    wrap.dataset.phase = st.v.phase;   // fitPlay reads the phase (the Read steps keep the print under 700 px, M2)
    wrap.append(strip, h('p', { class: 'howto-idea' }, typeof st.idea === 'function' ? st.idea(S.staged || []) : st.idea), play.querySelector('.figure'), play.querySelector('.action'),
      h('div', { class: 'howto-foot' },
        h('button', { class: 'btn-text', onclick: (e) => { e.stopPropagation(); if (i > 0) step(-1); }, disabled: i === 0, 'aria-label': 'Back a step' }, '‹ Back'),
        h('div', { class: 'dots', 'aria-label': `Step ${i + 1} of ${list.length}` }, list.map((_, k) => h('i', { class: k <= i ? 'on' : '' }))),
        h('button', { class: 'btn-text', onclick: (e) => { e.stopPropagation(); step(1); } }, i === list.length - 1 ? 'Done' : 'Next ›')));
    const prints = wrap.querySelectorAll('.print');
    prints.forEach((p) => { if (p !== prints[0]) p.remove(); });
    // The same measured decisions as the real screens: no void where a stamp-sized print was dropped (C4), the cue under a list
    fitPlay(wrap);
    if (st.tappable) {
      // The bet list is live: a tap stages a chip and re-renders this step (the lesson line follows the staged chips);
      // after one chip the step waits for the second, after two it moves on by itself a beat later (≥ 10 s in all, D9).
      S.demoTap = () => {
        if (!alive() || list[i] !== st) return;
        show(true);
        clearTimeout(timer);
        auto(S.staged.length >= 2 ? 5000 : 12000);
      };
    }
    auto(st.ms);
  };
  wrap.addEventListener('click', (e) => {
    if (!alive() || i >= list.length) return;
    if (list[i].tappable && e.target.closest('.action .btn-primary')) { step(1); return; }   // Place, in the lesson's betting: on to the next step
    if (e.target.closest('.print, .zoom, .howto-foot, button, .cap-tap')) return;
    // Left third: back a step. The rest: on.
    if (e.clientX < wrap.getBoundingClientRect().width / 3) { if (i > 0) step(-1); return; }
    step(1);
  });
  show();
  // The first paint happens before the wrap is in the page; from the next frame on, a detached wrap means the demo is over
  requestAnimationFrame(() => { mounted = true; });
}

export function stopHowto() {
  running = false;
  clearTimeout(timer);
  S.demoTap = null;
  if (S.demo && !new URLSearchParams(location.search).has('fixture')) S.demo = false;
}
