# Engineering review — Closed Caption (cc2), Dec 24 2026

Independent review before the Render free-tier launch. Scope: `server.js`, `engine.js`, `deck.js`, `store.js`,
`stats.js`, `polish.js`, `rating.js`, `public/{net,app,living,zoom,gallery,howto}.js`, `test/*`, `qa/e2e.mjs`,
`render.yaml`, `package.json`, against BRIEF §6–§7, PROTOCOL.md (incl. Decisions), ENGINE_NOTES, CLIENT_NOTES,
qa/E2E_REPORT. Findings only; nothing outside this file was changed. Line numbers are as of this review.

## What was run

| Command | Result |
|---|---|
| `node --check` on every `.js`/`.mjs` (server, public, dev, test, qa, tools) | all clean |
| `npm test` | 55/55 pass, 7.1 s |
| `node qa/shots.mjs` | 140 shots, no failures, 4 m 36 s (only a Node "typeless package.json" warning for `public/dev/fixtures.js`) |
| `node qa/e2e.mjs 375x667` × 4 | run 1 green, run 2 green, run 3 aborted by me (my `pkill -f "node server.js"` from a header check killed its server — not the suite's fault), run 4 **1 soft failure**: "a caption with markup is shown as text in the list". No console errors in any run. |

The run-4 failure is the test, not the app: `qa/e2e.mjs:565` asserts the `<b>spoken</b>` caption is visible on the read
screen, but in ~1 round in 5 the engine turns that very caption face-down (`engine.js:297-299`, a fake is face-down 85% of
the time and there are 4 fakes), so its text is `null` and not on screen (`37_dealer_away_nick.png` of that run shows it as
"The Closed Caption"). Expected flake rate ≈ 20%. See finding 27.

Measured (worst case, 8 players × 2000 `seen` ids × 400 `seenLines`, 500 cids): game JSON 107 KB, one view 4.2 KB, sealed
copy 12.7 KB (realistic: 6.8 KB, well under `maxPayload` 32 KB — the restore message fits), `apply(tick)` ≈ 1.0 ms,
`seal()` ≈ 2.0 ms, 8 views ≈ 0.3 ms. Fine for 8 phones × 20 states/round; relevant to finding 15.

---

## Findings

Severity: **blocker** (will break a game night), **must** (fix before launch), **should** (fix soon), **nice**.

### Protocol / client robustness

**1. must — Refused messages are replayed on every reconnect, and can then succeed in the wrong context.**
`public/net.js:34,53-61` puts every sent message in `outbox`; `:129-134` removes it only on `ack`; the `error` branch
(`:158-170`) never removes it; nothing ages entries out. `flushOutbox()` (`:61`) re-sends all of them on each `open`.
The server does not `remember()` a cid whose action failed (`server.js:148-149` returns before `remember`), so the replay is
*applied*, not deduped. Scenario on a phone that drops Wi-Fi a few times a night: `skip` refused with "Too late to skip"
in round 2 is re-sent during round 4's writing → a skip vote nobody cast; `more_time` refused after the drop → +20 s on a
later betting clock; host's `start` refused ("needs three players") → the game starts by itself when the third phone
arrives; a refused `bet`/`caption` re-sent → a fresh 4 s red error line on every reconnect for the rest of the night.
Fix: on `error` with a `cid`, splice that cid out of the outbox; drop outbox entries older than ~15 s on reconnect (or
tag each with the phase/round it was sent in and drop on mismatch); server side, also `remember()` the cid of a refused
action so a replay is only acked.

**2. must — Background/foreground on iOS: a dead socket is not noticed for up to ~40 s, and the table moves on without the phone after 12 s.**
`app.js:704` calls `net.connect()` on `visibilitychange`, but `net.js:69` returns early when `readyState` is 0 or 1 — and
after iOS suspends a tab the socket often still reads as OPEN until a send fails. The only send is the 25 s ping
(`net.js:78`); there is no pong deadline on the client. Meanwhile the server has already seen the TCP close, fired
`disconnect`, and after `AWAY_WAIT_MS` (12 s, `engine.js:24,61`) ended the writing/betting without that player. A player
who switches to Messages for 20 s during the writing comes back to "The writing is over." Fix: on `visibilitychange`
(and `pageshow`, `online`), if the page was hidden > 5 s, close the socket and reconnect immediately with backoff reset;
and treat "no message from the server for 40 s" as dead (close → reconnect). Consider raising `AWAY_WAIT_MS` for the
writing phase (the brief says a phone that is off is waited on 12 s "never a whole clock", but 12 s is shorter than an
iOS app switch).

**3. must — A double tap on Bravo! or Skip toggles it on and then off.** `app.js:423` and `:352` send a toggle per tap; the
engine toggles (`engine.js:446`, `:285`). Two taps 150 ms apart = two cids = on, off; the optimistic UI shows the bravo
lit until the second state arrives and clears it. `S.lastTap` exists (`app.js:18`) but is never used. Fix: send the
intended value (`bravo {key, on:true}` / `skip {on:true}`) and have the engine set rather than toggle, or debounce taps
on the same control for 400 ms on the client.

**4. must — A caption of exactly 100 characters is refused even though the counter says it fits.** The client allows 100
(`app.js:328,339`); the server checks the *polished* text (`server.js:346-348` → `engine.js:277`), and `polish()` appends a
period when the sentence has no terminal punctuation (`polish('x'.repeat(100)).text.length === 101`, verified). The player
sees "Captions are 100 characters at most." with "0" left on their own screen. Fix: check `CAPTION_MAX` on the raw text
before polishing, or let polish's added punctuation not count (`CAPTION_MAX + 1` when the only change is a trailing mark).

**5. should — Two people with the same first name are indistinguishable everywhere.** `engine.js:169` disambiguates as
"Sam 2", but `firstName()` (`engine.js:54`) and the client's `first()` (`app.js:39,58`) throw away everything after the
first space, so the table reads "Sam takes Sam's chip", "Sam wrote it", two "Sam" seats, and the winner check
`winners.includes(nameOf(S.you))` (`app.js:572`) tells the wrong Sam "Well played." Fix: make the uniqueness suffix part
of the first token ("Sam2" / "Sam B"), or have `first()` keep a trailing " 2".

### State machine, timers, restore

**6. must — An abandoned room with a writing timer redeals forever and is never dropped.** With every phone off, `anyOn`
is false so the writing never "ends early" (`engine.js:346,353`); the clock fires `endWriting` → nobody wrote → `deal()`
same round (`engine.js:293`) → new clock. Each redeal is a change, so `game.lastActivity` is bumped (`engine.js:131`), and
housekeeping drops a room only when `max(lastPhoneAt, lastActivity)` is 60 min old (`server.js:386`). Verified in a sim:
399 redeals in 399 minutes, all players gone, `lastActivity` age 0. Every room where the host walks away mid-writing
leaks a timer and ~100 KB until the process restarts. Fix: in `endWriting`, if no active player is `on`, stop the clock
(`timerEnd = null`) instead of redealing; and key the idle drop on `lastPhoneAt` only (or on changes caused by phones).

**7. must — After a restart, a phone whose older copy restored first is left "disconnected" in the engine when a newer copy replaces the room.**
`server.js:286-296`: the newer copy builds a new room, marks every player disconnected (`:295`) and moves the old room's
sockets over (`:296`) — but never re-applies `connect` for them. Verified with two sockets: the first phone's socket is in
`room.sockets`, its messages are acked, yet `players[].connected === false`. Consequences: the table waits 12 s on it
and moves on; it shows "away"; after 15 min it is marked gone and unseated while the person is holding the phone. Fix:
after moving the sockets, `E.apply(connect)` for each moved pid (and broadcast); or, simpler, don't carry sockets over —
close them with 4000 so the phones reconnect and hello again.

**8. should — Overdue clocks fire the instant a room is restored.** `engine.js:621-622` fires an overdue clock "now";
`server.js:298` schedules right after restore. A deploy or spin-down mid-writing ends the writing at once when the room
comes back (anyone who hadn't sent gets "The writing is over." or the round redeals); mid-betting it drops the chips of
whoever had placed. Fix: on restore, shift `timerEnd`/`clockEnd`/`phaseAt` forward by `now - plain.sealedAt` (or restart
the current clock), so the table gets its remaining time back.

**9. should — `SIGTERM` exits without a last seal; up to 20 s of play is lost on every deploy.** `server.js:393` calls
`process.exit(0)` immediately. The copies the phones hold are refreshed on each change (the `sealTag` includes
`lastActivity`, `server.js:113`, so in practice every broadcast carries a seal) — but a change made in the last
round-trip, and anything after the last broadcast, is gone. Cheap fix: on SIGTERM, `broadcast(room)` with a forced seal
for every room, wait ~500 ms, then exit. Also: `uncaughtException` (`:391`) swallows everything except EADDRINUSE and
keeps serving from an unknown state; with the restore design a crash-and-restart is the *safer* path — log and exit.

**10. should — Settings accept prototype keys.** `engine.js:228` uses `a.length in LENGTHS`; `'constructor' in {…}` and
`'__proto__' in {…}` are true (verified: `settings.length` became `"constructor"`, no error). `game.laps` becomes a
function → `plannedRounds` NaN, `lap > laps` never true, the game never ends by laps; after a seal/restore `laps` is
`undefined`. Host-only, so only self-griefing, but it is a validation hole. Fix: `Object.hasOwn(LENGTHS, a.length)`.

**11. nice — `seat()` applies `connect` outside `act()`, so its refusal is only logged.** `server.js:223-224`: a player
who was gone and comes back to a now-full table is refused by the engine ("That table is full.") but is still put in
`room.sockets` and receives states as a ghost. Send the error and close instead.

**12. nice — Stale-room code reuse.** `newCode()` (`server.js:68`) avoids only live codes. A phone with `cc.room = WXYZ`
from a previous night auto-hellos that code on open (`app.js:692-697`); if a stranger's live room has that code, the phone
joins it as a new seat. ~1/331 k per live room — negligible, but trivially avoided by storing `cc.room` with a timestamp
and ignoring it after 6 h (the seal already has that rule).

### Abuse, limits, memory

**13. must — The rate-limit key is spoofable on Render.** `addressOf()` (`server.js:206-210`) takes the *first* entry of
`X-Forwarded-For`. Render's proxy appends to an incoming `X-Forwarded-For` rather than replacing it (community reports; Render
documents `True-Client-IP` as the authoritative client address), so a client that sends its own XFF header picks its own
bucket and both limits (`:190`) are void: unlimited room creation up to `MAX_ROOMS` and unlimited code guessing
(24⁴ = 331 776 codes; a full sweep finds every live room). Fix: use `True-Client-IP` when present, else the *last*
XFF entry, else the socket address; for Express routes set `app.set('trust proxy', 1)` for the same reason.

**14. should — No per-socket message rate limit.** `onMessage` (`server.js:317-371`) applies every message; each `apply`
serializes the game twice (`engine.js:126,130`, ~1 ms at 107 KB) and broadcasts 8 views + a 2 ms seal. One seated phone
(or a script with a seat key) sending `skip` toggles at 1 000/s saturates the single free-tier CPU for the whole server.
Fix: token bucket per socket (e.g. 10 msg/s, burst 20), close with 4008 on abuse.

**15. should — Sockets that never say hello live forever; no connection cap per address.** `wss.on('connection')`
(`server.js:304-315`) keeps any socket that answers pings. Fix: terminate a socket with no `hello` within 30 s; cap
connections per address (e.g. 20).

**16. should — `stateTag` serializes the `seen` lists on every action.** `engine.js:136-139` excludes only
`error, changed, lastActivity, cids, rngState`; the 8 × 2000-id `seen` arrays dominate the 107 KB and change only on a deal.
Exclude `players[].seen` (and `usedCardIds`) from the tag, or keep a change counter. Also `cleanSeen` (`engine.js:179-182`)
accepts any integers; filtering to known card ids (`Deck.byId`) caps it at 584 per player and cuts the worst-case room
to a quarter.

**17. nice — `unseal` accepts 400 000 bytes (`server.js:100`) but `maxPayload` is 32 KB (`:60`)**; the bound is dead
code. Align them (and document that the copy must fit in `maxPayload`; measured worst case 12.7 KB, so there is room).

**18. nice — No backpressure check.** `send()` (`server.js:117`) ignores `ws.bufferedAmount`. With 4 KB views and a 50 s
heartbeat kill it cannot grow past ~100 KB per stalled phone; acceptable, but skip the `seal` to a socket whose
`bufferedAmount` > 64 KB.

### Input, unicode, XSS

**19. should — Name/caption cleaning misses several invisible and layout-breaking classes.** `engine.js:164` and
`server.js:346` strip C0/C1, U+200B–200F, U+2028–202E, U+FEFF. Not stripped: bidi isolates U+2066–2069 (the Unicode
recommendation for RTL spoofing is to strip these *with* 202A–202E), U+2060–2064 (word joiner, invisible operators),
U+061C, U+180E, U+034F, the Tags block U+E0000–E007F (invisible "tag" characters that pass a 20-char limit as 10 code
points), variation selectors, and runs of combining marks (Zalgo: 1 base + 19 combining marks is a legal 20-char name
that renders as a tall smear over the row above). `slice(0, 20)` (`engine.js:164`) also counts UTF-16 units and can cut
a surrogate pair in half, leaving a lone surrogate that renders "�" (`JSON.stringify` escapes it, so no crash). Fix:
NFC-normalize, strip `\p{Cf}` and the Tags block, collapse >2 consecutive `\p{M}`, and count with `Intl.Segmenter` or
`[...str]` (code points) — 20 code points, not 20 units.

**20. nice — `norm()` is Latin-only, so non-Latin and emoji-only captions collide.** `store.js:15` removes everything
but `[a-z0-9 ]`; two Cyrillic (or two emoji-only) captions both normalize to `""`, so the second is refused as "taken"
(`engine.js:278-279`). Use `\p{L}\p{N}` with `u`.

**21. XSS — none found.** Every DOM write goes through `h()` text nodes or `setAttribute` (`app.js:23-38`); the two
`innerHTML = ''` in `living.js:45,80` are clears; `zoom.js` uses `textContent`; image/mask URLs come from the deck, not
from players; `style` strings contain only internal color constants and numbers. The e2e's `<b>` name and caption
checks pass. No CSP or `X-Frame-Options` header is set (nice: add `frame-ancestors 'none'`, `default-src 'self'`).

### HTTP, caching, deploy

**22. must — `app.js`, `net.js`, `style.css` are cached for 7 days with no fingerprint.** `server.js:57` serves all of
`public/` with `maxAge: '7d'`; `index.html` references `/app.js` and `/style.css` unversioned (`public/index.html:19,24`),
and the ES-module imports are bare `./net.js` etc. Verified headers: `/app.js` → `Cache-Control: public, max-age=604800`.
`/` and `/g/:code` are `no-store`, which does not help: the HTML is fresh but the script URLs are the same, so every
phone that opened the app in the last week runs last week's client against this week's server after a deploy (and
`/index.html` itself is served with 7 d). Any hotfix pushed during a game night does not reach the phones. Fix: add
`?v=<build>` (or a content hash) to the three URLs in `index.html` and to the module imports, and set
`Cache-Control: no-cache` (revalidate, you have ETags) for `.js/.css/.html`; keep 7 d or longer for `/images`, `/fonts`,
`/living`, `/icons` and add `immutable` for the fonts.

**23. must — The GitHub keep-awake workflow the brief says to keep (`BRIEF.md:219`) is not in the repo** (no
`.github/`), and nothing in the client pings HTTP during play. Render's free instance spins down after 15 min without
inbound HTTP; whether open WebSockets count is not something to bet a party on. If it spins down mid-game every socket
dies, the next tap waits for a ~30–60 s cold start, and the room comes back via the seals — with finding 8's expired
clocks. Fix: restore the workflow (cron every 10 min → `/healthz`), and have each phone `fetch('/healthz')` every 5 min
while in a room as belt-and-braces.

**24. should — `render.yaml`.** `healthCheckPath: /` serves and gzips `index.html` on every probe; use `/healthz`.
`buildCommand: npm install` installs `playwright` (devDependency); use `npm ci --omit=dev`. `uuid` is a dependency
(`package.json:17`) but is not required anywhere (dead weight). No `NODE_VERSION`/`.node-version` is pinned (`engines`
says `>=18`; `test/index.js` relies on Node 22 directory resolution — pin 22). `DATA_DIR` is unset on the free plan
(no disk): `store.js` is memory-only and `stats.js` writes to `/tmp` (lost on redeploy). That is acceptable — the
phones carry the Gallery (`cc.gallery`), the brief's "merged with the server's store" is not built (CLIENT_NOTES says so),
and `/stats` is 404 without `STATS_KEY` — but it is documented only in code comments and ENGINE_NOTES; state it in
README/render.yaml comments so nobody expects the server Gallery to persist. `RESTORE_KEY: generateValue` is right.

**25. nice — Express 5 / proxy specifics.** No issues: `/g/:code` matches one segment, `req.query.k` is type-checked,
`sendFile` has an absolute path, `/g/../..` is 404. `trust proxy` is not set and not needed for routing (the client derives
`wss:` from `location.protocol`, `net.js:63-66`, correct on Render); it is needed only for finding 13.

**26. nice — WebSocket compression.** `perMessageDeflate` is off (ws default); views are ~4 KB JSON and the seal is
already deflated, so this is fine. Express JSON (`/status`, `/stats`) is gzipped by `compression()`.

### Tests and QA

**27. should — e2e flake at `qa/e2e.mjs:565`** (see "What was run"): the markup caption is face-down ~20% of runs.
Make the check conditional on the caption being face-up (as the reveal check at `:591` already is), or force the
face-down pick in test mode. Otherwise the suite is solid: a real server, four phones, restart/restore, reload mid-round,
dealer away, overflow/overlap/tap-target checks every screen, and no console errors.

**28. should — Engine tests assert the rules** (scoring by hand in A–D, view leaks, idempotent `next`, dealer away,
ties, names) and server tests cover dedupe, reclaim, restore, timers, rate limits. Untested branches that matter, all of
which I exercised by hand and which behave: late joiner arriving during the steal (sits out, can Bravo, no roundScores
entry — the client shows 0), host leaving during the ending (host passes, new host taps through and `play_again`
works), `play_again` with a gone player (dropped, colors renumbered). Not covered anywhere and broken: findings 1, 3, 4,
6, 7, 10. Add a test for each; 6, 7 and 10 are five-line engine/server tests.

**29. nice — `Done` on the ending is never tapped in the e2e** (E2E_REPORT says so); it shares `leaveRoom()` with Leave,
fine, but one tap in the suite closes the gap.

### Client details (iOS / Android / battery)

**30. OK — viewport and animations.** `100dvh` with a `100vh` fallback (`style.css:46-47,136,146`), safe-area insets,
`overscroll-behavior: none`. The living cartoon uses WAAPI with `fill: 'both'` and a 0.9 s + 4.1 s choreography
(`living.js:94-95,102,112-114`); after 5 s nothing runs (verified by the e2e's 5.5 s frames), there is no
`requestAnimationFrame` loop anywhere, and later mounts are stills. Video elements set `muted`/`playsInline` before `src`
(autoplay-safe); no videos in the deck anyway. The only persistent timer is `setInterval(onTick, 250)` (`app.js:95-96`),
4 Hz of `querySelectorAll` even on the home screen — negligible, but pause it while `document.hidden`.

**31. should — verify on a real iPhone**: the ink-in animates `webkitMaskPosition`/`maskPosition` via WAAPI
(`living.js:112-114`) and uses `-webkit-mask-image` on the subject layer (`:91`); the e2e and shots are Chromium only, and
CLIENT_NOTES says the pinch zoom was verified with a mouse. Nothing looks wrong, but it has not been seen on Safari.

**32. OK — storage.** Every `localStorage` call is behind `store.get/set/del` with try/catch (`net.js:9-13`);
`navigator.share`/`clipboard` are try/caught; `confirm()` is the only native dialog. **nice:** `cc.seal.<code>`
(`net.js:153`) is written for every room ever joined and only deleted on `kicked` — 7–13 KB each, forever. Prune seals
older than 6 h on boot.

**33. nice — heartbeat/liveness on the client.** `net.js:78` pings but never expects a pong; see finding 2. Reconnect
backoff caps at 15 s with 250 ms jitter — fine for an 8-phone storm after a restart (the server handled 4 simultaneous
restores in every e2e run).

---

## Verdict

**Ship-ready for a real game night of 8 phones tonight: no — but close.** The engine is sound (concurrency is serialized,
`next.from` and the per-seat cid dedupe make double taps and resends harmless on the server, the seal is authenticated and
unreadable, seats are unforgeable, nothing leaks in the views, no XSS, timers are one-per-room with no lost or doubled
timer path found, the restore flow works across a real restart). What is not ready is the *phone side under bad
connectivity* and the deploy hygiene: a few reconnects per night — which phones on house Wi-Fi will have — replay
refused actions (1), take too long to notice a dead socket while the table moves on in 12 s (2), and a 100-character
caption is refused by the counter's own rules (4). Any fix pushed after launch will not reach phones for a week (22).

The three fixes that matter most, in order:

1. **`public/net.js` outbox + liveness (findings 1, 2):** drop an outbox entry on its `error`, age entries out on
   reconnect, close-and-reconnect on `visibilitychange` after > 5 s hidden, and treat 40 s of server silence as dead.
   Server side, `remember()` the cid of a refused action too.
2. **Cache-bust the client (finding 22):** `?v=` on `app.js`/`style.css` and the module imports, `no-cache` for
   `.js/.css/.html`, `immutable` for fonts.
3. **The writing-phase pair (findings 4 and 6):** check the 100-character limit on the raw text, and stop the clock
   instead of redealing when nobody is on (and drop idle rooms on `lastPhoneAt`).

Then 3, 7, 13 and 23 before the second night.
