// Hand-written Views, one per phase/step/role, shaped exactly as PROTOCOL.md.
// Each fixture is { you, now, game } — the body of a `state` message.
// Used by dev/index.html, qa/shots.mjs and howto.js (which borrows the table).

const T0 = 1766600000000;

const P = {
  nick: { id: 'p_nick', name: 'Nick', color: 0 },
  sam:  { id: 'p_sam',  name: 'Sam',  color: 1 },
  dana: { id: 'p_dana', name: 'Dana', color: 2 },
  lee:  { id: 'p_lee',  name: 'Lee',  color: 3 },
  mia:  { id: 'p_mia',  name: 'Mia',  color: 4 },
};

function player(base, o = {}) {
  return Object.assign({
    score: 0, connected: true, away: false, wrote: false, placed: false,
    chipsLeft: 2, skip: false, fooled: 0, beat: 0,
  }, base, o);
}

const CARTOON_878 = { id: 878, image: 'card_878.jpg', video: null, living: null, title: 'Played Off' };
const CARTOON_1007 = { id: 1007, image: 'card_1007.jpg', video: null, living: null, title: 'Holiday Visit' };
const CARTOON_565 = { id: 565, image: 'card_565.jpg', video: null, living: null, title: 'The Podcast' };
const CARTOON_1135 = { id: 1135, image: 'card_1135.jpg', video: null, living: null, title: 'Calorimetry' };

function cap(key, letter, text, o = {}) {
  return Object.assign({
    key, letter, text, mine: false, faceDown: false, authorId: null, real: null,
    chips: [], votes: [], beat: false, revealed: false, points: [],
  }, o);
}

// The round everyone shares: five seats, Nick hosts, Sam deals round 3.
const SEATS = (o = {}) => [
  player(P.nick, Object.assign({ score: 14 }, o.nick)),
  player(P.sam,  Object.assign({ score: 11 }, o.sam)),
  player(P.dana, Object.assign({ score: 17 }, o.dana)),
  player(P.lee,  Object.assign({ score: 6 }, o.lee)),
  player(P.mia,  Object.assign({ score: 9 }, o.mia)),
];

function base(o = {}) {
  return Object.assign({
    code: 'WXYZ', phase: 'write', step: 0, phaseAt: T0 - 4000,
    round: 3, lap: 1, laps: 2,
    settings: { timer: 120, length: 'twice', deck: 'standard' },
    hostId: 'p_nick', dealerId: 'p_sam',
    players: SEATS(),
    cartoon: CARTOON_878,
    timerEnd: null, clockEnd: null, moreTimeUsed: false,
    skipVotes: 0, skipNeeded: 3,
    captions: [], myBet: { placed: false, chips: [] }, stolen: null, flipped: false,
    roundScores: {}, dealerAway: false, ending: null, message: null, nextAt: null, firstGame: false,
  }, o);
}

// Captions for the round, as the phone of Nick ("mine" = C) sees them before the drop.
function roundCaptions(stage = 'read') {
  const list = [
    cap('k2', null, null, { faceDown: true }),
    cap('k1', 'A', 'He said the proof would be short.'),
    cap('k3', 'B', 'The trophy is for the equation. The cane is for the lecture.', { mine: true }),
    cap('k4', 'C', 'Please hold your applause until the second board.'),
    cap('k5', 'D', 'Nobody told him the Nobel was a banquet.'),
    cap('k6', 'E', 'He insists the orchestra is in the wrong key.'),
  ];
  if (stage === 'read') return list;

  // From the drop on: chips sit on captions.
  const ch = (id, owner, o = {}) => Object.assign({ id, ownerId: owner, placedBy: owner, blind: true, stolen: false, fromId: null }, o);
  const chips = {
    k1: [ch('ch_1', 'p_sam')],
    k4: [ch('ch_2', 'p_nick'), ch('ch_3', 'p_dana')],
    k2: [ch('ch_4', 'p_lee'), ch('ch_5', 'p_lee')],
    k5: [ch('ch_6', 'p_mia')],
    k6: [ch('ch_7', 'p_sam')],
  };
  for (const c of list) c.chips = chips[c.key] || [];

  if (stage === 'stolen' || stage === 'flip' || stage === 'late' || stage === 'reveal') {
    // Sam (dealer) took Dana's chip on C.
    list[3].chips[1] = ch('ch_3', 'p_sam', { placedBy: 'p_dana', stolen: true, fromId: 'p_dana' });
  }
  if (stage === 'flip' || stage === 'late' || stage === 'reveal') {
    list[0].text = 'The cane was his idea, actually.';
  }
  if (stage === 'late' || stage === 'reveal') {
    list[3].chips.push(ch('ch_8', 'p_mia', { blind: false }));
  }
  return list;
}

// What the engine works out on `real` and `votes`: who voted for what, the points, the frames. `authors` = { key: pid | 'real' }
function settle(list, dealerId, authors) {
  const placers = (c) => [...new Set((c.chips || []).map((x) => x.placedBy))];
  const real = list.find((c) => authors[c.key] === 'real');
  let found = false;
  for (const c of list) {
    const pts = []; const add = (pid, n, why) => { const r = pts.find((x) => x.pid === pid && x.why === why); if (r) r.pts += n; else pts.push({ pid, pts: n, why }); };
    for (const x of c.chips || []) {
      if (c === real) { if (x.placedBy !== dealerId) found = true; if (x.blind) add(x.ownerId, c.faceDown ? 5 : 2, c.faceDown ? 'blind_fd' : 'blind'); else add(x.ownerId, 1, 'late'); } else add(authors[c.key], 2, 'writer');
    }
    if (c.faceDown && !c.text) c.text = 'The cane was his idea, actually.';
    Object.assign(c, { authorId: authors[c.key], real: c === real, revealed: true, votes: placers(c), points: pts, beat: c !== real && placers(c).length > placers(real).length });
  }
  if (!found) real.points.push({ pid: dealerId, pts: 4, why: 'revenge' });
  return list;
}
const AUTHORS = { k1: 'p_dana', k2: 'p_mia', k3: 'p_nick', k4: 'real', k5: 'p_sam', k6: 'p_lee' };
const mineOf = (list, pid, authors = AUTHORS) => list.map((c) => Object.assign({}, c, { mine: authors[c.key] === pid }));
// `real`: only the real one is known; the fakes are still sealed
const sealFakes = (list) => list.map((c) => (c.real ? c : Object.assign({}, c, { authorId: null, real: null, revealed: false, votes: [], points: [], beat: false })));
const chipOf = (id, owner, o = {}) => Object.assign({ id, ownerId: owner, placedBy: owner, blind: true, stolen: false, fromId: null }, o);
// Most of the table on Dana's A; the real one (C) has one vote, on a chip Sam stole: A beat it
function beatenCaptions() {
  const l = roundCaptions('late');
  const by = Object.fromEntries(l.map((c) => [c.key, c]));
  for (const c of l) c.chips = [];
  by.k1.chips = [chipOf('ch_1', 'p_sam'), chipOf('ch_2', 'p_nick'), chipOf('ch_9', 'p_nick'), chipOf('ch_4', 'p_lee'), chipOf('ch_6', 'p_mia', { blind: false })];
  by.k4.chips = [chipOf('ch_3', 'p_sam', { placedBy: 'p_dana', stolen: true, fromId: 'p_dana' })];
  by.k6.chips = [chipOf('ch_7', 'p_sam')];
  return l;
}
const roundOf = (list) => { const t = {}; for (const c of list) for (const p of c.points) t[p.pid] = (t[p.pid] || 0) + p.pts; return t; };
const scoresView = (list, o = {}) => { const rs = Object.assign({ p_nick: 0, p_sam: 0, p_dana: 0, p_lee: 0, p_mia: 0 }, roundOf(list)); const b = { p_nick: 14, p_sam: 11, p_dana: 17, p_lee: 6, p_mia: 9 };
  return base(Object.assign({ phase: 'scores', flipped: true, nextDealerId: 'p_dana', lastRound: false, captions: list, roundScores: rs, players: SEATS(Object.fromEntries(Object.keys(P).map((k) => [k, { score: b['p_' + k] + (rs['p_' + k] || 0) }]))) }, o)); };

const offline = (game, ...ids) => { for (const p of game.players) if (ids.includes(p.id)) Object.assign(p, { connected: false, away: true, off: true }); return game; };
const youNick = (game) => ({ you: 'p_nick', now: T0, game });
const youDana = (game) => ({ you: 'p_dana', now: T0, game });
const youSam = (game) => ({ you: 'p_sam', now: T0, game });
const youLee = (game) => ({ you: 'p_lee', now: T0, game });

export const fixtures = {
  // ---- setup ----
  home: { screen: 'home' },
  home_gallery: { screen: 'home', params: 'gallery=1' },   // C35: the newest framed caption as the cover
  join: { screen: 'join' },
  gallery: { screen: 'gallery' },

  lobby_host: youNick(base({
    phase: 'lobby', round: 0, cartoon: null, dealerId: 'p_nick',
    players: [player(P.nick), player(P.sam), player(P.dana), player(P.lee)],
  })),
  lobby_family: youNick(base({
    phase: 'lobby', round: 0, cartoon: null, dealerId: 'p_nick', settings: { timer: 120, length: 'twice', deck: 'family' },
    players: [player(P.nick), player(P.sam), player(P.dana), player(P.lee)],
  })),
  lobby_everything: youNick(base({
    phase: 'lobby', round: 0, cartoon: null, dealerId: 'p_nick', settings: { timer: 120, length: 'twice', deck: 'everything' },
    players: [player(P.nick), player(P.sam), player(P.dana), player(P.lee)],
  })),
  lobby_twins: youNick(base({
    phase: 'lobby', round: 0, cartoon: null, dealerId: 'p_nick',
    players: [player(P.nick), player(Object.assign({}, P.sam, { displayName: 'Sam B' })), player(Object.assign({}, P.dana, { id: 'p_sam2', name: 'Sam', displayName: 'Sam 2' })), player(P.lee)],
  })),
  lobby_guest: youDana(base({
    phase: 'lobby', round: 0, cartoon: null, dealerId: 'p_nick', estimateMin: 30,
    players: [player(P.nick), player(P.sam)],
  })),
  // Six seats, the server's default moved to Once around (B14), the honest estimate; Start must be in view at 390×844 (D4)
  lobby_six: youNick(base({
    phase: 'lobby', round: 0, cartoon: null, dealerId: 'p_nick', estimateMin: 30, settings: { timer: 120, length: 'once', deck: 'standard' },
    players: [player(P.nick), player(P.sam), player(P.dana), player(P.lee), player(P.mia), player({ id: 'p_omar', name: 'Omar', color: 5 })],
  })),
  // After Play again (B16): the lobby remembers the game just played
  lobby_again: youNick(base({
    phase: 'lobby', round: 0, cartoon: null, dealerId: 'p_nick', gameNo: 2, estimateMin: 20, settings: { timer: 60, length: 'once', deck: 'standard' },
    lastGame: { winnerNames: ['Nick'], nightWinner: { author: 'Dana', caption: 'We lost the dog to a rival show.' } },
    players: [player(P.nick), player(P.sam), player(P.dana)],
  })),
  lobby_again_guest: youSam(base({
    phase: 'lobby', round: 0, cartoon: null, dealerId: 'p_nick', gameNo: 2, estimateMin: 20, settings: { timer: 60, length: 'once', deck: 'standard' },
    lastGame: { winnerNames: ['Nick', 'Dana'], nightWinner: null },
    players: [player(P.nick), player(P.sam), player(P.dana)],
  })),

  // ---- write ----
  write_before: Object.assign(youNick(base({
    phase: 'write', timerEnd: T0 + 71000, skipVotes: 2, skipNeeded: 3,
    players: SEATS({ sam: { wrote: true }, lee: { wrote: true, skip: true }, mia: { skip: true } }),
  })), { params: 'draft=' + encodeURIComponent('He insists the orchestra is in the wrong key') }),
  write_long: Object.assign(youNick(base({
    phase: 'write', timerEnd: T0 + 40000,
    players: SEATS({ sam: { wrote: true } }),
  })), { params: 'draft=' + encodeURIComponent('He insists the orchestra is in the wrong key, and the trophy was for the equation, not the lecture.') }),
  write_error: Object.assign(youNick(base({
    phase: 'write', timerEnd: T0 + 71000,
    players: SEATS({ sam: { wrote: true } }),
  })), { params: 'draft=' + encodeURIComponent('He said the proof would be short') + '&error=' + encodeURIComponent('Someone already wrote that one. Try another.') }),
  // B24: "Fix the spelling?" with the caption still in view, the doubted word underlined
  write_typo: Object.assign(youNick(base({
    phase: 'write', timerEnd: T0 + 61000,
    players: SEATS({ sam: { wrote: true } }),
  })), { params: 'draft=' + encodeURIComponent('He said teh proof would be short') + '&typo=' + encodeURIComponent('teh:the') }),
  // C22: a first game's first round — one line under Send
  write_first: Object.assign(youDana(base({
    phase: 'write', round: 1, timerEnd: T0 + 100000, firstGame: true,
    players: SEATS({ sam: { wrote: true } }),
  })), { params: 'draft=' + encodeURIComponent('He insists the orchestra') }),
  write_sitting_out: youDana(base({
    phase: 'write', timerEnd: T0 + 71000,
    players: SEATS({ dana: { sittingOut: true } }),
  })),
  write_after: youNick(base({
    phase: 'write', timerEnd: T0 + 8000, skipVotes: 1, skipNeeded: 3,
    players: SEATS({ nick: { wrote: true }, sam: { wrote: true }, lee: { wrote: true, skip: true } }),
  })),
  write_message: youNick(base({
    phase: 'write', phaseAt: T0 - 500, timerEnd: T0 + 119000, cartoon: CARTOON_1007,
    message: 'The table skipped that one.',
  })),

  write_one: youNick(base({
    phase: 'write', phaseAt: T0 - 500, timerEnd: T0 + 119000, cartoon: CARTOON_1007,
    message: 'Only one wrote. New cartoon.',
  })),

  // ---- read ----
  read_dealer: youSam(base({
    phase: 'read', captions: roundCaptions('read').map((c) => Object.assign({}, c, { mine: c.key === 'k6' })),
  })),
  read_other: youNick(base({ phase: 'read', captions: roundCaptions('read') })),

  // ---- bets ----
  bets: youNick(base({
    phase: 'bets', clockEnd: T0 + 22000, captions: roundCaptions('read'),
    players: SEATS({ sam: { placed: true, chipsLeft: 1 }, lee: { placed: true, chipsLeft: 0 } }),
  })),
  // Your turn: the two chips fill the screen for a moment, then the captions
  bets_call: youNick(base({ phase: 'bets', phaseAt: T0 - 900, clockEnd: T0 + 29000, captions: roundCaptions('read'), players: SEATS() })),
  bets_open: youNick(base({ phase: 'bets', clockEnd: T0 + 26000, captions: roundCaptions('read'), players: SEATS() })),
  bets_split: Object.assign(youNick(base({ phase: 'bets', clockEnd: T0 + 15000, captions: roundCaptions('read'), players: SEATS() })), { params: 'staged=k1,k4' }),
  late_call: youNick(base({ phase: 'late', phaseAt: T0 - 900, flipped: true, clockEnd: T0 + 19000, captions: roundCaptions('flip'), players: SEATS({ nick: { chipsLeft: 1 }, sam: { chipsLeft: 0 }, lee: { chipsLeft: 0 } }) })),
  // Five rows as the e2e's round 1 has them (two two-liners, one one-liner, the slot, your own two-liner): the S3 case where
  // the print must stay ≥ 170 px at 360×640 beside a list whose rings column is reserved from the first render.
  bets_five: Object.assign(youNick(base({
    phase: 'bets', clockEnd: T0 + 22000, players: SEATS(),
    captions: [
      cap('k1', 'A', 'Bedtime is a negotiation, not an order, and tonight the monster is losing.'),
      cap('k2', 'B', 'Nobody told him the pillow was taken.'),
      cap('k3', 'C', 'Same time tomorrow, then.'),
      cap('k4', null, null, { faceDown: true }),
      cap('k5', 'D', 'The dog has the better side of the bed.', { mine: true }),
    ],
  })), { params: 'staged=k1,k1' }),
  // One chip staged (Dec 26): the strip reads "One chip placed. Add one, or tap Place."; the button "Place one chip"
  bets_one: Object.assign(youNick(base({
    phase: 'bets', clockEnd: T0 + 15000, captions: roundCaptions('read'),
    players: SEATS({ sam: { placed: true, chipsLeft: 1 } }),
  })), { params: 'staged=k1' }),
  // The inline "Leave the table? Leave · Stay" in the strip (Dec 26), on a betting screen and on the Scores
  bets_leave: Object.assign(youNick(base({
    phase: 'bets', clockEnd: T0 + 22000, captions: roundCaptions('read'),
    players: SEATS({ sam: { placed: true, chipsLeft: 1 }, lee: { placed: true, chipsLeft: 0 } }),
  })), { params: 'leave=1' }),
  bets_staged: Object.assign(youNick(base({
    phase: 'bets', clockEnd: T0 + 8000, captions: roundCaptions('read'),
    players: SEATS({ sam: { placed: true, chipsLeft: 1 } }),
  })), { params: 'staged=k4,k4' }),
  bets_placed: youNick(base({
    phase: 'bets', clockEnd: T0 + 9000, moreTimeUsed: true, captions: roundCaptions('read'),
    myBet: { placed: true, chips: ['k4'] },
    players: SEATS({ nick: { placed: true, chipsLeft: 1 }, sam: { placed: true, chipsLeft: 1 }, lee: { placed: true, chipsLeft: 0 } }),
  })),
  drop: youNick(base({
    phase: 'drop', phaseAt: T0 - 300, captions: roundCaptions('drop'),
    myBet: { placed: true, chips: ['k4'] },
    players: SEATS({ nick: { placed: true, chipsLeft: 1 }, sam: { placed: true, chipsLeft: 0 }, dana: { placed: true, chipsLeft: 1 }, lee: { placed: true, chipsLeft: 0 }, mia: { placed: true, chipsLeft: 1 } }),
  })),

  // ---- steal ----
  steal_dealer: youSam(base({
    phase: 'steal', captions: roundCaptions('drop').map((c) => Object.assign({}, c, { mine: c.key === 'k6' })),
    myBet: { placed: true, chips: ['k1', 'k6'] },
  })),
  steal_other: youNick(base({ phase: 'steal', captions: roundCaptions('drop'), myBet: { placed: true, chips: ['k4'] },
    players: SEATS({ nick: { placed: true, chipsLeft: 1 }, sam: { placed: true, chipsLeft: 0 }, dana: { placed: true, chipsLeft: 1 }, lee: { placed: true, chipsLeft: 0 }, mia: { placed: true, chipsLeft: 1 } }) })),
  stolen: youNick(base({
    phase: 'stolen', phaseAt: T0 - 200, captions: roundCaptions('stolen'),
    stolen: { chipId: 'ch_3', fromId: 'p_dana', captionKey: 'k4' },
    myBet: { placed: true, chips: ['k4'] },
    players: SEATS({ nick: { placed: true, chipsLeft: 1 }, sam: { placed: true, chipsLeft: 0 }, dana: { placed: true, chipsLeft: 1 }, lee: { placed: true, chipsLeft: 0 }, mia: { placed: true, chipsLeft: 1 } }),
  })),
  // B6: the dealer has staged Dana's chip on D; the button commits
  steal_staged: Object.assign(youSam(base({
    phase: 'steal', captions: roundCaptions('drop').map((c) => Object.assign({}, c, { mine: c.key === 'k6' })),
    myBet: { placed: true, chips: ['k1', 'k6'] },
  })), { params: 'steal=ch_3' }),
  // The steal moment (Dec 26): the victim's card, and the screen after the 4 s (the list, the line, the dealer's Flip)
  stolen_victim: youDana(base({
    phase: 'stolen', phaseAt: T0 - 800, captions: roundCaptions('stolen'),
    stolen: { chipId: 'ch_3', fromId: 'p_dana', captionKey: 'k4' },
    myBet: { placed: true, chips: ['k4'] },
    players: SEATS({ nick: { placed: true, chipsLeft: 1 }, sam: { placed: true, chipsLeft: 0 }, dana: { placed: true, chipsLeft: 1 }, lee: { placed: true, chipsLeft: 0 }, mia: { placed: true, chipsLeft: 1 } }),
  })),
  stolen_after: youNick(base({   // C3: still the card, 4.5 s in
    phase: 'stolen', phaseAt: T0 - 4500, captions: roundCaptions('stolen'),
    stolen: { chipId: 'ch_3', fromId: 'p_dana', captionKey: 'k4' },
    myBet: { placed: true, chips: ['k4'] },
    players: SEATS({ nick: { placed: true, chipsLeft: 1 }, sam: { placed: true, chipsLeft: 0 }, dana: { placed: true, chipsLeft: 1 }, lee: { placed: true, chipsLeft: 0 }, mia: { placed: true, chipsLeft: 1 } }),
  })),
  stolen_dealer_after: youSam(base({
    phase: 'stolen', phaseAt: T0 - 4500, captions: roundCaptions('stolen').map((c) => Object.assign({}, c, { mine: c.key === 'k6' })),
    stolen: { chipId: 'ch_3', fromId: 'p_dana', captionKey: 'k4' },
  })),
  stolen_dealer: youSam(base({
    phase: 'stolen', phaseAt: T0 - 1200, captions: roundCaptions('stolen').map((c) => Object.assign({}, c, { mine: c.key === 'k6' })),
    stolen: { chipId: 'ch_3', fromId: 'p_dana', captionKey: 'k4' },
  })),

  // ---- flip ----
  flip_dealer: youSam(base({
    phase: 'flip', captions: roundCaptions('stolen').map((c) => Object.assign({}, c, { mine: c.key === 'k6' })),
    stolen: { chipId: 'ch_3', fromId: 'p_dana', captionKey: 'k4' },
  })),
  // The turned Closed Caption, full screen: the red beat, then green with its text; the dealer's button at 5 s
  flip_red: youNick(base({ phase: 'flip', flipped: true, phaseAt: T0 - 300, nextAt: T0 + 4700, captions: roundCaptions('flip'), players: SEATS({ nick: { chipsLeft: 1 }, sam: { chipsLeft: 0 } }) })),
  flip: youNick(base({ phase: 'flip', flipped: true, phaseAt: T0 - 4000, nextAt: T0 + 1000, captions: roundCaptions('flip'), players: SEATS({ nick: { chipsLeft: 1 }, sam: { chipsLeft: 0 } }) })),
  flip_turned_dealer: youSam(base({ phase: 'flip', flipped: true, phaseAt: T0 - 6000, nextAt: T0 - 1000, captions: mineOf(roundCaptions('flip'), 'p_sam'), players: SEATS({ nick: { chipsLeft: 1 }, sam: { chipsLeft: 0 } }) })),
  flip_long: youSam(base({ phase: 'flip', flipped: true, phaseAt: T0 - 6000, nextAt: T0 - 1000, captions: roundCaptions('flip').map((c) => (c.faceDown ? Object.assign(c, { text: 'We agreed on no speeches, no slides, no cane, and under no circumstances another word about the lemma.' }) : c)), players: SEATS({ nick: { chipsLeft: 0 }, sam: { chipsLeft: 0 }, dana: { chipsLeft: 0 }, lee: { chipsLeft: 0 }, mia: { chipsLeft: 0 } }) })),

  // ---- late ----
  late_chip: youNick(base({
    phase: 'late', flipped: true, clockEnd: T0 + 14000, captions: roundCaptions('flip'),
    myBet: { placed: false, chips: [] },
    players: SEATS({ nick: { chipsLeft: 1 }, sam: { chipsLeft: 0 }, dana: { chipsLeft: 1 }, lee: { chipsLeft: 0 }, mia: { chipsLeft: 1, placed: true } }),
  })),
  late_picked: Object.assign(youNick(base({
    phase: 'late', flipped: true, clockEnd: T0 + 14000, captions: roundCaptions('flip'),
    myBet: { placed: false, chips: [] },
    players: SEATS({ nick: { chipsLeft: 1 }, sam: { chipsLeft: 0 }, dana: { chipsLeft: 1 }, lee: { chipsLeft: 0 }, mia: { chipsLeft: 1, placed: true } }),
  })), { params: 'staged=k4' }),
  // The e2e's round-1 late at four players: five rows with chip lines (D1: the print must stay when it would be ≥ 170 px)
  late_five: youDana(base({
    phase: 'late', flipped: true, clockEnd: T0 + 19000, myBet: { placed: false, chips: [] }, dealerId: 'p_nick', round: 1,
    players: [player(P.nick, { chipsLeft: 1 }), player(P.sam, { chipsLeft: 0 }), player(P.dana, { chipsLeft: 1 }), player(P.lee, { chipsLeft: 0 })],
    captions: (() => {
      const ch = (id, owner, o = {}) => Object.assign({ id, ownerId: owner, placedBy: owner, blind: true, stolen: false, fromId: null }, o);
      return [
        cap('k1', 'A', 'Same time tomorrow, then.', { chips: [ch('a1', 'p_lee'), ch('a2', 'p_nick')] }),
        cap('k2', 'B', 'Bedtime is a negotiation, not an order, and tonight the monster is losing.', { chips: [ch('b1', 'p_nick', { placedBy: 'p_sam', stolen: true, fromId: 'p_sam' }), ch('b2', 'p_sam'), ch('b3', 'p_dana')] }),
        cap('k3', 'C', 'Nobody told him the pillow was taken.', { mine: true, chips: [ch('c1', 'p_lee')] }),
        cap('k4', 'D', 'He said the proof would be short.'),
        cap('k5', null, 'The dog has the better side of the bed.', { faceDown: true }),
      ];
    })(),
  })),
  late_two: youLee(base({
    phase: 'late', flipped: true, clockEnd: T0 + 14000, captions: roundCaptions('flip').map((c) => Object.assign({}, c, { mine: c.key === 'k5' })),
    myBet: { placed: false, chips: [] },
    players: SEATS({ nick: { chipsLeft: 1 }, sam: { chipsLeft: 0 }, dana: { chipsLeft: 1 }, lee: { chipsLeft: 2 }, mia: { chipsLeft: 1, placed: true } }),
  })),
  // Mia's last chip is down: only Mia's phone shows it until the betting closes, then every phone does
  late_placed: { you: 'p_mia', now: T0, game: base({
    phase: 'late', flipped: true, clockEnd: T0 + 14000, captions: mineOf(roundCaptions('flip'), 'p_mia'),
    myBet: { placed: true, chips: ['k4'] },
    players: SEATS({ nick: { chipsLeft: 1 }, sam: { chipsLeft: 0 }, dana: { chipsLeft: 1, placed: true }, lee: { chipsLeft: 0 }, mia: { chipsLeft: 0, placed: true } }),
  }) },
  closed_placed: { you: 'p_mia', now: T0, game: base({ phase: 'closed', flipped: true, captions: mineOf(roundCaptions('late'), 'p_mia') }) },
  late_nochip: youDana(base({
    phase: 'late', flipped: true, clockEnd: T0 + 14000, captions: roundCaptions('flip'),
    myBet: { placed: true, chips: [] },
    players: SEATS({ nick: { chipsLeft: 1 }, sam: { chipsLeft: 0 }, dana: { chipsLeft: 0, placed: true }, lee: { chipsLeft: 0 }, mia: { chipsLeft: 0, placed: true } }),
  })),

  // ---- betting closed ----
  closed: youNick(base({ phase: 'closed', flipped: true, captions: roundCaptions('late') })),
  closed_dealer: youSam(base({ phase: 'closed', flipped: true, captions: mineOf(roundCaptions('late'), 'p_sam') })),

  // ---- the real caption ----
  real_wait: youNick(base({ phase: 'real', flipped: true, phaseAt: T0 - 600, nextAt: T0 + 5400, captions: sealFakes(settle(roundCaptions('late'), 'p_sam', AUTHORS)) })),
  real: youNick(base({ phase: 'real', flipped: true, phaseAt: T0 - 5000, nextAt: T0 + 1000, captions: sealFakes(settle(roundCaptions('late'), 'p_sam', AUTHORS)) })),
  real_dealer: youSam(base({ phase: 'real', flipped: true, phaseAt: T0 - 8000, nextAt: T0 - 2000, captions: mineOf(sealFakes(settle(beatenCaptions(), 'p_sam', AUTHORS)), 'p_sam') })),
  // The Closed Caption was the real one all along
  real_closed: youNick(base({ phase: 'real', flipped: true, phaseAt: T0 - 5000, nextAt: T0 + 1000, captions: sealFakes(settle(roundCaptions('late'), 'p_sam', Object.assign({}, AUTHORS, { k2: 'real', k4: 'p_mia' }))) })),
  real_nobody: youNick(base({ phase: 'real', flipped: true, phaseAt: T0 - 5000, nextAt: T0 + 1000, captions: sealFakes(settle(roundCaptions('late').map((c) => (c.key === 'k4' ? Object.assign(c, { chips: [] }) : c)), 'p_sam', AUTHORS)) })),
  real_long: youSam(base({ phase: 'real', flipped: true, phaseAt: T0 - 8000, nextAt: T0 - 2000, captions: sealFakes(settle(roundCaptions('late').map((c) => (c.key === 'k4' ? Object.assign(c, { text: 'We agreed on no speeches, no slides, no cane, and under no circumstances another word about the lemma.' }) : c)), 'p_sam', AUTHORS)).map((c) => (c.real ? Object.assign(c, { alsoBy: ['p_lee'] }) : c)) })),

  // ---- the votes ----
  votes: youNick(base({ phase: 'votes', flipped: true, captions: settle(roundCaptions('late'), 'p_sam', AUTHORS) })),
  votes_beaten: youSam(base({ phase: 'votes', flipped: true, captions: mineOf(settle(beatenCaptions(), 'p_sam', AUTHORS), 'p_sam') })),
  votes_you: youDana(base({ phase: 'votes', flipped: true, captions: mineOf(settle(beatenCaptions(), 'p_sam', AUTHORS), 'p_dana') })),

  // ---- the points ----
  scores: youNick(scoresView(settle(roundCaptions('late'), 'p_sam', AUTHORS))),
  scores_dealer: youSam(scoresView(mineOf(settle(beatenCaptions(), 'p_sam', AUTHORS), 'p_sam'))),
  scores_you: youDana(scoresView(mineOf(settle(beatenCaptions(), 'p_sam', AUTHORS), 'p_dana'))),
  scores_last: youSam(scoresView(mineOf(settle(beatenCaptions(), 'p_sam', AUTHORS), 'p_sam'), { lap: 2, laps: 2, round: 10, nextDealerId: null, lastRound: true })),
  // Mia's phone has been off a while: the host may take her seat out of the game
  scores_off: youNick(offline(scoresView(settle(roundCaptions('late'), 'p_sam', AUTHORS)), 'p_mia')),
  scores_off_ask: Object.assign(youNick(offline(scoresView(settle(roundCaptions('late'), 'p_sam', AUTHORS)), 'p_mia')), { params: 'remove=p_mia' }),
  votes_away: youNick(offline(base({ phase: 'votes', flipped: true, dealerAway: true, moverId: 'p_nick', message: { text: 'Sam’s phone has gone quiet.', at: T0 - 1000 }, captions: settle(roundCaptions('late'), 'p_sam', AUTHORS) }), 'p_sam')),
  scores_leave: Object.assign(youNick(scoresView(settle(roundCaptions('late'), 'p_sam', AUTHORS))), { params: 'leave=1' }),

  // ---- ending (three screens: the verdicts · the vote · the last screen) ----
  ...(() => {
    const ending = {
      winnerIds: ['p_dana'],
      standings: [
        { pid: 'p_dana', score: 31, fooled: 6, fooledPeople: 5, beat: 2, finish: 1, best: { caption: 'We lost the dog to a rival show.', fooled: 4, chips: 5, cartoonId: 565, round: 7 } }, { pid: 'p_nick', score: 27, fooled: 5, beat: 1, finish: 2 },
        { pid: 'p_sam', score: 24, fooled: 4, finish: 3 }, { pid: 'p_mia', score: 18, fooled: 2, finish: 4 }, { pid: 'p_lee', score: 12, fooled: 1, finish: 5 },
      ],
      verdicts: [
        { pid: 'p_dana', rating: 1420, delta: 32, title: 'Candidate', line: 'Dana is wasted on this table.', provisional: false },
        { pid: 'p_nick', rating: 1316, delta: 10, title: null, line: 'Nick? Meh.', provisional: false },
        { pid: 'p_sam', rating: 1288, delta: -4, title: null, line: 'Sam peaked in round two.', provisional: false },
        { pid: 'p_mia', rating: 1190, delta: -11, title: null, line: 'Mia bet with her heart.', provisional: false },
        { pid: 'p_lee', rating: 1104, delta: -15, title: null, line: 'Lee was there.', provisional: true },
      ],
      finalists: [
        { cartoonId: 878, image: 'card_878.jpg', caption: 'He said the proof would be short.', authorId: 'p_dana', author: 'Dana', myVote: false },
        { cartoonId: 1135, image: 'card_1135.jpg', caption: 'This is why I skip breakfast.', authorId: 'p_mia', author: 'Mia', myVote: true },
        { cartoonId: 565, image: 'card_565.jpg', caption: 'Please rate, review and scratch.', authorId: 'p_lee', author: 'Lee', myVote: false },
      ],
      beatCount: 5, voteOpen: false, framed: null,
    };
    const won = (o = {}) => { const f = ending.finalists[0]; return Object.assign({ cartoonId: f.cartoonId, image: f.image, caption: f.caption, authorId: f.authorId, author: f.author, table: ['Nick', 'Sam', 'Lee', 'Mia'], at: T0 - 600000, votes: 3, cast: 5, tied: false }, o); };
    const fresh = (n) => ending.finalists.slice(0, n).map((f) => Object.assign({}, f, { myVote: false }));
    const g = (step, extra = {}) => youNick(base(Object.assign({
      phase: 'ending', step, cartoon: null, round: 10, lap: 2, laps: 2, gameNo: 1,
      players: SEATS({ nick: { score: 27, fooled: 5 }, sam: { score: 24, fooled: 4 }, dana: { score: 31, fooled: 6 }, lee: { score: 12, fooled: 1 }, mia: { score: 18, fooled: 2 } }),
      ending,
    }, extra)));
    return {
      // Screen 1: the verdicts, with the standings folded in (B33) and the winner's best fake (B32b)
      ending_verdicts: g(0),
      ending_verdicts_tied: g(0, { ending: Object.assign({}, ending, { standings: ending.standings.map((s, i) => (i === 1 ? Object.assign({}, s, { score: ending.standings[0].score }) : s)) }) }),
      ending_verdicts_guest: Object.assign({}, g(0), { you: 'p_lee' }),
      ending_verdicts_shared: g(0, { ending: Object.assign({}, ending, { winnerIds: ['p_dana', 'p_nick'] }) }),
      // Screen 2: the vote between the night's best two or three, while it is open; skipped with fewer
      ending_vote_open: g(2, { ending: Object.assign({}, ending, { voteOpen: true, voteEnds: T0 + 31000 }),
        players: SEATS({ nick: { voted: true }, sam: { voted: false }, dana: { voted: false }, lee: { voted: true }, mia: { voted: true } }) }),
      ending_vote_two: Object.assign({}, g(2, { ending: Object.assign({}, ending, { voteOpen: true, voteEnds: T0 + 31000, beatCount: 2, finalists: fresh(2) }),
        players: SEATS({ nick: { voted: false }, sam: { voted: false }, dana: { voted: false }, lee: { voted: true }, mia: { voted: true } }) }), { you: 'p_dana' }),
      ending_vote_last: Object.assign({}, g(2, { ending: Object.assign({}, ending, { voteOpen: true, voteEnds: T0 + 9000, finalists: fresh(3) }),
        players: SEATS({ nick: { voted: true }, sam: { voted: true }, dana: { voted: true }, lee: { voted: false }, mia: { voted: true } }) }), { you: 'p_lee' }),
      ending_vote_all_yours: Object.assign({}, g(2, { ending: Object.assign({}, ending, { voteOpen: true, voteEnds: T0 + 31000, beatCount: 3, finalists: fresh(3).map((f) => Object.assign(f, { authorId: 'p_dana', author: 'Dana' })) }),
        players: SEATS({ nick: { voted: false }, sam: { voted: false }, dana: { voted: false }, lee: { voted: true }, mia: { voted: true } }) }), { you: 'p_dana' }),
      // The vote just closed at step 2: the phone already shows the last screen while the host's phone moves on
      ending_vote_closed: g(2, { ending: Object.assign({}, ending, { framed: won() }) }),
      // Screen 3: the framed winner; for a guest; after a tie; with no votes; the only one of the night; and a night with none
      ending_night: g(3, { ending: Object.assign({}, ending, { framed: won() }) }),
      ending_night_guest: Object.assign({}, g(3, { ending: Object.assign({}, ending, { framed: won() }) }), { you: 'p_dana' }),
      ending_night_tied: g(3, { ending: Object.assign({}, ending, { framed: won({ votes: 2, cast: 4, tied: true }) }) }),
      ending_night_novotes: g(3, { ending: Object.assign({}, ending, { framed: won({ votes: 0, cast: 0 }) }) }),
      ending_night_single: g(3, { ending: Object.assign({}, ending, { beatCount: 1, finalists: fresh(1), framed: won({ votes: 0, cast: 0 }) }) }),
      ending_night_none: g(3, { ending: Object.assign({}, ending, { beatCount: 0, finalists: [], framed: null }) }),
      // the host's phone has been off DEALER_AWAY_MS on the first screen (REVIEW4_ENG S1): Sam's phone shows "Move on without Nick"
      ending_host_away: Object.assign({}, g(0, { dealerAway: true, moverId: 'p_sam', message: { text: 'Nick’s phone has gone quiet.', at: T0 - 1000 } }), { you: 'p_sam' }),
    };
  })(),

  // ---- dealer away ----
  dealerAway: youNick(base({
    phase: 'steal', dealerAway: true, moverId: 'p_nick', message: { text: 'Sam’s phone has gone quiet.', at: T0 - 1000 }, captions: roundCaptions('drop'),
    players: SEATS({ sam: { connected: false, away: true } }),
    myBet: { placed: true, chips: ['k4'] },
  })),
  dealerAway_other: youDana(base({
    phase: 'steal', dealerAway: true, moverId: 'p_nick', captions: roundCaptions('drop'),
    players: SEATS({ sam: { connected: false, away: true } }),
    myBet: { placed: true, chips: ['k4'] },
  })),
  howto: { screen: 'howto' },

  // ---- eight players, nine captions (C3) ----
  ...(() => {
    const E = [
      P.nick, P.sam, P.dana, P.lee, P.mia,
      { id: 'p_omar', name: 'Omar', color: 5 }, { id: 'p_june', name: 'June', color: 6 }, { id: 'p_theo', name: 'Theo', color: 7 },
    ];
    const scores8 = { p_nick: 14, p_sam: 11, p_dana: 17, p_lee: 6, p_mia: 9, p_omar: 12, p_june: 3, p_theo: 8 };
    const seats8 = (o = {}) => E.map((p) => player(p, Object.assign({ score: scores8[p.id] }, o[p.id] || {})));
    const caps8 = (stage = 'read') => {
      const l = [
        cap('k3', null, null, { faceDown: true }),
        cap('k1', 'A', 'He said the proof would be short.'),
        cap('k2', 'B', 'The trophy is for the equation. The cane is for the lecture.'),
        cap('k4', 'C', 'Please hold your applause until the second board.'),
        cap('k5', 'D', 'Nobody told him the Nobel was a banquet.'),
        cap('k6', 'E', 'He insists the orchestra is in the wrong key.', { mine: true }),
        cap('k7', 'F', 'The committee asked for one slide. He brought a cane.'),
        cap('k8', 'G', 'Applause is not peer review.'),
        cap('k9', 'H', 'They played him off at the second lemma and he kept going.'),
      ];
      if (stage === 'read') return l;
      const ch = (id, owner, o = {}) => Object.assign({ id, ownerId: owner, placedBy: owner, blind: true, stolen: false, fromId: null }, o);
      l[1].chips = [ch('e1', 'p_sam'), ch('e2', 'p_omar')];
      l[2].chips = [ch('e3', 'p_lee'), ch('e4', 'p_lee')];
      l[0].chips = [ch('e5', 'p_june'), ch('e6', 'p_theo'), ch('e7', 'p_mia')];
      l[3].chips = [ch('e8', 'p_nick'), ch('e9', 'p_dana'), ch('e10', 'p_june')];
      l[4].chips = [ch('e11', 'p_mia'), ch('e12', 'p_theo')];
      l[6].chips = [ch('e13', 'p_sam')];
      l[7].chips = [ch('e14', 'p_omar')];
      if (stage === 'late') {
        l[0].text = 'The cane was his idea, actually.';
        l[3].chips[1] = ch('e9', 'p_sam', { stolen: true, fromId: 'p_dana' });   // Sam (dealer) took Dana's chip
        l[8].chips = [ch('e15', 'p_nick', { blind: false })];
      }
      if (stage === 'settled') {
        l[0].text = 'The cane was his idea, actually.';
        l[3].chips[1] = ch('e9', 'p_sam', { placedBy: 'p_dana', stolen: true, fromId: 'p_dana' });
        l[4].chips.push(ch('e16', 'p_omar', { blind: false }), ch('e17', 'p_dana', { blind: false }));
        l[8].chips = [ch('e15', 'p_nick', { blind: false })];
        settle(l, 'p_sam', { k1: 'p_dana', k2: 'p_nick', k3: 'p_mia', k4: 'real', k5: 'p_sam', k6: 'p_omar', k7: 'p_lee', k8: 'p_june', k9: 'p_theo' });
      }
      return l;
    };
    const g8 = (o) => base(Object.assign({ players: seats8(), dealerId: 'p_sam', skipNeeded: 4 }, o));
    const youOmar = (game) => ({ you: 'p_omar', now: T0, game });
    return {
      read_eight: youOmar(g8({ phase: 'read', captions: caps8('read') })),
      bets_eight: youOmar(g8({ phase: 'bets', clockEnd: T0 + 22000, captions: caps8('read'), players: seats8({ p_sam: { placed: true, chipsLeft: 1 }, p_lee: { placed: true, chipsLeft: 0 } }) })),
      drop_eight: youOmar(g8({ phase: 'drop', phaseAt: T0 - 300, captions: caps8('drop'), myBet: { placed: true, chips: ['k1', 'k8'] },
        players: seats8(Object.fromEntries(E.map((p) => [p.id, { placed: true, chipsLeft: 0 }]))) })),
      late_eight: youOmar(g8({ phase: 'late', flipped: true, clockEnd: T0 + 14000, captions: caps8('late').map((c) => Object.assign(c, { chips: (c.chips || []).filter((x) => x.blind) })),   // the last chips stay secret
        myBet: { placed: false, chips: [] },
        players: seats8(Object.fromEntries(E.map((p) => [p.id, { placed: p.id !== 'p_omar' && p.id !== 'p_dana', chipsLeft: ['p_omar', 'p_dana', 'p_june'].includes(p.id) ? 1 : 0 }]))) })),
      closed_eight: { you: 'p_sam', now: T0, game: g8({ phase: 'closed', flipped: true, captions: caps8('late') }) },
      real_eight: youOmar(g8({ phase: 'real', flipped: true, phaseAt: T0 - 5000, nextAt: T0 + 1000, captions: sealFakes(caps8('settled')) })),
      votes_eight: { you: 'p_sam', now: T0, game: g8({ phase: 'votes', flipped: true, captions: caps8('settled') }) },
      scores_eight: (() => { const c = caps8('settled'); const rs = Object.assign(Object.fromEntries(E.map((p) => [p.id, 0])), roundOf(c));
        return { you: 'p_sam', now: T0, game: g8({ phase: 'scores', flipped: true, nextDealerId: 'p_dana', lastRound: false, captions: c, roundScores: rs, players: seats8(Object.fromEntries(E.map((p) => [p.id, { score: scores8[p.id] + rs[p.id] }]))) }) }; })(),
      scores_eight_off: (() => { const c = caps8('settled'); const rs = Object.assign(Object.fromEntries(E.map((p) => [p.id, 0])), roundOf(c));
        return youNick(offline(g8({ phase: 'scores', flipped: true, nextDealerId: 'p_dana', lastRound: false, captions: c, roundScores: rs, players: seats8(Object.fromEntries(E.map((p) => [p.id, { score: scores8[p.id] + rs[p.id] }]))) }), 'p_mia', 'p_omar')); })(),
    };
  })(),
};

export const cartoons = { CARTOON_878, CARTOON_1007, CARTOON_565, CARTOON_1135 };
export const table = { P, player, cap, base, SEATS, roundCaptions, T0 };
export default fixtures;
