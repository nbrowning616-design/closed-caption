// engine.js — Closed Caption's game, as a pure state machine.
//
//   createGame(opts)            → game
//   apply(game, action, now)    → game   (mutated; game.error = null | message, game.changed = bool)
//   viewFor(game, pid, now)     → the View in PROTOCOL.md (no other phone's secrets)
//   nextDeadline(game, now)     → { at, action } | null   (the server sets one timeout per room from this)
//   isOver(game)
//
// No sockets, no timers, no clock of its own: the server passes `now` and fires the timer actions
// ({type:'tick'}, {type:'clock_end', which}). Randomness is mulberry32 seeded from game.seed, so a game replays.
'use strict';
const Deck = require('./deck');
const Rating = require('./rating');
const { polish } = require('./polish');
const { norm } = require('./store');

const PHASES = ['lobby', 'write', 'read', 'bets', 'drop', 'steal', 'stolen', 'flip', 'late', 'reveal', 'frame', 'scores', 'ending'];
const TIMERS = [60, 120, 180, 0];                       // 0 = no timer
const LENGTHS = { once: 1, twice: 2, to20: null };
const MIN_PLAYERS = 3, MAX_PLAYERS = 8, CHIPS = 2, CAPTION_MAX = 100, TARGET = 20;
const MAX_SEATS = MAX_PLAYERS * 2;                        // S8: seated + departed rows between round boundaries (gone seats are pruned at the next deal)
const FACE_DOWN_REAL = 0.15;                             // the real caption is the Closed Caption in ~15% of rounds
const BETS_MS = 30000, LATE_MS = 20000, MORE_MS = 20000;
const FRAME_MS = 20000;                                   // the Frame moment (owner, Dec 27): 20 s, ended early when everyone has tapped or passed
const BETS_MAX_MS = 50000, BETS_PER_CAPTION_MS = 5000, BETS_BASE_CAPTIONS = 5;   // B7: 30 s for up to five captions, +5 s each beyond, capped at 50 s
const betsMsFor = (n) => Math.min(BETS_MAX_MS, BETS_MS + BETS_PER_CAPTION_MS * Math.max(0, (Number(n) || 0) - BETS_BASE_CAPTIONS));
const BIG_TABLE = 6;                                     // B14: at six or more seated the lobby's default length is Once around
const TO20_EST_ROUNDS = 6;                               // B14: the estimate's round count for First to 20 (what the client used)
const BEAT_DROP_MS = 1500, BEAT_FLIP_MS = 2400, HOLD_STOLEN_MS = 2500;
const AWAY_WAIT_MS = 12000;                              // a phone that's off is waited on this long in the betting, not a whole clock
const AWAY_WAIT_WRITE_MS = 25000;                        // R14: longer during the writing (an iOS app switch is longer than 12 s)
const DEALER_AWAY_MS = Number(process.env.DEALER_AWAY_MS) > 0 ? Number(process.env.DEALER_AWAY_MS) : 120000;   // the dealer's socket closed this long → the host may move on (env: tests only)
const GONE_MS = 15 * 60000;                              // disconnected this long → gone (seat freed, host passes)
const VOTE_MS = 45000;                                   // R7: Caption of the Night vote closes after this, or when everyone has voted
const FULL_RATING_ROUNDS = 8;                            // rating.js: a short game moves the rating less
const BETTING = new Set(['bets', 'late']);
const CLOCKED = new Set(['bets', 'late', 'frame']);      // phases a clock ends, and an off phone is waited on only so long
const IN_ROUND = new Set(['write', 'read', 'bets', 'drop', 'steal', 'stolen', 'flip', 'late', 'reveal', 'frame', 'scores']);
const CAPTIONS_SHOWN = new Set(['read', 'bets', 'drop', 'steal', 'stolen', 'flip', 'late', 'reveal', 'frame', 'scores']);
const BRAVO_PHASES = new Set(['reveal', 'frame', 'scores']);   // the Frame moment (Dec 27) is the one place the client offers it; reveal and scores still accept it (old clients)

/* ── randomness ── */
function hashSeed(s) {
  let h = 0x811c9dc5;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0 || 1;
}
// mulberry32, with its state kept on the game so a sealed copy picks up where it left off
function rand(game) {
  game.rngState = (game.rngState + 0x6D2B79F5) | 0;
  let t = game.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rngOf = (game) => () => rand(game);
function shuffle(game, list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(game) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ── small helpers ── */
// What the table calls a player: the disambiguated first name (R15), set by assignDisplayNames
const firstName = (p) => (p && p.displayName) || String((p && p.name) || '').trim().split(/\s+/)[0] || 'Someone';
const player = (game, pid) => game.players.find(p => p.id === pid) || null;
const seated = (p) => !!p && !p.gone;
// Seated and in this round (a late joiner sits out the round they arrived in)
const active = (game, p) => seated(p) && p.fromRound <= game.round;
const activePlayers = (game) => game.players.filter(p => active(game, p));
// A phone that is on, or only just went off (a short grace, never the whole clock; longer while writing, R14)
const awayWait = (game) => (game.phase === 'write' ? AWAY_WAIT_WRITE_MS : AWAY_WAIT_MS);
const on = (p, now, game) => p.connected || (!!p.disconnectedAt && now - p.disconnectedAt < (game ? awayWait(game) : AWAY_WAIT_MS));
const offFor = (p, now) => (p.connected || !p.disconnectedAt ? 0 : now - p.disconnectedAt);
const majority = (n) => Math.floor(n / 2) + 1;
const say = (game, text, now) => { game.message = { text, at: now }; };
const chipsOf = (game, pid) => game.chips.filter(c => c.placedBy === pid);
const chipsLeft = (game, pid) => Math.max(0, CHIPS - chipsOf(game, pid).length);
const realCaption = (game) => game.captions.find(c => c.authorId === 'real') || null;
const captionByKey = (game, key) => game.captions.find(c => c.key === key) || null;
const fail = (game, msg) => { game.error = msg; return game; };
// The steps that wait on the dealer's one button
const DEALER_PHASES = new Set(['read', 'steal', 'stolen', 'flip', 'reveal', 'scores']);
// The ending's steps 0–2 are the host's one button (REVIEW4_ENG S1): there the host is the "dealer" the table may wait on
const endingWaitsOnHost = (game) => game.phase === 'ending' && game.step < 3;
// Whose one button the table is waiting on right now: the dealer in the dealer's steps, the host in the ending; else null
const waitedOnId = (game) => (endingWaitsOnHost(game) ? game.hostId : DEALER_PHASES.has(game.phase) && !(game.phase === 'flip' && game.flipped) ? game.dealerId : null);
const dealerAway = (game, now) => {
  const id = waitedOnId(game);
  if (!id) return false;
  const d = player(game, id);
  return !d || d.gone || offFor(d, now) >= DEALER_AWAY_MS;
};
// Whose phone gets "Move on without <dealer>": the host's; when the host is that dealer (or off too), or the host is the
// one away in the ending, the first seated phone that is on, in seat order
function moverId(game, now) {
  if (!dealerAway(game, now)) return null;
  const away = waitedOnId(game);
  const host = player(game, game.hostId);
  if (host && host.id !== away && host.connected) return host.id;
  const p = game.players.find(x => seated(x) && x.connected && x.id !== away);
  return p ? p.id : null;
}

/* ── create ── */
function createGame(opts = {}) {
  const now = opts.now || Date.now();
  const seed = opts.seed !== undefined ? String(opts.seed) : String(now) + Math.random();
  return {
    v: 1,
    code: String(opts.code || 'TEST').toUpperCase(),
    seed, rngState: hashSeed(seed),
    createdAt: now, lastActivity: now,
    settings: { timer: 120, length: 'twice', deck: 'standard', ...(opts.settings || {}) },
    hostId: null, dealerId: null, dealerSeat: -1,
    phase: 'lobby', step: 0, phaseAt: now,
    round: 0, lap: 0, laps: 2, gameNo: 0,
    players: [],
    cartoon: null, usedCardIds: [], deckProgress: 0,
    subs: {}, skips: [],
    timerEnd: null, timerPaused: false, clockEnd: null, moreTimeUsed: false,
    captions: [], chips: [], chipN: 0, keyN: 0,
    placed: {}, lateDone: {}, frameDone: {}, stolen: null, flipped: false,
    eye: null,              // C7: { chipId, fromId, captionKey } the dealer is eyeing during `steal`; cleared by the commit
    steals: [],             // C8: [{ round, dealerId, fromId }] this game's steals, oldest first
    revealOrder: [], revealPos: -1, roundScores: {},
    framedTonight: [], finaleVotes: {}, ending: null, ratingSnap: {},
    message: null, cids: [], recycleSaid: false,
    lengthChosen: !!(opts.settings && opts.settings.length),    // B14: the host picked a length in this lobby (or the game was made with one); the six-or-more default never overrides it
    lengthAuto: false,      // B14: the engine set Once around for a big table; it reverts if the table shrinks before Start
    lastGame: null,         // B16: { winnerNames, nightWinner } after Play again, until Start
    best: {},               // B32(b)/C32: pid → { caption, fooled (people), chips, cartoonId, round }, each player's fake that fooled the most people this game
    dealerAwayNow: false,   // kept on the game so the moment the dealer counts as away is a change (and is broadcast)
    error: null, changed: false,
  };
}

/* ── apply ── */
const HANDLERS = {
  join, connect, disconnect, leave, remove, settings: changeSettings, start,
  caption, skip, bet, more_time: moreTime, steal, steal_eye: stealEye, next, pass, bravo, frame_none: frameNone, finale_vote: finaleVote, move_on: moveOn,
  play_again: playAgain, tick: () => {}, clock_end: clockEnd,
};

function apply(game, action, now = Date.now()) {
  game.error = null;
  game.changed = false;
  const h = action && HANDLERS[action.type];
  if (!h) return fail(game, 'Unknown action.');
  const before = JSON.stringify(stateTag(game));
  h(game, action, now);
  if (!game.error) {
    settle(game, now);
    game.changed = JSON.stringify(stateTag(game)) !== before;
    if (game.changed && action.type !== 'tick') game.lastActivity = now;
  }
  return game;
}
// What "changed" means (anything a view could show)
function stateTag(game) {
  const { error, changed, lastActivity, cids, rngState, players, usedCardIds, ...rest } = game;
  rest.players = players.map(({ seen, career, ...p }) => p);   // the seen lists only change on a deal, which changes the cartoon anyway
  return rest;
}

/* ── seats ── */
function join(game, a, now) {
  if (game.phase === 'ending') return fail(game, 'That game is ending. Ask for a new one.');
  if (game.players.some(p => p.id === a.pid)) return fail(game, 'Already seated.');
  if (game.players.filter(seated).length >= MAX_PLAYERS) return fail(game, 'That table is full.');
  if (game.players.length >= MAX_SEATS) return fail(game, 'That table is full.');   // S8: join/leave churn cannot grow the array past 16 before the next deal
  const name = cleanName(a.name);
  if (!name) return fail(game, 'Enter your name.');
  const scores = game.players.filter(seated).map(p => p.score);
  const lowest = game.phase === 'lobby' || !scores.length ? 0 : Math.min(...scores);
  const p = {
    id: a.pid, name, displayName: name, color: freeColor(game), score: lowest, fooled: 0, fooledPeople: 0, beatReal: 0, gamesHere: 0,
    connected: true, disconnectedAt: null, gone: false,
    seen: cleanSeen(a.seen), career: cleanCareer(a.career),
    fromRound: game.phase === 'lobby' ? 0 : game.round + 1,   // mid-game: in from the next round
    joinedAt: now,
  };
  game.players.push(p);
  assignDisplayNames(game);
  if (!game.hostId) game.hostId = p.id;
  if (game.phase !== 'lobby') {
    game.ratingSnap[p.id] = Rating.snapshot([{ id: p.id, name, ...(p.career || {}) }])[p.id];
    say(game, `${firstName(p)} has joined, level with last place.`, now);
  }
  recolorLobby(game);
}
const NAME_MAX = 20;
// Text hygiene (REVIEW_ENG 19): NFC; every format character out (bidi controls and isolates, zero-width, word joiner, BOM,
// the Tags block, soft hyphen); runs of combining marks capped at 2 (no Zalgo); then counted in code points, never UTF-16 units
function cleanText(s, max, collapseSpace = true) {
  let t = String(s || '').normalize('NFC')
    .replace(/[^\u200D\P{Cf}]|[\u{E0000}-\u{E007F}]/gu, '')          // format characters (Cf covers 200B–200F, 202A–202E, 2060–2069, FEFF, 061C, 180E, tags), except…
    .replace(/(?<!\p{Extended_Pictographic}\uFE0F?)\u200D|\u200D(?!\p{Extended_Pictographic})/gu, '')   // …a ZWJ between two pictographs (👨‍👩‍👧, 🏳️‍🌈 stay whole; REVIEW2_ENG 14)
    .replace(/[\n\r]+/g, ' ')                                      // line breaks → one space (a pasted caption)
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')                 // other controls out
    .replace(/(\p{M}{2})\p{M}+/gu, '$1');                          // at most two combining marks in a row
  t = collapseSpace ? t.replace(/\s+/g, ' ').trim() : t.trim();
  const cps = [...t];
  if (cps.length > max) t = cps.slice(0, max).join('').trim();
  return t.replace(/^\p{M}+/u, '');                               // never start on a combining mark (it would climb onto the UI)
}
const cleanName = (s) => cleanText(s, NAME_MAX);
const cpLength = (s) => [...String(s || '')].length;
// R15: what the table calls each player. First names alone; when two share one, "Sam B." (a second word was given) or
// "Sam", "Sam 2", "Sam 3"; anything still colliding gets a number. Recomputed whenever the seats change, in seat order.
function assignDisplayNames(game) {
  const parts = game.players.map(p => { const w = String(p.name).trim().split(/\s+/); return { p, first: w[0], initial: w[1] ? [...w[1]][0].toUpperCase() : null }; });
  const byFirst = new Map();
  for (const x of parts) { const k = x.first.toLowerCase(); if (!byFirst.has(k)) byFirst.set(k, []); byFirst.get(k).push(x); }
  const used = new Set();
  for (const x of parts) {
    const group = byFirst.get(x.first.toLowerCase());
    let want = x.first;
    if (group.length > 1) {
      if (x.initial) want = `${x.first} ${x.initial}.`;
      else { const plain = group.filter(y => !y.initial); const i = plain.indexOf(x); if (i > 0) want = `${x.first} ${i + 1}`; }
    }
    let name = want;
    for (let k = 2; used.has(name.toLowerCase()); k++) name = `${want} ${k}`;
    used.add(name.toLowerCase());
    x.p.displayName = name;
  }
}
function freeColor(game) {
  const used = new Set(game.players.map(p => p.color));
  for (let c = 0; c < MAX_PLAYERS; c++) if (!used.has(c)) return c;
  return game.players.length % MAX_PLAYERS;
}
// In the lobby the colors follow the seats; once play starts a color stays with its player
const recolorLobby = (game) => { if (game.phase === 'lobby') game.players.forEach((p, i) => { p.color = i; }); };
function cleanSeen(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter(x => Number.isInteger(x) && Deck.byId(x)))].slice(-2000);   // known cards only (caps the room's size)
}
function cleanCareer(c) {
  if (!c || typeof c !== 'object') return null;
  return {
    rating: Rating.validRating(c.rating) ? c.rating : null,
    games: Rating.validGames(c.games) ? c.games : 0,
    seenLines: Rating.cleanSeenLines(c.seenLines) || [],
  };
}

function connect(game, a, now) {
  const p = player(game, a.pid);
  if (!p) return fail(game, 'Not at this table.');
  if (p.gone && game.phase !== 'lobby') p.fromRound = Math.max(p.fromRound, game.round + 1);   // back after being gone: next round
  if (p.gone && game.players.filter(x => seated(x) && x.id !== p.id).length >= MAX_PLAYERS) return fail(game, 'That table is full.');
  p.connected = true; p.disconnectedAt = null; p.gone = false;
  if (game.phase === 'write' && game.timerPaused) { game.timerPaused = false; game.timerEnd = now + game.settings.timer * 1000; }   // R14: the clock resumes, fresh
  if (a.seen) p.seen = cleanSeen([...(p.seen || []), ...a.seen]);
  if (a.career) p.career = cleanCareer(a.career);
}
function disconnect(game, a, now) {
  const p = player(game, a.pid);
  if (!p) return fail(game, 'Not at this table.');
  if (!p.connected) return;
  p.connected = false; p.disconnectedAt = now;
}
function leave(game, a, now) {
  const p = player(game, a.pid);
  if (!p) return fail(game, 'Not at this table.');
  if (game.phase === 'lobby') game.players = game.players.filter(x => x.id !== p.id);
  else { p.connected = false; p.disconnectedAt = p.disconnectedAt || now; p.gone = true; say(game, `${firstName(p)} has left the table.`, now); }   // the score stays; the seat no longer deals
  assignDisplayNames(game);
  recolorLobby(game);
}
function remove(game, a, now) {
  if (a.by !== game.hostId) return fail(game, 'Only the host can do that.');
  if (game.phase !== 'lobby') return fail(game, 'Players can be removed in the lobby only.');
  if (a.pid === game.hostId) return fail(game, 'The host stays.');
  if (!player(game, a.pid)) return fail(game, 'Not at this table.');
  game.players = game.players.filter(x => x.id !== a.pid);
  assignDisplayNames(game);
  recolorLobby(game);
}

/* ── lobby ── */
function changeSettings(game, a) {
  if (a.pid !== game.hostId) return fail(game, 'Only the host changes the settings.');
  if (game.phase !== 'lobby') return fail(game, 'Settings change in the lobby only.');
  if (a.timer !== undefined) { if (!TIMERS.includes(a.timer)) return fail(game, 'Not a timer setting.'); game.settings.timer = a.timer; }
  if (a.length !== undefined) { if (typeof a.length !== 'string' || !Object.hasOwn(LENGTHS, a.length)) return fail(game, 'Not a length setting.'); game.settings.length = a.length; game.lengthChosen = true; game.lengthAuto = false; }
  if (a.deck !== undefined) { if (!Deck.DECKS.includes(a.deck)) return fail(game, 'Not a deck setting.'); game.settings.deck = a.deck; }
}
function start(game, a, now) {
  if (a.pid !== game.hostId) return fail(game, 'Only the host starts the game.');
  if (game.phase !== 'lobby') return fail(game, 'The game has started.');
  if (game.players.filter(seated).length < MIN_PLAYERS) return fail(game, 'Closed Caption needs three players.');
  defaultLength(game);
  game.lastGame = null;
  game.gameNo++;
  game.round = 0; game.lap = 1; game.laps = LENGTHS[game.settings.length];
  game.usedCardIds = []; game.cartoon = null; game.framedTonight = []; game.finaleVotes = {}; game.ending = null; game.best = {}; game.steals = [];
  for (const p of game.players) { p.score = 0; p.fooled = 0; p.fooledPeople = 0; p.beatReal = 0; p.fromRound = 0; }
  game.ratingSnap = Rating.snapshot(game.players.map(p => ({ id: p.id, name: p.name, ...(p.career || {}) })));
  game.dealerSeat = Math.max(0, game.players.findIndex(p => p.id === game.hostId));
  game.dealerId = game.players[game.dealerSeat].id;
  deal(game, now);
}

/* ── the round ── */
function setPhase(game, phase, now, step = 0) {
  game.phase = phase; game.step = step; game.phaseAt = now;
}
function plannedRounds(game) {
  const n = Math.max(MIN_PLAYERS, game.players.filter(seated).length);
  return game.laps ? game.laps * n : FULL_RATING_ROUNDS;
}
// B14: in the lobby, six or more seated → Once around by default; back to Twice under six. A host who chose is left alone.
function defaultLength(game) {
  if (game.phase !== 'lobby' || game.lengthChosen) return;
  const n = game.players.filter(seated).length;
  if (n >= BIG_TABLE && game.settings.length === 'twice') { game.settings.length = 'once'; game.lengthAuto = true; }
  else if (n < BIG_TABLE && game.lengthAuto && game.settings.length === 'once') { game.settings.length = 'twice'; game.lengthAuto = false; }
}
// B14: the lobby's length estimate, in minutes: rounds × (timer + 1.5 min + 20 s × players), to the nearest 5, at least 5
function estimateMin(game) {
  const n = Math.max(MIN_PLAYERS, game.players.filter(seated).length);
  const laps = LENGTHS[game.settings.length];
  const rounds = laps ? laps * n : TO20_EST_ROUNDS;
  const timer = game.settings.timer ? game.settings.timer / 60 : 2;
  return Math.max(5, Math.round((rounds * (timer + 1.5 + n / 3)) / 5) * 5);
}
function deal(game, now, sameRound = false) {
  if (!sameRound) game.round++;
  game.deckProgress = plannedRounds(game) > 1 ? (game.round - 1) / (plannedRounds(game) - 1) : 0;
  const card = Deck.pick(game, rngOf(game));
  if (!card) { game.usedCardIds = []; game.cartoon = Deck.pick(game, rngOf(game)); } else game.cartoon = card;   // the whole deck used: start over
  if (game.cartoon) {
    const here = game.players.filter(seated);
    const recycled = !card || (here.length > 0 && here.every(p => p.seen.includes(game.cartoon.id)));
    if (recycled && !game.recycleSaid) { game.recycleSaid = true; say(game, 'You’ve seen most of the deck. Some cartoons may return.', now); }
    game.usedCardIds.push(game.cartoon.id);
    for (const p of here) if (!p.seen.includes(game.cartoon.id)) p.seen.push(game.cartoon.id);
  }
  game.subs = {}; game.skips = [];
  game.captions = []; game.chips = []; game.placed = {}; game.lateDone = {}; game.frameDone = {}; game.stolen = null; game.eye = null; game.flipped = false;
  game.revealOrder = []; game.revealPos = -1; game.roundScores = {};
  game.clockEnd = null; game.moreTimeUsed = false;
  game.timerEnd = game.settings.timer ? now + game.settings.timer * 1000 : null;
  game.timerPaused = false;
  setPhase(game, 'write', now);
}

function caption(game, a, now) {
  const p = player(game, a.pid);
  if (game.phase !== 'write') return fail(game, 'The writing is over.');
  if (!active(game, p)) return fail(game, 'You are in from the next round.');
  if (game.subs[a.pid] !== undefined) return fail(game, 'You already sent one.');
  const text = String(a.text || '').trim();
  if (!text) return fail(game, 'Write a caption first.');
  // R6: the limit is on the text as typed (the server passes it as `raw`); what polish adds never counts
  if (cpLength(a.raw !== undefined ? String(a.raw).trim() : text) > CAPTION_MAX) return fail(game, `Captions are ${CAPTION_MAX} characters at most.`);
  if (cpLength(text) > CAPTION_MAX + 20) return fail(game, `Captions are ${CAPTION_MAX} characters at most.`);   // polish can add a little; never a lot
  // R3: a match with another player's caption is refused with no other hint; a match with the real one is accepted (merged
  // at endWriting), because a refusal would tell the writer which caption is real
  const realNorm = norm(game.cartoon.correct), mine = norm(text);
  const others = Object.values(game.subs).map(norm).filter(n => n !== realNorm);   // a second match with the real one merges too
  if (mine !== realNorm && others.includes(mine)) return fail(game, 'Someone already wrote that one. Try another.');
  game.subs[a.pid] = text;
}
function skip(game, a, now) {
  if (game.phase !== 'write') return fail(game, 'Too late to skip.');
  if (!active(game, player(game, a.pid))) return fail(game, 'You are in from the next round.');
  const want = typeof a.on === 'boolean' ? a.on : !game.skips.includes(a.pid);   // R2: set; toggle only when `on` is absent
  game.skips = want ? [...new Set([...game.skips, a.pid])] : game.skips.filter(x => x !== a.pid);
  const need = skipNeeded(game);
  if (game.skips.length >= need) { deal(game, now, true); say(game, 'The table skipped that one.', now); }
  else if (want && need >= 2 && game.skips.length === need - 1) say(game, 'One more to skip.', now);
}
const skipNeeded = (game) => Math.max(1, Math.ceil(activePlayers(game).length / 2));

// Writing is over: the list is built, one caption turned face-down, the rest lettered in random order
function endWriting(game, now) {
  const writers = Object.keys(game.subs);
  if (!writers.length) {
    // R14: with nobody on, the clock pauses rather than redealing into an empty room; the first phone back gets a fresh clock
    if (!anyOn(game, now)) { game.timerEnd = null; game.timerPaused = true; return; }
    deal(game, now, true); say(game, 'No captions this round. New cartoon.', now); return;
  }
  const realText = polish(game.cartoon.correct).text;
  const realNorm = norm(game.cartoon.correct);
  const alsoBy = writers.filter(pid => norm(game.subs[pid]) === realNorm);     // R3: merged with the real caption
  const entries = writers.filter(pid => !alsoBy.includes(pid)).map(pid => ({ authorId: pid, text: polish(game.subs[pid]).text, alsoBy: [] }));
  entries.push({ authorId: 'real', text: realText, alsoBy });
  const order = shuffle(game, entries);
  const faceDownReal = rand(game) < FACE_DOWN_REAL;
  const fakes = order.filter(e => e.authorId !== 'real');
  const down = faceDownReal || !fakes.length ? order.find(e => e.authorId === 'real') : fakes[Math.floor(rand(game) * fakes.length)];
  let letter = 0;
  game.captions = order.map(e => ({
    key: 'k' + (++game.keyN), letter: e === down ? null : String.fromCharCode(65 + letter++),
    text: e.text, authorId: e.authorId, alsoBy: e.alsoBy, faceDown: e === down,
    bravos: [], framed: false, beatReal: false, revealed: false, points: [],
  }));
  game.timerEnd = null; game.timerPaused = false;
  setPhase(game, 'read', now);
}
// Whose caption is it, for "not your own" (the merged writer counts as the real caption's writer too)
const ownCaption = (c, pid) => c.authorId === pid || (c.alsoBy || []).includes(pid);

/* ── betting ── */
function openBetting(game, now) {
  game.clockEnd = now + betsMsFor(game.captions.length); game.moreTimeUsed = false;   // B7
  setPhase(game, 'bets', now);
}
function bet(game, a, now) {
  const p = player(game, a.pid);
  if (!BETTING.has(game.phase)) return fail(game, 'The betting is closed.');
  if (!active(game, p)) return fail(game, 'You are in from the next round.');
  const late = game.phase === 'late';
  if (late ? game.lateDone[a.pid] : game.placed[a.pid]) return fail(game, 'Your chips are down.');
  const keys = Array.isArray(a.chips) ? a.chips : [];
  const max = late ? chipsLeft(game, a.pid) : CHIPS;
  if (!max) return fail(game, 'No chips left.');
  if (keys.length < 1 || keys.length > max) return fail(game, late ? 'Place what you have left.' : 'Place one chip or two.');
  for (const k of keys) {
    const c = captionByKey(game, k);
    if (!c) return fail(game, 'Not a caption.');
    if (ownCaption(c, a.pid)) return fail(game, 'Not on your own caption.');
  }
  for (const k of keys) game.chips.push({ id: 'ch_' + (++game.chipN), ownerId: a.pid, placedBy: a.pid, key: k, blind: !late, stolen: false, fromId: null });
  if (late) game.lateDone[a.pid] = true; else game.placed[a.pid] = true;
}
function pass(game, a) {
  if (game.phase !== 'late') return fail(game, 'Nothing to pass on.');
  if (!active(game, player(game, a.pid))) return fail(game, 'You are in from the next round.');
  game.lateDone[a.pid] = true;
}
function moreTime(game, a, now) {
  if (game.phase !== 'bets') return fail(game, 'No clock to add to.');
  if (!active(game, player(game, a.pid))) return fail(game, 'You are in from the next round.');
  if (game.moreTimeUsed) return fail(game, 'The extra time is used.');
  game.moreTimeUsed = true;
  game.clockEnd += MORE_MS;
}
// Everyone awaited is in (a phone that is off gets AWAY_WAIT_MS, then the table moves on without it)
const anyOn = (game, now) => activePlayers(game).some(p => on(p, now, game));
function betsIn(game, now) {
  return anyOn(game, now) && activePlayers(game).every(p => game.placed[p.id] || !on(p, now, game));
}
function lateIn(game, now) {
  return anyOn(game, now) && activePlayers(game).every(p => game.lateDone[p.id] || !chipsLeft(game, p.id) || !on(p, now, game));
}
function writingIn(game, now) {
  return anyOn(game, now) && activePlayers(game).every(p => game.subs[p.id] !== undefined || !on(p, now, game));
}
function drop(game, now) {
  game.clockEnd = null;
  setPhase(game, 'drop', now);
}
function afterDrop(game, now) {
  if (game.chips.some(c => c.ownerId !== game.dealerId)) setPhase(game, 'steal', now);
  else { setPhase(game, 'flip', now); if (game.chips.length || activePlayers(game).length > 1) say(game, 'Nothing to take. The deal moves on.', now); }   // nobody else bet: no steal
}

/* ── the steal ── */
function steal(game, a, now) {
  if (game.phase !== 'steal') return fail(game, 'No chip to take now.');
  if (a.pid !== game.dealerId) return fail(game, 'The dealer takes the chip.');
  takeChip(game, a.chipId, now);
}
// C7: the chip under the dealer's finger, shown to the table before the deed; null clears. Commits nothing.
function stealEye(game, a) {
  if (game.phase !== 'steal') return fail(game, 'No chip to take now.');
  if (a.pid !== game.dealerId) return fail(game, 'The dealer takes the chip.');
  if (a.chipId === null || a.chipId === undefined || a.chipId === '') { game.eye = null; return; }
  const chip = game.chips.find(c => c.id === a.chipId);
  if (!chip || chip.ownerId === game.dealerId) return fail(game, 'Not a chip you can take.');
  game.eye = { chipId: chip.id, fromId: chip.ownerId, captionKey: chip.key };
}
function takeChip(game, chipId, now) {
  const chip = game.chips.find(c => c.id === chipId);
  if (!chip || chip.ownerId === game.dealerId) return fail(game, 'Not a chip you can take.');
  chip.stolen = true; chip.fromId = chip.ownerId; chip.ownerId = game.dealerId;
  game.stolen = { chipId: chip.id, fromId: chip.fromId, captionKey: chip.key };
  game.eye = null;   // C7: the commit clears the eye
  (game.steals || (game.steals = [])).push({ round: game.round, dealerId: game.dealerId, fromId: chip.fromId });   // C8: the game's grudge list
  say(game, `${firstName(player(game, game.dealerId))} takes ${firstName(player(game, chip.fromId))}’s chip.`, now);
  setPhase(game, 'stolen', now);
}

/* ── the flip and the last chips ── */
function flipIt(game, now) {
  game.flipped = true;
  setPhase(game, 'flip', now);   // the turn-over beat; then the last chips. B1: silent — the reveal names the Closed Caption as real (`wasFaceDown`)
}
function afterFlip(game, now) {
  if (activePlayers(game).some(p => chipsLeft(game, p.id) > 0)) { game.clockEnd = now + LATE_MS; setPhase(game, 'late', now); }
  else startReveal(game, now);
}

/* ── the reveal and the scoring ── */
function startReveal(game, now) {
  game.clockEnd = null;
  scoreRound(game);
  // B3: fakes by chips on them ascending (ties keep list order, the round's shuffle): the most-fooled fake lands right before the real one
  const fakes = game.captions.map((c, i) => ({ c, i })).filter(x => x.c.authorId !== 'real').sort((a, b) => chipsOn(game, a.c) - chipsOn(game, b.c) || a.i - b.i).map(x => x.c.key);
  game.revealOrder = [...fakes, realCaption(game).key];
  game.revealPos = -1;
  revealNext(game, now);
}
// Every chip scores on its own (BRIEF §2). Points are computed once here and paid when their caption is shown.
function scoreRound(game) {
  const dealer = game.dealerId;
  let otherOnReal = false;   // R4: a chip *placed by* another player (a stolen one still counts for its placer here)
  for (const c of game.captions) {
    const pts = [];
    const add = (pid, n, why) => { const r = pts.find(x => x.pid === pid && x.why === why); if (r) r.pts += n; else pts.push({ pid, pts: n, why }); };
    const chips = game.chips.filter(ch => ch.key === c.key);
    if (c.authorId === 'real') {
      for (const ch of chips) {
        if (ch.placedBy !== dealer) otherOnReal = true;
        if (ch.blind) add(ch.ownerId, c.faceDown ? 5 : 2, c.faceDown ? 'blind_fd' : 'blind');
        else add(ch.ownerId, 1, 'late');
        for (const w of c.alsoBy || []) if (ch.placedBy !== w) add(w, 2, 'writer');   // R3: the merged writer is paid as a writer too
      }
    } else {
      for (const ch of chips) add(c.authorId, 2, 'writer');   // paid once, to the writer, stolen or not. C1: no consolation for a chip stolen off a fake
    }
    c.points = pts;
  }
  if (!otherOnReal && player(game, dealer)) realCaption(game).points.push({ pid: dealer, pts: 4, why: 'revenge' });
}
const chipsOn = (game, c) => game.chips.filter(ch => ch.key === c.key).length;
// C32: who a fake fooled — the distinct players who *placed* a chip on it (a stolen chip was still its placer's bet)
const placersOn = (game, c) => game.players.filter(p => game.chips.some(ch => ch.key === c.key && ch.placedBy === p.id)).map(p => p.id);
const fooledPeople = (game, c) => placersOn(game, c).length;
function revealNext(game, now) {
  game.revealPos++;
  const c = captionByKey(game, game.revealOrder[game.revealPos]);
  c.revealed = true;
  for (const pt of c.points) { const p = player(game, pt.pid); if (p) { p.score += pt.pts; game.roundScores[pt.pid] = (game.roundScores[pt.pid] || 0) + pt.pts; } }
  if (c.authorId !== 'real') {
    const w = player(game, c.authorId), n = chipsOn(game, c), people = fooledPeople(game, c);
    // Two honors: a fake that drew chips from strictly more distinct players than the real caption did beat the real one.
    // Decided here, once (the bets are final); by placer on both sides, so a stolen chip counts for whoever placed it.
    c.beatReal = people >= 2 && people > fooledPeople(game, realCaption(game));   // and at least two of them: one chip in a revenge round is not a beat
    if (w) {
      w.fooled += n;                                        // chips: the tie-break (unchanged)
      w.fooledPeople = (w.fooledPeople || 0) + people;      // C32: distinct other players, summed over the game
      if (c.beatReal) w.beatReal = (w.beatReal || 0) + 1;
      const b = (game.best || (game.best = {}))[w.id];   // B32(b)/C32: the fake that fooled the most people (then chips); a tie goes to the later round
      if (!b || people > b.fooled || (people === b.fooled && n >= (b.chips || 0))) game.best[w.id] = { caption: c.text, fooled: people, chips: n, cartoonId: game.cartoon.id, round: game.round };
    }
  }
  else if (c.points.some(x => x.why === 'revenge')) say(game, `Nobody found it. ${firstName(player(game, game.dealerId))} takes four.`, now);
  checkFramed(game, c, now);
  setPhase(game, 'reveal', now, game.captions.indexOf(c));
}
// The Frame moment (owner, Dec 27): after the real caption, before the Scores, every phone picks one fake to frame (or none).
// 20 s, ended early when everyone has tapped or passed. Skipped when nobody at the table has a fake to vote on.
function endRound(game, now) {
  game.frameDone = {};
  const voters = activePlayers(game).filter(p => game.captions.some(c => c.authorId !== 'real' && !ownCaption(c, p.id)));
  if (!voters.length) return toScores(game, now);
  game.clockEnd = now + FRAME_MS;
  setPhase(game, 'frame', now);
}
function toScores(game, now) {
  game.clockEnd = null;
  for (const p of game.players) if (game.roundScores[p.id] === undefined && active(game, p)) game.roundScores[p.id] = 0;
  setPhase(game, 'scores', now);
}
// Everyone who can vote has tapped or passed (an off phone is waited on AWAY_WAIT_MS, then the clock runs on without it)
function frameIn(game, now) {
  return anyOn(game, now) && activePlayers(game).every(p => game.frameDone[p.id] || !on(p, now, game) || !game.captions.some(c => c.authorId !== 'real' && !ownCaption(c, p.id)));
}
function frameNone(game, a) {
  if (game.phase !== 'frame') return fail(game, 'Nothing to frame now.');
  if (!active(game, player(game, a.pid))) return fail(game, 'You are in from the next round.');
  for (const c of game.captions) c.bravos = c.bravos.filter(x => x !== a.pid);
  game.frameDone[a.pid] = true;
}

/* ── Bravo and the frame ── */
// R1: Bravo is open on the reveal step and the scores screen, for revealed fakes only; the window closes at Next round
function bravo(game, a, now) {
  const p = player(game, a.pid);
  if (!BRAVO_PHASES.has(game.phase)) return fail(game, 'Nothing to applaud yet.');
  if (!seated(p)) return fail(game, 'Not at this table.');
  const c = captionByKey(game, a.key);
  if (!c) return fail(game, 'Not a caption.');
  if (ownCaption(c, a.pid)) return fail(game, 'Not your own.');
  if (!c.revealed || c.authorId === 'real') return fail(game, 'Nothing to applaud yet.');
  const want = typeof a.on === 'boolean' ? a.on : !c.bravos.includes(a.pid);   // R2: set; toggle only when `on` is absent
  if (want) for (const o of game.captions) if (o !== c) o.bravos = o.bravos.filter(x => x !== a.pid);   // one frame vote a player: a new tap moves it
  c.bravos = want ? [...new Set([...c.bravos, a.pid])] : c.bravos.filter(x => x !== a.pid);
  if (game.phase === 'frame') game.frameDone[a.pid] = true;
  checkFramed(game, c, now);
}
// Framed: a majority of the other players in this round (seated, not sitting out, not the writer) gave it a Bravo. Only a
// revealed fake can be framed.
function checkFramed(game, c, now) {
  if (c.framed || !c.revealed || c.authorId === 'real') return;
  const others = game.players.filter(p => active(game, p) && p.id !== c.authorId);
  const votes = c.bravos.filter(pid => others.some(p => p.id === pid)).length;
  if (!others.length || votes < majority(others.length)) return;
  c.framed = true;
  const w = player(game, c.authorId);
  const table = game.players.filter(p => seated(p) && p.id !== c.authorId).map(firstName);   // B29: who was at the table (display names, seat order)
  game.framedTonight.push({ cartoonId: game.cartoon.id, image: game.cartoon.image, caption: c.text, authorId: c.authorId, author: w ? firstName(w) : '', table, at: now, round: game.round, beatReal: !!c.beatReal, fooled: fooledPeople(game, c) });   // beatReal + fooled: the server's upgrade record   // first names only: this goes to the Gallery
  say(game, 'Framed. It hangs in the Gallery.', now);
}

/* ── the dealer's button ── */
function next(game, a, now) {
  const from = String(a.from || '');
  const cur = game.phase === 'reveal' || game.phase === 'ending' ? `${game.phase}:${game.step}` : game.phase;
  if (from !== cur) return;   // a double tap, or a tap meant for an earlier step: ignored (and acked)
  if (game.phase === 'ending') { if (a.pid !== game.hostId) return fail(game, 'The host moves things along.'); return endingNext(game, now); }
  if (a.pid !== game.dealerId) return fail(game, 'The dealer moves things along.');
  dealerStep(game, now, false);
}
// The dealer's next step (or, with the dealer away, the app's choice of it)
function dealerStep(game, now, auto) {
  switch (game.phase) {
    case 'read': return openBetting(game, now);
    case 'steal': {
      if (!auto) return fail(game, 'Take a chip first.');
      const pool = game.chips.filter(c => c.ownerId !== game.dealerId);
      return takeChip(game, pool[Math.floor(rand(game) * pool.length)].id, now);
    }
    case 'stolen': {   // B2: the button after the steal is the flip; the dealer's tap is refused inside the 2.5 s hold (the app's move-on is not)
      if (!auto && now - game.phaseAt < HOLD_STOLEN_MS) return fail(game, 'Not yet.');
      return flipIt(game, now);
    }
    case 'flip': return game.flipped ? undefined : flipIt(game, now);
    case 'reveal': return game.revealPos + 1 < game.revealOrder.length ? revealNext(game, now) : endRound(game, now);
    case 'scores': return nextRoundOrEnd(game, now);
    default: return fail(game, 'Nothing to advance.');
  }
}
function moveOn(game, a, now) {
  if (!dealerAway(game, now)) return fail(game, 'The dealer is here.');
  if (a.pid !== moverId(game, now)) return fail(game, 'Only the host can move on.');
  const d = player(game, waitedOnId(game));
  if (game.phase === 'ending') endingNext(game, now);   // S1: the host's step (step 2 still waits for the vote to close)
  else dealerStep(game, now, true);
  if (!game.error) say(game, `The table moved on without ${firstName(d)}.`, now);
}

/* ── between rounds ── */
// The seat the deal passes to after this round: left in seat order, skipping seats that are gone or whose phone has been
// off a while; passing the last seat ends a lap. Returns { seat, lapEnds }.
function nextSeat(game, now) {
  const n = game.players.length;
  let seat = -1;
  for (let k = 1; k <= n && seat < 0; k++) {
    const s = (game.dealerSeat + k) % n, p = game.players[s];
    if (seated(p) && offFor(p, now) < DEALER_AWAY_MS) seat = s;
  }
  if (seat < 0) seat = Math.max(0, game.players.findIndex(seated));
  return { seat, lapEnds: seat <= game.dealerSeat };
}
// Would the game end after the round in progress? (R10: the scores screen says so)
function endsAfterThisRound(game, now) {
  if (!IN_ROUND.has(game.phase)) return false;
  const seatedPlayers = game.players.filter(seated);
  if (game.settings.length === 'to20' && seatedPlayers.some(p => p.score >= TARGET)) return true;
  const { lapEnds } = nextSeat(game, now);
  if (game.laps && lapEnds && game.lap + 1 > game.laps) return true;
  return seatedPlayers.length < 2;
}
function nextDealerId(game, now) {
  if (!IN_ROUND.has(game.phase) || endsAfterThisRound(game, now)) return null;
  const { seat } = nextSeat(game, now);
  return game.players[seat] ? game.players[seat].id : null;
}
function nextRoundOrEnd(game, now) {
  const seatedPlayers = game.players.filter(seated);
  if (game.settings.length === 'to20' && seatedPlayers.some(p => p.score >= TARGET)) return endGame(game, now);
  const { seat, lapEnds } = nextSeat(game, now);
  if (lapEnds) game.lap++;
  if (game.laps && game.lap > game.laps) return endGame(game, now);
  if (seatedPlayers.length < 2) return endGame(game, now);   // the table emptied: nothing left to play
  game.dealerSeat = seat; game.dealerId = game.players[seat].id;
  pruneGone(game);
  deal(game, now);
}
// S8: a seat that left (or has been gone 15 min) is dropped from the array at the round boundary. Nothing downstream
// needs its row: standings and the ending are built from seated players, chips are cleared by the deal, framed captions
// carry the author's name as text. A returning phone with that seat's key is simply a new seat (at the lowest score).
function pruneGone(game) {
  if (!game.players.some(p => p.gone)) return;
  game.players = game.players.filter(p => !p.gone);
  game.dealerSeat = Math.max(0, game.players.findIndex(p => p.id === game.dealerId));
  assignDisplayNames(game);
}

/* ── the ending ── */
function endGame(game, now) {
  const here = game.players.filter(seated);
  const top = Math.max(...here.map(p => p.score));
  const leaders = here.filter(p => p.score === top);
  const topFooled = Math.max(...leaders.map(p => p.fooled));
  const winners = leaders.filter(p => p.fooled === topFooled);
  const scores = Object.fromEntries(here.map(p => [p.id, p.score]));
  const seatsForRating = here.map(p => ({ id: p.id, name: firstName(p), seenLines: p.career ? p.career.seenLines : [] }));
  const scale = Math.min(1, game.round / FULL_RATING_ROUNDS);
  // Standings and finish (1-based; ties share a place: 1, 1, 3). The winner(s) by the tie-break are finish 1.
  const sorted = here.slice().sort((a, b) => b.score - a.score || b.fooled - a.fooled || a.name.localeCompare(b.name));
  const finish = {};
  sorted.forEach((p, i) => {
    const same = sorted.findIndex(q => q.score === p.score && q.fooled === p.fooled);
    finish[p.id] = same + 1;
  });
  const bonus = Object.fromEntries(here.map(p => [p.id, p.beatReal || 0]));   // two honors: +4 rating per beat-real, capped in rating.js
  const settled = Rating.settle(game.ratingSnap, scores, seatsForRating, game.seed + '|' + game.gameNo, null, scale, finish, bonus);
  for (const p of here) p.gamesHere = (p.gamesHere || 0) + 1;   // C22: a game behind them in this room, before the phone re-sends its career
  game.ending = {
    winnerIds: winners.map(p => p.id),
    standings: sorted.map(p => ({ pid: p.id, score: p.score, fooled: p.fooled, fooledPeople: p.fooledPeople || 0, beatReal: p.beatReal || 0, finish: finish[p.id], best: (game.best || {})[p.id] ? { ...game.best[p.id] } : null })),   // B32(b), C32
    verdicts: settled.order.map(id => { const r = settled.rows[id]; return { pid: id, rating: r.after, delta: r.delta, title: r.title, provisional: !!r.provisional, line: r.line ? r.line.text : null, extra: r.extra ? r.extra.text : null, lineKeys: [r.line && r.line.key, r.extra && r.extra.key].filter(Boolean) }; }),   // D12: provisional travels
    nightWinners: [], voteClosed: false,
  };
  resolveNight(game);   // B31: one framed caption is the Caption of the Night from the start (no vote)
  game.finaleVotes = {};
  game.clockEnd = null; game.timerEnd = null;
  setPhase(game, 'ending', now, 0);
}
// R7: who still has to vote: seated, on, and with something to vote for that is not their own
function voters(game) {
  return game.players.filter(p => seated(p) && p.connected && game.framedTonight.some(f => f.authorId !== p.id));
}
const voteOpen = (game, now) => game.phase === 'ending' && game.step === 2 && game.framedTonight.length >= 2 && !game.ending.voteClosed;
function votesIn(game, now) {
  return now - game.phaseAt >= VOTE_MS || voters(game).every(p => game.finaleVotes[p.id] !== undefined);
}
function endingNext(game, now) {
  if (game.step === 0) return setPhase(game, 'ending', now, 1);
  if (game.step === 1) return setPhase(game, 'ending', now, game.framedTonight.length ? 2 : 3);
  if (game.step === 2) {
    if (voteOpen(game, now)) return fail(game, 'The vote is still open.');
    resolveNight(game);
    return setPhase(game, 'ending', now, 3);
  }
}
function finaleVote(game, a, now) {
  if (game.phase !== 'ending' || game.step !== 2) return fail(game, 'No vote open.');
  if (game.framedTonight.length < 2) return fail(game, 'Only one to choose from.');
  if (game.ending.voteClosed) return fail(game, 'The vote is closed.');
  if (!seated(player(game, a.pid))) return fail(game, 'Not at this table.');
  const i = game.framedTonight.findIndex(f => f.cartoonId === Number(a.cartoonId) && norm(f.caption) === norm(a.caption));
  if (i < 0) return fail(game, 'Not one of tonight’s.');
  if (game.framedTonight[i].authorId === a.pid) return fail(game, 'Not your own.');
  game.finaleVotes[a.pid] = i;
}
// Caption of the Night: most votes; a tie is shared (R7)
function resolveNight(game) {
  const asWinner = (f) => ({ cartoonId: f.cartoonId, image: f.image, caption: f.caption, author: f.author, table: (f.table || []).slice(), at: f.at });
  game.ending.nightWinners = [];
  if (game.framedTonight.length === 1) { game.ending.nightWinners = [asWinner(game.framedTonight[0])]; return; }   // B31
  if (game.framedTonight.length < 2) return;
  const counts = game.framedTonight.map((f, i) => Object.values(game.finaleVotes).filter(v => v === i).length);
  const best = Math.max(...counts);
  if (!best) return;
  game.ending.nightWinners = game.framedTonight.filter((f, i) => counts[i] === best).map(asWinner);
}
function playAgain(game, a, now) {
  if (a.pid !== game.hostId) return fail(game, 'Only the host starts a new game.');
  if (game.phase !== 'ending') return fail(game, 'The game is still going.');
  if (!game.ending.voteClosed && voteOpen(game, now)) { game.ending.voteClosed = true; resolveNight(game); }   // a Play again mid-vote still settles the night
  const nw = game.ending.nightWinners && game.ending.nightWinners[0];
  game.lastGame = {   // B16: the next lobby remembers the game just played
    winnerNames: game.ending.winnerIds.map(id => player(game, id)).filter(Boolean).map(firstName),
    nightWinner: nw ? { author: nw.author, caption: nw.caption, cartoonId: nw.cartoonId, image: nw.image, table: (nw.table || []).slice(), at: nw.at } : null,
  };
  game.players = game.players.filter(seated);
  for (const p of game.players) { p.score = 0; p.fooled = 0; p.fooledPeople = 0; p.beatReal = 0; p.fromRound = 0; }
  game.round = 0; game.lap = 0; game.cartoon = null; game.usedCardIds = []; game.recycleSaid = false;
  game.captions = []; game.chips = []; game.subs = {}; game.skips = []; game.stolen = null; game.eye = null; game.flipped = false;
  game.roundScores = {}; game.ending = null; game.finaleVotes = {}; game.message = null; game.best = {}; game.steals = [];
  game.timerEnd = null; game.timerPaused = false; game.clockEnd = null;
  setPhase(game, 'lobby', now);
  assignDisplayNames(game);
  recolorLobby(game);
  defaultLength(game);
}

/* ── timers ── */
function clockEnd(game, a, now) {
  const which = a.which;
  if (which === 'timer' && game.phase === 'write') return endWriting(game, now);
  if (which === 'clock' && game.phase === 'bets') return drop(game, now);
  if (which === 'clock' && game.phase === 'late') return startReveal(game, now);
  if (which === 'clock' && game.phase === 'frame') return toScores(game, now);
  if (which === 'beat' && game.phase === 'drop') return afterDrop(game, now);
  if (which === 'beat' && game.phase === 'flip' && game.flipped) return afterFlip(game, now);
  // anything else: a timer that outlived its phase; nothing to do
}
// Housekeeping after every action: who is gone, who hosts, and the steps that end early when everyone is in
function settle(game, now) {
  let again = true;
  for (let guard = 0; again && guard < 4; guard++) {
    again = false;
    for (const p of game.players) if (!p.gone && !p.connected && p.disconnectedAt && now - p.disconnectedAt >= GONE_MS) { p.gone = true; again = true; }
    if (game.phase === 'lobby') {
      const before = game.players.length;
      game.players = game.players.filter(p => !p.gone);
      if (game.players.length !== before) { assignDisplayNames(game); recolorLobby(game); again = true; }
    }
    const host = player(game, game.hostId);
    if (!host || host.gone) {
      const nh = game.players.find(p => seated(p) && p.connected) || game.players.find(seated);
      if (nh && nh.id !== game.hostId) { game.hostId = nh.id; if (game.phase !== 'lobby') say(game, `${firstName(nh)} is hosting now.`, now); again = true; }
    }
    if (game.phase === 'lobby') defaultLength(game);   // B14
    if (game.phase === 'write' && writingIn(game, now)) { endWriting(game, now); again = true; }
    else if (game.phase === 'bets' && betsIn(game, now)) { drop(game, now); again = true; }
    else if (game.phase === 'late' && lateIn(game, now)) { startReveal(game, now); again = true; }
    else if (game.phase === 'frame' && frameIn(game, now)) { toScores(game, now); again = true; }
  }
  const away = dealerAway(game, now);
  if (away && !game.dealerAwayNow) say(game, `${firstName(player(game, waitedOnId(game)))}’s phone has gone quiet.`, now);   // R12 (the host in the ending, S1)
  game.dealerAwayNow = away;
  // R7: the vote closes on its own when everyone has voted or the clock runs out (a change, so it is broadcast)
  if (voteOpen(game, now) && votesIn(game, now)) { game.ending.voteClosed = true; resolveNight(game); }
}
// The next moment the server must act on this room, or null
function nextDeadline(game, now = Date.now()) {
  const due = [];
  const add = (at, action) => { if (at !== null && at !== undefined && Number.isFinite(at)) due.push({ at, action }); };
  if (game.phase === 'write') add(game.timerEnd, { type: 'clock_end', which: 'timer' });
  if (CLOCKED.has(game.phase)) add(game.clockEnd, { type: 'clock_end', which: 'clock' });
  if (game.phase === 'drop') add(game.phaseAt + BEAT_DROP_MS, { type: 'clock_end', which: 'beat' });
  if (game.phase === 'flip' && game.flipped) add(game.phaseAt + BEAT_FLIP_MS, { type: 'clock_end', which: 'beat' });
  // Housekeeping ticks are only ever in the future: an overdue tick has already been settled inside the last apply,
  // and firing one that changes nothing again and again would spin. Clocks and beats may be overdue (after a restore):
  // they always move the game on, so they fire at once.
  const tick = (at) => { if (at > now) add(at, { type: 'tick' }); };
  for (const p of game.players) {
    if (p.connected || !p.disconnectedAt || p.gone) continue;
    const base = p.disconnectedAt;
    if (game.phase === 'write' || CLOCKED.has(game.phase)) tick(base + awayWait(game));   // the table moves on without an off phone
    if (p.id === game.dealerId && IN_ROUND.has(game.phase)) tick(base + DEALER_AWAY_MS);
    if (p.id === game.hostId && endingWaitsOnHost(game)) tick(base + DEALER_AWAY_MS);   // S1: the moment the table may move on without the host
    tick(base + GONE_MS);
  }
  if (voteOpen(game, now)) tick(game.phaseAt + VOTE_MS);
  const overdue = due.filter(d => d.at <= now);   // only clocks and beats can be overdue: they fire now, ahead of any tick
  if (overdue.length) return overdue[0];
  if (!due.length) return null;
  return due.reduce((a, b) => (b.at < a.at ? b : a));
}
const isOver = (game) => game.phase === 'ending';

/* ── the view ── */
function viewFor(game, pid, now = Date.now()) {
  const me = player(game, pid);
  const showCaptions = CAPTIONS_SHOWN.has(game.phase);
  const chipsVisible = showCaptions && !['read', 'bets'].includes(game.phase);
  const bravosVisible = BRAVO_PHASES.has(game.phase);   // R1: counts from the reveal onward
  const late = game.phase === 'late';
  const myChips = me ? chipsOf(game, pid) : [];
  const ending = game.ending;
  const open = voteOpen(game, now);
  const finishOf = (id) => { const s = ending && ending.standings.find(x => x.pid === id); return s ? s.finish : null; };
  return {
    code: game.code,
    phase: game.phase, step: game.step, phaseAt: game.phaseAt,
    round: game.round, lap: game.lap, laps: game.laps, gameNo: game.gameNo,
    settings: { ...game.settings, lengthChosen: !!game.lengthChosen },
    estimateMin: game.phase === 'lobby' ? estimateMin(game) : null,   // B14
    lastGame: game.phase === 'lobby' && game.lastGame ? { winnerNames: game.lastGame.winnerNames.slice(), nightWinner: game.lastGame.nightWinner ? { ...game.lastGame.nightWinner } : null } : null,   // B16
    hostId: game.hostId, dealerId: game.dealerId,
    nextDealerId: nextDealerId(game, now), lastRound: endsAfterThisRound(game, now),
    players: game.players.map(p => ({
      id: p.id, name: p.name, displayName: p.displayName || p.name, color: p.color, score: p.score,
      connected: p.connected, away: !p.connected && !p.gone, gone: !!p.gone,
      wrote: game.subs[p.id] !== undefined,
      placed: late ? !!game.lateDone[p.id] : !!game.placed[p.id],
      chipsLeft: chipsLeft(game, p.id), skip: game.skips.includes(p.id), fooled: p.fooled, fooledPeople: p.fooledPeople || 0, beatReal: p.beatReal || 0,
      sittingOut: IN_ROUND.has(game.phase) && !active(game, p) && !p.gone,
      finish: game.phase === 'ending' ? finishOf(p.id) : null,
      voted: open ? game.finaleVotes[p.id] !== undefined : null,   // S3: who has voted while the Caption of the Night vote is open (never for what)
    })),
    cartoon: game.cartoon && game.phase !== 'lobby' ? { id: game.cartoon.id, image: game.cartoon.image, video: game.cartoon.video || null, living: game.cartoon.living || null, title: game.cartoon.title } : null,
    timerEnd: game.phase === 'write' ? game.timerEnd : null,
    timerPaused: game.phase === 'write' && !!game.timerPaused,
    clockEnd: CLOCKED.has(game.phase) ? game.clockEnd : null,
    frame: game.phase === 'frame' ? { done: game.players.filter(p => game.frameDone[p.id]).map(p => p.id), myVote: (game.captions.find(c => c.bravos.includes(pid)) || {}).key || null } : null,   // the Frame moment
    betsMs: game.phase === 'bets' ? betsMsFor(game.captions.length) : null,   // B7
    moreTimeUsed: game.moreTimeUsed,
    skipVotes: game.skips.length, skipNeeded: IN_ROUND.has(game.phase) ? skipNeeded(game) : 0,
    captions: showCaptions ? game.captions.map(c => ({
      key: c.key, letter: c.letter,
      text: c.faceDown && !game.flipped ? null : c.text,
      mine: ownCaption(c, pid),
      faceDown: c.faceDown,
      wasFaceDown: !!(c.faceDown && c.revealed && c.authorId === 'real'),   // B1: the reveal says "The Closed Caption."
      fooled: c.revealed && c.authorId !== 'real' ? fooledPeople(game, c) : 0,   // B9(a), C32: distinct other players
      fooledChips: c.revealed && c.authorId !== 'real' ? chipsOn(game, c) : 0,
      beatReal: !!(c.revealed && c.authorId !== 'real' && c.beatReal),   // two honors: more distinct placers than the real caption
      foundBy: c.revealed && c.authorId === 'real' ? placersOn(game, c) : [],   // C11: who found it, by original placer, seat order
      takenFrom: c.revealed && c.authorId === 'real' ? game.chips.filter(ch => ch.key === c.key && ch.stolen).map(ch => ({ chipId: ch.id, fromId: ch.fromId, byId: ch.ownerId })) : [],   // C11
      youFellForIt: !!(c.revealed && c.authorId !== 'real' && me && game.chips.some(ch => ch.key === c.key && ch.placedBy === pid)),   // C19
      authorId: c.revealed ? c.authorId : null,
      alsoBy: c.revealed && c.alsoBy && c.alsoBy.length ? c.alsoBy[0] : null,
      real: c.revealed ? c.authorId === 'real' : null,
      chips: chipsVisible ? game.chips.filter(ch => ch.key === c.key).map(ch => ({ id: ch.id, ownerId: ch.ownerId, placedBy: ch.placedBy, blind: ch.blind, stolen: ch.stolen, fromId: ch.fromId })) : [],
      bravos: bravosVisible ? c.bravos.length : 0, bravoMine: bravosVisible && c.bravos.includes(pid), framed: c.framed, revealed: c.revealed,
      points: c.revealed ? c.points.map(x => ({ ...x })) : [],
    })) : [],
    myBet: BETTING.has(game.phase)
      ? { placed: late ? !!game.lateDone[pid] : !!game.placed[pid], chips: myChips.filter(ch => ch.blind !== late).map(ch => ch.key) }
      : { placed: false, chips: [] },
    stolen: game.stolen ? { ...game.stolen } : null,
    eye: game.phase === 'steal' && game.eye ? { ...game.eye } : null,   // C7
    steals: (game.steals || []).map(x => ({ ...x })),                    // C8
    firstGame: !!(me && (!me.career || !me.career.games) && !me.gamesHere),   // C22: no career (or 0 games) and no game finished here
    flipped: game.flipped,
    roundScores: game.phase === 'scores' ? { ...game.roundScores } : {},
    dealerAway: dealerAway(game, now), moverId: moverId(game, now),
    ending: ending ? {
      winnerIds: ending.winnerIds.slice(),
      standings: ending.standings.map(s => ({ ...s, best: s.best ? { ...s.best } : null })),
      verdicts: ending.verdicts.map(v => ({ pid: v.pid, rating: v.rating, delta: v.delta, title: v.title, provisional: !!v.provisional, line: v.line, extra: v.extra, lineKeys: v.lineKeys })),
      framed: game.framedTonight.map((f, i) => ({ cartoonId: f.cartoonId, image: f.image, caption: f.caption, authorId: f.authorId, author: f.author, table: (f.table || []).slice(), at: f.at, votes: open ? 0 : Object.values(game.finaleVotes).filter(v => v === i).length, myVote: game.finaleVotes[pid] === i })),
      voteOpen: open, voteEnds: open ? game.phaseAt + VOTE_MS : null,
      nightWinners: (ending.nightWinners || []).map(w => ({ ...w, table: (w.table || []).slice() })),
      nightWinner: ending.nightWinners && ending.nightWinners.length ? { ...ending.nightWinners[0] } : null,
    } : null,
    message: game.message ? { ...game.message } : null,
  };
}

module.exports = {
  createGame, apply, viewFor, nextDeadline, isOver,
  PHASES, TIMERS, LENGTHS, MIN_PLAYERS, MAX_PLAYERS, MAX_SEATS, CAPTION_MAX, NAME_MAX, cleanName, cleanText, cpLength,
  GONE_MS, DEALER_AWAY_MS, AWAY_WAIT_MS, AWAY_WAIT_WRITE_MS, VOTE_MS,
  BEAT_DROP_MS, BEAT_FLIP_MS, HOLD_STOLEN_MS, BETS_MS, BETS_MAX_MS, betsMsFor, LATE_MS, MORE_MS, FRAME_MS, FACE_DOWN_REAL, BIG_TABLE,
  // for the tests and the server
  _: { seated, active, dealerAway, moverId, chipsLeft, hashSeed, assignDisplayNames, estimateMin },
};
