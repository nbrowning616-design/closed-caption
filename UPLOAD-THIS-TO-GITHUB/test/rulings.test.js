'use strict';
// Review round 1 rulings (qa/RULINGS_R1.md): R1, R3–R8, R12–R15, the message lines, and the engineering musts.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Rating = require('../rating');
const Deck = require('../deck');
const { norm } = require('../store');
const { Table, playRound, playGame } = require('./sim');

const score = (t, i) => t.g.players.find(p => p.id === t.pid(i)).score;
const fakeBy = (t, i) => t.keyOf(c => c.authorId === t.pid(i));
// A table whose first round, once written with `write(t)`, has a fake face-down (the seed is searched; still deterministic)
function tableWhere(write, pred = (t) => !t.captions().find(c => c.faceDown).authorId.startsWith('r'), opts = {}) {
  for (let s = 0; s < 400; s++) {
    const t = new Table({ ...opts, seed: 'rul' + s });
    t.start();
    write(t);
    if (t.g.phase === 'read' && pred(t)) return t;
  }
  throw new Error('no seed satisfies the predicate');
}
const writeAll = (t) => t.writeAll();
function throughBets(t, betFor) {
  for (const p of t.active()) { const k = betFor(p); if (k) t.do({ type: 'bet', pid: p.id, chips: k }); }
  if (t.g.phase === 'bets') t.tick(E.BETS_MS + 1);
  t.beat();
}
function stealThenFlip(t, chipPred) {
  if (t.g.phase === 'steal') { const c = t.g.chips.find(chipPred || (ch => ch.ownerId !== t.dealer)); t.do({ type: 'steal', pid: t.dealer, chipId: c.id }); t.next('stolen'); }
  t.next('flip'); t.beat();
  if (t.g.phase === 'late') { for (const p of t.active()) if (E._.chipsLeft(t.g, p.id) && !t.g.lateDone[p.id]) t.do({ type: 'pass', pid: p.id }); }
  if (t.g.phase === 'late') t.tick(E.LATE_MS + 1);
  assert.equal(t.g.phase, 'reveal');
}

/* ── R3: a caption that matches the real one is merged ── */
test('R3: a caption equal to the real one is accepted and merged; chips pay as on the real one and the writer is paid too', () => {
  const t = tableWhere((t) => {
    t.do({ type: 'caption', pid: t.pid(0), text: 'Nick fake.' });
    t.do({ type: 'caption', pid: t.pid(1), text: ' ' + t.g.cartoon.correct.toUpperCase().replace(/[.,!?’']/g, '') + ' ' });   // Sam writes the real one, loosely
    t.do({ type: 'caption', pid: t.pid(2), text: 'Dana fake.' });
    t.do({ type: 'caption', pid: t.pid(3), text: 'Lee fake.' });
  }, undefined, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  assert.equal(t.g.error, null);
  assert.equal(t.captions().length, 4);                             // three fakes + the real one, shown once
  const real = t.captions().find(c => c.authorId === 'real');
  assert.deepEqual(real.alsoBy, [sam]);
  assert.equal(t.view(sam).captions.find(c => c.key === real.key).mine, true);
  assert.equal(t.view(nick).captions.find(c => c.key === real.key).mine, false);
  assert.equal(t.view(nick).captions.find(c => c.key === real.key).alsoBy, null);   // not before the reveal
  t.next('read');
  t.do({ type: 'bet', pid: sam, chips: [real.key] }, { expectError: true });        // Sam cannot bet on "his" caption
  assert.equal(t.g.error, 'Not on your own caption.');
  throughBets(t, (p) => p.id === nick ? [fakeBy(t, 2)] : p.id === sam ? [fakeBy(t, 2)] : [real.key]);   // Dana and Lee find it
  assert.equal(t.g.phase, 'steal');
  stealThenFlip(t, ch => ch.placedBy === dana);                   // Nick steals Dana's chip off the real one
  t.revealAll();
  const rv = t.view(lee).captions.find(c => c.real);
  assert.equal(rv.alsoBy, sam);
  assert.equal(rv.revealed, true);
  assert.equal(score(t, 1), 4);        // Sam: writer +2 for Dana's chip and +2 for Lee's, on the real caption
  assert.equal(score(t, 2), 4);        // Dana: writer +2 x 2 (Nick's and Sam's chips on her fake); her chip on the real one was stolen (nothing back)
  assert.equal(score(t, 3), 2);        // Lee: blind on the real one
  assert.equal(score(t, 0), 2);        // Nick: the stolen chip on the real one; no revenge (Lee placed a chip there, and so did Dana)
  assert.ok(rv.points.some(p => p.pid === sam && p.why === 'writer' && p.pts === 4));
  assert.ok(!rv.points.some(p => p.why === 'revenge'));
});

test('R3: a caption equal to another player’s is refused with the one wording; the real one never outs itself', () => {
  const t = new Table({ n: 3, seed: 'r3b' });
  t.start();
  t.do({ type: 'caption', pid: t.pid(0), text: 'He’s new here.' });
  t.do({ type: 'caption', pid: t.pid(1), text: 'hes NEW here' }, { expectError: true });
  assert.equal(t.g.error, 'Someone already wrote that one. Try another.');
  t.do({ type: 'caption', pid: t.pid(1), text: t.g.cartoon.correct });
  assert.equal(t.g.error, null);
  t.do({ type: 'caption', pid: t.pid(2), text: t.g.cartoon.correct + '!' });   // a second match merges too
  assert.equal(t.g.phase, 'read');
  const real = t.captions().find(c => c.authorId === 'real');
  assert.deepEqual(real.alsoBy.slice().sort(), [t.pid(1), t.pid(2)].sort());
  assert.equal(t.captions().length, 2);
});

/* ── R4: revenge tests who placed the chip ── */
test('R4: revenge fires only when no chip placed by another player sits on the real one; a steal elsewhere keeps it', () => {
  const t = tableWhere(writeAll);
  const [nick, sam, dana] = t.pids;
  t.next('read');
  throughBets(t, (p) => p.id === nick ? [t.realKey()] : p.id === sam ? [fakeBy(t, 2)] : [fakeBy(t, 1)]);   // only the dealer finds it
  stealThenFlip(t, ch => ch.placedBy === sam);
  t.revealAll();
  const real = t.view(sam).captions.find(c => c.real);
  assert.ok(real.points.some(p => p.pid === nick && p.why === 'revenge' && p.pts === 4));
  assert.equal(score(t, 0), 2 + 4);
  assert.equal(t.g.message.text, 'Nobody found it. Nick takes four.');
  assert.ok(real.points.every(p => ['blind', 'blind_fd', 'late', 'writer', 'revenge'].includes(p.why)));
  // and a chip stolen off a fake pays its placer nothing (C1 cut the +1 "returned"); the writer is still paid for it
  const fake = t.view(sam).captions.find(c => c.authorId === dana);
  assert.ok(!fake.points.some(p => p.why === 'returned'));
  assert.ok(fake.points.some(p => p.pid === dana && p.why === 'writer'));
  assert.ok(fake.chips.some(ch => ch.placedBy === sam && ch.ownerId === nick && ch.stolen));
});

/* ── R5: two late chips ── */
test('R5: a player who sat out the blind bets may place both chips after the flip; both pay as late', () => {
  const t = tableWhere(writeAll);
  const [nick, sam, dana] = t.pids;
  t.next('read');
  t.do({ type: 'bet', pid: nick, chips: [fakeBy(t, 1)] });
  t.do({ type: 'bet', pid: sam, chips: [fakeBy(t, 0)] });
  t.tick(E.BETS_MS + 1); t.beat();
  if (t.g.phase === 'steal') { t.do({ type: 'steal', pid: nick, chipId: t.g.chips.find(c => c.ownerId !== nick).id }); t.next('stolen'); }
  t.next('flip'); t.beat();
  assert.equal(t.g.phase, 'late');
  assert.equal(t.view(dana).players.find(p => p.id === dana).chipsLeft, 2);
  t.do({ type: 'bet', pid: dana, chips: [t.realKey(), t.realKey()] });
  for (const p of [nick, sam]) if (E._.chipsLeft(t.g, p) && !t.g.lateDone[p]) t.do({ type: 'pass', pid: p });
  t.revealAll();
  const real = t.view(dana).captions.find(c => c.real);
  assert.deepEqual(real.points.filter(p => p.pid === dana), [{ pid: dana, pts: 2, why: 'late' }]);
});

/* ── R6: the length is on the raw text ── */
test('R6: 100 code points as typed; what polish adds does not count; 101 is refused', () => {
  const t = new Table({ n: 3, seed: 'r6' });
  t.start();
  const hundred = 'é'.repeat(100);
  t.do({ type: 'caption', pid: t.pid(0), text: hundred + '.', raw: hundred });
  t.do({ type: 'caption', pid: t.pid(1), text: 'x'.repeat(101) + '.', raw: 'x'.repeat(101) }, { expectError: true });
  assert.equal(t.g.error, 'Captions are 100 characters at most.');
  assert.equal(E.cpLength('👍'.repeat(100)), 100);
  assert.equal(E.cpLength('x'.repeat(100) + '.'), 101);
});

/* ── R7: Caption of the Night vote ── */
function endingWithTwoFramed(n = 4, seed = 'r7') {
  const t = new Table({ n, seed, settings: { length: 'once' } });
  playGame(t);
  t.next('ending:0', t.host);
  t.g.framedTonight = [
    { cartoonId: 113, image: 'card_113.jpg', caption: 'One.', authorId: t.pid(0), author: 'Nick', at: 1 },
    { cartoonId: 114, image: 'card_114.jpg', caption: 'Two.', authorId: t.pid(1), author: 'Sam', at: 2 },
  ];
  t.next('ending:1', t.host);
  assert.equal(t.g.step, 2);
  return t;
}
test('R7: the vote stays open until everyone has voted; counts hidden meanwhile; host’s Next refused; ties shared', () => {
  const t = endingWithTwoFramed();
  const [nick, sam, dana, lee] = t.pids;
  let v = t.view(nick).ending;
  assert.equal(v.voteOpen, true); assert.equal(v.voteEnds, t.g.phaseAt + E.VOTE_MS);
  t.do({ type: 'next', pid: t.host, from: 'ending:2' }, { expectError: true });
  assert.equal(t.g.error, 'The vote is still open.');
  t.do({ type: 'finale_vote', pid: nick, cartoonId: 114, caption: 'Two.' });
  t.do({ type: 'finale_vote', pid: sam, cartoonId: 113, caption: 'One.' });
  t.do({ type: 'finale_vote', pid: dana, cartoonId: 113, caption: 'One.' });
  v = t.view(nick).ending;
  assert.equal(v.voteOpen, true);
  assert.deepEqual(v.framed.map(f => f.votes), [0, 0]);          // hidden while open
  assert.equal(v.framed[1].myVote, true);
  t.do({ type: 'finale_vote', pid: lee, cartoonId: 114, caption: 'Two.' });   // the last voter closes it: 2–2
  v = t.view(nick).ending;
  assert.equal(v.voteOpen, false);
  assert.deepEqual(v.framed.map(f => f.votes), [2, 2]);
  t.do({ type: 'finale_vote', pid: lee, cartoonId: 113, caption: 'One.' }, { expectError: true });
  assert.equal(t.g.error, 'The vote is closed.');
  t.next('ending:2', t.host);
  assert.equal(t.g.step, 3);
  assert.deepEqual(t.view(nick).ending.nightWinners.map(w => w.caption), ['One.', 'Two.']);   // shared
  assert.equal(t.view(nick).ending.nightWinner.caption, 'One.');
});
test('R7: the vote closes after 45 s on its own (a tick, broadcast); a phone that is off is not waited on', () => {
  const t = endingWithTwoFramed(4, 'r7b');
  const [nick, sam, dana, lee] = t.pids;
  t.do({ type: 'disconnect', pid: lee });
  assert.deepEqual(E.nextDeadline(t.g, t.now), { at: t.g.phaseAt + E.VOTE_MS, action: { type: 'tick' } });
  t.do({ type: 'finale_vote', pid: nick, cartoonId: 114, caption: 'Two.' });
  t.do({ type: 'finale_vote', pid: sam, cartoonId: 113, caption: 'One.' });
  assert.equal(t.view(nick).ending.voteOpen, true);
  t.do({ type: 'finale_vote', pid: dana, cartoonId: 114, caption: 'Two.' });   // everyone who is on has voted
  assert.equal(t.view(nick).ending.voteOpen, false);
  const u = endingWithTwoFramed(4, 'r7c');
  u.do({ type: 'finale_vote', pid: u.pid(0), cartoonId: 114, caption: 'Two.' });
  const d = E.nextDeadline(u.g, u.now);
  assert.deepEqual(d, { at: u.g.phaseAt + E.VOTE_MS, action: { type: 'tick' } });
  u.now = d.at; E.apply(u.g, d.action, u.now);
  assert.equal(u.g.changed, true);                                  // the close is broadcast
  assert.equal(u.view(u.pid(0)).ending.voteOpen, false);
  u.next('ending:2', u.host);
  assert.deepEqual(u.g.ending.nightWinners.map(w => w.caption), ['Two.']);
  // one framed caption: no vote, Next works at once
  const w = new Table({ n: 3, seed: 'r7d', settings: { length: 'once' } });
  playGame(w);
  w.next('ending:0', w.host);
  w.g.framedTonight = [{ cartoonId: 113, image: 'card_113.jpg', caption: 'One.', authorId: w.pid(0), author: 'Nick', at: 1 }];
  w.next('ending:1', w.host);
  assert.equal(w.view(w.pid(0)).ending.voteOpen, false);
  w.next('ending:2', w.host);
  assert.equal(w.g.step, 3);
  assert.deepEqual(w.g.ending.nightWinners.map(x => x.caption), ['One.']);   // B31: the one framed caption is the Caption of the Night
});

/* ── R1: the Bravo window and the framing majority ── */
test('R1: the framing majority counts the other players in the round, not a late joiner sitting out', () => {
  const t = tableWhere(writeAll, undefined, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  t.next('read');
  const kim = t.join('Kim');                                        // arrives during the betting: sits out
  assert.equal(t.view(kim).players.find(p => p.id === kim).sittingOut, true);
  throughBets(t, (p) => [t.fakeKeyNotBy(p.id)]);
  stealThenFlip(t);
  const key = fakeBy(t, 1);
  while (t.g.captions[t.g.step].key !== key) t.next(`reveal:${t.g.step}`);
  t.do({ type: 'bravo', pid: kim, key, on: true });                 // Kim may applaud, but is not in the denominator
  t.do({ type: 'bravo', pid: nick, key, on: true });
  assert.equal(t.captions().find(c => c.key === key).framed, false);
  t.do({ type: 'bravo', pid: dana, key, on: true });                // 2 of the 3 other active players
  assert.equal(t.captions().find(c => c.key === key).framed, true);
  assert.equal(t.view(lee).captions.find(c => c.key === key).bravos, 3);
  assert.equal(t.view(lee).message.text, 'Framed. It hangs in the Gallery.');
});
test('R1: bravo counts are hidden before the reveal and real from it; the dealer-away screens still allow it', () => {
  const t = tableWhere(writeAll, undefined, { n: 4 });
  t.next('read');
  for (const c of t.view(t.pid(0)).captions) { assert.equal(c.bravos, 0); assert.equal(c.bravoMine, false); }
  throughBets(t, (p) => [t.fakeKeyNotBy(p.id)]);
  for (const c of t.view(t.pid(0)).captions) assert.equal(c.bravos, 0);
  stealThenFlip(t);
  const shown = t.captions()[t.g.step];
  const other = t.pids.find(p => p !== shown.authorId);
  t.do({ type: 'bravo', pid: other, key: shown.key, on: true });
  assert.equal(t.view(other).captions.find(c => c.key === shown.key).bravos, 1);
  assert.equal(t.view(other).captions.find(c => c.key === shown.key).bravoMine, true);
});

/* ── R8: verdict pools by finish ── */
test('R8: the winner draws from `won`, last place at a table of 4+ from `last`, provisional overrides, others by band', () => {
  const V = require('../public/verdicts.js');
  assert.ok(V.won.length >= 45 && V.last.length >= 45);
  const keysOf = (pool) => new Set(V[pool].map(Rating.lineKey));
  const snap = { a: { r: 1500, g: 10, name: 'A' }, b: { r: 1500, g: 10, name: 'B' }, c: { r: 1500, g: 10, name: 'C' }, d: { r: 1500, g: 1, name: 'D' } };
  const players = Object.keys(snap).map(id => ({ id, name: snap[id].name, seenLines: [] }));
  const scores = { a: 20, b: 10, c: 5, d: 1 };
  const finish = { a: 1, b: 2, c: 3, d: 4 };
  const r = Rating.settle(snap, scores, players, 'seed', null, 1, finish);
  assert.ok(keysOf('won').has(r.rows.a.line.key));
  assert.ok(keysOf('b3').has(r.rows.b.line.key) || keysOf('b4').has(r.rows.b.line.key) || keysOf('b2').has(r.rows.b.line.key));
  assert.ok(!keysOf('won').has(r.rows.b.line.key) && !keysOf('last').has(r.rows.b.line.key));
  assert.ok(keysOf('provisional').has(r.rows.d.line.key));          // last, but provisional comes first
  const r2 = Rating.settle(snap, { a: 20, b: 10, c: 5, d: 1 }, players, 'seed', null, 1, { a: 1, b: 2, c: 3, d: 4 });
  assert.ok(keysOf('provisional').has(r2.rows.d.line.key));
  const snap2 = { ...snap, d: { r: 1500, g: 10, name: 'D' } };
  const r3 = Rating.settle(snap2, scores, players, 'seed', null, 1, finish);
  assert.ok(keysOf('last').has(r3.rows.d.line.key));
  // three at the table: no `last`
  const r4 = Rating.settle({ a: snap.a, b: snap.b, c: snap.c }, { a: 20, b: 10, c: 5 }, players.slice(0, 3), 'seed', null, 1, { a: 1, b: 2, c: 3 });
  assert.ok(!keysOf('last').has(r4.rows.c.line.key));
  // ties for first share the `won` pool
  const r5 = Rating.settle(snap2, { a: 20, b: 20, c: 5, d: 1 }, players, 'seed', null, 1, { a: 1, b: 1, c: 3, d: 4 });
  assert.ok(keysOf('won').has(r5.rows.a.line.key) && keysOf('won').has(r5.rows.b.line.key));
  for (const k of ['won', 'last']) for (const line of V[k]) { assert.ok(line.length <= 90, line); assert.ok(!line.includes("'") && !line.includes('!'), line); }
});
test('R8: the ending carries finish (1-based, ties shared) and the standings in that order', () => {
  const t = new Table({ n: 4, seed: 'fin', settings: { length: 'once' } });
  playGame(t);
  t.g.players.forEach((p, i) => { p.score = [9, 9, 4, 4][i]; p.fooled = [2, 2, 1, 3][i]; });
  t.g.phase = 'scores'; t.g.ending = null;
  t.do({ type: 'next', pid: t.dealer, from: 'scores' });
  const v = t.view(t.pid(0));
  assert.deepEqual(v.ending.standings.map(s => s.finish), [1, 1, 3, 4]);
  assert.deepEqual(v.ending.standings.map(s => s.pid), [t.pid(0), t.pid(1), t.pid(3), t.pid(2)]);   // 4 points: Lee fooled 3 beats Dana's 1
  assert.equal(v.players.find(p => p.id === t.pid(2)).finish, 4);
  assert.deepEqual(v.ending.winnerIds.sort(), [t.pid(0), t.pid(1)].sort());
});

/* ── R10: who deals next, last round ── */
test('R10: nextDealerId and lastRound in the view', () => {
  const t = new Table({ n: 3, seed: 'r10', settings: { length: 'once' } });
  assert.equal(t.view(t.pid(0)).nextDealerId, null);
  t.start();
  assert.equal(t.view(t.pid(0)).nextDealerId, t.pid(1)); assert.equal(t.view(t.pid(0)).lastRound, false);
  playRound(t); t.next('scores');
  playRound(t);
  assert.equal(t.view(t.pid(0)).nextDealerId, t.pid(2)); assert.equal(t.view(t.pid(0)).lastRound, false);
  t.next('scores');
  playRound(t);
  assert.equal(t.view(t.pid(0)).lastRound, true); assert.equal(t.view(t.pid(0)).nextDealerId, null);
  t.next('scores');
  assert.equal(t.g.phase, 'ending');
  const u = new Table({ n: 3, seed: 'r10b', settings: { length: 'to20' } });
  u.start();
  assert.equal(u.view(u.pid(0)).lastRound, false);
  u.g.players[1].score = 20;
  assert.equal(u.view(u.pid(0)).lastRound, true); assert.equal(u.view(u.pid(0)).nextDealerId, null);
});

/* ── R12, R13: the message lines ── */
test('R13: the server lines fire at their moments, with COPY.md wording', () => {
  const t = new Table({ n: 4, seed: 'r13' });
  t.start();
  t.do({ type: 'skip', pid: t.pid(0), on: true });
  assert.equal(t.g.message.text, 'One more to skip.');
  t.do({ type: 'skip', pid: t.pid(0), on: true });                  // set again: still one vote, no new line needed
  assert.equal(t.g.skips.length, 1);
  t.do({ type: 'skip', pid: t.pid(0), on: false });
  assert.equal(t.g.skips.length, 0);
  t.writeAll();
  t.next('read');
  const kim = t.join('Kim Example');
  assert.equal(t.g.message.text, 'Kim has joined, level with last place.');
  t.do({ type: 'bet', pid: t.pid(0), chips: [fakeBy(t, 1)] });     // only the dealer bets: nothing to steal
  t.tick(E.BETS_MS + 1); t.beat();
  assert.equal(t.g.phase, 'flip');
  assert.equal(t.g.message.text, 'Nothing to take. The deal moves on.');
  t.do({ type: 'leave', pid: t.pid(3) });
  assert.equal(t.g.message.text, 'Lee has left the table.');
  // the dealer goes quiet
  t.do({ type: 'disconnect', pid: t.pid(0) });
  t.tick(E.DEALER_AWAY_MS + 1);
  assert.equal(t.g.message.text, 'Nick’s phone has gone quiet.');
  t.do({ type: 'move_on', pid: t.view(t.pid(1)).moverId });
  assert.equal(t.g.message.text, 'The table moved on without Nick.');
  // the face-down real one at the flip
  const u = tableWhere(writeAll, (t) => t.captions().find(c => c.faceDown).authorId === 'real');
  u.next('read');
  throughBets(u, (p) => [u.fakeKeyNotBy(p.id)]);
  if (u.g.phase === 'steal') { u.do({ type: 'steal', pid: u.dealer, chipId: u.g.chips.find(c => c.ownerId !== u.dealer).id }); u.next('stolen'); }
  const lineBefore = u.g.message && u.g.message.text;
  if (u.g.phase === 'flip') u.next('flip');
  assert.ok(u.g.flipped);
  assert.equal(u.g.message && u.g.message.text, lineBefore);          // B1: the flip is silent
  u.beat();
  if (u.g.phase === 'late') { for (const p of u.active()) if (E._.chipsLeft(u.g, p.id)) u.do({ type: 'pass', pid: p.id }); }
  assert.equal(u.g.phase, 'reveal');
  const realKey = u.realKey();
  while (!u.captions().find(c => c.key === realKey).revealed) {
    assert.equal(u.view(u.pid(0)).captions.find(c => c.key === realKey).wasFaceDown, false);
    u.next(`reveal:${u.g.step}`);
  }
  assert.equal(u.view(u.pid(0)).captions.find(c => c.key === realKey).wasFaceDown, true);   // B1: the reveal names the Closed Caption as real
  // the deck recycling line, once
  const all = Deck.CARDS.map(c => c.id);
  const w = new Table({ n: 3, seed: 'recycle' });
  for (const p of w.g.players) p.seen = all.slice();
  w.start();
  assert.equal(w.g.message.text, 'You’ve seen most of the deck. Some cartoons may return.');
  w.do({ type: 'skip', pid: w.pid(0), on: true }); w.do({ type: 'skip', pid: w.pid(1), on: true });
  assert.equal(w.g.message.text, 'The table skipped that one.');
  w.g.message = null; playRound(w); w.next('scores');
  assert.notEqual(w.g.message && w.g.message.text, 'You’ve seen most of the deck. Some cartoons may return.');
});

/* ── R14: the writing clock pauses when nobody is on ── */
test('R14: with every phone off the writing clock pauses instead of redealing; the first phone back gets a fresh clock', () => {
  const t = new Table({ n: 3, seed: 'r14', settings: { timer: 60 } });
  t.start();
  const card = t.g.cartoon.id;
  for (const p of t.pids) t.do({ type: 'disconnect', pid: p });
  t.tick(60001);
  assert.equal(t.g.phase, 'write');
  assert.equal(t.g.cartoon.id, card);                               // no redeal
  assert.equal(t.view(t.pid(0)).timerEnd, null);
  assert.equal(t.view(t.pid(0)).timerPaused, true);
  assert.notEqual((E.nextDeadline(t.g, t.now) || {}).action && E.nextDeadline(t.g, t.now).action.type, 'clock_end');   // no clock left to fire (only housekeeping ticks)
  t.tick(10 * 60000);
  assert.equal(t.g.cartoon.id, card);
  t.do({ type: 'connect', pid: t.pid(1) });
  assert.equal(t.view(t.pid(1)).timerPaused, false);
  assert.equal(t.view(t.pid(1)).timerEnd, t.now + 60000);
  t.do({ type: 'caption', pid: t.pid(1), text: 'Back.' });
  t.tick(E.AWAY_WAIT_WRITE_MS + 1);                                 // the others were off long ago: not waited on
  assert.equal(t.g.phase, 'read');
});

/* ── R15: display names ── */
test('R15: shared first names become "Sam B." / "Sam 2"; name stays raw; every line uses the display name', () => {
  const t = new Table({ n: 0, seed: 'r15' });
  const a = t.join('Sam Brown'), b = t.join('Sam'), c = t.join('sam'), d = t.join('Sam Baker'), e = t.join('Dana');
  const dn = (pid) => t.g.players.find(p => p.id === pid).displayName;
  assert.equal(dn(a), 'Sam B.'); assert.equal(dn(b), 'Sam'); assert.equal(dn(c), 'sam 2'); assert.equal(dn(d), 'Sam B. 2'); assert.equal(dn(e), 'Dana');
  assert.equal(t.g.players.find(p => p.id === a).name, 'Sam Brown');
  assert.equal(t.view(e).players.find(p => p.id === a).displayName, 'Sam B.');
  assert.equal(t.view(e).players.find(p => p.id === a).name, 'Sam Brown');
  t.do({ type: 'remove', by: t.host, pid: c });
  assert.equal(dn(b), 'Sam');
});
test('R15: the steal line, the framed author and the joined line use display names', () => {
  for (let s = 0; s < 400; s++) {
    const t = new Table({ n: 0, seed: 'r15b' + s });
    t.join('Sam Brown'); t.join('Sam'); t.join('Dana');
    t.start(); t.writeAll();
    if (t.captions().find(c => c.faceDown).authorId === 'real') continue;
    const [samB, sam, dana] = t.pids;
    t.next('read');
    throughBets(t, (p) => [t.fakeKeyNotBy(p.id)]);
    assert.equal(t.g.phase, 'steal');
    t.do({ type: 'steal', pid: samB, chipId: t.g.chips.find(c => c.placedBy === sam).id });
    assert.equal(t.g.message.text, 'Sam B. takes Sam’s chip.');
    t.next('stolen'); t.next('flip'); t.beat();
    if (t.g.phase === 'late') for (const p of t.active()) if (E._.chipsLeft(t.g, p.id)) t.do({ type: 'pass', pid: p.id });
    const key = fakeBy(t, 0);
    while (t.g.captions[t.g.step].key !== key) t.next(`reveal:${t.g.step}`);
    t.do({ type: 'bravo', pid: sam, key, on: true }); t.do({ type: 'bravo', pid: dana, key, on: true });
    assert.equal(t.g.framedTonight[0].author, 'Sam B.');
    t.revealAll();
    const kim = t.join('Sam Kim');
    assert.equal(t.g.players.find(p => p.id === kim).displayName, 'Sam K.');
    assert.equal(t.g.message.text, 'Sam K. has joined, level with last place.');
    return;
  }
  throw new Error('no seed');
});

/* ── engineering musts ── */
test('settings refuse prototype keys', () => {
  const t = new Table({ n: 3, seed: 'proto' });
  for (const bad of ['__proto__', 'constructor', 'hasOwnProperty', 'toString']) {
    t.do({ type: 'settings', pid: t.host, length: bad }, { expectError: true });
    assert.equal(t.g.settings.length, 'twice');
  }
  t.start();
  assert.equal(t.g.laps, 2);
});
test('text hygiene: bidi, zero-width, tags and joiners stripped; combining marks capped; code points counted', () => {
  assert.equal(E.cleanText('\u2066Nick\u2069\u200B\u2060\uFEFF\u061C\u180E', 20), 'Nick');
  assert.equal(E.cleanText('Ni' + '\u{E0041}\u{E0042}'.repeat(5) + 'ck', 20), 'Nick');          // the Tags block
  assert.equal(E.cleanText('a' + '\u0301'.repeat(19), 20), 'a\u0301'.normalize('NFC') + '\u0301\u0301');   // at most two marks in a row (after NFC)
  assert.equal(E.cleanText('\u0301\u0301hi', 20), 'hi');                                          // never a leading mark
  assert.equal(E.cleanText('👍'.repeat(25), 20), '👍'.repeat(20));                                 // 20 code points, no split surrogate
  assert.equal(E.cleanName('x'.repeat(19) + '😀'), 'x'.repeat(19) + '😀');
  assert.equal(E.cleanText('line one\nline two', 100, false), 'line one line two');
  assert.equal(norm('Ça va, Señor?'), 'ca va senor');
  assert.equal(norm('Привет'), 'привет');
  assert.notEqual(norm('Привет'), norm('Пока'));
});
test('stateTag: a connect that only brings seen ids is not a change', () => {
  const t = new Table({ n: 3, seed: 'tag' });
  t.start();
  t.do({ type: 'connect', pid: t.pid(1), seen: [113, 114] });
  assert.equal(t.g.changed, false);
  t.do({ type: 'connect', pid: t.pid(1), seen: [999999] });
  assert.ok(!t.g.players[1].seen.includes(999999));                 // unknown cards are not kept
});
