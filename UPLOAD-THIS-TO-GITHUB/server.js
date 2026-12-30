// server.js — Closed Caption: HTTP (Express 5) + WebSocket (ws) + rooms + timers + the sealed-copy restore.
//
// The game itself lives in engine.js (pure). This file owns sockets, seats and keys, cid dedupe, the one timer per
// room, heartbeats, the sealed copies phones hold against a restart, and room cleanup.
'use strict';
const express = require('express');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { WebSocketServer } = require('ws');
const E = require('./engine');
const Store = require('./store');
const Stats = require('./stats');
const { polish } = require('./polish');

const PORT = Number(process.env.PORT) || 3000;
const BOOT = crypto.randomBytes(4).toString('hex');            // changes on every restart; phones tell a restart from a closed room
const PUBLIC = path.join(__dirname, 'public');
const INDEX = path.join(PUBLIC, 'index.html');
const HEARTBEAT_MS = 15000, SEAL_EVERY_MS = 20000, ROOM_IDLE_MS = 60 * 60000, CIDS_KEPT = 500, MAX_ROOMS = 2000;
const SEAL_CIDS = 200;                                          // S2: the sealed copy carries the last 200 cids (the outbox replays at most 15 s)
const RESTORE_WINDOW_MS = 60000;                                // after a restart, a newer copy may still replace an older one this long, even once someone has acted
const TEST_HOOKS = process.env.TEST_HOOKS === '1';              // GET /__test/mute?pid=&ms= (e2e only; never set in production)
const HELLO_MS = Number(process.env.HELLO_MS) > 0 ? Number(process.env.HELLO_MS) : 10000;                                         // a socket that has not said hello by then is closed
const MAX_PAYLOAD = 32 * 1024;                                  // one message (and so one sealed copy) at most
const MSG_RATE = { perSec: 10, burst: 20 };                     // per socket; over it the socket is closed (4008)
const MAX_SOCKETS_PER_IP = 40;
const BUILD = String(process.env.RENDER_GIT_COMMIT || process.env.BUILD || Date.now()).slice(0, 40);   // cache-busting token the client reads
const YEAR = 365 * 24 * 3600;
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';                // no I or O (and no digits), so a code reads aloud cleanly
const SEAL_KEY = crypto.createHash('sha256').update('seal|' + (process.env.RESTORE_KEY || 'dev')).digest();
if (!process.env.RESTORE_KEY) console.warn('RESTORE_KEY is not set: sealed copies use the dev key');

const log = (...a) => console.log(new Date().toISOString(), ...a);

/* ── HTTP ── */
const app = express();
app.disable('x-powered-by');
// Behind Cloudflare → Render. The client's address (the rate-limit / per-address key) is `True-Client-IP`, else
// `CF-Connecting-IP`, else the FIRST X-Forwarded-For entry (Render puts the real client first; the last hop is a Cloudflare
// edge, which every phone on the service would share), else the socket. The first entry is spoofable, but a spoof is never
// shared: it only buys the spoofer its own bucket. `trust proxy: true` makes req.ip the same first entry for Express routes
// (req.ip is unused today; addressOf is the one key). REVIEW2_ENG 2 / S1.
app.set('trust proxy', true);
try { app.use(require('compression')()); } catch (e) { console.warn('(compression not installed)'); }
app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff').set('Referrer-Policy', 'same-origin'); next(); });
app.get('/healthz', (req, res) => res.set('Cache-Control', 'no-store').type('text').send('ok'));
app.get('/ping', (req, res) => res.set('Cache-Control', 'no-store').status(204).end());   // the phone may call it on visibilitychange
// Test hook (TEST_HOOKS=1 only): mute the server's JSON sends to one seated phone for `ms` (protocol pings still flow), so
// the e2e can prove the phone's own liveness check reconnects it (C13 / REVIEW2_ENG 1). 404 unless enabled.
if (TEST_HOOKS) app.get('/__test/mute', (req, res) => {
  const pid = typeof req.query.pid === 'string' ? req.query.pid : '', ms = Math.min(600000, Math.max(0, Number(req.query.ms) || 0));
  let ws = null;
  for (const r of rooms.values()) if (r.sockets.has(pid)) ws = r.sockets.get(pid);
  if (!ws) return res.status(404).set('Cache-Control', 'no-store').json({ muted: false });
  ws.mutedUntil = now() + ms;
  log('test hook: muted', pid, 'for', ms, 'ms');
  res.set('Cache-Control', 'no-store').json({ muted: true, pid, ms });
});
app.get('/build.json', (req, res) => res.set('Cache-Control', 'no-store').json({ build: BUILD }));
app.get('/status', (req, res) => {
  const live = [...rooms.values()].map(r => [...r.sockets.values()].filter(ws => ws.readyState === 1).length);
  const withPhones = [...rooms.values()].filter((r, i) => live[i] > 0);
  res.set('Cache-Control', 'no-store').json({
    phones: live.reduce((a, b) => a + b, 0),
    rooms: withPhones.length,
    gamesInProgress: withPhones.filter(r => !['lobby', 'ending'].includes(r.game.phase)).length,
  });
});
// A private tally, counts only: /stats?k=<STATS_KEY>; without the key it does not exist
app.get('/stats', (req, res, next) => {
  const want = process.env.STATS_KEY || '', k = typeof req.query.k === 'string' ? req.query.k : '';
  const a = crypto.createHash('sha256').update(want).digest(), b = crypto.createHash('sha256').update(k).digest();
  if (!want || !crypto.timingSafeEqual(a, b)) return next();
  res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex').json(Stats.report());
});
// Deck upgrades (owner, Dec 27): the fakes that beat the real caption, oldest first: /upgrades?k=<STATS_KEY>; without the key it does not exist
app.get('/upgrades', (req, res, next) => {
  const want = process.env.STATS_KEY || '', k = typeof req.query.k === 'string' ? req.query.k : '';
  const a = crypto.createHash('sha256').update(want).digest(), b = crypto.createHash('sha256').update(k).digest();
  if (!want || !crypto.timingSafeEqual(a, b)) return next();
  res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex').json(Store.allUpgrades());
});
// index.html is served through a tiny template: every literal __CC_BUILD__ (or __BUILD__) becomes the build token, and
// window.CC_BUILD is set before the first script unless the page sets it itself, so the client can version its imports
// (`?v=`). Re-read when the file changes (dev).
let indexCache = { mtime: 0, html: null };
function indexHtml() {
  let st;
  try { st = fs.statSync(INDEX); } catch (e) { return null; }
  if (indexCache.html && st.mtimeMs === indexCache.mtime) return indexCache.html;
  let html = fs.readFileSync(INDEX, 'utf8').split('__CC_BUILD__').join(BUILD).split('__BUILD__').join(BUILD);
  const tag = `<script>window.CC_BUILD=${JSON.stringify(BUILD)};</script>`;
  if (!html.includes('window.CC_BUILD')) {
    const i = html.search(/<script\b/i);
    html = i >= 0 ? html.slice(0, i) + tag + '\n' + html.slice(i) : html.replace(/<\/head>/i, tag + '\n</head>');
  }
  indexCache = { mtime: st.mtimeMs, html };
  return html;
}
// B12(b) / D5: the page is served with absolute Open Graph tags built from the request (proto + host), and `/g/<code>` with the
// room's own title and description ("Nick’s table · Closed Caption"), plus `window.CC_ROOM = { code, host } | null` so the Join
// screen can greet before the first `state`. PROTOCOL.md, Decisions, "Panel build (Dec 26)".
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const jsonForScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
function originOf(req) {
  const fwd = String(req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  const proto = fwd === 'http' || fwd === 'https' ? fwd : (req.protocol === 'https' ? 'https' : 'http');
  const fwdHost = String(req.get('x-forwarded-host') || '').split(',')[0].trim();   // trust proxy: the public host when a proxy rewrote Host
  const host = String(fwdHost || req.get('host') || `localhost:${PORT}`).replace(/[^A-Za-z0-9.:\-\[\]]/g, '').slice(0, 253) || 'localhost';
  return `${proto}://${host}`;
}
const OG_DESC_ROOM = (code) => `Room ${code}. Everyone sees the same cartoon; everyone writes a fake caption. Three to eight phones.`;
function pageFor(req, code) {
  const base = indexHtml();
  if (!base) return null;
  const origin = originOf(req);
  const room = code ? rooms.get(code) : null;
  const host = room && room.game.players.find(p => p.id === room.game.hostId);
  const hostName = host ? (host.displayName || host.name) : null;
  const ccRoom = room ? { code, host: hostName } : null;
  const title = code ? (hostName ? `${hostName}’s table · Closed Caption` : `Closed Caption · Room ${code}`) : null;
  const desc = code ? OG_DESC_ROOM(code) : null;
  const pageUrl = origin + (code ? `/g/${code}` : '/');
  let html = base;
  if (title) html = html.replace(/<meta property="og:title" content="[^"]*">/, () => `<meta property="og:title" content="${escAttr(title)}">`);
  if (desc) html = html.replace(/<meta property="og:description" content="[^"]*">/, () => `<meta property="og:description" content="${escAttr(desc)}">`);
  html = html.replace(/<meta property="og:image" content="[^"]*">/, () => `<meta property="og:image" content="${escAttr(origin + '/og-image.png')}">`);
  html = html.replace(/<meta property="og:url" content="[^"]*">\n?/g, '').replace(/<meta name="twitter:card" content="[^"]*">\n?/g, '');
  const extra = `<meta property="og:url" content="${escAttr(pageUrl)}">\n<meta name="twitter:card" content="summary_large_image">`;
  if (/<meta property="og:image"/.test(html)) html = html.replace(/<meta property="og:image" content="[^"]*">/, (m) => `${m}\n${extra}`);
  else html = html.replace(/<\/head>/i, `<meta property="og:image" content="${escAttr(origin + '/og-image.png')}">\n${extra}\n</head>`);
  // twitter:* mirror the og:* when the page carries them
  if (title) html = html.replace(/<meta name="twitter:title" content="[^"]*">/, () => `<meta name="twitter:title" content="${escAttr(title)}">`);
  if (desc) html = html.replace(/<meta name="twitter:description" content="[^"]*">/, () => `<meta name="twitter:description" content="${escAttr(desc)}">`);
  html = html.replace(/<meta name="twitter:image" content="[^"]*">/, () => `<meta name="twitter:image" content="${escAttr(origin + '/og-image.png')}">`);
  const roomJson = jsonForScript(ccRoom);
  if (html.includes('__CC_ROOM__')) html = html.split('__CC_ROOM__').join(roomJson);
  else {
    const tag = `<script>window.CC_ROOM=${roomJson};</script>`;
    const i = html.search(/<script\b/i);
    html = i >= 0 ? html.slice(0, i) + tag + '\n' + html.slice(i) : html.replace(/<\/head>/i, tag + '\n</head>');
  }
  return html;
}
function sendIndex(req, res) {
  const code = req.params && req.params.code !== undefined ? cleanCode(req.params.code) : null;
  // The page names the room's host: addresses that keep trying codes get it without the name, like the hello's own limit
  const guess = code && !rooms.has(code) && limited(addressOf(req), 'guesses', GUESS_LIMIT);
  const html = pageFor(req, guess || (code && overLimit(addressOf(req), 'guesses', GUESS_LIMIT)) ? null : code);
  if (!html) return res.status(503).type('text').send('The app is not built yet.');
  res.set('Cache-Control', 'no-cache').type('html').send(html);
}
app.get('/g/:code', sendIndex);                                 // the invite link: the app reads the code from the path
app.get(['/', '/index.html'], sendIndex);
app.use(express.static(PUBLIC, {
  index: false, etag: true, lastModified: true,
  setHeaders(res, file) {
    const rel = path.relative(PUBLIC, file).split(path.sep).join('/');
    if (/^(fonts|images|living|icons)\//.test(rel)) res.set('Cache-Control', `public, max-age=${YEAR}, immutable`);   // versioned with ?v=
    else if (/\.(html|js|css|json|webmanifest)$/.test(rel)) res.set('Cache-Control', 'no-cache');                   // revalidate (ETag)
    else res.set('Cache-Control', 'public, max-age=86400');
  },
}));

// A link that can't be read (a broken %-code) gets the front page's plain refusal, never the server's own insides
app.use((err, req, res, next) => { if (res.headersSent) return next(err); res.status(err.status || 500).type('text').send(err.status === 400 ? 'That link doesn’t work. Ask for a new one.' : 'Something went wrong. Try again.'); });
const server = http.createServer(app);
server.keepAliveTimeout = 65000;   // longer than Render's proxy idle timeout, so the proxy never reuses a connection Node just closed (sporadic 502s)
server.headersTimeout = 66000;
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_PAYLOAD });

/* ── rooms ── */
// code → { code, game, sockets: Map pid→ws, keys: {pid: seatKey}, cids: [], cidSet: Set, timer, sealTag, sealAt,
//          lastPhoneAt, restoredAt, actedSince, log, beatSynced, joins, pending }
//   joins: { phone's join token: pid }, so a join whose reply was lost finds its seat again instead of making a second player
//   pending: { pid: the caption waiting on "Fix the spelling?" }, filed as sent if the writing ends first
//   log: what players did since a restore (RESTORE_WINDOW_MS), so a newer copy arriving late loses none of it
const rooms = new Map();
const now = () => Date.now();

function newCode() {
  for (let tries = 0; tries < 50; tries++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)];
    if (!rooms.has(c)) return c;
  }
  return null;
}
function newRoom(code, game) {
  const room = { code, game, sockets: new Map(), keys: {}, cids: [], cidSet: new Set(), timer: null, sealTag: '', sealAt: 0, lastPhoneAt: now(), restoredAt: 0, actedSince: false, log: [], beatSynced: 0, joins: {}, pending: {} };
  rooms.set(code, room);
  return room;
}
// A seat that is no longer that phone's: its key, its join token and its waiting caption go
function forget(room, pid) {
  delete room.keys[pid]; delete room.pending[pid];
  for (const t of Object.keys(room.joins)) if (room.joins[t] === pid) delete room.joins[t];
}
function dropRoom(room, why) {
  clearTimeout(room.timer);
  for (const ws of room.sockets.values()) try { ws.close(4002, 'room closed'); } catch (e) {}
  rooms.delete(room.code);
  log('room closed', room.code, why);
}

/* ── the sealed copy ── */
// Every phone holds an encrypted, signed copy of its room (AES-256-GCM, which is a MAC and more: the copy carries the
// real caption and everyone's bets, so it must be unreadable on the phone). After a restart the first copy back wins.
// S2 (seal diet): the copy leaves out `players[].seen` and `players[].career.seenLines`: every phone re-sends both in its next
// hello and `connect` merges them, so they would only make the copy outgrow one message. Cids: the last 200.
function sealPlain(room) {
  const game = { ...room.game, players: room.game.players.map(p => ({ ...p, seen: [], career: p.career ? { ...p.career, seenLines: [] } : p.career })) };
  return { v: 1, game, keys: room.keys, joins: room.joins, cids: room.cids.slice(-SEAL_CIDS), sealedAt: now() };
}
function seal(room) {
  const plain = sealPlain(room);
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', SEAL_KEY, iv);
  const body = Buffer.concat([c.update(zlib.deflateSync(Buffer.from(JSON.stringify(plain)))), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
function unseal(blob) {
  try {
    const b = Buffer.from(String(blob || ''), 'base64url');
    if (b.length < 30 || b.length > MAX_PAYLOAD) return null;   // a copy must fit in one message
    const d = crypto.createDecipheriv('aes-256-gcm', SEAL_KEY, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    const plain = JSON.parse(zlib.inflateSync(Buffer.concat([d.update(b.subarray(28)), d.final()])).toString());
    if (!plain || plain.v !== 1 || !plain.game || !plain.game.code || !Array.isArray(plain.game.players)) return null;
    if (now() - plain.sealedAt > 6 * 3600 * 1000) return null;   // a copy older than six hours is another night
    return plain;
  } catch (e) { return null; }
}
function sealTag(room) {
  const g = room.game;
  return [g.phase, g.step, g.round, g.gameNo, g.players.length, g.players.map(p => p.id + (p.gone ? 'g' : '') + (p.connected ? '' : 'd')).join(','),
    Object.keys(g.subs).length, g.chips.length, g.captions.map(c => (c.beat ? 'b' : '-')).join(''), g.flipped, g.stolen ? g.stolen.chipId : '',
    g.cartoon ? g.cartoon.id : '', g.ending && g.ending.framed ? 'f' : '', g.hostId, g.dealerId, JSON.stringify(g.settings), Object.keys(g.finaleVotes).length, Object.keys(room.keys).join(','), g.lastActivity].join('|');
}

/* ── sending ── */
const send = (ws, obj) => { if (ws && ws.readyState === 1 && !(ws.mutedUntil > now())) ws.send(JSON.stringify(obj)); };
// A copy that could never come back (ws refuses > MAX_PAYLOAD on the way in) is not sent; it is logged instead
function sealIfFits(room) {
  const data = seal(room);
  if (data.length > MAX_PAYLOAD - 1024) { console.warn('seal skipped', room.code, data.length, 'bytes exceeds', MAX_PAYLOAD - 1024); return null; }
  return data;
}
function broadcast(room, sealTo = null) {
  const t = now(), tag = sealTag(room);
  let sealed = null;
  if (tag !== room.sealTag || t - room.sealAt > SEAL_EVERY_MS) { room.sealTag = tag; room.sealAt = t; sealed = sealIfFits(room); }
  for (const [pid, ws] of room.sockets) {
    if (ws.readyState !== 1) continue;
    send(ws, { type: 'state', you: pid, now: t, game: E.viewFor(room.game, pid, t) });
    if (ws.bufferedAmount >= 64 * 1024) continue;   // a stalled phone gets the next one
    const data = sealed || (sealTo === pid ? sealIfFits(room) : null);
    if (data) send(ws, { type: 'seal', code: room.code, boot: BOOT, data });
  }
}

/* ── timers: one per room, from the engine's next deadline ── */
let closing = false;
function schedule(room) {
  clearTimeout(room.timer); room.timer = null;
  if (closing || rooms.get(room.code) !== room) return;   // by object: a room replaced by a restored copy never fires again
  const d = E.nextDeadline(room.game, now());
  if (!d) return;
  room.timer = setTimeout(() => {
    room.timer = null;
    if (rooms.get(room.code) !== room) return;
    // The caption filed may have moved the table on: this clock is then spent
    try { const at = spotOf(room.game); fileWaiting(room, d); if (at === spotOf(room.game)) act(room, null, d.action); else schedule(room); } catch (e) { console.error('timer failed', room.code, e); room.timer = setTimeout(() => { room.timer = null; schedule(room); }, 1000); }   // back off: an overdue clock would fire again at once
  }, Math.max(0, d.at - now()));
}

// A caption still waiting on "Fix the spelling?" when the writing ends (the clock, or its phone off too long) is filed as sent
function fileWaiting(room, due) {
  if (room.game.phase !== 'write') return;
  const at = Math.max(now(), due.at);   // a timer can fire a millisecond early
  for (const [pid, w] of Object.entries(room.pending)) {
    const g = room.game, p = g.players.find(x => x.id === pid);
    if (g.phase !== 'write' || !g.cartoon || w.cartoonId !== g.cartoon.id || g.subs[pid] !== undefined) { delete room.pending[pid]; continue; }
    const off = p && !p.connected && p.disconnectedAt && at - p.disconnectedAt >= E.AWAY_WAIT_WRITE_MS;
    if (due.action.which !== 'timer' && !off) continue;
    delete room.pending[pid];
    act(room, null, { type: 'caption', pid, text: w.text, raw: w.raw, cartoonId: w.cartoonId });
  }
}

/* ── one action through the engine, then everything that follows ── */
const NOT_PLAY = new Set(['tick', 'clock_end', 'connect', 'disconnect']);   // the room's own clocks and sockets: nobody acted
// Called before a player's action is applied: after a restore the action is kept with the moment it was made at (see `restore`)
function logPlay(room, action, at) {
  room.actedSince = true;
  if (!room.restoredAt) return;
  if (now() - room.restoredAt < RESTORE_WINDOW_MS) room.log.push({ at, action }); else room.log = [];
}
function act(room, ws, action, cid = null) {
  const at = room.restoredAt && !NOT_PLAY.has(action.type) ? spotOf(room.game) : null;
  const before = room.game.players.map(p => p.id);
  const phaseBefore = room.game.phase, gameNoBefore = room.game.gameNo;
  E.apply(room.game, action, now());
  const refused = !!room.game.error;
  if (refused) {
    // A refused action's cid is remembered too: a replay after a reconnect is acked, never applied in a later context
    if (ws && cid) remember(room, ws.pid + ':' + cid);
    if (ws) send(ws, { type: 'error', message: room.game.error, cid });
  } else {
    if (ws && cid) { remember(room, ws.pid + ':' + cid); send(ws, { type: 'ack', cid }); }
    if (!NOT_PLAY.has(action.type)) logPlay(room, action, at);
  }
  // A refused tap can still find something due (the vote's clock): whatever changed goes out either way
  if (room.game.changed) {
    // Seats that are no longer there (removed by the host, or gone) hear it and are unseated
    for (const pid of before) if (!room.game.players.some(p => p.id === pid)) {
      const s = room.sockets.get(pid);
      if (s) { send(s, { type: 'kicked' }); s.pid = null; s.code = null; room.sockets.delete(pid); }
      forget(room, pid);
    }
    if (phaseBefore !== room.game.phase) log('room', room.code, 'phase', room.game.phase, 'round', room.game.round);
    if (room.game.gameNo !== gameNoBefore) Stats.started(room.game.players.filter(p => !p.gone).length);
    if (phaseBefore !== 'ending' && room.game.phase === 'ending') Stats.finished();
    syncFramed(room);
    broadcast(room);
  }
  schedule(room);   // always: a tick that changed nothing must not drop the room's next clock
  return !refused;
}
function remember(room, cid) {
  room.cids.push(cid); room.cidSet.add(cid);
  while (room.cids.length > CIDS_KEPT) room.cidSet.delete(room.cids.shift());
}
// Every fake that beats the real caption is logged at once as a deck-upgrade candidate for the owner (never shown in the game).
// The night's one framed caption goes into the server's Gallery store, stamped as framed at a real table.
const signFrame = (f) => crypto.createHmac('sha256', SEAL_KEY).update(f.cartoonId + '|' + Store.norm(f.caption)).digest('hex').slice(0, 32);
function syncFramed(room) {
  const list = room.game.beatTonight;
  for (; room.beatSynced < list.length; room.beatSynced++) {
    const f = list[room.beatSynced];
    log('room', room.code, 'beat the real one', f.cartoonId);
    Store.addUpgrade({ cartoonId: f.cartoonId, caption: f.caption, author: f.author, at: f.at, table: f.table || [], fooled: f.fooled || 0 });
  }
  if (room.beatSynced > list.length) room.beatSynced = list.length;   // a new game: the list started over
  const w = (room.game.ending && room.game.ending.framed) || (room.game.lastGame && room.game.lastGame.nightWinner);   // a Play again mid-vote settles it on the way to the lobby
  if (w && Store.add({ cartoonId: w.cartoonId, image: w.image, caption: w.caption, author: w.author, table: w.table || [], at: w.at, sig: signFrame(w) })) log('room', room.code, 'framed', w.cartoonId);   // B29: the table travels; Store.add drops repeats
}

/* ── seats ── */
const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

/* ── rate limits (per address, in memory): rooms made, and wrong-code guesses ── */
const CREATE_LIMIT = { n: 20, ms: 60 * 60000 }, GUESS_LIMIT = { n: 60, ms: 10 * 60000 };
const limits = new Map();   // ip → { creates: [ms], guesses: [ms] }
function limited(ip, kind, lim) {
  const t = now();
  let e = limits.get(ip);
  if (!e) { e = { creates: [], guesses: [] }; limits.set(ip, e); }
  const list = e[kind].filter(at => t - at < lim.ms);
  e[kind] = list;
  if (list.length >= lim.n) return true;
  list.push(t);
  return false;
}
const overLimit = (ip, kind, lim) => { const e = limits.get(ip), t = now(); return !!e && e[kind].filter(at => t - at < lim.ms).length >= lim.n; };
setInterval(() => {   // forget quiet addresses
  const t = now();
  for (const [ip, e] of limits) if (!e.creates.some(at => t - at < CREATE_LIMIT.ms) && !e.guesses.some(at => t - at < GUESS_LIMIT.ms)) limits.delete(ip);
}, 5 * 60000).unref();
// The client's address as the platform presents it (S1): True-Client-IP → CF-Connecting-IP → the FIRST X-Forwarded-For entry
// → the socket. Returns { ip, header } so the server can log which header carried it (boot and the first 20 connections).
function addressWithHeader(req) {
  const h = (req && req.headers) || {};
  for (const name of ['true-client-ip', 'cf-connecting-ip']) {
    if (typeof h[name] === 'string' && h[name].trim()) return { ip: h[name].trim().slice(0, 64), header: name };
  }
  const fwd = h['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) { const parts = fwd.split(',').map(x => x.trim()).filter(Boolean); if (parts.length) return { ip: parts[0].slice(0, 64), header: 'x-forwarded-for' }; }
  return { ip: (req && req.socket && req.socket.remoteAddress) || 'unknown', header: 'socket' };
}
const addressOf = (req) => addressWithHeader(req).ip;
let addrLogged = 0;
const ADDR_LOG_FIRST = 20;
const socketsPerIp = new Map();

function seat(room, ws, pid, msg) {
  // One seat per socket; one socket per seat (a second phone on the same key replaces the first)
  if (ws.code && (ws.code !== room.code || ws.pid !== pid)) unseat(ws);
  const old = room.sockets.get(pid);
  if (old && old !== ws) { old.pid = null; old.code = null; try { old.close(4000, 'replaced'); } catch (e) {} setTimeout(() => old.terminate(), 2000).unref(); }   // a dead one never answers the close, and would count against its address
  ws.pid = pid; ws.code = room.code;
  room.sockets.set(pid, ws);
  const wasSeated = room.game.players.some(p => p.id === pid);
  E.apply(room.game, { type: 'connect', pid, seen: Array.isArray(msg.seen) ? msg.seen.slice(0, 2000) : null, career: msg.career }, now());
  if (room.game.error) {   // back after being gone to a table that filled up: say so, drop the key and let go of the socket
    log('connect refused', room.code, pid, room.game.error);
    send(ws, { type: 'error', message: room.game.error, cid: msg.cid || null });
    ws.pid = null; ws.code = null; room.sockets.delete(pid);
    forget(room, pid);   // REVIEW2_ENG 15: the next hello with that key is a plain join (refused in words, no 4003 loop)
    try { ws.close(4003, 'refused'); } catch (e) {}
    return wasSeated;
  }
  // The seat key goes out only once the engine has accepted the connect (REVIEW2_ENG 15)
  if (!room.keys[pid]) room.keys[pid] = crypto.randomBytes(16).toString('base64url');
  const token = joinToken(msg);
  if (token) { for (const t of Object.keys(room.joins)) if (room.joins[t] === pid) delete room.joins[t]; room.joins[token] = pid; }   // one per seat
  send(ws, { type: 'seat', code: room.code, pid, key: room.keys[pid], seat: { pid, key: room.keys[pid] } });
  if (msg.cid) { remember(room, pid + ':' + msg.cid); send(ws, { type: 'ack', cid: msg.cid }); }
  send(ws, { type: 'gallery', entries: Store.recent(300).map(e => ({ cartoonId: e.cartoonId, image: e.image, caption: e.caption, author: e.author, month: e.month, table: e.table || [], at: e.at })) });   // E2: merge into cc.gallery
  room.lastPhoneAt = now();
  syncFramed(room);
  broadcast(room, pid);
  schedule(room);
  return wasSeated;
}
function unseat(ws) {
  const room = ws.code && rooms.get(ws.code), pid = ws.pid;
  ws.pid = null; ws.code = null;
  if (!room || !pid || room.sockets.get(pid) !== ws) return;
  room.sockets.delete(pid);
  room.lastPhoneAt = now();
  act(room, null, { type: 'disconnect', pid });
}

// The phone's own random token, sent with every hello: a join whose reply was lost is recognised by it
const joinToken = (msg) => (typeof msg.join === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(msg.join) ? msg.join : null);

function hello(ws, msg) {
  const cid = msg.cid || null;
  const name = E.cleanName(msg.name);
  const err = (message, extra = {}) => send(ws, { type: 'error', message, cid, ...extra });
  // Pages from before Dec 29 can't show today's steps: they would sit at the table with no button. (Every page since sends `join`.)
  if (!msg.join) return err('Closed Caption has been updated. Refresh this page to play.', { reason: 'old_page' });
  if (msg.create && ws.pid && rooms.has(ws.code)) return seat(rooms.get(ws.code), ws, ws.pid, msg);   // the room is open already: one tap too many
  if (msg.create) {
    if (!name) return err('Enter your name.');
    if (rooms.size >= MAX_ROOMS) return err('The server is full tonight. Try again in a minute.');
    if (limited(ws.ip, 'creates', CREATE_LIMIT)) return err('That’s a lot of rooms from one place. Try again in an hour.');
    const code = newCode();
    if (!code) return err('No room codes left. Try again in a minute.');
    const room = newRoom(code, E.createGame({ code, now: now() }));
    const pid = newPid();
    E.apply(room.game, { type: 'join', pid, name, seen: msg.seen, career: msg.career }, now());
    log('room', code, 'created by', pid);
    return seat(room, ws, pid, msg);
  }
  const code = cleanCode(msg.code);
  const room = rooms.get(code);
  if (!room) {
    if (limited(ws.ip, 'guesses', GUESS_LIMIT)) return err('Too many wrong codes. Take a breath and try again in a few minutes.', { reason: 'limited' });
    return err('That room doesn’t exist.', { reason: 'no_room' });
  }
  // Back to a seat: the key says which (a bare key string, or the stored { pid, key })
  const key = typeof msg.seat === 'string' ? msg.seat : msg.seat && typeof msg.seat === 'object' ? msg.seat.key : null;
  if (key) {
    const pid = Object.keys(room.keys).find(id => room.keys[id] === key && room.game.players.some(p => p.id === id));
    if (pid) { log('room', code, 'reclaimed', pid); return seat(room, ws, pid, msg); }
  }
  // The join went through but its reply never arrived: the same phone gets the same seat (never one it left or was removed from)
  const token = joinToken(msg), had = token && Object.hasOwn(room.joins, token) ? room.joins[token] : null;
  if (had && room.keys[had] && room.game.players.some(p => p.id === had)) { log('room', code, 'joined again', had); return seat(room, ws, had, msg); }
  if (!name) return err('Enter your name.');
  const pid = newPid(), join = { type: 'join', pid, name, seen: msg.seen, career: msg.career };
  E.apply(room.game, join, now());
  if (room.game.error) return err(room.game.error);
  logPlay(room, join, null);
  Stats.joined(msg.via);
  log('room', code, 'joined', pid);
  return seat(room, ws, pid, msg);
}
const newPid = () => 'p_' + crypto.randomBytes(4).toString('base64url').replace(/[^a-zA-Z0-9]/g, 'x').slice(0, 5);

// How far a game has got, compared left to right: game, back in the lobby after it, round, deals, step of the round
function progressOf(g) {
  const lobby = g.phase === 'lobby';
  return [g.gameNo || 0, lobby ? 1 : 0, ...(lobby ? [0, 0, 0, 0, 0] : [g.round || 0, (g.usedCardIds || []).length, E.PHASES.indexOf(g.phase), g.step || 0, g.flipped ? 1 : 0])];
}
function isBehind(g, other) {
  const a = progressOf(g), b = progressOf(other), i = a.findIndex((v, k) => v !== b[k]);
  return i >= 0 && a[i] < b[i];
}
// The exact moment an action was made at: the step, the cartoon and the list on the table
const spotOf = (g) => JSON.stringify([progressOf(g), g.cartoon ? g.cartoon.id : null, (g.captions || []).map(c => [c.key, c.text])]);

// After a restart: a phone hands back its sealed copy. The first copy in brings the room back, and it may be an old one (a
// phone asleep since an earlier round). So a copy of the same game sealed later replaces it: at any time while nobody has
// acted, and for RESTORE_WINDOW_MS after the first restore even if someone has, unless the table has already got further than
// that copy. What was done in between is not lost: it is put onto the newer copy where it still fits (`carryOver`).
function restore(ws, msg) {
  const cid = msg.cid || null;
  const refuse = (reason) => send(ws, { type: 'error', message: 'That copy can’t be used.', reason, cid });
  const plain = unseal(msg.data);
  if (!plain) return refuse('bad_copy');
  const code = plain.game.code, cur = rooms.get(code);
  // REVIEW2_ENG 17: the code is taken by a different game (a fresh room, or another night's copy): this copy is not it
  if (cur && cur.game.createdAt !== plain.game.createdAt) return refuse('other_game');
  E.upgrade(plain.game);   // a copy from an older version of the app
  const newer = cur && cur.restoredAt && plain.sealedAt > cur.sealedAt
    && !isBehind(plain.game, cur.game)   // the room's own clocks move the table on too, with nobody tapping
    && (!cur.actedSince || now() - cur.restoredAt < RESTORE_WINDOW_MS);
  if (!cur || newer) {
    if (cur) clearTimeout(cur.timer);
    const room = newRoom(code, plain.game);
    room.keys = plain.keys || {};
    room.joins = { ...(plain.joins || {}) };
    room.cids = Array.isArray(plain.cids) ? plain.cids.slice(-CIDS_KEPT) : [];
    room.cidSet = new Set(room.cids);
    room.restoredAt = now(); room.sealedAt = plain.sealedAt;
    room.beatSynced = 0;   // Store.add dedupes, so re-adding tonight's frames after a restart is safe and keeps the store whole
    // The table's time stood still while the server was down (a free host sleeps through a dinner break): those who were on are
    // off from now, and those already off have been so no longer than they had when the copy was made
    const slept = Math.max(0, now() - plain.sealedAt);
    for (const p of room.game.players) {
      if (p.connected) { p.connected = false; p.disconnectedAt = now(); } else if (p.disconnectedAt) p.disconnectedAt += slept;
    }
    freshClocks(room.game);
    if (cur) carryOver(cur, room);
    log('room', code, cur ? 'restored from a newer copy' : 'restored', room.game.phase, 'round', room.game.round);
    if (cur && room.sockets.size) broadcast(room);
    schedule(room);
  }
  send(ws, { type: 'ack', cid, restored: code });
}
// The room a newer copy replaces: its phones come along, and so does what they did since the restore. Someone who sat down or
// left has done so whatever the copy says; any other action counts only at the exact moment it was made at (else the copy,
// which is further on, already has that step played).
function carryOver(cur, room) {
  const seated = (pid) => room.game.players.some(p => p.id === pid);
  const connect = () => { for (const [pid, s] of cur.sockets) if (!room.sockets.has(pid) && seated(pid)) { room.sockets.set(pid, s); E.apply(room.game, { type: 'connect', pid }, now()); } };
  room.restoredAt = cur.restoredAt; room.actedSince = cur.actedSince; room.log = cur.log; room.pending = cur.pending;
  for (const c of cur.cids) if (!room.cidSet.has(c)) remember(room, c);   // acked already: a replay of one is never applied twice
  connect();
  for (const { at, action } of cur.log) {
    if (action.type === 'join' || action.type === 'leave' || at === spotOf(room.game)) E.apply(room.game, action, now());
    if (action.type === 'leave') forget(room, action.pid);
    if (action.type === 'join' && seated(action.pid) && cur.keys[action.pid]) room.keys[action.pid] = cur.keys[action.pid];
  }
  for (const [t, pid] of Object.entries(cur.joins)) if (seated(pid) && room.keys[pid]) room.joins[t] = pid;
  connect();
  // A seat the newer copy no longer has (pruned before the restart): that phone reconnects and joins like anyone else
  for (const [pid, s] of cur.sockets) if (!room.sockets.has(pid)) { s.pid = null; s.code = null; try { s.close(4002, 'seat gone'); } catch (e) {} }
}

// A restored room gets its clocks back whole: the table lost them to the restart, not to the game
function freshClocks(g) {
  const t = now();
  if (g.phase === 'write' && g.timerEnd) g.timerEnd = t + (g.settings.timer || 0) * 1000;
  if (g.phase === 'bets' && g.clockEnd) g.clockEnd = t + E.betsMsFor((g.captions || []).length);   // B7
  if (g.phase === 'late' && g.clockEnd) g.clockEnd = t + E.LATE_MS;
  if (g.phase === 'drop' || (g.phase === 'flip' && g.flipped) || g.phase === 'real' || (g.phase === 'ending' && g.step === 2)) g.phaseAt = t;
}

/* ── the socket ── */
wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  const addr = addressWithHeader(req);
  ws.ip = addr.ip;
  if (addrLogged < ADDR_LOG_FIRST) { addrLogged++; log('addr', addr.header, addr.ip); }   // S1: confirm on the first deploy that this is a real client address
  ws.pid = null; ws.code = null;
  ws.on('error', (e) => log('socket error', e && (e.code || e.message)));   // before any early return: an unhandled 'error' would take the process down
  const perIp = (socketsPerIp.get(ws.ip) || 0) + 1;
  if (perIp > MAX_SOCKETS_PER_IP) { try { ws.close(4009, 'too many connections'); } catch (e) {} return; }
  socketsPerIp.set(ws.ip, perIp);
  ws.tokens = MSG_RATE.burst; ws.tokensAt = now();
  ws.helloTimer = setTimeout(() => { if (!ws.code) { try { ws.close(4001, 'no hello'); } catch (e) {} } }, HELLO_MS);
  send(ws, { type: 'welcome', boot: BOOT, build: BUILD });   // boot: a restart happened (offer the copy); build: the page itself is out of date
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (raw) => {
    if (!takeToken(ws)) { log('socket rate limited', ws.ip); try { ws.close(4008, 'too many messages'); } catch (e) {} return; }
    try { onMessage(ws, raw); } catch (e) { console.error('message failed', e); send(ws, { type: 'error', message: 'That didn’t take. Try again.' }); }
  });
  ws.on('close', () => {
    clearTimeout(ws.helloTimer);
    const n = (socketsPerIp.get(ws.ip) || 1) - 1;
    if (n <= 0) socketsPerIp.delete(ws.ip); else socketsPerIp.set(ws.ip, n);
    unseat(ws);
  });
});
// Token bucket per socket: MSG_RATE.perSec a second, MSG_RATE.burst at once
function takeToken(ws) {
  const t = now();
  ws.tokens = Math.min(MSG_RATE.burst, ws.tokens + (t - ws.tokensAt) / 1000 * MSG_RATE.perSec);
  ws.tokensAt = t;
  if (ws.tokens < 1) return false;
  ws.tokens -= 1;
  return true;
}

function onMessage(ws, raw) {
  let msg;
  try { msg = JSON.parse(raw); } catch (e) { return; }
  if (!msg || typeof msg.type !== 'string') return;
  ws.isAlive = true;
  if (msg.type === 'ping') return send(ws, { type: 'pong' });
  const cid = typeof msg.cid === 'string' && msg.cid.length <= 40 ? msg.cid : null;
  if (msg.type === 'hello') {
    clearTimeout(ws.helloTimer);
    msg.cid = cid;   // checked for length, like every other message's
    hello(ws, msg);
    // S7: a hello that did not seat the socket (wrong code, no name, full table) re-arms the no-hello clock, so a socket
    // that never seats is still closed at HELLO_MS (4001) instead of being held open by the auto-pong
    if (!ws.code && ws.readyState === 1) ws.helloTimer = setTimeout(() => { if (!ws.code) { try { ws.close(4001, 'no hello'); } catch (e) {} } }, HELLO_MS);
    return;
  }
  if (msg.type === 'restore') return restore(ws, msg);

  const room = ws.code && rooms.get(ws.code);
  if (!room || !ws.pid) return send(ws, { type: 'error', message: 'Join a room first.', cid });
  if (cid && room.cidSet.has(ws.pid + ':' + cid)) return send(ws, { type: 'ack', cid });   // already taken: never applied twice
  const key = cid;
  const pid = ws.pid;
  room.lastPhoneAt = now();

  // The cartoon the tap was for: the engine ignores a caption or a skip meant for a cartoon that is no longer up
  const card = Number.isInteger(msg.cartoonId) ? { cartoonId: msg.cartoonId } : {};

  switch (msg.type) {
    case 'settings': {
      const a = { type: 'settings', pid };
      if (msg.timer !== undefined) a.timer = Number(msg.timer);
      if (msg.length !== undefined) a.length = String(msg.length);
      if (msg.deck !== undefined) a.deck = String(msg.deck);
      return act(room, ws, a, key);
    }
    case 'start': return act(room, ws, { type: 'start', pid }, key);
    case 'caption': {
      // Likely typos get one "Fix the spelling?" prompt; the phone re-sends with fix:true or keep:true.
      // The length rule (R6) is on `raw`, the text as typed (invisible characters out), counted in code points.
      const raw = E.cleanText(msg.text, 400, false).replace(/\s+/g, ' ').trim();
      const r = polish(raw);
      // While the prompt waits the text is held: if the writing ends first it is filed as sent (`fileWaiting`).
      const g = room.game, here = g.phase === 'write' && (card.cartoonId === undefined || (!!g.cartoon && g.cartoon.id === card.cartoonId));
      if (here && E.cpLength(raw) <= E.CAPTION_MAX && r.typos.length && !msg.fix && !msg.keep && g.subs[pid] === undefined) {
        if (g.cartoon) room.pending[pid] = { cartoonId: g.cartoon.id, text: r.text, raw };
        return send(ws, { type: 'caption_check', cid, typos: r.typos.map(t => ({ from: t.word, to: t.fix })) });
      }
      const ok = act(room, ws, { type: 'caption', pid, text: msg.fix ? r.fixed : r.text, raw, ...card }, key);
      if (room.game.subs[pid] !== undefined) delete room.pending[pid];
      return ok;
    }
    case 'skip': return act(room, ws, { type: 'skip', pid, ...(typeof msg.on === 'boolean' ? { on: msg.on } : {}), ...card }, key);
    case 'bet': return act(room, ws, { type: 'bet', pid, chips: Array.isArray(msg.chips) ? msg.chips.slice(0, 2).map(String) : [] }, key);
    case 'more_time': return act(room, ws, { type: 'more_time', pid }, key);
    case 'steal': return act(room, ws, { type: 'steal', pid, chipId: String(msg.chipId || '') }, key);
    case 'next': return act(room, ws, { type: 'next', pid, from: String(msg.from || '') }, key);
    case 'pass': return act(room, ws, { type: 'pass', pid }, key);
    case 'finale_vote': return act(room, ws, { type: 'finale_vote', pid, cartoonId: Number(msg.cartoonId), caption: String(msg.caption || '') }, key);
    case 'move_on': return act(room, ws, { type: 'move_on', pid, ...(typeof msg.from === 'string' ? { from: msg.from } : {}) }, key);
    case 'remove': return act(room, ws, { type: 'remove', by: pid, pid: String(msg.pid || '') }, key);
    case 'play_again': return act(room, ws, { type: 'play_again', pid }, key);
    case 'leave': {
      // The socket leaves its seat first, so the leaver is not told "kicked"; mid-game the seat stays (gone), the score with it
      room.sockets.delete(pid); ws.pid = pid;
      const ok = act(room, ws, { type: 'leave', pid }, key);
      ws.pid = null; ws.code = null;
      if (ok) forget(room, pid); else room.sockets.set(pid, ws);
      return;
    }
    default: return send(ws, { type: 'error', message: 'Unknown message.', cid });
  }
}

/* ── heartbeat and housekeeping ── */
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { try { ws.terminate(); } catch (e) {} continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch (e) {}
    send(ws, { type: 'ping' });
  }
}, HEARTBEAT_MS);
function sweepRooms() {
  const t = now();
  for (const room of [...rooms.values()]) {
    const phones = [...room.sockets.values()].filter(ws => ws.readyState === 1).length;
    if (!phones && t - room.lastPhoneAt > ROOM_IDLE_MS) dropRoom(room, 'idle');   // on phones only: a room's own clocks never keep it alive
  }
}
const housekeeping = setInterval(sweepRooms, 60000);
heartbeat.unref(); housekeeping.unref();

// A crash is logged and the process exits: with the sealed copies on the phones a restart is the safer path
process.on('uncaughtException', (e) => { console.error('uncaught', e); shutdown(1); });
process.on('unhandledRejection', (e) => { console.error('unhandled rejection', e); });
let shuttingDown = false;
// On SIGTERM (a deploy) every room gets one last sealed copy out before the process goes, so nothing since the last
// broadcast is lost
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  try { Stats.flush(); } catch (e) {}
  try { for (const room of rooms.values()) { room.sealTag = ''; broadcast(room); } } catch (e) { console.error('final seal failed', e); }
  setTimeout(() => process.exit(code), 500).unref();
}
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => shutdown(0));

function listen(port = PORT) {
  return new Promise((resolve) => server.listen(port, () => {
    log(`Closed Caption on http://localhost:${server.address().port} (boot ${BOOT})`);
    log('addr: client address = true-client-ip, else cf-connecting-ip, else first x-forwarded-for, else socket; the first', ADDR_LOG_FIRST, 'connections log the header used');
    if (TEST_HOOKS) log('TEST_HOOKS=1: /__test/mute is enabled');
    resolve(server);
  }));
}
function close() {
  closing = true;
  clearInterval(heartbeat); clearInterval(housekeeping);
  for (const room of rooms.values()) clearTimeout(room.timer);
  for (const ws of wss.clients) try { ws.terminate(); } catch (e) {}
  return new Promise((resolve) => { server.close(() => resolve()); server.closeAllConnections(); });
}

if (require.main === module) listen();
module.exports = { app, server, wss, rooms, listen, close, seal, unseal, BOOT, BUILD, MAX_PAYLOAD, _forTest: { act, broadcast, schedule, sweepRooms, freshClocks, limits, CREATE_LIMIT, GUESS_LIMIT, MSG_RATE, HELLO_MS, ROOM_IDLE_MS, addressOf, addressWithHeader, indexHtml, pageFor, originOf, sealPlain, sealIfFits, SEAL_CIDS, TEST_HOOKS, RESTORE_WINDOW_MS, progressOf, isBehind } };
