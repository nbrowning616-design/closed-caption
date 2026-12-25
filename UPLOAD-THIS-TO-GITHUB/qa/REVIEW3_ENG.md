# Engineering review, round 3 (release gate) — Closed Caption (cc2), Dec 25 2026

Independent of rounds 1–2. Scope: verify the round-2 musts (1–2) and shoulds (3–9) under `qa/RULINGS_R2.md`, re-run
everything, and hunt only for new blocker/must defects for a night of 8 phones on flaky Wi-Fi behind Cloudflare → Render.
Every line below was re-derived from the code or from runs made for this review (scratch under `/home/claude/lab/`).
No repo file was edited.

Severity: **blocker** (will break a game night) · **must** (fix before launch) · **should** (fix soon) · **nice**.

## 1. Round-2 verification

| # | Round-2 item | Status | Evidence |
|---|---|---|---|
| 1 (must) | Phone-declared dead socket never reconnected | **Fixed** | `public/net.js:109` heartbeat: `if (Date.now() - lastMsgAt > DEAD_AFTER) { emit('close'); reconnectNow(); return; }`; `reconnectNow()` (`:141-146`) drops the socket, resets backoff, `scheduleReconnect(0)`; `dropSocket` comment says every caller reconnects. e2e (4-player, 390×844): server JSON to Lee muted 60 s via `/__test/mute` → "reseated after 50 s" (DEAD_AFTER 40 s + ≤ 10 s heartbeat tick), assertion `< 70 s` passed. |
| 2 (must) | Address key fell back to the Cloudflare edge | **Fixed** | `server.js:281-290` `addressWithHeader`: `true-client-ip` → `cf-connecting-ip` → FIRST `x-forwarded-for` entry → socket; boot log line `:546`; first 20 connections log `addr <header> <ip>` (`:414`). Verified live with four handshakes: `addr x-forwarded-for 203.0.113.9` (from `203.0.113.9, 104.22.17.40`), `addr true-client-ip 198.51.100.7`, `addr cf-connecting-ip 192.0.2.5`, `addr socket 127.0.0.1`. `trust proxy: true` (`:45`), comment `:40-44` rewritten. Test 89 pins the new order. |
| 3 (should) | Seal could outgrow `maxPayload` | **Fixed** | `sealPlain` (`server.js:146-149`) empties `players[].seen` and `career.seenLines`, cids `slice(-SEAL_CIDS)` = 200 (`:23`); `sealIfFits` (`:178-182`) skips + `console.warn` above `MAX_PAYLOAD - 1024`; `broadcast` uses it (`:186,191`). Test 91: 8-player, 500-cid, 1,500-line seal fits. |
| 4 (should) | Reveal double-tap advanced two steps | **Fixed** | `public/app.js:66-75` `HOLD_MS = 500`, `holdAttrs` → `disabled` + `data-enable-at = S.stepAt + 500`; `S.stepAt` reset whenever `code:round:phase:step:flipped` changes (`:115-116`); `StepBtn` used on read/flip/reveal/scores/ending (`:745,841,887,916,996`); `once()` keys no longer carry the step (`next:reveal`, `next:ending`), so the 400 ms debounce also holds across a step change. |
| 5 (should) | Failed-hello socket stayed open | **Fixed** | `server.js:453-457`: `helloTimer` cleared, `hello()` run, then re-armed when `!ws.code && ws.readyState === 1`. Test 90 (wrong-code hello still closed 4001 at HELLO_MS). |
| 6 (should) | `game.players` grew without bound | **Fixed** | `engine.js:21` `MAX_SEATS = 16`, `:153` join refused past it; `pruneGone` (`:605-610`) drops gone rows at the deal (`:599`), re-derives `dealerSeat` by `dealerId`; `act()` (`server.js:226-230`) unseats/deletes keys for pruned pids. Test 53. |
| 7 (should) | Immutable caching with unversioned living/image names | **Fixed** | `tools/living.py:73-84` `hash8` = SHA-256[:8], files written as `card_<id>_bg.<hash8>.jpg` / `_m.<hash8>.png`, names recorded in `index.json`; `deck.js:18-27` reads them; rule written down (`living.py:12-17`). Checked on disk: 235 index entries, 0 missing files, 470 files all hashed, 0 orphans; 584 cards, 0 missing `/images`. |
| 8 (should) | Deploy layout ambiguous | **Not re-verifiable here** | `render.yaml` still has no `rootDir`; whether cc2 is the repo root is a repo-layout decision outside this folder (no `.git` here). Not a code defect; confirm on the first deploy that Render picked up `render.yaml` (RESTORE_KEY generated, Node 22). |
| 9 (should) | No feedback while disconnected; silent outbox drops | **Fixed** | `app.js:1050-1055` `net.on('close')` sets `S.netDown`, renders after 2.1 s; strip shows "Reconnecting…" when down > 2 s (`:429-431`), cleared by the next `state` (`:1024`). `net.js:83` emits `dropped` for entries > 15 s; `app.js:1058-1063` shows "That didn't go through. Try again." for caption/bet/pass, sticky 4 s (`:1021-1022`), and rolls the optimistic view back. |

Spot-checked too: `players[].voted` only while the vote is open (`engine.js:779`, test 51); the seat key is sent only after the
engine accepts the connect and the key is deleted on refusal (`server.js:304-314`, REVIEW2 15); `schedule` compares rooms by
object and backs off 1 s after a thrown timer action (`:200-206`, REVIEW2 10–11); restore refuses a copy whose `createdAt`
differs from the room now holding the code (`:380`, REVIEW2 17); the 250 ms tick runs only on screens with a clock/hold/hide
node (`app.js:147`, REVIEW2 12).

## 2. Runs

| Check | Result |
|---|---|
| `node --check` on all 25 `.js`/`.mjs` (root, `public/`, `public/dev/`, `test/`, `qa/`) | all clean |
| `npm test` (Node 22.24) | **95/95 pass**, 10.2 s (was 81 in round 2; the new ones cover S1 header order, S2 seal diet, S3 voted, S5 Bravo/deck/first-to-20, S7 failed hello, S8 pruning) |
| `node qa/e2e.mjs 390x844` | **All green**, 51 screens, incl. server restart + restore and the muted-socket step: "Lee's socket muted for 60 s" → "reseated after 50 s" (log: `/home/claude/lab/e2e_4p.log`) |
| `node qa/e2e.mjs 390x844 --players 8` | **All green**, 10 screens (`/home/claude/lab/e2e_8p.log`); the mute step lives in the 4-player flow only |
| Start with no env (`RESTORE_KEY`, `PORT`, `BUILD`, `DATA_DIR`, `STATS_KEY`, `TEST_HOOKS` all unset) | starts on 3000; logs `RESTORE_KEY is not set: sealed copies use the dev key`, Gallery memory-only, and the addr-order line; `/__test/mute` is 404 |
| SIGTERM with a room open (`/home/claude/lab/sigterm3.js`) | final `seal` reached the phone **3 ms** after TERM; process exit code **0** after 512 ms; phone saw close 1006 |
| `curl -I` | `/`, `/g/ABCD`: 200 `no-cache` + ETag. `/app.js?v=x`, `/app.js`, `/net.js`, `/style.css`, `/manifest.json`: 200 `no-cache` + ETag, gzip + `Vary`. `/living/card_1000_bg.a1238ffc.jpg`, `/images/card_143.jpg`, `/fonts/newsreader-italic.woff2`, `/icons/apple-touch-icon.png`: 200 `public, max-age=31536000, immutable`. `/healthz` 200 `no-store` text; `/status` 200 `no-store` JSON; `/build.json` 200 `no-store`. `/stats` (no key), `/nope.js`: 404. |

## 3. New findings

**N1. must — One malformed frame from a refused (21st-per-address) socket crashes the whole service.**
`server.js:416-423`: the per-address cap closes the socket with 4009 and `return`s at `:417` *before* `ws.on('error', …)` is
attached at `:423`. A WebSocket in `ws` emits `'error'` for any protocol violation it receives (bad RSV bit, unmasked
client frame, invalid UTF-8, frame over `maxPayload`); with no listener, EventEmitter throws, `process.on('uncaughtException')`
(`:529`) runs `shutdown(1)` and the process exits — every room on the instance loses its sockets, Render restarts it, and the
tables come back only through the phones' sealed copies (with the restore race of REVIEW2 16). Reproduced
(`/home/claude/lab/cap_err.js`): 20 idle sockets from 127.0.0.1, then a 21st that completes the handshake and writes one
7-byte frame with RSV1 set → `uncaught RangeError: Invalid WebSocket frame: RSV1 must be clear` → `SERVER EXITED 1`. Browsers never
send such a frame, so this does not happen on its own; it is a 15-line script from anyone who has the URL (it is public) and 21
connections (the address key is per client behind Cloudflare, so one laptop suffices). Not a blocker for an honest table, a must
for a public endpoint.
Fix (two lines): attach the error listener first thing in the connection handler, i.e. move `ws.on('error', …)` above the
cap check (right after `ws.isAlive = true`), or wrap the refusal as
`ws.on('error', () => {}); try { ws.close(4009, …) } catch {}; return;`. Add a test: 21st socket sends `Buffer.from([0xc1,0x81,0,0,0,0,0x41])`,
server still answers `/healthz`.

**N2. should — No connect watchdog: a WebSocket stuck in CONNECTING is never abandoned by the client.**
`public/net.js:92-95,148`: `connect()` returns early while `ws.readyState === 0`; the heartbeat (and so `DEAD_AFTER`) starts only on
`open`, and nothing times the handshake. On flaky Wi-Fi a TCP/TLS handshake that gets no reply sits in CONNECTING until the OS gives up
(iOS ≈ 75 s, Android/Chrome up to ~2 min); for that whole time the strip says "Reconnecting…" and the phone misses the phase,
unless the player backgrounds the app (`visibilitychange` → `reconnectNow`) or the OS fires `online`. SYN retransmits usually
rescue a short blip (the 8 s / 16 s retry succeeds once the link is back), so the common case is a 10–20 s stall, not a minute;
hence should, not must. Fix: in `connect()`, `setTimeout(() => { if (ws === sock && sock.readyState === 0) { dropSocket(); scheduleReconnect(); } }, 10000)`,
cleared on `open`/`close`.

**N3. should — Node's 5 s HTTP keep-alive timeout behind a proxy.** `server.js:112` leaves `server.keepAliveTimeout` at Node's
default 5 s and `headersTimeout` at 60 s. When an upstream proxy keeps idle connections longer than the app does, the app can close
a kept-alive connection at the same instant the proxy reuses it, which surfaces as sporadic 502s on static assets (images, fonts,
`/ping`). Render's proxy idle timeout is not documented in this repo and I could not measure it from here; this is the standard
Node-behind-proxy hardening, cheap and harmless: `server.keepAliveTimeout = 65000; server.headersTimeout = 66000;` after
`http.createServer`. Only HTTP is affected (the WebSocket is a separate upgraded connection), so a 502 costs at worst one image
load on one phone.

**N4. nice — `/living/index.json` is served `immutable` for a year.** `server.js:106` applies the immutable rule to everything under
`living/`; `index.json` changes with every regeneration. Nothing on the client fetches it today (`deck.js:18` reads it from disk and
the view carries the hashed names), so no effect; exclude `*.json` from the immutable branch, or leave it and keep the client that way.

Nothing else new at must level. Re-checked for the 8-phones/flaky-Wi-Fi case: hello replay + outbox flush on every `open`
(`net.js:98-103`) stays under the 20-message burst (`MSG_RATE`), a replaced socket is closed 4000 and cannot unseat the new one
(`server.js:297-299`), a dead-then-reseated phone passes through `connect` with its `seen`/`career` re-supplied (`:303`), and the
largest hello (2,000 seen ids + 400 seen lines ≈ 14 KB) and the largest allowed seal (31 KB) both fit `maxPayload` 32 KB.

## 4. Verdict

**NOT YET** — the round-2 list is fully fixed and every run is green, but N1 is a reproduced, unauthenticated, two-line-to-fix crash of
the whole service from one bad frame on a refused socket; move `ws.on('error')` above the per-address cap check, re-run `npm test`,
and this ships.
