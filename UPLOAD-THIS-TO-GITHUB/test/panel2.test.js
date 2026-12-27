// test/panel2.test.js — panel round 2 (Dec 27): C1 C3 C7 C8 C11 C19 C22 C32 (PROTOCOL.md Decisions, "Panel round 2").
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const { Table, playRound } = require('./sim');

function tableWhere(pred, opts = {}) {
  for (let s = 0; s < 400; s++) {
    const t = new Table({ ...opts, seed: 'p2-' + s });
    t.start();
    t.writeAll();
    if (t.g.phase === 'read' && pred(t)) return t;
  }
  throw new Error('no seed satisfies the predicate');
}
const faceDownIsReal = (t) => t.captions().find(c => c.faceDown).authorId === 'real';
const faceDownIsFake = (t) => !faceDownIsReal(t);
const fakeBy = (t, i) => t.keyOf(c => c.authorId === t.pid(i));
const score = (t, i) => t.g.players.find(p => p.id === t.pid(i)).score;
const WHYS = ['blind', 'blind_fd', 'late', 'writer', 'revenge'];
// Through the betting with a plan; the dealer steals `stealFrom`'s chip (or the first stealable); the flip; late chips passed → reveal
function toReveal(t, betFor, stealFrom = null) {
  for (const p of t.active()) { const k = betFor(p); if (k) t.do({ type: 'bet', pid: p.id, chips: k }); }
  if (t.g.phase === 'bets') t.tick(E.BETS_MS + E.MORE_MS + 1);
  t.beat();
  if (t.g.phase === 'steal') {
    const chip = t.g.chips.find(c => c.ownerId !== t.dealer && (!stealFrom || c.ownerId === stealFrom));
    t.do({ type: 'steal', pid: t.dealer, chipId: chip.id }); t.next('stolen');
  }
  if (t.g.phase === 'flip' && !t.g.flipped) t.next('flip');
  t.beat();
  if (t.g.phase === 'late') { for (const p of t.active()) if (E._.chipsLeft(t.g, p.id) && !t.g.lateDone[p.id]) t.do({ type: 'pass', pid: p.id }); }
  if (t.g.phase === 'late') t.tick(E.LATE_MS + 1);
  assert.equal(t.g.phase, 'reveal');
}

/* ── C1: no consolation ── */
test('C1: a chip stolen off a fake pays its placer nothing; the writer keeps +2; a stolen chip on the real one still pays the dealer; `returned` never appears', () => {
  // off a fake
  let t = tableWhere(faceDownIsFake);
  let [nick, sam, dana] = t.pids;
  t.next('read');
  toReveal(t, (p) => p.id === nick ? [fakeBy(t, 1)] : p.id === sam ? [fakeBy(t, 2)] : [fakeBy(t, 1)], sam);   // Nick takes Sam's chip off Dana's fake
  t.revealAll();
  assert.equal(score(t, 1), 4);          // Sam: writer +2 × 2 (Nick's and Dana's chips on his fake); nothing for his chip taken off Dana's fake
  assert.equal(score(t, 2), 2);          // Dana: writer +2 for the chip Sam placed (now Nick's); nothing else
  assert.equal(score(t, 0), 4);          // Nick: revenge — nobody else's chip on the real one; the stolen chip on a fake pays him nothing
  for (const c of t.view(nick).captions) for (const p of c.points) assert.ok(WHYS.includes(p.why), p.why);
  // off the real one (face-up): the dealer is paid the chip
  t = tableWhere(faceDownIsFake);
  [nick, sam, dana] = t.pids;
  t.next('read');
  toReveal(t, (p) => p.id === nick ? [fakeBy(t, 1)] : p.id === sam ? [t.realKey()] : [fakeBy(t, 1)], sam);
  t.revealAll();
  const real = t.view(sam).captions.find(c => c.real);
  assert.ok(real.points.some(p => p.pid === nick && p.pts === 2 && p.why === 'blind'));
  assert.ok(!real.points.some(p => p.why === 'revenge'));   // Sam placed it (R4)
  assert.equal(score(t, 1), 4);          // Sam: writer +2 × 2; nothing for the chip taken
  assert.equal(score(t, 0), 2);
});

/* ── C3: the stolen hold ── */
test('C3: next{from:stolen} is refused only inside HOLD_STOLEN_MS; any later tap, however late, flips', () => {
  const t = tableWhere(faceDownIsFake);
  const [nick, sam] = t.pids;
  t.next('read');
  for (const p of t.active()) t.do({ type: 'bet', pid: p.id, chips: [t.fakeKeyNotBy(p.id)] });
  t.beat();
  t.do({ type: 'steal', pid: nick, chipId: t.g.chips.find(c => c.ownerId === sam).id });
  assert.equal(t.g.phase, 'stolen');
  t.now += E.HOLD_STOLEN_MS - 1;
  assert.equal(t.try({ type: 'next', pid: nick, from: 'stolen' }), 'Not yet.');
  assert.equal(E.nextDeadline(t.g, t.now), null, 'stolen has no timer: nothing ends it but the dealer');
  t.now += 10 * 60000;   // the client held the Flip for ten minutes while the table argued
  assert.equal(t.g.phase, 'stolen');
  t.do({ type: 'next', pid: nick, from: 'stolen' });
  assert.equal(t.g.phase, 'flip'); assert.equal(t.g.flipped, true);
});

/* ── C7: the dealer's eye ── */
test('C7: steal_eye shows the staged chip to every phone during steal; null clears; the commit clears; refused elsewhere and for the wrong chip', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  assert.equal(t.try({ type: 'steal_eye', pid: nick, chipId: 'ch_1' }), 'No chip to take now.');   // read
  t.next('read');
  for (const p of t.active()) t.do({ type: 'bet', pid: p.id, chips: [t.fakeKeyNotBy(p.id)] });
  t.beat();
  assert.equal(t.g.phase, 'steal');
  const sams = t.g.chips.find(c => c.ownerId === sam), nicks = t.g.chips.find(c => c.ownerId === nick);
  assert.equal(t.try({ type: 'steal_eye', pid: sam, chipId: sams.id }), 'The dealer takes the chip.');
  assert.equal(t.try({ type: 'steal_eye', pid: nick, chipId: nicks.id }), 'Not a chip you can take.');
  assert.equal(t.try({ type: 'steal_eye', pid: nick, chipId: 'ch_999' }), 'Not a chip you can take.');
  assert.equal(t.view(lee).eye, null);
  t.do({ type: 'steal_eye', pid: nick, chipId: sams.id });
  assert.ok(t.g.changed, 'the eye is a change (broadcast)');
  for (const p of t.pids) assert.deepEqual(t.view(p).eye, { chipId: sams.id, fromId: sam, captionKey: sams.key });
  t.do({ type: 'steal_eye', pid: nick, chipId: sams.id });
  assert.equal(t.g.changed, false, 'idempotent');
  assert.equal(t.g.chips.find(c => c.id === sams.id).ownerId, sam, 'nothing committed');
  t.do({ type: 'steal_eye', pid: nick, chipId: null });
  assert.equal(t.view(sam).eye, null);
  const danas = t.g.chips.find(c => c.ownerId === dana);
  t.do({ type: 'steal_eye', pid: nick, chipId: danas.id });
  t.do({ type: 'steal', pid: nick, chipId: sams.id });   // the deed need not match the eye
  assert.equal(t.g.phase, 'stolen');
  assert.equal(t.g.eye, null); assert.equal(t.view(dana).eye, null);
  assert.equal(t.try({ type: 'steal_eye', pid: nick, chipId: danas.id }), 'No chip to take now.');
});

test('C7: move_on from steal clears the eye too', () => {
  const t = tableWhere(faceDownIsFake);
  const [nick, sam, dana] = t.pids;
  t.next('read');
  for (const p of t.active()) t.do({ type: 'bet', pid: p.id, chips: [t.fakeKeyNotBy(p.id)] });
  t.beat();
  t.do({ type: 'steal_eye', pid: nick, chipId: t.g.chips.find(c => c.ownerId === sam).id });
  t.do({ type: 'disconnect', pid: nick });
  t.tick(E.DEALER_AWAY_MS + 1);
  assert.equal(t.view(sam).dealerAway, true);
  t.do({ type: 'move_on', pid: t.view(sam).moverId });
  assert.equal(t.g.phase, 'stolen');   // move_on from steal takes a chip for the dealer
  assert.equal(t.g.eye, null); assert.equal(t.view(sam).eye, null);
  assert.equal(t.view(dana).steals.length, 1);   // C8: an app-chosen steal is in the history too
});

/* ── C8: steal history ── */
test('C8: view.steals lists every steal of the game, oldest first; reset at Play again', () => {
  const t = new Table({ n: 3, seed: 'c8', settings: { length: 'once' } });
  const [nick, sam, dana] = t.pids;
  t.start();
  assert.deepEqual(t.view(nick).steals, []);
  const victims = [];
  while (t.g.phase !== 'ending') {
    playRound(t, { stealChip: (pool, g) => { const c = pool.find(x => x.ownerId === sam) || pool[0]; victims.push({ round: g.round, dealerId: g.dealerId, fromId: c.ownerId }); return c; } });
    assert.deepEqual(t.view(dana).steals, victims);
    if (t.g.phase === 'scores') t.next('scores');
  }
  assert.equal(t.view(nick).steals.length, 3);
  assert.deepEqual(t.view(nick).steals[0], { round: 1, dealerId: nick, fromId: sam });
  t.do({ type: 'play_again', pid: nick });
  assert.deepEqual(t.view(nick).steals, []);
  t.start();
  assert.deepEqual(t.view(sam).steals, []);
});

/* ── C11: who found it, who took it ── */
test('C11: the real caption carries foundBy (by placer, seat order, from its reveal) and takenFrom for stolen chips on it', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  t.next('read');
  toReveal(t, (p) => p.id === nick ? [fakeBy(t, 1)] : p.id === sam ? [t.realKey()] : p.id === dana ? [t.realKey(), t.realKey()] : [fakeBy(t, 1)], sam);   // Nick takes Sam's chip off the real one
  const realKey = t.realKey();
  const before = t.view(lee).captions.find(c => c.key === realKey);
  assert.deepEqual(before.foundBy, []); assert.deepEqual(before.takenFrom, []);   // not revealed yet (the real one is last)
  t.revealAll();
  const v = t.view(lee).captions.find(c => c.key === realKey);
  assert.deepEqual(v.foundBy, [sam, dana]);   // Sam found it though Nick took the chip; Dana once though she put two there
  const sams = t.g.chips.find(c => c.placedBy === sam);
  assert.deepEqual(v.takenFrom, [{ chipId: sams.id, fromId: sam, byId: nick }]);
  for (const c of t.view(lee).captions.filter(c => !c.real)) { assert.deepEqual(c.foundBy, []); assert.deepEqual(c.takenFrom, []); }
});

test('C11: nobody on the real one → foundBy []; the dealer alone on it → foundBy [dealer] with the revenge point beside it', () => {
  const t = tableWhere(faceDownIsFake);
  const [nick, sam, dana] = t.pids;
  t.next('read');
  toReveal(t, (p) => p.id === nick ? [t.realKey()] : [t.fakeKeyNotBy(p.id)]);
  t.revealAll();
  const real = t.view(sam).captions.find(c => c.real);
  assert.deepEqual(real.foundBy, [nick]);
  assert.ok(real.points.some(p => p.why === 'revenge'));   // "Nobody found it. Nick takes four." keys off the revenge point, not foundBy
  assert.deepEqual(real.takenFrom, []);
});

/* ── C19: you fell for it ── */
test('C19: youFellForIt is true on a revealed fake only on the phone whose chip sits on it (stolen or not), never on the real one', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  t.next('read');
  toReveal(t, (p) => p.id === nick ? [fakeBy(t, 1)] : p.id === sam ? [t.realKey()] : p.id === dana ? [fakeBy(t, 1), fakeBy(t, 1)] : [fakeBy(t, 2)], dana);   // Nick takes one of Dana's chips off Sam's fake
  const samKey = fakeBy(t, 1);
  const c0 = t.view(dana).captions.find(c => c.key === samKey);
  if (!c0.revealed) assert.equal(c0.youFellForIt, false);
  t.revealAll();
  const on = (pid, key) => t.view(pid).captions.find(c => c.key === key).youFellForIt;
  assert.equal(on(dana, samKey), true);   // her chip was taken; she still fell for it
  assert.equal(on(nick, samKey), true);
  assert.equal(on(sam, samKey), false);   // the writer
  assert.equal(on(lee, samKey), false);
  assert.equal(on(lee, fakeBy(t, 2)), true);
  for (const p of t.pids) assert.equal(on(p, t.realKey()), false);
  assert.equal(t.view('nobody').captions.find(c => c.key === samKey).youFellForIt, false);
});

/* ── C22: first game ── */
test('C22: firstGame is true for a phone with no career or 0 games, in the room’s first game only', () => {
  const t = new Table({ n: 0, seed: 'c22' });
  const nick = t.join('Nick', { career: { rating: 1300, games: 4, seenLines: [] } });
  const sam = t.join('Sam');                                                    // no career at all
  const dana = t.join('Dana', { career: { rating: 1200, games: 0, seenLines: [] } });
  assert.equal(t.view(nick).firstGame, false);
  assert.equal(t.view(sam).firstGame, true);
  assert.equal(t.view(dana).firstGame, true);
  assert.equal(t.view('p_stranger').firstGame, false);
  t.start();
  assert.equal(t.view(sam).firstGame, true);
  // a reconnect carrying a career updates it
  t.do({ type: 'connect', pid: sam, career: { rating: 1212, games: 1, seenLines: [] } });
  assert.equal(t.view(sam).firstGame, false);
  // Play again: a game behind them even before the phone re-sends its career
  const u = new Table({ n: 3, seed: 'c22b', settings: { length: 'once' } });
  u.start();
  while (u.g.phase !== 'ending') { assert.equal(u.view(u.pid(1)).firstGame, true); playRound(u); if (u.g.phase === 'scores') u.next('scores'); }
  assert.equal(u.view(u.pid(1)).firstGame, false);   // the ending: a game is behind them now
  u.do({ type: 'play_again', pid: u.host });
  assert.equal(u.view(u.pid(1)).firstGame, false);
});

/* ── C32: fooled counts people ── */
test('C32: captions[].fooled and best.fooled count distinct people; players/standings keep the chip tally with fooledPeople beside it; the tie-break is unchanged', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  t.next('read');
  toReveal(t, (p) => p.id === nick ? [fakeBy(t, 1), fakeBy(t, 1)] : p.id === sam ? [t.realKey()] : p.id === dana ? [fakeBy(t, 1)] : [fakeBy(t, 1)], dana);   // four chips, three people on Sam's fake
  t.revealAll();
  const v = t.view(nick);
  const samFake = v.captions.find(c => c.key === fakeBy(t, 1));
  assert.equal(samFake.fooled, 3); assert.equal(samFake.fooledChips, 4);
  const samRow = v.players.find(p => p.id === sam);
  assert.equal(samRow.fooled, 4); assert.equal(samRow.fooledPeople, 3);
  assert.equal(t.g.best[sam].fooled, 3); assert.equal(t.g.best[sam].chips, 4);
  // the game's tie-break still runs on chips: two players level on points, 4 chips over 3
  t.g.players.forEach(p => { p.score = 10; });
  t.g.players.find(p => p.id === sam).fooled = 4; t.g.players.find(p => p.id === sam).fooledPeople = 3;
  t.g.players.find(p => p.id === lee).fooled = 3; t.g.players.find(p => p.id === lee).fooledPeople = 3;
  t.g.settings.length = 'to20'; t.g.players[0].score = 20; t.g.players.find(p => p.id === sam).score = 20;
  t.g.players.find(p => p.id === lee).score = 20;
  t.next('scores');
  assert.equal(t.g.phase, 'ending');
  const e = t.view(nick).ending;
  assert.deepEqual(e.winnerIds, [sam]);
  const s = e.standings.find(x => x.pid === sam);
  assert.equal(s.fooled, 4); assert.equal(s.fooledPeople, 3);
  assert.deepEqual(s.best, { caption: t.g.captions.find(c => c.authorId === sam).text, fooled: 3, chips: 4, cartoonId: t.g.cartoon.id, round: t.g.round });
});

test('C32: best picks the fake that fooled the most people, then the most chips, then the later round; fooledPeople sums over rounds', () => {
  const t = new Table({ n: 4, seed: 'c32b', settings: { length: 'twice' } });
  const [nick, sam, dana, lee] = t.pids;
  t.start();
  const want = {};   // pid → { fooled: people, chips, round, text }
  const sums = {};
  while (t.g.phase !== 'ending') {
    playRound(t, {
      textFor: (p) => `${p.name} r${t.g.round}.`,
      betFor: (p) => (t.g.round % 2 ? [t.fakeKeyNotBy(p.id)] : [t.fakeKeyNotBy(p.id), t.fakeKeyNotBy(p.id)]),   // even rounds: two chips each, on one fake
      onReveal: (t) => {
        t.revealAll();
        for (const c of t.g.captions) if (c.authorId !== 'real') {
          const chips = t.g.chips.filter(ch => ch.key === c.key);
          const x = { fooled: new Set(chips.map(ch => ch.placedBy)).size, chips: chips.length, round: t.g.round, text: c.text, cartoonId: t.g.cartoon.id };
          sums[c.authorId] = (sums[c.authorId] || 0) + x.fooled;
          const b = want[c.authorId];
          if (!b || x.fooled > b.fooled || (x.fooled === b.fooled && x.chips >= b.chips)) want[c.authorId] = x;
        }
      },
    });
    if (t.g.phase === 'scores') t.next('scores');
  }
  for (const pid of t.pids) {
    const s = t.view(nick).ending.standings.find(x => x.pid === pid);
    assert.equal(s.fooledPeople, sums[pid]);
    assert.deepEqual(s.best, { caption: want[pid].text, fooled: want[pid].fooled, chips: want[pid].chips, cartoonId: want[pid].cartoonId, round: want[pid].round });
    assert.ok(s.fooled >= s.fooledPeople);
  }
});
