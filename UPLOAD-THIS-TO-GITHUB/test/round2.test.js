// test/round2.test.js — review round 2 (qa/RULINGS_R2.md): S3 voted, S5 Bravo / deck / First-to-20, S8 seat pruning, ENG 14 joiners.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Deck = require('../deck');
const { Table, playRound, playGame } = require('./sim');

// A table whose first round, once written, has the face-down slot on a fake (so every fake is revealed before the real one)
function tableFaceDownFake(opts = {}) {
  for (let s = 0; s < 400; s++) {
    const t = new Table({ ...opts, seed: 'r2find' + s });
    t.start(); t.writeAll();
    if (t.g.phase === 'read' && t.captions().find(c => c.faceDown).authorId !== 'real') return t;
  }
  throw new Error('no seed');
}
function toReveal(t) {
  t.next('read');
  for (const p of t.active()) t.do({ type: 'bet', pid: p.id, chips: [t.fakeKeyNotBy(p.id)] });
  t.beat();
  if (t.g.phase === 'steal') { t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id }); t.next('stolen'); }
  t.next('flip'); t.beat();
  if (t.g.phase === 'late') for (const p of t.active()) if (E._.chipsLeft(t.g, p.id)) t.do({ type: 'pass', pid: p.id });
  assert.equal(t.g.phase, 'reveal');
}

/* ── S5: Bravo on the Scores screen is accepted and can frame ── */
test('S5: a Bravo on the Scores screen is accepted and frames the caption (majority of the other players)', () => {
  const t = tableFaceDownFake({ n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  const samKey = t.keyOf(c => c.authorId === sam);
  toReveal(t);
  t.revealAll();
  assert.equal(t.g.phase, 'scores');
  t.do({ type: 'bravo', pid: nick, key: samKey, on: true });
  assert.equal(t.view(nick).captions.find(c => c.key === samKey).bravos, 1);
  assert.equal(t.captions().find(c => c.key === samKey).framed, false);           // 1 of 3 others
  t.do({ type: 'bravo', pid: dana, key: samKey, on: true });                       // 2 of 3: framed, on the scores screen
  assert.equal(t.captions().find(c => c.key === samKey).framed, true);
  assert.equal(t.g.message.text, 'Framed. It hangs in the Gallery.');
  assert.equal(t.g.framedTonight.length, 1);
  assert.equal(t.g.framedTonight[0].authorId, sam);
  t.do({ type: 'bravo', pid: lee, key: samKey, on: true });                        // a third Bravo still counts, frames once
  assert.equal(t.g.framedTonight.length, 1);
  assert.equal(t.view(lee).captions.find(c => c.key === samKey).bravos, 3);
});

/* ── S5: Bravo after Next round is refused ── */
test('S5: a Bravo after Next round is refused with "Nothing to applaud yet." and changes nothing', () => {
  const t = tableFaceDownFake({ n: 4 });
  const [nick, sam] = t.pids;
  const samKey = t.keyOf(c => c.authorId === sam);
  toReveal(t); t.revealAll();
  t.next('scores');
  assert.equal(t.g.phase, 'write');
  assert.equal(t.try({ type: 'bravo', pid: nick, key: samKey, on: true }), 'Nothing to applaud yet.');
  assert.equal(t.g.framedTonight.length, 0);
  // the old key no longer names a caption: still the same refusal, never "Not a caption." leaking the phase order
  assert.equal(t.try({ type: 'bravo', pid: nick, key: 'k999', on: true }), 'Nothing to applaud yet.');
});

/* ── S5: Bravo on an unrevealed caption during the reveal is refused ── */
test('S5: during the reveal a Bravo on a caption not yet shown is refused; the same caption is accepted once shown', () => {
  const t = tableFaceDownFake({ n: 4 });
  const [nick] = t.pids;
  toReveal(t);
  const order = t.g.revealOrder;
  assert.ok(order.length >= 3);
  const second = order[1];
  assert.equal(t.g.step, t.captions().indexOf(t.captions().find(c => c.key === order[0])));
  const who = t.pids.find(p => t.captions().find(c => c.key === second).authorId !== p);   // not its writer
  assert.equal(t.try({ type: 'bravo', pid: who, key: second, on: true }), 'Nothing to applaud yet.');
  assert.equal(t.captions().find(c => c.key === second).bravos.length, 0);
  assert.equal(t.view(who).captions.find(c => c.key === second).bravos, 0);
  t.next(`reveal:${t.g.step}`);
  assert.ok(t.captions().find(c => c.key === second).revealed);
  t.do({ type: 'bravo', pid: who, key: second, on: true });
  assert.equal(t.captions().find(c => c.key === second).bravos.length, 1);
  // the real caption, even once shown, never takes a Bravo
  t.revealAll();
  assert.equal(t.try({ type: 'bravo', pid: nick, key: t.realKey(), on: true }), 'Nothing to applaud yet.');
});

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
  playGame(t);
  assert.ok(t.view(t.pid(0)).players.every(p => p.voted === null));
  t.next('ending:0', t.host);
  t.g.framedTonight = [
    { cartoonId: 113, image: 'card_113.jpg', caption: 'One.', authorId: t.pid(0), author: 'Nick', at: 1 },
    { cartoonId: 114, image: 'card_114.jpg', caption: 'Two.', authorId: t.pid(1), author: 'Sam', at: 2 },
  ];
  t.next('ending:1', t.host);
  assert.equal(t.g.step, 2);
  let v = t.view(t.pid(2));
  assert.ok(v.ending.voteOpen);
  assert.deepEqual(v.players.map(p => p.voted), [false, false, false]);
  t.do({ type: 'finale_vote', pid: t.pid(0), cartoonId: 114, caption: 'Two.' });
  v = t.view(t.pid(2));
  assert.deepEqual(v.players.map(p => p.voted), [true, false, false]);
  assert.ok(v.ending.framed.every(f => f.votes === 0));                            // who, never for what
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

test('S8: a gone 15-minute phone is pruned at the deal too; a mid-game leaver who returns gets a fresh seat at the lowest score', () => {
  const t = new Table({ n: 4, seed: 'prune2' });
  const [nick, sam, dana] = t.pids;
  t.start();
  t.do({ type: 'disconnect', pid: dana });
  t.tick(E.GONE_MS + 1);
  assert.equal(t.g.players.find(p => p.id === dana).gone, true);
  playRound(t);
  t.next('scores');
  assert.ok(!t.g.players.some(p => p.id === dana));
  // Dana comes back by name: a new seat, sitting out this round, at the lowest score
  const low = Math.min(...t.g.players.map(p => p.score));
  t.do({ type: 'join', pid: 'p_dana2', name: 'Dana' });
  const d2 = t.g.players.find(p => p.id === 'p_dana2');
  assert.equal(d2.score, low);
  assert.equal(t.view(nick).players.find(p => p.id === 'p_dana2').sittingOut, true);
  assert.equal(t.g.message.text, 'Dana has joined, level with last place.');
  assert.ok([nick, sam].every(id => t.g.players.some(p => p.id === id)));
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
