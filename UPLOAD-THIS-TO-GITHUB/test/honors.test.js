// test/honors.test.js — two honors (Dec 27, owner's ruling; PROTOCOL.md Decisions, "Two honors"): beat the real one,
// the rating bonus, the framed record, and the upgrades store.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../engine');
const Rating = require('../rating');
const Store = require('../store');
const { Table } = require('./sim');

function tableWhere(pred, opts = {}) {
  for (let s = 0; s < 400; s++) {
    const t = new Table({ ...opts, seed: 'honor-' + s });
    t.start();
    t.writeAll();
    if (t.g.phase === 'read' && pred(t)) return t;
  }
  throw new Error('no seed satisfies the predicate');
}
const faceDownIsFake = (t) => t.captions().find(c => c.faceDown).authorId !== 'real';
const fakeBy = (t, i) => t.keyOf(c => c.authorId === t.pid(i));
// Through the betting with a plan; the dealer steals the chip `stealPick(pool)` names (or the first stealable); the flip; late chips passed → reveal
function toReveal(t, betFor, stealPick = null) {
  t.next('read');
  for (const p of t.active()) { const k = betFor(p); if (k) t.do({ type: 'bet', pid: p.id, chips: k }); }
  if (t.g.phase === 'bets') t.tick(E.BETS_MS + E.MORE_MS + 1);
  t.beat();
  if (t.g.phase === 'steal') {
    const pool = t.g.chips.filter(c => c.ownerId !== t.dealer);
    const chip = (stealPick && stealPick(pool)) || pool[0];
    t.do({ type: 'steal', pid: t.dealer, chipId: chip.id }); t.next('stolen');
  }
  if (t.g.phase === 'flip' && !t.g.flipped) t.next('flip');
  t.beat();
  if (t.g.phase === 'late') { for (const p of t.active()) if (E._.chipsLeft(t.g, p.id) && !t.g.lateDone[p.id]) t.do({ type: 'pass', pid: p.id }); }
  if (t.g.phase === 'late') t.tick(E.LATE_MS + 1);
  assert.equal(t.g.phase, 'reveal');
}
const capOf = (t, pid, key) => t.view(pid).captions.find(c => c.key === key);

/* ── the rule: strictly more distinct placers than the real caption ── */
test('beat the real one: a fake with more distinct placers than the real caption is marked at its reveal step; players and standings count it', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  const samKey = fakeBy(t, 1);
  // Nick, Dana, Lee on Sam's fake (3 people); Sam on the real one (1). Nick (dealer) steals Dana's chip: by placer it is still Dana's bet.
  toReveal(t, (p) => p.id === sam ? [t.realKey()] : [samKey], (pool) => pool.find(c => c.ownerId === dana));
  assert.equal(t.g.phase, 'reveal');
  // before its reveal step the flag is false on every phone
  if (!capOf(t, nick, samKey).revealed) assert.equal(capOf(t, nick, samKey).beatReal, false);
  while (!t.g.captions.find(c => c.key === samKey).revealed) t.next(`reveal:${t.g.step}`);
  for (const pid of t.pids) assert.equal(capOf(t, pid, samKey).beatReal, true, 'marked for every phone from its reveal step');
  assert.equal(capOf(t, nick, samKey).fooled, 3);
  assert.equal(t.view(nick).players.find(p => p.id === sam).beatReal, 1);
  for (const pid of [nick, dana, lee]) assert.equal(t.view(nick).players.find(p => p.id === pid).beatReal, 0);
  t.revealAll();
  const v = t.view(nick);
  assert.equal(v.captions.find(c => c.real).beatReal, false, 'never on the real caption');
  for (const c of v.captions) if (!c.real && c.key !== samKey) assert.equal(c.beatReal, false);
  // standings carry the count; the verdict delta carries the +4
  t.g.settings.length = 'to20'; t.g.players.forEach(p => { p.score = 20; });
  t.next('scores');
  assert.equal(t.g.phase, 'ending');
  const e = t.view(nick).ending;
  assert.equal(e.standings.find(s => s.pid === sam).beatReal, 1);
  assert.equal(e.standings.find(s => s.pid === nick).beatReal, 0);
});

test('beat the real one: a tie does not count; people are counted, not chips', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  const samKey = fakeBy(t, 1);
  // Nick doubles down on Sam's fake (2 chips, 1 person), Dana one chip on it: 3 chips, 2 people. Lee and Sam on the real one: 2 people.
  toReveal(t, (p) => p.id === nick ? [samKey, samKey] : p.id === dana ? [samKey] : [t.realKey()], (pool) => pool.find(c => c.ownerId === lee));
  t.revealAll();
  const c = capOf(t, nick, samKey);
  assert.equal(c.fooledChips, 3); assert.equal(c.fooled, 2);
  assert.equal(c.beatReal, false, '2 people vs 2 people is a tie: not beaten, whatever the chips say');
  assert.equal(t.view(nick).players.find(p => p.id === sam).beatReal, 0);
  assert.ok(t.g.captions.every(x => !x.beatReal));
});

test('beat the real one: the dealer’s stolen chip counts for the player who placed it, on the real caption too', () => {
  const t = tableWhere(faceDownIsFake, { n: 5 });
  const [nick, sam, dana, lee, max] = t.pids;
  const samKey = fakeBy(t, 1), danaKey = fakeBy(t, 2);
  // Nick and Dana on the real one; Lee and Max on Sam's fake; Sam on Dana's fake. Nick (dealer) steals Dana's chip off the real one.
  // By placer the real caption keeps 2 finders (Nick, Dana) and Sam's fake has 2: a tie, not beaten. (By owner it would be 1 and wrongly beaten.)
  toReveal(t, (p) => p.id === nick || p.id === dana ? [t.realKey()] : p.id === sam ? [danaKey] : [samKey], (pool) => pool.find(c => c.ownerId === dana));
  const real = t.g.captions.find(c => c.authorId === 'real');
  assert.ok(t.g.chips.some(ch => ch.key === real.key && ch.stolen && ch.placedBy === dana && ch.ownerId === nick), 'the stolen chip sits on the real caption, Nick’s now');
  t.revealAll();
  assert.equal(capOf(t, nick, samKey).fooled, 2);
  assert.equal(capOf(t, nick, samKey).beatReal, false);
  assert.deepEqual(capOf(t, nick, real.key).foundBy.sort(), [nick, dana].sort());
});

test('beat the real one: a stolen chip on a fake still counts for its placer; a revenge round needs two people, one chip is not a beat', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  const samKey = fakeBy(t, 1), danaKey = fakeBy(t, 2);
  // Nobody finds the real one: Nick, Lee on Sam's fake; Sam on Dana's fake; Dana on Sam's fake. Nick steals Dana's chip off Sam's fake.
  toReveal(t, (p) => p.id === sam ? [danaKey] : [samKey], (pool) => pool.find(c => c.ownerId === dana));
  t.revealAll();
  assert.equal(capOf(t, nick, samKey).fooled, 3);          // Nick, Lee, Dana (her chip is Nick's now, still her bet)
  assert.equal(capOf(t, nick, samKey).beatReal, true);     // 3 > 0
  assert.equal(capOf(t, nick, danaKey).fooled, 1);
  assert.equal(capOf(t, nick, danaKey).beatReal, false);   // 1 > 0, but fewer than two people: not a beat
  assert.ok(t.view(nick).captions.find(c => c.real).points.some(p => p.why === 'revenge'));
  assert.equal(t.view(nick).players.find(p => p.id === sam).beatReal, 1);
  assert.equal(t.view(nick).players.find(p => p.id === dana).beatReal, 0);
});

/* ── the framed record travels to the server ── */
test('framedTonight entries carry beatReal and fooled (the server’s upgrade record); Play again resets players[].beatReal', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  const samKey = fakeBy(t, 1);
  toReveal(t, (p) => p.id === sam ? [t.realKey()] : [samKey]);
  t.revealAll();
  t.do({ type: 'bravo', pid: nick, key: samKey, on: true });
  t.do({ type: 'bravo', pid: dana, key: samKey, on: true });
  assert.equal(t.g.framedTonight.length, 1);
  assert.equal(t.g.framedTonight[0].beatReal, true);
  assert.equal(t.g.framedTonight[0].fooled, 3);
  assert.equal(t.g.framedTonight[0].authorId, sam);
  // a framed fake that did not beat the real one says so
  const t2 = tableWhere(faceDownIsFake, { n: 4 });
  const [n2, s2, d2] = t2.pids;
  const k2 = fakeBy(t2, 1);
  toReveal(t2, (p) => p.id === n2 ? [k2] : [t2.realKey()]);
  t2.revealAll();
  t2.do({ type: 'bravo', pid: n2, key: k2, on: true }); t2.do({ type: 'bravo', pid: d2, key: k2, on: true });
  assert.equal(t2.g.framedTonight[0].beatReal, false);
  assert.equal(t2.g.framedTonight[0].fooled, 1);
  // play again clears the count
  t.g.settings.length = 'to20'; t.g.players.forEach(p => { p.score = 20; });
  t.next('scores');
  assert.equal(t.g.phase, 'ending');
  assert.equal(t.g.players.find(p => p.id === sam).beatReal, 1);
  t.do({ type: 'play_again', pid: t.host });
  assert.ok(t.g.players.every(p => p.beatReal === 0));
  assert.ok(t.view(nick).players.every(p => p.beatReal === 0));
});

/* ── the rating bonus ── */
test('rating: +4 per beat-real on top of the Elo change, at most 3 counted (+12); the row says how many counted', () => {
  const snap = Rating.snapshot([{ id: 'a', name: 'A', rating: 1300, games: 5 }, { id: 'b', name: 'B', rating: 1300, games: 5 }]);
  const players = [{ id: 'a', name: 'A', seenLines: [] }, { id: 'b', name: 'B', seenLines: [] }];
  const base = Rating.settle(snap, { a: 10, b: 20 }, players, 'x', null, 1, { a: 2, b: 1 });
  const one = Rating.settle(snap, { a: 10, b: 20 }, players, 'x', null, 1, { a: 2, b: 1 }, { a: 1 });
  const five = Rating.settle(snap, { a: 10, b: 20 }, players, 'x', null, 1, { a: 2, b: 1 }, { a: 5, b: 2 });
  assert.equal(Rating.BEAT_REAL_BONUS, 4); assert.equal(Rating.BEAT_REAL_CAP, 3);
  assert.equal(one.rows.a.delta, base.rows.a.delta + 4);
  assert.equal(one.rows.b.delta, base.rows.b.delta);
  assert.equal(one.rows.a.beatReal, 1);
  assert.equal(five.rows.a.delta, base.rows.a.delta + 12, 'capped at three');
  assert.equal(five.rows.a.beatReal, 3);
  assert.equal(five.rows.b.delta, base.rows.b.delta + 8);
  assert.equal(five.rows.a.after, five.rows.a.before + five.rows.a.delta);
  // junk is ignored
  const junk = Rating.settle(snap, { a: 10, b: 20 }, players, 'x', null, 1, { a: 2, b: 1 }, { a: -3, b: 'x' });
  assert.equal(junk.rows.a.delta, base.rows.a.delta); assert.equal(junk.rows.b.delta, base.rows.b.delta);
});

test('rating: the ending’s verdicts carry the bonus (a game where one player beat the real one once)', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam] = t.pids;
  const samKey = fakeBy(t, 1);
  toReveal(t, (p) => p.id === sam ? [t.realKey()] : [samKey]);
  t.revealAll();
  // a copy of the game ending now with no honors, for the baseline: same scores, same snapshot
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

/* ── the Frame moment (owner, Dec 27: one clear moment for the frame) ── */
test('frame: after the real caption’s step the table is in `frame` with a 20 s clock; a tap or None marks a phone done; all done → scores early', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  const samKey = fakeBy(t, 1);
  toReveal(t, (p) => p.id === sam ? [t.realKey()] : [samKey]);
  t.revealAll(false);
  assert.equal(t.g.phase, 'frame');
  const v = t.view(nick);
  assert.equal(v.clockEnd, t.g.phaseAt + E.FRAME_MS);
  assert.equal(E.FRAME_MS, 20000);
  assert.deepEqual(v.frame, { done: [], myVote: null });
  assert.equal(v.captions.find(c => c.key === samKey).beatReal, true, 'BEAT THE REAL ONE is on the row during the frame step');
  assert.deepEqual(E.nextDeadline(t.g, t.now), { at: t.g.phaseAt + E.FRAME_MS, action: { type: 'clock_end', which: 'clock' } });
  // Nick votes Sam's fake; Dana passes; Lee votes; Sam (the writer of the only fake with votes) votes Dana's
  t.do({ type: 'bravo', pid: nick, key: samKey, on: true });
  assert.deepEqual(t.view(nick).frame, { done: [nick], myVote: samKey });
  assert.equal(t.view(dana).frame.myVote, null);
  t.do({ type: 'frame_none', pid: dana });
  assert.deepEqual(t.view(nick).frame.done, [nick, dana]);
  assert.equal(t.g.phase, 'frame');
  t.do({ type: 'bravo', pid: lee, key: samKey, on: true });
  assert.equal(t.captions().find(c => c.key === samKey).framed, true, '2 of 3 others: framed on the spot');
  assert.equal(t.g.message.text, 'Framed. It hangs in the Gallery.');
  assert.equal(t.g.phase, 'frame', 'the moment waits for the last phone');
  t.do({ type: 'bravo', pid: sam, key: fakeBy(t, 2), on: true });
  assert.equal(t.g.phase, 'scores', 'everyone tapped or passed → scores');
  assert.equal(t.view(nick).frame, null);
  assert.equal(t.view(nick).clockEnd, null);
  assert.equal(typeof t.view(nick).roundScores[nick], 'number');
  assert.equal(t.try({ type: 'frame_none', pid: nick }), 'Nothing to frame now.');
});

test('frame: one vote a player — a new tap moves it, None clears it; the clock ends the moment; a phone that is off is not waited on past the away wait', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  const samKey = fakeBy(t, 1), danaKey = fakeBy(t, 2);
  toReveal(t, (p) => p.id === sam ? [t.realKey()] : [samKey]);
  t.revealAll(false);
  t.do({ type: 'bravo', pid: nick, key: samKey, on: true });
  t.do({ type: 'bravo', pid: nick, key: danaKey, on: true });
  assert.equal(t.captions().find(c => c.key === samKey).bravos.length, 0, 'the vote moved');
  assert.equal(t.view(nick).frame.myVote, danaKey);
  assert.equal(t.view(nick).captions.find(c => c.key === danaKey).bravoMine, true);
  t.do({ type: 'frame_none', pid: nick });
  assert.equal(t.view(nick).frame.myVote, null);
  assert.ok(t.captions().every(c => !c.bravos.includes(nick)));
  assert.deepEqual(t.view(nick).frame.done, [nick]);
  // Lee's phone goes off: after the away wait the table no longer waits on it
  t.do({ type: 'disconnect', pid: lee });
  t.do({ type: 'bravo', pid: sam, key: danaKey, on: true });
  t.do({ type: 'frame_none', pid: dana });
  assert.equal(t.g.phase, 'frame');
  t.tick(E.AWAY_WAIT_MS + 1);
  assert.equal(t.g.phase, 'scores', 'the off phone is not waited on past the away wait');
  // and the clock alone ends it
  const t2 = tableWhere(faceDownIsFake, { n: 4 });
  toReveal(t2, (p) => [t2.fakeKeyNotBy(p.id)]);
  t2.revealAll(false);
  t2.tick(E.FRAME_MS - 1);
  assert.equal(t2.g.phase, 'frame');
  t2.tick(2);
  assert.equal(t2.g.phase, 'scores');
  // refusals: a vote on the real one, on your own, from a seat sitting out
  const t3 = tableWhere(faceDownIsFake, { n: 4 });
  toReveal(t3, (p) => [t3.fakeKeyNotBy(p.id)]);
  t3.revealAll(false);
  assert.equal(t3.try({ type: 'bravo', pid: t3.pid(0), key: t3.realKey(), on: true }), 'Nothing to applaud yet.');
  assert.equal(t3.try({ type: 'bravo', pid: t3.pid(1), key: fakeBy(t3, 1), on: true }), 'Not your own.');
  const late = t3.join('Max');
  assert.equal(t3.try({ type: 'frame_none', pid: late }), 'You are in from the next round.');
  assert.equal(t3.g.phase, 'frame');
  t3.frameAll();
  assert.equal(t3.g.phase, 'scores');
});

test('frame: a Bravo given on a reveal step stands as the frame vote; the moment is skipped when nobody has a fake to vote on', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam] = t.pids;
  const samKey = fakeBy(t, 1);
  toReveal(t, (p) => p.id === sam ? [t.realKey()] : [samKey]);
  while (!t.captions().find(c => c.key === samKey).revealed) t.next(`reveal:${t.g.step}`);
  t.do({ type: 'bravo', pid: nick, key: samKey, on: true });
  t.revealAll(false);
  assert.equal(t.g.phase, 'frame');
  assert.equal(t.view(nick).frame.myVote, samKey);
  assert.deepEqual(t.view(nick).frame.done, [], 'the moment is still theirs to confirm or change');
  // nobody can vote: every fake is the voter's own (three seats, two of them merged into the real caption → one fake, its writer's)
  const t4 = tableWhere(faceDownIsFake, { n: 3 });
  t4.g.captions = t4.g.captions.filter(c => c.authorId === 'real' || c.authorId === t4.pid(0));   // hand-trimmed: one fake left, Nick's
  t4.g.captions.find(c => c.authorId === 'real').faceDown = t4.g.captions.some(c => c.faceDown && c.authorId === 'real');
  if (!t4.g.captions.some(c => c.faceDown)) t4.g.captions[0].faceDown = true;
  t4.g.players.filter(p => p.id !== t4.pid(0)).forEach(p => { t4.g.subs[p.id] = undefined; });
  toReveal(t4, (p) => p.id === t4.pid(0) ? [t4.realKey()] : [fakeBy(t4, 0)]);
  t4.revealAll(false);
  assert.equal(t4.g.phase, 'frame', 'Sam and Dana can vote on Nick’s fake');
  t4.do({ type: 'frame_none', pid: t4.pid(1) }); t4.do({ type: 'frame_none', pid: t4.pid(2) });
  assert.equal(t4.g.phase, 'scores', 'Nick, with no fake but his own, is not waited on');
});
