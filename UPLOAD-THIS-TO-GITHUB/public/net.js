// net.js — the socket. hello / outbox with cids and acks / heartbeat / liveness / reconnect / seal + restore.
// Also the phone's own memory: cc.name, cc.seat.<code>, cc.seen, cc.career, cc.gallery, cc.seal.<code>.

const listeners = {};
export function on(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }
function emit(type, data) { for (const fn of listeners[type] || []) fn(data); }

// ---------- storage: localStorage behind try/catch, with an in-memory fallback (private mode, full, disabled) ----------
const mem = new Map();
export const store = {
  get(k, d) {
    try { const v = localStorage.getItem(k); if (v != null) return JSON.parse(v); } catch (e) { /* fall through */ }
    return mem.has(k) ? mem.get(k) : d;
  },
  set(k, v) {
    mem.set(k, v);
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full or private: memory keeps it for this page */ }
  },
  del(k) { mem.delete(k); try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  keys() { try { return Object.keys(localStorage); } catch (e) { return [...mem.keys()]; } },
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
// How this phone arrived: a QR (?via=qr), a link (/g/CODE or ?via=link), or a code typed by hand.
export function viaFromUrl() {
  const v = new URLSearchParams(location.search).get('via');
  if (v === 'qr' || v === 'link') return v;
  return codeFromUrl() ? 'link' : null;
}

// ---------- connection ----------
let ws = null;
// cids are deduped per seat on the server, so they must never repeat across page loads: a random prefix per load
// (a counter in sessionStorage would start over in a new tab and the first messages would be dropped as repeats).
let cidN = 0;
const CID_RUN = Math.random().toString(36).slice(2, 8);
const outbox = [];          // [{cid, msg, at}] unacked
const OUTBOX_MAX_AGE = 15000;   // a message older than this is not replayed on a reconnect (REVIEW_ENG 1)
const DEAD_AFTER = 40000;       // no message from the server for this long = a dead socket (REVIEW_ENG 2)
const CONNECT_MS = 10000;       // a handshake with no reply for this long is abandoned (REVIEW3_ENG N2)
let backoff = 500;
let heartbeat = null;
let want = null;            // the hello we re-send on every (re)connect
let offset = 0;             // serverNow - Date.now()
let closedByUs = false;
let room = null;            // current code
let restoring = false;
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
  outbox.push({ cid, msg: m, at: Date.now() });
  raw(m);
  return cid;
}

function flushOutbox() {
  const now = Date.now();
  // An entry past its age is not replayed; the app is told, so a caption or a bet that never landed is explained (S10)
  for (let i = outbox.length - 1; i >= 0; i--) if (now - outbox[i].at > OUTBOX_MAX_AGE) { const [o] = outbox.splice(i, 1); emit('dropped', o); }
  for (const o of outbox) raw(o.msg);
}

function wsUrl() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

export function connect() {
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
  closedByUs = false;
  try { ws = new WebSocket(wsUrl()); } catch (e) { scheduleReconnect(); return; }
  const sock = ws;
  lastMsgAt = Date.now();
  // Connect watchdog (REVIEW3_ENG N2): a handshake that gets no reply within 10 s is abandoned and retried with the backoff,
  // instead of sitting in CONNECTING until the OS gives up (a minute or more on a phone).
  const watchdog = setTimeout(() => {
    if (sock === ws && sock.readyState === 0) { dropSocket(); scheduleReconnect(); }
  }, CONNECT_MS);
  sock.addEventListener('open', () => {
    clearTimeout(watchdog);
    backoff = 500;
    lastMsgAt = Date.now();
    emit('open');
    if (want) raw(helloMsg());
    flushOutbox();
    clearInterval(heartbeat);
    heartbeat = setInterval(() => {
      if (sock !== ws) return;
      // C13 (REVIEW2_ENG 1): a socket this phone declares dead is dropped AND reconnected at once; the old socket's
      // close listener will not do it (it is no longer `ws`).
      if (Date.now() - lastMsgAt > DEAD_AFTER) { emit('close'); reconnectNow(); return; }
      raw({ type: 'ping' });
    }, 10000);
  });
  sock.addEventListener('message', (ev) => {
    lastMsgAt = Date.now();
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    handle(m);
  });
  sock.addEventListener('close', () => {
    clearTimeout(watchdog);
    if (sock !== ws) return;
    clearInterval(heartbeat);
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
  const old = ws; ws = null;
  clearInterval(heartbeat);
  if (old) { try { old.onclose = null; old.close(); } catch (e) { /* ignore */ } }
}
export function reconnectNow() {
  if (closedByUs && !want) return;
  dropSocket();
  backoff = 500;
  scheduleReconnect(0);
}
// The socket's state, for tests and the strip: 'open' | 'connecting' | 'down'
export const socketState = () => (ws && ws.readyState === 1 ? 'open' : ws && ws.readyState === 0 ? 'connecting' : 'down');

export function disconnect() {
  closedByUs = true; want = null; room = null;
  clearInterval(heartbeat); clearTimeout(reconnectTimer);
  if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
  ws = null;
}

// Background/foreground: iOS suspends a tab and the socket reads OPEN while dead. Hidden > 5 s → fresh socket.
function wireLifecycle() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    const away = hiddenAt ? Date.now() - hiddenAt : 0; hiddenAt = 0;
    if (!want) return;
    if (away > 5000 || !ws || ws.readyState !== 1) reconnectNow(); else raw({ type: 'ping' });
  });
  window.addEventListener('pageshow', (e) => { if (e.persisted && want) reconnectNow(); });
  window.addEventListener('online', () => { if (want) reconnectNow(); });
  // Keep the host awake while in a room (Render's free tier sleeps without HTTP): a tiny GET every 5 minutes.
  setInterval(() => { if (room && !document.hidden) fetch('/ping', { cache: 'no-store' }).catch(() => {}); }, 5 * 60 * 1000);
}
wireLifecycle();

// ---------- hello ----------
function helloMsg() {
  const code = want.code || null;
  const seat = code ? store.get('cc.seat.' + code, null) : null;
  const career = store.get('cc.career', { rating: null, games: 0, seenLines: [] });
  const m = {
    type: 'hello', cid: nextCid(),
    name: want.name, code, create: !!want.create,
    seat, seen: store.get('cc.seen', []), career,
  };
  if (want.via) m.via = want.via;
  return m;
}

// hello({name, code, create, via}) — connects if needed and (re)sends the hello on every open.
export function hello(h) {
  want = { name: h.name, code: h.code ? h.code.toUpperCase() : null, create: !!h.create, via: h.via || null };
  setName(h.name);
  room = want.code;
  closedByUs = false;
  if (ws && ws.readyState === 1) raw(helloMsg()); else connect();
}

// ---------- incoming ----------
let appliedEnding = store.get('cc.applied', []);

function handle(m) {
  switch (m.type) {
    case 'ack': {
      const i = outbox.findIndex((o) => o.cid === m.cid);
      if (i >= 0) outbox.splice(i, 1);
      if (m.restored && want) { restoring = false; raw(helloMsg()); }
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
        if (m.you && m.seat) store.set('cc.seat.' + g.code, m.seat);
        if (Array.isArray(g.galleryEntries)) mergeGallery(g.galleryEntries);
      }
      rememberFromView(m);
      emit('state', m);
      break;
    }
    case 'gallery':
      if (Array.isArray(m.entries)) mergeGallery(m.entries);
      else if (Array.isArray(m.gallery)) mergeGallery(m.gallery);
      emit('gallery', m);
      break;
    case 'seal':
      if (m.code) store.set('cc.seal.' + m.code, { boot: m.boot, data: m.data, at: Date.now() });
      break;
    case 'seat':
      if (m.code && (m.seat || m.key)) store.set('cc.seat.' + m.code, m.seat || { pid: m.pid, key: m.key });
      break;
    case 'error': {
      // A refused message must not be replayed on the next reconnect (REVIEW_ENG 1)
      if (m.cid) { const i = outbox.findIndex((o) => o.cid === m.cid); if (i >= 0) outbox.splice(i, 1); }
      // After a server restart the room is unknown: the first phone back restores it from its seal.
      const unknown = m.reason === 'no_room' || m.code === 'no_room' || /doesn.t exist|unknown room|no such room|not found/i.test(m.message || '');
      const seal = room ? store.get('cc.seal.' + room, null) : null;
      if (unknown && seal && !restoring && Date.now() - (seal.at || 0) < 6 * 3600 * 1000) {
        restoring = true;
        send({ type: 'restore', data: seal.data });
        setTimeout(() => { restoring = false; }, 2000);
        break;
      }
      if (unknown && room) { store.del('cc.room'); }
      emit('error', m);
      break;
    }
    case 'kicked':
      if (room) { store.del('cc.seat.' + room); store.del('cc.seal.' + room); }
      store.del('cc.room');
      want = null; room = null;
      emit('kicked', m);
      break;
    case 'caption_check':
      emit('caption_check', m);
      break;
    case 'pong':
    case 'ping':
    case 'welcome':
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
  if (changed) { gal.sort((a, b) => (b.at || 0) - (a.at || 0)); store.set('cc.gallery', gal.slice(0, 300)); }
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
      mergeGallery((g.ending.framed || []).map((f) => Object.assign({ at: serverNow() }, f)));
    }
  }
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

export function leaveRoom() {
  if (room) send({ type: 'leave' });
  store.del('cc.room');
  disconnect();
}
