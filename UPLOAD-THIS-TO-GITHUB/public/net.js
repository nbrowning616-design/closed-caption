// net.js — the socket. welcome → (restore) → hello → seat → outbox; cids and acks / heartbeat / liveness / reconnect.
// Also the phone's own memory: cc.name, cc.seat.<code>, cc.seen, cc.career, cc.gallery, cc.seal.<code>, cc.phone.

const listeners = {};
export function on(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }
function emit(type, data) { for (const fn of listeners[type] || []) fn(data); }

// ---------- storage: localStorage behind try/catch, with an in-memory fallback (private mode, full, disabled) ----------
const mem = new Map();   // only what localStorage would not take: anything else is read fresh, so two tabs of one phone agree
export const store = {
  get(k, d) {
    if (mem.has(k)) return mem.get(k);
    try { const v = localStorage.getItem(k); if (v != null) return JSON.parse(v); } catch (e) { /* off, or not ours */ }
    return d;
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); mem.delete(k); } catch (e) { mem.set(k, v); /* full or private: kept for this page */ }
  },
  del(k) { mem.delete(k); try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  keys() { try { return [...new Set([...Object.keys(localStorage), ...mem.keys()])]; } catch (e) { return [...mem.keys()]; } },
};
export const getName = () => store.get('cc.name', '');
export const setName = (n) => store.set('cc.name', n);

export function joinLink(code, via) {
  if (!code) return `${location.origin}/`;
  return `${location.origin}/g/${code}${via ? `?via=${via}` : ''}`;
}
// The room code in the address: /g/WXYZ (the invite link) or ?code=WXYZ
export function codeFromUrl() {
  const m = location.pathname.match(/^\/g\/([A-Za-z]{4})\/?$/);
  if (m) return m[1].toUpperCase();
  const q = new URLSearchParams(location.search).get('code');
  return q ? q.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) : null;
}
// The address follows the room: /g/CODE while seated (so a reload comes back to the table), / once out of it. Same history
// entry, same state: nothing here is a step Back can undo.
function setAddress(code) {
  if (!code) window.CC_ROOM = null;   // the room the page was served for is no longer where this phone is going
  const path = code ? `/g/${code}` : '/';
  if (location.pathname === path && !location.search) return;
  try { history.replaceState(history.state, '', path); } catch (e) { /* not allowed here: the address stays */ }
}
// How this phone arrived: a QR (?via=qr), a link (/g/CODE or ?via=link), or a code typed by hand.
export function viaFromUrl() {
  const v = new URLSearchParams(location.search).get('via');
  if (v === 'qr' || v === 'link') return v;
  return codeFromUrl() ? 'link' : null;
}

// ---------- a page older than the server ----------
// The server names its build in `welcome`. A page from before an update may not know a step of the game the server now has, so
// it reloads: once per build and tab (cc.reloaded), so two servers in the middle of an update can never keep it reloading.
// What was under way comes along in cc.carry: the table it was joining, the unacked messages, and what the app adds (the draft).
export const inTab = (k, d) => { try { return JSON.parse(sessionStorage.getItem(k)) || d; } catch (e) { return d; } };
function staleBuild(build) {
  const mine = window.CC_BUILD;
  if (!build || !mine || mine.startsWith('__') || build === mine) return false;
  if (new URLSearchParams(location.search).has('fixture')) return false;
  const done = inTab('cc.reloaded', []);
  if (done.includes(build)) return false;
  try { sessionStorage.setItem('cc.reloaded', JSON.stringify([...done, build])); } catch (e) { return false; }
  return inTab('cc.reloaded', []).includes(build);   // no memory of having done it, no reload
}
function reloadPage() {
  const carry = { at: Date.now(), want, outbox: outbox.slice() };
  emit('reload', carry);
  try { sessionStorage.setItem('cc.carry', JSON.stringify(carry)); } catch (e) { /* the seat is in localStorage; only the draft is lost */ }
  disconnect();
  location.reload();
}
// What the page before this one was doing, for the app's boot; null on an ordinary load
export const carried = (() => {
  const c = inTab('cc.carry', null);
  try { sessionStorage.removeItem('cc.carry'); } catch (e) { /* ignore */ }
  return c && Date.now() - c.at < 60000 ? c : null;
})();

// ---------- connection ----------
let ws = null;
// cids are deduped per seat on the server, so they must never repeat across page loads: a random prefix per load
// (a counter in sessionStorage would start over in a new tab and the first messages would be dropped as repeats).
let cidN = 0;
const CID_RUN = Math.random().toString(36).slice(2, 8);
// Unacked messages: [{cid, msg, at, room}]. Each belongs to the room it was sent in and is never sent into another; nothing
// goes out before this socket has its seat there (`seated`), so what is tapped during a restart waits for the table to be back.
const outbox = carried && Array.isArray(carried.outbox) ? carried.outbox : [];
const OUTBOX_MAX_AGE = 15000;   // a message older than this is not replayed on a reconnect (REVIEW_ENG 1)
const DEAD_AFTER = 15000;       // no message from the server for this long = a dead socket (it answers a ping every 10 s): nobody watches a frozen screen while the table bets
const CONNECT_MS = 10000;       // a handshake with no reply for this long is abandoned (REVIEW3_ENG N2)
let backoff = 500;
let heartbeat = null;
let want = null;            // the hello we re-send on every (re)connect
let offset = 0;             // serverNow - Date.now()
let closedByUs = false;
let room = null;            // current code
let seated = null;          // the room this socket holds a seat in (null until its `seat` arrives)
let boot = null;            // this socket's server (its welcome); null until then
let helloCid = null;        // the hello waiting for its answer
let restoreCid = null;      // the sealed copy waiting for its answer
let offered = false;        // this socket has offered its copy
let parked = false;         // the game is open in another tab, which has the seat: no reconnecting until takeOver()
let lastMsgAt = 0;
let hiddenAt = 0;

export const serverNow = () => Date.now() + offset;
export const currentRoom = () => room;

function nextCid() { cidN += 1; return `c_${CID_RUN}_${cidN}`; }

function raw(obj) {
  if (ws && ws.readyState === 1) { ws.send(JSON.stringify(obj)); return true; }
  return false;
}

export function send(msg) {
  const cid = nextCid();
  const m = Object.assign({ cid }, msg);
  if (!room) return cid;    // no table: nobody to tell
  if (m.type === 'pick') for (let i = outbox.length - 1; i >= 0; i--) if (outbox[i].msg.type === 'pick') outbox.splice(i, 1);   // only where the chips are now matters
  outbox.push({ cid, msg: m, at: Date.now(), room });
  if (seated === room) { raw(m); expectAnswer(cid); }
  return cid;
}
// A socket can read open and be dead (a phone that has just changed networks). Every send is acked at once, so five seconds
// without a word from the server means a new socket, while what was tapped is still young enough to be sent again.
const ANSWER_MS = 5000;
function expectAnswer(cid) {
  const sock = ws, at = Date.now();
  setTimeout(() => { if (ws === sock && lastMsgAt < at && outbox.some((o) => o.cid === cid)) reconnectNow(); }, ANSWER_MS);
}
function forgetSent(cid) { const i = outbox.findIndex((o) => o.cid === cid); if (i >= 0) outbox.splice(i, 1); }

let lapsed = [];
// What was tapped on this table and has no answer yet: the app keeps showing it as done
export const unanswered = () => outbox.map((o) => o.msg);
function flushOutbox() {
  const now = Date.now();
  // An entry past its age is not replayed. Whether it had landed (only its answer was lost) shows in the table's next state
  for (let i = outbox.length - 1; i >= 0; i--) if (now - outbox[i].at > OUTBOX_MAX_AGE) lapsed.push(...outbox.splice(i, 1));
  for (const o of outbox) if (o.room === seated) raw(o.msg);
}

function wsUrl() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

export function connect() {
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
  closedByUs = false; seated = null; boot = null; helloCid = null; restoreCid = null; offered = false;
  try { ws = new WebSocket(wsUrl()); } catch (e) { scheduleReconnect(); return; }
  const sock = ws;
  lastMsgAt = Date.now();
  // Connect watchdog (REVIEW3_ENG N2): a handshake that gets no reply within 10 s is abandoned and retried with the backoff,
  // instead of sitting in CONNECTING until the OS gives up (a minute or more on a phone).
  const watchdog = setTimeout(() => {
    if (sock === ws && sock.readyState === 0) { dropSocket(); emit('close'); scheduleReconnect(); }
  }, CONNECT_MS);
  sock.addEventListener('open', () => {
    clearTimeout(watchdog);
    lastMsgAt = Date.now();
    emit('open');           // the server speaks first: its welcome brings the hello (greet)
    clearInterval(heartbeat);
    heartbeat = setInterval(() => {
      if (sock !== ws) return;
      // C13 (REVIEW2_ENG 1): a socket this phone declares dead is dropped AND reconnected at once; the old socket's
      // close listener will not do it (it is no longer `ws`).
      if (Date.now() - lastMsgAt > DEAD_AFTER) { reconnectNow(); return; }
      raw({ type: 'ping' });
    }, 10000);
  });
  sock.addEventListener('message', (ev) => {
    lastMsgAt = Date.now();
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    handle(m);
  });
  sock.addEventListener('close', (ev) => {
    clearTimeout(watchdog);
    if (sock !== ws) return;
    clearInterval(heartbeat);
    seated = null;
    // 4000: another tab took this seat. Taking it back would only make the two fight over it, so this one stops and says so.
    if (ev && ev.code === 4000) { ws = null; parked = true; outbox.length = 0; emit('replaced', { code: room }); return; }
    // 4003: the server will not seat this phone (its error says why, and usually got here first)
    if (ev && ev.code === 4003) { refused({ message: 'The table didn’t let this phone back in.' }); return; }
    emit('close');
    if (!closedByUs) scheduleReconnect();
  });
  sock.addEventListener('error', () => { try { sock.close(); } catch (e) { /* ignore */ } });
}

let reconnectTimer = null;
function scheduleReconnect(ms) {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connect, ms != null ? ms : backoff + Math.random() * 250);
  backoff = Math.min(backoff * 2, 15000);
}

// Close whatever socket we hold (it may look open and be dead). Every caller reconnects (reconnectNow); a dropped
// socket must never be the end of the story (REVIEW2_ENG 1).
function dropSocket() {
  const old = ws; ws = null; seated = null;
  clearInterval(heartbeat);
  if (old) { try { old.onclose = null; old.close(); } catch (e) { /* ignore */ } }
}
export function reconnectNow() {
  if (!want || parked) return;
  dropSocket(); emit('close');   // the app says so if this takes a while
  backoff = 500;
  scheduleReconnect(0);
}
// The socket's state, for tests and the strip: 'open' | 'connecting' | 'down'
export const socketState = () => (ws && ws.readyState === 1 ? 'open' : ws && ws.readyState === 0 ? 'connecting' : 'down');

export function disconnect() {
  closedByUs = true; want = null; room = null; seated = null; parked = false;
  outbox.length = 0; lapsed = [];   // what was not acked belonged to the room just left
  clearInterval(heartbeat); clearTimeout(reconnectTimer);
  if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
  ws = null;
}

// Background/foreground: iOS suspends a tab and the socket reads OPEN while dead. Hidden > 5 s → fresh socket.
function wireLifecycle() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    const away = hiddenAt ? Date.now() - hiddenAt : 0; hiddenAt = 0;
    if (!want || parked) return;
    if (away > 5000 || !ws || ws.readyState !== 1) reconnectNow(); else raw({ type: 'ping' });
  });
  window.addEventListener('pageshow', (e) => { if (e.persisted && want) reconnectNow(); });
  window.addEventListener('online', () => { if (want) reconnectNow(); });
  // Keep the host awake while in a room (Render's free tier sleeps without HTTP): a tiny GET every 5 minutes.
  setInterval(() => { if (room && !document.hidden) fetch('/ping', { cache: 'no-store' }).catch(() => {}); }, 5 * 60 * 1000);
}
wireLifecycle();

// ---------- hello ----------
// This phone's own random token: a join whose reply never arrived is recognised by it, instead of making a second player
function joinToken() {
  let t = store.get('cc.phone', null);
  if (typeof t !== 'string' || t.length < 16) {
    t = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    store.set('cc.phone', t);
  }
  return t;
}
const sealOf = (code) => { const s = code ? store.get('cc.seal.' + code, null) : null; return s && s.data && Date.now() - (s.at || 0) < 6 * 3600 * 1000 ? s : null; };
// Hello, once the server has said welcome. After a restart (another boot than the copy's) this phone's copy goes first: the
// first phone back may hold an older one, and the server keeps the newest it is offered.
function greet() {
  if (!want || !boot) return;
  const seal = sealOf(want.code);
  if (seal && seal.boot !== boot && !offered) offer(seal); else raw(helloMsg());
}
function offer(seal) { offered = true; restoreCid = nextCid(); raw({ type: 'restore', cid: restoreCid, data: seal.data }); }
// The server will not seat this phone: no reconnecting, and a seat it held there is gone. The app shows why.
function refused(m) {
  const code = want && want.code, held = !!(code && store.get('cc.seat.' + code, null));
  if (code) forgetSeat(code);
  if (held) setAddress(null);
  disconnect();
  emit('error', Object.assign({}, m, { refused: true, held, room: code || null }));
}
function forgetSeat(code) {
  store.del('cc.seat.' + code); store.del('cc.seal.' + code);
  if (store.get('cc.room', null) === code) store.del('cc.room');
}
// "Use this one": this tab takes the seat back from the other. False when the other tab has left the table since.
export function takeOver() {
  if (!want || !store.get('cc.seat.' + want.code, null)) { disconnect(); setAddress(null); return false; }
  parked = false;
  connect();
  return true;
}

function helloMsg() {
  const code = want.code || null;
  const seat = code ? store.get('cc.seat.' + code, null) : null;
  const career = store.get('cc.career', { rating: null, games: 0, seenLines: [] });
  helloCid = nextCid();
  const m = {
    type: 'hello', cid: helloCid,
    name: want.name, code, create: !!want.create,
    seat, seen: store.get('cc.seen', []), career, join: joinToken(),
  };
  if (want.via) m.via = want.via;
  return m;
}

// hello({name, code, create, via}) — connects if needed and (re)sends the hello on every open.
export function hello(h) {
  want = { name: h.name, code: h.code ? h.code.toUpperCase() : null, create: !!h.create, via: h.via || null };
  setName(h.name);
  room = want.code; parked = false;
  for (let i = outbox.length - 1; i >= 0; i--) if (outbox[i].room !== room) outbox.splice(i, 1);
  closedByUs = false;
  if (ws && ws.readyState === 1) greet(); else connect();
}

// ---------- incoming ----------
let appliedEnding = store.get('cc.applied', []);

function handle(m) {
  switch (m.type) {
    case 'ack': {
      forgetSent(m.cid);
      if (m.cid === restoreCid) { restoreCid = null; if (want) raw(helloMsg()); }
      emit('ack', m);
      break;
    }
    case 'state': {
      if (typeof m.now === 'number') offset = m.now - Date.now();
      const g = m.game;
      if (g && g.code) {
        room = g.code; want = want || { name: getName(), code: g.code };
        want.code = g.code; want.create = false;
        store.set('cc.room', g.code);
        setAddress(g.code);
        if (m.you && m.seat) store.set('cc.seat.' + g.code, m.seat);
      }
      rememberFromView(m);
      emit('state', m);
      for (const o of lapsed.splice(0)) emit('dropped', o);   // S10
      break;
    }
    case 'seal':
      if (m.code) store.set('cc.seal.' + m.code, { boot: m.boot, data: m.data, at: Date.now() });
      break;
    case 'seat':
      if (m.code && (m.seat || m.key)) store.set('cc.seat.' + m.code, m.seat || { pid: m.pid, key: m.key });
      if (want && (want.create || want.code === m.code)) { helloCid = null; room = seated = m.code; want.code = m.code; want.create = false; flushOutbox(); }
      break;
    case 'error': {
      if (m.cid) forgetSent(m.cid);   // a refused message must not be replayed on the next reconnect (REVIEW_ENG 1)
      if (m.cid && m.cid === restoreCid) {
        // The copy is no use. Another phone's may have brought the table back, so ask; but not in a stranger's room.
        restoreCid = null;
        if (m.reason === 'other_game') refused(m); else if (want) raw(helloMsg());
        break;
      }
      if (m.cid && m.cid === helloCid) {
        // The room is unknown on the same server that sealed this phone's copy (it closed when every phone was off): offer it
        const seal = (m.reason === 'no_room' || m.reason === 'limited') && !offered ? sealOf(room) : null;
        if (seal) offer(seal); else refused(m);
        break;
      }
      emit('error', m);
      break;
    }
    case 'kicked':
      if (room) forgetSeat(room);
      setAddress(null);
      disconnect();
      emit('kicked', m);
      break;
    case 'caption_check':
      forgetSent(m.cid);   // answered with a question: the answer (Fix it / Keep it) is the message that counts now
      emit('caption_check', m);
      break;
    case 'pong':
    case 'ping':
      break;
    case 'welcome':
      if (staleBuild(m.build)) { reloadPage(); break; }
      boot = m.boot; backoff = 500;
      greet();
      break;
    default:
      emit(m.type, m);
  }
}

function hash6(s) {
  let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(16).slice(0, 6).padStart(6, '0');
}
function monthName(d) {
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
}
// The same normalization as store.norm on the server: letters and digits, lower case, single spaces.
export const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// The Gallery on this phone, merged with what the server holds (OWNER_FINDINGS 5): dedupe by cartoon + normalized caption.
export function mergeGallery(entries) {
  const gal = store.get('cc.gallery', []);
  let changed = false;
  for (const f of entries || []) {
    if (!f || f.cartoonId == null || !f.caption) continue;
    const have = gal.find((e) => e.cartoonId === f.cartoonId && norm(e.caption) === norm(f.caption));
    const at = typeof f.at === 'number' ? f.at : serverNow();
    const table = Array.isArray(f.table) ? f.table.filter((n) => typeof n === 'string' && n).slice(0, 8) : null;
    if (have) {
      // B29: an entry seen before gains the table (and the server's time) when they arrive later, from the server's store
      if (table && table.length && !(Array.isArray(have.table) && have.table.length)) { have.table = table; if (typeof f.at === 'number') have.at = f.at; changed = true; }
      continue;
    }
    gal.push({ cartoonId: f.cartoonId, image: f.image || `card_${f.cartoonId}.jpg`, caption: f.caption, author: f.author || 'Someone', month: f.month || monthName(new Date(at)), at, table: table || [] });
    changed = true;
  }
  if (changed) { gal.sort((a, b) => (b.at || 0) - (a.at || 0)); store.set('cc.gallery', gal); }
  return changed;
}

// cc.seen / cc.career / cc.gallery from each view
function rememberFromView(m) {
  const g = m.game; if (!g) return;
  if (g.cartoon && g.cartoon.id != null) {
    const seen = store.get('cc.seen', []);
    if (!seen.includes(g.cartoon.id)) { seen.push(g.cartoon.id); while (seen.length > 2000) seen.shift(); store.set('cc.seen', seen); }
  }
  if (g.phase === 'ending' && g.ending) {
    const key = `${g.code}|${g.gameNo != null ? 'g' + g.gameNo : g.round}|${(g.ending.verdicts || []).map((v) => v.pid + v.rating).join(',')}`;
    if (!appliedEnding.includes(key)) {
      appliedEnding.push(key); while (appliedEnding.length > 50) appliedEnding.shift();
      store.set('cc.applied', appliedEnding);
      const v = (g.ending.verdicts || []).find((x) => x.pid === m.you);
      if (v) {
        const c = store.get('cc.career', { rating: null, games: 0, seenLines: [] });
        c.rating = v.rating; c.title = v.title; c.games = (c.games || 0) + 1;
        c.seenLines = c.seenLines || [];
        const ids = v.lineKeys && v.lineKeys.length ? v.lineKeys : [v.lineId || hash6(v.line || '')];
        for (const id of ids) if (!c.seenLines.includes(id)) c.seenLines.push(id);
        while (c.seenLines.length > 400) c.seenLines.shift();
        store.set('cc.career', c);
      }
    }
    // The night's one framed caption, once the vote (if there is one) has settled it; mergeGallery drops repeats
    if (g.ending.framed) mergeGallery([Object.assign({ at: serverNow() }, g.ending.framed)]);
  }
  // A phone that was off when it was framed finds it in the next lobby
  if (g.phase === 'lobby' && g.lastGame && g.lastGame.nightWinner) mergeGallery([g.lastGame.nightWinner]);
}

// Old sealed copies are useless after 6 h (the server refuses them); drop them so storage does not fill (REVIEW_ENG 32).
(function pruneSeals() {
  const cutoff = Date.now() - 6 * 3600 * 1000;
  for (const k of store.keys()) {
    if (!k.startsWith('cc.seal.')) continue;
    const s = store.get(k, null);
    if (!s || !s.at || s.at < cutoff) store.del(k);
  }
})();

// Leaving is said once, on this socket, and never replayed; the seat goes with it, so a reload does not walk back in.
export function leaveRoom() {
  if (room) { raw({ type: 'leave', cid: nextCid() }); forgetSeat(room); }
  store.del('cc.room');
  setAddress(null);
  disconnect();
}
