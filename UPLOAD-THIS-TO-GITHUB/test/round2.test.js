// test/round2.test.js — review round 2 (qa/RULINGS_R2.md): S3 voted, S5 deck / First-to-20, S8 seat pruning, ENG 14 joiners.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Deck = require('../deck');
const { Table, playRound, playGame, oneTwo } = require('./sim');

/* ── S5: deck tag adjacency and level drift ── */
test('S5: the deck never deals two cartoons sharing a tag in a row, deals the richest drawings first, and drifts easy → medium → hard across a game', () => {
  for (const [n, length, deck] of [[8, 'twice', 'standard'], [3, 'twice', 'family'], [8, 'once', 'everything']]) {
    const t = new Table({ n, seed: `deck-${n}-${length}-${deck}`, settings: { length, deck } });
    const rounds = playGame(t);
    const cards = t.g.usedCardIds.map(id => Deck.byId(id));
    assert.equal(cards.length, rounds);
    // richness first: a whole game fits inside the detail-3 cards, so nothing sparser is ever dealt
    for (const c of cards) assert.equal(c.detail, 3, `${deck}/${n}: ${c.id} is detail ${c.detail}`);
    assert.ok(cards.every(c => !c.broken && c.detail >= Deck.MIN_DETAIL));
    for (let i = 1; i < cards.length; i++) {
      const shared = cards[i].tags.filter(tag => cards[i - 1].tags.includes(tag));
      assert.deepEqual(shared, [], `round ${i + 1}: ${cards[i].id} shares ${shared} with ${cards[i - 1].id}`);
    }
    const idx = (c) => Deck.LEVELS.indexOf(c.level);
    const third = Math.floor(cards.length / 3);
    const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const first = cards.slice(0, third), last = cards.slice(-third);
    assert.ok(mean(first.map(idx)) < mean(last.map(idx)), `${deck}/${n}: first third ${first.map(c => c.level)} vs last third ${last.map(c => c.level)}`);
    assert.equal(cards[0].level, 'easy');
    assert.equal(cards[cards.length - 1].level, 'hard');
    // the wanted level is what pick() honored at every deal: the nearest available level to the wanted one
    const planned = rounds;
    cards.forEach((c, i) => {
      const want = Deck.wantedLevel(planned > 1 ? i / (planned - 1) : 0);
      if (i === 0 || i === cards.length - 1) assert.equal(c.level, want);
    });
  }
  // the adjacency rule yields only when nothing else is left: a tiny pool of one tag still deals
  const g = E.createGame({ code: 'TAGS', seed: 'tags' });
  const sameTag = Deck.allowed('everything').filter(c => c.tags.includes('dog')).slice(0, 2);
  g.usedCardIds = Deck.CARDS.filter(c => !sameTag.includes(c)).map(c => c.id);
  g.settings.deck = 'everything';
  g.cartoon = sameTag[0]; g.usedCardIds.push(sameTag[0].id);
  const next = Deck.pick(g, () => 0.5);
  assert.equal(next, sameTag[1]);
});

/* ── S5: First to 20 ends in the round someone crosses 20 ── */
test('S5: First to 20 ends at the first round that ends with someone at 20 or more, never earlier or later', () => {
  for (const [n, seed] of [[3, 'to20a'], [4, 'to20b'], [8, 'to20c']]) {
    const t = new Table({ n, seed, settings: { length: 'to20' } });
    t.start();
    const maxAfter = [];
    for (let guard = 0; guard < 200 && t.g.phase !== 'ending'; guard++) {
      playRound(t);
      assert.equal(t.g.phase, 'scores');
      const top = Math.max(...t.g.players.map(p => p.score));
      maxAfter.push(top);
      assert.equal(t.view(t.pid(0)).lastRound, top >= 20, `round ${t.g.round}: lastRound must say so iff someone has 20`);
      t.next('scores');
      if (top >= 20) assert.equal(t.g.phase, 'ending', `round ${t.g.round}: someone reached ${top}, the game must end`);
      else assert.equal(t.g.phase, 'write', `round ${t.g.round}: top is ${top}, the game must go on`);
    }
    assert.equal(t.g.phase, 'ending');
    const crossed = maxAfter.findIndex(m => m >= 20);
    assert.equal(crossed, maxAfter.length - 1, `ended after round ${maxAfter.length} but 20 was first reached after round ${crossed + 1}`);
    assert.ok(maxAfter.slice(0, -1).every(m => m < 20));
  }
});

/* ── S3: voted ── */
test('S3: players[].voted names who has voted while the vote is open; null otherwise; never says for what', () => {
  const t = new Table({ n: 3, seed: 'voted', settings: { length: 'once' } });
  playGame(t, { beats: oneTwo(t) });
  assert.ok(t.view(t.pid(0)).players.every(p => p.voted === null));
  t.next('ending:0', t.host);
  t.next('ending:1', t.host);
  assert.equal(t.g.step, 2);
  let v = t.view(t.pid(2));
  assert.ok(v.ending.voteOpen);
  assert.deepEqual(v.players.map(p => p.voted), [false, false, false]);
  t.do({ type: 'finale_vote', pid: t.pid(0), cartoonId: 114, caption: 'Two.' });
  v = t.view(t.pid(2));
  assert.deepEqual(v.players.map(p => p.voted), [true, false, false]);
  assert.equal(v.ending.framed, null);                                             // who, never for what
  assert.ok(v.ending.finalists.every(f => !f.myVote && !('votes' in f)));
  assert.ok(!JSON.stringify(v.players).includes('114'));
  t.do({ type: 'finale_vote', pid: t.pid(1), cartoonId: 113, caption: 'One.' });
  t.do({ type: 'finale_vote', pid: t.pid(2), cartoonId: 114, caption: 'Two.' });
  v = t.view(t.pid(2));
  assert.equal(v.ending.voteOpen, false);                                         // everyone in: closed
  assert.ok(v.players.every(p => p.voted === null));                               // closed: null again
  // a mid-game view has no voted either
  const u = new Table({ n: 3, seed: 'voted2' }); u.start();
  assert.ok(u.view(u.pid(0)).players.every(p => p.voted === null));
});

/* ── S8: gone seats pruned at the round boundary; 16-seat cap ── */
test('S8: a seat that left mid-game is dropped at the next deal; the deal still passes to the right player', () => {
  const t = new Table({ n: 4, seed: 'prune' });
  const [nick, sam, dana, lee] = t.pids;
  t.start();
  playRound(t);
  t.do({ type: 'leave', pid: sam });                                               // Sam leaves at the scores
  assert.equal(t.g.players.length, 4);
  assert.equal(t.view(nick).players.find(p => p.id === sam).gone, true);           // still shown until the boundary
  t.next('scores');
  assert.equal(t.g.phase, 'write');
  assert.deepEqual(t.g.players.map(p => p.id), [nick, dana, lee]);                 // pruned
  assert.equal(t.dealer, dana);                                                    // the deal skipped Sam
  assert.equal(t.g.dealerSeat, 1);                                                 // and the seat index follows the array
  assert.equal(t.try({ type: 'connect', pid: sam }), 'Not at this table.');        // the old seat is gone for good
  playRound(t);
  t.next('scores');
  assert.equal(t.dealer, lee);
  playRound(t);
  t.next('scores');
  assert.equal(t.dealer, nick);                                                    // the lap wraps on the pruned array
  assert.equal(t.g.lap, 2);
});

test('S8: a phone off 15 minutes keeps its seat, unseated, and its player comes back with their score; from another phone it is a fresh seat at the lowest', () => {
  const t = new Table({ n: 4, seed: 'prune2' });
  const [nick, sam, dana] = t.pids;
  t.start();
  t.do({ type: 'disconnect', pid: dana });
  t.tick(E.GONE_MS + 1);
  assert.equal(t.g.players.find(p => p.id === dana).gone, true);
  playRound(t);
  t.next('scores');
  assert.ok(t.g.players.find(p => p.id === dana).gone); t.g.players.find(p => p.id === dana).score = 40;
  // Dana comes back by name: a new seat, sitting out this round, at the lowest score
  const low = Math.min(...t.g.players.filter(p => !p.gone).map(p => p.score));
  t.do({ type: 'join', pid: 'p_dana_b', name: 'Dana' });
  const d2 = t.g.players.find(p => p.id === 'p_dana_b');
  assert.equal(d2.score, low);
  assert.equal(t.view(nick).players.find(p => p.id === 'p_dana_b').sittingOut, true);
  assert.equal(t.g.message.text, 'Dana joined in last place.');
  assert.ok([nick, sam].every(id => t.g.players.some(p => p.id === id)));
  assert.equal(d2.displayName, 'Dana');                                            // the empty seat does not make her "Dana 2"
  t.do({ type: 'leave', pid: 'p_dana_b' });
  playRound(t); t.next('scores');
  t.do({ type: 'connect', pid: dana });
  const back = t.view(nick).players.find(p => p.id === dana);
  assert.deepEqual([back.gone, back.score, back.sittingOut, back.displayName], [false, 40, false, 'Dana']);
  assert.ok(t.g.players.find(p => p.id === dana).deals >= t.g.lap - 1);
});

test('S8: join/leave churn mid-round is capped at 16 rows (8 seated + 8 departed) and the array shrinks at the deal', () => {
  const t = new Table({ n: 3, seed: 'churn' });
  t.start();
  let i = 0;
  const churn = () => { const pid = 'p_churn' + (i++); t.do({ type: 'join', pid, name: 'Guest' }); t.do({ type: 'leave', pid }); };
  for (let k = 0; k < 13; k++) churn();
  assert.equal(t.g.players.length, 16);
  assert.equal(t.g.players.filter(p => p.gone).length, 13);
  assert.equal(t.try({ type: 'join', pid: 'p_more', name: 'More' }), 'That table is full.');
  assert.equal(t.g.players.length, 16);
  assert.equal(E.MAX_SEATS, 16);
  // the view and the copy carry 16 rows at most, and only until the deal
  assert.equal(t.view(t.pid(0)).players.length, 16);
  playRound(t);
  t.next('scores');
  assert.equal(t.g.players.length, 3);
  assert.deepEqual(t.g.players.map(p => p.id), t.pids.slice(0, 3));
  churn();                                                                         // room again
  assert.equal(t.g.players.length, 4);
});

/* ── ENG 14: a ZWJ between two pictographs survives; every other format character goes ── */
test('ENG 14: emoji sequences keep their joiner; a joiner anywhere else is stripped', () => {
  assert.equal(E.cleanText('👨‍👩‍👧', 20), '👨‍👩‍👧');
  assert.equal(E.cleanText('🏳️‍🌈', 20), '🏳️‍🌈');
  assert.equal(E.cleanText('a\u200Db', 20), 'ab');
  assert.equal(E.cleanText('\u200D👍\u200D', 20), '👍');
  assert.equal(E.cleanText('👍\u200D\u200Dx', 20), '👍x');
  assert.equal(E.cleanText('\u2066Nick\u2069\u200B\u2060\uFEFF\u061C\u180E', 20), 'Nick');
  assert.equal(E.cpLength(E.cleanText('👨‍👩‍👧', 20)), 5);                       // counted as typed: five code points
});
