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
  // B2: the dealer's tap from `stolen` is refused inside the 2.5 s hold; the harness waits it out (the refusal has its own test)
  next(from, pid = this.dealer) {
    if (from === 'stolen' && this.game.phase === 'stolen' && this.now - this.game.phaseAt < E.HOLD_STOLEN_MS) this.now = this.game.phaseAt + E.HOLD_STOLEN_MS;
    this.do({ type: 'next', pid, from });
  }
  // dealer taps through the reveal into the scores phase
  // (through the Frame moment: everyone passes, unless the caller wants the votes — then `revealAll(false)` stops at `frame`)
  revealAll(passFrame = true) {
    while (this.game.phase === 'reveal') this.next(`reveal:${this.game.step}`);
    if (!passFrame) return;
    this.frameAll();
    assert.equal(this.game.phase, 'scores');
  }
  // a player who already gave a Bravo on a reveal step keeps it (re-sent, which marks them done); the rest pass with None
  frameAll() {
    if (this.game.phase !== 'frame') return;
    for (const p of this.active()) {
      if (this.game.frameDone[p.id]) continue;
      const mine = this.game.captions.find(c => c.bravos.includes(p.id));
      if (mine) this.do({ type: 'bravo', pid: p.id, key: mine.key, on: true }); else this.do({ type: 'frame_none', pid: p.id });
      if (this.game.phase !== 'frame') break;
    }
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
  t.beat();
  if (g.phase === 'steal') {
    const pool = g.chips.filter(c => c.ownerId !== g.dealerId);
    const chip = plan.stealChip ? plan.stealChip(pool, g) : pool[0];
    t.do({ type: 'steal', pid: t.dealer, chipId: chip.id });
    assert.equal(g.phase, 'stolen');
    t.now += E.HOLD_STOLEN_MS;
    t.next('stolen');
  }
  assert.equal(g.phase, 'flip');
  t.next('flip');
  assert.ok(g.flipped);
  t.beat();
  if (g.phase === 'late') {
    for (const p of t.active()) {
      if (!E._.chipsLeft(g, p.id) || g.lateDone[p.id]) continue;
      const k = plan.lateFor ? plan.lateFor(p) : null;
      if (k && k.length) t.do({ type: 'bet', pid: p.id, chips: k }); else t.do({ type: 'pass', pid: p.id });
    }
    if (g.phase === 'late') t.tick(E.LATE_MS + 1);
  }
  assert.equal(g.phase, 'reveal');
  if (plan.onReveal) plan.onReveal(t);
  t.revealAll();
  return g;
}

function playGame(t, plan = {}) {
  t.start();
  let rounds = 0;
  while (t.g.phase !== 'ending') {
    playRound(t, plan);
    rounds++;
    assert.ok(rounds < 200, 'runaway game');
    if (t.g.phase === 'scores') t.next('scores');
  }
  return rounds;
}

module.exports = { Table, playRound, playGame, NAMES };
