// test/framing.test.js — one framed caption a night (owner, Dec 29): the top three fakes that beat the real caption, the vote, the
// one that is framed; the rating that carries through Play again; and `upgrade`, which brings an older copy into all of it.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const { Table, playRound, playGame, playOut, beatBy, atVote, oneTwo } = require('./sim');
const Old = require('./old_copies');

const ending = (t, pid = t.pid(0)) => t.view(pid).ending;
const vote = (t, i, k, opts) => { const f = t.g.ending.finalists[k]; return t.do({ type: 'finale_vote', pid: t.pid(i), cartoonId: f.cartoonId, caption: f.caption }, opts); };
const FINALIST = ['author', 'authorId', 'caption', 'cartoonId', 'image', 'myVote'];
const FRAMED = ['at', 'author', 'authorId', 'caption', 'cartoonId', 'cast', 'image', 'table', 'tied', 'votes'];

/* ── who comes back ── */
test('finalists: the top three by margin, then votes, then chips, then the later round; beatCount says how many there were', () => {
  const rows = [   // [margin, fooled, chips, round]
    [1, 1, 1, 1], [2, 2, 2, 2], [2, 3, 3, 3], [1, 1, 2, 4], [2, 3, 4, 5], [2, 2, 2, 6],
  ];
  const beats = (t, idx) => idx.map(i => { const [margin, fooled, chips, round] = rows[i]; return beatBy(t, i % 3, 900 + i, `Fake ${i}.`, { margin, fooled, chips, round }); });
  const top = (idx) => { const t = new Table({ n: 4, seed: 'rank', settings: { length: 'once' } }); playGame(t, { beats: beats(t, idx) }); const e = ending(t); assert.equal(e.beatCount, idx.length); assert.equal(e.framed, null); return e.finalists.map(f => f.cartoonId - 900); };
  assert.deepEqual(top([0, 1, 2, 3, 4, 5]), [4, 2, 5]);   // chips part 4 from 2; the later round parts 5 from 1
  assert.deepEqual(top([5, 4, 3, 2, 1, 0]), [4, 2, 5], 'the order they came in does not matter');
  assert.deepEqual(top([0, 3]), [3, 0]);                 // one vote each, two chips against one
  assert.equal(E.FINALISTS, 3);
});

test('finalists: found by play; the ending shows them without counts, and nothing framed before the vote is over', () => {
  const t = new Table({ n: 4, seed: 'played', settings: { length: 'once' } });
  t.start();
  const fallFor = (i, k) => ({ betFor: (p) => { const n = t.pids.indexOf(p.id); return [n !== i && [0, 1, 2, 3].filter(x => x !== i).indexOf(n) < k ? t.keyOf(c => c.authorId === t.pid(i)) : t.realKey()]; } });
  for (const [i, k] of [[1, 3], [2, 3], [1, 1], [3, 3]]) { playRound(t, fallFor(i, k)); t.next('scores'); }   // k people fall for seat i's, the others find the real one
  assert.equal(t.g.phase, 'ending');
  assert.deepEqual(t.g.beatTonight.map(f => [f.author, f.fooled, f.margin]), [['Sam', 3, 2], ['Dana', 3, 2], ['Lee', 3, 2]]);   // one against three beats nothing
  assert.deepEqual(ending(t).standings.map(s => [t.pids.indexOf(s.pid), s.beat]).sort(), [[0, 0], [1, 1], [2, 1], [3, 1]]);
  for (const from of ['ending:0', 'ending:1']) {
    for (const v of t.views()) {
      const e = v.ending;
      assert.equal(e.framed, null); assert.equal(e.voteOpen, false);
      assert.deepEqual(e.finalists.map(f => f.author), ['Lee', 'Dana', 'Sam']);   // level on votes and chips: the later round first
      for (const f of e.finalists) assert.deepEqual(Object.keys(f).sort(), FINALIST);
      for (const gone of ['nightWinner', 'nightWinners', 'ballot']) assert.ok(!(gone in e));
    }
    assert.equal(t.try({ type: 'finale_vote', pid: t.pid(0), cartoonId: t.g.ending.finalists[0].cartoonId, caption: t.g.ending.finalists[0].caption }), 'No vote open.');
    t.next(from, t.host);
  }
  assert.equal(ending(t).voteOpen, true);
});

/* ── the vote ── */
test('vote: the most votes is framed, whatever its rank; the view carries it whole, and only once it is decided', () => {
  const t = atVote({ n: 5, seed: 'most' }, (t) => [beatBy(t, 0, 901, 'One.', { margin: 3 }), beatBy(t, 1, 902, 'Two.', { margin: 2 }), beatBy(t, 2, 903, 'Three.', { at: 77 })]);
  assert.equal(t.try({ type: 'finale_vote', pid: t.pid(0), cartoonId: 901, caption: 'One.' }), 'Not your own.');
  assert.equal(t.try({ type: 'finale_vote', pid: t.pid(0), cartoonId: 901, caption: 'Two.' }), 'Not one of tonight’s.');
  for (const [i, k] of [[0, 2], [1, 2], [2, 0], [3, 2]]) { vote(t, i, k); for (const v of t.views()) assert.equal(v.ending.framed, null); }
  vote(t, 4, 1);
  for (const v of t.views()) {
    assert.deepEqual(Object.keys(v.ending.framed).sort(), FRAMED);
    assert.deepEqual(v.ending.framed, { cartoonId: 903, image: 'card_903.jpg', caption: 'Three.', authorId: t.pid(2), author: 'Dana', table: ['Nick', 'Sam', 'Lee', 'Max'], at: 77, votes: 3, cast: 5, tied: false });
    assert.equal(v.ending.finalists.length, 3, 'the others stay on the screen');
  }
  t.next('ending:2', t.host); assert.equal(t.g.step, 3); assert.equal(ending(t).framed.caption, 'Three.');
});

test('vote: a tie goes to the higher-ranked of the tied, and says so; no votes at all goes to the first', () => {
  const three = (t) => [beatBy(t, 0, 901, 'One.', { margin: 3 }), beatBy(t, 1, 902, 'Two.', { margin: 2 }), beatBy(t, 2, 903, 'Three.')];
  const t = atVote({ n: 5, seed: 'tie' }, three);
  for (const [i, k] of [[0, 1], [1, 2], [2, 1], [3, 2], [4, 0]]) vote(t, i, k);   // 1–2–2
  assert.deepEqual([ending(t).framed.caption, ending(t).framed.votes, ending(t).framed.cast, ending(t).framed.tied], ['Two.', 2, 5, true]);
  const u = atVote({ n: 5, seed: 'none' }, three);
  u.tick(E.VOTE_MS);
  assert.deepEqual([ending(u).framed.caption, ending(u).framed.votes, ending(u).framed.cast, ending(u).framed.tied], ['One.', 0, 0, false]);
  const w = atVote({ n: 5, seed: 'one' }, three);
  vote(w, 4, 2); w.tick(E.VOTE_MS);                      // a single vote decides
  assert.deepEqual([ending(w).framed.caption, ending(w).framed.votes, ending(w).framed.cast], ['Three.', 1, 1]);
});

test('vote: two finalists by one writer: the writer has nothing to vote for and is not waited on', () => {
  const t = atVote({ n: 3, seed: 'both' }, (t) => [beatBy(t, 1, 901, 'One.', { margin: 2 }), beatBy(t, 1, 902, 'Two.')]);
  for (const k of [0, 1]) { vote(t, 1, k, { expectError: true }); assert.equal(t.g.error, 'Not your own.'); }
  vote(t, 0, 1); assert.equal(ending(t).voteOpen, true);
  vote(t, 2, 1); assert.equal(ending(t).voteOpen, false);
  assert.equal(ending(t).framed.caption, 'Two.');
  // two of three by one writer: Sam still has Dana's to vote for, and is waited on
  const u = atVote({ n: 3, seed: 'two' }, (t) => [beatBy(t, 1, 901, 'One.', { margin: 3 }), beatBy(t, 1, 902, 'Two.', { margin: 2 }), beatBy(t, 2, 903, 'Three.')]);
  vote(u, 0, 0); vote(u, 2, 0); assert.equal(ending(u).voteOpen, true);
  vote(u, 1, 2); assert.equal(ending(u).framed.caption, 'One.');
});

test('vote: a phone that just went off is given 12 s and may come back and vote; one that leaves is not waited on', () => {
  const t = atVote({ n: 4, seed: 'grace' }, oneTwo);
  t.do({ type: 'disconnect', pid: t.pid(3) });
  for (const [i, k] of [[0, 1], [1, 0], [2, 0]]) vote(t, i, k);
  t.tick(E.AWAY_WAIT_MS - 1); assert.equal(ending(t).voteOpen, true);
  t.do({ type: 'connect', pid: t.pid(3) });
  t.tick(E.AWAY_WAIT_MS); assert.equal(ending(t).voteOpen, true, 'back: waited on like anyone');
  vote(t, 3, 1);
  assert.deepEqual([ending(t).framed.caption, ending(t).framed.tied], ['One.', true]);
  const u = atVote({ n: 4, seed: 'left' }, oneTwo);
  for (const [i, k] of [[0, 1], [1, 0], [2, 1]]) vote(u, i, k);
  u.do({ type: 'leave', pid: u.pid(3) });
  assert.equal(ending(u).voteOpen, false); assert.equal(ending(u).framed.caption, 'Two.');
});

test('vote: overdue (a server that was busy), the first thing to arrive closes it, a refused tap included, and Next then goes on', () => {
  const t = atVote({ n: 3, seed: 'due' }, oneTwo);
  const due = t.g.phaseAt + E.VOTE_MS;
  assert.deepEqual(E.nextDeadline(t.g, due + 9000), { at: due, action: { type: 'tick' } }, 'an overdue vote is still due');
  t.now = due + 9000;
  t.do({ type: 'next', pid: t.pid(1), from: 'ending:2' }, { expectError: true });   // not the host
  assert.equal(t.g.changed, true); assert.equal(ending(t).voteOpen, false); assert.equal(ending(t).framed.caption, 'One.');
  const u = atVote({ n: 3, seed: 'due2' }, oneTwo);
  u.now += E.VOTE_MS;
  u.next('ending:2', u.host);                            // the host's own late tap: closed and moved on in one
  assert.equal(u.g.step, 3); assert.equal(ending(u).framed.caption, 'One.');
});

/* ── Play again ── */
test('play again: before, during or after the vote the night is settled, and the lobby remembers its one winner', () => {
  for (const when of [0, 1, 2, 3]) {
    const t = new Table({ n: 3, seed: 'again' + when, settings: { length: 'once' } });
    playGame(t, { beats: oneTwo(t) });
    for (let s = 0; s < Math.min(when, 2); s++) t.next('ending:' + s, t.host);
    if (when >= 2) vote(t, 0, 1);
    if (when === 3) { t.tick(E.VOTE_MS); t.next('ending:2', t.host); }
    assert.equal(t.g.step, when);
    t.do({ type: 'play_again', pid: t.host });
    const w = t.view(t.pid(1)).lastGame.nightWinner;
    assert.equal(w.caption, when >= 2 ? 'Two.' : 'One.');
    assert.deepEqual(Object.keys(w).sort(), ['at', 'author', 'caption', 'cartoonId', 'image', 'table']);
    assert.equal(t.g.ending, null); assert.deepEqual([t.g.beatTonight, t.g.finaleVotes], [[], {}]);
    assert.ok(t.g.players.every(p => p.beat === 0 && p.deals === 0));
    t.start(); assert.equal(t.g.lastGame, null); assert.equal(t.g.beatTonight.length, 0);
  }
});

/* ── ratings ── */
test('rating: +4 for each fake that beat the real one, three at most, whoever is framed', () => {
  const run = (n) => { const t = new Table({ n: 3, seed: 'bonus', settings: { length: 'once' } }); t.start(); while (t.g.phase !== 'ending') { playRound(t); if (t.view(t.dealer).lastRound) { t.g.players[1].beat = n; } t.next('scores'); } return t.g.ending.verdicts.find(v => v.pid === t.pid(1)).delta; };
  const base = run(0);
  assert.deepEqual([1, 2, 3, 5].map(n => run(n) - base), [4, 8, 12, 12]);
});

test('rating: it carries through Play again with nobody saying hello again: rating, games played, lines seen', () => {
  const t = new Table({ n: 3, seed: 'carry', settings: { length: 'once' } });
  t.do({ type: 'connect', pid: t.pid(0), career: { rating: 1500, games: 2, seenLines: ['aaaaaa'] } });
  const lines = new Map(t.pids.map(p => [p, []]));
  let before = [1500, null, null];
  for (let game = 1; game <= 4; game++) {
    if (game > 1) t.do({ type: 'play_again', pid: t.host });
    playGame(t);
    const e = ending(t);
    t.pids.forEach((pid, i) => {
      const v = e.verdicts.find(x => x.pid === pid), p = t.g.players[i];
      assert.equal(v.rating, (before[i] === null ? 1200 : before[i]) + v.delta, `game ${game}: from where the last one ended`);
      assert.equal(v.provisional, i === 0 ? game < 2 : game <= 3);
      for (const k of v.lineKeys) { assert.ok(!lines.get(pid).includes(k), 'no line twice'); lines.get(pid).push(k); }
      assert.deepEqual([p.career.rating, p.career.games], [v.rating, (i === 0 ? 2 : 0) + game]);
      before[i] = v.rating;
    });
    assert.ok(t.g.players[0].career.seenLines.includes('aaaaaa'));
    assert.ok(!JSON.stringify(t.view(t.pid(0)).players).includes('career'));
  }
});

/* ── an older copy ── */
test('upgrade: a copy from the version before, in every phase and ending step, comes back whole and plays to the end', () => {
  const copies = Old.load();
  assert.ok(copies.length > 30);
  assert.ok(new Set(copies.map(c => c.g.phase)).size === E.PHASES.length, 'every phase is in there');
  for (const { name, now, g } of copies) {
    const before = JSON.parse(JSON.stringify(g));
    assert.equal(E.upgrade(g), g);
    const once = JSON.stringify(g);
    assert.ok(JSON.stringify(E.upgrade(g)) === once, `${name}: a second time changes nothing`);
    assert.ok(!('framedTonight' in g) && g.captions.every(c => !('framed' in c) && typeof c.beat === 'boolean') && g.players.every(p => !('framed' in p) && Number.isInteger(p.beat) && Number.isInteger(p.deals)), name);
    assert.deepEqual([g.phase, g.step, g.round], [before.phase, before.step, before.round], name);
    assert.deepEqual(g.players.map(p => p.beat), before.players.map(p => p.framed || 0), name);
    assert.deepEqual(g.beatTonight, before.framedTonight || [], name);
    const t = Table.from(g, now);
    t.tick(0);
    for (const v of t.views()) JSON.stringify(v);
    if (before.ending) {
      const n = before.framedTonight.length, e = ending(t);
      assert.equal(e.beatCount, n); assert.equal(e.finalists.length, Math.min(3, n));
      if (n === 5) assert.deepEqual(e.finalists.map(f => f.caption), ['Fake 4.', 'Fake 3.', 'Fake 2.']);
      assert.equal(e.voteOpen, g.step === 2 && n > 1 && !before.ending.voteClosed, name);
      assert.ok(e.standings.every(s => Number.isInteger(s.beat) && !('framed' in s)), name);
      assert.ok(!('nightWinners' in g.ending));
      if (g.step === 3 && n) assert.ok(e.framed, name);
    }
    const lobby = g.phase === 'lobby';
    if (lobby) t.start();
    const ids = g.players.map(p => p.id);
    playOut(t);
    assert.equal(g.phase, 'ending'); assert.equal(g.step, 3);
    if (!before.ending) assert.ok(g.players.every(p => p.deals === 1), `${name}: once around, everyone dealt once (${g.players.map(p => p.deals)})`);
    assert.equal(!!ending(t).framed, g.beatTonight.length > 0, name);
    assert.deepEqual(g.players.map(p => p.id), ids);
    t.do({ type: 'play_again', pid: t.host }); t.start(); playOut(t);
  }
});

test('upgrade: votes already cast stay with their caption, and a vote for one no longer in the running may be cast again', () => {
  const by = Object.fromEntries(Old.load().map(c => [c.name, c]));
  const open = (name) => { const { g, now } = by[name]; E.upgrade(g); return Table.from(g, now); };
  // two framed, Lee and Nick for the second (margin 2, so it ranks first now)
  let t = open('ending:2, 2 framed, two votes');
  assert.deepEqual(ending(t, t.pid(3)).finalists.map(f => [f.caption, f.myVote]), [['Fake 1.', true], ['Fake 0.', false]]);
  assert.deepEqual(t.view(t.pid(0)).players.map(p => p.voted), [true, false, false, true]);
  // closed on a tie: the old night had two winners, this one has one
  t = open('ending:2, 2 framed, closed on a tie');
  assert.deepEqual([ending(t).framed.caption, ending(t).framed.votes, ending(t).framed.tied], ['Fake 1.', 2, true]);
  // five framed: Lee's vote was for the first, which is not a finalist
  t = open('ending:2, 5 framed, votes for four of them');
  assert.equal(t.view(t.pid(0)).players[3].voted, false);
  assert.equal(ending(t).voteOpen, true);
  t.do({ type: 'finale_vote', pid: t.pid(3), cartoonId: t.g.ending.finalists[0].cartoonId, caption: t.g.ending.finalists[0].caption });
  assert.equal(t.view(t.pid(0)).players[3].voted, true);
  // the lobby after Play again keeps its winner
  t = open('lobby after Play again');
  assert.ok(t.view(t.pid(0)).lastGame.nightWinner.caption);
});
