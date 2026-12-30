// public/net.js (the phone's side of the connection) against a scripted server: what goes out, when, and in what order.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'net.js'), 'utf8').replace(/^export /gm, '');
const API = '{ on, store, send, hello, leaveRoom, takeOver, reconnectNow, codeFromUrl, carried, unanswered }';
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
function storage(init = {}) {
  const m = new Map(Object.entries(init));
  return new Proxy({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } },
    { ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: (o, k) => (m.has(k) ? { enumerable: true, configurable: true, value: m.get(k) } : undefined) });
}
// One page load. Pass the same `disk` for the same phone and the same `tab` for the same tab.
function page({ url = 'http://cc.test/', disk = storage(), tab = storage(), build = 'b1' } = {}) {
  const socks = [], events = [], u = new URL(url), listeners = {};
  class Sock {
    constructor() { this.readyState = 0; this.sent = []; this.l = {}; socks.push(this); setTimeout(() => { if (this.readyState === 0) { this.readyState = 1; this.fire('open', {}); } }); }
    addEventListener(t, f) { (this.l[t] = this.l[t] || []).push(f); }
    fire(t, e) { for (const f of this.l[t] || []) f(e); }
    send(s) { this.sent.push(JSON.parse(s)); }
    close() { this.readyState = 3; }
    // the scripted server
    say(m) { this.fire('message', { data: JSON.stringify(m) }); }
    drop(code) { this.readyState = 3; this.fire('close', { code }); }
    types() { return this.sent.map((m) => m.type); }
    last(type) { return this.sent.filter((m) => m.type === type).pop(); }
    seat(code = 'WXYZ', pid = 'p1') { this.say({ type: 'seat', code, seat: { pid, key: 'key-' + code } }); this.say({ type: 'ack', cid: this.last('hello').cid }); this.say({ type: 'state', you: pid, now: Date.now(), game: { code, phase: 'write' } }); }
  }
  const location = { origin: u.origin, host: u.host, protocol: 'http:', pathname: u.pathname, search: u.search, reloads: 0, reload() { this.reloads++; } };
  const history = { state: { cc: 1 }, replaceState(a, b, to) { this.state = a; const n = new URL(to, u.origin); location.pathname = n.pathname; location.search = n.search; } };
  const window = { CC_BUILD: build, CC_ROOM: null, addEventListener() {} };
  const document = { hidden: false, addEventListener(t, f) { listeners[t] = f; } };
  const quiet = (f) => (...a) => { const t = f(...a); t.unref(); return t; };
  const net = new Function('window', 'document', 'location', 'history', 'localStorage', 'sessionStorage', 'WebSocket', 'setInterval', 'setTimeout', 'fetch', `${SRC}\nreturn ${API};`)(
    window, document, location, history, disk, tab, Sock, quiet(setInterval), quiet(setTimeout), async () => ({}));
  for (const t of ['error', 'replaced', 'dropped', 'caption_check', 'kicked', 'reload']) net.on(t, (m) => events.push([t, m]));
  return { net, socks, events, location, history, window, document, listeners, disk, tab, get sock() { return socks[socks.length - 1]; } };
}
async function seated(opts, code = 'WXYZ') {
  const p = page(opts); p.net.hello({ name: 'Sam', code }); await up(p);
  p.sock.say({ type: 'welcome', boot: 'B1', build: 'b1' }); p.sock.seat(code);
  return p;
}
// The socket on its way (a first one, or a reconnect) is open
async function up(p) { for (let i = 0; i < 400 && p.sock.readyState !== 1; i++) await wait(5); assert.equal(p.sock.readyState, 1, 'connected'); }
const seal = (boot, data = 'sealed') => JSON.stringify({ boot, data, at: Date.now() });

test('net: hello waits for the welcome; it carries the phone’s join token, the same on every load', async () => {
  const p = page(); p.net.hello({ name: 'Sam', code: 'WXYZ' }); await up(p);
  assert.deepEqual(p.sock.types(), []);
  p.sock.say({ type: 'welcome', boot: 'B1', build: 'b1' });
  const h = p.sock.last('hello');
  assert.match(h.join, /^[0-9a-f]{32}$/);
  p.sock.drop(1006); await up(p);                                   // the reply was lost: the retry is recognisable
  p.sock.say({ type: 'welcome', boot: 'B1', build: 'b1' });
  assert.equal(p.socks.length, 2); assert.equal(p.sock.last('hello').join, h.join); assert.notEqual(p.sock.last('hello').cid, h.cid);
  const q = page({ disk: p.disk }); q.net.hello({ name: 'Sam', code: 'WXYZ' }); await up(q);
  q.sock.say({ type: 'welcome', boot: 'B1', build: 'b1' });
  assert.equal(q.sock.last('hello').join, h.join);
});

test('net: leaving is sent once and never replayed into the next room; the seat, the copy and the address go', async () => {
  const p = await seated({ url: 'http://cc.test/g/WXYZ?via=link' });
  assert.equal(p.location.pathname + p.location.search, '/g/WXYZ'); assert.deepEqual(p.history.state, { cc: 1 }, 'the entry keeps its state');
  p.sock.say({ type: 'seal', code: 'WXYZ', boot: 'B1', data: 'x' });
  p.net.send({ type: 'skip', on: true });                               // never acked
  p.window.CC_ROOM = { code: 'WXYZ', host: 'Nick' };
  const first = p.sock; p.net.leaveRoom();
  assert.equal(first.types().filter((t) => t === 'leave').length, 1);
  assert.equal(p.location.pathname, '/'); assert.equal(p.net.codeFromUrl(), null); assert.equal(p.window.CC_ROOM, null);
  for (const k of ['cc.seat.WXYZ', 'cc.seal.WXYZ', 'cc.room']) assert.equal(p.net.store.get(k, null), null, k);
  p.net.hello({ name: 'Sam', create: true }); await up(p);
  p.sock.say({ type: 'welcome', boot: 'B1', build: 'b1' }); p.sock.seat('ABCD');
  assert.notEqual(p.sock, first);
  assert.deepEqual(p.sock.types(), ['hello'], 'nothing from the old room');
  assert.equal(p.location.pathname, '/g/ABCD');
});

test('net: a message for one room is not sent into another', async () => {
  const p = await seated();
  p.sock.drop(1006); p.net.send({ type: 'bet', chips: ['k1'] });
  p.net.hello({ name: 'Sam', code: 'ABCD' }); await up(p);
  p.sock.say({ type: 'welcome', boot: 'B1', build: 'b1' }); p.sock.seat('ABCD');
  assert.deepEqual(p.sock.types(), ['hello']);
});

test('net: after a restart the copy is offered before the hello, and what was sent meanwhile goes out once the seat is back', async () => {
  const p = await seated();
  p.sock.say({ type: 'seal', code: 'WXYZ', boot: 'B1', data: 'the-copy' });
  p.sock.drop(1006);
  p.net.send({ type: 'caption', text: 'Sent while down.' });
  await up(p);
  assert.deepEqual(p.sock.types(), []);
  p.sock.say({ type: 'welcome', boot: 'B2', build: 'b1' });
  assert.deepEqual(p.sock.types(), ['restore']); assert.equal(p.sock.sent[0].data, 'the-copy');
  p.net.send({ type: 'skip', on: true });
  p.sock.say({ type: 'ack', cid: p.sock.sent[0].cid, restored: 'WXYZ' });
  assert.deepEqual(p.sock.types(), ['restore', 'hello']);
  p.sock.seat();
  assert.deepEqual(p.sock.types(), ['restore', 'hello', 'caption', 'skip']);
  // the same server again: a plain hello
  p.sock.say({ type: 'seal', code: 'WXYZ', boot: 'B2', data: 'newer' });
  p.net.reconnectNow(); await up(p); p.sock.say({ type: 'welcome', boot: 'B2', build: 'b1' });
  assert.deepEqual(p.sock.types(), ['hello']);
});

test('net: a refused copy still asks for the seat; a refused seat stops the phone, forgets the seat and says why', async () => {
  const p = await seated({ url: 'http://cc.test/g/WXYZ' });
  p.sock.say({ type: 'seal', code: 'WXYZ', boot: 'B1', data: 'x' });
  p.net.reconnectNow(); await up(p); p.sock.say({ type: 'welcome', boot: 'B2', build: 'b1' });
  p.sock.say({ type: 'error', cid: p.sock.last('restore').cid, reason: 'bad_copy', message: 'That copy can’t be used.' });
  assert.deepEqual(p.sock.types(), ['restore', 'hello']); assert.equal(p.events.length, 0);
  p.sock.say({ type: 'error', cid: p.sock.last('hello').cid, reason: 'no_room', message: 'That room doesn’t exist.' });
  assert.deepEqual(p.sock.types(), ['restore', 'hello'], 'one offer per connection');
  const [t, m] = p.events[0];
  assert.equal(t, 'error'); assert.equal(m.refused, true); assert.equal(m.held, true); assert.equal(m.room, 'WXYZ');
  assert.equal(p.net.store.get('cc.seat.WXYZ', null), null); assert.equal(p.net.store.get('cc.room', null), null); assert.equal(p.location.pathname, '/');
  const n = p.socks.length; await wait(900); assert.equal(p.socks.length, n, 'no reconnecting');
});

test('net: a copy refused because the code is another table’s never says hello there', async () => {
  const p = await seated();
  p.sock.say({ type: 'seal', code: 'WXYZ', boot: 'B1', data: 'x' });
  p.net.reconnectNow(); await up(p); p.sock.say({ type: 'welcome', boot: 'B2', build: 'b1' });
  p.sock.say({ type: 'error', cid: p.sock.last('restore').cid, reason: 'other_game', message: 'That copy can’t be used.' });
  assert.deepEqual(p.sock.types(), ['restore']); assert.equal(p.events[0][1].refused, true);
});

test('net: a seat taken by another tab stops this one (4000) until "Use this one"; 4003 stops it for good', async () => {
  const p = await seated();
  p.net.send({ type: 'skip', on: true });
  p.sock.drop(4000);
  assert.deepEqual(p.events.map((e) => e[0]), ['replaced']);
  p.document.hidden = true; p.listeners.visibilitychange(); p.document.hidden = false; p.listeners.visibilitychange(); p.net.reconnectNow();
  await wait(900); assert.equal(p.socks.length, 1, 'no reconnecting');
  assert.equal(p.net.takeOver(), true); await up(p);
  p.sock.say({ type: 'welcome', boot: 'B1', build: 'b1' }); p.sock.seat();
  assert.deepEqual(p.sock.types(), ['hello']); assert.equal(p.socks.length, 2);
  // the other tab left the table meanwhile: there is no seat to take
  p.sock.drop(4000); p.disk.removeItem('cc.seat.WXYZ');
  assert.equal(p.net.takeOver(), false); await wait(5); assert.equal(p.socks.length, 2);
  const q = await seated(); q.sock.drop(4003); await wait(900);
  assert.equal(q.socks.length, 1); assert.equal(q.events[0][1].refused, true); assert.equal(q.net.store.get('cc.seat.WXYZ', null), null);
});

test('net: the spelling question answers the first send: it is neither replayed nor reported as lost', async () => {
  const p = await seated();
  const cid = p.net.send({ type: 'caption', text: 'teh one' });
  p.sock.say({ type: 'caption_check', cid, typos: [{ from: 'teh', to: 'the' }] });
  p.net.reconnectNow(); await up(p); p.sock.say({ type: 'welcome', boot: 'B1', build: 'b1' }); p.sock.seat();
  assert.deepEqual(p.sock.types(), ['hello']); assert.deepEqual(p.events.map((e) => e[0]), ['caption_check']);
});

test('net: a page older than the server reloads once per build, and what was under way comes along', async () => {
  const disk = storage(), tab = storage();
  const p = await seated({ disk, tab });
  p.net.on('reload', (c) => { c.app = { draft: 'Half a line' }; });
  p.sock.drop(1006); p.net.send({ type: 'caption', text: 'Sent while down.' });
  await up(p); p.sock.say({ type: 'welcome', boot: 'B2', build: 'b2' });
  assert.equal(p.location.reloads, 1); assert.deepEqual(p.sock.types(), []);
  // the new page: still the old build by some accident → no second reload; the carried message goes out with the seat
  const q = page({ disk, tab, url: 'http://cc.test/g/WXYZ' });
  assert.equal(q.net.carried.app.draft, 'Half a line'); assert.equal(q.net.carried.want.code, 'WXYZ');
  q.net.hello({ name: 'Sam', code: 'WXYZ' }); await up(q);
  q.sock.say({ type: 'welcome', boot: 'B2', build: 'b2' });
  assert.equal(q.location.reloads, 0); assert.equal(q.sock.last('hello').seat.key, 'key-WXYZ');
  q.sock.seat(); assert.deepEqual(q.sock.types(), ['hello', 'caption']);
  assert.equal(page({ disk, tab }).net.carried, null, 'carried once');
  // the same build, an untemplated page and a page with nowhere to remember never reload
  for (const o of [{ build: 'b2' }, { build: '__CC_BUILD__' }, { tab: { getItem: () => null, setItem() { throw new Error('off'); }, removeItem() {} } }, { url: 'http://cc.test/?fixture=home' }]) {
    const r = page(o); r.net.hello({ name: 'Sam', code: 'WXYZ' }); await up(r); r.sock.say({ type: 'welcome', boot: 'B2', build: 'b2' });
    assert.equal(r.location.reloads, 0); assert.deepEqual(r.sock.types(), ['hello']);
  }
});

test('net: a copy is offered on "no such room" from the same server too (the room closed while every phone was off)', async () => {
  const disk = storage({ 'cc.seat.WXYZ': JSON.stringify({ pid: 'p1', key: 'k' }), 'cc.seal.WXYZ': seal('B1') });
  const p = page({ disk }); p.net.hello({ name: 'Sam', code: 'WXYZ' }); await up(p);
  p.sock.say({ type: 'welcome', boot: 'B1', build: 'b1' });
  p.sock.say({ type: 'error', cid: p.sock.last('hello').cid, reason: 'no_room', message: 'x' });
  assert.deepEqual(p.sock.types(), ['hello', 'restore']);
});

test('net: a full or switched-off localStorage falls back to this page’s memory, and never to an older value', () => {
  const disk = storage({ 'cc.name': JSON.stringify('Old') }); disk.setItem = null;
  const p = page({ disk: new Proxy(disk, { get: (o, k) => (k === 'setItem' ? () => { throw new Error('full'); } : o[k]) }) });
  p.net.store.set('cc.name', 'New'); assert.equal(p.net.store.get('cc.name'), 'New');
  p.net.store.del('cc.name'); assert.equal(p.net.store.get('cc.name', 'none'), 'none');
});

test('net: a tap too old to send again is reported only once the table has said how it stands', async () => {
  const p = await seated(); const order = []; p.net.on('state', () => order.push('state')); p.net.on('dropped', () => order.push('dropped'));
  p.net.send({ type: 'caption', text: 'x' }); assert.deepEqual(p.net.unanswered().map((m) => m.type), ['caption']);
  const real = Date.now;
  try {
    Date.now = () => real() + 16000; p.net.reconnectNow(); await up(p);
    p.sock.say({ type: 'welcome', boot: 'B1', build: 'b1' }); p.sock.seat();
  } finally { Date.now = real; }
  assert.deepEqual(order, ['state', 'dropped']); assert.equal(p.net.unanswered().length, 0);
  assert.equal(p.sock.types().includes('caption'), false);
});
