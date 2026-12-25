// howto.js — How to play: a self-playing demo made of the real screens (renderPlay) and scripted Views.
// A table of four: Nick (host, dealer), Sam, Dana and you. One idea per screen. Tap the right of the screen to go on,
// the left to go back; the betting steps wait for your tap on a caption.
import { S, fitPlay } from './app.js';

const CARTOON = { id: 878, image: 'card_878.jpg', video: null, living: null, title: 'Played Off' };
const P = [
  { id: 'p_nick', name: 'Nick', color: 0 }, { id: 'p_sam', name: 'Sam', color: 1 },
  { id: 'p_dana', name: 'Dana', color: 2 }, { id: 'p_you', name: 'You', color: 3 },
];
const YOU = 'p_you';
const players = (o = {}) => P.map((p) => Object.assign({ score: 0, connected: true, away: false, wrote: false, placed: false, chipsLeft: 2, skip: false, fooled: 0 }, p, o[p.id] || {}));
const cap = (key, letter, text, o = {}) => Object.assign({ key, letter, text, mine: false, faceDown: false, authorId: null, real: null, chips: [], bravos: 0, bravoMine: false, framed: false, revealed: false, points: [] }, o);
const chip = (id, ownerId, o = {}) => Object.assign({ id, ownerId, blind: true, stolen: false, fromId: null }, o);

// The round, by stage: 0 read · 1 dropped · 2 stolen · 3 flipped + late chip · 4 A revealed · 5 the Closed Caption revealed
// · 6 B (yours) revealed · 7 the real one. Your caption B is yours from the first list on (C4: "You wrote it.", never "Someone").
// Blind bets: Sam on A; you both on C (Double Down); Dana on C; Nick on the Closed Caption (Sam's fake).
// Nick steals Dana's chip off C (the real one: it pays Nick, nothing back to Dana). Sam's last chip goes late on A.
function captions(stage) {
  const l = [
    cap('k1', 'A', 'He said the proof would be short.'),
    cap('k2', null, null, { faceDown: true }),
    cap('k3', 'B', 'The trophy is for the equation. The cane is for the lecture.', { mine: true, authorId: YOU }),
    cap('k4', 'C', 'Bear with me. The proof is only forty minutes.'),
  ];
  if (stage >= 1) {
    l[0].chips = [chip('c1', 'p_sam')];
    l[3].chips = [chip('c2', YOU), chip('c3', YOU), chip('c4', 'p_dana')];
    l[1].chips = [chip('c5', 'p_nick')];
  }
  if (stage >= 2) l[3].chips[2] = chip('c4', 'p_nick', { stolen: true, fromId: 'p_dana' });
  if (stage >= 3) { l[1].text = 'Nobody told him the Nobel was a banquet.'; l[0].chips.push(chip('c6', 'p_sam', { blind: false })); }
  if (stage >= 4) Object.assign(l[0], { authorId: 'p_dana', revealed: true, real: false, points: [{ pid: 'p_dana', pts: 4, why: 'writer' }] });
  if (stage >= 5) Object.assign(l[1], { authorId: 'p_sam', revealed: true, real: false, framed: true, bravos: 3, bravoMine: true, points: [{ pid: 'p_sam', pts: 2, why: 'writer' }] });
  if (stage >= 6) Object.assign(l[2], { revealed: true, real: false, points: [] });
  if (stage >= 7) Object.assign(l[3], { authorId: 'real', revealed: true, real: true, points: [{ pid: YOU, pts: 4, why: 'blind' }, { pid: 'p_nick', pts: 2, why: 'blind' }] });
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

// Each step: ms (auto-advance), idea, v (the View), and optionally draft / staged / live / tappable.
// Clocks are durations (`timer`, `clock`, ms) and start when the step mounts, so the lesson never shows a clock that has
// already run out (REVIEW3_DESIGN M3).
function steps() {
  const done = { p_nick: { score: 2 }, p_sam: { score: 2 }, p_dana: { score: 4 }, p_you: { score: 4 } };
  return [
    { ms: 7000, live: true, idea: 'Everyone sees the same cartoon. Its real caption is hidden.',
      timer: 120000, v: view() },
    { ms: 8000, draft: 'The trophy is for the equation. The cane is for the lecture.', idea: 'Everyone writes a fake. Make it sound like the real one.',
      timer: 64000, v: view({ players: players({ p_sam: { wrote: true } }) }) },
    { ms: 9000, idea: 'One is face-down: the Closed Caption. Usually a fake, sometimes the real one.',
      v: view({ phase: 'read', captions: captions(0) }) },
    { ms: 6000, idea: 'Nick, the dealer, reads them aloud. Then he opens the betting.',
      v: view({ phase: 'read', captions: captions(0) }) },
    // The betting waits for you.
    { ms: 20000, tappable: true, staged: [], idea: 'Two chips. Tap the caption you think is real.',
      clock: 40000, v: view({ phase: 'bets', captions: captions(0) }) },
    { ms: 11000, staged: ['k4', 'k4'], idea: 'Both on one caption: a Double Down. On the Closed Caption: a Blind Double Down.',
      clock: 30000, v: view({ phase: 'bets', captions: captions(0) }) },
    { ms: 10000, idea: 'Place when ready. Bets stay secret until the clock ends.',
      clock: 25000, v: view({ phase: 'bets', captions: captions(0), myBet: { placed: true, chips: ['k4', 'k4'] }, players: players({ p_you: { placed: true, chipsLeft: 0 }, p_nick: { placed: true }, p_sam: { placed: true } }) }) },
    { ms: 9000, idea: 'Then every chip drops at once.',
      v: view({ phase: 'drop', captions: captions(1), myBet: { placed: true, chips: ['k4', 'k4'] } }) },
    { ms: 9000, idea: 'The dealer must take one chip from someone else. It is his now.',
      v: view({ phase: 'steal', captions: captions(1), myBet: { placed: true, chips: ['k4', 'k4'] } }) },
    { ms: 9000, idea: 'Nick takes Dana’s chip off C. Off a fake, Dana would get one back.',
      v: view({ phase: 'stolen', captions: captions(2), stolen: { chipId: 'c4', fromId: 'p_dana', captionKey: 'k4' } }) },
    { ms: 10000, idea: 'The Closed Caption is turned over.',
      v: view({ phase: 'flip', flipped: true, captions: captions(3) }) },
    { ms: 10000, idea: 'Sam has a chip left. He can place it now, for less, or pass.',
      clock: 20000, v: view({ phase: 'late', flipped: true, captions: captions(3), myBet: { placed: true, chips: [] }, players: players({ p_you: { chipsLeft: 0, placed: true }, p_nick: { chipsLeft: 1, placed: true }, p_dana: { chipsLeft: 1, placed: true }, p_sam: { chipsLeft: 1 } }) }) },
    { ms: 10000, idea: 'The reveal. A fake pays its writer +2 for every chip that fell for it.',
      v: view({ phase: 'reveal', step: 0, flipped: true, captions: captions(4) }) },
    { ms: 10000, idea: 'Bravo! a fake you admire. Most agree? Framed: it beat the real one.',
      v: view({ phase: 'reveal', step: 1, flipped: true, captions: captions(5) }) },
    { ms: 7000, idea: 'Your fake. Nobody fell for it. That happens.',
      v: view({ phase: 'reveal', step: 2, flipped: true, captions: captions(6) }) },
    { ms: 11000, idea: 'The real caption comes last. Chips on it: +2 blind, +5 face-down, +1 late.',
      v: view({ phase: 'reveal', step: 3, flipped: true, captions: captions(7) }) },
    { ms: 10000, idea: 'Scores, then the deal passes left. Nobody finds it? The dealer takes four.',
      v: view({ phase: 'scores', flipped: true, captions: captions(7), roundScores: { p_nick: 2, p_sam: 2, p_dana: 4, p_you: 4 }, players: players(done) }) },
  ];
}

let timer = null;
let running = false;

export function startHowto(wrap, api) {
  stopHowto();
  running = true;
  S.demo = true;
  const list = steps();
  let i = 0;
  const { h, renderPlay, go } = api;

  const show = (keepStaged) => {
    if (!running) return;
    clearTimeout(timer);
    const old = wrap.querySelector('.print[data-cartoon]');
    wrap.replaceChildren();
    S.demoTap = null;
    if (i >= list.length) {
      S.demo = false;
      wrap.className = 'screen home howto'; delete wrap.dataset.phase;
      wrap.append(
        h('div', null, h('p', { class: 'headline', style: 'font-size:34px' }, 'That’s it.'),
          h('p', { class: 'note', style: 'margin-top:12px;font-size:16px' }, 'Three to eight phones. The deal passes left after each round. Most points wins.')),
        h('div', { class: 'stack' }, h('button', { class: 'btn btn-primary', onclick: () => go('host') }, 'Host a game'),
          h('button', { class: 'btn-text', onclick: () => go('home') }, 'Back')));
      return;
    }
    const st = list[i];
    // The step's clocks start now, at the moment it mounts (M3); a re-render of the same step (a tap) keeps them running
    if (!keepStaged) { if (st.timer) st.v.timerEnd = Date.now() + st.timer; if (st.clock) st.v.clockEnd = Date.now() + st.clock; }
    S.draft = st.draft || '';
    S.stagedKey = `${st.v.code}:${st.v.round}:${st.v.phase}`;
    if (!keepStaged) S.staged = (st.staged || []).slice();
    const play = renderPlay(st.v, YOU, old, { live: !!st.live });
    const strip = play.querySelector('.strip'); strip.querySelector(':scope > :first-child').textContent = 'How to play';
    wrap.className = 'screen play howto' + (st.tappable ? ' tappable' : '');
    wrap.dataset.phase = st.v.phase;   // fitPlay reads the phase (the Read steps keep the print under 700 px, M2)
    wrap.append(strip, h('p', { class: 'howto-idea' }, st.idea), play.querySelector('.figure'), play.querySelector('.action'),
      h('div', { class: 'howto-foot' },
        h('button', { class: 'btn-text', onclick: (e) => { e.stopPropagation(); if (i > 0) { i -= 1; show(); } }, disabled: i === 0, 'aria-label': 'Back a step' }, '‹ Back'),
        h('div', { class: 'dots', 'aria-label': `Step ${i + 1} of ${list.length}` }, list.map((_, k) => h('i', { class: k <= i ? 'on' : '' }))),
        h('button', { class: 'btn-text', onclick: (e) => { e.stopPropagation(); i += 1; show(); } }, i === list.length - 1 ? 'Done' : 'Next ›')));
    const prints = wrap.querySelectorAll('.print');
    prints.forEach((p) => { if (p !== prints[0]) p.remove(); });
    // The same measured decisions as the real screens: no void where a stamp-sized print was dropped (C4), the cue under a list
    fitPlay(wrap);
    if (st.tappable) {
      // The bet list is live: a tap stages a chip and re-renders this step; the step moves on by itself a beat later.
      S.demoTap = () => { if (!running || list[i] !== st) return; show(true); if (S.staged.length) { clearTimeout(timer); timer = setTimeout(() => { i += 1; show(); }, 4000); } };
    }
    timer = setTimeout(() => { i += 1; show(); }, st.ms);
  };
  wrap.addEventListener('click', (e) => {
    if (!running || i >= list.length) return;
    if (e.target.closest('.print, .zoom, .howto-foot, button, .cap-tap')) return;
    // Left third: back a step. The rest: on.
    if (e.clientX < wrap.getBoundingClientRect().width / 3) { if (i > 0) { i -= 1; show(); } return; }
    i += 1; show();
  });
  show();
}

export function stopHowto() {
  running = false;
  clearTimeout(timer);
  S.demoTap = null;
  if (S.demo && !new URLSearchParams(location.search).has('fixture')) S.demo = false;
}
