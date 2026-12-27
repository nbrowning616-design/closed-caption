'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const { Table, playRound, playGame } = require('./sim');

// A table whose first round, once written, satisfies pred (the seed is searched, so the test is still deterministic)
function tableWhere(pred, opts = {}) {
  for (let s = 0; s < 400; s++) {
    const t = new Table({ ...opts, seed: 'find' + s });
    t.start();
    t.writeAll();
    if (t.g.phase === 'read' && pred(t)) return t;
  }
  throw new Error('no seed satisfies the predicate');
}
const faceDownIsReal = (t) => t.captions().find(c => c.faceDown).authorId === 'real';
const faceDownIsFake = (t) => !faceDownIsReal(t);
const score = (t, i) => t.g.players.find(p => p.id === t.pid(i)).score;
const fooled = (t, i) => t.g.players.find(p => p.id === t.pid(i)).fooled;
const fakeBy = (t, i) => t.keyOf(c => c.authorId === t.pid(i));

/* ── full games ── */
for (const n of [3, 8]) for (const length of ['once', 'twice', 'to20']) for (const deck of ['family', 'standard', 'everything']) {
  test(`full game: ${n} players, ${length}, ${deck}`, () => {
    const t = new Table({ n, seed: `g${n}${length}${deck}`, settings: { length, deck } });
    const rounds = playGame(t);
    assert.equal(t.g.phase, 'ending');
    if (length !== 'to20') assert.equal(rounds, n * (length === 'once' ? 1 : 2));
    else assert.ok(t.g.players.some(p => p.score >= 20));
    const v = t.view(t.pid(0));
    assert.ok(v.ending.winnerIds.length >= 1);
    assert.equal(v.ending.standings.length, n);
    assert.equal(v.ending.verdicts.length, n);
    for (const vd of v.ending.verdicts) assert.ok(Number.isInteger(vd.rating) && typeof vd.line === 'string');
    // no cartoon dealt twice; flags honored
    assert.equal(new Set(t.g.usedCardIds).size, t.g.usedCardIds.length);
    const Deck = require('../deck');
    const ok = new Set(Deck.allowed(deck).map(c => c.id));
    for (const id of t.g.usedCardIds) assert.ok(ok.has(id));
  });
}

test('a game replays from its seed', () => {
  const a = new Table({ n: 4, seed: 'replay' }), b = new Table({ n: 4, seed: 'replay' });
  playGame(a); playGame(b);
  assert.deepEqual(a.g.usedCardIds, b.g.usedCardIds);
  assert.deepEqual(a.g.players.map(p => p.score), b.g.players.map(p => p.score));
});

/* ── scoring, hand-computed (BRIEF §2) ── */
test('scoring A: blind double down on the real one, steal on a fake (no consolation — C1; the writer is still paid), late chip', () => {
  const t = tableWhere(faceDownIsFake);
  const [nick, sam, dana] = [t.pid(0), t.pid(1), t.pid(2)];
  assert.equal(t.dealer, nick);
  t.next('read');
  t.do({ type: 'bet', pid: sam, chips: [t.realKey(), t.realKey()] });     // double down, blind, face-up real: +2 +2
  t.do({ type: 'bet', pid: dana, chips: [fakeBy(t, 0)] });                 // on Nick's fake
  t.do({ type: 'bet', pid: nick, chips: [fakeBy(t, 1)] });                 // on Sam's fake
  assert.equal(t.g.phase, 'drop');
  t.beat();
  assert.equal(t.g.phase, 'steal');
  const danas = t.g.chips.find(c => c.ownerId === dana);
  t.do({ type: 'steal', pid: nick, chipId: danas.id });
  assert.equal(t.g.phase, 'stolen');
  assert.equal(t.view(sam).message.text, 'Nick takes Dana’s chip.');
  t.next('stolen');
  t.next('flip');
  t.beat();
  assert.equal(t.g.phase, 'late');
  t.do({ type: 'bet', pid: nick, chips: [t.realKey()] });                  // late on the real: +1
  t.do({ type: 'pass', pid: dana });
  assert.equal(t.g.phase, 'reveal');
  t.revealAll();
  assert.equal(score(t, 1), 4 + 2);   // Sam: two blind chips on the real (+4), writer +2 for Nick's chip on Sam's fake
  assert.equal(score(t, 2), 0);       // Dana: nothing — C1 cut the +1 consolation for a chip stolen off a fake
  assert.equal(score(t, 0), 2 + 1);   // Nick: writer +2 (Dana's chip stays on his fake), late +1; nothing for the stolen chip
  assert.equal(fooled(t, 0), 1); assert.equal(fooled(t, 1), 1); assert.equal(fooled(t, 2), 0);
  assert.deepEqual(t.view(nick).roundScores, { [nick]: 3, [sam]: 6, [dana]: 0 });
  assert.ok(t.view(nick).captions.every(c => c.points.every(p => p.why !== 'returned')), 'C1: `returned` is never sent');
});

test('scoring B: the Closed Caption is the real one: +5 per blind chip, a stolen one pays the dealer +5', () => {
  const t = tableWhere(faceDownIsReal);
  const [nick, sam, dana] = [t.pid(0), t.pid(1), t.pid(2)];
  const down = t.keyOf(c => c.faceDown);
  t.next('read');
  t.do({ type: 'bet', pid: sam, chips: [down, down] });                    // Blind Double Down
  t.do({ type: 'bet', pid: dana, chips: [fakeBy(t, 0)] });
  t.do({ type: 'bet', pid: nick, chips: [fakeBy(t, 2)] });
  t.beat();
  const sams = t.g.chips.find(c => c.ownerId === sam);
  t.do({ type: 'steal', pid: nick, chipId: sams.id });
  t.next('stolen'); t.next('flip'); t.beat();
  assert.equal(t.view(dana).captions.find(c => c.faceDown).text !== null, true);
  t.do({ type: 'pass', pid: nick });
  t.do({ type: 'bet', pid: dana, chips: [down] });                         // late on the real: +1
  t.revealAll();
  assert.equal(score(t, 1), 5);          // Sam: one blind chip left on the face-down real
  assert.equal(score(t, 0), 5 + 2);      // Nick: the stolen chip on the face-down real (+5), writer +2
  assert.equal(score(t, 2), 2 + 1);      // Dana: writer +2, late +1
  const real = t.view(nick).captions.find(c => c.real);
  assert.ok(real.points.some(p => p.pid === nick && p.pts === 5 && p.why === 'blind_fd'));
});

test("scoring C: dealer's revenge +4 when no other player's chip ends on the real one", () => {
  const t = tableWhere(faceDownIsFake);
  const [nick, sam, dana] = [t.pid(0), t.pid(1), t.pid(2)];
  t.next('read');
  t.do({ type: 'bet', pid: nick, chips: [t.realKey()] });                  // the dealer's own chip does not spoil it
  t.do({ type: 'bet', pid: sam, chips: [fakeBy(t, 2)] });
  t.do({ type: 'bet', pid: dana, chips: [fakeBy(t, 1)] });
  t.beat();
  t.do({ type: 'steal', pid: nick, chipId: t.g.chips.find(c => c.ownerId === sam).id });
  t.next('stolen'); t.next('flip'); t.beat();
  for (const p of [nick, sam, dana]) t.do({ type: 'pass', pid: p });
  t.revealAll();
  assert.equal(score(t, 0), 2 + 4);
  assert.equal(score(t, 1), 2);       // writer only: Sam's stolen chip sat on Dana's fake and pays Sam nothing (C1)
  assert.equal(score(t, 2), 2);
  assert.ok(t.view(sam).captions.find(c => c.real).points.some(p => p.why === 'revenge' && p.pts === 4));
});

test('scoring D (R4): stealing the only correct chip pays the dealer the chip, not the revenge', () => {
  const t = tableWhere(faceDownIsFake);
  const [nick, sam, dana] = [t.pid(0), t.pid(1), t.pid(2)];
  t.next('read');
  t.do({ type: 'bet', pid: nick, chips: [fakeBy(t, 1)] });
  t.do({ type: 'bet', pid: sam, chips: [t.realKey()] });
  t.do({ type: 'bet', pid: dana, chips: [fakeBy(t, 1)] });
  t.beat();
  t.do({ type: 'steal', pid: nick, chipId: t.g.chips.find(c => c.ownerId === sam).id });
  t.next('stolen'); t.next('flip'); t.beat();
  for (const p of [nick, sam, dana]) t.do({ type: 'pass', pid: p });
  t.revealAll();
  assert.equal(score(t, 0), 2);       // blind on the real (stolen); Sam placed it, so no revenge (R4)
  assert.equal(score(t, 1), 4);       // writer: two chips on Sam's fake; nothing returned for a chip stolen off the real one
  assert.equal(score(t, 2), 0);
  assert.ok(!t.view(sam).captions.find(c => c.real).points.some(p => p.why === 'revenge'));
  const real = t.view(sam).captions.find(c => c.real);
  assert.equal(real.chips[0].placedBy, sam); assert.equal(real.chips[0].ownerId, nick); assert.equal(real.chips[0].fromId, sam);
});

test('no stealable chip: the steal is skipped silently', () => {
  const t = tableWhere(faceDownIsFake);
  const nick = t.pid(0);
  t.next('read');
  t.do({ type: 'bet', pid: nick, chips: [t.realKey()] });
  t.tick(E.BETS_MS + 1);
  assert.equal(t.g.phase, 'drop');
  t.beat();
  assert.equal(t.g.phase, 'flip');
  assert.equal(t.g.stolen, null);
});

test('late chips: skipped when nobody holds a chip; double down allowed with two left', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  t.next('read');
  for (const p of t.active()) t.do({ type: 'bet', pid: p.id, chips: [t.fakeKeyNotBy(p.id), t.fakeKeyNotBy(p.id)] });
  t.beat();
  t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id });
  t.next('stolen'); t.next('flip'); t.beat();
  assert.equal(t.g.phase, 'reveal');
  // and a player who sat out the blind bets may place both late
  const u = tableWhere(faceDownIsFake);
  u.next('read');
  u.do({ type: 'bet', pid: u.pid(0), chips: [u.fakeKeyNotBy(u.pid(0))] });
  u.do({ type: 'bet', pid: u.pid(1), chips: [u.fakeKeyNotBy(u.pid(1))] });
  u.tick(E.BETS_MS + 1);
  u.beat();
  u.do({ type: 'steal', pid: u.dealer, chipId: u.g.chips.find(c => c.ownerId !== u.dealer).id });
  u.next('stolen'); u.next('flip'); u.beat();
  assert.equal(u.g.phase, 'late');
  assert.equal(u.view(u.pid(2)).players.find(p => p.id === u.pid(2)).chipsLeft, 2);
  u.do({ type: 'bet', pid: u.pid(2), chips: [u.realKey(), u.realKey()] });
  u.do({ type: 'bet', pid: u.pid(2), chips: [u.realKey()] }, { expectError: true });
  assert.equal(u.g.chips.filter(c => c.ownerId === u.pid(2) && !c.blind).length, 2);
});

test('bets: own caption refused, one or two only, locked after placing, +20 s once', () => {
  const t = tableWhere(faceDownIsFake);
  const sam = t.pid(1);
  t.next('read');
  const end = t.g.clockEnd;
  t.do({ type: 'more_time', pid: sam });
  assert.equal(t.g.clockEnd, end + E.MORE_MS);
  t.do({ type: 'more_time', pid: t.pid(2) }, { expectError: true });
  t.do({ type: 'bet', pid: sam, chips: [fakeBy(t, 1)] }, { expectError: true });
  t.do({ type: 'bet', pid: sam, chips: [] }, { expectError: true });
  t.do({ type: 'bet', pid: sam, chips: [t.realKey(), t.realKey(), t.realKey()] }, { expectError: true });
  t.do({ type: 'bet', pid: sam, chips: ['nope'] }, { expectError: true });
  t.do({ type: 'bet', pid: sam, chips: [t.realKey()] });
  t.do({ type: 'bet', pid: sam, chips: [t.realKey()] }, { expectError: true });
  assert.equal(t.view(sam).myBet.placed, true);
  assert.deepEqual(t.view(sam).myBet.chips, [t.realKey()]);
  assert.equal(t.view(sam).captions.find(c => c.mine).mine, true);
});

/* ── the face-down real happens, and only about 15% of the time ── */
test('the real caption is the Closed Caption in roughly 15% of rounds', () => {
  let real = 0, rounds = 0;
  for (let s = 0; s < 40; s++) {
    const t = new Table({ n: 4, seed: 'rate' + s, settings: { length: 'twice' } });
    t.start();
    while (t.g.phase !== 'ending') {
      playRound(t); rounds++;
      if (t.captions().find(c => c.faceDown).authorId === 'real') real++;
      t.next('scores');
    }
  }
  const share = real / rounds;
  assert.ok(share > 0.08 && share < 0.24, `share ${share}`);
});

/* ── writing ── */
test('writing: timer ends it, non-writers have no caption; polished real text in the list', () => {
  const t = new Table({ n: 3, seed: 'w', settings: { timer: 60 } });
  t.start();
  assert.equal(t.view(t.pid(0)).timerEnd, t.now + 60000);
  t.do({ type: 'caption', pid: t.pid(0), text: 'one' });
  t.do({ type: 'caption', pid: t.pid(0), text: 'again' }, { expectError: true });
  t.do({ type: 'caption', pid: t.pid(1), text: 'x'.repeat(101) }, { expectError: true });
  t.do({ type: 'caption', pid: t.pid(1), text: 'x'.repeat(100) + '.', raw: 'x'.repeat(100) }, { expectError: false });   // R6: the raw text counts, not polish's period
  delete t.g.subs[t.pid(1)];
  t.do({ type: 'caption', pid: t.pid(1), text: 'One' }, { expectError: true });   // another player's (R3 wording)
  assert.equal(t.g.error, 'Someone already wrote that one. Try another.');
  t.do({ type: 'caption', pid: t.pid(1), text: 'two' });
  t.tick(60001);
  assert.equal(t.g.phase, 'read');
  assert.equal(t.captions().length, 3);
  assert.ok(!t.captions().some(c => c.authorId === t.pid(2)));
  assert.equal(t.view(t.pid(0)).timerEnd, null);
});

test('writing with no timer waits for everyone; a phone that is off is waited on 25 s only (R14)', () => {
  const t = new Table({ n: 3, seed: 'nt', settings: { timer: 0 } });
  t.start();
  assert.equal(t.view(t.pid(0)).timerEnd, null);
  t.do({ type: 'caption', pid: t.pid(0), text: 'a' });
  t.do({ type: 'caption', pid: t.pid(1), text: 'b' });
  t.tick(10 * 60000);
  assert.equal(t.g.phase, 'write');
  t.do({ type: 'disconnect', pid: t.pid(2) });
  assert.equal(E.nextDeadline(t.g, t.now).at, t.now + E.AWAY_WAIT_WRITE_MS);
  t.tick(E.AWAY_WAIT_MS + 1);
  assert.equal(t.g.phase, 'write');
  t.tick(E.AWAY_WAIT_WRITE_MS - E.AWAY_WAIT_MS);
  assert.equal(t.g.phase, 'read');
});

test('nobody wrote: another cartoon, same round', () => {
  const t = new Table({ n: 3, seed: 'nobody', settings: { timer: 60 } });
  t.start();
  const first = t.g.cartoon.id;
  t.tick(60001);
  assert.equal(t.g.phase, 'write');
  assert.equal(t.g.round, 1);
  assert.notEqual(t.g.cartoon.id, first);
  assert.equal(t.g.message.text, 'No captions this round. New cartoon.');
});

test('skip: half the seated players deal a new cartoon; toggles off without `on` (old form)', () => {
  const t = new Table({ n: 4, seed: 'skip' });
  t.start();
  const first = t.g.cartoon.id;
  t.do({ type: 'caption', pid: t.pid(0), text: 'written already' });
  t.do({ type: 'skip', pid: t.pid(1) });
  assert.equal(t.view(t.pid(1)).skipVotes, 1); assert.equal(t.view(t.pid(1)).skipNeeded, 2);
  t.do({ type: 'skip', pid: t.pid(1) });
  assert.equal(t.view(t.pid(1)).skipVotes, 0);
  t.do({ type: 'skip', pid: t.pid(1) });
  t.do({ type: 'skip', pid: t.pid(2) });
  assert.notEqual(t.g.cartoon.id, first);
  assert.equal(t.g.round, 1);
  assert.equal(t.view(t.pid(3)).message.text, 'The table skipped that one.');
  assert.equal(t.view(t.pid(0)).players[0].wrote, false);   // the writing starts over
  assert.equal(t.view(t.pid(0)).skipVotes, 0);
  const u = new Table({ n: 3, seed: 'skip3' }); u.start();
  u.do({ type: 'skip', pid: u.pid(0) });
  assert.equal(u.view(u.pid(0)).skipNeeded, 2);
  u.do({ type: 'skip', pid: u.pid(1) });
  assert.equal(u.g.message.text, 'The table skipped that one.');
});

/* ── Bravo and the frame ── */
test('Bravo (R1): refused before the reveal; a majority of the other players frames a revealed fake; never the real one; never your own', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = [t.pid(0), t.pid(1), t.pid(2), t.pid(3)];
  t.next('read');
  const samKey = fakeBy(t, 1), real = t.realKey();
  t.do({ type: 'bravo', pid: nick, key: samKey, on: true }, { expectError: true });   // not during the betting
  assert.equal(t.g.error, 'Nothing to applaud yet.');
  playOutFromBets(t);
  assert.equal(t.g.phase, 'reveal');
  while (t.g.phase === 'reveal' && !t.captions().find(c => c.key === samKey).revealed) {
    const shown = t.captions()[t.g.step];
    if (shown.key !== samKey) t.do({ type: 'bravo', pid: nick, key: samKey, on: true }, { expectError: true });   // not yet shown
    t.next(`reveal:${t.g.step}`);
  }
  t.do({ type: 'bravo', pid: sam, key: samKey, on: true }, { expectError: true });     // your own
  t.do({ type: 'bravo', pid: nick, key: samKey, on: true });
  t.do({ type: 'bravo', pid: nick, key: samKey, on: true });                           // set, not toggle: still one
  assert.equal(t.view(nick).captions.find(c => c.key === samKey).bravos, 1);
  assert.equal(t.view(nick).captions.find(c => c.key === samKey).bravoMine, true);
  t.do({ type: 'bravo', pid: nick, key: samKey, on: false });
  assert.equal(t.view(nick).captions.find(c => c.key === samKey).bravos, 0);
  t.do({ type: 'bravo', pid: nick, key: samKey, on: true });
  assert.equal(t.captions().find(c => c.key === samKey).framed, false);
  t.revealAll();
  for (const p of [nick, sam, dana, lee]) t.do({ type: 'bravo', pid: p, key: real, on: true }, { expectError: true });   // never the real one
  t.do({ type: 'bravo', pid: dana, key: samKey, on: true });                           // on the scores screen: 2 of 3 others
  assert.equal(t.captions().find(c => c.key === samKey).framed, true);
  assert.equal(t.g.message.text, 'Framed. It hangs in the Gallery.');
  assert.equal(t.captions().find(c => c.key === real).framed, false);
  assert.equal(t.g.framedTonight.length, 1);
  assert.equal(t.g.framedTonight[0].authorId, sam);
  t.next('scores');
  t.do({ type: 'bravo', pid: lee, key: samKey, on: true }, { expectError: true });     // the window closed at Next round
});
function playOutFromBets(t) {
  for (const p of t.active()) t.do({ type: 'bet', pid: p.id, chips: [t.fakeKeyNotBy(p.id)] });
  t.beat();
  if (t.g.phase === 'steal') { t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id }); t.next('stolen'); }
  t.next('flip'); t.beat();
  if (t.g.phase === 'late') for (const p of t.active()) if (E._.chipsLeft(t.g, p.id)) t.do({ type: 'pass', pid: p.id });
}

/* ── next.from idempotency ── */
test('next: wrong from is ignored (no error, no change); double taps never skip a step', () => {
  const t = new Table({ n: 3, seed: 'idem' });
  t.start(); t.writeAll();
  assert.equal(t.g.phase, 'read');
  t.do({ type: 'next', pid: t.dealer, from: 'stolen' });
  assert.equal(t.g.phase, 'read'); assert.equal(t.g.changed, false);
  t.do({ type: 'next', pid: t.pid(1), from: 'read' }, { expectError: true });   // not the dealer
  t.next('read');
  t.do({ type: 'next', pid: t.dealer, from: 'read' });
  assert.equal(t.g.phase, 'bets'); assert.equal(t.g.changed, false);
  playOutFromBets(t);
  assert.equal(t.g.phase, 'reveal'); assert.equal(t.g.step, t.captions().indexOf(t.captions().find(c => c.revealed)));
  const step = t.g.step;
  t.next(`reveal:${step}`);
  t.do({ type: 'next', pid: t.dealer, from: `reveal:${step}` });
  assert.equal(t.captions().filter(c => c.revealed).length, 2);
});

/* ── view secrecy ── */
test('views never leak authors, the real one, face-down text or bets before their time', () => {
  for (const n of [3, 5]) {
    const t = new Table({ n, seed: 'secret' + n, settings: { length: 'once' } });
    const check = () => {
      const g = t.g;
      for (const pid of t.pids) {
        const v = t.view(pid);
        assert.equal(v.cartoon && v.cartoon.correct, undefined);
        assert.equal(JSON.stringify(v).includes('"correct"'), false);
        if (g.phase === 'write' || g.phase === 'lobby') assert.equal(v.captions.length, 0);
        for (const c of v.captions) {
          const real = g.captions.find(x => x.key === c.key);
          if (!real.revealed) { assert.equal(c.authorId, null); assert.equal(c.real, null); assert.deepEqual(c.points, []); }
          if (c.faceDown && !g.flipped) assert.equal(c.text, null);
          if (['read', 'bets'].includes(g.phase)) assert.deepEqual(c.chips, []);
          assert.equal(c.mine, real.authorId === pid);
        }
        for (const p of v.players) for (const k of ['key', 'seen', 'career']) assert.equal(p[k], undefined);
        if (g.phase === 'write') assert.equal(JSON.stringify(v).includes(g.cartoon.correct.slice(0, 12)), false);
      }
    };
    const orig = E.apply;
    t.start();
    let steps = 0;
    const wrapped = new Proxy(t, { get(o, k) { return k === 'do' ? (...a) => { const r = o.do(...a); check(); steps++; return r; } : o[k]; } });
    while (t.g.phase !== 'ending') { playRound(wrapped); check(); if (t.g.phase === 'scores') t.next('scores'); }
    assert.ok(steps > 20);
    assert.equal(orig, E.apply);
  }
});

/* ── late joiners, leaving, host passing ── */
test('late joiner: lowest score, sits out the round, deals in the next lap', () => {
  const t = new Table({ n: 3, seed: 'late', settings: { length: 'once' } });
  t.start();
  playRound(t);
  t.next('scores');
  t.g.players[0].score = 9; t.g.players[1].score = 4; t.g.players[2].score = 7;
  const kim = t.join('Kim');
  assert.equal(t.g.players[3].score, 4);
  assert.equal(t.view(kim).players[3].sittingOut, true);
  t.do({ type: 'caption', pid: kim, text: 'too soon' }, { expectError: true });
  playRound(t);
  t.next('scores');
  assert.equal(t.g.round, 3);
  assert.ok(!t.view(kim).players[3].sittingOut);
  t.do({ type: 'caption', pid: kim, text: 'in now' });
  assert.ok(t.g.subs[kim]);
  // Kim deals once around too
  let dealers = [t.dealer];
  while (t.g.phase !== 'ending') {
    if (t.g.phase === 'write') for (const p of t.active()) if (t.g.phase === 'write' && t.g.subs[p.id] === undefined) t.do({ type: 'caption', pid: p.id, text: 'Round ' + t.g.round + ' by ' + p.name + '.' });
    playOutRest(t);
    if (t.g.phase === 'scores') { t.next('scores'); dealers.push(t.dealer); }
  }
  assert.ok(dealers.includes(kim));
});
function playOutRest(t) {
  if (t.g.phase === 'write') t.tick((t.g.settings.timer || 1) * 1000 + 1);
  if (t.g.phase === 'read') t.next('read');
  if (t.g.phase === 'bets') playOutFromBets(t);
  if (t.g.phase === 'reveal') t.revealAll();
}

test('leaving mid-game keeps the score, frees the deal; the host passes when gone; lobby removal', () => {
  const t = new Table({ n: 4, seed: 'leave' });
  t.do({ type: 'remove', by: t.pid(1), pid: t.pid(2) }, { expectError: true });
  t.do({ type: 'remove', by: t.pid(0), pid: t.pid(3) });
  assert.equal(t.g.players.length, 3);
  t.join('Lee');
  t.start();
  playRound(t);
  t.do({ type: 'leave', pid: t.pid(1) });                      // Sam leaves at the scores screen: the deal skips Sam
  assert.equal(t.g.players.find(p => p.id === t.pid(1)).gone, true);
  assert.equal(t.view(t.pid(0)).players[1].gone, true);
  t.next('scores');
  assert.equal(t.dealer, t.pid(2));
  // the host's phone drops: host for 15 minutes, then it passes
  t.do({ type: 'disconnect', pid: t.pid(0) });
  t.tick(14 * 60000);
  assert.equal(t.host, t.pid(0));
  t.tick(60001);
  assert.notEqual(t.host, t.pid(0));
  assert.equal(t.g.message.text.endsWith('is hosting now.'), true);
  // the lobby: 3 players needed
  const u = new Table({ n: 2, seed: 'two' });
  u.do({ type: 'start', pid: u.host }, { expectError: true });
  for (let i = 0; i < 6; i++) u.join('P' + i);
  assert.equal(u.g.players.length, 8);
  u.do({ type: 'join', pid: 'p_nine', name: 'Nine' }, { expectError: true });
});

/* ── dealer away ── */
test('dealer away: after 120 s the mover sees the button; move_on makes the dealer’s choices', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  t.next('read');
  for (const p of t.active()) t.do({ type: 'bet', pid: p.id, chips: [t.fakeKeyNotBy(p.id)] });
  t.beat();
  assert.equal(t.g.phase, 'steal');
  t.do({ type: 'disconnect', pid: nick });
  t.do({ type: 'move_on', pid: sam }, { expectError: true });
  assert.equal(t.view(sam).dealerAway, false);
  t.tick(E.DEALER_AWAY_MS - 1);
  assert.equal(t.view(sam).dealerAway, false);
  t.tick(2);
  assert.equal(t.view(sam).dealerAway, true);
  assert.equal(t.view(sam).moverId, sam);      // the host is the away dealer: the next seat on moves
  t.do({ type: 'move_on', pid: dana }, { expectError: true });
  t.do({ type: 'move_on', pid: sam });
  assert.equal(t.g.phase, 'stolen');
  assert.ok(t.g.stolen && t.g.chips.find(c => c.id === t.g.stolen.chipId).ownerId === nick);
  t.do({ type: 'move_on', pid: sam });          // B2: the step after the steal is the flip itself
  assert.equal(t.g.phase, 'flip');
  assert.ok(t.g.flipped);
  assert.equal(t.view(sam).dealerAway, false);  // the beat runs on its own
  t.beat();
  if (t.g.phase === 'late') for (const p of t.active()) if (E._.chipsLeft(t.g, p.id) && p.id !== nick) t.do({ type: 'pass', pid: p.id });
  t.tick(E.AWAY_WAIT_MS + 1);
  assert.equal(t.g.phase, 'reveal');
  while (t.g.phase === 'reveal') t.do({ type: 'move_on', pid: sam });
  assert.equal(t.g.phase, 'frame');            // the Frame moment waits on nobody's button: the off dealer is not waited on, the others tap or pass
  assert.equal(t.view(sam).dealerAway, false);
  t.frameAll();
  assert.equal(t.g.phase, 'scores');
  t.do({ type: 'move_on', pid: sam });
  assert.equal(t.g.phase, 'write');
  assert.equal(t.g.round, 2);
  assert.notEqual(t.dealer, nick);
  // and back: the dealer reconnecting ends it
  const u = tableWhere(faceDownIsFake);
  u.next('read');
  u.do({ type: 'disconnect', pid: u.pid(1) }); u.do({ type: 'disconnect', pid: u.pid(0) });
  u.tick(E.DEALER_AWAY_MS + 1);
  assert.equal(u.view(u.pid(2)).moverId, u.pid(2));
  u.do({ type: 'connect', pid: u.pid(0) });
  assert.equal(u.view(u.pid(2)).dealerAway, false);
});

/* ── ties and the ending ── */
test('ties: most points, then most chips fooled, then shared', () => {
  const t = new Table({ n: 3, seed: 'tie', settings: { length: 'once' } });
  playGame(t);
  t.g.players.forEach(p => { p.score = 10; p.fooled = 2; });
  t.g.players[2].fooled = 5;
  t.g.phase = 'scores'; t.g.lap = 2; t.g.laps = 1;
  t.do({ type: 'next', pid: t.dealer, from: 'scores' });
  assert.deepEqual(t.g.ending.winnerIds, [t.pid(2)]);
  t.g.players.forEach(p => { p.fooled = 2; });
  t.g.phase = 'scores';
  t.do({ type: 'next', pid: t.dealer, from: 'scores' });
  assert.deepEqual(t.g.ending.winnerIds.sort(), t.pids.slice().sort());
});

test('the ending: host taps through; framed vote; play again resets to the lobby', () => {
  const t = new Table({ n: 3, seed: 'end', settings: { length: 'once' } });
  playGame(t);
  assert.equal(t.g.step, 0);
  t.do({ type: 'next', pid: t.pid(1), from: 'ending:0' }, { expectError: true });
  t.next('ending:0', t.host);
  assert.equal(t.g.step, 1);
  t.g.framedTonight = [
    { cartoonId: 113, image: 'card_113.jpg', caption: 'One.', authorId: t.pid(0), author: 'Nick', at: 1 },
    { cartoonId: 114, image: 'card_114.jpg', caption: 'Two.', authorId: t.pid(1), author: 'Sam', at: 2 },
  ];
  t.next('ending:1', t.host);
  assert.equal(t.g.step, 2);
  t.do({ type: 'finale_vote', pid: t.pid(0), cartoonId: 113, caption: 'One.' }, { expectError: true });   // not your own
  t.do({ type: 'finale_vote', pid: t.pid(0), cartoonId: 114, caption: 'Two.' });
  t.do({ type: 'finale_vote', pid: t.pid(2), cartoonId: 114, caption: 'Two.' });
  t.do({ type: 'finale_vote', pid: t.pid(1), cartoonId: 113, caption: 'One.' });
  const v = t.view(t.pid(0));
  assert.equal(v.ending.framed[1].votes, 2); assert.equal(v.ending.framed[1].myVote, true);
  t.next('ending:2', t.host);
  assert.equal(t.g.step, 3);
  assert.deepEqual(t.g.ending.nightWinners.map(w => w.caption), ['Two.']);
  assert.equal(t.view(t.pid(0)).ending.nightWinner.caption, 'Two.');
  t.do({ type: 'play_again', pid: t.pid(2) }, { expectError: true });
  t.do({ type: 'play_again', pid: t.host });
  assert.equal(t.g.phase, 'lobby');
  assert.ok(t.g.players.every(p => p.score === 0));
  t.start();
  assert.equal(t.g.round, 1);
  // no framed: step 2 is skipped
  const u = new Table({ n: 3, seed: 'end2', settings: { length: 'once' } });
  playGame(u);
  u.next('ending:0', u.host); u.next('ending:1', u.host);
  assert.equal(u.g.step, u.g.framedTonight.length ? 2 : 3);
});

test('host away in the ending (REVIEW4_ENG S1): the first other seat moves on; the vote still closes on its clock', () => {
  const t = new Table({ n: 4, seed: 'hostaway', settings: { length: 'once' } });
  playGame(t);
  const [nick, sam, dana, lee] = t.pids;
  assert.equal(t.host, nick);
  t.next('ending:0', nick);
  assert.equal(t.g.step, 1);
  t.g.framedTonight = [
    { cartoonId: 113, image: 'card_113.jpg', caption: 'One.', authorId: nick, author: 'Nick', at: 1 },
    { cartoonId: 114, image: 'card_114.jpg', caption: 'Two.', authorId: sam, author: 'Sam', at: 2 },
  ];
  // the host's phone dies at step 1
  t.do({ type: 'disconnect', pid: nick });
  assert.equal(t.view(sam).dealerAway, false);
  assert.equal(t.view(sam).moverId, null);
  t.do({ type: 'move_on', pid: sam }, { expectError: true });
  t.do({ type: 'next', pid: sam, from: 'ending:1' }, { expectError: true });
  // the moment is a deadline (so the server broadcasts it)
  assert.deepEqual(E.nextDeadline(t.g, t.now), { at: t.now + E.DEALER_AWAY_MS, action: { type: 'tick' } });
  t.tick(E.DEALER_AWAY_MS - 1);
  assert.equal(t.view(sam).dealerAway, false);
  t.tick(2);
  assert.equal(t.view(sam).dealerAway, true);
  assert.equal(t.view(sam).moverId, sam);            // the first seated connected non-host phone
  assert.equal(t.view(dana).moverId, sam);
  assert.equal(t.g.message.text, 'Nick’s phone has gone quiet.');
  t.do({ type: 'move_on', pid: dana }, { expectError: true });
  t.do({ type: 'move_on', pid: sam });
  assert.equal(t.g.step, 2);
  assert.equal(t.g.message.text, 'The table moved on without Nick.');
  // step 2: the vote is open; nobody can move on past it, host or not
  assert.equal(t.view(sam).ending.voteOpen, true);
  assert.equal(t.view(sam).dealerAway, true);
  t.do({ type: 'move_on', pid: sam }, { expectError: true });
  t.do({ type: 'finale_vote', pid: dana, cartoonId: 114, caption: 'Two.' });
  // the vote closes on its 45 s clock regardless of the host (Sam and Lee never vote)
  assert.deepEqual(E.nextDeadline(t.g, t.now), { at: t.g.phaseAt + E.VOTE_MS, action: { type: 'tick' } });
  t.tick(E.VOTE_MS + 1);
  assert.equal(t.view(sam).ending.voteOpen, false);
  assert.deepEqual(t.g.ending.nightWinners.map(w => w.caption), ['Two.']);
  t.do({ type: 'move_on', pid: sam });
  assert.equal(t.g.step, 3);
  assert.equal(t.view(sam).dealerAway, false);        // step 3 waits on nobody
  assert.equal(t.view(sam).moverId, null);
  // and the host coming back ends it: a fresh table, host off at step 0, back before anyone moves
  const u = new Table({ n: 3, seed: 'hostback', settings: { length: 'once' } });
  playGame(u);
  u.do({ type: 'disconnect', pid: u.host });
  u.tick(E.DEALER_AWAY_MS + 1);
  assert.equal(u.view(u.pid(1)).moverId, u.pid(1));
  u.do({ type: 'connect', pid: u.host });
  assert.equal(u.view(u.pid(1)).dealerAway, false);
  u.do({ type: 'move_on', pid: u.pid(1) }, { expectError: true });
  u.next('ending:0', u.host);
  assert.equal(u.g.step, 1);
  // a table where nobody voted at all: no winners, step 3 reached by the host
  const w = new Table({ n: 3, seed: 'novotes', settings: { length: 'once' } });
  playGame(w);
  w.next('ending:0', w.host);
  w.g.framedTonight = [
    { cartoonId: 113, image: 'card_113.jpg', caption: 'One.', authorId: w.pid(0), author: 'Nick', at: 1 },
    { cartoonId: 114, image: 'card_114.jpg', caption: 'Two.', authorId: w.pid(1), author: 'Sam', at: 2 },
  ];
  w.next('ending:1', w.host);
  w.tick(E.VOTE_MS + 1);
  assert.equal(w.view(w.host).ending.voteOpen, false);
  assert.deepEqual(w.g.ending.nightWinners, []);
  assert.equal(w.view(w.host).ending.framed.length, 2);   // both still in the ending's framed list (the Gallery keeps every frame)
  w.next('ending:2', w.host);
  assert.equal(w.g.step, 3);
  assert.equal(w.view(w.host).ending.nightWinner, null);
});

test('settings: host only, lobby only, valid values', () => {
  const t = new Table({ n: 3, seed: 'set' });
  t.do({ type: 'settings', pid: t.pid(1), timer: 60 }, { expectError: true });
  t.do({ type: 'settings', pid: t.host, timer: 45 }, { expectError: true });
  t.do({ type: 'settings', pid: t.host, timer: 0 });
  t.do({ type: 'settings', pid: t.host, length: 'to20' });
  t.do({ type: 'settings', pid: t.host, deck: 'family' });
  assert.deepEqual(t.view(t.host).settings, { timer: 0, length: 'to20', deck: 'family', lengthChosen: true });
  t.start();
  t.do({ type: 'settings', pid: t.host, timer: 60 }, { expectError: true });
  assert.equal(t.view(t.host).laps, null);
});

test('nextDeadline: the beats and clocks', () => {
  const t = tableWhere(faceDownIsFake);
  t.next('read');
  assert.deepEqual(E.nextDeadline(t.g, t.now), { at: t.now + E.BETS_MS, action: { type: 'clock_end', which: 'clock' } });
  for (const p of t.active()) t.do({ type: 'bet', pid: p.id, chips: [t.fakeKeyNotBy(p.id)] });
  assert.equal(t.g.phase, 'drop');
  assert.deepEqual(E.nextDeadline(t.g, t.now), { at: t.now + E.BEAT_DROP_MS, action: { type: 'clock_end', which: 'beat' } });
  t.beat();
  assert.equal(E.nextDeadline(t.g, t.now), null);    // the steal has no clock
  t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id });
  assert.equal(E.nextDeadline(t.g, t.now), null);    // stolen holds for the dealer
  t.next('stolen');                                  // B2: the tap after the steal is the flip; the beat starts at once
  assert.ok(t.g.flipped);
  assert.deepEqual(E.nextDeadline(t.g, t.now), { at: t.now + E.BEAT_FLIP_MS, action: { type: 'clock_end', which: 'beat' } });
  t.beat();
  assert.equal(t.g.phase, 'late');
  assert.equal(E.nextDeadline(t.g, t.now).at, t.now + E.LATE_MS);
});

/* ── found by the e2e (Dec 24): ticks, names, framed names ── */
test('dealer away is a change: the tick at DEALER_AWAY_MS sets changed (so the server broadcasts it)', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const nick = t.pid(0);
  t.do({ type: 'disconnect', pid: nick });
  const d = E.nextDeadline(t.g, t.now);
  assert.deepEqual(d, { at: t.now + E.DEALER_AWAY_MS, action: { type: 'tick' } });
  t.now = d.at;
  E.apply(t.g, d.action, t.now);
  assert.equal(t.g.changed, true, 'the moment the dealer counts as away must be a change');
  assert.equal(t.view(t.pid(1)).dealerAway, true);
  // and once it is set, another tick changes nothing
  E.apply(t.g, { type: 'tick' }, t.now + 10);
  assert.equal(t.g.changed, false);
});

test('nextDeadline never returns an overdue housekeeping tick (no spin); overdue clocks still fire', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  t.do({ type: 'disconnect', pid: t.pid(1) });
  // long after every tick deadline (gone at 15 min) has passed with no action: nothing is due, nothing spins
  t.now += E.GONE_MS + 60000;
  E.apply(t.g, { type: 'tick' }, t.now);
  assert.equal(E.nextDeadline(t.g, t.now), null);
  // an overdue betting clock (as after a restore) fires at once
  const u = tableWhere(faceDownIsFake);
  u.next('read');
  const d = E.nextDeadline(u.g, u.now + E.BETS_MS + 5000);
  assert.ok(d && d.action.type === 'clock_end' && d.at <= u.now + E.BETS_MS);
});

test('names: control characters stripped, whitespace collapsed, 20 code points at most; displayName "Nick 2" when taken (R15)', () => {
  assert.equal(E.cleanName('  Nick\u0000\u200B  Brow\tning '), 'Nick Browning');   // a tab is a control character
  assert.equal(E.cleanName('<b>Nick</b>'), '<b>Nick</b>');          // kept as text; the phone renders it as text, never HTML
  assert.equal(E.cleanName('A'.repeat(40)).length, 20);
  assert.equal(E.NAME_MAX, 20);
  const t = new Table({ n: 1 });
  t.join('Nick');
  assert.equal(t.g.players[1].name, 'Nick');
  assert.equal(t.g.players[1].displayName, 'Nick 2');
  assert.equal(t.g.players[0].displayName, 'Nick');
  t.join('B'.repeat(30));
  assert.equal(t.g.players[2].name.length, 20);
});

test('a framed caption carries the writer’s first name only', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const writer = t.pid(1);
  t.g.players[1].name = 'Sam Example';
  t.next('read');
  for (const p of t.active()) t.do({ type: 'bet', pid: p.id, chips: [t.fakeKeyNotBy(p.id)] });
  t.beat();
  if (t.g.phase === 'steal') t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id });
  if (t.g.phase === 'stolen') t.next('stolen');
  t.next('flip'); t.beat();
  if (t.g.phase === 'late') for (const p of t.active()) if (E._.chipsLeft(t.g, p.id)) t.do({ type: 'pass', pid: p.id });
  assert.equal(t.g.phase, 'reveal');
  const key = fakeBy(t, 1);
  while (t.g.captions[t.g.step].key !== key) t.next(`reveal:${t.g.step}`);
  for (const p of t.active()) if (p.id !== writer) t.do({ type: 'bravo', pid: p.id, key });
  assert.equal(t.g.framedTonight.length, 1);
  assert.equal(t.g.framedTonight[0].author, 'Sam');
});
