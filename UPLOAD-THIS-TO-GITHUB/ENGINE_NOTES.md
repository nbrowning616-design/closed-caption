# Engine and server notes

## Run
- `npm install` then `node server.js` (port `PORT` or 3000). WebSocket at `/ws`; `public/` is static; `/g/:code` serves
  `public/index.html`; `/healthz`, `/ping` (204), `/build.json`, `/status`, `/stats?k=<STATS_KEY>`.
- Env: `RESTORE_KEY` (seals the room copies; warns and uses `dev` if unset), `DATA_DIR` (store.js Gallery + stats.js),
  `STATS_KEY`, `RENDER_GIT_COMMIT` (Render sets it; becomes `BUILD`, else the boot time).
- Tests: `npm test` = `node --test test/` (121 tests, ~8 s). `test/sim.js` is the pretend table with a fake clock; use it
  for new engine tests. `test/rulings.test.js` holds the review-round-1 rulings (R1–R15, message lines, hygiene);
  `test/round2.test.js` the round-2 ones (S3, S5, S8, ENG 14); `test/server.test.js` the socket/HTTP side (incl. S1, S2, S7,
  the mute hook).
- Env for tests only: `DEALER_AWAY_MS`, `FORCE_CARD_IDS`, `HELLO_MS`, and `TEST_HOOKS=1` (enables `GET /__test/mute?pid=&ms=`,
  PROTOCOL Decisions, round 2). Never set `TEST_HOOKS` in production.
- Deploy layout: this folder's contents become `UPLOAD-THIS-TO-GITHUB/` in the `closed-caption` repo, and that folder is
  Render's **root directory** (set in the Render service; `render.yaml` here has no `rootDir` because Render reads it from
  the root directory it is pointed at — `RESTORE_KEY generateValue`, `NODE_VERSION`, `npm ci --omit=dev` and `/healthz` all
  apply). `.github/workflows/keep-awake.yml` lives at the **repo root** (not in this folder) and hardcodes
  `https://closed-caption.onrender.com/healthz` every 10 min (there is no `APP_URL` variable). Push to `main` only when
  `/status` reports no phones.
- On the first deploy, read the log: the boot line names the address rule and the first 20 connections log
  `addr <header> <ip>`; the header should be `true-client-ip` (or `cf-connecting-ip`) and the ip a real client, never a
  Cloudflare edge. If it reads `socket` or a shared address, the per-address limits are shared by the whole service (S1).

## Shape
- `engine.js` is pure: `createGame`, `apply(game, action, now)`, `viewFor(game, pid, now)`, `nextDeadline(game, now)`,
  `isOver`. `apply` sets `game.error` (string or null) and `game.changed`; the server turns `error` into an `error` reply
  and `changed` into a broadcast. Randomness is mulberry32 on `game.rngState` seeded from `game.seed`, so a game replays.
- `deck.js` loads cards + meta + `public/living/index.json` (if present, at start-up: a regenerated index needs a restart).
  Living layer names are content-hashed (`card_143_bg.5ce919d1.jpg`); `tools/living.py` writes them that way and
  `tools/living_rehash.py` migrated the pre-hash files (S9). Nothing under `/living` or `/images` is ever rewritten in place.
- `server.js` owns rooms, sockets, seat keys, cid dedupe, one timer per room, the sealed copies, heartbeats, cleanup, the
  per-socket limits, and the index.html template (`__CC_BUILD__` → `BUILD`).
- `rating.settle(snap, scores, players, seed, favoriteId, scale, finish)`: `finish` (1-based) picks `won` / `last` (R8).

## Timers
- The engine never looks at a clock. After every change the server asks `nextDeadline(game)` and sets one `setTimeout`
  per room for the earliest of: writing clock (`clock_end timer`), betting clocks (`clock_end clock`), the drop beat 1.5 s
  and the flip beat 2.4 s (`clock_end beat`), a phone that just went off (25 s in `write`, 12 s in the betting, `tick`),
  dealer away (120 s, `tick`), gone (15 min, `tick`), the Caption of the Night vote (45 s, `tick`). `tick` is housekeeping
  only; it is also run inside every `apply`. An overdue clock or beat always comes first (it fires now).
- Writing/betting end early when everyone awaited is in; a phone that is off is waited on the grace above, not the whole clock.
- R14: when the writing clock ends with nobody on, the clock pauses (`timerPaused`) instead of redealing; the first `connect`
  restarts a full writing clock. An abandoned room therefore makes no changes and is dropped 60 min after its last phone.
- `stolen` has no timer: it holds until the dealer taps Next (`from:'stolen'`), which is the flip itself (panel B2); the engine
  refuses that tap inside the 2.5 s hold ("Not yet."), the client keeps its own hold so nobody sees it.
- `flip` is one phase with two halves: `flipped:false` = waiting for the dealer's tap; `flipped:true` = the 2.4 s turn-over
  beat, then `late` (or straight to `reveal` if nobody holds a chip). `phaseAt` marks the start of each beat.
- After a restore the clocks are fresh (`freshClocks`): a full writing/betting clock, beats and the vote restart.

## For the client engineer
- Everything decided beyond PROTOCOL.md is under its "## Decisions" heading; the review-round-1 block at the end is the
  current contract (set-not-toggle, `alsoBy`, `placedBy`, `why` values, `nextDealerId`/`lastRound`, `displayName`,
  `voteOpen`/`nightWinners`, `finish`, the `gallery` message, the message lines, `/build.json`, limits). Read it once.
- `players[].score` updates at each reveal step as the points are shown; `roundScores` is filled in `scores`.
- `dealerAway` is true only in the steps that wait on the dealer (read, steal, stolen, flip before the tap, reveal, scores);
  `moverId` says whose phone shows the button. One `move_on` = one dealer step.
- `captions[].letter` is null for the face-down slot. Keys (`k7`) and chip ids (`ch_3`) are unique for the whole game.
- Captions are stored polished; the real one is polished too. The 100-character rule is on the text as typed (R6).
- A sealed copy arrives on every step change and at least every 20 s; keep the latest per room with its `boot`.
- Bravo: send `on`; the server only accepts it in `reveal`/`scores` for a revealed fake. Render `displayName`, never `name`.

## Review round 1 (Dec 24, qa/RULINGS_R1.md) — what the engine/server did
- R1 Bravo window `reveal`+`scores`, counts visible from the reveal; framing majority over *active* others (sitting-out excluded).
- R2 `bravo`/`skip` set with `on` (toggle when absent). R3 merged real caption (`alsoBy`, writer points, `mine`), refusal
  wording. R4 revenge by `placedBy`. R6 raw length in code points. R7 vote gate (45 s / everyone), hidden counts, ties.
- R8 `won`/`last` pools (48/47 lines), 15 cuts, motifs thinned (group chat 4, fantasy 2, book club 4), curly quotes;
  `finish` in standings. R9 15 captions replaced (qa/CAPTIONS.md). R10 `nextDealerId`, `lastRound`. R12/R13 message lines.
  R14 writing pause, 25 s grace. R15 `displayName`.
- E1: refused cids remembered; per-socket token bucket (10/s, burst 20, close 4008); no-hello close 10 s (4001); 20 sockets
  per address; text hygiene (`cleanText`: NFC, `\p{Cf}` + Tags out, marks capped at 2, code points); `store.norm` NFKD +
  `\p{L}\p{N}`; `trust proxy` 1 and the rate-limit key = `True-Client-IP` else the *last* `X-Forwarded-For` hop (the one the
  proxy appended; the first is the client's to forge); idle drop on `lastPhoneAt`; fresh clocks on restore; moved sockets
  re-`connect`ed when a newer copy replaces a restored room; SIGTERM = final seal broadcast then exit; uncaught = log + exit;
  prototype-key guard on settings; `stateTag` without `seen`; `cleanSeen` keeps known card ids only; cache headers
  (`no-cache` html/js/css/json; `immutable` 1 y fonts/images/living/icons); `/build.json`, `/ping`; `uuid` dropped;
  Node 22 pinned; `npm ci --omit=dev`; keep-awake workflow restored.

## Review round 4 (Dec 26, qa/REVIEW4_ENG.md) — what the engine did
- S1 host away in the ending: `waitedOnId(game)` names whose one button the table waits on (the dealer in `DEALER_PHASES`,
  the host in `ending` steps 0–2); `dealerAway`, `moverId`, `moveOn` (→ `endingNext`, so step 2 still refuses while the vote
  is open), the "phone has gone quiet" line and `nextDeadline` (a tick at `disconnectedAt + DEALER_AWAY_MS` for the host in
  the ending) all run off it. Test `host away in the ending` in `test/engine.test.js` (also covers the no-votes close:
  `nightWinners` empty, `framed` intact). `npm test`: 97 pass.
- Note for the deck engineer: card 113 is `detail: 1` since Dec 26 and out of every deck; the e2e's forced plain card is now
  120 (`qa/e2e.mjs` `PLAIN_CARD`).

## Panel build (Dec 26, qa/PANEL_RESULT.md + qa/BALLOT.md) — what the engine/server did
- Contract: PROTOCOL.md Decisions, "Panel build (Dec 26)". Tests: `test/panel.test.js` (engine) and the B12(b)/D5 test at the
  end of `test/server.test.js`. `npm test`: 109 pass.
- B1 `flipIt` is silent; `captions[].wasFaceDown` (view-only, derived: `faceDown && revealed && real`).
- B2 `dealerStep` case `stolen` → `flipIt` (refuses with "Not yet." inside `HOLD_STOLEN_MS` unless `auto`, i.e. `move_on`).
  `test/sim.js` `next('stolen')` waits the hold out itself. The unflipped `flip` phase exists only after `afterDrop` with
  nothing to steal.
- B3 `startReveal` sorts fakes by chips ascending, ties by list index (the shuffle), real last.
- B7 `betsMsFor(n)` (exported) = min(50 s, 30 s + 5 s × (n − 5)); `openBetting` and `freshClocks` use it; view `betsMs`.
- B9(a) `captions[].fooled` (view-only, chips on a revealed fake).
- B14 `defaultLength` runs in `settle` while in the lobby, at `start` and after `play_again`: ≥ 6 seated and untouched →
  `once` (`lengthAuto`), back to `twice` under 6 only when the engine set it. `lengthChosen` is set by a host `settings
  { length }` and by `createGame({ settings: { length } })` (so the sims keep their explicit lengths). `estimateMin` in the
  view (lobby only), ballot formula, `to20` = 6 rounds as the client used.
- B16 `game.lastGame` set in `playAgain` (settling an open vote first), cleared at `start`; view `lastGame` lobby-only.
- B29 `framedTonight[].table` (other seated display names at framing time); on `ending.framed[]`, `nightWinners[]`,
  `lastGame.nightWinner`; `store.js` keeps `table` (≤ 8 names) and the `gallery` message carries `table` + `at`.
- B31 `resolveNight` treats one framed caption as the winner; called from `endGame` too, so `nightWinners` is set from
  step 0. `voteOpen` still needs ≥ 2; `finale_vote` with one framed stays refused.
- B12(b)/D5 `pageFor(req, code)` in server.js: absolute og:image/og:url/twitter:card from `originOf(req)`
  (`X-Forwarded-Proto`, `X-Forwarded-Host` else `Host`, sanitised); per-room og:title/description on `/g/:code`;
  `__CC_ROOM__` replaced (index.html's own script) or `window.CC_ROOM` injected before the first script. Host names are
  attribute-escaped; the JSON escapes `<`.
- D12 `verdicts[].provisional` from `rating.settle`'s rows.
- B32(b) `game.best[pid]` = { caption, fooled, cartoonId, round } updated at each fake's reveal step (`>=` so a tie goes to the
  later round), reset at `start`/`play_again`; `ending.standings[].best` (null when the player never had a fake revealed).
- Not changed: cards.json, deck.js (no item needed a field).

## Panel round 2 (Dec 27, qa/PANEL2_RESULT.md + qa/BALLOT2.md) — what the engine/server did
- Contract: PROTOCOL.md Decisions, "Panel round 2 (Dec 27)". Tests: `test/panel2.test.js` (engine) and the C7 socket test at
  the end of `test/server.test.js`; `test/engine.test.js` scoring A/C, `test/panel.test.js` B9(a)/B32(b) and
  `test/rulings.test.js` R4 re-pinned to the new numbers. `npm test`: 121 pass.
- C1 `scoreRound` has no `returned` branch (owner's yes, Dec 27). `why` ∈ blind · blind_fd · late · writer · revenge. The
  stolen-chip-on-the-real-one path is unchanged (`add(ch.ownerId, …)`: the dealer owns it). rules.html "The steal" and the
  Scoring table rewritten; the How to play beat 4 and COPY.md are the client's/surface's.
- C7 `stealEye` handler (`steal_eye {chipId|null}`), `game.eye`; cleared in `takeChip` (so by `steal` and by `move_on`'s
  app-chosen steal) and in `deal`/`playAgain`. View `eye` only while `phase === 'steal'`. `game.eye` is in `stateTag`, so
  staging is a broadcast; the same chip twice changes nothing (acked, no broadcast). Server routes `steal_eye` (`''`/absent → null).
- C8 `game.steals` pushed in `takeChip`, reset at `start`/`playAgain`; view `steals` on every phone.
- C11 view-only: `foundBy` = `placersOn` (distinct `placedBy` in seat order), `takenFrom` = stolen chips on the real one; both
  from the real caption's reveal. The dealer's own chip is in `foundBy` — the client keys "Nobody found it." to the revenge point.
- C19 view-only `youFellForIt` by `placedBy === pid` on a revealed fake.
- C22 `players[].gamesHere` (+1 for each seated player at `endGame`); view `firstGame` = no career / 0 games and no game here.
- C32 `placersOn`/`fooledPeople` helpers; `captions[].fooled` = people, `fooledChips` = chips; `players[].fooledPeople` /
  `standings[].fooledPeople` summed per revealed fake; `p.fooled` (chips) stays the tie-break; `best` chosen by people, then
  chips, then the later round, and carries `chips`.
- C3 nothing to change: `dealerStep` case `stolen` refuses only while `now − phaseAt < HOLD_STOLEN_MS`; `stolen` has no
  deadline; test pins a tap ten minutes late.
- Defects D1–D14 are all client/surface (layout, copy, routes); nothing engine-side.

## Two honors + the Frame moment (Dec 27, owner's ruling) — what the engine/server did
- Contract: PROTOCOL.md Decisions, "Two honors (Dec 27)". Tests: `test/honors.test.js` (rule, people not chips, the stolen
  chip by placer on both sides, the framed record, the rating bonus, the upgrades store, the `frame` phase), the route +
  `syncFramed` test at the end of `test/server.test.js`; `test/sim.js` `revealAll` now passes through `frame` (`frameAll`:
  a reveal-step Bravo stands, the rest None). `npm test`: 133 pass.
- **Beat the real one** is decided in `revealNext`, once, when the fake is shown: `fooledPeople(fake) > fooledPeople(real)`,
  both `placersOn` (distinct `placedBy`), so the dealer's stolen chip counts for its placer wherever it sits; the real
  caption's finders include the dealer's own chip, as `foundBy` does. Strictly more, and at least two people (owner's tightening): in a revenge round (nobody on the real one) a fake with a
  single chip is not a beat; two or more distinct placers are.
  `c.beatReal`, `p.beatReal` (count, reset at start / play_again), view `captions[].beatReal`, `players[].beatReal`,
  `standings[].beatReal`. `framedTonight[]` carries `beatReal` and `fooled` (people) for the server.
- **Rating bonus** (`rating.js`): `BEAT_REAL_BONUS = 4`, `BEAT_REAL_CAP = 3` — `settle(…, bonus)` adds `+4 × min(3, n)`
  to the Elo delta inside the clamp. Why 4: a settled K is 24, so a full night of beating the real one (+12) is half a
  clean win over the table and never outranks the standings, but a loser who beat the real one still leaves with something
  visible (a one-off +4 shows as a different `delta`). `rows[id].beatReal` says how many counted.
- **Upgrades** (`store.js` `createUpgrades`): `DATA_DIR/upgrades.json` (memory when unset), entries
  `{ cartoonId, caption, author, at, table, fooled }`, deduped by cartoonId + `norm(caption)`, capped at `MAX_ENTRIES`,
  oldest first, temp-file save. `syncFramed` appends when `f.beatReal` (so the record lands the moment the frame is synced,
  whichever honor came second — beat-real is always known before a frame can happen). `GET /upgrades?k=STATS_KEY` → the
  list; otherwise 404 like `/stats`. Never in a view.
- **The `frame` phase**: `endRound` → `frame` (`clockEnd = now + FRAME_MS`, `frameDone = {}`) unless nobody can vote, then
  `toScores` (which fills `roundScores` and sets `scores`). `frameIn` (settle) and the `clock_end` end it; `CLOCKED`
  (`bets`, `late`, `frame`) drives the deadline, the away tick and the view's `clockEnd`; `BETTING` stays the bet-only set.
  `bravo` now keeps one vote per player (a new key moves it) and marks `frameDone` in `frame`; `frame_none` clears and marks.
  `BRAVO_PHASES` = reveal · frame · scores (old clients). `DEALER_PHASES` unchanged: no dealer button in `frame`, so no
  `dealerAway` there — the off dealer is simply not waited on past `AWAY_WAIT_MS`.
- Server: `frame_none` routed; `/upgrades` route; `syncFramed` upgrade append.

## Open doubts
1. Timer restart on a skip: the brief does not say; the clock restarts with the new cartoon (feels right, easy to change).
2. "Once around" with a late joiner: the joiner deals when the deal reaches their seat in the current lap, so a lap can be
   one round longer than the head count at the start. Acceptable, but not literally "everyone has dealt once".
3. Framing before the reveal is withheld (now moot: Bravo opens at the reveal, R1).
4. Nobody-wrote rounds redeal with a line; a one-fake round goes ahead (a 50/50 is still a bet). If *every* writer matched the
   real caption (R3) the list is the real caption alone, face-down; the round goes ahead (absurdly rare).
5. The deal skips a dealer whose phone has been off 2+ minutes (brief says only "passes left"); keeps tables moving.
6. `apply` computes `changed` by serializing the game twice (without the seen lists now); fine at this size.
7. Rate limits: 20 rooms / address / hour, 60 wrong codes / address / 10 min (`server.js` `limited()`).
8. R3 `fooled`: chips on the merged real caption do not count toward the merged writer's `fooled` (nobody was fooled: it was
   the real caption). They do pay writer points, as ruled.
13. C32 `fooledPeople` on a player is a sum over rounds (a person fooled twice in two rounds counts twice), so at a four-seat
    table it can still exceed 3 over a game; per fake it never exceeds the table minus one, which was the complaint.
14. C11 `foundBy` includes the dealer's own chip on the real caption while the revenge point also fires (nobody *else* found
    it). The client should say "Nick found it." only when it is not also saying "Nobody found it. Nick takes four."; the engine
    gives both facts rather than hiding one.
9. R15 display names are recomputed when seats change; in the lobby a departed "Sam" can turn "Sam 2" into "Sam". Mid-game,
   gone seats stay in the list until the next deal (S8), so names hold for the round; at the boundary they are recomputed.
10. `voters()` for R7 excludes phones that are off at the moment; a phone that reconnects mid-vote may vote if it is still open.
11. Restore: an old copy from a backgrounded phone can win (REVIEW2_ENG 16). A newer copy replaces a restored room only while
    nobody has acted; a phone whose socket died 10 min before a deploy holds a 10-min-old seal, and if it is first back and its
    owner taps before the others arrive, the table is back a round or two. Window of seconds, low likelihood, no cheap fix
    (the phones cannot compare copies they cannot read). Left as is.
12. S8 prune and a returning player: a mid-game leaver who comes back after the next deal is a new seat at the lowest score,
    not their old score. That is the ruling ("gone for good"); the 15-minute return-to-your-seat still works within the round.

## Integration pass (Dec 24, qa/e2e.mjs)
- `act()` now always reschedules the room's timer, even when an action changed nothing (a housekeeping `tick` used to return
  early and drop the room's next clock).
- `game.dealerAwayNow` is kept on the game by `settle()`, so the moment the dealer counts as away is a change and is broadcast
  (and now carries the "phone has gone quiet" line).
- `DEALER_AWAY_MS`, `FORCE_CARD_IDS`, `HELLO_MS` env vars (tests only). `cleanName`/`cleanText`/`cpLength`/`NAME_MAX` exported.
- `qa/e2e.mjs:~565`: the markup-caption check is conditional on that caption being face-up (it is the Closed Caption ~1 round in 5).

## Review round 2 (Dec 25, qa/RULINGS_R2.md) — what the engine/server did
- S1 `addressWithHeader`: `true-client-ip` → `cf-connecting-ip` → FIRST `x-forwarded-for` → socket; boot log line and
  `addr <header> <ip>` for the first 20 connections; `trust proxy: true` (req.ip = the same first entry); test re-pinned.
- S2 seal diet: `sealPlain` empties `players[].seen` and `career.seenLines`, keeps 200 cids; `sealIfFits` skips + `console.warn`
  over `MAX_PAYLOAD − 1 KB`; test: 8 players × whole deck seen × 1,500 lines × 500 cids fits (≈6 KB), an incompressible 48 KB
  name is skipped.
- S3 `players[].voted` (true/false while `voteOpen`, else null). S4 verdicts + captions #860/#868/#992 (qa/CAPTIONS.md).
- S5 tests: Bravo on Scores frames / refused after Next round / refused on an unrevealed caption; deck tag adjacency + level
  drift (three decks) + the one-tag fallback; First to 20 ends exactly in the crossing round (3, 4, 8 players), `lastRound` agrees.
- S7 failed hello re-arms `helloTimer` (4001 at HELLO_MS). S8 `pruneGone` at `nextRoundOrEnd` (dealerSeat re-indexed),
  `MAX_SEATS` 16. S9 hashed living names (`living.py`, `living_rehash.py`, index.json regenerated; 470 files renamed).
- Test hook `TEST_HOOKS=1` → `/__test/mute?pid=&ms=` (`ws.mutedUntil`; `send()` drops JSON, protocol pings flow).
- ENG 10 timer-failure backoff 1 s; ENG 11 `rooms.get(code) === room`; ENG 14 ZWJ kept between pictographs; ENG 15 `seat`
  after a successful connect, key dropped on refusal; ENG 17 restore refuses a code held by a different game (`createdAt`).
- Not done here: ENG 13 CSP (client markup owns the inline `style=`/`CC_BUILD` script; a header needs the client's agreement
  and an e2e run — proposed for round 3), ENG 19 ITP note on the privacy page (client), ENG 12 (client tick).
