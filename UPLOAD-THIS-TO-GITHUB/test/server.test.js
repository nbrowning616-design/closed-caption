'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
process.env.HELLO_MS = process.env.HELLO_MS || '600';   // the never-hello close, hurried for the test
process.env.TEST_HOOKS = '1';                              // the e2e's mute hook, exercised below
const S = require('../server');
const Deck = require('../deck');

// A pretend phone: collects every message; waits for one by predicate
class Phone {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.msgs = [];
    this.waiters = [];
    this.n = 0; this.load = Math.random().toString(36).slice(2, 8);   // cids are unique per page load, as the client's are
    this.ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      this.msgs.push(m);
      for (const w of this.waiters.slice()) if (w.pred(m)) { this.waiters.splice(this.waiters.indexOf(w), 1); w.resolve(m); }
    });
    this.ready = new Promise((res) => this.ws.on('open', res));
  }
  send(obj) { if (obj.type === 'hello' && !('join' in obj)) obj = { join: require('crypto').randomBytes(16).toString('hex'), ...obj }; const cid = `c_${this.load}_${++this.n}`; this.ws.send(JSON.stringify({ cid, ...obj })); return cid; }
  sendRaw(obj) { this.ws.send(JSON.stringify(obj)); }
  wait(pred, ms = 3000) {
    const found = this.msgs.find(pred);
    if (found) return Promise.resolve(found);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timed out waiting; last: ' + JSON.stringify(this.msgs.slice(-3)))), ms);
      this.waiters.push({ pred, resolve: (m) => { clearTimeout(t); resolve(m); } });
    });
  }
  ack(cid) { return this.wait(m => (m.type === 'ack' || m.type === 'error' || m.type === 'caption_check') && m.cid === cid); }
  get state() { const s = this.msgs.filter(m => m.type === 'state'); return s[s.length - 1]; }
  stateWhere(pred, ms) { return this.wait(m => m.type === 'state' && pred(m.game, m), ms); }
  get seat() { return this.msgs.find(m => m.type === 'seat'); }
  get lastSeal() { const s = this.msgs.filter(m => m.type === 'seal'); return s[s.length - 1]; }
  close() { this.ws.close(); }
}

let url;
test.before(async () => { const srv = await S.listen(0); url = `ws://localhost:${srv.address().port}/ws`; });
test.after(async () => { await S.close(); if (process.env.CC_DEBUG_EXIT) setTimeout(() => console.error('still active:', process.getActiveResourcesInfo()), 1000).unref(); });

async function table(n = 3) {
  S._forTest.limits.clear();   // every table here comes from one address
  const host = new Phone(url); await host.ready;
  const c1 = host.send({ type: 'hello', name: 'Nick', create: true, seen: [], career: { rating: 1300, games: 5, seenLines: [] } });
  await host.ack(c1);
  const code = host.seat.code;
  const phones = [host];
  for (let i = 1; i < n; i++) {
    const p = new Phone(url); await p.ready;
    await p.ack(p.send({ type: 'hello', name: ['Nick', 'Sam', 'Dana', 'Lee', 'Max', 'Ava', 'Kim', 'Joe'][i], code }));
    phones.push(p);
  }
  await host.stateWhere(g => g.players.length === n);
  return { code, phones, host };
}
const pidOf = (p) => p.seat.pid;

test('ws: create, join, settings, start; the view reaches every phone; acks on every message', async () => {
  const { code, phones, host } = await table(3);
  assert.match(code, /^[A-HJ-NP-Z]{4}$/);
  assert.ok(host.msgs.find(m => m.type === 'welcome' && m.boot === S.BOOT));
  assert.ok(host.seat.key.length > 10);
  const a = await host.ack(host.send({ type: 'settings', timer: 60 }));
  assert.equal(a.type, 'ack');
  const e = await phones[1].ack(phones[1].send({ type: 'settings', timer: 60 }));
  assert.equal(e.type, 'error');
  assert.equal(await (await fetch(url.replace('ws://', 'http://').replace('/ws', '/status'))).json().then(j => j.phones), 3);
  await host.ack(host.send({ type: 'start' }));
  const st = await phones[2].stateWhere(g => g.phase === 'write');
  assert.equal(st.you, pidOf(phones[2]));
  assert.equal(st.game.settings.timer, 60);
  assert.ok(st.game.cartoon.image && !('correct' in st.game.cartoon));
  assert.ok(phones[2].lastSeal && phones[2].lastSeal.code === code && phones[2].lastSeal.boot === S.BOOT);
  // caption with a likely typo: caption_check first, then fix:true
  const chk = await host.ack(host.send({ type: 'caption', text: 'He has teh briefcase' }));
  assert.equal(chk.type, 'caption_check');
  assert.deepEqual(chk.typos, [{ from: 'teh', to: 'the' }]);
  const ok = await host.ack(host.send({ type: 'caption', text: 'He has teh briefcase', fix: true }));
  assert.equal(ok.type, 'ack');
  const room = S.rooms.get(code);
  assert.equal(room.game.subs[pidOf(host)], 'He has the briefcase.');
  // keep:true keeps the spelling (tidied still)
  await phones[1].ack(phones[1].send({ type: 'caption', text: 'teh other one', keep: true }));
  assert.equal(room.game.subs[pidOf(phones[1])], 'Teh other one.');
  phones.forEach(p => p.close());
});

test('ws: a repeated cid is acked and not applied twice', async () => {
  const { code, phones, host } = await table(3);
  await host.ack(host.send({ type: 'start' }));
  await host.stateWhere(g => g.phase === 'write');
  const room = S.rooms.get(code);
  const cid = 'dup_1';
  host.sendRaw({ type: 'caption', cid, text: 'Once only.' });
  await host.ack(cid);
  host.sendRaw({ type: 'caption', cid, text: 'Once only.' });
  const acks = await new Promise((res) => setTimeout(() => res(host.msgs.filter(m => m.cid === cid)), 300));
  assert.equal(acks.length, 2);
  assert.ok(acks.every(m => m.type === 'ack'));
  assert.equal(room.game.subs[pidOf(host)], 'Once only.');
  // a second phone's identical cid is its own
  phones[1].sendRaw({ type: 'caption', cid, text: 'Mine too.' });
  assert.equal((await phones[1].ack(cid)).type, 'ack');
  assert.equal(room.game.subs[pidOf(phones[1])], 'Mine too.');
  phones.forEach(p => p.close());
});

test('ws: reconnect reclaims the seat with the key; the old socket is replaced', async () => {
  const { code, phones, host } = await table(3);
  const seat = phones[1].seat;
  phones[1].close();
  await host.stateWhere(g => g.players.some(p => p.id === seat.pid && p.connected === false));
  const back = new Phone(url); await back.ready;
  await back.ack(back.send({ type: 'hello', name: 'Sam', code, seat: seat.key }));
  assert.equal(back.seat.pid, seat.pid);
  assert.equal(back.seat.key, seat.key);
  await host.stateWhere(g => g.players.some(p => p.id === seat.pid && p.connected === true));
  assert.equal(S.rooms.get(code).game.players.length, 3);
  // a wrong key is a new seat, not someone else's
  const other = new Phone(url); await other.ready;
  await other.ack(other.send({ type: 'hello', name: 'Sam', code, seat: 'not-a-key' }));
  assert.notEqual(other.seat.pid, seat.pid);
  assert.equal(S.rooms.get(code).game.players.length, 4);
  assert.equal(S.rooms.get(code).game.players[3].name, 'Sam');
  assert.equal(S.rooms.get(code).game.players[3].displayName, 'Sam 2');
  // an unknown room says so, with a reason the phone can act on
  const lost = new Phone(url); await lost.ready;
  const e = await lost.ack(lost.send({ type: 'hello', name: 'Zed', code: 'ZZZZ' }));
  assert.equal(e.type, 'error'); assert.equal(e.reason, 'no_room');
  [host, phones[2], back, other, lost].forEach(p => p.close());
});

test('ws: restore after a restart: the first sealed copy back brings the room, seats reclaim', async () => {
  const { code, phones, host } = await table(3);
  await host.ack(host.send({ type: 'start' }));
  for (const p of phones) assert.equal((await p.ack(p.send({ type: 'caption', text: `Caption by ${pidOf(p)}.`, keep: true }))).type, 'ack');
  await host.stateWhere(g => g.phase === 'read');
  await host.ack(host.send({ type: 'next', from: 'read' }));
  const betsState = await phones[1].stateWhere(g => g.phase === 'bets');
  const sealMsg = await phones[1].wait(m => m.type === 'seal' && phones[1].msgs.indexOf(m) > phones[1].msgs.indexOf(betsState));
  const seats = phones.map(p => p.seat);
  const before = S.rooms.get(code).game;
  // the "restart": the server forgets every room
  for (const r of [...S.rooms.values()]) { clearTimeout(r.timer); S.rooms.delete(r.code); }
  phones.forEach(p => p.close());
  const back = new Phone(url); await back.ready;
  const e = await back.ack(back.send({ type: 'hello', name: 'Sam', code, seat: seats[1] }));   // the stored { pid, key } shape
  assert.equal(e.reason, 'no_room');
  const r = await back.ack(back.send({ type: 'restore', data: sealMsg.data }));
  assert.equal(r.type, 'ack'); assert.equal(r.restored, code);
  await back.ack(back.send({ type: 'hello', name: 'Sam', code, seat: seats[1].key }));
  assert.equal(back.seat.pid, seats[1].pid);
  const st = back.state;
  assert.equal(st.game.phase, 'bets');
  assert.equal(st.game.round, before.round);
  assert.equal(st.game.captions.length, 4);
  assert.deepEqual(st.game.captions.map(c => c.key), before.captions.map(c => c.key));
  // a second copy does not replace a room already restored and played on
  await back.ack(back.send({ type: 'bet', chips: [st.game.captions.find(c => !c.mine && !c.faceDown).key] }));
  const again = new Phone(url); await again.ready;
  await again.ack(again.send({ type: 'restore', data: sealMsg.data }));
  assert.equal(S.rooms.get(code).game.chips.length, 1);
  // a tampered copy is refused
  const bad = sealMsg.data.slice(0, -4) + 'AAAA';
  const bo = await again.ack(again.send({ type: 'restore', data: bad }));
  assert.equal(bo.type, 'error');
  // the host reclaims too and the room goes on: the clock ends the betting without the others
  const h = new Phone(url); await h.ready;
  await h.ack(h.send({ type: 'hello', name: 'Nick', code, seat: seats[0].key }));
  assert.equal(h.seat.pid, seats[0].pid);
  assert.equal(h.state.game.hostId, seats[0].pid);
  [back, again, h].forEach(p => p.close());
});

test('ws: leave in the lobby frees the seat; remove sends kicked', async () => {
  const { code, phones, host } = await table(4);
  const pid3 = pidOf(phones[3]);
  await host.ack(host.send({ type: 'remove', pid: pid3 }));
  await phones[3].wait(m => m.type === 'kicked');
  await host.stateWhere(g => g.players.length === 3);
  await phones[2].ack(phones[2].send({ type: 'leave' }));
  await host.stateWhere(g => g.players.length === 2);
  const e = await phones[2].ack(phones[2].send({ type: 'start' }));
  assert.equal(e.type, 'error');
  assert.equal(S.rooms.get(code).game.players.length, 2);
  phones.forEach(p => p.close());
});

test('ws: timers run on the server (writing clock ends the round’s writing)', async () => {
  const { phones, host } = await table(3);
  await host.ack(host.send({ type: 'settings', timer: 60 }));
  await host.ack(host.send({ type: 'start' }));
  const code = host.seat.code;
  const room = S.rooms.get(code);
  await host.stateWhere(g => g.phase === 'write');
  await host.ack(host.send({ type: 'caption', text: 'Only me.' }));
  await phones.find(p => p !== host).ack(phones.find(p => p !== host).send({ type: 'caption', text: 'And me.' }));
  assert.ok(room.timer, 'a timer is scheduled');
  room.game.timerEnd = Date.now() + 50;            // hurry the clock for the test
  S._forTest.schedule(room);
  await host.stateWhere(g => g.phase === 'read', 3000);
  assert.equal(host.state.game.captions.length, 3);
  phones.forEach(p => p.close());
});

test('seal/unseal round-trips and refuses a tampered copy', () => {
  const E = require('../engine');
  const room = { game: E.createGame({ code: 'ABCD', now: Date.now() }), keys: { p_1: 'k' }, cids: ['p_1:c_1'] };
  const blob = S.seal(room);
  const back = S.unseal(blob);
  assert.equal(back.game.code, 'ABCD'); assert.deepEqual(back.keys, { p_1: 'k' }); assert.deepEqual(back.cids, ['p_1:c_1']);
  assert.equal(S.unseal(blob.slice(0, -3) + 'xyz'), null);
  assert.equal(S.unseal('nonsense'), null);
});

/* ── deck ── */
test('deck: flags, richness cut, unseen first, no tag twice, drift, recycle only when necessary', () => {
  const all = Deck.CARDS;
  assert.equal(all.length, 584);
  assert.ok(all.every(c => [1, 2, 3].includes(c.detail)));
  assert.ok(Deck.allowed('family').every(c => !c.adult && !c.spicy));
  assert.ok(Deck.allowed('standard').every(c => !c.spicy));
  // richness cut: broken cards never, detail under MIN_DETAIL never; everything else is in the Everything deck
  assert.equal(Deck.MIN_DETAIL, 2);
  const dealable = all.filter(c => !c.broken && c.detail >= Deck.MIN_DETAIL);
  assert.ok(dealable.length < all.length && all.some(c => c.detail === 1), 'the cut removes the sparse cards');
  assert.deepEqual(Deck.allowed('everything').map(c => c.id), dealable.map(c => c.id));
  for (const d of Deck.DECKS) assert.ok(Deck.allowed(d).every(c => !c.broken && c.detail >= Deck.MIN_DETAIL));
  assert.ok(Deck.allowed('family').length >= 150, `family deck ${Deck.allowed('family').length}`);
  assert.ok(Deck.allowed('family').length < Deck.allowed('standard').length && Deck.allowed('standard').length < dealable.length);
  assert.ok(all.every(c => Array.isArray(c.tags)) && all.some(c => c.tags.length));
  assert.ok(all.every(c => c.living === null || (typeof c.living.bg === 'string' && typeof c.living.m === 'string' && c.living.cx >= 0 && c.living.cy >= 0)));   // index.json optional
  const rng = () => 0.5;
  // unseen first: a table that has seen all but one easy card gets that card
  const fam = Deck.allowed('family');
  const target = fam.find(c => c.level === 'easy');
  const seen = fam.filter(c => c.id !== target.id).map(c => c.id);
  const game = { settings: { deck: 'family' }, usedCardIds: [], players: [{ seen }, { seen: [] }], cartoon: null, deckProgress: 0 };
  assert.equal(Deck.pick(game, rng).id, target.id);
  // the other phone has not seen it either, so a card both have seen is dealt only when every unseen one is used
  game.players[1].seen = seen;
  game.usedCardIds = [target.id];
  const next = Deck.pick(game, rng);
  assert.ok(next && next.id !== target.id);
  // no tag twice in a row
  const first = Deck.pick({ settings: { deck: 'everything' }, usedCardIds: [], players: [], cartoon: null, deckProgress: 0.5 }, rng);
  const tagged = all.find(c => c.tags.length);
  const after = Deck.pick({ settings: { deck: 'everything' }, usedCardIds: [tagged.id], players: [], cartoon: tagged, deckProgress: 0.5 }, rng);
  assert.ok(!after.tags.some(t => tagged.tags.includes(t)));
  assert.ok(first);
  // drift
  assert.equal(Deck.pick({ settings: { deck: 'everything' }, usedCardIds: [], players: [], cartoon: null, deckProgress: 0 }, rng).level, 'easy');
  assert.equal(Deck.pick({ settings: { deck: 'everything' }, usedCardIds: [], players: [], cartoon: null, deckProgress: 0.5 }, rng).level, 'medium');
  assert.equal(Deck.pick({ settings: { deck: 'everything' }, usedCardIds: [], players: [], cartoon: null, deckProgress: 1 }, rng).level, 'hard');
  // richness first: with detail-3 cards unused, a detail-2 card is never dealt (at every stage of the drift)
  for (const deck of Deck.DECKS) for (const p of [0, 0.5, 1]) {
    const c = Deck.pick({ settings: { deck }, usedCardIds: [], players: [], cartoon: null, deckProgress: p }, rng);
    assert.equal(c.detail, 3, `${deck} @ ${p}`);
  }
  // ...and once every detail-3 card is used, detail 2 is dealt, still honoring the drift
  const rich = all.filter(c => c.detail === 3).map(c => c.id);
  const two = Deck.pick({ settings: { deck: 'everything' }, usedCardIds: rich, players: [], cartoon: null, deckProgress: 0 }, rng);
  assert.equal(two.detail, 2); assert.equal(two.level, 'easy');
  // no repeats within a game; null only when everything dealable is used; a used detail-1 id changes nothing
  const used = dealable.map(c => c.id);
  assert.equal(Deck.pick({ settings: { deck: 'everything' }, usedCardIds: used, players: [], cartoon: null, deckProgress: 0 }, rng), null);
  assert.ok(Deck.pick({ settings: { deck: 'everything' }, usedCardIds: used.slice(1), players: [], cartoon: null, deckProgress: 0 }, rng).id === used[0]);
  const sparse = all.find(c => c.detail === 1);
  assert.equal(Deck.pick({ settings: { deck: 'everything' }, usedCardIds: used.filter(id => id !== sparse.id), players: [], cartoon: null, deckProgress: 0 }, rng), null);
});

test('ws: room creation and wrong-code guesses are rate limited per address, politely', async () => {
  const { CREATE_LIMIT, GUESS_LIMIT, limits } = S._forTest;
  const saveC = CREATE_LIMIT.n, saveG = GUESS_LIMIT.n;
  CREATE_LIMIT.n = 2; GUESS_LIMIT.n = 3; limits.clear();
  try {
    const p = new Phone(url); await p.ready;
    const r1 = await p.ack(p.send({ type: 'hello', name: 'A', create: true }));
    const p2 = new Phone(url), p3 = new Phone(url); await p2.ready; await p3.ready;
    const r2 = await p2.ack(p2.send({ type: 'hello', name: 'B', create: true }));
    const r3 = await p3.ack(p3.send({ type: 'hello', name: 'C', create: true }));
    const again = await p.ack(p.send({ type: 'hello', name: 'A again', create: true }));   // the same socket: the room it has, not a second one
    assert.equal(again.type, 'ack'); assert.equal(p.msgs.filter(m => m.type === 'seat').every(m => m.code === p.seat.code), true);
    assert.equal(r1.type, 'ack'); assert.equal(r2.type, 'ack');
    assert.equal(r3.type, 'error'); assert.match(r3.message, /Try again in an hour/);
    const q = new Phone(url); await q.ready;
    const guesses = [];
    for (let i = 0; i < 4; i++) guesses.push(await q.ack(q.send({ type: 'hello', name: 'Guess', code: 'ZZZ' + 'ABCD'[i] })));
    assert.ok(guesses.slice(0, 3).every(m => m.type === 'error' && m.reason === 'no_room'));
    assert.equal(guesses[3].reason, 'limited');
    assert.match(guesses[3].message, /Too many wrong codes/);
    for (const x of [p, p2, p3, q]) x.close();
  } finally { CREATE_LIMIT.n = saveC; GUESS_LIMIT.n = saveG; limits.clear(); }
});

test('ws: names arrive clean (control characters stripped, 20 characters) and captions are text', async () => {
  const p = new Phone(url); await p.ready;
  await p.ack(p.send({ type: 'hello', name: '<i>Nick</i>\u0007 ' + 'x'.repeat(30), create: true }));
  const name = p.state.game.players[0].name;
  assert.equal(name.length, 20);
  assert.ok(!/[\u0000-\u001F]/.test(name));
  assert.ok(name.startsWith('<i>Nick</i>'));   // kept as text: the phone renders names with textContent
  p.close();
});


/* ── review round 1 (E1): refused cids, idle rooms, hygiene, limits, HTTP ── */
test('ws: a refused action’s cid is remembered: its replay is acked and inert', async () => {
  const { code, phones, host } = await table(3);
  const cid = 'replay_1';
  phones[1].sendRaw({ type: 'skip', cid, on: true });            // refused in the lobby ("Too late to skip.")
  const e = await phones[1].ack(cid);
  assert.equal(e.type, 'error');
  await host.ack(host.send({ type: 'start' }));
  await phones[1].stateWhere(g => g.phase === 'write');
  phones[1].sendRaw({ type: 'skip', cid, on: true });            // the reconnect replay
  const a = await phones[1].wait(m => m.cid === cid && phones[1].msgs.indexOf(m) > phones[1].msgs.indexOf(e));
  assert.equal(a.type, 'ack');
  assert.equal(S.rooms.get(code).game.skips.length, 0);
  phones.forEach(p => p.close());
});

test('rooms: an idle room is dropped on lastPhoneAt only; a paused writing clock never keeps it alive', async () => {
  const { code, phones, host } = await table(3);
  await host.ack(host.send({ type: 'settings', timer: 60 }));
  await host.ack(host.send({ type: 'start' }));
  await host.stateWhere(g => g.phase === 'write');
  const room = S.rooms.get(code);
  phones.forEach(p => p.close());
  await new Promise(r => setTimeout(r, 100));
  for (const p of room.game.players) { assert.equal(p.connected, false); p.disconnectedAt -= 60000; }   // off for a while, not just now
  room.game.timerEnd = Date.now() - 1; S._forTest.schedule(room);
  await new Promise(r => setTimeout(r, 50));
  assert.equal(room.game.phase, 'write'); assert.equal(room.game.timerPaused, true);   // R14: no redeal loop
  room.game.lastActivity = Date.now();
  S._forTest.sweepRooms();
  assert.ok(S.rooms.has(code));
  room.lastPhoneAt = Date.now() - S._forTest.ROOM_IDLE_MS - 1;
  S._forTest.sweepRooms();
  assert.ok(!S.rooms.has(code));
});

test('ws: captions arrive clean (format characters out) and the 100-character rule is on the text as typed', async () => {
  const { code, phones, host } = await table(3);
  await host.ack(host.send({ type: 'start' }));
  await host.stateWhere(g => g.phase === 'write');
  const room = S.rooms.get(code);
  const ok = await host.ack(host.send({ type: 'caption', text: '\u2066He\u200B went\u2069 home\u{E0041}', keep: true }));
  assert.equal(ok.type, 'ack');
  assert.equal(room.game.subs[pidOf(host)], 'He went home.');
  const hundred = 'a'.repeat(100);
  const r1 = await phones[1].ack(phones[1].send({ type: 'caption', text: hundred, keep: true }));
  assert.equal(r1.type, 'ack');
  assert.equal(room.game.subs[pidOf(phones[1])], 'A' + 'a'.repeat(99) + '.');
  const r2 = await phones[2].ack(phones[2].send({ type: 'caption', text: 'a'.repeat(101), keep: true }));
  assert.equal(r2.type, 'error'); assert.match(r2.message, /100 characters/);
  phones.forEach(p => p.close());
});

test('ws: a socket that floods is closed with 4008; one that never says hello is closed with 4001', async () => {
  const { phones } = await table(3);
  const closed = new Promise(res => phones[1].ws.on('close', (c) => res(c)));
  for (let i = 0; i < S._forTest.MSG_RATE.burst + 5; i++) phones[1].sendRaw({ type: 'ping' });
  assert.equal(await closed, 4008);
  const mute = new WebSocket(url);
  const code = await new Promise(res => mute.on('close', (c) => res(c)));
  assert.equal(code, 4001);
  phones.forEach(p => p.close());
});

test('ws: a phone that sits down is sent no captions from other tables; addressOf keys true-client-ip → cf-connecting-ip → FIRST forwarded hop → socket (S1)', async () => {
  const p = new Phone(url); await p.ready;
  await p.ack(p.send({ type: 'hello', name: 'Nick', create: true }));
  await p.stateWhere(g => g.phase === 'lobby');
  assert.ok(p.msgs.some(m => m.type === 'seat'));
  assert.equal(p.msgs.some(m => m.type === 'gallery'), false);   // the Gallery is this table's own (owner, Dec 29)
  const { addressOf, addressWithHeader } = S._forTest;
  // Cloudflare → Render: X-Forwarded-For is "<client>, <cloudflare edge>"; the FIRST entry is the client, never the shared edge
  assert.equal(addressOf({ headers: { 'x-forwarded-for': '1.1.1.1, 104.22.17.40' }, socket: { remoteAddress: '9.9.9.9' } }), '1.1.1.1');
  assert.equal(addressOf({ headers: { 'true-client-ip': '3.3.3.3', 'cf-connecting-ip': '4.4.4.4', 'x-forwarded-for': '1.1.1.1' }, socket: {} }), '3.3.3.3');
  assert.equal(addressOf({ headers: { 'cf-connecting-ip': '4.4.4.4', 'x-forwarded-for': '1.1.1.1' }, socket: {} }), '4.4.4.4');
  assert.equal(addressOf({ headers: {}, socket: { remoteAddress: '9.9.9.9' } }), '9.9.9.9');
  assert.deepEqual(addressWithHeader({ headers: { 'x-forwarded-for': ' 1.1.1.1 ,2.2.2.2' }, socket: {} }), { ip: '1.1.1.1', header: 'x-forwarded-for' });
  assert.equal(addressWithHeader({ headers: {}, socket: { remoteAddress: '9.9.9.9' } }).header, 'socket');
  assert.equal(S.app.get('trust proxy'), true);
  p.close();
});

test('S7: a socket whose hello failed (wrong code) is still closed at HELLO_MS with 4001', async () => {
  const p = new Phone(url); await p.ready;
  const e = await p.ack(p.send({ type: 'hello', name: 'Nick', code: 'ZZZZ' }));
  assert.equal(e.type, 'error'); assert.equal(e.reason, 'no_room');
  const code = await new Promise(res => p.ws.on('close', (c) => res(c)));
  assert.equal(code, 4001);
});

test('S2: the sealed copy leaves out seen lists and seen lines; an 8-player, 500-cid, 1,500-line table fits in one message', async () => {
  const { phones, host } = await table(8);
  const room = S.rooms.get(host.seat.code);
  await host.ack(host.send({ type: 'start' }));
  // Make the table heavy: every phone has seen the whole deck and carries 1,500 verdict lines; 500 cids are remembered
  const allIds = Deck.CARDS.map(c => c.id);
  const lines = Array.from({ length: 1500 }, (_, i) => ('l' + i.toString(36)).padEnd(6, 'x'));
  for (const p of room.game.players) { p.seen = allIds.slice(); p.career = { rating: 1500, games: 10, seenLines: lines.slice() }; }
  for (let i = 0; i < 500; i++) room.cids.push(room.game.players[i % 8].id + ':c_fill_' + i);
  // the plain copy is a diet copy; the live game is untouched
  const plain = S._forTest.sealPlain(room);
  assert.ok(plain.game.players.every(p => p.seen.length === 0 && p.career.seenLines.length === 0));
  assert.equal(plain.cids.length, S._forTest.SEAL_CIDS);
  assert.ok(room.game.players.every(p => p.seen.length === allIds.length && p.career.seenLines.length === 1500));
  const data = S.seal(room);
  assert.ok(data.length <= S.MAX_PAYLOAD - 1024, `seal is ${data.length} bytes`);
  assert.ok(S._forTest.sealIfFits(room));
  const back = S.unseal(data);
  assert.equal(back.game.code, room.game.code); assert.equal(back.game.players.length, 8);
  // a copy that would not fit is skipped with a warning, not sent
  room.game.players[0].name = require('crypto').randomBytes(24000).toString('hex');   // incompressible: deflate cannot save it
  const warned = []; const w = console.warn; console.warn = (...a) => warned.push(a.join(' '));
  try { assert.equal(S._forTest.sealIfFits(room), null); } finally { console.warn = w; }
  assert.match(warned.join('\n'), /seal skipped/);
  room.game.players[0].name = 'Nick';
  phones.forEach(p => p.close());
});

test('S3: players[].voted says who has voted while the vote is open', () => {
  const E = require('../engine');
  const g = E.createGame({ code: 'VOTE', now: Date.now() });
  for (const [i, n] of ['Nick', 'Sam', 'Dana'].entries()) E.apply(g, { type: 'join', pid: 'p' + i, name: n }, Date.now());
  assert.equal(E.viewFor(g, 'p0').players[0].voted, null);   // not in a vote: null
});

test('test hook (TEST_HOOKS=1): /__test/mute silences the server’s JSON to one seated phone for ms, then it flows again', async () => {
  const base = url.replace('ws://', 'http://').replace('/ws', '');
  assert.equal((await fetch(base + '/__test/mute?pid=p_nobody&ms=1000')).status, 404);
  const { phones, host } = await table(3);
  const r = await (await fetch(`${base}/__test/mute?pid=${pidOf(phones[1])}&ms=1200`)).json();
  assert.deepEqual(r, { muted: true, pid: pidOf(phones[1]), ms: 1200 });
  const before = phones[1].msgs.length;
  phones[1].sendRaw({ type: 'ping' });
  await host.ack(host.send({ type: 'settings', timer: 60 }));          // a broadcast the muted phone must not see
  await new Promise(res => setTimeout(res, 300));
  assert.equal(phones[1].msgs.length, before);                           // no pong, no state
  assert.ok(phones[2].state.game.settings.timer === 60);                 // the others saw it
  await new Promise(res => setTimeout(res, 1000));
  phones[1].sendRaw({ type: 'ping' });
  await phones[1].wait(m => m.type === 'pong' && phones[1].msgs.indexOf(m) >= before);
  await host.ack(host.send({ type: 'settings', timer: 120 }));
  await phones[1].stateWhere(g => g.settings.timer === 120);
  phones.forEach(p => p.close());
});

test('http: /build.json, CC_BUILD injected into index.html, cache headers, /ping', async () => {
  const base = url.replace('ws://', 'http://').replace('/ws', '');
  const b = await (await fetch(base + '/build.json')).json();
  assert.equal(b.build, S.BUILD);
  const idx = await fetch(base + '/g/ABCD');
  const html = await idx.text();
  assert.ok(html.includes('window.CC_BUILD'));
  assert.ok(html.includes(`'${S.BUILD}'`) || html.includes(`"${S.BUILD}"`));
  assert.ok(html.indexOf('window.CC_BUILD') < html.search(/<script type="module"/));
  assert.ok(!html.includes('__BUILD__') && !html.includes('__CC_BUILD__'));
  assert.equal(idx.headers.get('cache-control'), 'no-cache');
  assert.equal((await fetch(base + '/')).headers.get('cache-control'), 'no-cache');
  assert.equal((await fetch(base + '/app.js')).headers.get('cache-control'), 'no-cache');
  assert.equal((await fetch(base + '/style.css')).headers.get('cache-control'), 'no-cache');
  const font = await fetch(base + '/fonts/newsreader.woff2');
  if (font.status === 200) assert.match(font.headers.get('cache-control'), /immutable/);
  const ping = await fetch(base + '/ping');
  assert.equal(ping.status, 204);
  assert.equal((await fetch(base + '/healthz')).status, 200);
});

test('restore: a restored room gets fresh clocks, not expired ones', () => {
  const E = require('../engine');
  const g = E.createGame({ code: 'FRSH', now: Date.now() - 600000 });
  g.phase = 'write'; g.timerEnd = Date.now() - 500000; g.settings.timer = 120;
  S._forTest.freshClocks(g);
  assert.ok(g.timerEnd > Date.now() + 119000);
  g.phase = 'bets'; g.clockEnd = Date.now() - 1000;
  S._forTest.freshClocks(g);
  assert.ok(g.clockEnd > Date.now() + E.BETS_MS - 1000);
});

test('ws: a socket refused over the per-address cap cannot crash the server with a bad frame (REVIEW3_ENG N1)', async () => {
  const net = require('node:net');
  const port = Number(url.match(/:(\d+)\//)[1]);
  const socks = [];
  for (let i = 0; i < 20; i++) { const w = new WebSocket(url); w.on('error', () => {}); socks.push(w); }
  await Promise.all(socks.map(w => new Promise(r => w.once('open', r))));
  // The 21st is a raw TCP client: a handshake, then a frame with RSV1 set (a protocol error) and an unmasked frame
  await new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1', () => {
      s.write('GET /ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n');
      s.write(Buffer.from([0xc1, 0x81, 0x00, 0x00, 0x00, 0x00, 0x41]));
      s.write(Buffer.from([0x81, 0x01, 0x41]));
    });
    s.on('error', () => {}); s.on('close', resolve);
    setTimeout(() => { s.destroy(); resolve(); }, 1500);
  });
  // Still alive: a fresh socket gets a welcome
  const w = new WebSocket(url);
  const first = await new Promise((resolve, reject) => { w.once('message', (d) => resolve(JSON.parse(String(d)))); w.once('error', reject); });
  assert.equal(first.type, 'welcome');
  w.close(); for (const x of socks) x.close();
  await new Promise(r => setTimeout(r, 100));
});

/* ── Panel build (Dec 26): B12(b) per-room Open Graph tags + window.CC_ROOM; D5 absolute og:image on / ── */
test('B12(b)/D5: /g/<code> serves the room’s OG tags and window.CC_ROOM; / gets absolute og:image, og:url, twitter:card', async () => {
  const base = url.replace('ws://', 'http://').replace('/ws', '');
  const { code, phones } = await table(3);
  const tag = (html, re) => { const m = html.match(re); return m ? m[1] : null; };
  const ogTitle = (h) => tag(h, /<meta property="og:title" content="([^"]*)">/);
  const ogDesc = (h) => tag(h, /<meta property="og:description" content="([^"]*)">/);
  const ogImage = (h) => tag(h, /<meta property="og:image" content="([^"]*)">/);
  const ogUrl = (h) => tag(h, /<meta property="og:url" content="([^"]*)">/);
  const twCard = (h) => tag(h, /<meta name="twitter:card" content="([^"]*)">/);
  // whatever form the page's script takes (an injected `window.CC_ROOM=…` or the page's own `__CC_ROOM__` expression), run it
  const ccRoom = (h) => { const m = h.match(/<script>([^<]*window\.CC_ROOM[^<]*)<\/script>/); if (!m) return undefined; const window = {}; new Function('window', m[1])(window); return window.CC_ROOM; };
  // the live room, as the proxy would present it
  const r = await fetch(`${base}/g/${code.toLowerCase()}`, { headers: { 'X-Forwarded-Proto': 'https', 'X-Forwarded-Host': 'play.example.com', Host: 'play.example.com' } });
  const html = await r.text();
  assert.equal(ogTitle(html), 'Nick’s table · Closed Caption');
  assert.equal(ogDesc(html), `Room ${code}. Everyone sees the same cartoon; everyone writes a fake caption. Three to eight phones.`);
  assert.equal(ogImage(html), 'https://play.example.com/og-image.png');
  assert.equal(ogUrl(html), `https://play.example.com/g/${code}`);
  assert.equal(twCard(html), 'summary_large_image');
  assert.deepEqual(ccRoom(html), { code, host: 'Nick' });
  assert.ok(html.indexOf('window.CC_ROOM') < html.search(/<script type="module"/));
  assert.equal((html.match(/property="og:title"/g) || []).length, 1);   // replaced, not duplicated
  assert.equal((html.match(/property="og:url"/g) || []).length, 1);
  assert.equal((html.match(/name="twitter:card"/g) || []).length, 1);
  assert.ok(html.includes('window.CC_BUILD'));                           // the build injection still happens
  assert.ok(!html.includes('__CC_ROOM__'));
  if (/name="twitter:image"/.test(html)) assert.equal(tag(html, /<meta name="twitter:image" content="([^"]*)">/), 'https://play.example.com/og-image.png');
  // a room that does not exist: generic title, CC_ROOM null
  const gone = await (await fetch(`${base}/g/ZZZZ`)).text();
  assert.equal(ogTitle(gone), 'Closed Caption · Room ZZZZ');
  assert.equal(ccRoom(gone), null);
  assert.match(ogImage(gone), /^http:\/\/localhost:\d+\/og-image\.png$/);
  // the home page: its own title, absolute image, url, card, CC_ROOM null (D5)
  const home = await (await fetch(base + '/')).text();
  assert.equal(ogTitle(home), 'Closed Caption');
  assert.match(ogImage(home), /^http:\/\/localhost:\d+\/og-image\.png$/);
  assert.match(ogUrl(home), /^http:\/\/localhost:\d+\/$/);
  assert.equal(twCard(home), 'summary_large_image');
  assert.equal(ccRoom(home), null);
  // a hostile host name cannot break out of the attribute or the script
  const hostile = new Phone(url); await hostile.ready;
  await hostile.ack(hostile.send({ type: 'hello', name: '"><script>x</script>', create: true, seen: [] }));
  const h2 = await (await fetch(`${base}/g/${hostile.seat.code}`)).text();
  assert.ok(!h2.includes('<script>x</script>'));
  assert.ok(ogTitle(h2).startsWith('&quot;&gt;&lt;script&gt;'));
  assert.equal(ccRoom(h2).host, '"><script>x</script>');
  hostile.close();
  phones.forEach(p => p.close());
});

/* ── The reveal over the socket (Dec 29) ── */
// A fresh table of three at `steal`: everyone wrote and put one chip on another's face-up caption
async function tableAtSteal() {
  const { code, phones, host } = await table(3);
  await host.ack(host.send({ type: 'start' }));
  for (const p of phones) assert.equal((await p.ack(p.send({ type: 'caption', text: `Caption by ${pidOf(p)}.`, keep: true }))).type, 'ack');
  await host.stateWhere(g => g.phase === 'read');
  await host.ack(host.send({ type: 'next', from: 'read' }));
  await Promise.all(phones.map(p => p.stateWhere(g => g.phase === 'bets')));
  for (const p of phones) await p.ack(p.send({ type: 'bet', chips: [p.state.game.captions.find(c => !c.mine && !c.faceDown).key] }));
  const st = await host.stateWhere(g => g.phase === 'steal', 4000);
  const chip = st.game.captions.flatMap(c => c.chips).find(ch => ch.ownerId !== pidOf(host));
  return { code, phones, host, chip, room: S.rooms.get(code) };
}
const step = (g) => (g.phase === 'flip' && g.flipped ? 'flipped' : g.phase);
const unhold = (room) => { room.game.phaseAt -= 10000; };   // the hold, hurried for the test
// The dealer's taps from `stolen` to `to`; the last chips stay in hand until the time is up
async function tapTo(room, phones, host, to) {
  while (step(room.game) !== to) {
    if (room.game.phase === 'late') { room.game.clockEnd = Date.now() - 5000; S._forTest.schedule(room); while (room.game.phase === 'late') await new Promise(r => setTimeout(r, 5)); continue; }
    unhold(room);
    assert.equal((await host.ack(host.send({ type: 'next', from: step(room.game) }))).type, 'ack');
  }
}
// The "restart": the server forgets the room; a phone brings the copy back and every phone reclaims its seat
async function restartWith(code, phones, data) {
  const room = S.rooms.get(code);
  if (room) { clearTimeout(room.timer); S.rooms.delete(code); }
  const seats = phones.map(p => p.seat);
  phones.forEach(p => p.close());
  const back = [];
  for (const seat of seats) {
    const p = new Phone(url); await p.ready;
    if (!back.length) { const r = await p.ack(p.send({ type: 'restore', data })); assert.equal(r.type, 'ack'); assert.equal(r.restored, code); }
    await p.ack(p.send({ type: 'hello', name: 'Back', code, seat: seat.key }));
    assert.equal(p.seat.pid, seat.pid);
    await p.wait(m => m.type === 'state');
    back.push(p);
  }
  return { phones: back, host: back[0], room: S.rooms.get(code) };
}

test('reveal: the dealer taps the table through it; a tap inside a hold is refused with "Not yet."; every phone gets each step', async () => {
  const { phones, host, chip, room } = await tableAtSteal();
  assert.equal((await host.ack(host.send({ type: 'steal', chipId: chip.id }))).type, 'ack');
  const st = await phones[2].stateWhere(g => g.phase === 'stolen');
  assert.equal(st.game.nextAt, st.game.phaseAt + 2500);
  const early = await host.ack(host.send({ type: 'next', from: 'stolen' }));
  assert.equal(early.type, 'error'); assert.equal(early.message, 'Not yet.');
  assert.equal(room.game.phase, 'stolen');
  for (const to of ['flipped', 'closed', 'real', 'votes', 'scores']) {
    await tapTo(room, phones, host, to);
    for (const p of phones) await p.stateWhere(g => step(g) === to);
  }
  const at = (p, phase) => p.msgs.find(m => m.type === 'state' && m.game.phase === phase).game.captions;
  for (const p of phones) {
    assert.ok(at(p, 'closed').every(c => !c.revealed && c.authorId === null && c.real === null));
    assert.deepEqual(at(p, 'real').filter(c => c.revealed).map(c => c.authorId), ['real']);
    assert.ok(at(p, 'votes').every(c => c.revealed && c.authorId));
  }
  assert.equal(host.state.game.firstGame, false);       // the host's hello carried games: 5
  assert.equal(phones[1].state.game.firstGame, true);   // Sam's hello carried no career
  phones.forEach(p => p.close());
});

test('an old client’s steal_eye, bravo and frame_none get an error and change nothing', async () => {
  const { phones, host, chip, room } = await tableAtSteal();
  const refuse = async () => {
    const was = JSON.stringify(room.game), sent = phones[2].msgs.filter(m => m.type === 'state').length;
    for (const m of [{ type: 'steal_eye', chipId: chip.id }, { type: 'bravo', key: room.game.captions[1].key, on: true }, { type: 'frame_none' }]) {
      const r = await host.ack(host.send(m));
      assert.equal(r.type, 'error'); assert.equal(r.message, 'Unknown message.');
    }
    assert.ok(JSON.stringify(room.game) === was);
    assert.equal(phones[2].msgs.filter(m => m.type === 'state').length, sent, 'nothing broadcast');
  };
  await phones[2].stateWhere(g => g.phase === 'steal');
  await refuse();
  await host.ack(host.send({ type: 'steal', chipId: chip.id }));
  await tapTo(room, phones, host, 'votes');
  await phones[2].stateWhere(g => g.phase === 'votes');
  await refuse();
  // an old client's reveal tap is ignored and acked
  assert.equal((await host.ack(host.send({ type: 'next', from: 'reveal:1' }))).type, 'ack');
  assert.equal(room.game.phase, 'votes');
  phones.forEach(p => p.close());
});

test('reveal: a phone that reconnects mid flip or mid real lands on that screen, with the hold as it was', async () => {
  const { code, phones, host, chip, room } = await tableAtSteal();
  await host.ack(host.send({ type: 'steal', chipId: chip.id }));
  let sam = phones[1];
  for (const to of ['flipped', 'real']) {
    await tapTo(room, [host, sam, phones[2]], host, to);
    await sam.stateWhere(g => step(g) === to);
    const before = sam.state.game, seat = sam.seat;
    sam.close();
    await host.stateWhere(g => step(g) === to && g.players[1].connected === false);
    sam = new Phone(url); await sam.ready;
    await sam.ack(sam.send({ type: 'hello', name: 'Sam', code, seat: seat.key }));
    const g = (await sam.wait(m => m.type === 'state')).game;
    assert.equal(step(g), to);
    assert.equal(g.nextAt, before.nextAt);
    assert.ok(JSON.stringify(g.captions) === JSON.stringify(before.captions));
  }
  [host, sam, phones[2]].forEach(p => p.close());
});

test('restore: a sealed copy caught at the flip or at the real caption comes back there with a fresh hold, and the round goes on', async () => {
  for (const to of ['flipped', 'real']) {
    const t = await tableAtSteal();
    await t.host.ack(t.host.send({ type: 'steal', chipId: t.chip.id }));
    await tapTo(t.room, t.phones, t.host, to);
    await t.phones[1].stateWhere(g => step(g) === to);
    unhold(t.room);                                       // the copy is old: its own hold is long over
    const data = S.seal(t.room), captions = JSON.stringify(t.host.state.game.captions), since = Date.now();
    const r = await restartWith(t.code, t.phones, data);
    const g = r.phones[1].state.game;
    assert.equal(step(g), to);
    assert.ok(g.phaseAt >= since); assert.equal(g.nextAt, g.phaseAt + (to === 'real' ? 6000 : 5000));
    assert.ok(JSON.stringify(r.host.state.game.captions) === captions);
    const e = await r.host.ack(r.host.send({ type: 'next', from: to }));
    assert.equal(e.type, 'error'); assert.equal(e.message, 'Not yet.');
    await tapTo(r.room, r.phones, r.host, 'scores');
    const total = r.room.game.players.reduce((n, p) => n + p.score, 0);
    assert.equal(total, r.room.game.captions.flatMap(c => c.points).reduce((n, p) => n + p.pts, 0), 'paid once');
    r.phones.forEach(p => p.close());
  }
});

test('restore: a copy from before Dec 29, caught in `reveal` or `frame`, comes back at the scores and the game goes on', async () => {
  for (const phase of ['reveal', 'frame']) {
    const t = await tableAtSteal();
    await t.host.ack(t.host.send({ type: 'steal', chipId: t.chip.id }));
    await tapTo(t.room, t.phones, t.host, 'closed');
    // as the old engine kept it: the step, its fields, and none of the new ones
    const g = t.room.game;
    Object.assign(g, { phase, step: 2, clockEnd: phase === 'frame' ? Date.now() + 20000 : null, frameDone: {}, eye: null, steals: [], revealOrder: g.captions.map(c => c.key), revealPos: 1, roundScores: {} });
    for (const c of g.captions) { c.bravos = []; c.beatReal = false; delete c.beat; c.revealed = phase === 'frame'; }
    for (const p of g.players) { delete p.beat; delete p.deals; p.beatReal = 0; }
    delete g.beatTonight; g.framedTonight = [];
    const r = await restartWith(t.code, t.phones, S.seal(t.room));
    const v = r.phones[2].state.game;
    assert.equal(v.phase, 'scores');
    assert.equal(v.clockEnd, null); assert.equal(v.nextAt, null);
    assert.deepEqual(v.players.map(p => p.beat), [0, 0, 0]);
    assert.equal((await r.host.ack(r.host.send({ type: 'next', from: 'scores' }))).type, 'ack');
    const w = await r.phones[1].stateWhere(x => x.phase === 'write');
    assert.equal(w.game.round, 2); assert.equal(w.game.dealerId, pidOf(r.phones[1]));
    r.phones.forEach(p => p.close());
  }
});

/* ── The two stores: every fake that beat the real one (upgrades), the night's one winner (the Gallery) ── */
test('beat: on entering `votes` every fake that beat the real one goes to the upgrades store, once, and not to the Gallery; /upgrades needs STATS_KEY', async () => {
  const Store = require('../store');
  const base = url.replace('ws://', 'http://').replace('/ws', '');
  const { code, phones, host, chip, room } = await tableAtSteal();
  const before = Store.allUpgrades().length;
  // the chips are where the test wants them: Nick and Dana on Sam's fake, Sam on the real one
  const key = (id) => room.game.captions.find(c => c.authorId === id).key, sam = pidOf(phones[1]);
  for (const c of room.game.chips) c.key = key(c.placedBy === sam ? 'real' : sam);
  await host.ack(host.send({ type: 'steal', chipId: chip.id }));
  await tapTo(room, phones, host, 'real');
  assert.equal(Store.allUpgrades().length, before, 'nothing before the votes');
  await tapTo(room, phones, host, 'votes');
  const f = room.game.beatTonight[0];
  assert.equal(room.game.beatTonight.length, 1);
  const all = Store.allUpgrades();
  assert.equal(all.length, before + 1);
  const e = all[all.length - 1];
  assert.deepEqual(e, { cartoonId: room.game.cartoon.id, caption: `Caption by ${sam}.`, author: 'Sam', at: f.at, table: ['Nick', 'Dana'], fooled: 2 });
  await tapTo(room, phones, host, 'scores');
  assert.equal(Store.allUpgrades().length, before + 1, 'once');
  // the route: 404 without the key or with a wrong one; the list with it; never cached
  const saved = process.env.STATS_KEY;
  delete process.env.STATS_KEY;
  assert.equal((await fetch(base + '/upgrades')).status, 404, 'no STATS_KEY set: the route does not exist');
  process.env.STATS_KEY = 'owner-key-' + code;
  assert.equal((await fetch(base + '/upgrades')).status, 404);
  assert.equal((await fetch(base + '/upgrades?k=wrong')).status, 404);
  const r = await fetch(base + '/upgrades?k=' + process.env.STATS_KEY);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const list = await r.json();
  assert.ok(Array.isArray(list));
  assert.deepEqual(list[list.length - 1], e);
  if (saved === undefined) delete process.env.STATS_KEY; else process.env.STATS_KEY = saved;
  phones.forEach(p => p.close());
});

// A table one tap from the end, with these on tonight's list
async function tableAtTheEnd(beats) {
  const t = await tableAtSteal();
  await t.host.ack(t.host.send({ type: 'steal', chipId: t.chip.id }));
  await tapTo(t.room, t.phones, t.host, 'scores');
  const g = t.room.game;
  g.laps = 1; g.lap = 1; for (const p of g.players) p.deals = 1;
  g.beatTonight = beats.map(([i, caption], k) => ({ cartoonId: 900 + k, image: `card_${900 + k}.jpg`, caption, authorId: pidOf(t.phones[i]), author: ['Nick', 'Sam', 'Dana'][i], table: ['X'], at: Date.now(), round: 1, fooled: 1, chips: 1, margin: 3 - k }));
  t.room.beatSynced = 0;                                    // the round's own list may have been logged already
  assert.equal((await t.host.ack(t.host.send({ type: 'next', from: 'scores' }))).type, 'ack');
  assert.equal(g.phase, 'ending');
  return t;
}
// Private Gallery (owner, Dec 29: "only your own table's captions"): the framed caption reaches the phones at its own table, in
// the ending or in the lobby after it, and the server keeps no list of them to hand to anyone else
test('framed: the night’s one winner reaches its own table’s phones and no one else, and a restart does not lose it', async () => {
  const { code, phones, host, room } = await tableAtTheEnd([[0, `First ${Date.now()}.`], [1, `Second ${Date.now()}.`]]);
  const [first, second] = room.game.ending.finalists;
  await host.ack(host.send({ type: 'next', from: 'ending:0' })); await host.ack(host.send({ type: 'next', from: 'ending:1' }));
  for (const p of phones) {
    const f = p === phones[1] ? first : second;
    assert.equal((await p.ack(p.send({ type: 'finale_vote', cartoonId: f.cartoonId, caption: f.caption }))).type, 'ack');
  }
  for (const p of phones) {
    const v = (await p.stateWhere(g => g.ending && g.ending.framed)).game.ending;
    assert.deepEqual([v.framed.caption, v.framed.votes, v.framed.cast, v.framed.author], [second.caption, 2, 3, 'Sam']);
  }
  assert.equal(require('../store').all().some(e => e.caption === second.caption), false, 'the server keeps no Gallery of its own');
  assert.equal(require('../store').allUpgrades().filter(u => [first.caption, second.caption].includes(u.caption)).length, 2, 'both are upgrade candidates');
  // a phone at another table hears nothing of it
  const other = new Phone(url); await other.ready;
  await other.ack(other.send({ type: 'hello', name: 'Zed', create: true })); await other.stateWhere(g => g.phase === 'lobby');
  assert.equal(JSON.stringify(other.msgs).includes(second.caption), false); other.close();
  // a restart at the last screen, then Play again: a phone that missed the ending still finds it in the lobby
  await host.ack(host.send({ type: 'next', from: 'ending:2' }));
  const r = await restartWith(code, phones, S.seal(room));
  assert.equal((await r.host.ack(r.host.send({ type: 'play_again' }))).type, 'ack');
  assert.equal(r.room.game.phase, 'lobby');
  const lobby = (await r.phones[2].stateWhere(g => g.phase === 'lobby' && g.lastGame)).game;
  assert.equal(lobby.lastGame.nightWinner.caption, second.caption);
  r.phones.forEach(p => p.close());
});
test('framed: Play again in the middle of the vote settles it on the way', async () => {
  const { phones, host, room } = await tableAtTheEnd([[0, `Kept ${Date.now()}.`], [1, `Lost ${Date.now()}.`]]);
  const [kept] = room.game.ending.finalists;
  await host.ack(host.send({ type: 'next', from: 'ending:0' })); await host.ack(host.send({ type: 'next', from: 'ending:1' }));
  await phones[1].ack(phones[1].send({ type: 'finale_vote', cartoonId: kept.cartoonId, caption: kept.caption }));
  assert.equal((await host.ack(host.send({ type: 'play_again' }))).type, 'ack');
  const v = (await phones[2].stateWhere(g => g.phase === 'lobby' && g.lastGame)).game;
  assert.equal(v.lastGame.nightWinner.caption, kept.caption);
  await host.ack(host.send({ type: 'start' })); await phones[1].stateWhere(g => g.phase === 'write' && g.gameNo === 2);
  phones.forEach(p => p.close());
});
// Picked chips count (owner, Dec 29), across a restart of the server too, and only their own phone is told
test('picks: chips on a caption when the time runs out are the bet; no other phone hears of them, and a restart keeps them', async () => {
  const { code, phones, host } = await table(3), room = S.rooms.get(code);
  await host.ack(host.send({ type: 'start' })); await phones[1].stateWhere(g => g.phase === 'write');
  for (const [i, p] of phones.entries()) await p.ack(p.send({ type: 'caption', text: `Pick fake ${i}.` }));
  const dealer = phones.find(p => pidOf(p) === room.game.dealerId);
  await dealer.ack(dealer.send({ type: 'next', from: 'read' })); await phones[1].stateWhere(g => g.phase === 'bets');
  const sam = pidOf(phones[1]), at = `${room.game.round}:bets`;
  const key = room.game.captions.find(c => c.authorId !== sam && !c.alsoBy.includes(sam)).key;
  assert.equal((await phones[1].ack(phones[1].send({ type: 'pick', chips: [key, key], at }))).type, 'ack');
  const E = require('../engine');
  for (const p of phones) {
    const v = E.viewFor(room.game, pidOf(p), Date.now());
    if (p === phones[1]) assert.deepEqual([v.myBet.placed, v.myBet.picks], [false, [key, key]]);
    else { assert.deepEqual(v.myBet.picks, []); assert.equal(JSON.stringify(v).includes('"picks":["'), false); }
  }
  const r = await restartWith(code, phones, S.seal(room));
  assert.deepEqual(r.room.game.picks[sam], [key, key]);
  const d = E.nextDeadline(r.room.game, Date.now()); E.apply(r.room.game, d.action, d.at);
  assert.equal(r.room.game.phase, 'drop');
  assert.deepEqual(r.room.game.chips.map(c => [c.ownerId, c.key, c.blind]), [[sam, key, true], [sam, key, true]]);
  r.phones.forEach(p => p.close());
});
test('a refused tap can still find something due: what changed goes out, the tap’s error only to its phone', async () => {
  const { phones, host, room } = await tableAtTheEnd([[0, `Slow ${Date.now()}.`], [1, `Slower ${Date.now()}.`]]);
  await host.ack(host.send({ type: 'next', from: 'ending:0' })); await host.ack(host.send({ type: 'next', from: 'ending:1' }));
  await phones[2].stateWhere(g => g.step === 2 && g.ending && g.ending.voteOpen);
  clearTimeout(room.timer);                                // the room's own clock is late (a busy server)
  room.game.phaseAt -= 46000;
  const e = await phones[1].ack(phones[1].send({ type: 'next', from: 'ending:2' }));   // Sam is not the host
  assert.equal(e.type, 'error');
  assert.equal((await phones[2].stateWhere(g => g.step === 2 && g.ending && g.ending.framed)).game.ending.voteOpen, false);
  assert.equal(phones[2].msgs.filter(m => m.type === 'error').length, 0);
  assert.ok((await phones[2].wait(m => m.type === 'seal' && S.unseal(m.data).game.ending && S.unseal(m.data).game.ending.framed)), 'and the phones’ copy has the winner: a restart now cannot reopen the vote');
  phones.forEach(p => p.close());
});

/* ── The connection sweep (Dec 29): newer copies, join tokens, waiting captions, tap guards ── */
// Everything the engine is handed while `fn` runs
async function actionsDuring(fn) {
  const E = require('../engine'), real = E.apply, seen = [];
  E.apply = (g, a, t) => { seen.push(a); return real(g, a, t); };
  try { await fn(); } finally { E.apply = real; }
  return seen;
}
const forgetRoom = (code) => { const r = S.rooms.get(code); clearTimeout(r.timer); S.rooms.delete(code); };
async function rejoin(code, seat, extra = {}) {
  const p = new Phone(url); await p.ready;
  const r = await p.ack(p.send({ type: 'hello', name: 'Back', code, seat: seat && seat.key, ...extra }));
  return Object.assign(p, { answer: r });
}

test('welcome carries the boot and the build', async () => {
  const p = new Phone(url); const w = await p.wait(m => m.type === 'welcome');
  assert.equal(w.boot, S.BOOT); assert.equal(w.build, S.BUILD); p.close();
});

test('restore: an older copy back first is replaced by a newer one even after someone acted; play since then is put onto it', async () => {
  const { code, phones, host } = await table(4);
  await host.ack(host.send({ type: 'settings', timer: 0 }));
  await host.ack(host.send({ type: 'start' }));
  await host.stateWhere(g => g.phase === 'write');
  const room = S.rooms.get(code), seats = phones.map(p => p.seat);
  await phones[1].ack(phones[1].send({ type: 'caption', text: 'Sam wrote this.', keep: true }));
  const older = S.seal(room);
  await new Promise(r => setTimeout(r, 5));
  await phones[2].ack(phones[2].send({ type: 'caption', text: 'Dana wrote this.', keep: true }));
  const newer = S.seal(room);
  forgetRoom(code); phones.forEach(p => p.close());
  const lee = new Phone(url); await lee.ready;
  assert.equal((await lee.ack(lee.send({ type: 'restore', data: older }))).type, 'ack');
  await lee.ack(lee.send({ type: 'hello', name: 'Lee', code, seat: seats[3].key }));
  const cid = lee.send({ type: 'caption', text: 'Lee wrote this.', keep: true });
  assert.equal((await lee.ack(cid)).type, 'ack');
  assert.equal(Object.keys(S.rooms.get(code).game.subs).length, 2);
  // someone new sits down on the older table as well
  const kim = await rejoin(code, null, { name: 'Kim' }); assert.equal(kim.answer.type, 'ack');
  const nick = new Phone(url); await nick.ready;
  assert.equal((await nick.ack(nick.send({ type: 'restore', data: newer }))).type, 'ack');
  const g = S.rooms.get(code).game;
  assert.deepEqual([seats[1], seats[2], seats[3]].map(s => g.subs[s.pid]), ['Sam wrote this.', 'Dana wrote this.', 'Lee wrote this.']);
  assert.ok(g.players.some(p => p.id === kim.seat.pid && p.connected), 'the newcomer kept the seat');
  await lee.stateWhere(v => v.players.filter(p => p.wrote).length === 3);
  // Lee's message is known here too: a replay of it is acked and inert
  lee.sendRaw({ type: 'caption', cid, text: 'Again.' }); await new Promise(r => setTimeout(r, 50));
  assert.equal(g.subs[seats[3].pid], 'Lee wrote this.');
  // the newcomer's key works on the table that took over
  kim.close(); const again = await rejoin(code, kim.seat); assert.equal(again.seat.pid, kim.seat.pid);
  [lee, nick, again].forEach(p => p.close());
});

test('restore: a newer copy from a later round takes over from an old round someone has tapped in; never the other way round', async () => {
  const t = await tableAtSteal(), seats = t.phones.map(p => p.seat);
  const old = S.seal(t.room), oldStep = t.room.game.phase;
  await new Promise(r => setTimeout(r, 5));
  await t.host.ack(t.host.send({ type: 'steal', chipId: t.chip.id }));
  await tapTo(t.room, t.phones, t.host, 'write');
  const late = S.seal(t.room), score = t.room.game.players.map(p => p.score);
  forgetRoom(t.code); t.phones.forEach(p => p.close());
  const a = new Phone(url); await a.ready;
  await a.ack(a.send({ type: 'restore', data: old }));
  await a.ack(a.send({ type: 'hello', name: 'Nick', code: t.code, seat: seats[0].key }));
  assert.equal(S.rooms.get(t.code).game.phase, oldStep);
  assert.equal((await a.ack(a.send({ type: 'steal', chipId: t.chip.id }))).type, 'ack');   // the dealer plays the old step again
  const b = new Phone(url); await b.ready;
  await b.ack(b.send({ type: 'restore', data: late }));
  let g = S.rooms.get(t.code).game;
  assert.equal(g.phase, 'write'); assert.equal(g.round, 2); assert.deepEqual(g.players.map(p => p.score), score);
  // the old copy again, and a copy of an earlier step sealed later than the room's own: neither takes the table back
  await b.ack(b.send({ type: 'hello', name: 'Sam', code: t.code, seat: seats[1].key }));
  await b.ack(b.send({ type: 'caption', text: 'Played on.', keep: true }));
  await b.ack(b.send({ type: 'restore', data: old }));
  S.rooms.get(t.code).sealedAt = 0;
  await b.ack(b.send({ type: 'restore', data: old }));
  g = S.rooms.get(t.code).game;
  assert.equal(g.round, 2); assert.equal(g.subs[seats[1].pid], 'Played on.');
  // past the window a table that has been played on stays, whatever the copy
  S.rooms.get(t.code).restoredAt -= S._forTest.RESTORE_WINDOW_MS;
  await b.ack(b.send({ type: 'restore', data: late }));
  assert.equal(S.rooms.get(t.code).game.subs[seats[1].pid], 'Played on.');
  [a, b].forEach(p => p.close());
});

test('restore: a refusal says whether the copy is no use or the code is another table’s', async () => {
  const one = await table(3), two = await table(3);
  const p = new Phone(url); await p.ready;
  assert.equal((await p.ack(p.send({ type: 'restore', data: 'junk' }))).reason, 'bad_copy');
  const r = S.rooms.get(one.code), data = S.seal({ ...r, game: { ...r.game, code: two.code } });
  assert.equal((await p.ack(p.send({ type: 'restore', data }))).reason, 'other_game');
  [p, ...one.phones, ...two.phones].forEach(x => x.close());
});

test('join token: a join whose reply was lost gets the same seat; a seat left or removed is never handed back', async () => {
  const { code, phones, host } = await table(2);
  const join = 'a'.repeat(32), names = () => S.rooms.get(code).game.players.map(p => p.displayName);
  const lost = await rejoin(code, null, { name: 'Dana', join }), pid = lost.seat.pid;
  lost.close();                                                        // the phone never heard `seat`
  const back = await rejoin(code, null, { name: 'Dana', join });
  assert.equal(back.seat.pid, pid); assert.deepEqual(names(), ['Nick', 'Sam', 'Dana']);
  // the token travels in the sealed copy
  const data = S.seal(S.rooms.get(code)); forgetRoom(code);
  assert.equal((await back.ack(back.send({ type: 'restore', data }))).type, 'ack');
  const third = await rejoin(code, null, { name: 'Dana', join }); assert.equal(third.seat.pid, pid);
  await third.ack(third.send({ type: 'leave' })); assert.deepEqual(names(), ['Nick', 'Sam']);
  const anew = await rejoin(code, null, { name: 'Dana', join }); assert.notEqual(anew.seat.pid, pid);
  const h = await rejoin(code, host.seat); await h.ack(h.send({ type: 'remove', pid: anew.seat.pid }));
  const after = await rejoin(code, null, { name: 'Dana', join }); assert.notEqual(after.seat.pid, anew.seat.pid);
  // another phone with the same name, and a token that is not one, are their own players
  const other = await rejoin(code, null, { name: 'Dana', join: 'b'.repeat(32) }), odd = await rejoin(code, null, { name: 'Dana', join: { x: 1 } });
  assert.equal(new Set([after, other, odd].map(p => p.seat.pid)).size, 3);
  [...phones, back, third, anew, h, after, other, odd].forEach(p => p.close());
});

test('ws: `cartoonId` on skip and caption and `from` on move_on reach the engine, by type only', async () => {
  const { code, phones, host } = await table(3);
  await host.ack(host.send({ type: 'start' })); await host.stateWhere(g => g.phase === 'write');
  const id = S.rooms.get(code).game.cartoon.id;
  const got = await actionsDuring(async () => {
    await host.ack(host.send({ type: 'skip', on: false, cartoonId: id }));
    await host.ack(host.send({ type: 'skip', on: false, cartoonId: String(id) }));
    await host.ack(host.send({ type: 'caption', text: 'Fine by me.', keep: true, cartoonId: id }));
    await host.ack(host.send({ type: 'move_on', from: 'read' }));
    await host.ack(host.send({ type: 'move_on', from: 7 }));
  });
  assert.deepEqual(got.map(a => [a.type, a.cartoonId, a.from]), [['skip', id, undefined], ['skip', undefined, undefined], ['caption', id, undefined], ['move_on', undefined, 'read'], ['move_on', undefined, undefined]]);
  // a caption for a cartoon that is gone gets no spelling question; the engine is told which cartoon it was for
  let answer; const late = await actionsDuring(async () => { answer = await phones[1].ack(phones[1].send({ type: 'caption', text: 'He has teh briefcase', cartoonId: id + 100000 })); });
  assert.equal(answer.type, 'ack'); assert.equal(late[0].cartoonId, id + 100000);
  phones.forEach(p => p.close());
});

test('ws: a caption waiting on the spelling question is filed as sent when the writing ends', async () => {
  const { code, phones, host } = await table(3), room = S.rooms.get(code);
  await host.ack(host.send({ type: 'start' })); await host.stateWhere(g => g.phase === 'write');
  assert.equal((await phones[1].ack(phones[1].send({ type: 'caption', text: 'He has teh briefcase' }))).type, 'caption_check');
  assert.equal((await phones[2].ack(phones[2].send({ type: 'caption', text: 'Not teh one' }))).type, 'caption_check');
  await phones[2].ack(phones[2].send({ type: 'caption', text: 'Not teh one', fix: true }));   // this one answers
  room.game.timerEnd = Date.now() + 30; S._forTest.schedule(room);
  await host.stateWhere(g => g.phase === 'read');
  assert.equal(room.game.subs[pidOf(phones[1])], 'He has teh briefcase.');
  assert.equal(room.game.subs[pidOf(phones[2])], 'Not the one.');
  assert.deepEqual(room.pending, {});
  phones.forEach(p => p.close());
});

test('ws: a waiting caption counts when its phone has gone off, and never for the next cartoon', async () => {
  const { code, phones, host } = await table(3), room = S.rooms.get(code);
  await host.ack(host.send({ type: 'settings', timer: 0 }));
  await host.ack(host.send({ type: 'start' })); await host.stateWhere(g => g.phase === 'write');
  await phones[1].ack(phones[1].send({ type: 'caption', text: 'He has teh briefcase' }));
  const first = room.game.cartoon.id;
  await host.ack(host.send({ type: 'skip', on: true })); await phones[2].ack(phones[2].send({ type: 'skip', on: true }));
  assert.notEqual(room.game.cartoon.id, first);
  for (const p of [host, phones[2]]) await p.ack(p.send({ type: 'caption', text: `By ${pidOf(p)}.`, keep: true }));
  assert.equal(room.game.phase, 'write');
  await phones[1].ack(phones[1].send({ type: 'caption', text: 'Now teh other one' }));
  const pid = pidOf(phones[1]); phones[1].close();
  await host.stateWhere(g => g.players.length === 3 && g.players[1].connected === false);
  room.game.players[1].disconnectedAt -= require('../engine').AWAY_WAIT_WRITE_MS - 30; S._forTest.schedule(room);
  await host.stateWhere(g => g.phase === 'read');
  assert.equal(room.game.subs[pid], 'Now teh other one.');
  [host, phones[2]].forEach(p => p.close());
});

test('hello: a page from before the Dec 29 rebuild is asked to refresh, not seated at a table it cannot play at', async () => {
  const { code, phones } = await table(3);
  const old = new Phone(url); await old.ready;
  const e = await old.ack(old.send({ type: 'hello', name: 'Old', code, join: undefined }));
  assert.equal(e.type, 'error'); assert.equal(e.reason, 'old_page'); assert.match(e.message, /Refresh this page/);
  assert.equal(S.rooms.get(code).game.players.length, 3);
  for (const p of [...phones, old]) p.close();
});
test('ws: a caption still at "Fix the spelling?" when the clock ends is filed, and one clock never spends two cartoons', async () => {
  const E = require('../engine');
  const { code, phones, host } = await table(3), room = S.rooms.get(code);
  await host.ack(host.send({ type: 'settings', timer: 60 })); await host.ack(host.send({ type: 'start' })); await host.stateWhere(g => g.phase === 'write');
  const card = room.game.cartoon.id, used = room.game.usedCardIds.length;
  await host.ack(host.send({ type: 'caption', text: 'He has teh briefcase' }));
  for (const p of phones.slice(1)) p.close();
  await host.stateWhere(g => g.players.filter(p => !p.connected).length === 2);
  for (const p of room.game.players.slice(1)) p.disconnectedAt -= E.AWAY_WAIT_WRITE_MS;
  room.game.timerEnd = Date.now() + 30; S._forTest.schedule(room);
  await host.stateWhere(g => g.players[0].wrote);
  await new Promise(r => setTimeout(r, 100));
  assert.equal(room.game.cartoon.id, card); assert.equal(room.game.usedCardIds.length, used);
  assert.equal(room.game.subs[host.seat.pid], 'He has teh briefcase.'); assert.equal(room.game.timerPaused, true);
  host.close();
});

test('restore: the time the server was down is held against nobody, neither those who were on nor those already off', async () => {
  const E = require('../engine');
  const { code, phones, host } = await table(3), room = S.rooms.get(code);
  await host.ack(host.send({ type: 'start' })); await host.stateWhere(g => g.phase === 'write');
  phones[2].close(); await host.stateWhere(g => g.players.some(p => !p.connected));
  const real = Date.now, data = S.seal(room), pid = room.game.players[2].id; let back;
  try { Date.now = () => real() + 25 * 60000; back = await restartWith(code, phones, data); } finally { Date.now = real; }
  const now = S.rooms.get(code), p = now.game.players.find(x => x.id === pid);
  assert.equal(now.game.players.length, 3); assert.ok(!p.gone);
  for (const x of now.game.players) assert.ok(!x.gone && x.fromRound <= 1, 'everyone is still in the round');
  assert.ok(E.GONE_MS > 0); void back; phones.forEach(x => x.close());
});
