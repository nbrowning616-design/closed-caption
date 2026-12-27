// test/panel.test.js — the panel build (Dec 26): B1 B2 B3 B7 B9(a) B14 B16 B29 B31, D12 (PROTOCOL.md Decisions, "Panel build").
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
const chipsOn = (t, key) => t.g.chips.filter(c => c.key === key).length;
// Through the betting with a plan, the dealer's steal (first stealable chip) and the flip, every late chip passed → reveal
function toReveal(t, betFor) {
  for (const p of t.active()) { const k = betFor(p); if (k) t.do({ type: 'bet', pid: p.id, chips: k }); }
  if (t.g.phase === 'bets') t.tick(E.BETS_MS + E.MORE_MS + 1);
  t.beat();
  if (t.g.phase === 'steal') { t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id }); t.next('stolen'); }
  if (t.g.phase === 'flip' && !t.g.flipped) t.next('flip');
  t.beat();
  if (t.g.phase === 'late') { for (const p of t.active()) if (E._.chipsLeft(t.g, p.id) && !t.g.lateDone[p.id]) t.do({ type: 'pass', pid: p.id }); }
  if (t.g.phase === 'late') t.tick(E.LATE_MS + 1);
  assert.equal(t.g.phase, 'reveal');
}
// Frame caption `key` on the reveal/scores screen: every other active player taps Bravo
function frame(t, key) {
  const c = t.g.captions.find(x => x.key === key);
  for (const p of t.active()) if (p.id !== c.authorId) t.do({ type: 'bravo', pid: p.id, key, on: true });
  assert.ok(c.framed, 'framed');
}

/* ── B3: reveal order ── */
test('B3: the reveal runs fakes by chips ascending (ties keep list order), the most-fooled fake right before the real one', () => {
  const t = tableWhere(faceDownIsFake, { n: 5 });
  const [nick, sam, dana, lee, max] = t.pids;
  t.next('read');
  // Sam's fake gets three chips, Dana's one, Lee's and Max's none; the real one gets Nick's two
  const plan = { [nick]: [t.realKey(), t.realKey()], [sam]: [fakeBy(t, 2)], [dana]: [fakeBy(t, 1)], [lee]: [fakeBy(t, 1)], [max]: [fakeBy(t, 1)] };
  toReveal(t, (p) => plan[p.id]);
  const order = t.g.revealOrder.map(k => t.g.captions.find(c => c.key === k));
  assert.equal(order[order.length - 1].authorId, 'real');
  const fakes = order.slice(0, -1);
  const counts = fakes.map(c => chipsOn(t, c.key));
  for (let i = 1; i < counts.length; i++) assert.ok(counts[i - 1] <= counts[i], `ascending: ${counts}`);
  assert.equal(fakes[fakes.length - 1].authorId, sam, 'the most-fooled fake is last among the fakes');
  // a tie (Lee's and Max's zero-chip fakes) keeps the list order
  const zeros = fakes.filter(c => chipsOn(t, c.key) === 0).map(c => t.g.captions.indexOf(c));
  assert.deepEqual(zeros, zeros.slice().sort((a, b) => a - b));
  // the view's step follows the order, not the list
  const steps = [];
  while (t.g.phase === 'reveal') { steps.push(t.g.step); t.next(`reveal:${t.g.step}`); }
  assert.deepEqual(steps, order.map(c => t.g.captions.indexOf(c)));
});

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
  u.tick(E.BETS_MS + 1); u.beat(); if (u.g.phase === 'flip') u.next('flip'); u.beat();
  if (u.g.phase === 'late') assert.equal(u.g.clockEnd, u.now + E.LATE_MS);   // the late clock is unchanged
  assert.equal(u.view(u.pid(0)).betsMs, null);                      // only in bets
});

/* ── B2: one tap after the steal ── */
test('B2: next from stolen flips (stolen → flip beat → late/reveal); it is refused inside the 2.5 s hold; move_on is not held', () => {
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
  assert.deepEqual(E.nextDeadline(t.g, t.now), { at: t.now + E.BEAT_FLIP_MS, action: { type: 'clock_end', which: 'beat' } });
  t.do({ type: 'next', pid: t.dealer, from: 'flip' });              // a stale flip tap: ignored, no error, nothing changes
  assert.equal(t.g.changed, false);
  t.beat();
  assert.ok(t.g.phase === 'late' || t.g.phase === 'reveal');
  // the dealer away: the mover's move_on from stolen flips at once (no hold)
  const u = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam] = u.pids;
  u.next('read');
  for (const p of u.active()) u.do({ type: 'bet', pid: p.id, chips: [u.fakeKeyNotBy(p.id)] });
  u.beat();
  u.do({ type: 'steal', pid: nick, chipId: u.g.chips.find(c => c.ownerId !== nick).id });
  u.do({ type: 'disconnect', pid: nick });
  u.tick(E.DEALER_AWAY_MS + 1);
  assert.equal(u.g.phase, 'stolen');
  u.do({ type: 'move_on', pid: u.view(sam).moverId });
  assert.equal(u.g.phase, 'flip'); assert.equal(u.g.flipped, true);
});

/* ── B1: the flip is silent; wasFaceDown on the reveal ── */
test('B1: no line at the flip; captions[].wasFaceDown is true on the face-down real caption from its reveal step only', () => {
  const t = tableWhere(faceDownIsReal, { n: 3 });
  t.next('read');
  for (const p of t.active()) t.do({ type: 'bet', pid: p.id, chips: [t.fakeKeyNotBy(p.id)] });
  t.tick(E.BETS_MS + E.MORE_MS + 1); t.beat();
  if (t.g.phase === 'steal') { t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id }); }
  const before = t.g.message && t.g.message.text;
  if (t.g.phase === 'stolen') t.next('stolen'); else t.next('flip');
  assert.ok(t.g.flipped);
  assert.equal(t.g.message && t.g.message.text, before);
  assert.notEqual(before, 'The Closed Caption was the real one.');
  t.beat();
  if (t.g.phase === 'late') { for (const p of t.active()) if (E._.chipsLeft(t.g, p.id) && !t.g.lateDone[p.id]) t.do({ type: 'pass', pid: p.id }); }
  if (t.g.phase === 'late') t.tick(E.LATE_MS + 1);
  assert.equal(t.g.phase, 'reveal');
  const realKey = t.realKey();
  const v = () => t.view(t.pid(0)).captions.find(c => c.key === realKey);
  while (!v().revealed) { assert.equal(v().wasFaceDown, false); t.next(`reveal:${t.g.step}`); }
  assert.equal(v().wasFaceDown, true);
  assert.equal(v().real, true);
  for (const c of t.view(t.pid(0)).captions) if (c.key !== realKey) assert.equal(c.wasFaceDown, false);
  // a face-up real caption never carries it
  const u = tableWhere(faceDownIsFake, { n: 3 });
  u.next('read');
  toReveal(u, (p) => [u.fakeKeyNotBy(p.id)]);
  u.revealAll();
  for (const c of u.view(u.pid(0)).captions) assert.equal(c.wasFaceDown, false);
});

/* ── B9(a): fooled per caption ── */
test('B9(a)/C32: captions[].fooled is the people a fake fooled from its reveal onward (fooledChips the chips), 0 before and 0 on the real one', () => {
  const t = tableWhere(faceDownIsFake, { n: 4 });
  const [nick, sam, dana, lee] = t.pids;
  t.next('read');
  const plan = { [nick]: [fakeBy(t, 1), fakeBy(t, 1)], [sam]: [t.realKey()], [dana]: [fakeBy(t, 1)], [lee]: [fakeBy(t, 2)] };
  toReveal(t, (p) => plan[p.id]);
  const samKey = fakeBy(t, 1);
  const vf = (key) => t.view(nick).captions.find(c => c.key === key).fooled;
  const vc = (key) => t.view(nick).captions.find(c => c.key === key).fooledChips;
  if (!t.g.captions.find(c => c.key === samKey).revealed) { assert.equal(vf(samKey), 0); assert.equal(vc(samKey), 0); }
  t.revealAll();
  assert.equal(vf(samKey), 2);                       // C32: Nick and Dana — two people, though Nick put two chips there
  assert.equal(vc(samKey), 3);                       // the chips: Nick's two and Dana's one (one may now be the dealer's by the steal; it still counts)
  assert.equal(vf(fakeBy(t, 2)), 1);
  assert.equal(vf(t.realKey()), 0); assert.equal(vc(t.realKey()), 0);
  assert.equal(vf(fakeBy(t, 3)), 0);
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

/* ── B31: one framed caption is the Caption of the Night ── */
test('B31: with exactly one framed caption nightWinners is set from the ending’s start, no vote opens, finale_vote is refused; zero framed → none', () => {
  const t = new Table({ n: 3, seed: 'b31', settings: { length: 'once' } });
  t.start();
  let framedKey = null;
  playRound(t, { onReveal: (t) => { t.revealAll(); const c = t.g.captions.find(x => x.authorId !== 'real' && x.revealed); frame(t, c.key); framedKey = c.key; } });
  assert.equal(t.g.framedTonight.length, 1);
  assert.deepEqual(t.g.framedTonight[0].table.length, 2);           // B29: the other two
  while (t.g.phase !== 'ending') { t.next('scores'); if (t.g.phase === 'write') playRound(t); }
  let v = t.view(t.pid(0)).ending;
  assert.equal(v.nightWinners.length, 1);
  assert.equal(v.nightWinner.caption, t.g.framedTonight[0].caption);
  assert.equal(v.voteOpen, false);
  t.next('ending:0', t.host); t.next('ending:1', t.host);
  assert.equal(t.g.step, 2);                                           // the framed step still shows
  v = t.view(t.pid(0)).ending;
  assert.equal(v.voteOpen, false);
  assert.equal(v.framed[0].votes, 0);
  const other = t.pids.find(p => p !== t.g.framedTonight[0].authorId);
  t.do({ type: 'finale_vote', pid: other, cartoonId: t.g.framedTonight[0].cartoonId, caption: t.g.framedTonight[0].caption }, { expectError: true });
  assert.equal(t.g.error, 'Only one to choose from.');
  t.next('ending:2', t.host);
  assert.equal(t.g.step, 3);
  v = t.view(t.pid(0)).ending;
  assert.deepEqual(v.nightWinners.map(w => w.caption), [t.g.framedTonight[0].caption]);
  assert.deepEqual(v.nightWinner.table, t.g.framedTonight[0].table);
  // zero framed: nothing
  const u = new Table({ n: 3, seed: 'b31z', settings: { length: 'once' } });
  playGame(u);
  assert.deepEqual(u.view(u.pid(0)).ending.nightWinners, []);
  assert.equal(u.view(u.pid(0)).ending.nightWinner, null);
});

/* ── B29: the table on the credit, persisted ── */
test('B29: framed entries carry table (the other seated players’ display names) and at; the Gallery store keeps table', () => {
  const t = new Table({ n: 4, seed: 'b29', settings: { length: 'once' } });
  t.start();
  playRound(t, { onReveal: (t) => { t.revealAll(); const c = t.g.captions.find(x => x.authorId !== 'real' && x.revealed); frame(t, c.key); } });
  const f = t.g.framedTonight[0];
  const writer = t.g.players.find(p => p.id === f.authorId);
  const others = t.g.players.filter(p => p.id !== f.authorId).map(p => p.displayName);
  assert.deepEqual(f.table, others);
  assert.ok(!f.table.includes(writer.displayName));
  assert.equal(f.at, t.now);
  // in the view, from the ending on
  while (t.g.phase !== 'ending') { t.next('scores'); if (t.g.phase === 'write') playRound(t); }
  const v = t.view(t.pid(0)).ending;
  assert.deepEqual(v.framed[0].table, others);
  assert.equal(v.framed[0].at, f.at);
  assert.deepEqual(v.nightWinners[0].table, others);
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
test('B16: after play_again the lobby view carries lastGame (winner names, the Caption of the Night or null); gone at Start', () => {
  const t = new Table({ n: 3, seed: 'b16', settings: { length: 'once' } });
  t.start();
  playRound(t, { onReveal: (t) => { t.revealAll(); const c = t.g.captions.find(x => x.authorId !== 'real' && x.revealed); frame(t, c.key); } });
  while (t.g.phase !== 'ending') { t.next('scores'); if (t.g.phase === 'write') playRound(t); }
  assert.equal(t.view(t.pid(0)).lastGame, null);
  const winners = t.g.ending.winnerIds.map(id => t.g.players.find(p => p.id === id).displayName);
  const night = t.g.ending.nightWinner || t.g.ending.nightWinners[0];
  t.do({ type: 'play_again', pid: t.host });
  const lg = t.view(t.pid(1)).lastGame;
  assert.deepEqual(lg.winnerNames, winners);
  assert.equal(lg.nightWinner.author, night.author);
  assert.equal(lg.nightWinner.caption, night.caption);
  t.start();
  assert.equal(t.view(t.pid(0)).lastGame, null);
  // no framed caption: nightWinner null; a first lobby: lastGame null
  const u = new Table({ n: 3, seed: 'b16b', settings: { length: 'once' } });
  assert.equal(u.view(u.pid(0)).lastGame, null);
  playGame(u);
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
    u.beat();
    if (u.g.phase === 'steal') { u.do({ type: 'steal', pid: u.dealer, chipId: u.g.chips.find(c => c.ownerId !== u.dealer).id }); u.next('stolen'); }
    if (u.g.phase === 'flip' && !u.g.flipped) u.next('flip');
    u.beat();
    if (u.g.phase === 'late') { for (const p of u.active()) if (E._.chipsLeft(u.g, p.id) && !u.g.lateDone[p.id]) u.do({ type: 'pass', pid: p.id }); }
    u.revealAll(); u.next('scores');
  }
  const st = u.view(u.pid(0)).ending.standings;
  assert.equal(st.find(s => s.pid === u.pid(3)).best, null);
  assert.ok(st.filter(s => s.pid !== u.pid(3)).every(s => s.best && typeof s.best.caption === 'string'));
  // a new game starts over
  t.do({ type: 'play_again', pid: t.host });
  assert.deepEqual(t.g.best, {});
});
