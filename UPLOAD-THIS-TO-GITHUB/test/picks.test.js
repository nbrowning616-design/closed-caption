// test/picks.test.js — owner, Dec 29: chips already on a caption count when the betting time runs out, and there is a framing vote
// every night ("count picked chips", "always hold the framing vote").
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const { Table, playRound, playGame, beatBy } = require('./sim');

const toBets = (opts) => { const t = new Table({ n: 3, ...opts }); t.start(); t.writeAll(); t.next('read'); assert.equal(t.g.phase, 'bets'); return t; };
const at = (t) => `${t.g.round}:${t.g.phase}`;
const pick = (t, i, chips, step = at(t)) => t.do({ type: 'pick', pid: t.pid(i), chips, at: step });
const mine = (t, i) => t.g.chips.filter(c => c.placedBy === t.pid(i)).map(c => c.key);

test('picks: what is on the captions when the clock ends is the bet; no picks is no bet', () => {
  const t = toBets({ seed: 'pick1' }), k = t.realKey(), f = t.fakeKeyNotBy(t.pid(1));
  pick(t, 0, [k, k]); pick(t, 1, [k, f]);
  assert.equal(t.g.chips.length, 0, 'not down until the time is up');
  t.tick(E.BETS_MAX_MS);
  assert.deepEqual([mine(t, 0), mine(t, 1), mine(t, 2)], [[k, k], [k, f], []]);
  assert.ok(t.g.chips.every(c => c.blind && !c.stolen));
  assert.deepEqual(t.g.picks, {});
});

test('picks: the last word counts: changed, taken back, or replaced by the button', () => {
  const t = toBets({ seed: 'pick2' }), k = t.realKey(), f = t.fakeKeyNotBy(t.pid(0));
  pick(t, 0, [k]); pick(t, 0, [f]);                      // moved
  pick(t, 1, [k, k]); pick(t, 1, []);                    // taken back
  pick(t, 2, [k, k]); t.do({ type: 'bet', pid: t.pid(2), chips: [k] });   // the button says one
  pick(t, 2, [k, k]);                                    // a late pick after the button is nothing
  t.tick(E.BETS_MAX_MS);
  assert.deepEqual([mine(t, 0), mine(t, 1), mine(t, 2)], [[f], [], [k]]);
});

test('picks: a pick is ignored, never an error, for another step, a caption of your own, no such caption, a third chip or from outside the game', () => {
  const t = toBets({ seed: 'pick3' }), k = t.realKey(), own = t.keyOf(c => c.authorId === t.pid(0));
  pick(t, 0, [k], `${t.g.round}:late`); pick(t, 0, [k], '9:bets'); pick(t, 0, [k], null);
  assert.deepEqual(t.g.picks, {});
  pick(t, 0, [own, 'zz', k, k, k]);
  assert.deepEqual(t.g.picks[t.pid(0)], [k, k]);
  pick(t, 0, 'nonsense'); assert.deepEqual(t.g.picks[t.pid(0)], []);
  t.do({ type: 'join', pid: 'p_new', name: 'New' }); t.do({ type: 'pick', pid: 'p_new', chips: [k], at: at(t) });
  assert.equal(t.g.picks.p_new, undefined);
  t.tick(E.BETS_MAX_MS); assert.deepEqual(t.g.chips, []);
});

test('picks: no other phone is told, by the view or by the copy’s tag', () => {
  const t = toBets({ seed: 'pick4' }), k = t.realKey(), before = [1, 2].map(i => JSON.stringify(t.view(t.pid(i))));
  pick(t, 0, [k, k]);
  assert.deepEqual([1, 2].map(i => JSON.stringify(t.view(t.pid(i)))), before);
  assert.deepEqual(t.view(t.pid(0)).myBet, { placed: false, chips: [], picks: [k, k] });
});

test('picks: the last chips count the same way, no more than you have; a chip nobody placed sits the round out', () => {
  const t = toBets({ seed: 'pick5', n: 4 }), k = t.realKey();
  const other = t.pids.map(p => t.fakeKeyNotBy(p));
  t.pids.forEach((p, i) => t.do({ type: 'bet', pid: p, chips: [other[i]] }));
  t.beat();
  const dealer = t.dealer; t.do({ type: 'steal', pid: dealer, chipId: t.g.chips.find(c => c.ownerId !== dealer).id });
  t.next('stolen'); t.next('flipped');
  assert.equal(t.g.phase, 'late');
  pick(t, 0, [k, k]); assert.deepEqual(t.g.picks[t.pid(0)], [k], 'one chip left, one pick');
  pick(t, 1, [k]); pick(t, 1, []);
  const shown = JSON.stringify(t.view(t.pid(2))); pick(t, 0, [k]); assert.equal(JSON.stringify(t.view(t.pid(2))), shown);
  t.tick(E.LATE_MS + 1);
  assert.equal(t.g.phase, 'closed');
  assert.deepEqual(t.g.chips.filter(c => !c.blind).map(c => [c.ownerId, c.key]), [[t.pid(0), k]]);
});

test('picks: they never outlive their step, and a pick alone never ends the betting early', () => {
  const t = toBets({ seed: 'pick6' }), k = t.realKey();
  [0, 1, 2].forEach(i => pick(t, i, [t.captions().find(c => c.authorId !== t.pid(i)).key]));
  t.tick(1000); assert.equal(t.g.phase, 'bets');
  t.pids.forEach((p, i) => t.do({ type: 'bet', pid: p, chips: [i ? t.fakeKeyNotBy(p) : k] }));
  assert.equal(t.g.phase, 'drop'); assert.deepEqual(t.g.picks, {});
  assert.equal(t.g.chips.length, 3);
});

test('picks: Bet pressed a moment late: nobody is told off once their chips counted, and it never acts on the next step', () => {
  const t = toBets({ seed: 'pick8' }), k = t.realKey(), step = at(t);
  pick(t, 0, [k]);
  t.tick(E.BETS_MAX_MS); assert.notEqual(t.g.phase, 'bets');
  assert.equal(t.try({ type: 'bet', pid: t.pid(0), chips: [k], at: step }), null);
  assert.equal(t.try({ type: 'bet', pid: t.pid(1), chips: [k], at: step }), 'The betting is closed.', 'nothing was counted for them, so they hear it');
  while (t.g.phase !== 'late') { if (t.g.phase === 'drop') t.beat(); else if (t.g.phase === 'steal') t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id }); else t.next(t.g.phase === 'flip' && t.g.flipped ? 'flipped' : t.g.phase); }
  assert.equal(t.try({ type: 'bet', pid: t.pid(0), chips: [k], at: step }), null, 'a Bet that was on its way when the line dropped');
  assert.deepEqual(mine(t, 0), [k], 'does not spend the chip that was kept');
});

test('lobby: the last game’s framed caption goes to the phones that were at the table for it; a newcomer hears only whose it was', () => {
  const t = new Table({ settings: { length: 'once' }, seed: 'own' }); playGame(t);
  t.do({ type: 'play_again', pid: t.host });
  t.g.lastGame = { winnerNames: ['Nick'], nightWinner: { author: 'Sam', caption: 'Ours.', cartoonId: 900, image: 'card_900.jpg', table: ['Nick'], at: 1 } };
  t.do({ type: 'join', pid: 'p_new', name: 'Zed' });
  assert.equal(t.view(t.pid(0)).lastGame.nightWinner.caption, 'Ours.');
  assert.deepEqual(t.view('p_new').lastGame.nightWinner, { author: 'Sam' });
});

test('last chips: there is no Pass; the betting closes when everyone with a chip has bet, or when the time is up', () => {
  const t = toBets({ seed: 'nopass', n: 4 }), k = t.realKey();
  t.do({ type: 'bet', pid: t.pid(0), chips: [k] }); t.pids.slice(1).forEach(p => t.do({ type: 'bet', pid: p, chips: [k, k] }));
  t.beat(); if (t.g.phase === 'steal') t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id });
  t.next('stolen'); t.next('flipped');
  assert.equal(t.g.phase, 'late');
  t.try({ type: 'pass', pid: t.pid(0) }); assert.equal(t.g.phase, 'late'); assert.deepEqual(t.g.lateDone, {});
  t.timeUp(); assert.equal(t.g.phase, 'closed');
  assert.equal(t.g.chips.filter(c => !c.blind).length, 0, 'the chip stays unplaced: nothing is bet for anyone');
});

test('upgrade: a table saved before picks and other fakes comes back with none, and plays on', () => {
  const t = toBets({ seed: 'pick7' }); delete t.g.picks; delete t.g.otherFakes;
  const g = E.upgrade(JSON.parse(JSON.stringify(t.g)), t.now);
  assert.deepEqual([g.picks, g.otherFakes], [{}, []]);
});

/* ── the vote every night ── */
const ended = (beats, others) => { const t = new Table({ n: 4, seed: 'fill', settings: { length: 'once' } }); t.start(); let last; do { playRound(t); last = t.view(t.dealer).lastRound; if (last) { t.g.beatTonight = beats(t); t.g.otherFakes = others(t); } t.next('scores'); } while (t.g.phase !== 'ending'); return t; };
test('finalists: places left over go to the fakes with the most votes that did not beat the real one', () => {
  const o = (t) => [beatBy(t, 0, 920, 'Few.', { fooled: 1, margin: -2 }), beatBy(t, 1, 921, 'Most.', { fooled: 3, margin: -1 }), beatBy(t, 2, 922, 'Level.', { fooled: 2, margin: 0 }), beatBy(t, 3, 923, 'Behind.', { fooled: 2, margin: -1 })];
  const names = (t) => t.view(t.pid(0)).ending.finalists.map(f => f.caption);
  assert.deepEqual(names(ended(() => [], o)), ['Most.', 'Level.', 'Behind.']);
  assert.deepEqual(names(ended((t) => [beatBy(t, 0, 910, 'Beat.')], o)), ['Beat.', 'Most.', 'Level.'], 'one that beat the real one comes first, however few its votes');
  assert.equal(ended((t) => [beatBy(t, 0, 910, 'Beat.')], o).view('p_nick0').ending.beatCount, 1);
});
test('finalists: a real round files each fake once: beat the real one, voted for, or neither', () => {
  const t = new Table({ n: 4, seed: 'file' }); t.start();
  playRound(t, { betFor: (p) => [t.realKey()] });
  assert.deepEqual([t.g.beatTonight.length, t.g.otherFakes.length], [0, 0], 'a fake nobody picked never comes back');
  t.next('scores');
  const target = () => t.keyOf(c => c.authorId === t.pid(0));
  playRound(t, { betFor: (p) => [p.id === t.pid(1) ? target() : t.realKey()] });
  assert.deepEqual([t.g.beatTonight.length, t.g.otherFakes.map(f => [f.authorId, f.fooled])], [0, [[t.pid(0), 1]]]);
});
