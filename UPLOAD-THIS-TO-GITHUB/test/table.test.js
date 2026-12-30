// test/table.test.js — who deals and how often, rounds that could have frozen, who hosts, seats and colors, skips, stale taps,
// and what the other phones may know (the sweep of Dec 29; PROTOCOL.md Decisions, "One framed a night, and the sweep's rules").
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const { Table, playRound, playGame, playOut, atVote, oneTwo } = require('./sim');

const MIN = 60000;
const color = (t, pid) => t.g.players.find(p => p.id === pid).color;
const row = (t, pid, by = t.pid(0)) => t.view(by).players.find(p => p.id === pid);
const hosted = (n, seat, opts = {}) => { const t = new Table({ n, ...opts }); t.g.hostId = t.pid(seat); return t; };

/* ── the deal ── */
test('deal: whoever hosts, everyone deals exactly once in "once around" and twice in "twice around", with phones off 2+ minutes at the Next tap', () => {
  let s = 7; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let n = 3; n <= 8; n++) for (let seat = 0; seat < n; seat++) for (const [length, laps] of [['once', 1], ['twice', 2]]) {
    const t = hosted(n, seat, { seed: `deal${n}${seat}${length}`, settings: { length } });
    t.start();
    assert.equal(t.dealer, t.pid(seat), 'the host deals first');
    const dealt = [];
    while (t.g.phase !== 'ending') {
      dealt.push(t.dealer);
      assert.ok(dealt.length <= n * laps, 'too many rounds');
      playRound(t);
      // some phones go dark in the reveal, the dealer's among them now and then, and are off two to ten minutes when the tap comes
      const off = t.pids.filter(() => rnd() < 0.35).slice(0, n - 1);
      for (const pid of off) t.do({ type: 'disconnect', pid });
      t.tick(E.DEALER_AWAY_MS + Math.floor(rnd() * 8 * MIN));
      const v = t.view(t.pids.find(p => !off.includes(p))), last = v.lastRound, next = v.nextDealerId;
      if (off.includes(t.dealer)) t.do({ type: 'move_on', pid: v.moverId, from: 'scores' }); else t.next('scores');
      assert.equal(t.g.phase === 'ending', last, 'the scores screen said so');
      if (!last) assert.equal(t.dealer, next, 'and named the next dealer');
      for (const pid of off) t.do({ type: 'connect', pid });
    }
    assert.deepEqual(t.pids.map(p => dealt.filter(d => d === p).length), Array(n).fill(laps), `${n} players, host in seat ${seat}, ${length}`);
    assert.deepEqual(t.g.players.map(p => p.deals), Array(n).fill(laps));
  }
});

test('deal: a phone off 2+ minutes is passed over while someone else has a turn left, then gets it; a shorter absence changes nothing', () => {
  const t = new Table({ n: 4, seed: 'over', settings: { length: 'once' } });
  const [nick, sam, dana, lee] = t.pids, dealt = [];
  t.start();
  const round = (off, ms) => { dealt.push(t.dealer); playRound(t); if (off) t.do({ type: 'disconnect', pid: off }); t.tick(ms || 0); t.next('scores'); if (off) t.do({ type: 'connect', pid: off }); };
  round(sam, E.DEALER_AWAY_MS); round(lee, E.DEALER_AWAY_MS - 1); round(); round();
  assert.deepEqual(dealt, [nick, dana, lee, sam]);
  assert.equal(t.g.phase, 'ending');
  // the only one left with a turn deals even though their phone is off: the lap never ends early
  const u = new Table({ n: 3, seed: 'over2', settings: { length: 'once' } });
  u.start(); playRound(u); u.next('scores'); playRound(u);
  u.do({ type: 'disconnect', pid: u.pid(2) }); u.tick(5 * MIN);
  assert.equal(u.view(u.pid(0)).lastRound, false); assert.equal(u.view(u.pid(0)).nextDealerId, u.pid(2));
  u.next('scores');
  assert.equal(u.dealer, u.pid(2));
  for (const i of [0, 1]) u.do({ type: 'caption', pid: u.pid(i), text: `Fake ${i}.` });
  assert.equal(u.g.phase, 'read');
  assert.equal(u.view(u.pid(0)).dealerAway, true, 'and the table may move on without them');
});

test('deal: late joiners start level with the laps already dealt; a leaver’s turn is dropped', () => {
  const t = new Table({ n: 3, seed: 'lap', settings: { length: 'twice' } });
  const dealt = [];
  t.start();
  const round = () => { dealt.push(t.dealer); playRound(t); t.next('scores'); };
  round();
  const kim = t.join('Kim');                             // in the first lap: two turns, like everyone
  assert.equal(t.g.players[3].deals, 0);
  while (t.g.lap === 1) round();
  const joe = t.join('Joe');                             // in the second: one
  assert.equal(t.g.players[4].deals, 1);
  round();
  t.do({ type: 'leave', pid: t.pid(2) });                // Dana, one turn dealt
  while (t.g.phase !== 'ending') round();
  const times = (p) => dealt.filter(d => d === p).length;
  assert.deepEqual([t.pid(0), t.pid(1), t.pid(2), kim, joe].map(times), [2, 2, 1, 2, 1]);
});

/* ── a round nobody could write ── */
test('a break: everyone away past 15 minutes and back finds the same table, whoever is first, in every step', () => {
  const at = (phase) => {
    const t = new Table({ n: 4, seed: 'break ' + phase, settings: { timer: 60, length: 'once' } });
    t.start(); if (phase === 'write') { t.do({ type: 'caption', pid: t.pid(1), text: 'Kept.' }); return t; }
    if (phase === 'bets') { t.writeAll(); t.next('read'); t.do({ type: 'bet', pid: t.pid(1), chips: [t.fakeKeyNotBy(t.pid(1))] }); return t; }
    playRound(t); if (phase === 'write 2') t.next('scores'); return t;
  };
  for (const phase of ['write', 'bets', 'scores', 'write 2']) {
    const t = at(phase), was = t.g.phase, round = t.g.round, card = t.g.cartoon.id, dealer = t.dealer, host = t.host;
    for (const p of t.pids) { t.do({ type: 'disconnect', pid: p }); t.tick(2000); }
    t.tick(E.GONE_MS + 30 * MIN);
    assert.ok(t.g.players.every(p => !p.gone), 'nobody is gone from an empty table');
    t.do({ type: 'connect', pid: t.pid(2) }); t.tick(20000);
    for (const i of [0, 1, 3]) t.do({ type: 'connect', pid: t.pid(i) });
    assert.equal(t.g.players.length, 4); assert.equal(t.g.round, round); assert.equal(t.g.cartoon.id, card, phase);
    assert.equal(t.dealer, dealer); assert.equal(t.host, host);
    assert.ok(t.g.players.every(p => p.fromRound <= round), 'and everyone is still in the round');
    if (phase === 'write') assert.equal(t.g.subs[t.pid(1)], 'Kept.');
    if (was !== 'bets') assert.equal(t.g.phase, was);
    if (phase === 'scores') { t.next('scores'); assert.equal(t.g.phase, 'write'); }
  }
  // someone off long before the rest is not waited on afresh: the empty time counts for nobody, the time before it does
  const u = new Table({ n: 4, seed: 'early leaver', settings: { timer: 0 } }); u.start();
  u.do({ type: 'disconnect', pid: u.pid(3) }); u.tick(10 * MIN);
  for (const i of [0, 1, 2]) u.do({ type: 'disconnect', pid: u.pid(i) });
  u.tick(60 * MIN); u.do({ type: 'connect', pid: u.pid(0) });
  assert.equal(u.g.players[3].gone, false); u.tick(5 * MIN); assert.equal(u.g.players[3].gone, true); assert.equal(u.g.players[1].gone, false);
});
test('writing: one caption beside phones that are off is kept: the clock runs on, then stops, and starts again when one is back', () => {
  const t = new Table({ n: 3, seed: 'dark', settings: { timer: 120 } });
  t.start(); const card = t.g.cartoon.id;
  for (const i of [1, 2]) t.do({ type: 'disconnect', pid: t.pid(i) });
  t.do({ type: 'caption', pid: t.pid(0), text: 'Mine.' });
  t.tick(E.AWAY_WAIT_WRITE_MS + 1); assert.equal(t.g.phase, 'write'); assert.equal(t.g.cartoon.id, card);
  t.tick(120000); assert.equal(t.g.cartoon.id, card, 'no cartoon is spent'); assert.equal(t.g.subs[t.pid(0)], 'Mine.');
  assert.equal(t.view(t.pid(0)).timerPaused, true);
  t.do({ type: 'connect', pid: t.pid(1) }); assert.equal(t.g.timerEnd, t.now + 120000);
  t.do({ type: 'caption', pid: t.pid(1), text: 'And mine.' });
  assert.equal(t.g.phase, 'read');
  // no timer: the same, and when the others are gone for good the one who is left plays on
  const u = new Table({ n: 3, seed: 'dark2', settings: { timer: 0 } }); u.start();
  for (const i of [1, 2]) u.do({ type: 'disconnect', pid: u.pid(i) });
  u.do({ type: 'caption', pid: u.pid(0), text: 'Mine.' }); u.tick(5 * MIN); assert.equal(u.g.phase, 'write');
  u.tick(10 * MIN); assert.equal(u.g.phase, 'read');
});
test('writing: a table on a break spends one cartoon, not the deck; the clock starts again with the first word or skip', () => {
  for (const wake of ['caption', 'skip']) {
    const t = new Table({ n: 3, seed: 'dinner' + wake, settings: { timer: 60 } });
    t.start(); t.tick(60 * MIN);
    assert.equal(t.g.usedCardIds.length, 2); assert.equal(t.view(t.pid(0)).timerPaused, true);
    t.do(wake === 'skip' ? { type: 'skip', pid: t.pid(1), on: true } : { type: 'caption', pid: t.pid(1), text: 'Back.' });
    assert.equal(t.g.timerEnd, t.now + MIN); assert.equal(t.view(t.pid(0)).timerPaused, false);
  }
});
test('leaving and coming back never pays: no more points than were left with, no second turn to deal', () => {
  const t = new Table({ n: 4, seed: 'rejoin', settings: { length: 'once' } });
  t.start(); playRound(t);
  t.g.players.forEach((p, i) => { p.score = [2, 18, 15, 12][i]; });
  t.do({ type: 'leave', pid: t.pid(0) });
  const back = t.join('nick');
  const p = t.g.players.find(x => x.id === back);
  assert.equal(p.score, 2); assert.equal(p.deals, 1);
  const kim = t.join('Kim'); assert.equal(t.g.players.find(x => x.id === kim).score, 2);
});
test('rating: someone who only sat out the last round is not rated for it', () => {
  const t = new Table({ n: 3, seed: 'late rate', settings: { length: 'to20' } });
  t.start(); const kim = t.join('Kim'); t.g.players[0].score = 25;
  playRound(t); t.next('scores');
  assert.equal(t.g.phase, 'ending');
  assert.ok(t.g.ending.standings.some(s => s.pid === kim)); assert.ok(!t.g.ending.verdicts.some(v => v.pid === kim));
});
test('writing: only late joiners left: they are dealt in at once, and the round can be written', () => {
  const t = new Table({ n: 3, seed: 'late only', settings: { length: 'once' } });
  t.start();
  const kim = t.join('Kim'), joe = t.join('Joe');
  t.do({ type: 'caption', pid: kim, text: 'Me too.' }, { expectError: true });
  assert.equal(t.g.error, 'You join in the next round.');
  t.do({ type: 'leave', pid: t.pid(0) }); t.do({ type: 'leave', pid: t.pid(1) });
  assert.equal(t.g.round, 1);
  t.do({ type: 'leave', pid: t.pid(2) });
  assert.equal(t.g.message.text, 'New cartoon. Everyone is in.');
  assert.equal(t.dealer, kim); assert.equal(t.host, kim);
  t.do({ type: 'caption', pid: kim, text: 'Me first.' }); t.do({ type: 'caption', pid: joe, text: 'Me second.' });
  assert.equal(t.g.phase, 'read');
  t.next('read'); assert.equal(t.g.phase, 'bets');
});

/* ── housekeeping ── */
test('settle: what has come due is done after a refused tap too, and counts as a change', () => {
  const t = new Table({ n: 4, seed: 'settle' });
  t.start();
  t.do({ type: 'disconnect', pid: t.pid(3) });
  t.now += E.GONE_MS;                                    // no timer has fired
  t.do({ type: 'nonsense' }, { expectError: true });
  assert.equal(t.g.changed, false, 'an unknown action touches nothing');
  t.do({ type: 'steal', pid: t.pid(1), chipId: 'x' }, { expectError: true });
  assert.equal(t.g.error, 'No chip to take now.');
  assert.equal(t.g.changed, true); assert.equal(t.g.players[3].gone, true);
  t.do({ type: 'steal', pid: t.pid(1), chipId: 'x' }, { expectError: true });
  assert.equal(t.g.changed, false, 'and once');
});

test('quiet: "phone has gone quiet" is said of a phone that is off, never of someone who left', () => {
  const t = new Table({ n: 4, seed: 'quiet' });
  t.g.hostId = t.pid(1); t.start(); t.g.hostId = t.pid(0);   // Sam deals, Nick hosts
  t.writeAll();
  t.do({ type: 'leave', pid: t.pid(1) });
  assert.equal(t.g.message.text, 'Sam has left the table.');
  assert.equal(t.view(t.pid(0)).dealerAway, true); assert.equal(t.view(t.pid(0)).moverId, t.pid(0));
  t.tick(E.DEALER_AWAY_MS); assert.equal(t.g.message.text, 'Sam has left the table.');
  const u = new Table({ n: 4, seed: 'quiet' });
  u.start(); u.writeAll(); u.do({ type: 'disconnect', pid: u.pid(0) }); u.tick(E.DEALER_AWAY_MS);
  assert.equal(u.g.message.text, 'Nick’s phone has gone quiet.');
});

test('host: in the lobby and on the last screen the next phone that is on hosts after 60 s; nowhere else before 15 minutes', () => {
  const lobby = new Table({ n: 3, seed: 'host' });
  const last = atVote({ n: 3, seed: 'host2' }, oneTwo); last.tick(E.VOTE_MS); last.next('ending:2', last.host);
  for (const t of [lobby, last]) {
    const [nick, sam, dana] = t.pids;
    t.do({ type: 'disconnect', pid: sam }); t.do({ type: 'disconnect', pid: nick });
    assert.deepEqual(E.nextDeadline(t.g, t.now), { at: t.now + E.HOST_AWAY_MS, action: { type: 'tick' } });
    t.tick(E.HOST_AWAY_MS - 1); assert.equal(t.host, nick);
    t.tick(1); assert.equal(t.host, dana, 'the first one that is on');
    t.do({ type: 'connect', pid: sam }); assert.equal(t.host, dana, 'and it stays there');
    t.do({ type: 'connect', pid: nick }); assert.equal(t.host, nick, 'until the host is back: Dana only stood in');
    assert.equal(t.g.players.length, 3);
    t.do({ type: t.g.phase === 'lobby' ? 'start' : 'play_again', pid: nick });
  }
  // with every phone off, nobody: the first one back takes over if the host is still off
  const u = new Table({ n: 3, seed: 'host3' });
  for (const p of u.pids) u.do({ type: 'disconnect', pid: p });
  u.tick(2 * MIN); assert.equal(u.host, u.pid(0));
  u.do({ type: 'connect', pid: u.pid(1) }); assert.equal(u.host, u.pid(1));
  // mid-game the host is not needed: 15 minutes
  const w = new Table({ n: 3, seed: 'host4' }); w.start();
  w.do({ type: 'disconnect', pid: w.pid(0) });
  w.tick(E.GONE_MS - 1); assert.equal(w.host, w.pid(0)); w.tick(1); assert.equal(w.host, w.pid(1));
});

test('colors: a seat that left gives its color back; no two seated players ever share one', () => {
  const t = new Table({ n: 8, seed: 'colors' });
  t.start();
  const was = color(t, t.pid(2));
  t.do({ type: 'leave', pid: t.pid(2) });
  const joe = t.join('New');
  assert.equal(color(t, joe), was);
  t.do({ type: 'leave', pid: t.pid(5) }); t.do({ type: 'leave', pid: joe }); t.join('Newer'); t.join('Newest');
  const here = t.g.players.filter(p => !p.gone);
  assert.equal(here.length, 8); assert.equal(new Set(here.map(p => p.color)).size, 8);
});

test('skips: only the people in the round count, and someone leaving can complete it', () => {
  const t = new Table({ n: 5, seed: 'skips' });
  t.start();
  const [nick, sam, dana, lee, max] = t.pids, card = t.g.cartoon.id;
  t.do({ type: 'skip', pid: nick, on: true }); t.do({ type: 'skip', pid: sam, on: true });
  assert.deepEqual([t.view(nick).skipVotes, t.view(nick).skipNeeded], [2, 3]);
  const kim = t.join('Kim');                             // sits this one out: neither a vote nor a head to count
  t.do({ type: 'skip', pid: kim, on: true }, { expectError: true });
  assert.equal(t.view(nick).skipNeeded, 3);
  t.do({ type: 'leave', pid: sam });                     // takes the vote along: one of four, two needed
  assert.deepEqual([t.view(nick).skipVotes, t.view(nick).skipNeeded, t.g.cartoon.id], [1, 2, card]);
  t.do({ type: 'leave', pid: dana });                    // one of three: still two
  assert.equal(t.g.cartoon.id, card);
  t.do({ type: 'leave', pid: lee });                     // one of two: half is enough
  assert.notEqual(t.g.cartoon.id, card);
  assert.equal(t.g.message.text, 'The table skipped that one.');
  assert.equal(t.g.round, 1); assert.deepEqual(t.g.skips, []);
  assert.ok(t.g.players.find(p => p.id === max));
});

/* ── taps meant for something else ── */
test('stale: a caption or a skip for another cartoon is ignored without an error, whatever the phase', () => {
  const t = new Table({ n: 4, seed: 'stale' });
  t.start();
  const old = t.g.cartoon.id;
  t.do({ type: 'skip', pid: t.pid(0), on: true, cartoonId: old }); t.do({ type: 'skip', pid: t.pid(1), on: true, cartoonId: old });
  assert.notEqual(t.g.cartoon.id, old);
  const same = (a) => { t.do(a); assert.equal(t.g.changed, false); };
  same({ type: 'caption', pid: t.pid(2), text: 'For the last one.', cartoonId: old });
  same({ type: 'skip', pid: t.pid(2), on: true, cartoonId: old });
  assert.deepEqual([t.g.subs, t.g.skips], [{}, []]);
  t.do({ type: 'caption', pid: t.pid(2), text: 'For this one.', cartoonId: t.g.cartoon.id });
  assert.ok(t.g.subs[t.pid(2)]);
  for (const p of [0, 1, 3]) t.do({ type: 'caption', pid: t.pid(p), text: `Fake ${p}.` });   // no cartoonId: as before
  assert.equal(t.g.phase, 'read');
  same({ type: 'caption', pid: t.pid(2), text: 'Late.', cartoonId: old });
  t.do({ type: 'caption', pid: t.pid(2), text: 'Late.', cartoonId: t.g.cartoon.id }, { expectError: true });
  assert.equal(t.g.error, 'The writing is over.');
});
test('stale: move_on from another step is ignored without an error, in the ending too', () => {
  const t = new Table({ n: 4, seed: 'mover' });
  t.start(); t.writeAll();
  const [nick, sam] = t.pids;
  t.do({ type: 'move_on', pid: sam, from: 'read' }, { expectError: true });
  assert.equal(t.g.error, 'The dealer is here.');
  t.do({ type: 'move_on', pid: sam, from: 'scores' }); assert.equal(t.g.changed, false);
  t.do({ type: 'disconnect', pid: nick }); t.tick(E.DEALER_AWAY_MS);
  t.do({ type: 'move_on', pid: sam, from: 'read' }); assert.equal(t.g.phase, 'bets');
  t.do({ type: 'move_on', pid: sam, from: 'read' }); assert.equal(t.g.phase, 'bets'); assert.equal(t.g.changed, false);
  const u = new Table({ n: 3, seed: 'mover2', settings: { length: 'once' } });
  playGame(u); u.do({ type: 'disconnect', pid: u.host }); u.tick(E.DEALER_AWAY_MS);
  u.do({ type: 'move_on', pid: u.pid(1), from: 'ending:0' }); u.do({ type: 'move_on', pid: u.pid(1), from: 'ending:0' });
  assert.equal(u.g.step, 1);
});

/* ── the view ── */
test('view: how many chips the others placed is secret until the drop; your own count is yours', () => {
  const t = new Table({ n: 3, seed: 'secret' });
  t.start(); t.writeAll(); t.next('read');
  const [nick, sam, dana] = t.pids;
  t.do({ type: 'bet', pid: nick, chips: [t.fakeKeyNotBy(nick), t.fakeKeyNotBy(nick)] });
  t.do({ type: 'bet', pid: sam, chips: [t.fakeKeyNotBy(sam)] });
  const left = (by) => t.pids.map(p => row(t, p, by).chipsLeft);
  assert.deepEqual([left(nick), left(sam), left(dana)], [[0, 2, 2], [2, 1, 2], [2, 2, 2]]);
  assert.deepEqual(t.view(dana).players.map(p => p.placed), [true, true, false]);
  t.do({ type: 'bet', pid: dana, chips: [t.fakeKeyNotBy(dana)] });
  assert.equal(t.g.phase, 'drop');
  assert.deepEqual(left(dana), [0, 1, 1]);
});

test('view: the title comes with the real caption, never before', () => {
  const t = new Table({ n: 3, seed: 'title' });
  t.start();
  const title = t.g.cartoon.title;
  assert.ok(title);
  const hidden = () => { for (const v of t.views()) { assert.equal(v.cartoon.title, null); } };
  hidden(); t.writeAll(); hidden(); t.next('read'); hidden();
  t.blindBets(p => [t.fakeKeyNotBy(p.id)]); hidden(); t.toClosed(); hidden();
  for (const step of ['closed', 'real', 'votes']) { t.next(step); for (const v of t.views()) assert.equal(v.cartoon.title, title); }
  t.next('scores'); hidden();
});

test('view: `missed` is true at the read, for a player in the round whose caption wasn’t in, and for nobody else', () => {
  const t = new Table({ n: 4, seed: 'missed', settings: { timer: 60 } });
  t.start();
  for (const i of [0, 1]) t.do({ type: 'caption', pid: t.pid(i), text: `Fake ${i}.` });
  const kim = t.join('Kim'), missed = () => [...t.pids, 'p_stranger'].map(p => t.view(p).missed);
  assert.deepEqual(missed(), Array(6).fill(false));
  t.tick(MIN);
  assert.equal(t.g.phase, 'read');
  assert.deepEqual(missed(), [false, false, true, true, false, false], `Kim (${kim}) only just sat down`);
  t.next('read');
  assert.deepEqual(missed(), Array(6).fill(false));
});

/* ── found by the fuzz of Dec 29 ── */
test('career: a phone that slept through the end says hello with its old rating; the room’s own, a game ahead, stands', () => {
  const t = new Table({ n: 3, seed: 'asleep', settings: { length: 'once' } });
  const sam = t.pid(1), career = { rating: 1500, games: 9, seenLines: ['aaaaaa'] };
  t.do({ type: 'connect', pid: sam, career }); t.start();
  for (;;) { playRound(t); if (t.view(sam).lastRound) break; t.next('scores'); }
  t.do({ type: 'disconnect', pid: sam }); t.next('scores'); t.do({ type: 'connect', pid: sam, career });
  const v = t.view(sam).ending.verdicts.find(x => x.pid === sam);
  assert.deepEqual([t.g.players[1].career.rating, t.g.players[1].career.games], [v.rating, 10]);
  for (const k of ['aaaaaa', ...v.lineKeys]) assert.ok(t.g.players[1].career.seenLines.includes(k));
  t.do({ type: 'connect', pid: sam, career: { rating: 1600, games: 12, seenLines: [] } });   // a newer one is taken
  assert.equal(t.g.players[1].career.rating, 1600);
});
test('colors: back after 15 minutes to find the color given away: another one', () => {
  const t = new Table({ n: 4, seed: 'color back' });
  t.start(); t.writeAll();
  t.do({ type: 'disconnect', pid: t.pid(1) }); t.tick(E.GONE_MS);
  const kim = t.join('Kim'); assert.equal(color(t, kim), 1);
  t.do({ type: 'connect', pid: t.pid(1) });
  assert.deepEqual(t.g.players.map(p => p.color), [0, 4, 2, 3, 1]);
});
test('deal: the scores’ "deals next" is corrected on every phone when that phone has been off two minutes', () => {
  const t = new Table({ n: 4, seed: 'next up' });
  t.start(); playRound(t);
  assert.equal(t.view(t.pid(0)).nextDealerId, t.pid(1));
  t.do({ type: 'disconnect', pid: t.pid(1) });
  const d = E.nextDeadline(t.g, t.now);
  assert.deepEqual(d, { at: t.now + E.DEALER_AWAY_MS, action: { type: 'tick' } });
  E.apply(t.g, d.action, t.now = d.at);
  assert.equal(t.g.changed, true); assert.equal(t.view(t.pid(0)).nextDealerId, t.pid(2));
  t.next('scores'); assert.equal(t.dealer, t.pid(2));
});
test('vote: with every phone off (a restart) it waits for the first one back, or for its clock', () => {
  const t = atVote({ n: 4, seed: 'all off' }, oneTwo);
  for (const p of t.pids) t.do({ type: 'disconnect', pid: p });
  t.tick(20000); assert.equal(t.view(t.pid(0)).ending.voteOpen, true);
  for (const p of t.pids) t.do({ type: 'connect', pid: p });
  assert.equal(t.view(t.pid(0)).ending.voteOpen, true);
  t.tick(25000); assert.equal(t.view(t.pid(0)).ending.framed.caption, 'One.');
});

test('host: a phone off in the lobby is only stood in for: it hosts again when it comes back, unless the game has started', () => {
  const t = new Table({ n: 1 }); const nick = t.pid(0);
  t.do({ type: 'disconnect', pid: nick });          // out of the app, sending the invites
  t.tick(61000);
  const sam = t.join('Sam'); t.join('Dana'); t.tick(1);
  assert.equal(t.g.hostId, sam);
  t.do({ type: 'connect', pid: nick });
  assert.equal(t.g.hostId, nick, 'back, and hosting again');
  t.do({ type: 'disconnect', pid: nick }); t.tick(61000);
  assert.equal(t.g.hostId, sam);
  t.do({ type: 'start', pid: sam });
  t.do({ type: 'connect', pid: nick });
  assert.equal(t.g.hostId, sam, 'a game under way keeps the host who started it');
});

/* ── one writer, and the secret last chips (owner, Dec 29) ── */
test('write: with only one fake in, its writer would know the real caption, so a new cartoon is dealt: same round, same dealer', () => {
  for (const n of [3, 5, 8]) {
    const t = new Table({ n, seed: `one${n}`, settings: { timer: 60 } });
    t.start();
    const card = t.g.cartoon.id, dealer = t.dealer;
    t.do({ type: 'caption', pid: t.pid(1), text: 'Only me.' }); t.tick(60001);
    assert.equal(t.g.phase, 'write'); assert.notEqual(t.g.cartoon.id, card);
    assert.equal(t.g.round, 1); assert.equal(t.dealer, dealer); assert.deepEqual(t.g.subs, {});
    assert.equal(t.view(t.pid(0)).message.text, 'Only one wrote. New cartoon.');
    assert.equal(t.view(t.pid(1)).timerEnd, t.g.phaseAt + 60000, 'with a fresh clock');
    // two fakes are enough
    for (const i of [0, 1]) t.do({ type: 'caption', pid: t.pid(i), text: `Fake ${i}.` });
    t.tick(60001);
    assert.equal(t.g.phase, 'read'); assert.equal(t.captions().length, 3);
  }
  // two wrote, one of them the real caption word for word: one fake again
  const u = new Table({ n: 3, seed: 'merged', settings: { timer: 60 } });
  u.start();
  u.do({ type: 'caption', pid: u.pid(0), text: 'A fake.' }); u.do({ type: 'caption', pid: u.pid(1), text: u.g.cartoon.correct }); u.tick(60001);
  assert.equal(u.g.phase, 'write'); assert.equal(u.view(u.pid(0)).message.text, 'Too few captions. New cartoon.');
  // someone alone at the table still plays on
  const w = new Table({ n: 3, seed: 'alone', settings: { timer: 60 } });
  w.start(); w.do({ type: 'leave', pid: w.pid(1) }); w.do({ type: 'leave', pid: w.pid(2) });
  w.do({ type: 'caption', pid: w.pid(0), text: 'Just me.' });
  assert.equal(w.g.phase, 'read');
});
test('late: nobody sees where, or how many, last chips go until the betting closes; then every phone sees them all', () => {
  const t = new Table({ n: 4, seed: 'secret late' });
  t.start(); t.writeAll(); t.next('read');
  const other = (pid, k = 0) => t.captions().filter(c => c.authorId !== pid && !c.alsoBy.includes(pid))[k].key;
  t.do({ type: 'bet', pid: t.pid(1), chips: [other(t.pid(1))] });
  t.do({ type: 'bet', pid: t.pid(2), chips: [other(t.pid(2)), other(t.pid(2))] });
  t.tick(E.BETS_MAX_MS);
  for (let i = 0; i < 8 && t.g.phase !== 'late'; i++) {
    if (t.g.phase === 'drop') t.tick(E.BEAT_DROP_MS);
    else if (t.g.phase === 'steal') t.do({ type: 'steal', pid: t.dealer, chipId: t.g.chips.find(c => c.ownerId !== t.dealer).id });
    else t.next(t.g.phase === 'flip' && t.g.flipped ? 'flipped' : t.g.phase);
  }
  assert.equal(t.g.phase, 'late');
  const board = (pid) => t.view(pid).captions.flatMap(c => c.chips.map(x => x.id)).sort();
  const before = board(t.pid(3)), left = (pid) => t.view(pid).players.map(p => p.chipsLeft);
  const leftBefore = left(t.pid(3));
  assert.deepEqual(leftBefore, [2, 1, 0, 2]);
  t.do({ type: 'bet', pid: t.pid(0), chips: [other(t.pid(0)), other(t.pid(0), 1)] });
  t.do({ type: 'bet', pid: t.pid(1), chips: [other(t.pid(1))] });
  assert.deepEqual(board(t.pid(3)), before); assert.deepEqual(left(t.pid(3)), leftBefore, 'one bet two and one bet one: they look the same');
  assert.deepEqual(t.view(t.pid(3)).players.map(p => p.placed), [true, true, false, false]);
  assert.equal(t.view(t.pid(0)).myBet.chips.length, 2, 'your own you can see');
  assert.equal(left(t.pid(0))[0], 0);
  t.do({ type: 'bet', pid: t.pid(3), chips: [other(t.pid(3))] });
  assert.equal(t.g.phase, 'closed');
  for (const pid of t.pids) assert.equal(board(pid).length, before.length + 4);
});

test('housekeeping: a tick that comes due between an action and the scheduling after it still fires, once', () => {
  const t = new Table({ n: 3, seed: 'lost tick' });
  t.start();
  for (const i of [0, 1]) t.do({ type: 'caption', pid: t.pid(i), text: `Fake ${i}.` });
  t.do({ type: 'disconnect', pid: t.pid(2) });
  const due = t.now + E.AWAY_WAIT_WRITE_MS;
  E.apply(t.g, { type: 'tick' }, due - 1);                       // the last apply was a millisecond too early …
  const d = E.nextDeadline(t.g, due);                            // … and the server schedules a millisecond later
  assert.deepEqual(d, { at: due, action: { type: 'tick' } });
  E.apply(t.g, d.action, due);
  assert.equal(t.g.phase, 'read', 'the table moves on without the phone that is off');
  const n = E.nextDeadline(t.g, due);
  assert.ok(!n || n.at > due, 'and it does not fire again');
});

/* ── the last pass, Dec 29 ── */
test('remove: between or during rounds the host may take out someone whose phone has been off a while; back is back in', () => {
  const t = new Table({ n: 4, seed: 'remove' }); t.start();
  const [nick, sam, dana, lee] = t.pids;
  t.do({ type: 'disconnect', pid: lee });
  assert.equal(t.try({ type: 'remove', by: nick, pid: lee }), 'Lee is here.');               // only just off
  t.tick(E.DEALER_AWAY_MS - 1); assert.equal(t.view(nick).players[3].off, false);
  const d = E.nextDeadline(t.g, t.now); assert.deepEqual(d.action, { type: 'tick' });
  t.beat(); assert.equal(t.g.changed, true, 'the moment is broadcast');
  assert.equal(t.view(nick).players[3].off, true);
  assert.equal(t.try({ type: 'remove', by: sam, pid: lee }), 'Only the host can do that.');
  assert.equal(t.try({ type: 'remove', by: nick, pid: sam }), 'Sam is here.');
  assert.equal(t.try({ type: 'remove', by: nick, pid: nick }), 'The host stays.');
  t.g.players[3].score = 7;
  t.do({ type: 'remove', by: nick, pid: lee });
  assert.equal(t.g.message.text, 'Lee is out of the game.');
  assert.equal(t.view(nick).players[3].gone, true); assert.equal(t.view(nick).players[3].off, false);
  t.do({ type: 'connect', pid: lee });                                                       // the phone was only flat
  assert.equal(t.view(nick).players[3].gone, false); assert.equal(t.g.players[3].score, 7);
  assert.equal(t.view(lee).players[3].sittingOut, false, 'the writing is still open: in it at once');
  void dana;
});
test('remove: the dealer taken out never stops the round; the deal goes on to the next seat', () => {
  const t = new Table({ n: 4, seed: 'remove dealer' }); t.start(); t.writeAll();
  const [nick, sam] = t.pids; assert.equal(t.dealer, nick);
  t.do({ type: 'disconnect', pid: nick }); t.tick(E.GONE_MS); assert.equal(t.host, sam);     // the host changed hands long ago
  t.do({ type: 'connect', pid: nick }); t.do({ type: 'disconnect', pid: nick }); t.tick(E.DEALER_AWAY_MS);
  t.do({ type: 'remove', by: sam, pid: nick });
  assert.equal(t.view(sam).dealerAway, true); t.do({ type: 'move_on', pid: sam }); assert.equal(t.g.phase, 'bets');
});
test('writing: someone back after fifteen minutes is in the round while it is still being written', () => {
  const t = new Table({ n: 4, seed: 'solo', timer: 0 }); t.g.settings.timer = 0; t.start();
  for (const p of t.pids.slice(1)) t.do({ type: 'disconnect', pid: p });
  t.tick(E.GONE_MS + 1); assert.ok(t.g.players.slice(1).every(p => p.gone));
  for (const p of t.pids.slice(1)) t.do({ type: 'connect', pid: p });
  assert.equal(t.active().length, 4);
});
test('a new player who is the first one at an empty table takes nothing from those who were there', () => {
  const t = new Table({ n: 1, seed: 'early guest' }), [nick] = t.pids;
  t.do({ type: 'disconnect', pid: nick }); t.now += 20 * 60000;
  t.do({ type: 'join', pid: 'p_new', name: 'Kim' });
  assert.ok(t.g.players.some(p => p.id === nick)); assert.equal(t.host, 'p_new');            // standing in
  t.do({ type: 'connect', pid: nick }); assert.equal(t.host, nick);
});
test('the grace for a table coming back is given once per absence, not each time the last phone blinks', () => {
  const t = new Table({ n: 3, seed: 'blink' }); t.start(); t.writeAll();
  const [nick, sam, dana] = t.pids; assert.equal(t.dealer, nick);
  t.do({ type: 'disconnect', pid: nick }); t.do({ type: 'disconnect', pid: dana });
  for (let i = 0; i < 4; i++) { t.tick(20000); t.do({ type: 'disconnect', pid: sam }); t.tick(1000); t.do({ type: 'connect', pid: sam }); }
  t.tick(E.BACK_GRACE_MS + E.DEALER_AWAY_MS - 4 * 21000 + 21000);
  assert.equal(t.view(sam).dealerAway, true);
});
test('names: a title or an article keeps the word after it; no trailing full stops; "constructor" is a name', () => {
  const t = new Table({ n: 3, seed: 'names' });
  const show = (names) => { t.g.players.forEach((p, i) => { p.name = names[i]; }); E._.assignDisplayNames(t.g); return t.g.players.map(p => p.displayName); };
  assert.deepEqual(show(['The Dude', 'Dr. Bob', 'Uncle Nick B.']), ['The Dude', 'Dr Bob', 'Uncle Nick']);
  assert.deepEqual(show(['Mary Ann', 'The', 'J.']), ['Mary', 'The', 'J']);
  assert.deepEqual(show(['Uncle Nick', 'Uncle Sam', 'Nick']), ['Uncle Nick', 'Uncle Sam', 'Nick']);
  t.start(); t.do({ type: 'join', pid: 'p_c', name: 'constructor' }); assert.equal(t.g.players[3].score, 0);
});
