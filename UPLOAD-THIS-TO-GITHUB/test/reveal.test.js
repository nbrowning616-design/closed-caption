// test/reveal.test.js — the reveal, rebuilt (Dec 29; PROTOCOL.md Decisions, "The reveal, rebuilt"): the steps from the steal to
// the scores, the holds, what each phone may know when, votes and framing, and the rating bonus and upgrades that hang off it.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../engine');
const Rating = require('../rating');
const Store = require('../store');
const { Table, playRound } = require('./sim');

function tableWhere(pred, opts = {}, write = (t) => t.writeAll()) {
  for (let s = 0; s < 400; s++) {
    const t = new Table({ ...opts, seed: 'reveal-' + s });
    t.start();
    write(t);
    if (t.g.phase === 'read' && pred(t)) return t;
  }
  throw new Error('no seed satisfies the predicate');
}
const faceDownIsReal = (t) => t.captions()[0].authorId === 'real';
const faceDownIsFake = (t) => !faceDownIsReal(t);
const fakeBy = (t, i) => t.keyOf(c => c.authorId === t.pid(i));
const capOf = (t, key, pid = t.pid(0)) => t.view(pid).captions.find(c => c.key === key);
const playerOf = (t, pid) => t.view(pid).players.find(p => p.id === pid);
// Bets by seat: plan[i] = the keys seat i backs (null: sits out). Ends with the table at `drop`.
function bets(t, plan) {
  t.next('read');
  t.pids.forEach((pid, i) => { if (plan[i]) t.do({ type: 'bet', pid, chips: plan[i] }); });
  if (t.g.phase === 'bets') t.tick(t.g.clockEnd - t.now);
  assert.equal(t.g.phase, 'drop');
}
const steal = (t, pred = (c) => c.ownerId !== t.dealer) => t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(pred).id });
const tap = (t, from) => { t.do({ type: 'next', pid: t.dealer, from }); return t.g; };   // as sent: no waiting out the hold
const at = (t) => (t.g.phase === 'flip' ? (t.g.flipped ? 'flipped' : 'flip') : t.g.phase);

/* ── the steps ── */
test('steps: stolen → flipped → late → closed → real → votes → scores → the next deal', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  bets(t, t.pids.map(p => [t.fakeKeyNotBy(p)]));
  t.beat();
  assert.equal(at(t), 'steal');
  steal(t);
  assert.equal(at(t), 'stolen');
  t.next('stolen'); assert.equal(at(t), 'flipped');
  t.next('flipped'); assert.equal(at(t), 'late');
  assert.equal(t.view(t.pid(1)).clockEnd, t.now + E.LATE_MS);
  for (const p of t.pids) t.do({ type: 'pass', pid: p });
  assert.equal(at(t), 'closed');
  assert.equal(t.view(t.pid(1)).clockEnd, null);
  t.next('closed'); assert.equal(at(t), 'real');
  t.next('real'); assert.equal(at(t), 'votes');
  t.next('votes'); assert.equal(at(t), 'scores');
  t.next('scores'); assert.equal(at(t), 'write'); assert.equal(t.g.round, 2);
});

test('steps: with no chip to steal the dealer turns the Closed Caption over; the late clock alone also leads to `closed`', () => {
  const t = tableWhere(faceDownIsFake);
  bets(t, [[fakeBy(t, 1)], null, null]);   // only the dealer bet
  t.beat();
  assert.equal(at(t), 'flip');
  assert.equal(t.g.message.text, 'Nothing to take. The deal moves on.');
  assert.equal(t.view(t.pid(1)).nextAt, null, 'nothing to read yet: no hold');
  assert.equal(t.view(t.pid(1)).captions[0].text, null);
  tap(t, 'flip');
  assert.equal(at(t), 'flipped');
  assert.equal(typeof t.view(t.pid(1)).captions[0].text, 'string');
  t.next('flipped');
  assert.equal(at(t), 'late');
  t.tick(E.LATE_MS - 1); assert.equal(at(t), 'late');
  t.tick(1); assert.equal(at(t), 'closed');
});

test('steps: when nobody holds a chip the turned Closed Caption leads straight to `closed`', () => {
  const t = tableWhere(faceDownIsFake);
  bets(t, t.pids.map(p => [t.fakeKeyNotBy(p), t.realKey()]));
  t.beat(); steal(t); t.next('stolen');
  t.next('flipped');
  assert.equal(at(t), 'closed');
  assert.equal(t.view(t.pid(0)).clockEnd, null);
});

test('steps: a tap repeated, or meant for another step, never skips one', () => {
  for (const spend of [false, true]) {   // with late bets, and with every chip already down
    const t = tableWhere(faceDownIsFake);
    bets(t, t.pids.map(p => (spend ? [t.fakeKeyNotBy(p), t.realKey()] : [t.fakeKeyNotBy(p)])));
    t.beat(); steal(t);
    t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id }, { expectError: true });
    assert.equal(t.g.chips.filter(c => c.stolen).length, 1);
    const froms = ['read', 'stolen', 'flip', 'flipped', 'closed', 'real', 'votes', 'scores', 'reveal:0', 'ending:0', ''];
    const seen = [];
    while (at(t) !== 'scores') {
      const step = at(t);
      seen.push(step);
      if (step === 'late') { for (const p of t.pids) t.do({ type: 'pass', pid: p }); continue; }
      t.now += 60000;                                  // long past any hold: only `from` stops these
      for (const from of froms) if (from !== step) { tap(t, from); assert.equal(at(t), step, `${from} at ${step}`); assert.equal(t.g.changed, false); }
      t.do({ type: 'next', pid: t.pid(1), from: step }, { expectError: true });   // not the dealer
      assert.equal(at(t), step);
      tap(t, step);
      const after = at(t);
      t.now += 60000;
      tap(t, step);                                    // the double tap
      assert.equal(at(t), after); assert.equal(t.g.changed, false);
    }
    assert.deepEqual(seen, spend ? ['stolen', 'flipped', 'closed', 'real', 'votes'] : ['stolen', 'flipped', 'late', 'closed', 'real', 'votes']);
  }
});

/* ── the holds ── */
test('holds: stolen 2.5 s, the Closed Caption 5 s, the real caption 6 s: "Not yet." before nextAt, open from it; no other step has one', () => {
  const t = tableWhere(faceDownIsFake);
  const HOLD = { stolen: 2500, flipped: 5000, real: 6000 };
  assert.deepEqual([E.HOLD_STOLEN_MS, E.HOLD_FLIP_MS, E.HOLD_REAL_MS], [2500, 5000, 6000]);
  const noHold = () => t.pids.forEach(p => assert.equal(t.view(p).nextAt, null, at(t)));
  noHold();
  t.next('read'); noHold();
  t.blindBets(p => [t.fakeKeyNotBy(p.id)]); noHold();
  t.beat(); noHold();
  steal(t);
  for (const step of ['stolen', 'flipped', 'late', 'closed', 'real', 'votes', 'scores']) {
    assert.equal(at(t), step);
    if (step === 'late') { noHold(); for (const p of t.pids) t.do({ type: 'pass', pid: p }); continue; }
    if (!HOLD[step]) { noHold(); tap(t, step); continue; }   // open at once
    const open = t.g.phaseAt + HOLD[step];
    for (const p of t.pids) assert.equal(t.view(p).nextAt, open);
    const before = JSON.stringify(t.views());
    t.do({ type: 'next', pid: t.dealer, from: step }, { expectError: true });
    assert.equal(t.g.error, 'Not yet.');
    t.now = open - 1;
    t.do({ type: 'next', pid: t.dealer, from: step }, { expectError: true });
    assert.equal(t.g.error, 'Not yet.');
    assert.ok(JSON.stringify(t.views()) === before, 'a refused tap changes nothing');
    t.now = open;
    tap(t, step);
    assert.notEqual(at(t), step);
  }
});

test('holds: move_on is not held', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam] = t.pids;
  bets(t, t.pids.map(p => [t.fakeKeyNotBy(p), t.realKey()]));
  t.beat();
  t.do({ type: 'disconnect', pid: nick });
  t.tick(E.DEALER_AWAY_MS + 1);
  const now = t.now;
  for (const step of ['steal', 'stolen', 'flipped', 'closed', 'real', 'votes']) {
    assert.equal(at(t), step);
    t.do({ type: 'move_on', pid: sam });
  }
  assert.equal(at(t), 'scores');
  assert.equal(t.now, now, 'the whole way through in one instant');
});

test('waiting: with the dealer’s phone on, every step waits for ever: no deadline, and a day changes nothing', () => {
  const t = tableWhere(faceDownIsFake);
  bets(t, t.pids.map(p => [t.fakeKeyNotBy(p), t.realKey()]));
  t.beat(); steal(t);
  for (const step of ['stolen', 'flipped', 'closed', 'real', 'votes', 'scores']) {
    assert.equal(at(t), step);
    assert.equal(E.nextDeadline(t.g, t.now), null, step);
    t.tick(24 * 3600000);
    assert.equal(at(t), step);
    if (step !== 'scores') tap(t, step);
  }
  // no chip to steal: the unturned Closed Caption waits too
  const u = tableWhere(faceDownIsFake);
  bets(u, [[fakeBy(u, 1)], null, null]);
  u.beat();
  assert.equal(at(u), 'flip');
  assert.equal(E.nextDeadline(u.g, u.now), null);
  u.tick(24 * 3600000);
  assert.equal(at(u), 'flip');
});

/* ── what a phone may know, and when ── */
const ROW = ['alsoBy', 'authorId', 'chips', 'faceDown', 'framed', 'key', 'letter', 'mine', 'points', 'real', 'revealed', 'text', 'votes'];
// Checks every phone's view of the round against what the table has been shown so far. Booleans, so no caption is ever printed.
function checkViews(t, base) {
  const g = t.g, step = at(t);
  const shown = step === 'real' ? ['real'] : ['votes', 'scores'].includes(step) ? null : [];   // null: all of them
  const paid = ['votes', 'scores'].includes(step);
  for (const pid of [...t.pids, 'p_stranger']) {
    const v = t.view(pid), json = JSON.stringify(v);
    assert.deepEqual(v.captions.map(c => c.key), g.captions.map(c => c.key), 'one order all round');
    assert.equal(v.captions[0].faceDown, true, 'the Closed Caption leads the list');
    assert.equal(v.captions[0].letter, null);
    assert.deepEqual(v.captions.slice(1).map(c => c.letter), v.captions.slice(1).map((c, i) => String.fromCharCode(65 + i)));
    assert.ok(v.captions.slice(1).every(c => !c.faceDown));
    if (!g.flipped) assert.ok(v.captions[0].text === null && !json.includes(JSON.stringify(g.captions[0].text).slice(1, -1)), `${step}: the face-down text is nowhere in the view`);
    else assert.ok(v.captions[0].text === g.captions[0].text);
    for (const c of v.captions) {
      const own = g.captions.find(x => x.key === c.key);
      assert.deepEqual(Object.keys(c).sort(), ROW, 'no field beyond the protocol’s');
      const open = shown === null || shown.includes(own.authorId);
      assert.equal(c.revealed, open, `${step}: revealed`);
      if (!open) {
        assert.equal(c.authorId, null, `${step}: author`); assert.equal(c.real, null, `${step}: real`); assert.equal(c.alsoBy, null);
        assert.deepEqual(c.votes, [], `${step}: votes`); assert.deepEqual(c.points, [], `${step}: points`); assert.equal(c.framed, false);
      } else {
        assert.equal(c.authorId, own.authorId); assert.equal(c.real, own.authorId === 'real');
      }
      assert.equal(c.mine, own.authorId === pid || own.alsoBy.includes(pid));
      if (['read', 'bets'].includes(step)) assert.deepEqual(c.chips, []);
    }
    assert.deepEqual(v.roundScores, step === 'scores' ? g.roundScores : {});
    for (const p of v.players) if (!paid) assert.deepEqual([p.score, p.fooled, p.fooledPeople, p.framed], base[p.id], `${step}: nothing on the scoreboard early`);
  }
}
test('views: at every step, on every phone, only what the table has been shown', () => {
  for (const [name, pred] of [['a fake face-down', faceDownIsFake], ['the real one face-down', faceDownIsReal]]) for (const n of [3, 5]) {
    const t = tableWhere(pred, { n });
    const base = Object.fromEntries(t.g.players.map(p => [p.id, [p.score, p.fooled, p.fooledPeople, p.framed]]));
    const check = () => checkViews(t, base);
    check();
    t.next('read'); check();
    for (const p of t.active()) { t.do({ type: 'bet', pid: p.id, chips: [p.id === t.pid(n - 1) ? t.realKey() : t.fakeKeyNotBy(p.id)] }); check(); }
    t.beat(); check();
    steal(t); check();
    t.next('stolen'); check();
    t.next('flipped'); check();
    for (const p of t.active()) { t.do({ type: 'pass', pid: p.id }); check(); }
    assert.equal(at(t), 'closed', name);
    t.next('closed'); check();
    t.next('real'); check();
    assert.ok(t.g.players.some(p => p.score > 0), 'paid at votes');
    t.next('votes'); check();
    assert.equal(at(t), 'scores');
  }
});

test('views: a merged writer (alsoBy) is named with the real caption, not before', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 }, (t) => t.writeAll((p, i) => (i === 1 ? t.g.cartoon.correct : `Fake by ${p.name}.`)));
  const [nick, sam, dana, lee] = t.pids;
  bets(t, [[t.realKey()], [fakeBy(t, 0)], [t.realKey()], [t.realKey()]]);
  t.toClosed();
  assert.ok(t.view(dana).captions.every(c => c.alsoBy === null));
  t.next('closed');
  const real = capOf(t, t.realKey(), dana);
  assert.equal(real.alsoBy, sam);
  assert.deepEqual(real.votes, [nick, dana, lee]);
  assert.equal(real.points.find(p => p.pid === sam).why, 'writer');
  assert.equal(playerOf(t, sam).score, 0, 'shown at `real`, paid at `votes`');
  t.next('real');
  assert.equal(playerOf(t, sam).score, 6);
});

test('points: computed at `real`, paid once at `votes`, listed at `scores` with a 0 for whoever got nothing', () => {
  const t = tableWhere(faceDownIsFake);
  const [nick, sam, dana] = t.pids;
  bets(t, [[t.realKey()], [t.realKey()], [fakeBy(t, 1)]]);
  t.toClosed({ pick: pool => pool.find(c => c.ownerId === dana) });
  t.next('closed');
  assert.deepEqual(capOf(t, t.realKey()).points.map(p => [p.pid, p.pts, p.why]), [[nick, 2, 'blind'], [sam, 2, 'blind']]);
  assert.deepEqual(t.view(nick).players.map(p => p.score), [0, 0, 0]);
  t.next('real');
  assert.deepEqual(t.view(nick).players.map(p => p.score), [2, 4, 0]);
  t.next('votes');
  assert.deepEqual(t.view(nick).players.map(p => p.score), [2, 4, 0]);
  assert.deepEqual(t.view(nick).roundScores, { [nick]: 2, [sam]: 4, [dana]: 0 });
});

test('the Closed Caption is the real one: turned over it is only text; `real` names it; blind chips on it pay five', () => {
  const t = tableWhere(faceDownIsReal);
  const [nick, sam, dana] = t.pids;
  const down = t.captions()[0].key;
  bets(t, [[fakeBy(t, 1)], [down], [fakeBy(t, 1)]]);
  t.beat(); steal(t, c => c.ownerId === dana); t.next('stolen');
  for (const step of ['flipped', 'late', 'closed']) {
    assert.equal(at(t), step);
    const c = capOf(t, down, dana);
    assert.equal(typeof c.text, 'string'); assert.equal(c.real, null); assert.equal(c.authorId, null); assert.equal(c.revealed, false);
    if (step === 'late') for (const p of t.pids) t.do({ type: 'pass', pid: p }); else t.next(step);
  }
  assert.equal(at(t), 'real');
  const v = t.view(dana);
  assert.deepEqual(v.captions.filter(c => c.revealed).map(c => c.key), [down]);
  assert.equal(v.captions[0].real, true); assert.equal(v.captions[0].faceDown, true);
  assert.deepEqual(v.captions[0].votes, [sam]);
  assert.deepEqual(v.captions[0].points, [{ pid: sam, pts: 5, why: 'blind_fd' }]);
  t.next('real');
  assert.equal(capOf(t, down).framed, false);
  assert.equal(capOf(t, fakeBy(t, 1)).framed, true);   // Nick and Dana against Sam
});

/* ── votes and framing ── */
// Everything on `votes`: who is framed, by seat
const framedSeats = (t) => t.pids.map((p, i) => i).filter(i => t.view(t.pid(0)).captions.find(c => c.authorId === t.pid(i)).framed);

test('framed: one vote beats none; nothing says so before `votes`; players, standings and the round’s record count it', () => {
  const t = tableWhere(faceDownIsFake);
  const [nick, sam, dana] = t.pids;
  bets(t, [null, null, [fakeBy(t, 1)]]);          // Dana alone votes, for Sam's
  t.toClosed();
  t.next('closed');
  assert.equal(t.g.framedTonight.length, 0);
  assert.ok(t.captions().every(c => !c.framed));
  t.next('real');
  assert.deepEqual(framedSeats(t), [1]);
  assert.deepEqual(capOf(t, fakeBy(t, 1)).votes, [dana]);
  assert.deepEqual(capOf(t, t.realKey()).votes, []);
  assert.deepEqual(t.view(nick).players.map(p => p.framed), [0, 1, 0]);
  const f = t.g.framedTonight;
  assert.equal(f.length, 1);
  assert.deepEqual({ ...f[0] }, { cartoonId: t.g.cartoon.id, image: t.g.cartoon.image, caption: t.captions().find(c => c.authorId === sam).text, authorId: sam, author: 'Sam', table: ['Nick', 'Dana'], at: t.now, round: 1, fooled: 1, margin: 1 });
  t.tick(60000); tap(t, 'real');
  assert.equal(t.g.framedTonight.length, 1, 'framed once');
  t.next('votes'); t.next('scores');
  assert.deepEqual(t.view(nick).players.map(p => p.framed), [0, 1, 0], 'it stays for the game');
});

test('framed: a tie is not a beat, and no votes anywhere frames nothing', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  bets(t, [[fakeBy(t, 1)], [t.realKey()], [fakeBy(t, 1)], [t.realKey()]]);   // two and two
  t.toClosed(); t.revealTo('votes');
  assert.equal(capOf(t, fakeBy(t, 1)).votes.length, 2); assert.equal(capOf(t, t.realKey()).votes.length, 2);
  assert.deepEqual(framedSeats(t), []);
  const u = tableWhere(faceDownIsFake);
  bets(u, [null, null, null]);
  u.toClosed(); u.revealTo('votes');
  assert.deepEqual(framedSeats(u), []);
  assert.equal(u.g.framedTonight.length, 0);
});

test('framed: a double-down is one vote, and so is a blind chip with a late one beside it', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana] = t.pids;
  bets(t, [[fakeBy(t, 1), fakeBy(t, 1)], [t.realKey()], [t.realKey()], null]);
  t.toClosed(); t.revealTo('votes');
  const c = capOf(t, fakeBy(t, 1));
  assert.equal(c.chips.length, 2); assert.deepEqual(c.votes, [nick]);
  assert.deepEqual(framedSeats(t), [], 'two chips, one voter, against two');
  // blind and late from the same hand; the late vote counts as much as a blind one
  const u = tableWhere(faceDownIsFake, { n: 4 });
  const [n2, s2, d2, l2] = u.pids;
  bets(u, [null, [u.realKey()], [fakeBy(u, 1)], null]);
  u.toClosed({ pick: pool => pool.find(c => c.placedBy === s2), lateFor: p => (p.id === d2 || p.id === l2 ? [fakeBy(u, 1)] : null) });
  u.revealTo('votes');
  assert.equal(capOf(u, fakeBy(u, 1)).chips.length, 3);
  assert.deepEqual(capOf(u, fakeBy(u, 1)).votes, [d2, l2], 'seat order, once each');
  assert.deepEqual(framedSeats(u), [1], 'two voters against one');
});

test('framed: a stolen chip is still its placer’s vote, on the real caption and on a fake; the thief gets none for it', () => {
  // off the real one: Sam's vote for it stands, so one against one is a tie
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana] = t.pids;
  bets(t, [null, [t.realKey()], [fakeBy(t, 1)], null]);
  t.toClosed({ pick: pool => pool.find(c => c.placedBy === sam) });
  t.revealTo('votes');
  assert.equal(capOf(t, t.realKey()).chips[0].ownerId, nick);
  assert.deepEqual(capOf(t, t.realKey()).votes, [sam]);
  assert.deepEqual(framedSeats(t), []);
  // off a fake: the vote still beats the real one's none
  const u = tableWhere(faceDownIsFake, { n: 4 });
  bets(u, [null, null, [fakeBy(u, 1)], null]);
  u.toClosed(); u.revealTo('votes');
  assert.equal(capOf(u, fakeBy(u, 1)).chips[0].ownerId, u.pid(0));
  assert.deepEqual(capOf(u, fakeBy(u, 1)).votes, [u.pid(2)]);
  assert.deepEqual(framedSeats(u), [1]);
  // a thief who also bet there counts once, for the chip they placed
  const w = tableWhere(faceDownIsFake, { n: 4 });
  bets(w, [[fakeBy(w, 1)], null, [fakeBy(w, 1)], null]);
  w.toClosed(); w.revealTo('votes');
  assert.deepEqual(capOf(w, fakeBy(w, 1)).votes, [w.pid(0), w.pid(2)]);
});

test('framed: the dealer’s own chip is a vote like any other, for a fake and for the real one', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  bets(t, [[fakeBy(t, 1)], [t.realKey()], [fakeBy(t, 1)], null]);
  t.toClosed(); t.revealTo('votes');
  assert.deepEqual(framedSeats(t), [1], 'two (the dealer one of them) against one');
  const u = tableWhere(faceDownIsFake, { n: 4 });
  bets(u, [[u.realKey()], null, [fakeBy(u, 1)], null]);
  u.toClosed(); u.revealTo('votes');
  assert.deepEqual(capOf(u, u.realKey()).votes, [u.pid(0)]);
  assert.deepEqual(framedSeats(u), [], 'the dealer alone found it: one against one');
});

test('framed: several in one round, most votes first in framedTonight; equal ones in list order', () => {
  // Six players: Sam's three votes, Dana's two, Nick's one; the real one none
  const t = tableWhere((t) => faceDownIsFake(t) && t.captions().findIndex(c => c.authorId === t.pid(1)) > t.captions().findIndex(c => c.authorId === t.pid(0)), { n: 6 });
  bets(t, [[fakeBy(t, 1)], [fakeBy(t, 2)], [fakeBy(t, 1)], [fakeBy(t, 1)], [fakeBy(t, 2)], [fakeBy(t, 0)]]);
  t.toClosed(); t.revealTo('votes');
  assert.deepEqual(framedSeats(t), [0, 1, 2]);
  assert.deepEqual(t.g.framedTonight.map(f => f.author), ['Sam', 'Dana', 'Nick']);
  assert.deepEqual(t.g.framedTonight.map(f => f.fooled), [3, 2, 1]);
  assert.deepEqual(t.view(t.pid(0)).players.map(p => p.framed), [1, 1, 1, 0, 0, 0]);
  const u = tableWhere(faceDownIsFake);
  bets(u, [[fakeBy(u, 1)], [fakeBy(u, 2)], [fakeBy(u, 0)]]);   // one each
  u.toClosed(); u.revealTo('votes');
  assert.deepEqual(u.g.framedTonight.map(f => f.authorId), u.captions().filter(c => c.authorId !== 'real').map(c => c.authorId));
  // and one writer framed in two rounds counts two
  u.next('votes'); u.next('scores');
  playRound(u, { betFor: p => [p.id === u.pid(1) ? u.realKey() : fakeBy(u, 1)] });
  assert.equal(playerOf(u, u.pid(1)).framed, 2);
  assert.equal(u.g.framedTonight.length, 4);
  assert.equal(u.g.framedTonight[3].round, 2);
});

test('framed: never the real caption, however the votes fall; a writer who left is still framed', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam] = t.pids;
  bets(t, t.pids.map(() => [t.realKey()]));
  t.toClosed(); t.revealTo('votes');
  assert.ok(t.captions().every(c => !c.framed)); assert.equal(t.g.framedTonight.length, 0);
  const u = tableWhere(faceDownIsFake, { n: 4 });
  bets(u, [[fakeBy(u, 1)], null, [fakeBy(u, 1)], null]);
  u.toClosed();
  u.do({ type: 'leave', pid: u.pid(1) });
  u.revealTo('votes');
  assert.equal(u.g.framedTonight[0].author, 'Sam');
  assert.deepEqual(u.g.framedTonight[0].table, ['Nick', 'Dana', 'Lee']);
});

/* ── Caption of the Night ── */
const find = (t) => ({ betFor: () => [t.realKey()] });                                   // everyone finds the real one: nothing framed
const fall = (t, i) => ({ betFor: (p) => [p.id === t.pid(i) ? t.realKey() : fakeBy(t, i)] });   // everyone falls for seat i's: it alone is framed
// Once around with three: plans[r] is round r+1's; ends at ending step 1
function night(plans) {
  const t = new Table({ n: 3, seed: 'night', settings: { length: 'once' } });
  t.start();
  for (const plan of plans) { playRound(t, plan(t)); t.next('scores'); }
  assert.equal(t.g.phase, 'ending');
  t.next('ending:0', t.host);
  return t;
}
test('Caption of the Night: nothing framed → no framed step, no winner', () => {
  const t = night([find, find, find]);
  assert.deepEqual(t.view(t.pid(0)).ending.framed, []);
  t.next('ending:1', t.host);
  assert.equal(t.g.step, 3);
  assert.equal(t.view(t.pid(0)).ending.nightWinner, null);
});
test('Caption of the Night: one framed → it is it, with no vote', () => {
  const t = night([find, t => fall(t, 2), find]);
  t.next('ending:1', t.host);
  assert.equal(t.g.step, 2);
  const e = t.view(t.pid(0)).ending;
  assert.equal(e.voteOpen, false); assert.equal(e.nightWinner.author, 'Dana'); assert.equal(e.framed.length, 1);
  assert.equal(e.standings.find(s => s.pid === t.pid(2)).framed, 1);
  t.next('ending:2', t.host);
  assert.equal(t.g.step, 3);
});
test('Caption of the Night: two or more framed → the table votes among them; Play again starts the count over', () => {
  const t = night([t => fall(t, 1), t => fall(t, 2), t => fall(t, 1)]);
  t.next('ending:1', t.host);
  const [nick, sam, dana] = t.pids;
  let e = t.view(nick).ending;
  assert.equal(e.voteOpen, true); assert.equal(e.nightWinner, null);
  assert.deepEqual(e.framed.map(f => f.author), ['Sam', 'Dana', 'Sam']);
  const vote = (pid, i) => t.do({ type: 'finale_vote', pid, cartoonId: e.framed[i].cartoonId, caption: e.framed[i].caption });
  vote(nick, 2); vote(sam, 1); vote(dana, 2);
  e = t.view(nick).ending;
  assert.equal(e.voteOpen, false);
  assert.ok(e.nightWinner.caption === t.g.framedTonight[2].caption);
  assert.deepEqual(e.standings.map(s => [s.pid, s.framed]).sort(), [[nick, 0], [sam, 2], [dana, 1]].sort());
  t.next('ending:2', t.host);
  t.do({ type: 'play_again', pid: t.host });
  assert.ok(t.view(nick).players.every(p => p.framed === 0));
  t.start();
  assert.equal(t.g.framedTonight.length, 0);
  assert.ok(t.view(nick).players.every(p => p.framed === 0));
});

/* ── the dealer away, a phone coming back ── */
test('dealer away: at each of the new steps the table may move on after two minutes, and the dealer coming back ends that', () => {
  for (const step of ['flip', 'flipped', 'closed', 'real', 'votes']) for (const how of ['disconnect', 'leave']) {
    const t = tableWhere(faceDownIsFake, { n: 4 });
    const [nick, sam] = t.pids;
    if (step === 'flip') { bets(t, [[fakeBy(t, 1)], null, null, null]); t.beat(); }
    else {
      bets(t, t.pids.map(p => [t.fakeKeyNotBy(p), t.realKey()]));
      t.beat(); steal(t); t.next('stolen');
      if (step !== 'flipped') { t.next('flipped'); t.revealTo(step); }
    }
    assert.equal(at(t), step);
    t.do({ type: how, pid: nick });
    if (how === 'disconnect') {
      t.do({ type: 'move_on', pid: sam }, { expectError: true });
      assert.deepEqual(E.nextDeadline(t.g, t.now), { at: t.now + E.DEALER_AWAY_MS, action: { type: 'tick' } }, 'only the away tick');
      t.tick(E.DEALER_AWAY_MS - 1);
      assert.equal(t.view(sam).dealerAway, false);
      t.tick(1);
      assert.equal(t.g.message.text, 'Nick’s phone has gone quiet.');
    }
    assert.equal(at(t), step, 'nothing moves by itself');
    assert.equal(t.view(sam).dealerAway, true); assert.equal(t.view(sam).moverId, sam);
    if (how === 'disconnect') {
      t.do({ type: 'connect', pid: nick });
      assert.equal(t.view(sam).dealerAway, false);
      t.do({ type: 'move_on', pid: sam }, { expectError: true });
      t.do({ type: 'disconnect', pid: nick });
      t.tick(E.DEALER_AWAY_MS);
    }
    t.do({ type: 'move_on', pid: sam });
    assert.equal(at(t), { flip: 'flipped', flipped: 'closed', closed: 'real', real: 'votes', votes: 'scores' }[step]);
    assert.equal(t.g.message.text, 'The table moved on without Nick.');
  }
});

test('a phone that drops and returns mid flip or mid real sees the same screen, and the hold does not start over', () => {
  const t = tableWhere(faceDownIsFake);
  const [nick, sam] = t.pids;
  bets(t, t.pids.map(p => [t.fakeKeyNotBy(p), t.realKey()]));
  t.beat(); steal(t); t.next('stolen');
  for (const step of ['flipped', 'real']) {
    if (step === 'real') { t.next('flipped'); t.next('closed'); }
    assert.equal(at(t), step);
    for (const pid of [sam, nick]) {                  // a player's, then the dealer's
      const before = t.view(pid);
      t.now += 1000;
      t.do({ type: 'disconnect', pid });
      t.now += 500;
      t.do({ type: 'connect', pid });
      const after = t.view(pid);
      assert.equal(after.phaseAt, before.phaseAt); assert.equal(after.nextAt, before.nextAt);
      assert.ok(JSON.stringify(after.captions) === JSON.stringify(before.captions));
      assert.equal(after.flipped, true);
    }
    t.do({ type: 'next', pid: nick, from: step }, { expectError: true });   // 3 s in: still held
    assert.equal(t.g.error, 'Not yet.');
  }
});

test('gone: bravo, frame_none and steal_eye are unknown to the engine and change nothing', () => {
  const t = tableWhere(faceDownIsFake);
  bets(t, t.pids.map(p => [t.fakeKeyNotBy(p), t.realKey()]));
  t.beat();
  const key = fakeBy(t, 1), chipId = t.g.chips.find(c => c.ownerId !== t.dealer).id;
  const refuse = () => {
    const { error, changed, ...before } = t.g, was = JSON.stringify(before);
    for (const a of [{ type: 'bravo', key, on: true }, { type: 'frame_none' }, { type: 'steal_eye', chipId }]) {
      assert.equal(t.try({ pid: t.pid(0), ...a }), 'Unknown action.');
      const { error: e2, changed: c2, ...now } = t.g;
      assert.equal(c2, false); assert.ok(JSON.stringify(now) === was, `${a.type} at ${at(t)}`);
    }
  };
  refuse();
  t.toClosed(); refuse();
  for (const step of ['closed', 'real', 'votes']) { t.next(step); refuse(); }
  for (const phase of ['reveal', 'frame']) assert.ok(!E.PHASES.includes(phase));
});

/* ── the rating bonus ── */
test('rating: +4 per framed caption on top of the Elo change, at most 3 counted (+12); the row says how many counted', () => {
  const snap = Rating.snapshot([{ id: 'a', name: 'A', rating: 1300, games: 5 }, { id: 'b', name: 'B', rating: 1300, games: 5 }]);
  const players = [{ id: 'a', name: 'A', seenLines: [] }, { id: 'b', name: 'B', seenLines: [] }];
  const base = Rating.settle(snap, { a: 10, b: 20 }, players, 'x', null, 1, { a: 2, b: 1 });
  const one = Rating.settle(snap, { a: 10, b: 20 }, players, 'x', null, 1, { a: 2, b: 1 }, { a: 1 });
  const five = Rating.settle(snap, { a: 10, b: 20 }, players, 'x', null, 1, { a: 2, b: 1 }, { a: 5, b: 2 });
  assert.equal(Rating.FRAMED_BONUS, 4); assert.equal(Rating.FRAMED_CAP, 3);
  assert.equal(one.rows.a.delta, base.rows.a.delta + 4);
  assert.equal(one.rows.b.delta, base.rows.b.delta);
  assert.equal(one.rows.a.framed, 1);
  assert.equal(five.rows.a.delta, base.rows.a.delta + 12, 'capped at three');
  assert.equal(five.rows.a.framed, 3);
  assert.equal(five.rows.b.delta, base.rows.b.delta + 8);
  assert.equal(five.rows.a.after, five.rows.a.before + five.rows.a.delta);
  // junk is ignored
  const junk = Rating.settle(snap, { a: 10, b: 20 }, players, 'x', null, 1, { a: 2, b: 1 }, { a: -3, b: 'x' });
  assert.equal(junk.rows.a.delta, base.rows.a.delta); assert.equal(junk.rows.b.delta, base.rows.b.delta);
});

test('rating: the ending’s verdicts carry the bonus (a game where one player was framed once)', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam] = t.pids;
  const samKey = fakeBy(t, 1);
  bets(t, t.pids.map(p => (p === sam ? [t.realKey()] : [samKey])));
  t.toClosed();
  t.revealAll();
  assert.equal(t.g.framedTonight.length, 1);
  // a copy of the game ending now with nothing framed, for the baseline: same scores, same snapshot
  const scores = Object.fromEntries(t.g.players.map(p => [p.id, p.score]));
  t.g.settings.length = 'to20'; t.g.players[0].score = 20; scores[nick] = 20;
  const here = t.g.players.map(p => ({ id: p.id, name: p.name, seenLines: [] }));
  const sorted = t.g.players.slice().sort((a, b) => b.score - a.score || b.fooled - a.fooled || a.name.localeCompare(b.name));
  const finish = {}; sorted.forEach((p) => { finish[p.id] = sorted.findIndex(q => q.score === p.score && q.fooled === p.fooled) + 1; });
  const scale = Math.min(1, t.g.round / 8);
  const plain = Rating.settle(t.g.ratingSnap, scores, here, t.g.seed + '|' + t.g.gameNo, null, scale, finish);
  t.next('scores');
  assert.equal(t.g.phase, 'ending');
  const e = t.view(nick).ending;
  assert.equal(e.verdicts.find(v => v.pid === sam).delta, plain.rows[sam].delta + 4);
  assert.equal(e.verdicts.find(v => v.pid === nick).delta, plain.rows[nick].delta);
});

/* ── the upgrades store ── */
test('store: createUpgrades keeps { cartoonId, caption, author, at, table, fooled }, dedupes by cartoon + normalized caption, and survives a reload from the file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-upg-'));
  const file = path.join(dir, 'upgrades.json');
  const u = Store.createUpgrades(file);
  assert.equal(u.count(), 0);
  const e = u.add({ cartoonId: 878, caption: 'He’s been up there since the merger.', author: 'Sam', at: 1766600000000, table: ['Nick', 'Dana', 'Lee'], fooled: 3 });
  assert.deepEqual(e, { cartoonId: 878, caption: 'He’s been up there since the merger.', author: 'Sam', at: 1766600000000, table: ['Nick', 'Dana', 'Lee'], fooled: 3 });
  assert.equal(u.add({ cartoonId: 878, caption: 'hes been up there since the merger', author: 'Sam', at: 1, table: [], fooled: 2 }), null, 'a duplicate (normalized) is refused');
  assert.equal(u.add({ cartoonId: 'x', caption: 'nope' }), null, 'junk is refused');
  assert.equal(u.add({ cartoonId: 878, caption: '' }), null);
  u.add({ cartoonId: 565, caption: 'We lost the dog to a rival show.', author: 'Dana', at: 1766600001000, table: ['Nick'], fooled: 4 });
  assert.equal(u.count(), 2);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(saved.length, 2);
  const again = Store.createUpgrades(file);
  assert.deepEqual(again.all().map(x => x.cartoonId), [878, 565]);
  assert.deepEqual(again.all()[1].table, ['Nick']);
  // memory-only when no file
  const mem = Store.createUpgrades(null);
  assert.ok(mem.add({ cartoonId: 1, caption: 'a' }));
  assert.equal(mem.file, null);
  fs.rmSync(dir, { recursive: true, force: true });
});


test('the ballot: every frame hangs, but at most six go to the vote — the ones that beat the real caption by the most', () => {
  const t = new Table({ n: 3, seed: 'ballot', settings: { length: 'once' } });
  t.start();
  t.g.phase = 'scores'; t.g.lap = 1; t.g.dealerSeat = 2; t.g.dealerId = t.pid(2);
  t.g.framedTonight = [1, 3, 1, 2, 2, 3, 1, 1].map((margin, i) => ({ cartoonId: 900 + i, image: `card_${900 + i}.jpg`, caption: `Fake ${i}.`, authorId: t.pid(i % 3), author: 'X', table: [], at: 1, round: i + 1, fooled: margin, margin }));
  t.next('scores');
  assert.equal(t.g.phase, 'ending');
  t.next('ending:0', t.host); t.next('ending:1', t.host);
  const f = t.view(t.pid(0)).ending.framed;
  assert.equal(f.length, 8, 'all eight hang');
  assert.deepEqual(f.map((x, i) => (x.ballot ? i : null)).filter(i => i !== null), [1, 3, 4, 5, 6, 7], 'margins 3, 3, 2, 2, then the two latest of the ones');
  assert.equal(t.try({ type: 'finale_vote', pid: t.pid(1), cartoonId: 900, caption: 'Fake 0.' }), 'Not one of tonight’s.');
  t.do({ type: 'finale_vote', pid: t.pid(1), cartoonId: 905, caption: 'Fake 5.' });
});
