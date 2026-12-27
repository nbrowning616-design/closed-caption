# Protocol — the exact shapes (both sides build to this; change it only here, in writing)

## Server → phone

```jsonc
{ "type": "state", "you": "p_ab12", "now": 1766600000000, "game": <View> }
{ "type": "ack", "cid": "c_17" }
{ "type": "error", "message": "That room doesn't exist.", "cid": "c_3" }   // cid when it answers one
{ "type": "seal", "code": "WXYZ", "boot": "<server boot id>", "data": "<opaque string>" }
{ "type": "kicked" }
{ "type": "caption_check", "cid": "c_9", "typos": [{ "from": "teh", "to": "the" }] } // phone shows "Fix the spelling?" then re-sends caption with fix:true or keep:true
```

### View (what a phone sees; never contains another phone's secrets)

```jsonc
{
  "code": "WXYZ",
  "phase": "lobby|write|read|bets|drop|steal|stolen|flip|late|reveal|frame|scores|ending",   // frame: the Frame moment (Dec 27)
  "step": 0,                      // reveal: index of the caption being shown; ending: 0..3; else 0
  "phaseAt": 1766600000000,       // ms when the phase began (for the beats)
  "round": 3, "lap": 1, "laps": 2,
  "settings": { "timer": 120, "length": "twice|once|to20", "deck": "family|standard|everything" },
  "hostId": "p_ab12", "dealerId": "p_cd34",
  "players": [                    // seat order
    { "id": "p_ab12", "name": "Nick", "color": 0, "score": 14, "connected": true, "away": false,
      "wrote": true, "placed": true, "chipsLeft": 0, "skip": false, "fooled": 3, "fooledPeople": 2,
      "voted": null }          // true|false while the Caption of the Night vote is open; null otherwise (S3)
  ],
  "cartoon": { "id": 878, "image": "card_878.jpg", "video": null, "living": { "bg": "card_878_bg.5ce919d1.jpg", "m": "card_878_m.0fe9ee6a.png", "cx": 0.42, "cy": 0.37 } | null, "title": "Played Off" },
  "timerEnd": 1766600120000 | null,   // writing clock; null when no timer
  "clockEnd":  1766600045000 | null,  // betting clocks (bets, late) and the Frame moment (frame)
  "frame": { "done": ["p_ab12"], "myVote": "k2" | null } | null,   // frame phase only (Dec 27): who has tapped or passed; this phone's frame vote
  "moreTimeUsed": false,
  "skipVotes": 2, "skipNeeded": 3,
  "captions": [                   // from read onward; order fixed for the round
    { "key": "k1", "letter": "A", "text": "He's been up there since the merger.", "mine": false,
      "faceDown": false,          // the Closed Caption slot has faceDown:true and text:null until flipped
      "authorId": null,           // set from the reveal step that shows it onward ("real" for the real one)
      "real": null,               // true/false once revealed
      "chips": [                  // visible from the drop onward
        { "id": "ch_7", "ownerId": "p_ef56", "placedBy": "p_ef56", "blind": true, "stolen": false, "fromId": null }
      ],
      "bravos": 2, "bravoMine": false, "framed": false, "revealed": false, "points": [{ "pid": "p_ef56", "pts": 2, "why": "blind" }],
      "fooled": 0, "fooledChips": 0, "foundBy": [], "takenFrom": [], "youFellForIt": false,   // panel round 2: C32, C11, C19
      "beatReal": false }          // two honors (Dec 27): more distinct placers than the real caption; from its reveal step
  ],
  "eye": { "chipId": "ch_7", "fromId": "p_ef56", "captionKey": "k2" } | null,   // C7: the dealer's staged chip, steal phase only
  "steals": [{ "round": 1, "dealerId": "p_ab12", "fromId": "p_ef56" }],          // C8: this game's steals, oldest first
  "firstGame": false,                                                           // C22: this phone has no game behind it
  "myBet": { "placed": false, "chips": ["k1", "k1"] },   // what this phone has staged/placed this phase
  "stolen": { "chipId": "ch_7", "fromId": "p_ef56", "captionKey": "k2" } | null,
  "flipped": false,
  "roundScores": { "p_ab12": 4 },      // scores phase
  "dealerAway": false,                 // true → host's phone shows "Move on without <dealer>"
  "ending": {                          // phase ending
    "winnerIds": ["p_ab12"], "standings": [{ "pid": "p_ab12", "score": 24, "fooled": 5, "fooledPeople": 4, "best": { "caption": "…", "fooled": 3, "chips": 4, "cartoonId": 878, "round": 2 } | null }],
    "verdicts": [{ "pid": "p_ab12", "rating": 1312, "delta": 18, "title": "Candidate", "line": "Nick? Meh." }],
    "framed": [{ "cartoonId": 878, "image": "card_878.jpg", "caption": "…", "authorId": "p_cd34", "author": "Sam", "votes": 2, "myVote": false }],
    "nightWinner": null | { "cartoonId": 878, "caption": "…", "author": "Sam" }
  } | null,
  "message": null | "The table skipped that one."   // one plain line, shown briefly, with a "at" ms
}
```

Rules of the view:
- Before the drop, `captions[].chips` is `[]` and `players[].placed` says who is in.
- Before the reveal of a caption, its `authorId`, `real` are null. The real text is never sent before the
  reveal except as a face-up caption in the shuffled list (which is the game).
- The face-down caption's `text` is null until `flipped`.
- `mine` lets the phone grey out its own caption; the server also refuses bets/bravos on it.
- `captions[].points` is filled at the reveal step that shows that caption.

## Phone → server (every message has `cid`)

```jsonc
{ "type": "hello", "cid": "c_1", "name": "Nick", "code": "WXYZ" | null, "create": true | false,
  "seat": "<seat key or null>", "seen": [878, 1007], "career": { "rating": 1300, "games": 4, "seenLines": ["a1b2c3"] } }
{ "type": "settings", "cid": "…", "timer": 120 } | { "length": "once" } | { "deck": "family" }   // host
{ "type": "start", "cid": "…" }                                        // host, ≥3 players
{ "type": "caption", "cid": "…", "text": "…", "fix": true | "keep": true }
{ "type": "skip", "cid": "…", "on": true }                             // set my skip vote (R2; no `on` = toggle)
{ "type": "bet", "cid": "…", "chips": ["k1", "k3"] }                   // 1 or 2 keys; places & locks
{ "type": "more_time", "cid": "…" }
{ "type": "steal", "cid": "…", "chipId": "ch_7" }                     // dealer
{ "type": "steal_eye", "cid": "…", "chipId": "ch_7" | null }          // dealer, steal phase: the chip under the finger (C7); null clears
{ "type": "next", "cid": "…", "from": "read" | "stolen" | "reveal:2" | "scores" | "ending:1" | "flip" }  // dealer (ending: host)
{ "type": "pass", "cid": "…" }                                         // late chips: keep my chip
{ "type": "frame_none", "cid": "…" }                                   // the Frame moment: None (clears my frame vote, marks me done)
{ "type": "bravo", "cid": "…", "key": "k2", "on": true }               // "Frame it" (Dec 27): one frame vote a player; set (R2; no `on` = toggle); frame (and reveal/scores for old clients)
{ "type": "finale_vote", "cid": "…", "cartoonId": 878, "caption": "…" }
{ "type": "move_on", "cid": "…" }                                      // host, when dealerAway
{ "type": "remove", "cid": "…", "pid": "p_ef56" }                      // host (lobby) 
{ "type": "play_again", "cid": "…" }                                   // host, from ending
{ "type": "leave", "cid": "…" }
{ "type": "restore", "cid": "…", "data": "<sealed>" }
{ "type": "ping" }
```
Server → phone, added: `{ "type": "gallery", "entries": [...] }` after `seat` (see Decisions).

`next.from` must match the current phase/step or it is ignored (and acked), so a double tap never
advances twice. The server replies `state` to everyone after any change, and `ack` to the sender.

## Keys

- Seat key: `localStorage['cc.seat.' + code]` = `{ pid, key }` issued by the server on the first hello
  in a room; sent back as `seat` to reclaim the seat.
- `localStorage['cc.name']`, `cc.seen` (array of ids, capped 2000), `cc.career` (`{rating, games,
  seenLines}`), `cc.gallery` (array of framed entries), `cc.seal.<code>` (the sealed copy + boot).

## Decisions

### Two honors (Dec 27, owner's ruling)

The engine/server implements exactly these; the client builds to them. Additive to the View.

- **Beat the real one — automatic.** A fake **beat the real one** when it drew chips from strictly more distinct players
  than the real caption did, **and from at least two of them**: `placersOn(fake) >= 2 && placersOn(fake) > placersOn(real)`, both by original placer (`placedBy`, so the dealer's stolen
  chip counts for the player who placed it, never for the dealer), counted over every chip of the round (blind and late).
  Ties do not count. The real caption's finders include the dealer's own chip, exactly as `foundBy` does. Decided once, at
  the moment the fake is revealed (the bets are final by then), never revised.
  View: `captions[].beatReal: true|false` (true from that fake's reveal step onward; always false on the real caption and
  before the reveal), `players[].beatReal` (count this game, reset at Start / Play again), `ending.standings[].beatReal`
  (the same count). The client marks it at the reveal step and on the Scores "This round" list with the small-caps line
  BEAT THE REAL ONE (ink, never accent), and the verdicts row shows "· beat the real one once|twice|3 times" when > 0.
  Rating: `ending.verdicts[].delta` includes a bonus of `+4` per beat-real, at most 3 counted per game (`rating.js`
  `BEAT_REAL_BONUS` / `BEAT_REAL_CAP`; `settle(…, bonus)` takes `{ pid: count }`); clamped to 100..3500 like the rest.
- **Framed** stays as built: a majority of the other active players (R1), now gathered in the **Frame moment** (below). The two
  honors are independent: a fake can carry both, either, or neither.
- **The Frame moment (owner, from play: "not sure anyone really understands the Bravo").** The control is "Frame it";
  "Bravo!" is gone from every screen and text. A new phase **`frame`** sits between the real caption's reveal step and
  `scores`: the dealer's last `next { from: "reveal:<step>" }` opens it on every phone (the dealer's too; nobody's button
  moves it on). `clockEnd = phaseAt + FRAME_MS` (20 000 ms) and the view carries
  `frame: { done: [pid…], myVote: key | null }` (seat order; `myVote` is this phone's current frame vote). It ends — to
  `scores` — when every active player who has a fake to vote on (not only their own) has tapped or passed, when the clock
  ends, or, for a phone that is off, after `AWAY_WAIT_MS` (12 s) like the betting phases; it is skipped entirely when nobody
  can vote. **One vote a player:** `bravo { key, on: true }` is the frame vote ("Frame it" on the wire is still `bravo`; no
  rename), and a new tap on another fake moves it (the old caption's `bravos` drops it); `on: false` withdraws it;
  `{ "type": "frame_none" }` withdraws it and marks the phone done (refused outside `frame` with "Nothing to frame now.",
  from a seat sitting out with "You are in from the next round."). A tap in `frame` marks the phone done too. The majority
  rule and `checkFramed` are unchanged, so a fake is framed **on the spot**, mid-moment, and the `message` is still
  "Framed. It hangs in the Gallery." (the client's full-width line; the writer's phone reads "Your caption is framed."). A
  Bravo given on a reveal step by an old client still counts and still shows as that phone's `myVote`; `bravo` stays
  accepted in `reveal` and `scores` for old clients, but the client offers no control there any more. `players[].placed`,
  `myBet`, `betsMs` are not used by `frame`. `IN_ROUND` / `CAPTIONS_SHOWN` include `frame`; `nextDealerId`, `lastRound`,
  `skipNeeded` behave as in `scores`. `DEALER_PHASES` does not include it (no `dealerAway` / `moverId` there: the clock is
  the fallback). The sealed copy carries `frameDone`.
- **Deck upgrades (server only, never in the game).** When a caption is BOTH framed and beat the real one, the server appends
  `{ cartoonId, caption, author, at, table, fooled }` (`fooled` = distinct players, as `captions[].fooled`) to
  `DATA_DIR/upgrades.json` (`store.js` `addUpgrade`; memory only when `DATA_DIR` is unset; deduped by cartoonId + normalized
  caption, capped at 5000). `GET /upgrades?k=<STATS_KEY>` answers the list as JSON (oldest first); without the key, or with a
  wrong one, the route does not exist (404), like `/stats`. `framedTonight[]` entries carry `beatReal` and `fooled` so the
  server's `syncFramed` can tell. Nothing about upgrades is ever sent to a phone.

### Panel round 2 (Dec 27)

The engine/server implements exactly these; the client builds to them. Everything is additive to the View unless said.

- **C1 — no consolation.** `scoreRound` no longer pays `returned`: a chip stolen off a fake pays its original placer nothing
  (the writer's `+2 writer` for that chip stays; a stolen chip on the real caption still pays the dealer `blind` / `blind_fd` /
  `late` as built). `why` is now ∈ `blind` · `blind_fd` · `late` · `writer` · `revenge`; `returned` is never sent. No server
  line changes. rules.html "The steal" and the Scoring table drop the consolation; the stakes wording is "Real: the points are
  yours. Fake: nothing."
- **C7 — the dealer's eye.** Phone → server `{ "type": "steal_eye", "cid", "chipId": "ch_7" | null }`, dealer only, in `steal`
  only (elsewhere: `error "No chip to take now."`; a non-dealer: `"The dealer takes the chip."`; a chip that cannot be taken —
  unknown, or the dealer's own — `"Not a chip you can take."`). `null` clears it. Idempotent: the same chip twice is acked and
  changes nothing. View, every phone: `eye: { "chipId", "fromId", "captionKey" } | null` — set only while `phase === "steal"`;
  it is cleared by `steal` (the commit), by `move_on`, and by the deal. Nothing is committed by `steal_eye`.
- **C8 — steal history.** View `steals: [{ "round", "dealerId", "fromId" }]` for the game so far (seat pids, oldest first, one
  entry per round that had a steal — including an app-chosen steal after `move_on`), reset at Start and Play again. The current
  round's steal is the last entry from `stolen` onward. The client picks "Again." / "Payback." from it; the engine's line stays
  "Nick takes Sam’s chip.".
- **C11 — who found it, who took it.** Every `captions[]` row carries `foundBy: [pid]` and `takenFrom: [{ "chipId", "fromId",
  "byId" }]`, both `[]` until that caption's reveal step. On the real caption from its reveal: `foundBy` = the distinct players
  whose chips (blind or late, stolen or not) sit on it, **by original placer** (`placedBy`), in seat order — the dealer's own
  chip counts, so "Nobody found it. Nick takes four." is keyed to `points[].why === "revenge"`, not to `foundBy` being empty;
  `takenFrom` = the stolen chips on it (`fromId` = the placer, `byId` = the dealer who took it). On fakes both stay `[]`.
- **C19 — your own chip on a fake.** `captions[].youFellForIt: true|false`, per phone: true on a revealed fake when a chip
  **placed by** this phone sits on it (stolen or not; a stolen chip was still your bet). `false` before the reveal, on the
  real caption, and on every other phone. Count and lateness come from `chips[]` (`placedBy === you`, `blind`).
- **C32 — fooled counts people.** `captions[].fooled` = the number of **distinct other players** whose chips (by `placedBy`)
  sit on that revealed fake (was: chips). `captions[].fooledChips` carries the chip count beside it. `ending.standings[].best`
  is the player's fake that fooled the most **people** this game (ties: more chips, then the later round): `best.fooled` =
  people, `best.chips` = chips. `players[].fooled` and `ending.standings[].fooled` stay the chip tally (the tie-break, so no
  scoring changes); `players[].fooledPeople` and `ending.standings[].fooledPeople` sit beside them: the sum over the player's
  revealed fakes of the distinct other players each fooled (a person fooled in two rounds counts twice; the verdicts tally
  "9 fooled" shows this one). Unrevealed and real captions: `fooled` 0, `fooledChips` 0.
- **C22 — first game.** View `firstGame: true|false`, per phone: true when this phone's `hello` carried no `career` or
  `career.games === 0` **and** no game has finished in this room with that phone seated (so after Play again it is `false`
  even before the phone re-sends its career; a reconnect's `career` updates it). `false` for a phone that is not seated here.
- **C3 — the stolen hold.** Unchanged: `next { from: "stolen" }` is refused with "Not yet." only inside `HOLD_STOLEN_MS`
  (2 500 ms) after `phaseAt`; after that it is accepted whenever it comes — `stolen` has no timer and nothing else ends it
  (the dealer going away → `move_on` as built). The client may hold the Flip until the dealer taps, for as long as it likes.
- **C29** — nothing new: `ending.standings[].best` (B32(b), with C32's `fooled` = people, `chips` beside it).

### Panel build (Dec 26)

The engine/server implements exactly these; the client builds to them. Everything is additive to the View unless said.

- **B1 — the flip is silent.** `flipIt` emits no `message` line ("The Closed Caption was the real one." is no longer a server
  line). Instead every `captions[]` row carries `wasFaceDown: true|false`: true from the reveal step that shows the real
  caption onward, only when the real caption was the face-down slot (`faceDown && real && revealed`); false everywhere else
  (fakes, unrevealed, face-up real). The client says the sentence on that reveal step ("The real caption. The Closed Caption.").
- **B2 — one tap after the steal.** The dealer's `next { from: "stolen" }` performs the flip itself: phase goes `stolen` →
  `flip` with `flipped: true` (the 2.4 s turn-over beat, `phaseAt` = the tap) → `late` / `reveal`, exactly as the old
  `flip` tap did. The unflipped `flip` phase (`flipped: false`, waiting on `next { from: "flip" }`) now exists only on the
  no-steal path. The engine refuses a `next { from: "stolen" }` earlier than `HOLD_STOLEN_MS` (2 500 ms) after `phaseAt` with
  `error "Not yet."` (the client keeps its own 2.5 s hold, so the table never sees it). `move_on` from `stolen` flips too.
- **B3 — reveal order.** `revealOrder` = the fakes by chips on them ascending (ties keep list order, which is the round's
  shuffle), so the most-fooled fake is directly before the real caption, which is last. `step` is still the index into
  `captions[]` of the caption being shown; the client must not assume the reveal walks the list in order.
- **B7 — the blind-bet clock grows with the list.** `clockEnd` in `bets` = `phaseAt + betsMs`, where
  `betsMs = min(50 000, 30 000 + 5 000 × max(0, captions.length − 5))` (5 captions or fewer: 30 s; 6: 35 s; 9+: 50 s).
  `captions.length` counts the Closed Caption. `+20 s` (`more_time`) and end-early-when-all-placed are unchanged; the late
  clock stays 20 s. The view also carries `betsMs` (ms, the clock's full length this round; `null` outside `bets`) so a
  tray can draw the bar.
- **B14 — default length at six or more.** While the table is in the lobby, whenever the seated count becomes six or more and
  the host has not chosen a length in this lobby, `settings.length` becomes `"once"` (and goes back to `"twice"` if the
  count drops under six before Start, still untouched). A host's `settings { length }` marks the length as chosen
  (`settings.lengthChosen: true` in the view) and the default never overrides it again; `play_again` keeps the choice.
  The view carries `estimateMin` (integer minutes, lobby only, `null` elsewhere) computed server-side with the ballot's
  formula: `rounds × (timer + 1.5 + players/3)` minutes, where `rounds` = laps × max(3, seated) (`to20`: 6, as the client
  used), `timer` = the writing clock in minutes (no timer counts as 2), `players` = max(3, seated) (20 s per player), rounded
  to the nearest 5 and at least 5. The client shows "About {estimateMin} minutes." and drops its own formula.
- **B16 — the lobby remembers the last game.** After `play_again` the view carries `lastGame` (lobby only; `null` in a first
  lobby and from Start onward): `{ "winnerNames": ["Nick"], "nightWinner": { "author": "Dana", "caption": "…", "cartoonId": 878, "image": "card_878.jpg", "table": ["Nick","Sam"], "at": <ms> } | null }`.
  `winnerNames` are display names (several when the win was shared); `nightWinner` is the Caption of the Night (the first of
  `nightWinners`; `null` when there was none).
- **B31 — one framed caption is the Caption of the Night.** With exactly one framed caption tonight, `ending.nightWinners`
  is `[that entry]` and `ending.nightWinner` is it from the moment the ending begins; `voteOpen` is false throughout and
  `finale_vote` is refused ("Only one to choose from."). Step 2 still shows the framed step (`framed[0].votes` is 0); the
  final step shows the card under "Caption of the Night". With zero framed, `nightWinners` is `[]` and the final step stays
  "Nick took it.". The Gallery store marks the entry "Caption of the Night" as after a vote.
- **B12(b) — the invite lands as "Nick's table".** `GET /g/:code` serves `index.html` with per-request Open Graph tags
  replacing the page's own: `og:title` = "Nick’s table · Closed Caption" (the host's display name; the room exists) or
  "Closed Caption · Room TLTT" (no such room); `og:description` = "Room TLTT. Everyone sees the same cartoon; everyone writes
  a fake caption. Three to eight phones."; `og:url` = the absolute page URL; `og:image` = absolute
  `https://<request host>/og-image.png`; `twitter:card` = `summary_large_image`. The protocol/host come from the request
  (`X-Forwarded-Proto`, then `X-Forwarded-Host` else `Host`), so the preview works on any deployment. `twitter:title`,
  `twitter:description` and `twitter:image`, when the page carries them, are rewritten to mirror the og:* values. The served page also gets
  `<script>window.CC_ROOM={"code":"TLTT","host":"Nick"};</script>` before the first `<script>` tag (`null` when the room does
  not exist). When `index.html` contains the literal `__CC_ROOM__` (it does, in its own `<script>`), every occurrence is
  replaced by that JSON instead and no tag is injected. `/` and
  `/index.html` serve `window.CC_ROOM = null` and get the same absolute `og:image`, `og:url` and `twitter:card` with the
  page's own title and description (Defect D5). `CC_ROOM.host` is the host's display name at the moment the page was served;
  the `hello` → `state` that follows is the truth.
- **B29 — the table on the credit.** Framed entries carry `table: ["Nick","Sam","Lee"]` (display names of the other seated
  players at framing time, seat order, the writer left out) and `at` (ms). It is on `ending.framed[]`, on
  `ending.nightWinners[]` / `nightWinner`, on `lastGame.nightWinner`, and the server's Gallery store persists it: the
  `gallery` message's entries now carry `table` (may be `[]` for older entries) and `at`. The client renders "Dana · December
  26 · with Nick, Sam and Lee"; an entry with an empty `table` keeps the month form.
- **B9(a) — fooled per caption.** `captions[].fooled` = the number of chips on that caption (every chip on a fake is another
  player's: nobody bets on their own; a stolen chip still counts once), from the caption's reveal onward; `0` before the
  reveal and always `0` on the real caption. The Scores "This round" list sorts by it.
- **D12 — provisional verdicts.** `ending.verdicts[].provisional: true|false` (a player's first three games; the rating moved
  twice as fast and the line came from the provisional pool).
- **B32(b) — the winner's best fake.** `ending.standings[].best` = `{ "caption", "fooled", "cartoonId", "round" } | null`: that
  player's fake that fooled the most chips this game (`fooled` = chips on it; a tie goes to the later round; `null` when none
  of their fakes drew a chip — a fake with 0 chips is recorded only if they never did better, so `best.fooled` can be 0 when
  they wrote and nobody bit; the client shows the line only when `fooled > 0`). The standings step shows the winner's under
  "Lee wins." with the credit "fooled four".
- **Server lines removed:** "The Closed Caption was the real one." (B1). No other line changes.

Added after review round 4 (Dec 26 2026):
- **Host away in the ending (REVIEW4_ENG S1).** In `ending` steps 0–2 the host's Next is the button the table waits on, so
  `dealerAway` / `moverId` cover the host there exactly as they cover the dealer in read/steal/stolen/flip/reveal/scores: once
  the host's socket has been closed `DEALER_AWAY_MS` (120 s), `dealerAway` is true, `moverId` is the first seated connected
  non-host phone, the message is "Nick’s phone has gone quiet.", and that phone's `move_on` takes the host's step ("The table
  moved on without Nick."). At step 2 `move_on` is refused while the vote is open, like Next; the vote still closes on its own
  45 s clock (an off host is not a voter). Step 3 waits on nobody (`dealerAway` false). The host reconnecting ends it.

Added after review round 2 (Dec 25 2026, qa/RULINGS_R2.md; the engine/server implements exactly these):
- **Test hook (C13 / REVIEW2_ENG 1).** With the env `TEST_HOOKS=1` the server exposes `GET /__test/mute?pid=<pid>&ms=<ms>`:
  the server's JSON sends to that seated phone's *current* socket (`state`, `seal`, `ack`, `pong`, the JSON `ping`) are dropped
  for `ms` (capped at 600 000); protocol-level WebSocket pings still flow, so the socket reads OPEN and silent, exactly the
  dead-NAT case. Answers `{ "muted": true, "pid", "ms" }` or 404 when no socket holds that pid. The mute is on the socket, so a
  phone that drops it and reconnects is served at once. Without `TEST_HOOKS=1` the route does not exist (404). Never set it
  in production; the e2e sets it when it starts the server. The server logs `TEST_HOOKS=1: /__test/mute is enabled` at boot.
- **`players[].voted` (S3).** While the Caption of the Night vote is open (`ending.voteOpen`), every player row carries
  `voted: true|false` (whether that phone has voted; never for what — `framed[].votes` stay `0`). Everywhere else `voted` is
  `null`. The client names who is left: "Waiting for Sam and Dana to vote."
- **Seats (S8).** A seat that is `gone` (left mid-game, or off 15 min) stays in `players[]` only until the next deal; the
  round boundary drops it (its chips were cleared by the deal, its score was never in the standings, framed captions carry
  the author as text). A phone returning with that seat's key is treated as a new seat (lowest score, sits out the round).
  Between boundaries `players[]` is capped at 16 rows (8 seated + 8 departed); past it `hello` answers "That table is full.".
- **Seat key timing (REVIEW2_ENG 15).** `seat` is sent only after the engine accepted the connect; a refused reclaim ("That
  table is full.") gets an `error`, the server forgets that key, and the socket is closed 4003. The next hello with the stale key
  is a plain join by name (refused in words if the table is still full; no reconnect loop).
- **Sealed copy (S2).** The copy leaves out `players[].seen` and `players[].career.seenLines` (both come back in the next
  `hello` and are merged by `connect`) and carries the last 200 cids. A copy that would exceed 31 KB is not sent (logged).
- **Restore (REVIEW2_ENG 17).** `restore` for a code now held by a *different* game (a fresh room on the same code, or
  another night's copy) answers `error "That copy can’t be used."` instead of acking into a stranger's room.
- **Client address (S1).** The per-address key is `True-Client-IP`, else `CF-Connecting-IP`, else the FIRST `X-Forwarded-For`
  entry, else the socket; the server logs the header it used for the first 20 connections after boot.
- **Living assets (S9).** `cartoon.living.bg` / `.m` are content-hashed file names (`card_143_bg.5ce919d1.jpg`,
  `card_143_m.0fe9ee6a.png`) read from `public/living/index.json`; a regenerated layer is a new name. `/living` and `/images`
  are immutable for a year, so no file under them ever changes in place (a redrawn cartoon is a new `image` name).
- **Joiners (REVIEW2_ENG 14).** Text hygiene keeps a zero-width joiner that sits between two pictographs (👨‍👩‍👧 and 🏳️‍🌈
  stay whole); every other format character is still stripped. Length is counted in code points as before.

Made by the engine/server build (Dec 24 2026) where the shapes above left something open. The client builds to these too.

- **Seat message.** On every successful `hello` (new seat or reclaim) the server sends, before the first `state`,
  `{ "type": "seat", "code": "WXYZ", "pid": "p_ab12", "key": "<random>", "seat": { "pid": "p_ab12", "key": "<random>" } }`.
  Store `seat` (or `{pid,key}`) as `cc.seat.<code>`. In `hello`, `seat` may be the bare key string or the stored object; the
  server finds the seat by key. A wrong or unknown key is simply a new seat (the name gets a " 2" if taken).
- **Welcome / boot.** On connection the server sends `{ "type": "welcome", "boot": "<boot id>" }`. A different `boot` than
  the one stored with `cc.seal.<code>` means the server restarted.
- **Unknown room.** `hello` for a room the server does not know answers `{ "type": "error", "message": "That room doesn’t
  exist.", "reason": "no_room", "cid": … }`. The phone then sends `restore { data }` (its latest `seal.data`); the server
  answers `ack { cid, restored: "WXYZ" }` (or an `error` if the copy is unusable), and the phone sends `hello` again with
  its seat. First copy in wins; a newer copy replaces a restored room only while nobody has acted on it. Copies older
  than 6 h are refused. The sealed copy is AES-256-GCM (authenticated, and unreadable on the phone: it holds the real caption
  and every bet), keyed from `RESTORE_KEY`.
- **Pings.** The phone's `{type:'ping'}` gets `{type:'pong'}`. The server also sends `{type:'ping'}` every 25 s (ignore it or
  use it as a liveness signal) and drops a socket that misses a protocol-level pong.
- **cid dedupe** is per seat (pid + cid), last 500 per room (the last 200 travel in the sealed copy, S2). A repeated cid gets an `ack` and
  nothing else. A `caption` answered with `caption_check` is not recorded: the re-send (with `fix` or `keep`) may reuse the cid.
- **`message`** is `null` or `{ "text": "The table skipped that one.", "at": <ms> }`. Lines used: "The table skipped that one.",
  "Nobody wrote. Another cartoon.", "Nick takes Sam’s chip.", "Framed. It hangs in the Gallery.", "Sam is hosting now."
- **Extra view fields** (additive): `players[].gone` (left or away 15 min; not seated, kept for names and standings),
  `players[].sittingOut` (joined mid-round; in from the next round), `moverId` (whose phone shows "Move on without <dealer>":
  the host's, or when the host *is* the away dealer or is off, the first seated phone that is on), `ending.verdicts[].extra`
  (an optional second line: new title / upset / favorite lost), `ending.verdicts[].lineKeys` (append to `cc.career.seenLines`).
- **`step` in `reveal`** is the index into `captions[]` of the caption being shown (`revealed:true` on it and the earlier
  ones). Reveal order: the fakes by chips ascending (panel build B3; was list order), the real one last. `next.from` is `"reveal:<step>"`.
- **`captions[].points[].why`** ∈ `blind` (+2), `blind_fd` (+5), `late` (+1), `writer` (+2 per chip), `revenge` (+4)
  (renamed after review round 1; see below; `returned` (+1) was cut in panel round 2, C1). Points are filled at the caption's reveal step; totals in
  `players[].score` update at the same moment.
- **Late joiners** join at the lowest current score and sit out the round in progress (no caption, no bets, no skip vote);
  they deal when the deal reaches their seat. Mid-game `leave` = gone for good (seat key dropped, score kept).
- **Writing edge cases.** A caption equal (ignoring case/punctuation) to another player's is refused ("Someone already wrote
  that one. Try another."); one equal to the real caption is merged (R3, below). If the clock ends with no caption at all, another
  cartoon is dealt for the same round.
  A skip deals a new cartoon and restarts the writing clock. A phone that is off is waited on 12 s, never a whole clock.
- **Bravo** is refused on your own caption; after review round 1 it is open on the reveal and scores screens only (R1, below).
- **The deal** passes left in seat order, skipping seats that are gone or whose phone has been off 2+ minutes. The host deals
  first (also after Play again). "Once/Twice around" = that many laps of the seat order.
- **Ending.** Step 2 is skipped when nothing was framed. Caption of the Night: most votes; a tie goes to the one framed first;
  no votes → `nightWinner: null`. Only the host taps through; `play_again` keeps settings and seats (gone players dropped).
- **Names** are trimmed to 20 code points (format and control characters stripped, whitespace collapsed) on the server, and
  kept as text: the phone renders names and captions with text nodes, never HTML. Removing a player (`remove`) works in the lobby
  only; the removed phone gets `kicked`.

Added by the integration pass (Dec 24 2026, e2e):
- **The invite link is `/g/<CODE>`.** The server serves `index.html` there; the phone reads the code from the path (or `?code=`)
  and opens Join with the code filled. `index.html` uses absolute asset paths so it works from `/g/…`.
- **Automatic return.** A fresh load with no code in the address, on a phone that holds `cc.room` and its seat key, says hello
  with that seat (a short "Back to room WXYZ." beat on the home screen with a small Leave). A code in the address wins: a seat
  for that code returns to it, otherwise Join opens with the code filled.
- **cids** are `c_<6 random>_<n>`: unique per page load, so a reopened tab never repeats a cid the server already saw.
- **View** carries `gameNo` (additive): the phone applies an ending's verdicts once per `code|gameNo|verdicts`.
- **Rate limits** (server, per address, in memory): 20 rooms per hour, 60 wrong-code hellos per 10 minutes. Over the limit the
  `hello` answers an `error` ("That’s a lot of rooms from one place. Try again in an hour." / "Too many wrong codes. Take a
  breath and try again in a few minutes.", `reason: "limited"`).
- **Env for tests only:** `DEALER_AWAY_MS` (default 120000) and `FORCE_CARD_IDS=143,113` (the first deals of a game, in order,
  when the deck setting allows them).
- **Framed captions** carry the writer's first name only (`framedTonight[].author`, the server's Gallery store, the ending).

Added after review round 1 (Dec 24 2026, rulings R1–R15 and E1; the engine/server implements exactly these):
- **Set, not toggle (R2).** `bravo { key, on: true|false }` and `skip { on: true|false }` set the value. If `on` is absent the
  server toggles (kept for a day for old clients; send `on`).
- **Bravo window (R1).** `bravo` is accepted in `reveal` and `scores` only, and only for a caption that is `revealed` and not the
  real one; elsewhere it is refused ("Nothing to applaud yet."). `captions[].bravos` / `bravoMine` are real counts from the reveal
  onward and `0` / `false` before it. Framing = a majority of the *other active* players (seated and not sitting out this round),
  on either screen; the framed line is the `message`.
- **Merged caption (R3).** A player's caption that matches the real one (`store.norm`, NFKD, diacritics and punctuation dropped)
  is accepted and merged: the list shows it once; `captions[].mine` is true for that player (so they cannot bet on it); from the
  real caption's reveal step `captions[].alsoBy` = that player's pid (else `null`); chips on it pay as on the real caption and the
  player also gets `writer` points (+2 per other player's chip). A caption matching another *player's* is refused with
  "Someone already wrote that one. Try another." (no other hint).
- **Chips.** `captions[].chips[]` = `{ id, ownerId, placedBy, blind, stolen, fromId }`: `placedBy` is who placed it, `ownerId`
  who owns it now (the dealer after a steal; `fromId` = `placedBy` then).
- **Points (R4).** `captions[].points[].why` ∈ `blind` (+2) · `blind_fd` (+5, face-down real) · `late` (+1) · `writer` (+2 per
  chip) · ~~`returned` (+1, the original placer of a chip stolen off a fake)~~ (cut, panel round 2 C1) · `revenge` (+4). Revenge fires only when no chip
  *placed by* another player ends the round on the real caption (a stolen chip still counts for its placer in this test).
- **Caption length (R6).** 100 characters, counted in code points on the text as typed (after invisible characters are stripped);
  what polish adds never counts.
- **Who deals next (R10).** Every view carries `nextDealerId` (the seat the deal passes to after this round; `null` when the game
  ends after it or in the lobby/ending) and `lastRound: true` when the round in progress is the game's last (laps used up, or
  First to 20 reached by the scores so far).
- **Writing clock (R14).** A phone that is off is waited on 25 s during `write` (12 s in the betting phases). When the writing
  clock ends with nobody on, the clock pauses (`timerEnd: null`, `timerPaused: true` in the view) instead of a redeal; the first
  phone back gets a fresh writing clock.
- **Names (R15).** `players[].name` is the name as typed (cleaned, 20 code points; duplicates allowed). `players[].displayName` is
  what every screen shows: unique at the table. Two players sharing a first name become "Sam B." (a second word was given; its
  initial) or "Sam", "Sam 2", "Sam 3" (no second word); still-colliding ones get a number. The server's own lines and
  `framed[].author` use `displayName`. Always render `displayName`.
- **Caption of the Night (R7).** In `ending` step 2 with two or more framed captions, `ending.voteOpen` is true until everyone who can
  vote (seated, connected, not the only author) has voted or 45 s have passed (`ending.voteEnds` ms). While it is open
  `ending.framed[].votes` is `0` for every entry (`myVote` is live) and the host's `next { from: "ending:2" }` is refused
  ("The vote is still open."). Once closed the counts are real, `finale_vote` is refused, and Next works. `ending.nightWinners` is
  an array (ties: all of them; empty when nobody voted or only one was framed); `ending.nightWinner` stays as the first of them.
  "Shared." when `nightWinners.length > 1`.
- **Finish (R8).** `ending.standings[].finish` and `players[].finish` (1-based standing, ties share a place: 1, 1, 3) in the ending.
  The verdict line comes from the `won` pool for finish 1, the `last` pool for the lowest score at a table of 4+, the band
  otherwise; `provisional` still overrides for a player's first three games.
- **Gallery merge (E2).** Right after `seat` and before the first `state`, the server sends `{ "type": "gallery", "entries":
  [{ "cartoonId", "image", "caption", "author", "month" }] }` (newest first, at most 300) — every framed caption the server's
  store holds. Merge into `cc.gallery` (dedupe by cartoonId + normalized caption).
- **`message` lines (R13)**, COPY.md wording: "The table skipped that one." · "One more to skip." · "Dana has joined, level with
  last place." · "Sam’s phone has gone quiet." (the moment `dealerAway` turns true) · "The table moved on without Sam." ·
  "Nobody found it. Nick takes four." (the real caption's reveal step) · ~~"The Closed Caption was the real one." (the flip)~~ (removed, panel build B1) ·
  "Nothing to take. The deal moves on." · "No captions this round. New cartoon." · "Sam has left the table." · "You’ve seen most
  of the deck. Some cartoons may return." (once a game, the first deal of a cartoon every phone here has seen) · "Nick takes Sam’s
  chip." · "Framed. It hangs in the Gallery." · "Sam is hosting now.". One slot: a newer line replaces an older one.
- **Cache-busting.** `GET /build.json` → `{ "build": "<RENDER_GIT_COMMIT or boot ms>" }`. `index.html` is served with
  every literal `__CC_BUILD__` (or `__BUILD__`) replaced by the build token, and `window.CC_BUILD = "<build>"` injected (a
  `<script>` before the first `<script>` tag) unless the page sets `window.CC_BUILD` itself, so `href="/style.css?v=__CC_BUILD__"`,
  an import map and `import('./net.js?v=' + window.CC_BUILD)` all work. Headers: `.html/.js/.css` →
  `Cache-Control: no-cache` (ETag revalidation); `/fonts`, `/images`, `/living`, `/icons` → `public, max-age=31536000, immutable`
  (never changed in place: living layers carry a content hash in the name, a redrawn cartoon is a new file; fonts/icons
  get `?v=` if they ever change).
- **`GET /ping`** → 204 (the phone may call it on `visibilitychange`; it also keeps a free instance awake).
- **Limits.** Per socket: 10 messages/s (burst 20); over it the socket is closed with code 4008. A socket that has not said
  `hello` within 10 s is closed (4001). At most 20 sockets per address. A refused action's cid is remembered too: a replay is
  acked and nothing else.
- **Text hygiene.** Names and captions: NFC, every format character (bidi controls, zero-width, tags, joiners) stripped —
  except a joiner between two pictographs (round 2) — runs of combining marks capped at 2, length counted in code points
  (names 20, captions 100).
