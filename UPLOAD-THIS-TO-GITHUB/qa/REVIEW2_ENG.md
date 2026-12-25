# Engineering review, round 2 — Closed Caption (cc2), Dec 25 2026

Independent of round 1 (`qa/REVIEW_ENG.md`, fixed under `qa/RULINGS_R1.md` E1/E2). Everything below was re-derived from the
code and from runs made for this review; nothing was taken on trust from the notes. Target: Render free tier (one instance,
Cloudflare + Render proxy in front, no disk, idle spin-down), phones on flaky Wi-Fi/cellular, iOS Safari 16+ and Android Chrome.

Severity: **blocker** (will break a game night) · **must** (fix before launch) · **should** (fix soon) · **nice**.

## What was run

| Check | Result |
|---|---|
| `node --check` on every `.js`/`.mjs` (server, engine, deck, store, stats, polish, rating, `public/*.js`, `public/dev/*.js`, `test/*`, `qa/*.mjs`) | all clean |
| `npm test` (Node 22.24) | 81/81 pass in 6.4 s (63 named tests + 18 generated full games: 3 and 8 players × once/twice/to20 × three decks). Every test has assertions; the lowest has 1 (`~15% face-down`, a statistical bound) — no rule is asserted by name only. The suites run once (`test/index.js` is the one entry Node picks up). |
| `node qa/e2e.mjs 430x932` twice | run 1: 50 screens, "All green" (1 m 39 s); run 2: 50 screens, "All green" (1 m 44 s). Identical ink-in coverage numbers both runs (300 ms: tl 0.019 / br 1.0 / all 0.59; mask gone at 900 ms). No flakiness, no console errors, server restart + restore passed both times. |
| Load probe `/home/claude/lab/probe.js` (server in-process, `--expose-gc`) | see below |
| Leak probe `/home/claude/lab/probe_leak.js` (6 consecutive 8-player games, room swept between) | heap 15.5 → 16.7 → 17.1 → 17.2 → 17.2 → 17.2 → 17.3 MB: flat after warm-up, no leak |
| Dead-socket probe `/home/claude/lab/deadsock.mjs` (Playwright phone; the server's JSON to one socket muted, protocol pings still flowing) | **phone never reconnects** — finding 1 |
| `curl -I` against a local server | table below |
| SIGTERM with a room open (`/home/claude/lab/sigterm.js`) | final `seal` reached the phone 4 ms after TERM; process exited 0 after 511 ms; phone saw close 1006 |
| Start with no env | starts; logs `RESTORE_KEY is not set: sealed copies use the dev key` and `The Gallery (server copy): memory only` |
| Start with `DATA_DIR=/tmp/ccdata` | `hall-of-fame.json` and `stats.json` written (atomic tmp+rename); directory created |
| `/status`, `/healthz`, `/ping`, `/build.json`, `/stats` (no key) | `{"phones":7,"rooms":1,"gamesInProgress":1}` during the probe; `ok`; 204; `{"build":…}`; 404 |

### Load probe (8 phones, 3 rounds, every action sent twice with the same cid; 50 no-hello sockets from one address; 200 wrong-code hellos from one address)

```
[mem] baseline (server up, no rooms): rss 74.3 MB heapUsed 15.5 MB
[game] 8 seated; 3 rounds in 33.5 s (every step fired the instant the state arrived; beats are the only waits)
[game] messages sent 480 (240 are same-cid repeats), acks 478, errors 0        ← repeats acked, never applied
[game] room: chips 7, cids kept 244, players 8, seal bytes 4151
[game] closed sockets among the 8: Nick:4008   ← one phone tripped the 10/s token bucket (8 Bravos × 2 within ~1 s); a human can't
[bogus] after 1.5 s: 30 refused with 4009 (per-address cap 20), 20 still open
[bogus] after 13.0 s: close codes {"4001":20,"4009":30}                        ← no-hello close at HELLO_MS, as documented
[guesses] 200 wrong-code hellos: {"no_room":60,"limited":140}                  ← 60 per 10 min, then "limited", as documented
[flood] 40 pings at once → close code 4008                                     ← as documented
[status] after everyone left {"phones":0,"rooms":0,"gamesInProgress":0} | rooms in memory 1 (kept 60 min idle, by design)
[mem] after sweep: heapUsed 33.4 MB   ← this number includes the probe's own 8 ws clients and their message logs in the same
                                         process; the leak probe (separate run, same shape) shows the server itself flat at ~17 MB
```

Limits behave exactly as PROTOCOL.md "Limits" and "Rate limits" say. Idempotency holds: 240 same-cid replays produced 240 acks
and no second application (chip count and scores match a single application).

### Cache headers (`curl -I`, local server, `BUILD=1798158161455`)

| Path | Status | Cache-Control | ETag |
|---|---|---|---|
| `/` and `/g/ABCD` (also `/g/abcd`) | 200 | `no-cache` | yes |
| `/app.js?v=…`, `/app.js`, `/net.js`, `/style.css`, `/manifest.json` | 200 | `no-cache` | yes |
| `/fonts/newsreader.woff2` (with and without `?v=`) | 200 | `public, max-age=31536000, immutable` | yes |
| `/images/card_143.jpg`, `/living/card_143_m.png`, `/icons/favicon.svg` | 200 | `public, max-age=31536000, immutable` | yes |
| `/healthz`, `/status`, `/build.json` | 200 | `no-store` | |
| `/ping` | 204 | `no-store` | |
| `/stats` (no key), `/nope.js` | 404 | | |

`Content-Encoding: gzip` + `Vary: Accept-Encoding` on `/app.js` with `Accept-Encoding: gzip`. `index.html` served from `/g/ABCD`
carries `window.CC_BUILD = '1798158161455'`, an import map versioning `/app.js /net.js /living.js /zoom.js /gallery.js /howto.js
/dev/fixtures.js` with `?v=1798158161455`, `style.css?v=`, `app.js?v=`, and every asset path absolute (`/fonts/…`, `/icons/…`,
`/manifest.json`); no `__CC_BUILD__`/`__BUILD__` literal survives. On Render `BUILD` = `RENDER_GIT_COMMIT` (a real id).

## Findings

### Must

**1. must — After the phone's own liveness check declares the socket dead, it never reconnects.**
`public/net.js:104-108` (heartbeat: `if (Date.now() - lastMsgAt > DEAD_AFTER) { dropSocket(); return; }`) and `:132-136`
(`dropSocket` nulls `ws` and closes the old socket, scheduling nothing). The old socket's `close` listener returns early because
`sock !== ws` (`:116`), so `scheduleReconnect` is never reached. Only `visibilitychange` (hidden > 5 s), `pageshow` (bfcache) or
`online` call `reconnectNow()`. Scenario: a phone in the foreground (the normal posture at the table) crosses from Wi-Fi to cellular,
roams between access points, or sits behind a NAT that silently drops the flow: no `close` event, the socket reads OPEN and dead.
After 40–50 s the phone drops it and then sits disconnected indefinitely, screen frozen on the last state with no indication; the
server marks it away, the table moves on without it (12/25 s grace), and the next phase never arrives. Measured
(`lab/deadsock.mjs`): the phone closed the muted socket at +49.9 s and had made no new connection at +75 s (engine `connected=false`);
a background/foreground cycle brought it back at once. This is the flaky-network case the brief names, and the round-1 fix
("40 s silence = dead") made detection work without making recovery work.
Fix: in the heartbeat, call `reconnectNow()` instead of `dropSocket()` (`backoff = 500; scheduleReconnect(0)` after the drop).
Also have `scheduleReconnect` run whenever `dropSocket` is used outside `reconnectNow`. Add an e2e step: mute the server's sends to
one phone for 60 s and assert it is reseated within 70 s.

**2. must — The rate-limit / per-address key falls back to the Cloudflare edge address on Render; if `True-Client-IP` is ever
absent, the whole service shares one 20-socket bucket.** `server.js:250-258` (`addressOf`: `true-client-ip`, else the LAST
`X-Forwarded-For` entry, else the socket) and the comment at `:38-41` ("the LAST hop … the address that connected to Render's
edge"). That model is wrong for Render: traffic arrives Cloudflare → Render, so the last hop Render's proxy sees is a Cloudflare
edge, and Render staff state the client is the FIRST entry ("Render sets the first IP in the list to the real client IP",
feedback.render.com "Send the correct X-Forwarded-For"); a published header capture on Render reads `X-Forwarded-For: <client>,
104.22.17.40` (a Cloudflare IP) with `True-Client-Ip`/`Cf-Connecting-Ip` carrying the client. Today the first branch
(`true-client-ip`, set by Cloudflare for Render) makes the key correct, so nothing is broken right now, but the fallback is a
cliff: with a shared key, `MAX_SOCKETS_PER_IP = 20` (`:26`, `:377`) refuses the 21st phone on the service with 4009 and
`CREATE_LIMIT` (`:234`) allows 20 rooms an hour for everyone behind that edge. Nothing logs which branch is taken, so a header change
on Render's side would surface as "the game stops letting people in". `trust proxy: 1` (`:41`) makes `req.ip` that same Cloudflare
address (unused today, but misleading). Fix (five minutes): order the key `true-client-ip` → `cf-connecting-ip` → FIRST
`X-Forwarded-For` entry (spoofable but never shared; spoofing only buys the spoofer more rooms) → socket address; log the chosen
header name once at boot and `log('addr', header, key)` for the first few connections after deploy; on the first deploy, confirm
from the logs that the key is a real client address before the first party. Update the comment at `:38-41` and the
`test/server.test.js:360` assertion (which currently pins the wrong order).

### Should

**3. should — The sealed copy can outgrow `maxPayload`, and nothing notices.** `server.js:24` (`MAX_PAYLOAD = 32 KB`), `:130`
(the seal carries every player's `seen` and `career.seenLines`), `:138` (`unseal` refuses > 32 KB), `engine.js:235-236` (the phone
re-supplies `seen`/`career` on every `connect`, so they need not be in the copy at all). Measured with `S.seal()` on an
8-player table in the betting with 500 cids where each phone reports 584 seen cards and 400 seen verdict lines (the client's own
cap, `net.js:304`): **34,726 bytes > 32,768**. Without cids 26,423; without cids and seenLines 4,279; with the server's 1,500-line
cap 92,446. Tonight's tables are nowhere near this (round-1 measured 12.7 KB; the probe's 3-round 8-player seal was 4.2 KB), but a
group that plays weekly accrues 1–2 lines per phone per game, so this is a slow fuse: one day after a deploy the first phone back
sends a 33 KB `restore`, `ws` closes it with 1009, the phone reconnects, hellos, gets `no_room`, sends the same copy, is closed
again — a loop at the backoff cadence for up to 6 h, and the room is gone. Fix: build the seal from a copy of the game with
`players[].seen` and `players[].career.seenLines` emptied (both are re-sent in the next hello and merged by `connect`); keep cids
at 200 (the outbox replays at most 15 s of messages); and in `broadcast` skip the seal with a `console.warn` when it exceeds
`MAX_PAYLOAD - 1024` rather than sending a copy that can never come back. Add a test that a 500-cid, 8-player, 1,500-line seal
fits.

**4. should — A quick double tap on "Next" at the reveal advances two captions when the round trip is under 400 ms.**
`public/app.js:58-62` (`once(key)` debounces per key) and `:709` (`once(\`next:reveal:${g.step}\`)`): the first tap sends
`next reveal:2`, the state for step 3 arrives in ~100 ms on Wi-Fi and re-renders the button under the key `next:reveal:3`, so the
second tap of the same double tap sends a valid `next reveal:3`. The server's `from` guard (`engine.js:531-532`) is correct and
cannot help: both messages name the current step. The table loses one caption's reveal (its points still land, and the scores list
shows it, but the moment is gone). Same shape for `next:ending:${step}` (`:748`). Fix: key the debounce on the control (`next`)
with a 600 ms window, or render the dealer's Next with `data-enable-at = now + 400` whenever the step changed (the `Stolen` screen
already does this at `:656`).

**5. should — A socket whose hello failed stays open for ever.** `server.js:412` clears `helloTimer` on any `hello` before it is
validated; `:380` is the only arming. A socket that sends one wrong-code hello (or `Enter your name.`) and then nothing is never
closed (the `ws` library auto-pongs the heartbeat). Measured: still OPEN at `HELLO_MS + 1.5 s`. Bounded by 20 per address, so not a
memory problem, but it defeats the documented "a socket that has not said hello within 10 s is closed" and lets a scanner hold 20
sockets per address indefinitely. Fix: re-arm `helloTimer` when `hello()` returns without seating (`!ws.code` after the call).

**6. should — `game.players` grows without bound from mid-game join/leave.** `engine.js:160` (mid-game `join` appends),
`:244-251` (mid-game `leave` only marks `gone`), `:695` (gone seats are pruned in the lobby only). Each gone seat stays in every
view (`:758`) and in the seal. Measured: 39 join/leave cycles in 9 s from one socket (then the token bucket closed it, 4008) took
the table from 3 to 42 players and the per-phone view from ~1 KB to 10 KB; a patient client at 4 messages/s adds ~2 gone seats a
second, so 1,000 in eight minutes (≈230 KB per broadcast to every phone). Needs the room code, so it is a guest misbehaving, not
the internet — but the room code is on a QR at the table. Fix: when a seat that `sittingOut` and never scored leaves (or goes
gone), remove it outright (nobody needs its name for standings); and cap total seats per game (say 16) with the existing
`That table is full.` refusal.

**7. should — Immutable one-year caching on `/images`, `/living`, `/icons` without any version in the URL.** `server.js:91`
(the comment says "versioned with ?v=" but no caller does), `public/living.js:5-6` (`/images/<file>`, `/living/<file>` as named),
`index.html:16-20` (icons, fonts). `tools/living.py:8-10` regenerates `card_<id>_m.png`/`_bg.jpg` under the same names, and a
redrawn cartoon keeps `card_<id>.jpg`. Any such regeneration after launch will not reach a phone that has seen the old file for a
year (iOS keeps immutable entries aggressively). Fix: either append `?v=<content hash from index.json / card_meta>` to living and
image URLs (a per-asset hash, not `BUILD`, so a deploy does not refetch 584 images), or write the rule down in `tools/living.py`
and the README: never overwrite an asset in place; a new rendering gets a new file name (e.g. `card_143_m.2.png`) and the index
points at it.

**8. should — Deploy layout is ambiguous.** `cc2` is a sibling of the `closed-caption` git repo, not inside it; `render.yaml` has no
`rootDir`; `README.md:34` says "Render (root directory: this folder)" and "the GitHub workflow at the repo root", while
`ENGINE_NOTES.md:11` says the workflow reads a repo variable `APP_URL` — the actual `closed-caption/.github/workflows/keep-awake.yml`
hardcodes `https://closed-caption.onrender.com/healthz` (fine, just not what the notes say). If cc2 lands as a subfolder, Render
only reads `render.yaml` at the repo root, so `RESTORE_KEY generateValue`, `NODE_VERSION`, `npm ci --omit=dev` and `/healthz` would
not apply unless set by hand. Decide: cc2's contents become the repo root (then nothing else to do), or a root `render.yaml` with
`rootDir: cc2`. Fix the note.

**9. should — No feedback while disconnected, and optimistic taps older than 15 s vanish silently.** `public/app.js:859`
(`net.on('close')` does nothing), `public/net.js:50,82` (outbox entries older than 15 s are not replayed). A phone that loses the
network mid-write shows "Sent." / "Placed." (optimistic, `app.js:472`, `:618`), and if the gap exceeds 15 s the message is dropped;
on reconnect the server's view rolls the screen back to the form with the draft, which is correct — but the player had no way of
knowing for the whole gap and nothing says why their chips came back. Fix: a one-line "Reconnecting…" in the strip while `close`
has fired and no `state` has arrived since (clears on the next state), and when an outbox entry ages out, set `S.error =
'That didn't go through. Try again.'` so the 4 s error line explains the rollback.

### Nice

**10. nice — Timer-callback failure retries immediately.** `server.js:177`: on a thrown engine action the catch calls `schedule(room)`;
`nextDeadline` returns the same overdue clock, which fires again at once. No path was found that throws deterministically, but if
one appears it is a hot loop that logs at CPU speed. Back off (e.g. `setTimeout(() => schedule(room), 1000)`) in the catch.

**11. nice — Room identity in `schedule()` is by code, not object.** `server.js:171,176` (`rooms.has(room.code)`). After `restore`
replaces a room with a newer copy, the old object is unreachable today, but `rooms.get(room.code) === room` costs nothing and
closes the door on a stale object ever firing an action on a dead game.

**12. nice — A 250 ms interval runs on every screen for the life of the page.** `public/app.js:130` (`setInterval(onTick, 250)`,
never cleared on home/gallery/howto). It is cheap (three `querySelectorAll`s) and stops while hidden (`:145`), but it is a wake-up
four times a second on a screen with no clock. Start it only when the screen has `[data-clock]`, `[data-enable-at]` or
`[data-hide-at]` nodes. (Otherwise the battery story holds: WAAPI animations end by 5 s, no rAF, no infinite keyframes —
checked `style.css`: every `animation:` is finite.)

**13. nice — No Content-Security-Policy / `frame-ancestors`.** `server.js:43` sets `nosniff` and `Referrer-Policy` only. Every DOM
write is a text node (`h()` at `app.js:27-42`, `textContent` elsewhere; `innerHTML` appears only as `= ''` in `living.js:47,82`;
attributes come from code or the palette), so no XSS was found. A CSP (`default-src 'self'; img-src 'self' data:; style-src 'self'
'unsafe-inline'` for the inline `style=` attributes, `script-src 'self' 'sha256-<inline CC_BUILD tag>'`) and `frame-ancestors 'none'`
would make that a property of the deployment rather than of code review.

**14. nice — ZWJ stripping splits emoji sequences.** `engine.js:177` strips every `\p{Cf}`, which includes U+200D, so 👨‍👩‍👧 in a
caption becomes three separate faces and 🏳️‍🌈 becomes a flag and a rainbow. Documented in PROTOCOL ("joiners"), harmless to
security; if captions are allowed emoji, exempt U+200D when it sits between two Extended_Pictographic code points.

**15. nice — The seat key is issued before the engine accepts the connect.** `server.js:269` sends `seat` before `:271` applies
`connect`; on `That table is full.` (a player gone 15 min returning to a table that filled) the phone keeps a seat key and
`cc.room`, the server keeps `room.keys[pid]`, and the phone's reconnect loop (`close` 4003 → reconnect → hello → refused) repeats at
the backoff cadence until the player taps Leave. Send `seat` after a successful connect; on refusal delete the key.

**16. nice — Restore: an old copy from a backgrounded phone can win.** `server.js:342-343` replaces a restored room with a newer
copy only while nobody has acted. A phone whose socket died 10 min before the deploy holds a 10-min-old seal; if it is first back
(foreground → `reconnectNow`) and its owner taps anything before the others arrive, the table is back two rounds. Window of a few
seconds, low likelihood, no cheap fix; worth a line in ENGINE_NOTES "Open doubts".

**17. nice — Restore into a code that a fresh room now occupies.** `server.js:341-343`: `cur` exists, not restored → ack
`restored: code` → the phone's hello finds no matching key → joins the stranger's room as a new seat. 1 in 331,776 per new room;
mention or check `plain.game.createdAt === cur.game.createdAt` before acking.

**18. nice — Stale notes.** `qa/E2E_REPORT.md` "Final run: 55 tests" (now 81); `ENGINE_NOTES.md:11` `APP_URL` (the workflow is
hardcoded); `server.js:38-41` proxy comment (finding 2); CLIENT_NOTES "Known gaps" first bullet is already fixed (`server.js:350`
sets `framedSynced = 0`).

**19. nice — iOS ITP.** Safari deletes script-writable storage for a site the user has not interacted with for 7 days of use;
`cc.career`, `cc.gallery`, `cc.seen` on an occasional player's phone will reset between parties. The server Gallery merge (E2)
covers frames; the rating does not survive. Say so on the privacy page ("your rating lives on this phone and Safari may forget it
after a week away") or accept it.

## Checked and found sound (so the next reviewer need not repeat)

- **Concurrency / idempotency.** One `setTimeout` per room, always cleared before set (`server.js:170`), rescheduled after every
  `act` including refused and no-change ones (`:190,:208`), after `seat` (`:284`) and `restore` (`:357`); housekeeping ticks are
  future-only (`engine.js:724`), overdue clocks fire at once. Per-seat cid dedupe (`:417`), refused cids remembered (`:188`),
  `next.from` guard (`engine.js:531`). 240 same-cid replays in the probe: acked, inert.
- **Reconnect storms.** A replaced socket is closed 4000 and its late `close` cannot unseat the new one (`:290`); `unseat` on a
  dropped room is a no-op; the newer-copy restore moves sockets and re-`connect`s them (`:354`); 8 phones restoring at once are
  serialized by the single thread, first wins, the rest are acked and reseat (e2e, twice).
- **Timers after restore.** `freshClocks` (`:363-369`) resets write/bets/late clocks, the drop and flip beats and the vote clock;
  `disconnectedAt = now()` for everyone (`:351`) so dealer-away and gone restart from the restore, not from the pre-restart times.
- **Seat keys.** 128-bit random per seat (`:268`), looked up by value among seated pids (`:321`), dropped on leave/kick
  (`:200,:455`), never in a URL; the sealed copy holding them is AES-256-GCM under `RESTORE_KEY` (`:129-146`), tag verified before
  inflate (so no zip bomb reaches `inflateSync`), 6 h expiry, `v:1` shape check. `generateValue: true` in `render.yaml` persists
  across deploys, so seals survive a deploy.
- **Input validation.** Settings: `Number()`/`String()` then whitelist, `Object.hasOwn` for length (`engine.js:266-268`); bet keys
  `slice(0,2).map(String)`; `finale_vote` by cartoonId + normalized text; names/captions through `cleanText` (NFC, `\p{Cf}` + Tags
  out, controls out, marks capped at 2, code points counted) with the 100-point rule on the raw text (`server.js:434-437`,
  `engine.js:321`); `seen` filtered to known ids and capped (`:215-218`); `career` validated (`rating.js:34-43`). Unknown message
  types → error; unparsable JSON → dropped; `maxPayload` 32 KB → 1009.
- **XSS.** No `innerHTML` with content, no `insertAdjacentHTML`, no `document.write`, no `javascript:` hrefs, no `srcdoc`; names and
  captions reach the DOM only as text nodes (e2e asserts `<b>Max</b> &amp;` and a `<b>` caption render as text).
- **WebSocket hygiene.** `path: '/ws'`, `maxPayload`, server ping every 25 s with `isAlive` termination, close codes 4000–4009
  with reasons, `bufferedAmount` check before seals (`:163`), per-socket token bucket, per-address socket cap, `uncaughtException`
  → seal + exit, `SIGTERM` → seal + exit in ~0.5 s.
- **Express 5.** Array route, `:code` param, `express.static` 2.x with `setHeaders`, `req.query` string check, `trust proxy`, no
  body parser, `compression` before static, default 404 for `/stats` without key. No deprecated 4.x API in use.
- **iOS / Android.** `100vh` then `100dvh` (`style.css:48-49,154,164`), `env(safe-area-inset-*)`, `viewport-fit=cover`,
  `-webkit-mask-image` alongside `mask-image`, `muted playsinline autoplay` + `play().catch()`, `visibilitychange` (hidden > 5 s →
  fresh socket), `pageshow` (bfcache), `online`, `localStorage` behind try/catch with an in-memory fallback, `navigator.share` /
  clipboard in try/catch inside gestures, `touch-action: manipulation`, `prefers-reduced-motion` kills every animation. Import maps
  need iOS 16.4+ / Chrome 89+; older iOS 16 loads the unversioned modules under `no-cache` + ETag, which is still correct.
- **Battery.** Ink-in wipe 900 ms (WAAPI, cancelled on finish), push-in 900–5000 ms with `fill: both`, then nothing; no rAF; no
  infinite keyframes; `onTick` idles while hidden. Only finding 12 remains.
- **Deploy.** `npm ci --omit=dev` with a v3 lockfile that contains express 5 / ws 8 / compression / playwright (dev); Node 22
  pinned twice; `/healthz` cheap; keep-awake workflow present at the repo root (finding 8 is about where cc2 lands, not the
  workflow); `/ping` every 5 min from phones in a room.

## Verdict

**NOT YET.** Two musts: a phone that detects its own dead socket never reconnects (`net.js:104-136`, reproduced — on flaky
Wi-Fi/cellular that is a frozen phone mid-game until the player backgrounds the app), and the address key's fallback resolves to
Cloudflare's edge on Render so a missing `True-Client-IP` would cap the whole service at 20 phones (`server.js:250-258`). Both are
small, local fixes (one line in the heartbeat; a header-order change plus a log line to verify on the first deploy); after them, and
with finding 3's seal diet strongly recommended, this ships.
