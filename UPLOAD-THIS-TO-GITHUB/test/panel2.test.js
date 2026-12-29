// test/panel2.test.js — panel round 2 (Dec 27): C1 C3 C22 C32 (PROTOCOL.md Decisions, "Panel round 2").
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
// Every chip goes in as planned; the dealer steals `stealFrom`'s chip (or the first stealable); then on to `closed`
function toClosed(t, betFor, stealFrom = null) {
  t.blindBets(betFor);
  if (t.g.phase === 'bets') t.tick(E.BETS_MS + E.MORE_MS + 1);
  t.toClosed({ pick: stealFrom && ((pool) => pool.find(c => c.ownerId === stealFrom)) });
}

/* ── C1: no consolation ── */
test('C1: a chip stolen off a fake pays its placer nothing; the writer keeps +2; a stolen chip on the real one still pays the dealer; `returned` never appears', () => {
  // off a fake
  let t = tableWhere(faceDownIsFake);
  let [nick, sam, dana] = t.pids;
  t.next('read');
  toClosed(t, (p) => p.id === nick ? [fakeBy(t, 1)] : p.id === sam ? [fakeBy(t, 2)] : [fakeBy(t, 1)], sam);   // Nick takes Sam's chip off Dana's fake
  t.revealAll();
  assert.equal(score(t, 1), 4);          // Sam: writer +2 × 2 (Nick's and Dana's chips on his fake); nothing for his chip taken off Dana's fake
  assert.equal(score(t, 2), 2);          // Dana: writer +2 for the chip Sam placed (now Nick's); nothing else
  assert.equal(score(t, 0), 4);          // Nick: revenge — nobody else's chip on the real one; the stolen chip on a fake pays him nothing
  for (const c of t.view(nick).captions) for (const p of c.points) assert.ok(WHYS.includes(p.why), p.why);
  // off the real one (face-up): the dealer is paid the chip
  t = tableWhere(faceDownIsFake);
  [nick, sam, dana] = t.pids;
  t.next('read');
  toClosed(t, (p) => p.id === nick ? [fakeBy(t, 1)] : p.id === sam ? [t.realKey()] : [fakeBy(t, 1)], sam);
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
test('C32: captions[].votes and best.fooled count distinct people; players/standings keep the chip tally with fooledPeople beside it; the tie-break is unchanged', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  t.next('read');
  toClosed(t, (p) => p.id === nick ? [fakeBy(t, 1), fakeBy(t, 1)] : p.id === sam ? [t.realKey()] : p.id === dana ? [fakeBy(t, 1)] : [fakeBy(t, 1)], dana);   // four chips, three people on Sam's fake
  t.revealAll();
  const v = t.view(nick);
  const samFake = v.captions.find(c => c.key === fakeBy(t, 1));
  assert.deepEqual(samFake.votes, [nick, dana, lee]); assert.equal(samFake.chips.length, 4);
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
