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

const PHASES = ['lobby', 'write', 'read', 'bets', 'drop', 'steal', 'stolen', 'flip', 'late', 'closed', 'real', 'votes', 'scores', 'ending'];
const TIMERS = [60, 120, 180, 0];                       // 0 = no timer
const LENGTHS = { once: 1, twice: 2, to20: null };
const MIN_PLAYERS = 3, MAX_PLAYERS = 8, CHIPS = 2, CAPTION_MAX = 100, TARGET = 20;
const MAX_SEATS = MAX_PLAYERS * 2;                        // S8: seated + departed rows between round boundaries (gone seats are pruned at the next deal)
const FACE_DOWN_REAL = 0.15;                             // the real caption is the Closed Caption in ~15% of rounds
const BETS_MS = 30000, LATE_MS = 20000, MORE_MS = 20000;
const BETS_MAX_MS = 50000, BETS_PER_CAPTION_MS = 5000, BETS_BASE_CAPTIONS = 5;   // B7: 30 s for up to five captions, +5 s each beyond, capped at 50 s
const betsMsFor = (n) => Math.min(BETS_MAX_MS, BETS_MS + BETS_PER_CAPTION_MS * Math.max(0, (Number(n) || 0) - BETS_BASE_CAPTIONS));
const BIG_TABLE = 6;                                     // B14: at six or more seated the lobby's default length is Once around
const TO20_EST_ROUNDS = 4;                               // B14: the estimate's round count for First to 20 (what the client used)
const BEAT_DROP_MS = 1500;
// The reveal is dealer-paced, with a floor under the three moments the table has to read (owner, Dec 29: "there needs to be a
// pause"): the dealer's button is refused before the hold is over, so nobody can rush past them. The view carries `nextAt`.
const HOLD_STOLEN_MS = 2500;                             // whose chip went
const HOLD_FLIP_MS = 5000;                               // the full-screen Closed Caption: red, then green with its text
const HOLD_REAL_MS = 6000;                               // the full-screen real caption: two seconds of nothing, then the answer
const AWAY_WAIT_MS = 12000;                              // a phone that's off is waited on this long in the betting, not a whole clock
const AWAY_WAIT_WRITE_MS = 25000;                        // R14: longer during the writing (an iOS app switch is longer than 12 s)
const DEALER_AWAY_MS = Number(process.env.DEALER_AWAY_MS) > 0 ? Number(process.env.DEALER_AWAY_MS) : 30000;   // a phone off this long (two minutes until Dec 29; owner: "carry on sooner") → the host may move on without the dealer, the deal passes it by, and the host may remove it (env: tests only)
const BACK_GRACE_MS = 45000;                             // the first phone back to a table everyone had left (a break, a restart) waits this long for the rest
const GONE_MS = 15 * 60000;                              // disconnected this long → gone (seat freed, host passes)
const HOST_AWAY_MS = 60000;                              // the host's phone off this long where only the host has a button (the lobby, the last screen) → the next phone hosts
const FINALISTS = 3;                                     // the end-of-game vote: the top three fakes that beat the real caption tonight
const VOTE_MS = 45000;                                   // R7: the end-of-game vote closes after this, or when everyone has voted
const FULL_RATING_ROUNDS = 8;                            // rating.js: a short game moves the rating less
const BETTING = new Set(['bets', 'late']);
const IN_ROUND = new Set(['write', 'read', 'bets', 'drop', 'steal', 'stolen', 'flip', 'late', 'closed', 'real', 'votes', 'scores']);
const CAPTIONS_SHOWN = new Set(['read', 'bets', 'drop', 'steal', 'stolen', 'flip', 'late', 'closed', 'real', 'votes', 'scores']);
const TITLED = new Set(['real', 'votes', 'scores']);     // the steps where the cartoon's title travels to the phones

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
const isOff = (p, now) => seated(p) && offFor(p, now) >= DEALER_AWAY_MS;
const majority = (n) => Math.floor(n / 2) + 1;
const say = (game, text, now) => { game.message = { text, at: now }; };
const chipsOf = (game, pid) => game.chips.filter(c => c.placedBy === pid);
const chipsLeft = (game, pid) => Math.max(0, CHIPS - chipsOf(game, pid).length);
const realCaption = (game) => game.captions.find(c => c.authorId === 'real') || null;
const captionByKey = (game, key) => game.captions.find(c => c.key === key) || null;
const fail = (game, msg) => { game.error = msg; return game; };
// The steps that wait on the dealer's one button
const DEALER_PHASES = new Set(['read', 'steal', 'stolen', 'flip', 'closed', 'real', 'votes', 'scores']);
// The ending's steps 0–2 are the host's one button (REVIEW4_ENG S1): there the host is the "dealer" the table may wait on
const endingWaitsOnHost = (game) => game.phase === 'ending' && game.step < 3;
// Whose one button the table is waiting on right now: the dealer in the dealer's steps, the host in the ending; else null
const waitedOnId = (game) => (endingWaitsOnHost(game) ? game.hostId : DEALER_PHASES.has(game.phase) ? game.dealerId : null);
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
    placed: {}, lateDone: {}, picks: {}, stolen: null, flipped: false,
    roundScores: {},
    beatTonight: [],        // every fake that beat the real caption tonight
    otherFakes: [],         // every other fake somebody voted for: the end-of-game vote fills its three places from these
    finaleVotes: {}, ending: null, ratingSnap: {},
    message: null, cids: [], recycleSaid: false,
    lengthChosen: !!(opts.settings && opts.settings.length),    // B14: the host picked a length in this lobby (or the game was made with one); the six-or-more default never overrides it
    lengthAuto: false,      // B14: the engine set Once around for a big table; it reverts if the table shrinks before Start
    lastGame: null,         // B16: { winnerNames, nightWinner } after Play again, until Start
    best: {},               // B32(b)/C32: pid → { caption, fooled (people), chips, cartoonId, round }, each player's fake that fooled the most people this game
    nextUpNow: null,
    standInFor: null,       // the host whose phone went off in the lobby or on the last screen, while another stands in
    dealerAwayNow: false,   // kept on the game so the moment the dealer counts as away is a change (and is broadcast)
    offNow: [],             // the same for everyone whose phone has been off that long: the host may remove them
    error: null, changed: false,
  };
}

/* ── apply ── */
const HANDLERS = {
  join, connect, disconnect, leave, remove, settings: changeSettings, start,
  caption, skip, bet, pick, more_time: moreTime, steal, next, pass, finale_vote: finaleVote, move_on: moveOn,
  play_again: playAgain, tick: () => {}, clock_end: clockEnd,
};

function apply(game, action, now = Date.now()) {
  game.error = null;
  game.changed = false;
  const h = action && HANDLERS[action.type];
  if (!h) return fail(game, 'Unknown action.');
  const before = JSON.stringify(stateTag(game));
  h(game, action, now);
  settle(game, now);   // after a refused action too: housekeeping that has come due never waits on somebody's good tap
  game.settledAt = now;
  game.changed = JSON.stringify(stateTag(game)) !== before;
  if (game.changed && !game.error && action.type !== 'tick') game.lastActivity = now;
  return game;
}
// What "changed" means (anything a view could show)
function stateTag(game) {
  const { error, changed, lastActivity, settledAt, picks, cids, rngState, players, usedCardIds, ...rest } = game;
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
  // Level with last place; someone back after leaving gets no more than they left with, and no second turn to deal
  const was = game.phase === 'lobby' ? null : leaverOf(game, name);
  const lowest = game.phase === 'lobby' || !scores.length ? 0 : Math.min(...scores, was ? was.score : Infinity);
  const p = {
    id: a.pid, name, displayName: name, color: freeColor(game), score: lowest, fooled: 0, fooledPeople: 0, beat: 0, gamesHere: 0,
    deals: Math.max(0, game.lap - 1, was ? was.deals : 0),   // level with a table that has dealt every full lap: a late joiner deals this lap too
    connected: true, disconnectedAt: null, gone: false,
    seen: cleanSeen(a.seen), career: cleanCareer(a.career),
    fromRound: game.phase === 'lobby' ? 0 : game.round + 1,   // mid-game: in from the next round
    joinedAt: now,
  };
  if (!game.players.some(x => x.connected)) tableIsBack(game, null, now);   // someone new is the first one here: nobody loses the table for having been off meanwhile
  game.players.push(p);
  assignDisplayNames(game);
  if (!game.hostId) game.hostId = p.id;
  if (game.phase !== 'lobby') {
    game.ratingSnap[p.id] = Rating.snapshot([{ id: p.id, name, ...(p.career || {}) }])[p.id];
    say(game, `${firstName(p)} joined in last place.`, now);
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
// R15: what the table calls each player. First names alone; when two share one, "Sam B" (a second word was given) or
// "Sam", "Sam 2", "Sam 3"; anything still colliding gets a number. Recomputed whenever the seats change, in seat order.
const TITLE = /^(the|dr|mr|mrs|ms|miss|sir|lady|aunt|auntie|uncle|grandma|grandpa|big|little|lil|old)$/i;
function assignDisplayNames(game) {
  const parts = [...game.players.filter(seated), ...game.players.filter(p => !seated(p))].map(p => {   // those at the table choose first: an empty seat never makes the Lee who is here "Lee 2"
    const w = String(p.name).trim().split(/\s+/).map(x => x.replace(/\.+$/, '') || x), k = w[1] && TITLE.test(w[0]) ? 2 : 1;   // "The Dude", "Dr Bob", "Uncle Nick": the first word alone is no name
    return { p, first: w.slice(0, k).join(' '), initial: w[k] ? [...w[k]][0].toUpperCase() : null };
  });
  const byFirst = new Map();
  for (const x of parts) { const k = x.first.toLowerCase(); if (!byFirst.has(k)) byFirst.set(k, []); byFirst.get(k).push(x); }
  const used = new Set();
  for (const x of parts) {
    const group = byFirst.get(x.first.toLowerCase());
    let want = x.first;
    if (group.length > 1) {
      if (x.initial) want = `${x.first} ${x.initial}`;   // no full stop: it would double the sentence's
      else { const plain = group.filter(y => !y.initial); const i = plain.indexOf(x); if (i > 0) want = `${x.first} ${i + 1}`; }
    }
    let name = want;
    for (let k = 2; used.has(name.toLowerCase()); k++) name = `${want} ${k}`;
    used.add(name.toLowerCase());
    x.p.displayName = name;
  }
}
function freeColor(game) {
  const used = new Set(game.players.filter(seated).map(p => p.color));   // a seat that left gives its color back: at most seven are taken when an eighth sits down
  for (let c = 0; c < MAX_PLAYERS; c++) if (!used.has(c)) return c;
  return 0;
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
  if (p.gone && game.phase !== 'lobby') p.deals = Math.max(p.deals || 0, game.lap - 1);   // back after laps away: they owe one turn to deal, not several
  if (p.gone && game.phase !== 'lobby' && game.phase !== 'write') p.fromRound = Math.max(p.fromRound, game.round + 1);   // back after being gone: next round, or this one while it is still being written
  if (p.gone && game.players.filter(x => seated(x) && x.id !== p.id).length >= MAX_PLAYERS) return fail(game, 'That table is full.');
  if (p.gone && game.players.some(x => x !== p && seated(x) && x.color === p.color)) p.color = freeColor(game);   // back after 15 minutes: the color may have gone to someone new
  if (!game.players.some(x => x.connected)) tableIsBack(game, p, now);
  const was = p.gone;
  p.connected = true; p.disconnectedAt = null; p.gone = false; delete p.graced;
  if (was) assignDisplayNames(game);
  if (game.standInFor === p.id && onlyHostMoves(game)) { game.hostId = p.id; game.standInFor = null; }   // back while the stand-in still has nothing under way: the table is theirs again
  resumeWriting(game, now);
  if (a.seen) p.seen = cleanSeen([...(p.seen || []), ...a.seen]);
  if (a.career) p.career = newerCareer(p.career, cleanCareer(a.career));
}
// R14: a stopped writing clock starts again, whole, when a phone comes back or somebody writes or skips
function resumeWriting(game, now) {
  if (game.phase !== 'write' || !game.timerPaused) return;
  game.timerPaused = false; game.timerEnd = game.settings.timer ? now + game.settings.timer * 1000 : null;
}
// The first phone back to a table with nobody at it: the time it stood empty counts against no one (a dinner break is not
// "gone"), and those who were there until the end get a moment to come back too, before the game goes on without them.
function tableIsBack(game, first, now) {
  const off = game.players.filter(x => !x.gone && x.disconnectedAt);
  if (!off.length) return;
  const emptied = Math.max(...off.map(x => x.disconnectedAt));
  // Where only the host has a button, the first one back may stand in at once (the host has it again on returning)
  if (onlyHostMoves(game)) { for (const x of off) x.disconnectedAt = Math.max(x.disconnectedAt, now - HOST_AWAY_MS); return; }
  for (const x of off) {
    if (x === first) continue;
    // Once per absence: the one phone left on, dropping for a second now and then, is not a table coming back each time
    if (!x.graced && emptied - x.disconnectedAt < AWAY_WAIT_WRITE_MS) { x.disconnectedAt = now + BACK_GRACE_MS; x.graced = true; } else x.disconnectedAt = now - (emptied - x.disconnectedAt);
  }
}
// A phone that was off when the game ended says hello with the rating from before it; the room's own is a game ahead and stays
function newerCareer(mine, theirs) {
  if (!theirs || !mine || theirs.games >= mine.games) return theirs || mine;
  return { ...mine, seenLines: Rating.cleanSeenLines([...theirs.seenLines, ...mine.seenLines]) || [] };
}
function disconnect(game, a, now) {
  const p = player(game, a.pid);
  if (!p) return fail(game, 'Not at this table.');
  if (!p.connected) return;
  p.connected = false; p.disconnectedAt = now;
}
// Mid-game a seat is given up, not deleted: the score stays, it no longer deals and nothing waits for it
function giveUpSeat(game, p, now) {
  p.connected = false; p.disconnectedAt = p.disconnectedAt || now; p.gone = true;
  (game.leavers || (game.leavers = {}))[String(p.name).toLowerCase()] = { score: p.score, deals: p.deals || 0 };
}
const leaverOf = (game, name) => { const l = game.leavers || {}, k = name.toLowerCase(); return Object.hasOwn(l, k) ? l[k] : undefined; };   // (a player can be called "constructor")
function leave(game, a, now) {
  const p = player(game, a.pid);
  if (!p) return fail(game, 'Not at this table.');
  if (game.phase === 'lobby') game.players = game.players.filter(x => x.id !== p.id);
  else { giveUpSeat(game, p, now); p.left = true; say(game, `${firstName(p)} has left the table.`, now); }
  if (game.phase === 'lobby') assignDisplayNames(game);   // mid-round the board keeps its names
  recolorLobby(game);
}
function remove(game, a, now) {
  if (a.by !== game.hostId) return fail(game, 'Only the host can do that.');
  if (a.pid === game.hostId) return fail(game, 'The host stays.');
  const p = player(game, a.pid);
  if (!p) return fail(game, 'Not at this table.');
  // Mid-game (owner, Dec 29): only someone whose phone has been off a while. It is the same as if they had been away fifteen
  // minutes: the table plays on without them, and if their phone comes back they are back in, score and all.
  if (game.phase !== 'lobby') {
    if (game.phase === 'ending') return fail(game, 'The game is over.');
    if (p.gone) return;
    if (!isOff(p, now)) return fail(game, `${firstName(p)} is here.`);
    giveUpSeat(game, p, now);
    say(game, `${firstName(p)} is out of the game.`, now);
  } else game.players = game.players.filter(x => x.id !== p.id);
  if (game.phase === 'lobby') assignDisplayNames(game);   // mid-round the board keeps its names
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
  game.lastGame = null; game.standInFor = null;
  game.gameNo++;
  game.leavers = {}; game.unwritten = 0;
  game.round = 0; game.lap = 1; game.laps = LENGTHS[game.settings.length];
  game.usedCardIds = []; game.cartoon = null; game.beatTonight = []; game.otherFakes = []; game.finaleVotes = {}; game.ending = null; game.best = {};
  for (const p of game.players) { p.score = 0; p.fooled = 0; p.fooledPeople = 0; p.beat = 0; p.deals = 0; p.fromRound = 0; }
  game.ratingSnap = Rating.snapshot(game.players.map(p => ({ id: p.id, name: p.name, ...(p.career || {}) })));
  giveDeal(game, Math.max(0, game.players.findIndex(p => p.id === game.hostId)));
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
    if (recycled && !game.recycleSaid) { game.recycleSaid = true; say(game, 'Some cartoons may repeat from here.', now); }
    game.usedCardIds.push(game.cartoon.id);
    for (const p of here) if (!p.seen.includes(game.cartoon.id)) p.seen.push(game.cartoon.id);
  }
  game.subs = {}; game.skips = [];
  game.captions = []; game.chips = []; game.placed = {}; game.lateDone = {}; game.picks = {}; game.stolen = null; game.flipped = false;
  game.roundScores = {};
  game.clockEnd = null; game.moreTimeUsed = false;
  game.timerEnd = game.settings.timer ? now + game.settings.timer * 1000 : null;
  game.timerPaused = false;
  setPhase(game, 'write', now);
}

// A caption or a skip meant for a cartoon the table has already skipped: ignored (and acked), like a tap for an earlier step
const otherCartoon = (game, a) => a.cartoonId !== undefined && a.cartoonId !== null && (!game.cartoon || Number(a.cartoonId) !== game.cartoon.id);
function caption(game, a, now) {
  const p = player(game, a.pid);
  if (otherCartoon(game, a)) return;
  if (game.phase !== 'write') return fail(game, 'The writing is over.');
  if (!active(game, p)) return fail(game, 'You join in the next round.');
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
  game.subs[a.pid] = text; game.unwritten = 0;
  resumeWriting(game, now);
}
function skip(game, a, now) {
  if (otherCartoon(game, a)) return;
  if (game.phase !== 'write') return fail(game, 'Too late to skip.');
  if (!active(game, player(game, a.pid))) return fail(game, 'You join in the next round.');
  const want = typeof a.on === 'boolean' ? a.on : !game.skips.includes(a.pid);   // R2: set; toggle only when `on` is absent
  game.skips = want ? [...new Set([...game.skips, a.pid])] : game.skips.filter(x => x !== a.pid);
  resumeWriting(game, now);
  const need = skipNeeded(game);
  if (want && need >= 2 && skipVotes(game) === need - 1) say(game, 'One more to skip.', now);
}
const skipNeeded = (game) => Math.max(1, Math.ceil(activePlayers(game).length / 2));
// Only the people still in the round count: someone who left takes their vote along, and may leave the rest with enough
const skipVotes = (game) => activePlayers(game).filter(p => game.skips.includes(p.id)).length;

// Writing is over: the list is built, one caption turned face-down, the rest lettered in random order
function endWriting(game, now) {
  const writers = Object.keys(game.subs);
  const realText = polish(game.cartoon.correct).text;
  const realNorm = norm(game.cartoon.correct);
  const alsoBy = writers.filter(pid => norm(game.subs[pid]) === realNorm);     // R3: merged with the real caption
  // A round needs two fakes (owner, Dec 29): beside one alone, its writer knows the other is real. Someone alone at the table
  // plays on, or no round would ever start for them.
  if (!writers.length || (writers.length - alsoBy.length < 2 && activePlayers(game).length > 1)) {
    // R14: the clock stops, and nothing is dealt or lost, while a new cartoon would do no good: nobody who could still write
    // has a phone on, or this is the second cartoon in a row that nobody wrote a word for (the table is on a break)
    const missing = activePlayers(game).filter(p => game.subs[p.id] === undefined);
    if ((missing.length && !missing.some(p => on(p, now, game))) || (!writers.length && game.unwritten)) { game.timerEnd = null; game.timerPaused = true; return; }
    game.unwritten = writers.length ? 0 : 1;
    deal(game, now, true);
    say(game, `${!writers.length ? 'Nobody wrote.' : writers.length === 1 ? 'Only one wrote.' : 'Too few captions.'} New cartoon.`, now);
    return;
  }
  const entries = writers.filter(pid => !alsoBy.includes(pid)).map(pid => ({ authorId: pid, text: polish(game.subs[pid]).text, alsoBy: [] }));
  entries.push({ authorId: 'real', text: realText, alsoBy });
  const order = shuffle(game, entries);
  const faceDownReal = rand(game) < FACE_DOWN_REAL;
  const fakes = order.filter(e => e.authorId !== 'real');
  const down = faceDownReal || !fakes.length ? order.find(e => e.authorId === 'real') : fakes[Math.floor(rand(game) * fakes.length)];
  // The Closed Caption heads the list on every phone, all round (owner, Dec 29: it "seems hidden along the other answers")
  order.sort((a, b) => (b === down) - (a === down));
  let letter = 0;
  game.captions = order.map(e => ({
    key: 'k' + (++game.keyN), letter: e === down ? null : String.fromCharCode(65 + letter++),
    text: e.text, authorId: e.authorId, alsoBy: e.alsoBy, faceDown: e === down,
    beat: false, revealed: false, points: [],
  }));
  game.timerEnd = null; game.timerPaused = false;
  setPhase(game, 'read', now);
}
// Whose caption is it, for "not your own" (the merged writer counts as the real caption's writer too)
const ownCaption = (c, pid) => c.authorId === pid || (c.alsoBy || []).includes(pid);

/* ── betting ── */
function openBetting(game, now) {
  game.clockEnd = now + betsMsFor(game.captions.length); game.moreTimeUsed = false;   // B7
  game.picks = {};
  setPhase(game, 'bets', now);
}
// A Bet or a Pass names the step it was meant for, and never acts on another one. If that step is over and counted this player's
// chips (they were on a caption when the time ran out), nobody is told off for pressing the button a moment late.
const betStep = (game) => `${game.round}:${game.phase}`;
const overStep = (game, a) => a.at !== undefined && a.at !== betStep(game);
function counted(game, a) {
  const [round, step] = String(a.at).split(':');
  return Number(round) === game.round && game.chips.some(c => c.placedBy === a.pid && c.blind === (step === 'bets'));
}
function bet(game, a, now) {
  const p = player(game, a.pid);
  if (overStep(game, a)) return counted(game, a) ? undefined : fail(game, 'The betting is closed.');
  if (!BETTING.has(game.phase)) return fail(game, 'The betting is closed.');
  if (!active(game, p)) return fail(game, 'You join in the next round.');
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
  putDown(game, a.pid, keys);
}
function putDown(game, pid, keys) {
  const late = game.phase === 'late';
  for (const k of keys) game.chips.push({ id: 'ch_' + (++game.chipN), ownerId: pid, placedBy: pid, key: k, blind: !late, stolen: false, fromId: null });
  if (late) game.lateDone[pid] = true; else game.placed[pid] = true;
  delete game.picks[pid];
}
// The chips a player has on captions but has not sent yet (owner, Dec 29: "count picked chips"). Only their own phone is ever
// told; when the betting closes without their button they count as the bet. A pick for an earlier step, or one that could not
// be bet, is not a pick, and nobody is told off for it.
function pick(game, a) {
  if (!BETTING.has(game.phase) || a.at !== betStep(game) || !active(game, player(game, a.pid))) return;
  const late = game.phase === 'late';
  if (late ? game.lateDone[a.pid] : game.placed[a.pid]) return;
  const ok = (k) => { const c = captionByKey(game, k); return !!c && !ownCaption(c, a.pid); };
  (game.picks || (game.picks = {}))[a.pid] = (Array.isArray(a.chips) ? a.chips : []).filter(ok).slice(0, late ? chipsLeft(game, a.pid) : CHIPS);
}
function countPicks(game) {
  for (const p of activePlayers(game)) { const keys = (game.picks || {})[p.id]; if (keys && keys.length && !(game.phase === 'late' ? game.lateDone : game.placed)[p.id]) putDown(game, p.id, keys); }
  game.picks = {};
}
function pass(game, a) {
  if (overStep(game, a)) return;
  if (game.phase !== 'late') return fail(game, 'Nothing to pass on.');
  if (!active(game, player(game, a.pid))) return fail(game, 'You join in the next round.');
  game.lateDone[a.pid] = true; delete (game.picks || {})[a.pid];
}
function moreTime(game, a, now) {
  if (game.phase !== 'bets') return fail(game, 'No clock to add to.');
  if (!active(game, player(game, a.pid))) return fail(game, 'You join in the next round.');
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
// The writing ends early once everyone awaited has written; not on account of a phone that is off while there is only one fake,
// because that would throw the one caption away with time still on the clock
function writingIn(game, now) {
  const here = activePlayers(game), wrote = (p) => game.subs[p.id] !== undefined;
  if (!anyOn(game, now) || !here.every(p => wrote(p) || !on(p, now, game))) return false;
  const real = norm(game.cartoon.correct);
  return here.every(wrote) || Object.values(game.subs).filter(t => norm(t) !== real).length >= 2;
}
function drop(game, now) {
  countPicks(game);
  game.clockEnd = null;
  setPhase(game, 'drop', now);
}
function afterDrop(game, now) {
  if (game.chips.some(c => c.ownerId !== game.dealerId)) setPhase(game, 'steal', now);
  else { setPhase(game, 'flip', now); if (game.chips.length || activePlayers(game).length > 1) say(game, 'No chip to take this round.', now); }   // nobody else bet: no steal
}

/* ── the steal ── */
function steal(game, a, now) {
  if (game.phase !== 'steal') return fail(game, 'No chip to take now.');
  if (a.pid !== game.dealerId) return fail(game, 'The dealer takes the chip.');
  takeChip(game, a.chipId, now);
}
function takeChip(game, chipId, now) {
  const chip = game.chips.find(c => c.id === chipId);
  if (!chip || chip.ownerId === game.dealerId) return fail(game, 'Not a chip you can take.');
  chip.stolen = true; chip.fromId = chip.ownerId; chip.ownerId = game.dealerId;
  game.stolen = { chipId: chip.id, fromId: chip.fromId, captionKey: chip.key };
  say(game, `${firstName(player(game, game.dealerId))} takes ${firstName(player(game, chip.fromId))}’s chip.`, now);
  setPhase(game, 'stolen', now);
}

/* ── the flip and the last chips ── */
// The Closed Caption turns over, full screen on every phone, and stays there until the dealer moves on
function flipIt(game, now) {
  game.flipped = true;
  setPhase(game, 'flip', now);
}
function afterFlip(game, now) {
  if (activePlayers(game).some(p => chipsLeft(game, p.id) > 0)) { game.picks = {}; game.clockEnd = now + LATE_MS; setPhase(game, 'late', now); }
  else closeBetting(game, now);
}
// Every bet is in: the table sees the whole board, and the dealer says when the real one comes
function closeBetting(game, now) {
  if (game.phase === 'late') countPicks(game);
  game.clockEnd = null;
  setPhase(game, 'closed', now);
}

/* ── the real caption, the votes and the scoring ── */
// The real caption comes first, alone (owner, Dec 29: "there's been no payoff on the real one"): with the fakes shown ahead
// of it one by one, it was given away by elimination before its turn. Then who wrote the fakes and how the votes fell; then
// the points.
function revealReal(game, now) {
  scoreRound(game);
  realCaption(game).revealed = true;
  setPhase(game, 'real', now);
}
function showVotes(game, now) {
  const real = realCaption(game);
  for (const c of game.captions) {
    c.revealed = true;
    for (const pt of c.points) { const p = player(game, pt.pid); if (p) { p.score += pt.pts; game.roundScores[pt.pid] = (game.roundScores[pt.pid] || 0) + pt.pts; } }
    if (c === real) continue;
    const w = player(game, c.authorId), n = chipsOn(game, c), people = votesFor(game, c);
    if (!w) continue;
    w.fooled += n;                                        // chips: the tie-break
    w.fooledPeople = (w.fooledPeople || 0) + people;      // C32: distinct other players, summed over the game
    const b = (game.best || (game.best = {}))[w.id];   // B32(b)/C32: the fake that fooled the most people (then chips); a tie goes to the later round
    if (!b || people > b.fooled || (people === b.fooled && n >= (b.chips || 0))) game.best[w.id] = { caption: c.text, fooled: people, chips: n, cartoonId: game.cartoon.id, round: game.round };
  }
  // Best first, so the night's list is in the order the votes put them
  for (const c of game.captions.slice().sort((a, b) => votesFor(game, b) - votesFor(game, a))) {
    if (beatsReal(game, c)) noteBeat(game, c, now);
    else if (c !== real && votesFor(game, c)) (game.otherFakes || (game.otherFakes = [])).push(nightEntry(game, c, now));
  }
  setPhase(game, 'votes', now);
}
function toScores(game, now) {
  for (const p of game.players) if (game.roundScores[p.id] === undefined && active(game, p)) game.roundScores[p.id] = 0;
  setPhase(game, 'scores', now);
}
// Every chip scores on its own (BRIEF §2). Points are computed once here and paid when the votes are shown.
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
// A vote is a person: the distinct players who *placed* a chip on a caption, however many chips (a stolen chip was still its
// placer's vote). C32.
const placersOn = (game, c) => game.players.filter(p => game.chips.some(ch => ch.key === c.key && ch.placedBy === p.id)).map(p => p.id);
const votesFor = (game, c) => placersOn(game, c).length;
// Beat the real one (owner, Dec 29): more people voted for the fake than for the real caption. Nothing to tap, no minimum, no
// limit per round; a tie is not a beat. In the round it is only a tag: framing happens once, at the end (see `finalists`).
const beatsReal = (game, c) => c.authorId !== 'real' && votesFor(game, c) > votesFor(game, realCaption(game));
function noteBeat(game, c, now) {
  c.beat = true;
  const w = player(game, c.authorId);
  if (w) w.beat = (w.beat || 0) + 1;
  game.beatTonight.push(nightEntry(game, c, now));
}
// A fake as the night remembers it
function nightEntry(game, c, now) {
  const w = player(game, c.authorId);
  const table = game.players.filter(p => seated(p) && p.id !== c.authorId).map(firstName);   // B29: who was at the table (display names, seat order)
  return { cartoonId: game.cartoon.id, image: game.cartoon.image, caption: c.text, authorId: c.authorId, author: w ? firstName(w) : '', table, at: now, round: game.round, fooled: votesFor(game, c), chips: chipsOn(game, c), margin: votesFor(game, c) - votesFor(game, realCaption(game)) };   // first names only: the winner goes to the Gallery
}

/* ── the dealer's button ── */
// The step a tap is for, as the phones name it
const stepName = (game) => (game.phase === 'ending' ? `ending:${game.step}` : game.phase === 'flip' && game.flipped ? 'flipped' : game.phase);
function next(game, a, now) {
  if (String(a.from || '') !== stepName(game)) return;   // a double tap, or a tap meant for an earlier step: ignored (and acked)
  if (game.phase === 'ending') { if (a.pid !== game.hostId) return fail(game, 'The host moves things along.'); return endingNext(game, now); }
  if (a.pid !== game.dealerId) return fail(game, 'The dealer moves things along.');
  if (now < heldUntil(game)) return fail(game, 'Not yet.');
  dealerStep(game, now, false);
}
// The earliest the dealer may move on from this moment (0: any time). The app's own move-on is not held.
function heldUntil(game) {
  if (game.phase === 'stolen') return game.phaseAt + HOLD_STOLEN_MS;
  if (game.phase === 'flip' && game.flipped) return game.phaseAt + HOLD_FLIP_MS;
  if (game.phase === 'real') return game.phaseAt + HOLD_REAL_MS;
  return 0;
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
    case 'stolen': return flipIt(game, now);   // B2: the button after the steal is the flip
    case 'flip': return game.flipped ? afterFlip(game, now) : flipIt(game, now);
    case 'closed': return revealReal(game, now);
    case 'real': return showVotes(game, now);
    case 'votes': return toScores(game, now);
    case 'scores': return nextRoundOrEnd(game, now);
    default: return fail(game, 'Nothing to advance.');
  }
}
function moveOn(game, a, now) {
  if (a.from !== undefined && a.from !== null && String(a.from) !== stepName(game)) return;   // a second tap, meant for the step before
  if (!dealerAway(game, now)) return fail(game, 'The dealer is here.');
  if (a.pid !== moverId(game, now)) return fail(game, 'Only the host can move on.');
  if (now < heldUntil(game)) return fail(game, 'Not yet.');   // the big moments hold for everyone
  const d = player(game, waitedOnId(game));
  if (game.phase === 'ending') endingNext(game, now);   // S1: the host's step (step 2 still waits for the vote to close)
  else dealerStep(game, now, true);
  if (!game.error) say(game, `The table moved on without ${firstName(d)}.`, now);
}

/* ── between rounds ── */
// The seat the deal passes to after this round. A lap ends when everyone seated has dealt in it, counted per player and not
// by the seat number, so it does not matter which seat dealt first. Left in seat order; a seat whose phone has been off a
// while is passed over while someone else still has a turn in this lap, and then gets its turn: a phone that went dark during
// the reveal never costs its player the deal, or ends the game early. Returns { seat, lapEnds }.
function nextSeat(game, now) {
  const n = game.players.length;
  const find = (lap, awayToo) => {
    for (let k = 1; k <= n; k++) {
      const s = (game.dealerSeat + k) % n, p = game.players[s];
      if (seated(p) && (p.deals || 0) < lap && (awayToo || offFor(p, now) < DEALER_AWAY_MS)) return s;
    }
    return -1;
  };
  for (const [lap, awayToo] of [[game.lap, false], [game.lap, true], [game.lap + 1, false], [game.lap + 1, true]]) {
    const seat = find(lap, awayToo);
    if (seat >= 0) return { seat, lapEnds: lap > game.lap };
  }
  return { seat: Math.max(0, game.players.findIndex(seated)), lapEnds: true };
}
function giveDeal(game, seat) {
  const p = game.players[seat];
  game.dealerSeat = seat; game.dealerId = p.id; p.deals = (p.deals || 0) + 1;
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
  giveDeal(game, seat);
  pruneGone(game);
  deal(game, now);
}
// S8: a seat somebody left (they tapped Leave) is dropped from the array at the round boundary. Nothing downstream needs its
// row: standings and the ending are built from seated players, chips are cleared by the deal, a beaten caption carries its
// author's name as text. A seat whose phone is only off (fifteen minutes, or taken out by the host) stays, unseated: when the
// phone comes back, so does its player, with their score (owner, Dec 29).
function pruneGone(game) {
  if (!game.players.some(p => p.left)) return;
  game.players = game.players.filter(p => !p.left);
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
  for (const p of here) if (p.fromRound > game.round) delete game.ratingSnap[p.id];   // here only for a round they sat out: not a game of theirs
  const bonus = Object.fromEntries(here.map(p => [p.id, p.beat || 0]));   // +4 rating per fake that beat the real caption, capped in rating.js
  const settled = Rating.settle(game.ratingSnap, scores, seatsForRating, game.seed + '|' + game.gameNo, null, scale, finish, bonus);
  // The next game at this table starts from here: a phone that stays connected never says hello again, so its rating, its
  // count of games and the lines it has seen move on now, exactly as the phone moves them (net.js rememberFromView)
  for (const p of here) {
    const r = settled.rows[p.id]; if (!r) continue;
    const seenLines = [...((p.career && p.career.seenLines) || []), r.line && r.line.key, r.extra && r.extra.key].filter(Boolean);
    p.career = { rating: r.after, games: r.games, seenLines: Rating.cleanSeenLines(seenLines) || [] };
  }
  for (const p of here) p.gamesHere = (p.gamesHere || 0) + 1;   // C22: a game behind them in this room, before the phone re-sends its career
  game.ending = {
    winnerIds: winners.map(p => p.id),
    standings: sorted.map(p => ({ pid: p.id, score: p.score, fooled: p.fooled, fooledPeople: p.fooledPeople || 0, beat: p.beat || 0, finish: finish[p.id], best: (game.best || {})[p.id] ? { ...game.best[p.id] } : null })),   // B32(b), C32
    verdicts: settled.order.map(id => { const r = settled.rows[id]; return { pid: id, rating: r.after, delta: r.delta, title: r.title, provisional: !!r.provisional, line: r.line ? r.line.text : null, extra: r.extra ? r.extra.text : null, lineKeys: [r.line && r.line.key, r.extra && r.extra.key].filter(Boolean) }; }),   // D12: provisional travels
    finalists: finalistsOf(game), framed: null, voteClosed: false,
  };
  if (game.ending.finalists.length < 2) resolveNight(game);   // one is framed without a vote; none, and nothing is
  game.finaleVotes = {};
  game.clockEnd = null; game.timerEnd = null;
  setPhase(game, 'ending', now, 0);
}
// Framed (owner, Dec 29, second ruling): one a night. The three fakes that beat the real caption by the most come back (level
// ones by the most votes, then the most chips, then the later round). Places left over go to the fakes with the most votes
// that did not beat it, so there is a vote every night ("always hold the framing vote"). Everyone taps a favorite that is not
// their own, and the winner is framed. With one fake voted for all night it is framed without a vote; with none, nothing is.
const by = (...keys) => (a, b) => { for (const k of keys) if ((b[k] || 0) !== (a[k] || 0)) return (b[k] || 0) - (a[k] || 0); return 0; };
const finalistsOf = (game) => [...game.beatTonight.slice().sort(by('margin', 'fooled', 'chips', 'round')), ...(game.otherFakes || []).slice().sort(by('fooled', 'margin', 'chips', 'round'))].slice(0, FINALISTS);
// R7: who still has to vote: seated, with something to vote for that is not their own, and on (or only just off: a glance at
// a text never closes the vote)
function voters(game, now) {
  return game.players.filter(p => seated(p) && on(p, now, game) && game.ending.finalists.some(f => f.authorId !== p.id));
}
const voteOpen = (game) => game.phase === 'ending' && game.step === 2 && game.ending.finalists.length >= 2 && !game.ending.voteClosed;
function votesIn(game, now) {
  if (now - game.phaseAt >= VOTE_MS) return true;
  return game.players.some(p => seated(p) && on(p, now, game)) && voters(game, now).every(p => game.finaleVotes[p.id] !== undefined);
}
function endingNext(game, now) {
  if (game.step === 0) return setPhase(game, 'ending', now, 1);
  if (game.step === 1) return setPhase(game, 'ending', now, game.ending.finalists.length >= 2 ? 2 : 3);
  if (game.step === 2) {
    if (voteOpen(game) && !votesIn(game, now)) return fail(game, 'The vote is still open.');
    if (voteOpen(game)) { game.ending.voteClosed = true; resolveNight(game); }
    return setPhase(game, 'ending', now, 3);
  }
}
function finaleVote(game, a, now) {
  if (game.phase !== 'ending' || game.step !== 2) return fail(game, 'No vote open.');
  if (game.ending.finalists.length < 2) return fail(game, 'Only one to choose from.');
  if (game.ending.voteClosed) return fail(game, 'The vote is closed.');
  if (!seated(player(game, a.pid))) return fail(game, 'Not at this table.');
  const i = game.ending.finalists.findIndex(f => f.cartoonId === Number(a.cartoonId) && norm(f.caption) === norm(a.caption));
  if (i < 0) return fail(game, 'Not one of tonight’s.');
  if (game.ending.finalists[i].authorId === a.pid) return fail(game, 'Not your own.');
  game.finaleVotes[a.pid] = i;
}
// The one that is framed: the most votes. A tie (or a vote nobody cast) goes to the one that beat the real caption by more,
// which is the finalists' own order, so there is always exactly one.
function resolveNight(game) {
  const { finalists } = game.ending;
  if (!finalists.length) return;
  const counts = finalists.map((f, i) => Object.values(game.finaleVotes).filter(v => v === i).length);
  const most = Math.max(...counts), i = counts.indexOf(most), f = finalists[i];
  game.ending.framed = { cartoonId: f.cartoonId, image: f.image, caption: f.caption, authorId: f.authorId, author: f.author, table: (f.table || []).slice(), at: f.at,
    votes: most, cast: counts.reduce((a, b) => a + b, 0), tied: most > 0 && counts.filter(c => c === most).length > 1 };
}
function playAgain(game, a, now) {
  if (a.pid !== game.hostId) return fail(game, 'Only the host starts a new game.');
  if (game.phase !== 'ending') return fail(game, 'The game is still going.');
  if (!game.ending.framed) resolveNight(game);   // a Play again before or during the vote still settles the night
  const nw = game.ending.framed;
  game.lastGame = {   // B16: the next lobby remembers the game just played
    winnerNames: game.ending.winnerIds.map(id => player(game, id)).filter(Boolean).map(firstName),
    nightWinner: nw ? { author: nw.author, caption: nw.caption, cartoonId: nw.cartoonId, image: nw.image, table: (nw.table || []).slice(), at: nw.at } : null,
  };
  game.players = game.players.filter(seated);
  for (const p of game.players) { p.score = 0; p.fooled = 0; p.fooledPeople = 0; p.beat = 0; p.deals = 0; p.fromRound = 0; }
  game.beatTonight = []; game.otherFakes = [];
  game.round = 0; game.lap = 0; game.cartoon = null; game.usedCardIds = []; game.recycleSaid = false;
  game.captions = []; game.chips = []; game.subs = {}; game.skips = []; game.stolen = null; game.flipped = false;
  game.roundScores = {}; game.ending = null; game.finaleVotes = {}; game.message = null; game.best = {};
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
  if (which === 'clock' && game.phase === 'late') return closeBetting(game, now);
  if (which === 'beat' && game.phase === 'drop') return afterDrop(game, now);
  // anything else: a timer that outlived its phase; nothing to do
}
// The two places where nobody but the host has a button and no "Move on" stands in: the lobby and the last screen
const onlyHostMoves = (game) => game.phase === 'lobby' || (game.phase === 'ending' && game.step >= 3);
// Housekeeping after every action: who is gone, who hosts, and the steps that end early when everyone is in
function settle(game, now) {
  let again = true;
  for (let guard = 0; again && guard < 4; guard++) {
    again = false;
    if (game.players.some(p => p.connected)) for (const p of game.players) if (!p.gone && !p.connected && p.disconnectedAt && now - p.disconnectedAt >= GONE_MS) { p.gone = true; again = true; }
    if (game.phase === 'lobby') {
      const before = game.players.length;
      game.players = game.players.filter(p => !p.gone);
      if (game.players.length !== before) { assignDisplayNames(game); recolorLobby(game); again = true; }
    }
    const host = player(game, game.hostId);
    const hostWait = onlyHostMoves(game) && host && offFor(host, now) >= HOST_AWAY_MS && game.players.some(p => seated(p) && p.connected);
    if (!host || host.gone || hostWait) {
      const nh = game.players.find(p => seated(p) && p.connected) || game.players.find(seated);
      // Off for a while is not gone (sending the invites takes the host out of the app): the next phone stands in until they return
      if (nh && nh.id !== game.hostId) { game.standInFor = hostWait && !host.gone ? game.standInFor || host.id : null; game.hostId = nh.id; if (game.phase !== 'lobby') say(game, `${firstName(nh)} is hosting now.`, now); again = true; }
    }
    if (game.phase === 'lobby') defaultLength(game);   // B14
    // Nobody left at the table is in this round (everyone was away past the limit and came back, or only late joiners remain):
    // it could never be written or skipped, so it is dealt again with everyone in it
    if (game.phase === 'write' && !activePlayers(game).length && game.players.some(p => seated(p) && p.connected)) {
      for (const p of game.players) if (seated(p)) p.fromRound = game.round;
      if (!seated(player(game, game.dealerId))) { const { seat, lapEnds } = nextSeat(game, now); if (lapEnds) game.lap = Math.min(game.lap + 1, game.laps || Infinity); giveDeal(game, seat); }
      deal(game, now, true); say(game, 'New cartoon. Everyone is in.', now); again = true;
    } else if (game.phase === 'write' && skipVotes(game) >= skipNeeded(game)) { deal(game, now, true); say(game, 'The table skipped that one.', now); again = true; }
    else if (game.phase === 'write' && writingIn(game, now)) { endWriting(game, now); again = true; }
    else if (game.phase === 'bets' && betsIn(game, now)) { drop(game, now); again = true; }
    else if (game.phase === 'late' && lateIn(game, now)) { closeBetting(game, now); again = true; }
  }
  const away = dealerAway(game, now);
  const awaited = away && player(game, waitedOnId(game));
  if (awaited && !awaited.gone && !game.dealerAwayNow) say(game, `${firstName(awaited)}’s phone has gone quiet.`, now);   // R12 (the host in the ending, S1)
  game.dealerAwayNow = away;
  game.offNow = IN_ROUND.has(game.phase) ? game.players.filter(p => isOff(p, now)).map(p => p.id) : [];
  game.nextUpNow = nextDealerId(game, now);   // on the game, so "Sam deals next" is corrected on every phone when Sam's has been off a while
  // R7: the vote closes on its own when everyone has voted or the clock runs out (a change, so it is broadcast)
  if (voteOpen(game) && votesIn(game, now)) { game.ending.voteClosed = true; resolveNight(game); }
}
// The next moment the server must act on this room, or null
function nextDeadline(game, now = Date.now()) {
  const due = [];
  const add = (at, action) => { if (at !== null && at !== undefined && Number.isFinite(at)) due.push({ at, action }); };
  if (game.phase === 'write') add(game.timerEnd, { type: 'clock_end', which: 'timer' });
  if (BETTING.has(game.phase)) add(game.clockEnd, { type: 'clock_end', which: 'clock' });
  if (game.phase === 'drop') add(game.phaseAt + BEAT_DROP_MS, { type: 'clock_end', which: 'beat' });
  // A housekeeping tick is due once: one the last apply already settled is done, and firing it again and again would spin.
  // That is measured from the moment of that apply, not from `now`: a millisecond can pass between the two, and a tick that
  // fell in it was lost, so the table waited for a phone that was off until somebody tapped. Clocks and beats may be overdue
  // (after a restore): they always move the game on, so they fire at once.
  const settled = Number.isFinite(game.settledAt) ? game.settledAt : now;
  const tick = (at) => { if (at > settled) add(at, { type: 'tick' }); };
  for (const p of game.players) {
    if (p.connected || !p.disconnectedAt || p.gone) continue;
    const base = p.disconnectedAt;
    if (game.phase === 'write' || BETTING.has(game.phase) || voteOpen(game)) tick(base + awayWait(game));   // the table moves on without an off phone
    if (IN_ROUND.has(game.phase)) tick(base + DEALER_AWAY_MS);
    if (p.id === game.hostId && endingWaitsOnHost(game)) tick(base + DEALER_AWAY_MS);   // S1: the moment the table may move on without the host
    if (p.id === game.hostId && onlyHostMoves(game)) tick(base + HOST_AWAY_MS);
    tick(base + GONE_MS);
  }
  if (voteOpen(game)) add(game.phaseAt + VOTE_MS, { type: 'tick' });   // like a clock, it always moves the game on, so it may be overdue
  const overdue = due.filter(d => d.at <= now);   // these fire now, the clocks and beats ahead of any tick
  if (overdue.length) return overdue.find(d => d.action.type !== 'tick') || overdue[0];
  if (!due.length) return null;
  return due.reduce((a, b) => (b.at < a.at ? b : a));
}
const isOver = (game) => game.phase === 'ending';

/* ── the view ── */
// The last game's framed caption is for the phones that were at the table for it (their Gallery); someone who sat down since
// hears only whose it was
function nightWinnerFor(game, p) {
  const w = game.lastGame.nightWinner;
  return !w ? null : p && p.gamesHere ? { ...w } : { author: w.author };
}
function viewFor(game, pid, now = Date.now()) {
  const me = player(game, pid);
  const showCaptions = CAPTIONS_SHOWN.has(game.phase);
  const chipsVisible = showCaptions && !['read', 'bets'].includes(game.phase);
  const late = game.phase === 'late';   // the last chips are secret too, until the betting closes (owner, Dec 29)
  const blindLeft = (id) => CHIPS - chipsOf(game, id).filter(ch => ch.blind).length;
  const myChips = me ? chipsOf(game, pid) : [];
  const ending = game.ending;
  const open = voteOpen(game);
  const finishOf = (id) => { const s = ending && ending.standings.find(x => x.pid === id); return s ? s.finish : null; };
  return {
    code: game.code,
    phase: game.phase, step: game.step, phaseAt: game.phaseAt,
    round: game.round, lap: game.lap, laps: game.laps, gameNo: game.gameNo,
    settings: { ...game.settings, lengthChosen: !!game.lengthChosen },
    estimateMin: game.phase === 'lobby' ? estimateMin(game) : null,   // B14
    lastGame: game.phase === 'lobby' && game.lastGame ? { winnerNames: game.lastGame.winnerNames.slice(), nightWinner: nightWinnerFor(game, me) } : null,   // B16
    hostId: game.hostId, dealerId: game.dealerId,
    nextDealerId: nextDealerId(game, now), lastRound: endsAfterThisRound(game, now),
    players: game.players.map(p => ({
      id: p.id, name: p.name, displayName: p.displayName || p.name, color: p.color, score: p.score,
      connected: p.connected, away: !p.connected && !p.gone, gone: !!p.gone, off: IN_ROUND.has(game.phase) && isOff(p, now),   // off: long enough for the host to remove them
      wrote: game.subs[p.id] !== undefined,
      placed: late ? !!game.lateDone[p.id] : !!game.placed[p.id],
      chipsLeft: p.id === pid ? chipsLeft(game, p.id) : game.phase === 'bets' ? CHIPS : late ? blindLeft(p.id) : chipsLeft(game, p.id),   // what the others placed shows once everyone's is down, not before
      skip: game.skips.includes(p.id), fooled: p.fooled, fooledPeople: p.fooledPeople || 0, beat: p.beat || 0,
      sittingOut: IN_ROUND.has(game.phase) && !active(game, p) && !p.gone,
      finish: game.phase === 'ending' ? finishOf(p.id) : null,
      voted: open ? game.finaleVotes[p.id] !== undefined : null,   // S3: who has voted while the framed caption of the night vote is open (never for what)
    })),
    cartoon: game.cartoon && game.phase !== 'lobby' ? { id: game.cartoon.id, image: game.cartoon.image, video: game.cartoon.video || null, living: game.cartoon.living || null, title: TITLED.has(game.phase) ? game.cartoon.title : null } : null,   // a title can hint at the real caption: it comes with it
    timerEnd: game.phase === 'write' ? game.timerEnd : null,
    timerPaused: game.phase === 'write' && !!game.timerPaused,
    clockEnd: BETTING.has(game.phase) ? game.clockEnd : null,
    nextAt: heldUntil(game) || null,   // the dealer's button opens then (stolen, the turned Closed Caption, the real caption)
    betsMs: game.phase === 'bets' ? betsMsFor(game.captions.length) : null,   // B7
    moreTimeUsed: game.moreTimeUsed,
    skipVotes: skipVotes(game), skipNeeded: IN_ROUND.has(game.phase) ? skipNeeded(game) : 0,
    captions: showCaptions ? game.captions.map(c => ({
      key: c.key, letter: c.letter,
      text: c.faceDown && !game.flipped ? null : c.text,
      mine: ownCaption(c, pid),
      faceDown: c.faceDown,
      votes: c.revealed ? placersOn(game, c) : [],   // who voted for it, by original placer, seat order
      authorId: c.revealed ? c.authorId : null,
      alsoBy: c.revealed ? (c.alsoBy || []).slice() : [],   // every player who wrote the real caption word for word
      real: c.revealed ? c.authorId === 'real' : null,
      chips: chipsVisible ? game.chips.filter(ch => ch.key === c.key && (ch.blind || !late)).map(ch => ({ id: ch.id, ownerId: ch.ownerId, placedBy: ch.placedBy, blind: ch.blind, stolen: ch.stolen, fromId: ch.fromId })) : [],
      beat: !!c.beat, revealed: c.revealed,
      points: c.revealed ? c.points.map(x => ({ ...x })) : [],
    })) : [],
    myBet: BETTING.has(game.phase)
      ? { placed: late ? !!game.lateDone[pid] : !!game.placed[pid], chips: myChips.filter(ch => ch.blind !== late).map(ch => ch.key), picks: ((game.picks || {})[pid] || []).slice() }
      : { placed: false, chips: [] },
    missed: game.phase === 'read' && !!me && active(game, me) && game.subs[pid] === undefined,   // the writing ended without one of theirs
    stolen: game.stolen ? { ...game.stolen } : null,
    firstGame: !!(me && (!me.career || !me.career.games) && !me.gamesHere),   // C22: no career (or 0 games) and no game finished here
    flipped: game.flipped,
    roundScores: game.phase === 'scores' ? { ...game.roundScores } : {},
    dealerAway: dealerAway(game, now), moverId: moverId(game, now),
    ending: ending ? {
      winnerIds: ending.winnerIds.slice(),
      standings: ending.standings.map(s => ({ ...s, best: s.best ? { ...s.best } : null })),
      verdicts: ending.verdicts.map(v => ({ pid: v.pid, rating: v.rating, delta: v.delta, title: v.title, provisional: !!v.provisional, line: v.line, extra: v.extra, lineKeys: v.lineKeys })),
      finalists: ending.finalists.map((f, i) => ({ cartoonId: f.cartoonId, image: f.image, caption: f.caption, authorId: f.authorId, author: f.author, myVote: game.finaleVotes[pid] === i })),
      beatCount: game.beatTonight.length,   // how many beat the real caption tonight, finalists included
      voteOpen: open, voteEnds: open ? game.phaseAt + VOTE_MS : null,
      framed: ending.framed && !open && (game.step >= 2 || ending.finalists.length > 1) ? { ...ending.framed, table: ending.framed.table.slice() } : null,   // the winner, with its votes: { …, votes, cast, tied }
    } : null,
    message: game.message ? { ...game.message } : null,
  };
}

// A sealed copy from an older version of the app, brought up to this one (the server calls it on every restore)
function upgrade(game) {
  if (!PHASES.includes(game.phase)) game.phase = 'scores';   // caught in a step that no longer exists (before Dec 29)
  if (!game.beatTonight) game.beatTonight = game.framedTonight || [];
  if (!game.otherFakes) game.otherFakes = [];
  if (!game.picks) game.picks = {};
  delete game.framedTonight;
  for (const c of game.captions || []) { if (c.beat === undefined) c.beat = !!c.framed; delete c.framed; }
  game.players.forEach((p, i) => {
    if (p.beat === undefined) p.beat = p.framed || 0;
    delete p.framed;
    if (p.deals === undefined) p.deals = Math.max(0, game.lap - (i <= game.dealerSeat ? 0 : 1));
  });
  if (game.ending && !game.ending.finalists) {   // its votes were for places in the longer list
    const old = game.beatTonight, votes = game.finaleVotes || {};
    game.ending.finalists = finalistsOf(game); game.ending.framed = null; game.finaleVotes = {};
    for (const [pid, i] of Object.entries(votes)) { const k = game.ending.finalists.indexOf(old[i]); if (k >= 0) game.finaleVotes[pid] = k; }
    for (const s of game.ending.standings) { if (s.beat === undefined) s.beat = s.framed || 0; delete s.framed; }
    delete game.ending.nightWinners;
    if (game.ending.voteClosed || game.step >= 3 || game.ending.finalists.length < 2) { game.ending.voteClosed = true; resolveNight(game); }
  }
  return game;
}

module.exports = {
  createGame, apply, viewFor, nextDeadline, isOver, upgrade,
  PHASES, TIMERS, LENGTHS, MIN_PLAYERS, MAX_PLAYERS, MAX_SEATS, CAPTION_MAX, NAME_MAX, cleanName, cleanText, cpLength,
  GONE_MS, BACK_GRACE_MS, DEALER_AWAY_MS, AWAY_WAIT_MS, AWAY_WAIT_WRITE_MS, VOTE_MS,
  BEAT_DROP_MS, HOLD_STOLEN_MS, HOLD_FLIP_MS, HOLD_REAL_MS, BETS_MS, BETS_MAX_MS, betsMsFor, LATE_MS, MORE_MS, FINALISTS, HOST_AWAY_MS, FACE_DOWN_REAL, BIG_TABLE,
  // for the tests and the server
  _: { seated, active, dealerAway, moverId, chipsLeft, hashSeed, assignDisplayNames, estimateMin },
};
