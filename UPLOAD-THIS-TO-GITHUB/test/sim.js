// test/sim.js — a table of pretend phones driving the engine, with a fake clock.
'use strict';
const assert = require('node:assert/strict');
const E = require('../engine');

const NAMES = ['Nick', 'Sam', 'Dana', 'Lee', 'Max', 'Ava', 'Kim', 'Joe'];

class Table {
  constructor({ n = 3, seed = 'seed', settings = {}, now = 1766600000000 } = {}) {
    this.now = now;
    this.game = E.createGame({ code: 'TEST', seed, settings, now });
    this.pids = [];
    for (let i = 0; i < n; i++) this.join(NAMES[i]);
  }
  // a table around a game that exists already (a restored copy)
  static from(game, now) { const t = Object.create(Table.prototype); t.game = game; t.now = now; t.pids = game.players.map(p => p.id); return t; }
  pid(i) { return this.pids[i]; }
  get g() { return this.game; }
  get host() { return this.game.hostId; }
  get dealer() { return this.game.dealerId; }
  // apply and assert it took; returns the game
  do(action, { expectError = false } = {}) {
    E.apply(this.game, action, this.now);
    if (expectError) assert.ok(this.game.error, `expected an error for ${JSON.stringify(action)}`);
    else assert.equal(this.game.error, null, `${JSON.stringify(action)} → ${this.game.error}`);
    return this.game;
  }
  try(action) { E.apply(this.game, action, this.now); return this.game.error; }
  join(name, extra = {}) {
    const pid = 'p_' + (name || 'x').toLowerCase().replace(/[^a-z]/g, '') + this.pids.length;
    this.do({ type: 'join', pid, name, ...extra });
    this.pids.push(pid);
    return pid;
  }
  view(pid) { return E.viewFor(this.game, pid, this.now); }
  views() { return this.pids.map(p => this.view(p)); }
  // advance the fake clock, firing due timers in order
  tick(ms = 0) {
    const until = this.now + ms;
    for (let guard = 0; guard < 50; guard++) {
      const d = E.nextDeadline(this.game, this.now);
      if (!d || d.at > until) break;
      this.now = Math.max(this.now, d.at);
      E.apply(this.game, d.action, this.now);
    }
    this.now = until;
    E.apply(this.game, { type: 'tick' }, this.now);
  }
  // fire whatever is due right now (beats)
  beat() { const d = E.nextDeadline(this.game, this.now); if (d) { this.now = Math.max(this.now, d.at); E.apply(this.game, d.action, this.now); } }
  start() { this.do({ type: 'start', pid: this.host }); }
  active() { return this.game.players.filter(p => E._.active(this.game, p)); }
  // everyone writes
  writeAll(textFor = (p, i) => `Caption from ${p.name} ${this.game.round}.`) {
    this.active().forEach((p, i) => this.do({ type: 'caption', pid: p.id, text: textFor(p, i) }));
  }
  captions() { return this.game.captions; }
  keyOf(pred) { const c = this.game.captions.find(pred); assert.ok(c, 'no caption matches'); return c.key; }
  realKey() { return this.keyOf(c => c.authorId === 'real'); }
  fakeKeyNotBy(pid) { return this.keyOf(c => c.authorId !== 'real' && c.authorId !== pid); }
  // The engine refuses the dealer's tap before the hold is over (stolen, the turned Closed Caption, the real caption); the
  // harness waits the hold out. The refusals have their own tests, which apply `next` themselves.
  next(from, pid = this.dealer) {
    const step = this.game.phase === 'flip' && this.game.flipped ? 'flipped' : this.game.phase;
    const at = this.view(pid).nextAt;
    if (from === step && at && this.now < at) this.now = at;
    this.do({ type: 'next', pid, from });
  }
  // the dealer taps from `closed` on: closed → real → votes → scores, stopping at `to`
  revealTo(to) {
    const steps = ['closed', 'real', 'votes', 'scores'];
    assert.ok(steps.includes(this.game.phase), `the betting is not over: ${this.game.phase}`);
    while (this.game.phase !== to) {
      const at = steps.indexOf(this.game.phase);
      assert.ok(at >= 0 && at < steps.indexOf(to), `${this.game.phase} is past ${to}`);
      this.next(this.game.phase);
      assert.equal(this.game.phase, steps[at + 1]);
    }
  }
  revealAll() { this.revealTo('scores'); }
  // from the drop (or any step after it) to `closed`: the dealer steals `pick(pool)` (or the first stealable chip), the flip, and every late chip is
  // `lateFor(p)` or passed
  toClosed({ pick = null, lateFor = null } = {}) {
    const g = this.game;
    if (g.phase === 'drop') this.beat();
    if (g.phase === 'steal') {
      const pool = g.chips.filter(c => c.ownerId !== g.dealerId);
      const chip = pick ? pick(pool, g) : pool[0];
      assert.ok(chip, 'no such chip to steal');
      this.do({ type: 'steal', pid: this.dealer, chipId: chip.id });
      assert.equal(g.phase, 'stolen');
    }
    if (g.phase === 'stolen') this.next('stolen');
    else if (g.phase === 'flip' && !g.flipped) this.next('flip');
    if (g.phase === 'flip') { assert.ok(g.flipped); this.next('flipped'); }
    if (g.phase === 'late') {
      for (const p of this.active()) {
        if (!E._.chipsLeft(g, p.id) || g.lateDone[p.id]) continue;
        const k = lateFor ? lateFor(p) : null;
        if (k && k.length) this.do({ type: 'bet', pid: p.id, chips: k }); else this.do({ type: 'pass', pid: p.id });
      }
      if (g.phase === 'late') this.tick(E.LATE_MS + 1);
    }
    assert.equal(g.phase, 'closed');
  }
  // play out whatever betting remains with a given plan: betFor(p) → keys[] | null (sit out / pass)
  blindBets(betFor) {
    for (const p of this.active()) { const k = betFor(p); if (k && k.length) this.do({ type: 'bet', pid: p.id, chips: k }); }
  }
}

// A whole round with a plan. Returns the game at the scores phase.
function playRound(t, plan = {}) {
  const g = t.g;
  assert.equal(g.phase, 'write');
  t.writeAll(plan.textFor);
  if (g.phase === 'write') t.tick((g.settings.timer || 1) * 1000 + 1);   // someone didn't write: the clock ends it
  assert.equal(g.phase, 'read');
  t.next('read');
  assert.equal(g.phase, 'bets');
  const betFor = plan.betFor || ((p) => [t.fakeKeyNotBy(p.id)]);
  t.blindBets(betFor);
  if (g.phase === 'bets') t.tick(E.BETS_MS + E.MORE_MS + 1);
  assert.equal(g.phase, 'drop');
  t.toClosed({ pick: plan.stealChip, lateFor: plan.lateFor });
  if (plan.onReveal) plan.onReveal(t);   // at `closed`, every bet in
  t.revealAll();
  return g;
}

// A whole game. plan.beats: what beat the real caption tonight, put in place before the last tap (see `beatBy`)
function playGame(t, plan = {}) {
  t.start();
  let rounds = 0;
  while (t.g.phase !== 'ending') {
    playRound(t, plan);
    rounds++;
    assert.ok(rounds < 200, 'runaway game');
    if (plan.beats && t.view(t.dealer).lastRound) t.g.beatTonight = plan.beats;
    if (t.g.phase === 'scores') t.next('scores');
  }
  return rounds;
}

// From wherever the game stands to the ending's last screen, everyone on and doing the plain thing
function playOut(t) {
  const g = t.g;
  for (let guard = 0; guard < 400; guard++) {
    if (g.phase === 'ending' && g.step === 3) return g;
    const step = g.phase === 'flip' && g.flipped ? 'flipped' : g.phase, by = t.active().map(p => p.id);
    if (g.phase === 'lobby') t.start();
    else if (step === 'write') by.filter(p => g.subs[p] === undefined).forEach((p) => t.do({ type: 'caption', pid: p, text: `On from ${p}, ${g.round}.` }));
    else if (step === 'bets') { by.filter(p => !g.placed[p]).forEach(p => t.do({ type: 'bet', pid: p, chips: [t.captions().find(c => c.authorId !== p && !c.alsoBy.includes(p)).key] })); if (g.phase === 'bets') t.tick(E.BETS_MAX_MS); }
    else if (step === 'drop') t.beat();
    else if (step === 'steal') t.do({ type: 'steal', pid: t.dealer, chipId: g.chips.find(c => c.ownerId !== t.dealer).id });
    else if (step === 'late') { by.filter(p => !g.lateDone[p] && E._.chipsLeft(g, p)).forEach(p => t.do({ type: 'pass', pid: p })); if (g.phase === 'late') t.tick(E.LATE_MS); }
    else if (step === 'ending') { if (t.view(t.host).ending.voteOpen) t.tick(E.VOTE_MS); t.next('ending:' + g.step, t.host); }
    else t.next(step);
  }
  throw new Error('the game never ended: ' + g.phase);
}

// One entry of tonight's list: seat i's fake, on cartoon `cartoonId`
const beatBy = (t, i, cartoonId, caption, more = {}) => ({ cartoonId, image: `card_${cartoonId}.jpg`, caption, authorId: t.pid(i), author: NAMES[i], table: t.pids.map((p, k) => NAMES[k]).filter((x, k) => k !== i), at: 1, round: 1, fooled: 1, chips: 1, margin: 1, ...more });
// A finished game, at the vote between these (two or three of them)
function atVote(opts, beats) {
  const t = new Table({ settings: { length: 'once' }, ...opts });
  playGame(t, { beats: beats(t) });
  t.next('ending:0', t.host); t.next('ending:1', t.host);
  assert.equal(t.g.step, 2);
  return t;
}
const oneTwo = (t) => [beatBy(t, 0, 113, 'One.', { margin: 2, fooled: 2 }), beatBy(t, 1, 114, 'Two.')];   // Nick's ranks first, Sam's second

module.exports = { Table, playRound, playGame, playOut, beatBy, atVote, oneTwo, NAMES };
