// test/panel.test.js — the panel build (Dec 26): B1 B2 B7 B9(a) B14 B16 B29 B31 B32(b), D12 (PROTOCOL.md Decisions, "Panel build").
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Store = require('../store');
const { Table, playRound, playGame } = require('./sim');

function tableWhere(pred, opts = {}) {
  for (let s = 0; s < 400; s++) {
    const t = new Table({ ...opts, seed: 'panel' + s });
    t.start();
    t.writeAll();
    if (t.g.phase === 'read' && pred(t)) return t;
  }
  throw new Error('no seed satisfies the predicate');
}
const faceDownIsReal = (t) => t.captions().find(c => c.faceDown).authorId === 'real';
const faceDownIsFake = (t) => !faceDownIsReal(t);
const fakeBy = (t, i) => t.keyOf(c => c.authorId === t.pid(i));
// Every chip goes in as planned, then on to `closed`
function toClosed(t, betFor) {
  t.blindBets(betFor);
  if (t.g.phase === 'bets') t.tick(E.BETS_MS + E.MORE_MS + 1);
  t.toClosed();
}
// Betting plans for playRound: nobody misses the real one (nothing beats it), or seat 0's fake takes every vote but its writer's (it alone beats it)
const allFindIt = (t) => ({ betFor: () => [t.realKey()] });
const nicksWins = (t) => ({ betFor: (p) => [p.id === t.pid(0) ? t.realKey() : fakeBy(t, 0)] });

/* ── B7: the blind-bet clock grows with the list ── */
test('B7: betsMs = 30 s up to five captions, +5 s each beyond, capped at 50 s; the bets clock and view.betsMs use it', () => {
  assert.equal(E.betsMsFor(3), 30000);
  assert.equal(E.betsMsFor(5), 30000);
  assert.equal(E.betsMsFor(6), 35000);
  assert.equal(E.betsMsFor(8), 45000);
  assert.equal(E.betsMsFor(9), 50000);
  assert.equal(E.betsMsFor(12), 50000);
  const t = tableWhere(() => true, { n: 8 });                       // 8 fakes + the real one = 9 captions
  assert.equal(t.g.captions.length, 9);
  t.next('read');
  assert.equal(t.g.clockEnd, t.now + 50000);
  assert.equal(t.view(t.pid(0)).betsMs, 50000);
  assert.deepEqual(E.nextDeadline(t.g, t.now), { at: t.now + 50000, action: { type: 'clock_end', which: 'clock' } });
  t.do({ type: 'more_time', pid: t.pid(1) });
  assert.equal(t.g.clockEnd, t.now + 50000 + E.MORE_MS);            // +20 s still works on top
  const u = tableWhere(() => true, { n: 4 });                       // 5 captions: the old 30 s
  u.next('read');
  assert.equal(u.g.clockEnd, u.now + 30000);
  assert.equal(u.view(u.pid(0)).betsMs, 30000);
  assert.equal(u.view(u.pid(0)).betsMs, E.BETS_MS);
  u.tick(E.BETS_MS + 1); u.beat(); u.next('flip'); u.next('flipped');
  assert.equal(u.g.phase, 'late');
  assert.equal(u.g.clockEnd, u.now + E.LATE_MS);   // the late clock is unchanged
  assert.equal(u.view(u.pid(0)).betsMs, null);                      // only in bets
});

/* ── B2: one tap after the steal ── */
test('B2: next from stolen flips (stolen → the turned Closed Caption → late); it is refused inside the 2.5 s hold; move_on is held like it', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  t.next('read');
  for (const p of t.active()) t.do({ type: 'bet', pid: p.id, chips: [t.fakeKeyNotBy(p.id)] });
  t.beat();
  assert.equal(t.g.phase, 'steal');
  t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id });
  assert.equal(t.g.phase, 'stolen');
  const at = t.g.phaseAt;
  t.now = at + E.HOLD_STOLEN_MS - 1;
  t.do({ type: 'next', pid: t.dealer, from: 'stolen' }, { expectError: true });
  assert.equal(t.g.error, 'Not yet.');
  assert.equal(t.g.phase, 'stolen');
  assert.equal(t.g.flipped, false);
  t.now = at + E.HOLD_STOLEN_MS;
  t.do({ type: 'next', pid: t.dealer, from: 'stolen' });
  assert.equal(t.g.phase, 'flip');
  assert.equal(t.g.flipped, true);
  assert.equal(t.g.phaseAt, t.now);
  assert.equal(E.nextDeadline(t.g, t.now), null);                   // no beat: the dealer moves on
  t.do({ type: 'next', pid: t.dealer, from: 'flip' });              // a stale flip tap: ignored, no error, nothing changes
  assert.equal(t.g.changed, false);
  t.next('flipped');
  assert.equal(t.g.phase, 'late');
  // the dealer away: the mover's move_on from stolen is the same flip, after the same hold
  const u = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam] = u.pids;
  u.next('read');
  for (const p of u.active()) u.do({ type: 'bet', pid: p.id, chips: [u.fakeKeyNotBy(p.id)] });
  u.beat();
  u.do({ type: 'steal', pid: nick, chipId: u.g.chips.find(c => c.ownerId !== nick).id });
  u.do({ type: 'disconnect', pid: nick });
  u.tick(E.DEALER_AWAY_MS);
  assert.equal(u.g.phase, 'stolen');
  u.do({ type: 'move_on', pid: u.view(sam).moverId });
  assert.equal(u.g.phase, 'flip'); assert.equal(u.g.flipped, true);
});

/* ── B1: the flip is silent ── */
test('B1: no line at the flip, whoever wrote the Closed Caption', () => {
  for (const pred of [faceDownIsReal, faceDownIsFake]) {
    const t = tableWhere(pred, { n: 3 });
    t.next('read');
    t.blindBets((p) => [t.fakeKeyNotBy(p.id)]);
    t.beat();
    t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id });
    const before = t.g.message.text;
    t.next('stolen');
    assert.ok(t.g.flipped);
    assert.equal(t.g.message.text, before);
    // the phone reads "it was the Closed Caption" off the row itself: faceDown all round, real once the real one is shown
    t.toClosed();
    const down = () => t.view(t.pid(0)).captions[0];
    assert.equal(down().faceDown, true); assert.equal(down().real, null);
    t.revealTo('votes');
    assert.equal(down().faceDown, true); assert.equal(down().real, pred === faceDownIsReal);
  }
});

/* ── B9(a): votes per caption ── */
test('B9(a)/C32: captions[].votes is the people who voted for it from its reveal onward (chips[] the chips), empty before', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  t.next('read');
  const plan = { [nick]: [fakeBy(t, 1), fakeBy(t, 1)], [sam]: [t.realKey()], [dana]: [fakeBy(t, 1)], [lee]: [fakeBy(t, 2)] };
  toClosed(t, (p) => plan[p.id]);
  const row = (key) => t.view(nick).captions.find(c => c.key === key);
  const samKey = fakeBy(t, 1);
  assert.deepEqual(row(samKey).votes, []); assert.deepEqual(row(t.realKey()).votes, []);
  t.revealTo('real');
  assert.deepEqual(row(samKey).votes, []); assert.deepEqual(row(t.realKey()).votes, [sam]);
  t.revealAll();
  assert.deepEqual(row(samKey).votes, [nick, dana]);   // C32: two people, though Nick put two chips there
  assert.equal(row(samKey).chips.length, 3);           // the chips: Nick's two and Dana's one (one may now be the dealer's by the steal; it still counts)
  assert.deepEqual(row(fakeBy(t, 2)).votes, [lee]);
  assert.deepEqual(row(fakeBy(t, 3)).votes, []);
});

/* ── B14: default length and the estimate ── */
test('B14: six seated in the lobby → Once around unless the host chose; back to Twice under six; estimateMin from the ballot formula', () => {
  const t = new Table({ n: 5, seed: 'b14' });
  assert.equal(t.g.settings.length, 'twice');
  assert.equal(t.view(t.host).settings.lengthChosen, false);
  t.join('Ava');
  assert.equal(t.g.settings.length, 'once');
  t.do({ type: 'leave', pid: t.pid(5) });
  assert.equal(t.g.settings.length, 'twice');            // untouched, the table shrank: the default goes back
  t.join('Ava');
  assert.equal(t.g.settings.length, 'once');
  // the host picks Twice at six: it stays
  t.do({ type: 'settings', pid: t.host, length: 'twice' });
  assert.equal(t.view(t.host).settings.lengthChosen, true);
  t.join('Kim');
  assert.equal(t.g.settings.length, 'twice');
  // a host who chose before the sixth seat is left alone too
  const u = new Table({ n: 3, seed: 'b14b' });
  u.do({ type: 'settings', pid: u.host, length: 'twice' });
  for (const n of ['Lee', 'Max', 'Ava', 'Kim']) u.join(n);
  assert.equal(u.g.settings.length, 'twice');
  // the estimate: rounds × (timer + 1.5 + players/3), nearest 5, at least 5
  const w = new Table({ n: 4, seed: 'b14c' });                        // 4 players, 2 min, twice: 8 × (2 + 1.5 + 4/3) = 38.7 → 40
  assert.equal(w.view(w.host).estimateMin, 40);
  assert.equal(E._.estimateMin(w.g), 40);
  w.do({ type: 'settings', pid: w.host, length: 'once' });            // 4 × 4.83 = 19.3 → 20
  assert.equal(w.view(w.host).estimateMin, 20);
  w.do({ type: 'settings', pid: w.host, timer: 0 });                  // no timer counts as 2 min: unchanged
  assert.equal(w.view(w.host).estimateMin, 20);
  w.do({ type: 'settings', pid: w.host, length: 'to20' });            // 6 rounds × 4.83 = 29 → 30
  assert.equal(w.view(w.host).estimateMin, 30);
  const x = new Table({ n: 8, seed: 'b14d' });                        // 8 players: Once by default: 8 × (2 + 1.5 + 8/3) = 49.3 → 50
  assert.equal(x.g.settings.length, 'once');
  assert.equal(x.view(x.host).estimateMin, 50);
  x.start();
  assert.equal(x.view(x.host).estimateMin, null);                     // lobby only
  assert.equal(x.g.laps, 1);
});

/* ── B31: one fake that beat the real caption is framed with no vote ── */
test('B31: exactly one that beat the real caption is framed with no vote (step 1 → 3, finale_vote refused); none → nothing framed', () => {
  const t = new Table({ n: 3, seed: 'b31', settings: { length: 'once' } });
  t.start();
  playRound(t, nicksWins(t));
  assert.equal(t.g.beatTonight.length, 1);
  const f = t.g.beatTonight[0];
  assert.deepEqual(f.table.length, 2);                              // B29: the other two
  while (t.g.phase !== 'ending') { t.next('scores'); if (t.g.phase === 'write') playRound(t, allFindIt(t)); }
  const other = t.pids.find(p => p !== f.authorId);
  const refused = () => { const e = t.try({ type: 'finale_vote', pid: other, cartoonId: f.cartoonId, caption: f.caption }); assert.ok(e); assert.equal(Object.keys(t.g.finaleVotes).length, 0); };
  const seen = [];
  for (;;) {
    const v = t.view(t.pid(0)).ending;
    seen.push(t.g.step);
    assert.equal(v.finalists.length, 1); assert.equal(v.beatCount, 1); assert.equal(v.voteOpen, false); assert.equal(v.voteEnds, null);
    assert.equal(v.framed && v.framed.caption, t.g.step === 3 ? f.caption : null, 'it hangs on the last screen, not before');
    refused();
    if (t.g.step === 3) { assert.deepEqual(v.framed, { cartoonId: f.cartoonId, image: f.image, caption: f.caption, authorId: f.authorId, author: f.author, table: f.table, at: f.at, votes: 0, cast: 0, tied: false }); break; }
    t.next('ending:' + t.g.step, t.host);
  }
  assert.deepEqual(seen, [0, 1, 3]);
  // none: nothing
  const u = new Table({ n: 3, seed: 'b31z', settings: { length: 'once' } });
  playGame(u, allFindIt(u));
  u.next('ending:0', u.host); u.next('ending:1', u.host);
  assert.equal(u.g.step, 3);
  const e = u.view(u.pid(0)).ending;
  assert.deepEqual([e.finalists, e.beatCount, e.framed, e.voteOpen], [[], 0, null, false]);
});

/* ── B29: the table on the credit, persisted ── */
test('B29: the framed entry carries table (the other seated players’ display names) and at; the Gallery store keeps table', () => {
  const t = new Table({ n: 4, seed: 'b29', settings: { length: 'once' } });
  t.start();
  playRound(t, nicksWins(t));
  const f = t.g.beatTonight[0];
  const writer = t.g.players.find(p => p.id === f.authorId);
  const others = t.g.players.filter(p => p.id !== f.authorId).map(p => p.displayName);
  assert.deepEqual(f.table, others);
  assert.ok(!f.table.includes(writer.displayName));
  assert.equal(f.at, t.now);
  // in the view, on the last screen
  while (t.g.phase !== 'ending') { t.next('scores'); if (t.g.phase === 'write') playRound(t, allFindIt(t)); }
  t.next('ending:0', t.host); t.next('ending:1', t.host);
  const v = t.view(t.pid(0)).ending;
  assert.deepEqual(v.framed.table, others);
  assert.equal(v.framed.at, f.at);
  // the store
  const deck = Store.createDeck(null);
  const e = deck.add({ cartoonId: f.cartoonId, image: f.image, caption: f.caption, author: f.author, table: f.table, at: f.at });
  assert.deepEqual(e.table, others);
  assert.deepEqual(deck.recent(1)[0].table, others);
  const old = deck.add({ cartoonId: 999, image: 'card_999.jpg', caption: 'An older frame.', author: 'Pat' });
  assert.deepEqual(old.table, []);                                     // older entries: empty, the month form
  const junk = deck.add({ cartoonId: 998, image: 'x', caption: 'Junk table.', author: 'Pat', table: 'Nick' });
  assert.deepEqual(junk.table, []);
});

/* ── B16: the lobby after Play again ── */
test('B16: after play_again the lobby view carries lastGame (winner names, the framed caption or null); gone at Start', () => {
  const t = new Table({ n: 3, seed: 'b16', settings: { length: 'once' } });
  t.start();
  playRound(t, nicksWins(t));
  while (t.g.phase !== 'ending') { t.next('scores'); if (t.g.phase === 'write') playRound(t, allFindIt(t)); }
  assert.equal(t.view(t.pid(0)).lastGame, null);
  const winners = t.g.ending.winnerIds.map(id => t.g.players.find(p => p.id === id).displayName);
  const night = t.g.beatTonight[0];
  t.do({ type: 'play_again', pid: t.host });
  const lg = t.view(t.pid(1)).lastGame;
  assert.deepEqual(lg.winnerNames, winners);
  assert.equal(lg.nightWinner.author, night.author);
  assert.equal(lg.nightWinner.caption, night.caption);
  t.start();
  assert.equal(t.view(t.pid(0)).lastGame, null);
  // nothing framed: nightWinner null; a first lobby: lastGame null
  const u = new Table({ n: 3, seed: 'b16b', settings: { length: 'once' } });
  assert.equal(u.view(u.pid(0)).lastGame, null);
  playGame(u, allFindIt(u));
  u.do({ type: 'play_again', pid: u.host });
  assert.equal(u.view(u.pid(0)).lastGame.nightWinner, null);
  assert.ok(u.view(u.pid(0)).lastGame.winnerNames.length >= 1);
});

/* ── D12: provisional verdicts ── */
test('D12: ending.verdicts[].provisional is true for a player’s first three games and false after', () => {
  const t = new Table({ n: 3, seed: 'd12', settings: { length: 'once' } });
  const [nick, sam, dana] = t.pids;
  t.do({ type: 'connect', pid: nick, career: { rating: 1300, games: 5, seenLines: [] } });
  t.do({ type: 'connect', pid: sam, career: { rating: 1200, games: 2, seenLines: [] } });
  playGame(t);
  const v = t.view(nick).ending.verdicts;
  assert.equal(v.find(x => x.pid === nick).provisional, false);
  assert.equal(v.find(x => x.pid === sam).provisional, true);
  assert.equal(v.find(x => x.pid === dana).provisional, true);     // never reported a rating: provisional
});

/* ── B32(b): the winner's best fake ── */
test('B32(b): ending.standings[].best is each player’s most-fooling fake this game (ties → the later round), null when they never wrote', () => {
  const t = new Table({ n: 3, seed: 'b32', settings: { length: 'twice' } });
  const [nick, sam, dana] = t.pids;
  t.start();
  const seen = {};   // pid → [{ text, fooled, round }]
  while (t.g.phase !== 'ending') {
    playRound(t, {
      textFor: (p) => `${p.name} r${t.g.round}.`,
      betFor: (p) => [t.fakeKeyNotBy(p.id)],
      onReveal: (t) => {
        t.revealAll();
        for (const c of t.g.captions) if (c.authorId !== 'real') (seen[c.authorId] = seen[c.authorId] || []).push({ text: c.text, fooled: new Set(t.g.chips.filter(ch => ch.key === c.key).map(ch => ch.placedBy)).size, chips: t.g.chips.filter(ch => ch.key === c.key).length, round: t.g.round, cartoonId: t.g.cartoon.id });
      },
    });
    t.next('scores');
  }
  for (const pid of t.pids) {
    const want = seen[pid].reduce((b, x) => (!b || x.fooled > b.fooled || (x.fooled === b.fooled && x.chips >= b.chips) ? x : b), null);   // C32: people, then chips, then the later round
    const got = t.view(nick).ending.standings.find(s => s.pid === pid).best;
    assert.deepEqual(got, { caption: want.text, fooled: want.fooled, chips: want.chips, cartoonId: want.cartoonId, round: want.round });
  }
  assert.ok(t.view(nick).ending.standings.some(s => s.best.fooled > 0));
  // a player who never wrote: null
  const u = new Table({ n: 4, seed: 'b32b', settings: { length: 'once', timer: 60 } });
  u.start();
  while (u.g.phase !== 'ending') {
    for (const p of u.active()) if (p.id !== u.pid(3)) u.do({ type: 'caption', pid: p.id, text: `${p.name} ${u.g.round}.` });
    u.tick(60001);                                                   // Lee never writes: the clock ends the writing
    assert.equal(u.g.phase, 'read');
    u.next('read');
    for (const p of u.active()) u.do({ type: 'bet', pid: p.id, chips: [u.fakeKeyNotBy(p.id)] });
    u.toClosed();
    u.revealAll(); u.next('scores');
  }
  const st = u.view(u.pid(0)).ending.standings;
  assert.equal(st.find(s => s.pid === u.pid(3)).best, null);
  assert.ok(st.filter(s => s.pid !== u.pid(3)).every(s => s.best && typeof s.best.caption === 'string'));
  // a new game starts over
  t.do({ type: 'play_again', pid: t.host });
  assert.deepEqual(t.g.best, {});
});
