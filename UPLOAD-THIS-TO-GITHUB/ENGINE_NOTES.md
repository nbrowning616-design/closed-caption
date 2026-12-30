# Engine and server notes

## Run
- `npm install` then `node server.js` (port `PORT` or 3000). WebSocket at `/ws`; `public/` is static; `/g/:code` serves
  `public/index.html`; `/healthz`, `/ping` (204), `/build.json`, `/status`, `/stats?k=<STATS_KEY>`.
- Env: `RESTORE_KEY` (seals the room copies; warns and uses `dev` if unset), `DATA_DIR` (store.js Gallery + stats.js),
  `STATS_KEY` (`/stats`, `/upgrades`), `RENDER_GIT_COMMIT` (Render sets it; becomes `BUILD`, else the boot time).
- Tests: `npm test` = `node --test test/` (217 tests, ~40 s). `test/sim.js` is the pretend table with a fake clock; use it
  for new engine tests. `test/rulings.test.js` holds the review-round-1 rulings (R1–R15, message lines, hygiene);
  `test/round2.test.js` the round-2 ones (S3, S5, S8, ENG 14); `test/reveal.test.js` the
  Dec 29 reveal (steps, holds, votes, which fakes beat the real one, upgrades); `test/framing.test.js` the end-of-game vote, the
  rating through Play again and `upgrade` (on `test/old_copies.js`, copies made by the engine before the ruling); `test/table.test.js`
  the deal, frozen rounds, hosts, colors, skips, stale taps and what the view keeps back; `test/server.test.js` the socket/HTTP side (incl. S1, S2, S7,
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
  `isOver`, `upgrade(game)` (an older sealed copy, on restore). `apply` sets `game.error` (string or null) and `game.changed`; the server turns `error` into an `error` reply
  and `changed` into a broadcast; `settle` runs after a refused action too, so both can happen at once. Randomness is mulberry32 on `game.rngState` seeded from `game.seed`, so a game replays.
- `deck.js` loads cards + meta + `public/living/index.json` (if present, at start-up: a regenerated index needs a restart).
  Living layer names are content-hashed (`card_143_bg.5ce919d1.jpg`); `tools/living.py` writes them that way and
  `tools/living_rehash.py` migrated the pre-hash files (S9). Nothing under `/living` or `/images` is ever rewritten in place.
- `server.js` owns rooms, sockets, seat keys, cid dedupe, one timer per room, the sealed copies, heartbeats, cleanup, the
  per-socket limits, and the index.html template (`__CC_BUILD__` → `BUILD`).
- `rating.settle(snap, scores, players, seed, favoriteId, scale, finish)`: `finish` (1-based) picks `won` / `last` (R8).

## Timers
- The engine never looks at a clock. After every change the server asks `nextDeadline(game)` and sets one `setTimeout`
  per room for the earliest of: writing clock (`clock_end timer`), betting clocks (`clock_end clock`), the drop beat 1.5 s
  (`clock_end beat`), a phone that just went off (25 s in `write`, 12 s in the betting, `tick`),
  dealer away (120 s, `tick`), the host off in the lobby or on the last screen (60 s, `tick`), gone (15 min, `tick`), the
  end-of-game vote (45 s, `tick`). `tick` is housekeeping only; it is also run inside every `apply`. An overdue clock, beat or
  vote always comes first (it fires now).
- Writing/betting end early when everyone awaited is in; a phone that is off is waited on the grace above, not the whole clock.
- R14: when the writing clock ends with nobody on, the clock pauses (`timerPaused`) instead of redealing; the first `connect`
  restarts a full writing clock. An abandoned room therefore makes no changes and is dropped 60 min after its last phone.
- `drop` is the only step of the reveal the app ends by itself, and `late` the only one with a clock. From `stolen` to `scores` the
  table waits on the dealer (`DEALER_PHASES`, so `dealerAway` and `move_on` cover every step).
- Holds (`heldUntil`): 2.5 s in `stolen`, 5 s on the turned Closed Caption, 6 s in `real`. The dealer's `next` before that is
  refused with "Not yet.", and so is `move_on`. The view's `nextAt` is the moment the button opens.
- `flip` is one phase with two halves: `flipped:false` = waiting for the dealer's tap (only when there was no chip to steal);
  `flipped:true` = the turned Closed Caption, until `next { from: "flipped" }`, then `late`, or `closed` if nobody holds a chip.
- After a restore the clocks are fresh (`freshClocks`): a full writing/betting clock; the drop, the turned Closed Caption, `real` and the
  vote start over.

## For the client engineer
- Everything decided beyond PROTOCOL.md is under its "## Decisions" heading; the review-round-1 block at the end is the
  current contract (set-not-toggle, `alsoBy`, `placedBy`, `why` values, `nextDealerId`/`lastRound`, `displayName`,
  `voteOpen`, `finish`, the `gallery` message, the message lines, `/build.json`, limits). Read it once.
- `players[].score`, `fooled`, `fooledPeople` and `beat` move once, at `votes`; `roundScores` is filled in `scores`.
- `dealerAway` is true only in the steps that wait on the dealer (read, steal, stolen, flip, closed, real, votes, scores) and on
  the host in the ending;
  `moverId` says whose phone shows the button. One `move_on` = one dealer step.
- `captions[0]` is the Closed Caption all round; its `letter` is null. Keys (`k7`) and chip ids (`ch_3`) are unique for the whole game.
- Captions are stored polished; the real one is polished too. The 100-character rule is on the text as typed (R6).
- A sealed copy arrives on every step change and at least every 20 s; keep the latest per room with its `boot`.
- Render `displayName`, never `name`.

## Review round 1 (Dec 24, qa/RULINGS_R1.md) — what the engine/server did
- R2 `skip` set with `on` (toggle when absent). R3 merged real caption (`alsoBy`, writer points, `mine`), refusal
  wording. R4 revenge by `placedBy`. R6 raw length in code points. R7 vote gate (45 s / everyone), hidden counts.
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
  the ending) all run off it. Test `host away in the ending` in `test/engine.test.js`.
- Note for the deck engineer: card 113 is `detail: 1` since Dec 26 and out of every deck; the e2e's forced plain card is now
  120 (`qa/e2e.mjs` `PLAIN_CARD`).

## Panel build (Dec 26, qa/PANEL_RESULT.md + qa/BALLOT.md) — what the engine/server did
- Contract: PROTOCOL.md Decisions, "Panel build (Dec 26)". Tests: `test/panel.test.js` (engine) and the B12(b)/D5 test in
  `test/server.test.js`.
- B2 `dealerStep` case `stolen` → `flipIt`.
  `test/sim.js` `next('stolen')` waits the hold out itself. The unflipped `flip` phase exists only after `afterDrop` with
  nothing to steal.
- B7 `betsMsFor(n)` (exported) = min(50 s, 30 s + 5 s × (n − 5)); `openBetting` and `freshClocks` use it; view `betsMs`.
- B14 `defaultLength` runs in `settle` while in the lobby, at `start` and after `play_again`: ≥ 6 seated and untouched →
  `once` (`lengthAuto`), back to `twice` under 6 only when the engine set it. `lengthChosen` is set by a host `settings
  { length }` and by `createGame({ settings: { length } })` (so the sims keep their explicit lengths). `estimateMin` in the
  view (lobby only), ballot formula, `to20` = 6 rounds as the client used.
- B16 `game.lastGame` set in `playAgain` (settling an open vote first), cleared at `start`; view `lastGame` lobby-only.
- B29 `beatTonight[].table` (other seated display names in that round); on `ending.framed`, `lastGame.nightWinner`; `store.js` keeps `table` (≤ 8 names) and the `gallery` message carries `table` + `at`.
- B12(b)/D5 `pageFor(req, code)` in server.js: absolute og:image/og:url/twitter:card from `originOf(req)`
  (`X-Forwarded-Proto`, `X-Forwarded-Host` else `Host`, sanitised); per-room og:title/description on `/g/:code`;
  `__CC_ROOM__` replaced (index.html's own script) or `window.CC_ROOM` injected before the first script. Host names are
  attribute-escaped; the JSON escapes `<`.
- D12 `verdicts[].provisional` from `rating.settle`'s rows.
- B32(b) `game.best[pid]` = { caption, fooled, cartoonId, round } updated at `votes` (`>=` so a tie goes to the
  later round), reset at `start`/`play_again`; `ending.standings[].best` (null when the player never wrote a fake that was shown).
- Not changed: cards.json, deck.js (no item needed a field).

## Panel round 2 (Dec 27, qa/PANEL2_RESULT.md + qa/BALLOT2.md) — what the engine/server did
- Contract: PROTOCOL.md Decisions, "Panel round 2 (Dec 27)". Tests: `test/panel2.test.js`.
- C1 `scoreRound` has no `returned` branch (owner's yes, Dec 27). `why` ∈ blind · blind_fd · late · writer · revenge. The
  stolen-chip-on-the-real-one path is unchanged (`add(ch.ownerId, …)`: the dealer owns it).
- C22 `players[].gamesHere` (+1 for each seated player at `endGame`); view `firstGame` = no career / 0 games and no game here.
- C32 `placersOn` / `votesFor`: people, not chips, by who placed them; `players[].fooledPeople` / `standings[].fooledPeople` summed
  over the rounds; `p.fooled` (chips) stays the tie-break; `best` chosen by people, then chips, then the later round, and carries
  `chips`.
- C3 `stolen` has no deadline; a test pins a tap ten minutes late.
- Defects D1–D14 are all client/surface (layout, copy, routes); nothing engine-side.

## The reveal, rebuilt (Dec 29, owner's ruling) — what the engine/server did
- Contract: PROTOCOL.md Decisions, "The reveal, rebuilt (Dec 29…)". Tests: `test/reveal.test.js`; `test/sim.js` walks the new steps.
- `endWriting` needs two fakes (one alone gives the real caption away to its writer): with fewer, a new cartoon, same dealer, same round. One person alone at the table is the exception. The writing never ends early on account of an off phone while there is only one fake (`writingIn`).
- The writing clock stops (`timerPaused`) instead of dealing again when nobody who could still write has a phone on, and at the second cartoon in a row that nobody wrote for (`unwritten`). The first caption, skip or returning phone starts it again, whole (`resumeWriting`).
- Time a table stands empty counts against nobody: `tableIsBack` runs when the first phone returns, and `gone` is only decided while some phone is on. Those who were there to the end get `BACK_GRACE_MS`.
- `leavers`: what each person who left had, by name, so leaving and coming back never raises a score or earns a second deal.
- The last bets are secret like the first: `viewFor` leaves everyone's late chips out of `captions[].chips` until `closed` (yours are in `myBet`).
- `endWriting` puts the Closed Caption at `captions[0]`. `flipIt` → `afterFlip` → `closeBetting` → `revealReal` → `showVotes` →
  `toScores`, each a `dealerStep`.
- `revealReal` runs `scoreRound` and marks only the real caption revealed, so the fakes' writers, votes and points stay out of every
  view until `votes`; `showVotes` pays the points, tallies `fooled` / `fooledPeople` / `best`, and tags the fakes that beat the real one.
- **Beat the real one**: `beatsReal` = `votesFor(fake) > votesFor(real)`, strictly, people by `placedBy`. With nobody on the real caption one
  vote is enough. `noteBeat` sets `c.beat`, adds to `beatTonight[]` (with `fooled`, `chips`, `margin`) and `p.beat`, most votes first.
- **Rating** (`rating.js`): `FRAMED_BONUS = 4`, `FRAMED_CAP = 3` — `settle(…, bonus)` adds `+4 × min(3, n)` to the Elo delta inside
  the clamp. A settled K is 24, so a full night of them (+12) is half a clean win over the table and never outranks the
  standings. `rows[id].framed` says how many counted.
- **Upgrades** (`store.js` `createUpgrades`): `DATA_DIR/upgrades.json` (memory when unset), entries
  `{ cartoonId, caption, author, at, table, fooled }`, deduped by cartoonId + `norm(caption)`, capped at `MAX_ENTRIES`, oldest
  first. `syncFramed` appends every fake that beat the real one. `GET /upgrades?k=STATS_KEY` → the list; otherwise 404 like `/stats`. Never in
  a view.
- Gone: `bravo`, `frame_none`, `steal_eye`, the `reveal` and `frame` phases, `eye`, `steals`, `beatReal`, `foundBy`, `takenFrom`,
  `youFellForIt`, `wasFaceDown`, `fooledChips`.

## One framed a night, and the sweep (Dec 29, owner's second ruling) — what the engine/server did
- Contract: PROTOCOL.md Decisions, "One framed a night…". Tests: `test/framing.test.js`, `test/table.test.js`, the two stores and
  the refused tap in `test/server.test.js`.
- `finalistsOf` (top `FINALISTS` = 3) fills `ending.finalists` in `endGame`; `finaleVotes[pid]` is an index into it. `resolveNight`
  sets `ending.framed`, always exactly one when there is a finalist: from `endGame` with one, from `settle` or `endingNext` when the
  vote closes, from `playAgain` otherwise. `ending.framed` is null in the view while the vote is open.
- `syncFramed`: `beatTonight` → upgrades as it grows (`room.beatSynced`); `ending.framed`, or `lastGame.nightWinner` after a Play
  again mid-vote, → the Gallery (`Store.add` drops repeats).
- `nextSeat` goes by `players[].deals` against `lap`, passing over a phone off `DEALER_AWAY_MS` until nobody else has a turn left;
  `giveDeal` counts. `endsAfterThisRound`, `nextDealerId` and the deal all use it, so the scores screen and the deal agree.
- `settle` also: hands a round nobody is in to everyone (`write` only), completes a skip when someone leaves, passes the host
  after `HOST_AWAY_MS` where `onlyHostMoves`, closes the vote. "Gone quiet" is not said of someone who left.
- `player.career` moves on in `endGame`, as the phone moves its own, so Play again starts from the new rating.
- `upgrade` is idempotent and leaves a current copy alone.

## Open doubts
1. Timer restart on a skip: the brief does not say; the clock restarts with the new cartoon (feels right, easy to change).
2. "Once around" with a late joiner: the joiner deals in the current lap too, so the game is one round longer. If the dealer is
   gone when a frozen round is dealt again, someone here deals it, on top of the turn they had.
4. Nobody-wrote rounds redeal with a line; a one-fake round goes ahead (a 50/50 is still a bet). If *every* writer matched the
   real caption (R3) the list is the real caption alone, face-down; the round goes ahead (absurdly rare).
6. `apply` computes `changed` by serializing the game twice (without the seen lists now); fine at this size.
7. Rate limits: 20 rooms / address / hour, 60 wrong codes / address / 10 min (`server.js` `limited()`).
8. R3 `fooled`: chips on the merged real caption do not count toward the merged writer's `fooled` (nobody was fooled: it was
   the real caption). They do pay writer points, as ruled.
13. C32 `fooledPeople` on a player is a sum over rounds (a person fooled twice in two rounds counts twice), so at a four-seat
    table it can still exceed 3 over a game; per fake it never exceeds the table minus one, which was the complaint.
14. With nobody on the real caption a single vote beats it, so a revenge round can add several to the night's list. As ruled ("no
    minimum"); only the top three come back.
9. R15 display names are recomputed when seats change; in the lobby a departed "Sam" can turn "Sam 2" into "Sam". Mid-game,
   gone seats stay in the list until the next deal (S8), so names hold for the round; at the boundary they are recomputed.
10. `voters()` for R7 excludes phones off more than 12 s; one that reconnects mid-vote may vote if it is still open.
11. Restore: an old copy from a backgrounded phone can win (REVIEW2_ENG 16). A newer copy replaces a restored room only while
    nobody has acted; a phone whose socket died 10 min before a deploy holds a 10-min-old seal, and if it is first back and its
    owner taps before the others arrive, the table is back a round or two. Window of seconds, low likelihood, no cheap fix
    (the phones cannot compare copies they cannot read). Left as is.
12. S8 prune and a returning player: someone who tapped Leave and comes back is a new seat at the lowest score ("gone for good").
    A phone that was only off, or was taken out by the host, keeps its seat (`gone`, not dealt to) and its score all game.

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
- S5 tests: deck tag adjacency + level
  drift (three decks) + the one-tag fallback; First to 20 ends exactly in the crossing round (3, 4, 8 players), `lastRound` agrees.
- S7 failed hello re-arms `helloTimer` (4001 at HELLO_MS). S8 `pruneGone` at `nextRoundOrEnd` (dealerSeat re-indexed),
  `MAX_SEATS` 16. S9 hashed living names (`living.py`, `living_rehash.py`, index.json regenerated; 470 files renamed).
- Test hook `TEST_HOOKS=1` → `/__test/mute?pid=&ms=` (`ws.mutedUntil`; `send()` drops JSON, protocol pings flow).
- ENG 10 timer-failure backoff 1 s; ENG 11 `rooms.get(code) === room`; ENG 14 ZWJ kept between pictographs; ENG 15 `seat`
  after a successful connect, key dropped on refusal; ENG 17 restore refuses a code held by a different game (`createdAt`).
- Not done here: ENG 13 CSP (client markup owns the inline `style=`/`CC_BUILD` script; a header needs the client's agreement
  and an e2e run — proposed for round 3), ENG 19 ITP note on the privacy page (client), ENG 12 (client tick).

## Dec 29, evening: picks, the vote every night, a private Gallery
- `game.picks` {pid: keys} is set by `pick`, cleared at each step, and turned into bets by `countPicks` when the betting closes. It is
  left out of the copy's change tag, so a pick alone does not send new copies; phones that stay open send theirs again (`pickAgain`).
- `betStep` / `overStep` / `counted`: a Bet or Pass that arrives after its step is over.
- `game.otherFakes`: fakes with votes that did not beat the real one; `finalistsOf` fills the three places from them.
- `store.js` still has the deck code for framed captions, but nothing adds to it; the upgrades list is unchanged.
