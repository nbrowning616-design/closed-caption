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
    chipsLeft: 2, skip: false, fooled: 0, beatReal: 0,
  }, base, o);
}

const CARTOON_878 = { id: 878, image: 'card_878.jpg', video: null, living: null, title: 'Played Off' };
const CARTOON_1007 = { id: 1007, image: 'card_1007.jpg', video: null, living: null, title: 'Holiday Visit' };
const CARTOON_565 = { id: 565, image: 'card_565.jpg', video: null, living: null, title: 'The Podcast' };
const CARTOON_1135 = { id: 1135, image: 'card_1135.jpg', video: null, living: null, title: 'Calorimetry' };

function cap(key, letter, text, o = {}) {
  return Object.assign({
    key, letter, text, mine: false, faceDown: false, authorId: null, real: null,
    chips: [], bravos: 0, bravoMine: false, framed: false, beatReal: false, revealed: false, points: [],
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
    roundScores: {}, dealerAway: false, ending: null, message: null, eye: null, steals: [], firstGame: false,
  }, o);
}

// Captions for the round, as the phone of Nick ("mine" = C) sees them before the drop.
function roundCaptions(stage = 'read') {
  const list = [
    cap('k1', 'A', 'He said the proof would be short.'),
    cap('k2', null, null, { faceDown: true }),
    cap('k3', 'B', 'The trophy is for the equation. The cane is for the lecture.', { mine: true }),
    cap('k4', 'C', 'Bear with me. The proof is only forty minutes.'),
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
  for (const c of list) { c.chips = chips[c.key] || []; c.foundBy = []; c.takenFrom = []; c.youFellForIt = false; }
  list[0].bravos = 1; list[4].bravos = 2; list[4].bravoMine = true;

  if (stage === 'stolen' || stage === 'flip' || stage === 'late' || stage === 'reveal') {
    // Sam (dealer) took Dana's chip on C.
    list[3].chips[1] = ch('ch_3', 'p_sam', { placedBy: 'p_dana', stolen: true, fromId: 'p_dana' });
  }
  if (stage === 'flip' || stage === 'late' || stage === 'reveal') {
    list[1].text = 'Merry Christmas. The tree is on the list too.';
  }
  if (stage === 'late' || stage === 'reveal') {
    list[3].chips.push(ch('ch_8', 'p_mia', { blind: false }));
  }
  return list;
}

// The round's captions as the scores screen sees them: all revealed, the real one known.
function scoresCaptions() {
  const l = roundCaptions('reveal');
  for (const c of l) { c.revealed = true; c.real = false; }
  l[0].authorId = 'p_dana'; l[1].authorId = 'p_mia'; l[2].authorId = 'p_nick'; l[4].authorId = 'p_sam'; l[5].authorId = 'p_lee';
  l[4].framed = true; l[4].bravos = 4; l[4].bravoMine = true; l[0].bravos = 1;
  // C11: who found it (by placer), whose chip was taken; C32: fooled counts people
  Object.assign(l[3], { authorId: 'real', real: true, foundBy: ['p_nick', 'p_dana', 'p_mia'], takenFrom: [{ chipId: 'ch_3', fromId: 'p_dana', byId: 'p_sam' }],
    points: [{ pid: 'p_nick', pts: 2, why: 'blind' }, { pid: 'p_sam', pts: 2, why: 'blind' }, { pid: 'p_mia', pts: 1, why: 'late' }] });
  for (const c of l) if (!c.real) { c.fooledChips = c.chips.length; c.fooled = new Set(c.chips.map((x) => x.placedBy)).size; }
  return l;
}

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
  lobby_twins: youNick(base({
    phase: 'lobby', round: 0, cartoon: null, dealerId: 'p_nick',
    players: [player(P.nick), player(Object.assign({}, P.sam, { displayName: 'Sam B.' })), player(Object.assign({}, P.dana, { id: 'p_sam2', name: 'Sam', displayName: 'Sam 2' })), player(P.lee)],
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
  // Five rows as the e2e's round 1 has them (two two-liners, one one-liner, the slot, your own two-liner): the S3 case where
  // the print must stay ≥ 170 px at 360×640 beside a list whose rings column is reserved from the first render.
  bets_five: Object.assign(youNick(base({
    phase: 'bets', clockEnd: T0 + 22000, players: SEATS(),
    captions: [
      cap('k1', 'A', 'Bedtime is a negotiation, not an order, and tonight the monster is losing.'),
      cap('k2', 'B', 'Nobody told him the pillow was taken.'),
      cap('k3', 'C', 'Same time tomorrow. No peeking.'),
      cap('k4', null, null, { faceDown: true }),
      cap('k5', 'D', 'The dog has the better side of the bed.', { mine: true }),
    ],
  })), { params: 'staged=k1,k1' }),
  // One chip staged (Dec 26): the strip reads "One chip placed. Add another, or tap Place."; the button "Place one chip"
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
  // C7: the dealer has staged Dana's chip on C — every other phone sees the ring and "Sam is eyeing Dana’s chip."
  steal_eyed: youNick(base({ phase: 'steal', captions: roundCaptions('drop'), myBet: { placed: true, chips: ['k4'] }, eye: { chipId: 'ch_3', fromId: 'p_dana', captionKey: 'k4' },
    players: SEATS({ nick: { placed: true, chipsLeft: 1 }, sam: { placed: true, chipsLeft: 0 }, dana: { placed: true, chipsLeft: 1 }, lee: { placed: true, chipsLeft: 0 }, mia: { placed: true, chipsLeft: 1 } }) })),
  steal_eyed_victim: youDana(base({ phase: 'steal', captions: roundCaptions('drop'), myBet: { placed: true, chips: ['k4'] }, eye: { chipId: 'ch_3', fromId: 'p_dana', captionKey: 'k4' },
    players: SEATS({ nick: { placed: true, chipsLeft: 1 }, sam: { placed: true, chipsLeft: 0 }, dana: { placed: true, chipsLeft: 1 }, lee: { placed: true, chipsLeft: 0 }, mia: { placed: true, chipsLeft: 1 } }) })),
  // C8: the second time Sam has taken Dana's chip tonight ("Again."), and Dana's payback on Sam
  stolen_again: youDana(base({
    phase: 'stolen', phaseAt: T0 - 800, captions: roundCaptions('stolen'), steals: [{ round: 1, dealerId: 'p_sam', fromId: 'p_dana' }, { round: 3, dealerId: 'p_sam', fromId: 'p_dana' }],
    stolen: { chipId: 'ch_3', fromId: 'p_dana', captionKey: 'k4' }, myBet: { placed: true, chips: ['k4'] },
  })),
  stolen_payback: youLee(base({
    phase: 'stolen', phaseAt: T0 - 800, captions: roundCaptions('stolen'), steals: [{ round: 1, dealerId: 'p_dana', fromId: 'p_sam' }, { round: 3, dealerId: 'p_sam', fromId: 'p_dana' }],
    stolen: { chipId: 'ch_3', fromId: 'p_dana', captionKey: 'k4' }, myBet: { placed: true, chips: ['k1'] },
  })),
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
  flip: youNick(base({
    phase: 'flip', flipped: true, phaseAt: T0 - 100, captions: roundCaptions('flip'),
    stolen: { chipId: 'ch_3', fromId: 'p_dana', captionKey: 'k4' },
    myBet: { placed: true, chips: ['k4'] },
    players: SEATS({ nick: { placed: true, chipsLeft: 1 }, sam: { placed: true, chipsLeft: 0 }, dana: { placed: true, chipsLeft: 1 }, lee: { placed: true, chipsLeft: 0 }, mia: { placed: true, chipsLeft: 1 } }),
  })),

  // ---- late ----
  late_chip: youNick(base({
    phase: 'late', flipped: true, clockEnd: T0 + 14000, captions: roundCaptions('flip'),
    myBet: { placed: false, chips: [] },
    players: SEATS({ nick: { chipsLeft: 1 }, sam: { chipsLeft: 0 }, dana: { chipsLeft: 1 }, lee: { chipsLeft: 0 }, mia: { chipsLeft: 1, placed: true } }),
  })),
  // The e2e's round-1 late at four players: five rows with chip lines (D1: the print must stay when it would be ≥ 170 px)
  late_five: youDana(base({
    phase: 'late', flipped: true, clockEnd: T0 + 19000, myBet: { placed: false, chips: [] }, dealerId: 'p_nick', round: 1,
    players: [player(P.nick, { chipsLeft: 1 }), player(P.sam, { chipsLeft: 0 }), player(P.dana, { chipsLeft: 1 }), player(P.lee, { chipsLeft: 0 })],
    captions: (() => {
      const ch = (id, owner, o = {}) => Object.assign({ id, ownerId: owner, placedBy: owner, blind: true, stolen: false, fromId: null }, o);
      return [
        cap('k1', 'A', 'Same time tomorrow. No peeking.', { chips: [ch('a1', 'p_lee'), ch('a2', 'p_nick')] }),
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
  late_nochip: youDana(base({
    phase: 'late', flipped: true, clockEnd: T0 + 14000, captions: roundCaptions('late'),
    myBet: { placed: true, chips: [] },
    players: SEATS({ nick: { chipsLeft: 1 }, sam: { chipsLeft: 0 }, dana: { chipsLeft: 0, placed: true }, lee: { chipsLeft: 0 }, mia: { chipsLeft: 0, placed: true } }),
  })),

  // ---- reveal ----
  reveal_fake: youNick(base({
    phase: 'reveal', step: 0, flipped: true,
    captions: (() => {
      const l = roundCaptions('reveal');
      Object.assign(l[0], { authorId: 'p_dana', real: false, revealed: true, fooled: 1, fooledChips: 1, points: [{ pid: 'p_dana', pts: 2, why: 'writer' }] });
      return l;
    })(),
  })),
  // C19: Sam's chip sits on Dana's fake — "Dana wrote it. You fell for it."
  reveal_fell: youSam(base({
    phase: 'reveal', step: 0, flipped: true,
    captions: (() => {
      const l = roundCaptions('reveal').map((c) => Object.assign({}, c, { mine: c.key === 'k6' }));
      Object.assign(l[0], { authorId: 'p_dana', real: false, revealed: true, fooled: 1, fooledChips: 1, youFellForIt: true, points: [{ pid: 'p_dana', pts: 2, why: 'writer' }] });
      return l;
    })(),
  })),
  reveal_fake_dealer: youSam(base({
    phase: 'reveal', step: 1, flipped: true,
    captions: (() => {
      const l = roundCaptions('reveal').map((c) => Object.assign({}, c, { mine: c.key === 'k6' }));
      Object.assign(l[0], { authorId: 'p_dana', real: false, revealed: true, points: [{ pid: 'p_dana', pts: 2, why: 'writer' }] });
      Object.assign(l[1], { authorId: 'p_mia', real: false, revealed: true, points: [{ pid: 'p_mia', pts: 4, why: 'writer' }] });
      return l;
    })(),
  })),
  reveal_framed: youNick(base({
    phase: 'reveal', step: 4, flipped: true,
    captions: (() => {
      const l = roundCaptions('reveal');
      Object.assign(l[0], { authorId: 'p_dana', real: false, revealed: true, points: [{ pid: 'p_dana', pts: 2, why: 'writer' }] });
      Object.assign(l[1], { authorId: 'p_mia', real: false, revealed: true, points: [{ pid: 'p_mia', pts: 4, why: 'writer' }] });
      Object.assign(l[2], { authorId: 'p_nick', real: false, revealed: true, points: [] });
      Object.assign(l[5], { authorId: 'p_lee', real: false, revealed: true, points: [{ pid: 'p_lee', pts: 2, why: 'writer' }] });
      Object.assign(l[4], { authorId: 'p_sam', real: false, revealed: true, framed: true, bravos: 4, bravoMine: true,
        points: [{ pid: 'p_sam', pts: 2, why: 'writer' }] });
      return l;
    })(),
  })),
  // Two honors: Dana's fake (A) drew chips from Nick, Sam, Lee and Mia — four people; the real one had one. BEAT THE REAL ONE
  // in ink; not framed (yet). reveal_beat_framed: both honors, each on its own line.
  reveal_beat: youNick(base({
    phase: 'reveal', step: 0, flipped: true,
    captions: (() => {
      const l = roundCaptions('reveal');
      const ch = (id, owner, o = {}) => Object.assign({ id, ownerId: owner, placedBy: owner, blind: true, stolen: false, fromId: null }, o);
      l[0].chips = [ch('ch_1', 'p_sam'), ch('ch_2', 'p_nick'), ch('ch_4', 'p_lee'), ch('ch_6', 'p_mia', { blind: false })];
      l[3].chips = [ch('ch_3', 'p_sam', { placedBy: 'p_dana', stolen: true, fromId: 'p_dana' })];
      l[1].chips = []; l[4].chips = []; l[5].chips = [ch('ch_5', 'p_lee')];
      Object.assign(l[0], { authorId: 'p_dana', real: false, revealed: true, fooled: 4, fooledChips: 4, beatReal: true, youFellForIt: true, points: [{ pid: 'p_dana', pts: 8, why: 'writer' }] });
      return l;
    })(),
  })),
  reveal_beat_framed: youNick(base({
    phase: 'reveal', step: 0, flipped: true,
    captions: (() => {
      const l = roundCaptions('reveal');
      const ch = (id, owner, o = {}) => Object.assign({ id, ownerId: owner, placedBy: owner, blind: true, stolen: false, fromId: null }, o);
      l[0].chips = [ch('ch_1', 'p_sam'), ch('ch_2', 'p_nick'), ch('ch_4', 'p_lee'), ch('ch_6', 'p_mia', { blind: false })];
      l[3].chips = [ch('ch_3', 'p_sam', { placedBy: 'p_dana', stolen: true, fromId: 'p_dana' })];
      l[1].chips = []; l[4].chips = []; l[5].chips = [ch('ch_5', 'p_lee')];
      Object.assign(l[0], { authorId: 'p_dana', real: false, revealed: true, fooled: 4, fooledChips: 4, beatReal: true, framed: true, bravos: 4, bravoMine: true, youFellForIt: true, points: [{ pid: 'p_dana', pts: 8, why: 'writer' }] });
      return l;
    })(),
  })),
  reveal_real: youNick(base({
    phase: 'reveal', step: 3, flipped: true,
    captions: (() => {
      const l = roundCaptions('reveal');
      for (const c of l) { c.revealed = true; c.real = false; }
      l[0].authorId = 'p_dana'; l[1].authorId = 'p_mia'; l[2].authorId = 'p_nick'; l[4].authorId = 'p_sam'; l[5].authorId = 'p_lee';
      Object.assign(l[3], { authorId: 'real', real: true, revealed: true,
        points: [{ pid: 'p_nick', pts: 2, why: 'blind' }, { pid: 'p_sam', pts: 2, why: 'blind' }, { pid: 'p_mia', pts: 1, why: 'late' }] });
      return l;
    })(),
  })),

  // B1: the real caption was the Closed Caption — "The real caption. The Closed Caption." and the line in the strip
  reveal_real_fd: youNick(base({
    phase: 'reveal', step: 1, flipped: true, phaseAt: T0 - 500,
    captions: (() => {
      const l = roundCaptions('reveal');
      for (const c of l) { c.revealed = true; c.real = false; }
      l[0].authorId = 'p_dana'; l[2].authorId = 'p_nick'; l[3].authorId = 'p_sam'; l[4].authorId = 'p_mia'; l[5].authorId = 'p_lee';
      Object.assign(l[1], { authorId: 'real', real: true, revealed: true, wasFaceDown: true,
        points: [{ pid: 'p_lee', pts: 10, why: 'blind_fd' }] });
      return l;
    })(),
  })),
  reveal_real_also: youNick(base({
    phase: 'reveal', step: 3, flipped: true,
    captions: (() => {
      const l = roundCaptions('reveal');
      for (const c of l) { c.revealed = true; c.real = false; }
      l[0].authorId = 'p_dana'; l[1].authorId = 'p_mia'; l[2].authorId = 'p_nick'; l[4].authorId = 'p_sam'; l[5].authorId = 'p_lee';
      Object.assign(l[3], { authorId: 'real', alsoBy: 'p_lee', real: true, revealed: true,
        points: [{ pid: 'p_nick', pts: 2, why: 'blind' }, { pid: 'p_sam', pts: 2, why: 'blind' }, { pid: 'p_mia', pts: 1, why: 'late' }, { pid: 'p_lee', pts: 6, why: 'writer' }] });
      return l;
    })(),
  })),
  reveal_revenge: youSam(base({
    phase: 'reveal', step: 3, flipped: true,
    message: { text: 'Nobody found it. Sam takes four.', at: T0 - 300 },
    captions: (() => {
      const l = roundCaptions('reveal').map((c) => Object.assign({}, c, { mine: c.key === 'k6' }));
      for (const c of l) { c.revealed = true; c.real = false; }
      l[0].authorId = 'p_dana'; l[1].authorId = 'p_mia'; l[2].authorId = 'p_nick'; l[4].authorId = 'p_sam'; l[5].authorId = 'p_lee';
      l[3].chips = [];
      Object.assign(l[3], { authorId: 'real', real: true, revealed: true, points: [{ pid: 'p_sam', pts: 4, why: 'revenge' }] });
      return l;
    })(),
  })),

  // ---- the Frame moment (owner, Dec 27) ----
  // Nick's phone, nothing tapped yet: the headline, the explainer, the round's fakes (C is his own, muted), None at the foot
  frame: youNick(base({
    phase: 'frame', flipped: true, clockEnd: T0 + 17000, frame: { done: ['p_lee'], myVote: null },
    captions: scoresCaptions().map((c) => (c.key === 'k1' ? Object.assign({}, c, { beatReal: false }) : c)),
  })),
  // Nick picked Sam's (D); Lee and Mia have tapped; Sam's own row shows the count; a beat-real row
  frame_picked: youNick(base({
    phase: 'frame', flipped: true, clockEnd: T0 + 9000, frame: { done: ['p_nick', 'p_lee', 'p_mia'], myVote: 'k5' },
    captions: (() => {
      const l = scoresCaptions();
      const ch = (id, owner, o = {}) => Object.assign({ id, ownerId: owner, placedBy: owner, blind: true, stolen: false, fromId: null }, o);
      l[0].chips = [ch('ch_1', 'p_sam'), ch('ch_2', 'p_nick'), ch('ch_4', 'p_lee'), ch('ch_6', 'p_mia', { blind: false })];
      Object.assign(l[0], { fooled: 4, fooledChips: 4, beatReal: true, bravos: 1, youFellForIt: true });
      Object.assign(l[4], { framed: false, bravos: 2, bravoMine: true });
      l[3].chips = [ch('ch_3', 'p_sam', { placedBy: 'p_dana', stolen: true, fromId: 'p_dana' })];
      Object.assign(l[3], { foundBy: ['p_dana'] });
      return l;
    })(),
  })),
  // Framed on the spot: Sam's D reached the majority — the full-width line on Nick's phone …
  frame_framed: youNick(base({
    phase: 'frame', flipped: true, clockEnd: T0 + 6000, frame: { done: ['p_nick', 'p_lee', 'p_mia', 'p_dana'], myVote: 'k5' },
    captions: scoresCaptions().map((c) => (c.key === 'k5' ? Object.assign({}, c, { bravos: 3, bravoMine: true }) : c)),
  })),
  // … and "Your caption is framed." on Sam's, who has not tapped yet (the waiting line names him on the others)
  frame_writer: youSam(base({
    phase: 'frame', flipped: true, clockEnd: T0 + 6000, frame: { done: ['p_nick', 'p_lee', 'p_mia', 'p_dana'], myVote: null },
    captions: scoresCaptions().map((c) => Object.assign({}, c, { mine: c.key === 'k5' }, c.key === 'k5' ? { bravos: 3, bravoMine: false } : {})),
  })),
  frame_sitting_out: youDana(base({
    phase: 'frame', flipped: true, clockEnd: T0 + 12000, frame: { done: ['p_nick'], myVote: null },
    players: SEATS({ dana: { sittingOut: true } }),
    captions: scoresCaptions().filter((c) => c.authorId !== 'p_dana').map((c) => Object.assign({}, c, { framed: false, bravos: 0, bravoMine: false })),
  })),

  // ---- scores ----
  scores: youNick(base({
    phase: 'scores', nextDealerId: 'p_dana', lastRound: false, captions: scoresCaptions(), roundScores: { p_nick: 2, p_sam: 4, p_dana: 3, p_lee: 2, p_mia: 1 },
    players: SEATS({ nick: { score: 16 }, sam: { score: 15 }, dana: { score: 20 }, lee: { score: 8 }, mia: { score: 10 } }),
  })),
  // Two honors on the Scores list: Dana's fake (A) beat the real one (4 people to 1) and is framed too; Sam's (D) is framed only
  scores_beat: youNick(base({
    phase: 'scores', nextDealerId: 'p_dana', lastRound: false, roundScores: { p_nick: 0, p_sam: 2, p_dana: 8, p_lee: 2, p_mia: 0 },
    players: SEATS({ nick: { score: 14 }, sam: { score: 13 }, dana: { score: 25, beatReal: 1 }, lee: { score: 8 }, mia: { score: 9 } }),
    captions: (() => {
      const l = scoresCaptions();
      const ch = (id, owner, o = {}) => Object.assign({ id, ownerId: owner, placedBy: owner, blind: true, stolen: false, fromId: null }, o);
      l[0].chips = [ch('ch_1', 'p_sam'), ch('ch_2', 'p_nick'), ch('ch_4', 'p_lee'), ch('ch_6', 'p_mia', { blind: false })];
      Object.assign(l[0], { fooled: 4, fooledChips: 4, beatReal: true, framed: true, bravos: 4, bravoMine: true, youFellForIt: true, points: [{ pid: 'p_dana', pts: 8, why: 'writer' }] });
      l[3].chips = [ch('ch_3', 'p_sam', { placedBy: 'p_dana', stolen: true, fromId: 'p_dana' })];
      Object.assign(l[3], { foundBy: ['p_dana'], points: [{ pid: 'p_sam', pts: 2, why: 'blind' }] });
      l[1].chips = []; l[4].chips = []; l[5].chips = [ch('ch_5', 'p_lee')];
      for (const c of l) if (!c.real) { c.fooledChips = c.chips.length; c.fooled = new Set(c.chips.map((x) => x.placedBy)).size; }
      return l;
    })(),
  })),
  scores_leave: Object.assign(youNick(base({
    phase: 'scores', nextDealerId: 'p_dana', lastRound: false, captions: scoresCaptions(), roundScores: { p_nick: 2, p_sam: 4, p_dana: 3, p_lee: 2, p_mia: 1 },
    players: SEATS({ nick: { score: 16 }, sam: { score: 15 }, dana: { score: 20 }, lee: { score: 8 }, mia: { score: 10 } }),
  })), { params: 'leave=1' }),
  scores_dealer: youSam(base({
    phase: 'scores', nextDealerId: 'p_dana', lastRound: false, captions: scoresCaptions().map((c) => Object.assign({}, c, { mine: c.key === 'k6' })), roundScores: { p_nick: 2, p_sam: 4, p_dana: 3, p_lee: 2, p_mia: 1 },
    players: SEATS({ nick: { score: 16 }, sam: { score: 15 }, dana: { score: 20 }, lee: { score: 8 }, mia: { score: 10 } }),
  })),
  scores_last: youSam(base({
    phase: 'scores', lap: 2, laps: 2, round: 10, nextDealerId: null, lastRound: true, captions: scoresCaptions().map((c) => Object.assign({}, c, { mine: c.key === 'k6' })), roundScores: { p_nick: 2, p_sam: 4, p_dana: 3, p_lee: 2, p_mia: 1 },
    players: SEATS({ nick: { score: 26 }, sam: { score: 25 }, dana: { score: 30 }, lee: { score: 12 }, mia: { score: 18 } }),
  })),
  // A stolen chip that paid a fake's writer: "· stolen from Dana" on the by-line (Dec 26)
  scores_stolen: youLee(base({
    phase: 'scores', nextDealerId: 'p_dana', lastRound: false, roundScores: { p_nick: 2, p_sam: 4, p_dana: 3, p_lee: 4, p_mia: 1 },
    players: SEATS({ nick: { score: 16 }, sam: { score: 15 }, dana: { score: 20 }, lee: { score: 10 }, mia: { score: 10 } }),
    captions: (() => { const l = scoresCaptions(); l[5].chips = [{ id: 'ch_7', ownerId: 'p_sam', blind: true, stolen: true, fromId: 'p_dana' }]; l[5].fooled = 1; return l; })(),
  })),
  scores_three: youNick(base({
    phase: 'scores', nextDealerId: 'p_dana', lastRound: false, roundScores: { p_nick: 2, p_sam: 4, p_dana: 3 },
    players: [player(P.nick, { score: 16 }), player(P.sam, { score: 15 }), player(P.dana, { score: 20 })],
    captions: scoresCaptions().filter((c) => ['k1', 'k2', 'k3', 'k4'].includes(c.key)).map((c) => (c.key === 'k2' ? Object.assign({}, c, { authorId: 'p_sam' })
      : c.real ? Object.assign({}, c, { foundBy: ['p_nick', 'p_dana'], points: c.points.filter((p) => p.pid !== 'p_mia'), chips: c.chips.filter((ch) => ch.ownerId !== 'p_mia') }) : c)),   // F8: seated players only
  })),
  // Round 4 of the e2e: four seated, three fakes (the real caption merged), one framed with Bravo, nobody found it
  scores_merged: youLee(base({
    phase: 'scores', round: 4, nextDealerId: null, lastRound: true, dealerId: 'p_lee', roundScores: { p_nick: 6, p_sam: 0, p_dana: 4, p_lee: 10 },
    players: [player(P.nick, { score: 26 }), player(P.sam, { score: 18 }), player(P.dana, { score: 18 }), player(P.lee, { score: 11 })],
    captions: (() => { const l = scoresCaptions().filter((c) => ['k1', 'k3', 'k4', 'k5'].includes(c.key)); l[0].framed = true; l[0].bravos = 2; l[2].chips = []; l[2].foundBy = []; l[2].takenFrom = []; l[2].points = [{ pid: 'p_lee', pts: 4, why: 'revenge' }]; l[3].chips = [{ id: 'ch_6', ownerId: 'p_lee', placedBy: 'p_nick', blind: true, stolen: true, fromId: 'p_nick' }]; return l; })(),
  })),
  scores_four: youDana(base({
    phase: 'scores', nextDealerId: 'p_dana', lastRound: false, roundScores: { p_nick: 2, p_sam: 4, p_dana: 3, p_lee: 0 },
    players: [player(P.nick, { score: 16 }), player(P.sam, { score: 15 }), player(P.dana, { score: 20 }), player(P.lee, { score: 7 })],
    // F8: four seated, so the real caption's finders and points name seated players only (Mia is not at this table)
    captions: scoresCaptions().filter((c) => ['k1', 'k2', 'k3', 'k4', 'k5'].includes(c.key)).map((c) => (c.key === 'k2' ? Object.assign({}, c, { authorId: 'p_lee' })
      : c.real ? Object.assign({}, c, { foundBy: ['p_nick', 'p_dana'], points: c.points.filter((p) => p.pid !== 'p_mia'), chips: c.chips.filter((ch) => ch.ownerId !== 'p_mia') }) : c)),
  })),

  // ---- ending (three screens: the verdicts · the framed step / the vote · the last screen) ----
  ...(() => {
    const ending = {
      winnerIds: ['p_dana'],
      standings: [
        { pid: 'p_dana', score: 31, fooled: 6, fooledPeople: 5, beatReal: 2, finish: 1, best: { caption: 'We lost the dog to a rival show.', fooled: 4, chips: 5, cartoonId: 565, round: 7 } }, { pid: 'p_nick', score: 27, fooled: 5, beatReal: 1, finish: 2 },
        { pid: 'p_sam', score: 24, fooled: 4, finish: 3 }, { pid: 'p_mia', score: 18, fooled: 2, finish: 4 }, { pid: 'p_lee', score: 12, fooled: 1, finish: 5 },
      ],
      verdicts: [
        { pid: 'p_dana', rating: 1420, delta: 32, title: 'Candidate', line: 'Dana is wasted on this table.', provisional: false },
        { pid: 'p_nick', rating: 1316, delta: 10, title: null, line: 'Nick? Meh.', provisional: false },
        { pid: 'p_sam', rating: 1288, delta: -4, title: null, line: 'Sam peaked in round two.', provisional: false },
        { pid: 'p_mia', rating: 1190, delta: -11, title: null, line: 'Mia bet with her heart.', provisional: false },
        { pid: 'p_lee', rating: 1104, delta: -15, title: null, line: 'Lee was there.', provisional: true },
      ],
      framed: [
        { cartoonId: 878, image: 'card_878.jpg', caption: 'Nobody told him the Nobel was a banquet.', authorId: 'p_sam', author: 'Sam', votes: 2, myVote: false, table: ['Nick', 'Dana', 'Lee', 'Mia'], at: T0 - 1800000 },
        { cartoonId: 565, image: 'card_565.jpg', caption: 'We lost the dog to a rival show.', authorId: 'p_dana', author: 'Dana', votes: 1, myVote: true, table: ['Nick', 'Sam', 'Lee', 'Mia'], at: T0 - 600000 },
      ],
      nightWinner: null, nightWinners: [],
    };
    const one = [ending.framed[0]];
    const win = (f) => ({ cartoonId: f.cartoonId, image: f.image, caption: f.caption, author: f.author, table: f.table, at: f.at });
    const g = (step, extra = {}) => youNick(base(Object.assign({
      phase: 'ending', step, cartoon: null, round: 10, lap: 2, laps: 2, gameNo: 1,
      players: SEATS({ nick: { score: 27, fooled: 5 }, sam: { score: 24, fooled: 4 }, dana: { score: 31, fooled: 6 }, lee: { score: 12, fooled: 1 }, mia: { score: 18, fooled: 2 } }),
      ending,
    }, extra)));
    return {
      // Screen 1: the verdicts, with the standings folded in (B33) and the winner's best fake (B32b)
      ending_verdicts: g(0),
      ending_verdicts_guest: Object.assign({}, g(0), { you: 'p_lee' }),
      ending_verdicts_shared: g(0, { ending: Object.assign({}, ending, { winnerIds: ['p_dana', 'p_nick'] }) }),
      // Screen 2: the vote while it is open (B30a: there is no closed state) — or the one framed caption (B31)
      ending_vote_open: g(2, { ending: Object.assign({}, ending, { voteOpen: true, voteEnds: T0 + 31000, framed: ending.framed.map((f) => Object.assign({}, f, { votes: 0 })) }),
        players: SEATS({ nick: { voted: true }, sam: { voted: false }, dana: { voted: false }, lee: { voted: true }, mia: { voted: true } }) }),
      ending_vote_last: Object.assign({}, g(2, { ending: Object.assign({}, ending, { voteOpen: true, voteEnds: T0 + 9000, framed: ending.framed.map((f) => Object.assign({}, f, { votes: 0, myVote: false })) }),
        players: SEATS({ nick: { voted: true }, sam: { voted: true }, dana: { voted: true }, lee: { voted: false }, mia: { voted: true } }) }), { you: 'p_lee' }),
      ending_framed_one: g(2, { ending: Object.assign({}, ending, { framed: one, nightWinners: [win(one[0])], nightWinner: win(one[0]) }) }),
      // The vote just closed at step 2: the phone already shows the last screen while the host's phone moves on (B30a)
      ending_vote_closed: g(2, { ending: Object.assign({}, ending, { voteOpen: false, nightWinners: [win(ending.framed[0])], nightWinner: win(ending.framed[0]) }) }),
      // Screen 3: the Caption of the Night with its tally, shared, a single frame (B31), none, and the no-votes case
      ending_night: g(3, { ending: Object.assign({}, ending, { nightWinners: [win(ending.framed[0])], nightWinner: win(ending.framed[0]) }) }),
      ending_night_guest: Object.assign({}, g(3, { ending: Object.assign({}, ending, { nightWinners: [win(ending.framed[0])], nightWinner: win(ending.framed[0]) }) }), { you: 'p_dana' }),
      ending_night_shared: g(3, { ending: Object.assign({}, ending, { framed: ending.framed.map((f) => Object.assign({}, f, { votes: 2 })), nightWinners: ending.framed.map(win), nightWinner: win(ending.framed[0]) }) }),
      ending_night_single: g(3, { ending: Object.assign({}, ending, { framed: one.map((f) => Object.assign({}, f, { votes: 0 })), nightWinners: [win(one[0])], nightWinner: win(one[0]) }) }),
      ending_night_none: g(3, { ending: Object.assign({}, ending, { framed: [], nightWinners: [], nightWinner: null }) }),
      ending_night_novotes: g(3, { ending: Object.assign({}, ending, { framed: ending.framed.map((f) => Object.assign({}, f, { votes: 0, myVote: false })), nightWinners: [], nightWinner: null }) }),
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
        cap('k1', 'A', 'He said the proof would be short.'),
        cap('k2', 'B', 'The trophy is for the equation. The cane is for the lecture.'),
        cap('k3', null, null, { faceDown: true }),
        cap('k4', 'C', 'Bear with me. The proof is only forty minutes.'),
        cap('k5', 'D', 'Nobody told him the Nobel was a banquet.'),
        cap('k6', 'E', 'He insists the orchestra is in the wrong key.', { mine: true }),
        cap('k7', 'F', 'The committee asked for one slide. He brought a cane.'),
        cap('k8', 'G', 'Applause is not peer review.'),
        cap('k9', 'H', 'They played him off at the second lemma and he kept going.'),
      ];
      if (stage === 'read') return l;
      const ch = (id, owner, o = {}) => Object.assign({ id, ownerId: owner, placedBy: owner, blind: true, stolen: false, fromId: null }, o);
      l[0].chips = [ch('e1', 'p_sam'), ch('e2', 'p_omar')];
      l[1].chips = [ch('e3', 'p_lee'), ch('e4', 'p_lee')];
      l[2].chips = [ch('e5', 'p_june'), ch('e6', 'p_theo'), ch('e7', 'p_mia')];
      l[3].chips = [ch('e8', 'p_nick'), ch('e9', 'p_dana'), ch('e10', 'p_june')];
      l[4].chips = [ch('e11', 'p_mia'), ch('e12', 'p_theo')];
      l[6].chips = [ch('e13', 'p_sam')];
      l[7].chips = [ch('e14', 'p_omar')];
      if (stage === 'late') {
        l[2].text = 'Merry Christmas. The tree is on the list too.';
        l[3].chips[1] = ch('e9', 'p_sam', { stolen: true, fromId: 'p_dana' });   // Sam (dealer) took Dana's chip
        l[8].chips = [ch('e15', 'p_nick', { blind: false })];
      }
      if (stage === 'scores') {
        l[2].text = 'Merry Christmas. The tree is on the list too.';
        l[3].chips[1] = ch('e9', 'p_sam', { stolen: true, fromId: 'p_dana' });
        l[8].chips = [ch('e15', 'p_nick', { blind: false })];
        const by = { k1: 'p_dana', k2: 'p_nick', k3: 'p_mia', k5: 'p_sam', k6: 'p_omar', k7: 'p_lee', k8: 'p_june', k9: 'p_theo' };
        for (const c of l) { c.revealed = true; c.real = false; if (by[c.key]) c.authorId = by[c.key]; }
        Object.assign(l[3], { authorId: 'real', real: true, points: [{ pid: 'p_nick', pts: 2, why: 'blind' }, { pid: 'p_sam', pts: 2, why: 'blind' }, { pid: 'p_june', pts: 2, why: 'blind' }, { pid: 'p_dana', pts: 1, why: 'returned' }] });
        l[0].bravos = 2; l[2].framed = true; l[2].bravos = 5; l[2].bravoMine = true;
        for (const c of l) if (!c.real) { c.fooledChips = c.chips.length; c.fooled = new Set(c.chips.map((x) => x.placedBy)).size; }
        Object.assign(l[3], { foundBy: ['p_nick', 'p_dana', 'p_june'], takenFrom: [{ chipId: 'e9', fromId: 'p_dana', byId: 'p_sam' }], points: [{ pid: 'p_nick', pts: 2, why: 'blind' }, { pid: 'p_sam', pts: 2, why: 'blind' }, { pid: 'p_june', pts: 2, why: 'blind' }, { pid: 'p_nick', pts: 1, why: 'late' }] });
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
      late_eight: youOmar(g8({ phase: 'late', flipped: true, clockEnd: T0 + 14000, captions: caps8('late'), myBet: { placed: false, chips: [] },
        players: seats8(Object.fromEntries(E.map((p) => [p.id, { placed: p.id !== 'p_omar' && p.id !== 'p_dana', chipsLeft: ['p_omar', 'p_dana', 'p_june'].includes(p.id) ? 1 : 0 }]))) })),
      scores_eight: youOmar(g8({ phase: 'scores', nextDealerId: 'p_dana', lastRound: false, captions: caps8('scores'),
        roundScores: { p_nick: 3, p_sam: 4, p_dana: 5, p_lee: 0, p_mia: 6, p_omar: 2, p_june: 2, p_theo: 2 },
        players: seats8({ p_nick: { score: 17 }, p_sam: { score: 15 }, p_dana: { score: 22 }, p_lee: { score: 6 }, p_mia: { score: 15 }, p_omar: { score: 14 }, p_june: { score: 5 }, p_theo: { score: 10 } }) })),
    };
  })(),
};

export const cartoons = { CARTOON_878, CARTOON_1007, CARTOON_565, CARTOON_1135 };
export const table = { P, player, cap, base, SEATS, roundCaptions, T0 };
export default fixtures;
