# Protocol — the exact shapes (both sides build to this; change it only here, in writing)

## Server → phone

```jsonc
{ "type": "state", "you": "p_ab12", "now": 1766600000000, "game": <View> }
{ "type": "ack", "cid": "c_17" }
{ "type": "error", "message": "That room doesn't exist.", "cid": "c_3", "reason": "no_room" }   // cid when it answers one; reason: no_room | limited | bad_copy | other_game
{ "type": "welcome", "boot": "<server boot id>", "build": "<build id>" }                          // first on every connection
{ "type": "seal", "code": "WXYZ", "boot": "<server boot id>", "data": "<opaque string>" }
{ "type": "kicked" }
{ "type": "caption_check", "cid": "c_9", "typos": [{ "from": "teh", "to": "the" }] } // phone shows "Fix the spelling?" then re-sends caption with fix:true or keep:true
```

### View (what a phone sees; never contains another phone's secrets)

```jsonc
{
  "code": "WXYZ",
  "phase": "lobby|write|read|bets|drop|steal|stolen|flip|late|closed|real|votes|scores|ending",   // closed, real, votes: Dec 29
  "step": 0,                      // ending: 0..3; else 0
  "phaseAt": 1766600000000,       // ms when the phase began (for the beats)
  "round": 3, "lap": 1, "laps": 2,
  "settings": { "timer": 120, "length": "twice|once|to20", "deck": "family|standard|everything" },
  "hostId": "p_ab12", "dealerId": "p_cd34",
  "players": [                    // seat order
    { "id": "p_ab12", "name": "Nick", "color": 0, "score": 14, "connected": true, "away": false,
      "wrote": true, "placed": true, "chipsLeft": 0, "skip": false, "fooled": 3, "fooledPeople": 2, "beat": 1,   // beat: fakes of theirs that beat the real caption this game
      "voted": null }          // true|false while the vote is open; null otherwise (S3). chipsLeft of the others is 2 all through `bets`, and what they held before the last bets all through `late`; their last chips travel from `closed` on
  ],
  "cartoon": { "id": 878, "image": "card_878.jpg", "video": null, "living": { "bg": "card_878_bg.5ce919d1.jpg", "m": "card_878_m.0fe9ee6a.png", "cx": 0.42, "cy": 0.37 } | null, "title": null },   // the title only at real, votes, scores: it can hint at the real caption
  "timerEnd": 1766600120000 | null,   // writing clock; null when no timer
  "clockEnd":  1766600045000 | null,  // betting clocks (bets, late)
  "nextAt": 1766600005000 | null,     // stolen, the turned Closed Caption, the real caption: when the dealer's button opens (Dec 29)
  "moreTimeUsed": false,
  "skipVotes": 2, "skipNeeded": 3,
  "captions": [                   // from read onward; order fixed for the round
    { "key": "k1", "letter": "A", "text": "He said the proof would be short.", "mine": false,
      "faceDown": false,          // the Closed Caption slot has faceDown:true and text:null until flipped
      "authorId": null,           // "real" for the real one, from `real` onward; a fake's writer from `votes` onward
      "real": null,               // true/false once revealed
      "chips": [                  // visible from the drop onward
        { "id": "ch_7", "ownerId": "p_ef56", "placedBy": "p_ef56", "blind": true, "stolen": false, "fromId": null }
      ],
      "alsoBy": [],               // the real caption, once revealed: every player who wrote it word for word (R3)
      "beat": false,              // from `votes`: this fake got more votes than the real caption
      "revealed": false, "points": [{ "pid": "p_ef56", "pts": 2, "why": "blind" }],
      "votes": ["p_ef56"] }        // who voted for it: distinct players by original placer, seat order; [] until revealed
  ],
  "firstGame": false,                                                           // C22: this phone has no game behind it
  "missed": false,                     // `read` only: this player was in the round and the writing ended without a caption of theirs
  "myBet": { "placed": false, "chips": ["k1", "k1"], "picks": ["k1"] },   // chips: placed this phase; picks: on captions, not placed yet (this phone alone is told)
  "stolen": { "chipId": "ch_7", "fromId": "p_ef56", "captionKey": "k2" } | null,
  "flipped": false,
  "roundScores": { "p_ab12": 4 },      // scores phase
  "dealerAway": false,                 // true → host's phone shows "Move on without <dealer>"
  "ending": {                          // phase ending
    "winnerIds": ["p_ab12"], "standings": [{ "pid": "p_ab12", "score": 24, "fooled": 5, "fooledPeople": 4, "beat": 1, "best": { "caption": "…", "fooled": 3, "chips": 4, "cartoonId": 878, "round": 2 } | null }],
    "verdicts": [{ "pid": "p_ab12", "rating": 1312, "delta": 18, "title": "Candidate", "line": "Nick? Meh." }],
    "beatCount": 5,                    // how many fakes beat the real caption tonight
    "finalists": [{ "cartoonId": 878, "image": "card_878.jpg", "caption": "…", "authorId": "p_cd34", "author": "Sam", "myVote": false }],   // 0 to 3, best first; never counts
    "voteOpen": false, "voteEnds": null,
    "framed": null | { "cartoonId": 878, "image": "card_878.jpg", "caption": "…", "authorId": "p_cd34", "author": "Sam", "table": ["Nick", "Dana"], "at": 1766600000000,
                       "votes": 2, "cast": 4, "tied": false }   // the one winner, once decided
  } | null,
  "message": null | "The table skipped that one."   // one plain line, shown briefly, with a "at" ms
}
```

Rules of the view:
- Before the drop, `captions[].chips` is `[]` and `players[].placed` says who is in.
- Until a caption is `revealed` (the real one at `real`, the fakes at `votes`), its `authorId` and `real` are null, its
  `alsoBy`, `votes` and `points` empty and its `beat` false. The real text is never sent before the read, and then only as one of the captions in the
  list (which is the game).
- The face-down caption's `text` is null until `flipped`.
- `mine` lets the phone grey out its own caption; the server also refuses bets on it.
- `players[].score`, `fooled`, `fooledPeople` and `beat` move at `votes`, never before; `roundScores` is filled at `scores`.

## Phone → server (every message has `cid`)

```jsonc
{ "type": "hello", "cid": "c_1", "name": "Nick", "code": "WXYZ" | null, "create": true | false,
  "seat": "<seat key or null>", "seen": [878, 1007], "career": { "rating": 1300, "games": 4, "seenLines": ["a1b2c3"] },
  "join": "<this phone's random token>" }
{ "type": "settings", "cid": "…", "timer": 120 } | { "length": "once" } | { "deck": "family" }   // host
{ "type": "start", "cid": "…" }                                        // host, ≥3 players
{ "type": "caption", "cid": "…", "text": "…", "cartoonId": 878, "fix": true | "keep": true }
{ "type": "skip", "cid": "…", "on": true, "cartoonId": 878 }           // set my skip vote (R2; no `on` = toggle)
{ "type": "pick", "cid": "…", "chips": ["k1"], "at": "3:bets" }        // the chips on captions now (0 to 2 keys), after every change; counted if the time runs out
{ "type": "bet", "cid": "…", "chips": ["k1", "k3"], "at": "3:bets" }   // 1 or 2 keys; places & locks. at: `${round}:${phase}` it was meant for
{ "type": "more_time", "cid": "…" }
{ "type": "steal", "cid": "…", "chipId": "ch_7" }                     // dealer
{ "type": "next", "cid": "…", "from": "read" | "stolen" | "flip" | "flipped" | "closed" | "real" | "votes" | "scores" | "ending:1" }  // dealer (ending: host)
{ "type": "pass", "cid": "…", "at": "3:late" }                         // late chips: keep my chip
{ "type": "finale_vote", "cid": "…", "cartoonId": 878, "caption": "…" }
{ "type": "move_on", "cid": "…", "from": "read" }                      // host, when dealerAway; from: as in `next`
{ "type": "remove", "cid": "…", "pid": "p_ef56" }                      // host: anyone in the lobby; mid-game, someone `off` 
{ "type": "play_again", "cid": "…" }                                   // host, from ending
{ "type": "leave", "cid": "…" }
{ "type": "restore", "cid": "…", "data": "<sealed>" }
{ "type": "ping" }
```
**Picks (owner, Dec 29).** When `bets` or `late` closes, the picks of everyone who neither bet nor passed become their bet. A pick
for another step, or for a caption that cannot be bet, is dropped without an error. No other phone's view changes. A `bet` or
`pass` whose `at` is over never acts on the next step; it is refused only if none of that player's chips counted.

`next.from` must match the current phase/step or it is ignored (and acked), so a double tap never
advances twice. `move_on.from` and the `cartoonId` of `caption` and `skip` work the same way (the step, or the cartoon, on
screen at the tap; optional, sent by type or not at all): a tap for another step or cartoon is acked and does nothing. The server
replies `state` to everyone after any change (also when a refused tap found something due, like the vote's clock), and `ack` or
`error` to the sender.

## Keys

- Seat key: `localStorage['cc.seat.' + code]` = `{ pid, key }` issued by the server on the first hello
  in a room; sent back as `seat` to reclaim the seat.
- `localStorage['cc.name']`, `cc.seen` (array of ids, capped 2000), `cc.career` (`{rating, games,
  seenLines}`), `cc.gallery` (array of framed entries), `cc.seal.<code>` (the sealed copy + boot), `cc.phone` (the join token).

## Decisions

### One framed a night, and the sweep's rules (Dec 29, owner's second ruling)

This replaces framing in the round, Caption of the Night and its shared ties; the bullets below that described them are gone.

- **In the round, only a tag.** On entering `votes`, every fake with strictly more votes than the real caption gets
  `captions[].beat` (`players[].beat` and `standings[].beat` count them). No minimum, no limit per round; a tie is not a beat; the
  real caption never gets it. Nothing is framed in a round. Each goes to the upgrades store at once.
- **The finalists.** When the game ends, `ending.finalists` = the top three of the night's list by margin over the real caption,
  then votes, then chips, then the later round. Places left over go to the fakes with the most votes that did not beat it (owner,
  Dec 29: there is a vote every night). A fake nobody voted for never comes back. `ending.beatCount` = how many beat the real one.
- **Steps.** Two or three finalists: 0 → 1 → 2 (the vote) → 3. One: framed with no vote, 1 → 3. None: `framed` null, 1 → 3.
- **The vote (R7).** At step 2, `finale_vote` for one finalist that is not your own; it may be changed while the vote is open. It
  closes when everyone who can vote has (seated, with a finalist that is not their own, and on: a phone that just went off has
  12 s), or 45 s after it opened (`voteEnds`). While `voteOpen`, `framed` is null, `players[].voted` says who has voted (never for
  what), and the host's `next { from: "ending:2" }` is refused ("The vote is still open.").
- **Exactly one is framed.** `ending.framed` = the finalist with the most votes, with `votes`, `cast` (all votes) and `tied`. A tie
  goes to the higher-ranked of the tied, and no votes to the first. With one finalist `framed` shows from step 3 on.
- **The Gallery** is each phone's own (owner, Dec 29): it takes that one, when it is decided; the server keeps none and sends none. Play again before or during the vote settles it on the way to the lobby; the
  next lobby's `lastGame.nightWinner` is the framed caption or null (someone who sat down since gets its `author` alone).
- **Rating.** +4 for each fake that beat the real caption, at most 3 counted, framed or not (`rating.js` `FRAMED_BONUS` /
  `FRAMED_CAP`). Ratings, games played and lines seen carry through Play again on the server.
- **The deal** is counted per player: a lap ends when everyone seated has dealt in it, whichever seat the host has. A phone off 30 s
  or more (`DEALER_AWAY_MS`) is passed over while someone else still has a turn in the lap, then gets its turn. A late joiner starts level with the
  laps already finished.
- **Back during the writing.** Someone who was gone (15 minutes, or removed) and returns while captions are still being written is in
  that round; at any later step, in the next one. A new player who is the first at an empty table takes nothing from those who were
  there (`tableIsBack`), and a restored copy holds the time the server was down against nobody.
- **No frozen writing.** If nobody at the table is in the round during `write` (all away 15 minutes and back, or only late joiners
  left), a new cartoon is dealt in the same round with everyone in: "New cartoon. Everyone is in."
- **Skips.** Only players in the round count, for the votes and for the half that is needed; someone leaving can complete it.
- **`move_on`** waits out the same holds as `next` ("Not yet."), by `nextAt`.
- **The host** passes to the next phone that is on after 60 s off (`HOST_AWAY_MS`) in the lobby and on the ending's last screen,
  where nobody else has a button; anywhere else after 15 minutes.
- **Colors.** A seat that left gives its color back to the next one to sit down.
- **An older copy** (`restore`) is converted by `E.upgrade`: its list becomes `beatTonight`, an ended game gets its finalists, and
  votes stay with their caption.

### The connection (Dec 29, after the sweep)

- **Order on a connection.** `welcome` (server) → `restore` (only when `welcome.boot` differs from the `boot` kept with this
  phone's copy) → `hello` → `seat` → the outbox. The phone sends nothing else before its `seat` arrives, so a caption or a bet
  tapped during a restart waits for the table to be back.
- **Which copy wins.** The first copy in brings the room back. A copy of the same game (`createdAt`) sealed later replaces it
  while nobody has acted, and for 60 s after the first restore (`RESTORE_WINDOW_MS`) even if someone has, unless the table has
  already got further than that copy (game, round, deal, step). What players did since the restore is then put onto the newer
  copy: someone who joined or left stays joined or left; any other action is applied again only at the exact moment it was made
  at (same step, cartoon and list). Otherwise the copy already has that step played, and the copy stands. After 60 s a table
  that has been played on is never replaced.
- **Refused copies.** `error` with `reason: "bad_copy"` (the phone still says `hello`: another copy may have brought the room
  back) or `"other_game"` (the code is another table's now; the phone does not say hello).
- **The outbox belongs to a room.** An entry goes only to the room it was sent in and is dropped on leaving. `leave` is sent once
  and never queued. `caption_check` settles the first send.
- **Refused entry.** An `error` answering a `hello` (or close 4003) ends the connection: the phone drops the seat, the copy and
  `cc.room`, and shows Join with the reason.
- **One seat, one tab.** Close 4000 (the seat was taken by another tab) is not reconnected. The page shows "This game is open in
  another tab." and "Use this one".
- **An old page.** When `welcome.build` is not the page's `window.CC_BUILD` the page reloads itself, once per build and tab
  (`sessionStorage` `cc.reloaded`), taking the join under way, the outbox and the draft along (`cc.carry`).
- **The address.** `/g/CODE` while seated, `/` after leaving, removal or a lost seat. Leaving deletes `cc.seat.<code>`, so a
  reload does not go back.
- **Join token.** `hello.join` (16–64 characters, random per phone). A hello with no valid seat key but a token this room has
  seated gets that seat again: its `seat` was lost on the way. One token per seat; it goes with the seat key on leave or removal, and it
  travels in the sealed copy.
- **A caption waiting on the spelling question** is held by the server. If the writing ends first (the clock, or that phone off
  for 25 s), it is filed as sent, uncorrected. An answer replaces it; a new cartoon drops it.

### The reveal, rebuilt (Dec 29, owner's ruling after play)

Owner: "nobody knows what the closed caption one is, and then nobody knows what the real one is … There needs to be a pause
and some color change." This section replaced the caption-by-caption reveal, the two honors, Bravo!, the Frame moment, the
eyed chip and the steal history; the bullets below that described them are gone, so their numbers (B1, B3, B9(a), C7, C8, C11,
C19) are skipped.

The round from the steal on, every step the dealer's tap (or, with the dealer away, `move_on`); only `late` has a clock:

| phase | what the table sees | `next.from` | goes to |
|---|---|---|---|
| `stolen` | whose chip went | `stolen` (held 2.5 s) | `flip`, flipped |
| `flip`, `flipped:false` | only when there was no chip to steal | `flip` | `flip`, flipped |
| `flip`, `flipped:true` | full screen: the Closed Caption, red, then green with its text | `flipped` (held 5 s) | `late`; `closed` when nobody holds a chip |
| `late` | last bets | (clock, or everyone done) | `closed` |
| `closed` | the whole board, betting over | `closed` | `real` |
| `real` | full screen: the real caption, alone | `real` (held 6 s) | `votes` |
| `votes` | who wrote what, votes for each, which fakes beat the real one | `votes` | `scores` |
| `scores` | who won the round, points and totals | `scores` | the next deal, or the ending |

- **The Closed Caption leads the list.** `captions[0]` is always the face-down one (letter `null`); the rest follow in random
  order, lettered A, B, C….
- **Holds.** `next` before `nextAt` is refused with "Not yet."; `nextAt` is in the view (`null` when the step has no hold).
  `move_on` waits for it too.
- **The real one comes first.** At `real` only the real caption is `revealed` (`authorId`, `real`, `votes`, `points`,
  `alsoBy`); the fakes stay sealed until `votes`. Points are computed at `real` and paid into `players[].score` at `votes`.
- **A vote is a person.** `captions[].votes` = the distinct players who *placed* a chip on it (blind or late, one chip or two;
  a stolen chip is still its placer's vote; the dealer's own chip counts).
- **Restore.** A sealed copy caught in a phase that no longer exists comes back at `scores`. One caught at the turned Closed
  Caption or at `real` comes back there, its hold starting over.
- **Deck upgrades.** Every fake that beat the real caption is appended to `DATA_DIR/upgrades.json` (`GET /upgrades?k=<STATS_KEY>`), never shown
  in the game.

### Panel round 2 (Dec 27)

The engine/server implements exactly these; the client builds to them. Everything is additive to the View unless said.

- **C1 — no consolation.** `scoreRound` no longer pays `returned`: a chip stolen off a fake pays its original placer nothing
  (the writer's `+2 writer` for that chip stays; a stolen chip on the real caption still pays the dealer `blind` / `blind_fd` /
  `late` as built). `why` is now ∈ `blind` · `blind_fd` · `late` · `writer` · `revenge`; `returned` is never sent. No server
  line changes. rules.html "The steal" and the Scoring table drop the consolation; the stakes wording is "Real: the points are
  yours. Fake: nothing."
- **C32 — fooled counts people.** `ending.standings[].best` is the player's fake that fooled the most **people** this game
  (distinct players by `placedBy`; ties: more chips, then the later round): `best.fooled` = people, `best.chips` = chips.
  `players[].fooled` and `ending.standings[].fooled` stay the chip tally (the tie-break); `players[].fooledPeople` and
  `ending.standings[].fooledPeople` sit beside them: the people each of the player's fakes fooled, summed over the game (a
  person fooled in two rounds counts twice; the verdicts tally "9 fooled" shows this one). Per caption: `captions[].votes`.
- **C22 — first game.** View `firstGame: true|false`, per phone: true when this phone's `hello` carried no `career` or
  `career.games === 0` **and** no game has finished in this room with that phone seated (so after Play again it is `false`
  even before the phone re-sends its career; a reconnect's `career` updates it). `false` for a phone that is not seated here.
- **C3 — the stolen hold.** Unchanged: `next { from: "stolen" }` is refused with "Not yet." only inside `HOLD_STOLEN_MS`
  (2 500 ms) after `phaseAt`; after that it is accepted whenever it comes — `stolen` has no timer and nothing else ends it
  (the dealer going away → `move_on` as built). The client may hold the Flip until the dealer taps, for as long as it likes.
- **C29** — nothing new: `ending.standings[].best` (B32(b), with C32's `fooled` = people, `chips` beside it).

### Panel build (Dec 26)

The engine/server implements exactly these; the client builds to them. Everything is additive to the View unless said.

- **B2 — one tap after the steal.** The dealer's `next { from: "stolen" }` performs the flip itself: phase goes `stolen` →
  `flip` with `flipped: true` (`phaseAt` = the tap). The unflipped `flip` phase (`flipped: false`, waiting on
  `next { from: "flip" }`) exists only on the no-steal path. `move_on` from `stolen` flips too. The flip emits no `message`.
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
  formula: `rounds × (timer + 1.5 + players/3)` minutes, where `rounds` = laps × max(3, seated) (`to20`: 4), `timer` = the writing clock in minutes (no timer counts as 2), `players` = max(3, seated) (20 s per player), rounded
  to the nearest 5 and at least 5. The client shows "About {estimateMin} minutes." and drops its own formula.
- **B16 — the lobby remembers the last game.** After `play_again` the view carries `lastGame` (lobby only; `null` in a first
  lobby and from Start onward): `{ "winnerNames": ["Nick"], "nightWinner": { "author": "Dana", "caption": "…", "cartoonId": 878, "image": "card_878.jpg", "table": ["Nick","Sam"], "at": <ms> } | null }`.
  `winnerNames` are display names (several when the win was shared); `nightWinner` is the framed caption (`null` when there was none).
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
- **B29 — the table on the credit.** The framed entry carries `table: ["Nick","Sam","Lee"]` (display names of the other seated
  players in the round it beat the real caption in, seat order, the writer left out) and `at` (ms). It is on `ending.framed`, on
  `lastGame.nightWinner`. The client renders "Dana · December
  26 · with Nick, Sam and Lee"; an entry with an empty `table` keeps the month form.
- **D12 — provisional verdicts.** `ending.verdicts[].provisional: true|false` (a player's first three games; the rating moved
  twice as fast and the line came from the provisional pool).
- **B32(b) — the winner's best fake.** `ending.standings[].best` = `{ "caption", "fooled", "chips", "cartoonId", "round" } |
  null` (which fake: C32; `null` when they wrote none; `fooled` is 0 when they wrote and nobody bit, and the client shows the
  line only when `fooled > 0`). The standings step shows the winner's under "Lee wins." with the credit "fooled four".

Added after review round 4 (Dec 26 2026):
- **Host away in the ending (REVIEW4_ENG S1).** In `ending` steps 0–2 the host's Next is the button the table waits on, so
  `dealerAway` / `moverId` cover the host there exactly as they cover the dealer in read/steal/stolen/flip/closed/real/votes/scores: once
  the host's socket has been closed `DEALER_AWAY_MS` (120 s), `dealerAway` is true, `moverId` is the first seated connected
  non-host phone, the message is "Nick’s phone has gone quiet.", and that phone's `move_on` takes the host's step ("The table
  moved on without Nick."). At step 2 `move_on` is refused while the vote is open, like Next; the vote still closes on its own
  45 s clock (a host off more than 12 s is not waited on). Step 3 waits on nobody (`dealerAway` false). The host reconnecting ends it.

Added after review round 2 (Dec 25 2026, qa/RULINGS_R2.md; the engine/server implements exactly these):
- **Test hook (C13 / REVIEW2_ENG 1).** With the env `TEST_HOOKS=1` the server exposes `GET /__test/mute?pid=<pid>&ms=<ms>`:
  the server's JSON sends to that seated phone's *current* socket (`state`, `seal`, `ack`, `pong`, the JSON `ping`) are dropped
  for `ms` (capped at 600 000); protocol-level WebSocket pings still flow, so the socket reads OPEN and silent, exactly the
  dead-NAT case. Answers `{ "muted": true, "pid", "ms" }` or 404 when no socket holds that pid. The mute is on the socket, so a
  phone that drops it and reconnects is served at once. Without `TEST_HOOKS=1` the route does not exist (404). Never set it
  in production; the e2e sets it when it starts the server. The server logs `TEST_HOOKS=1: /__test/mute is enabled` at boot.
- **`players[].voted` (S3).** While the vote is open (`ending.voteOpen`), every player row carries
  `voted: true|false` (whether that phone has voted; never for what). Everywhere else `voted` is
  `null`. The client names who is left: "Waiting for Sam and Dana to vote."
- **Seats (S8).** A seat that is `gone` (left mid-game, or off 15 min) stays in `players[]` only until the next deal; the
  round boundary drops it (its chips were cleared by the deal, its score was never in the standings, the night's list carries
  the author as text). A phone returning with that seat's key is treated as a new seat (lowest score, sits out the round).
  Between boundaries `players[]` is capped at 16 rows (8 seated + 8 departed); past it `hello` answers "That table is full.".
- **Seat key timing (REVIEW2_ENG 15).** `seat` is sent only after the engine accepted the connect; a refused reclaim ("That
  table is full.") gets an `error`, the server forgets that key, and the socket is closed 4003. The next hello with the stale key
  is a plain join by name (refused in words if the table is still full; no reconnect loop).
- **Sealed copy (S2).** The copy leaves out `players[].seen` and `players[].career.seenLines` (both come back in the next
  `hello` and are merged by `connect`) and carries the last 200 cids. A copy that would exceed 31 KB is not sent (logged).
- **Restore (REVIEW2_ENG 17).** `restore` for a code now held by a *different* game (a fresh room on the same code, or
  another night's copy) answers `error "That copy can’t be used."` (`reason: "other_game"`) instead of acking into a stranger's room.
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
- **Welcome / boot.** See "The connection". A different `boot` than the one stored with `cc.seal.<code>` means the server
  restarted.
- **Unknown room.** `hello` for a room the server does not know answers `{ "type": "error", "message": "That room doesn’t
  exist.", "reason": "no_room", "cid": … }`. A phone that has not offered its copy yet then sends `restore { data }` (its latest `seal.data`); the server
  answers `ack { cid, restored: "WXYZ" }` (or an `error` if the copy is unusable), and the phone sends `hello` again with
  its seat. Which copy wins: "The connection". Copies older
  than 6 h are refused. The sealed copy is AES-256-GCM (authenticated, and unreadable on the phone: it holds the real caption
  and every bet), keyed from `RESTORE_KEY`.
- **Pings.** The phone's `{type:'ping'}` gets `{type:'pong'}`. The server also sends `{type:'ping'}` every 15 s (ignore it or
  use it as a liveness signal) and drops a socket that misses a protocol-level pong.
- **cid dedupe** is per seat (pid + cid), last 500 per room (the last 200 travel in the sealed copy, S2). A repeated cid gets an `ack` and
  nothing else. A `caption` answered with `caption_check` is not recorded: the re-send (with `fix` or `keep`) may reuse the cid.
- **`message`** is `null` or `{ "text": "The table skipped that one.", "at": <ms> }`. Lines used: "The table skipped that one.",
  "Nobody wrote. New cartoon.", "Nick takes Sam’s chip.", "Sam is hosting now." (the full list: R13, below)
- **Extra view fields** (additive): `players[].gone` (left or away 15 min; not seated, kept for names and standings),
  `players[].sittingOut` (joined mid-round; in from the next round), `players[].off` (mid-game, phone off 30 s: the host may `remove`), `moverId` (whose phone shows "Move on without <dealer>":
  the host's, or when the host *is* the away dealer or is off, the first seated phone that is on), `ending.verdicts[].extra`
  (an optional second line: new title / upset / favorite lost), `ending.verdicts[].lineKeys` (append to `cc.career.seenLines`).
- **`captions[].points[].why`** ∈ `blind` (+2), `blind_fd` (+5), `late` (+1), `writer` (+2 per chip), `revenge` (+4)
  (renamed after review round 1; see below; `returned` (+1) was cut in panel round 2, C1). A caption's points are filled when it is
  revealed; totals in `players[].score` update at `votes`.
- **Late joiners** join at the lowest current score and sit out the round in progress (no caption, no bets, no skip vote);
  they deal when the deal reaches their seat. Mid-game `leave` = gone for good (seat key dropped, score kept).
- **Writing edge cases.** A caption equal (ignoring case/punctuation) to another player's is refused ("Someone already wrote
  that one. Try another."); one equal to the real caption is merged (R3, below). If the clock ends with no caption at all, another
  cartoon is dealt for the same round.
  A skip deals a new cartoon and restarts the writing clock. A phone that is off is waited on 25 s (R14), never a whole clock.
- **The deal** passes left in seat order; the host deals first (also after Play again). "Once/Twice around" = everyone deals once /
  twice ("One framed a night", above).
- **Ending.** Only the host taps through; `play_again` keeps settings and seats (gone players dropped).
- **Names** are trimmed to 20 code points (format and control characters stripped, whitespace collapsed) on the server, and
  kept as text: the phone renders names and captions with text nodes, never HTML. Removing a player (`remove`) in the
  lobby deletes the seat (its phone gets `kicked`). Mid-game it works on a phone that has been off 30 s (`players[].off`): the seat
  is not dealt to or waited for, but it is kept, so a phone that was only flat is back in, score and all. The same goes for a
  phone off 15 minutes; only `leave` gives a seat up for good.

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
- **Captions on the night's list** carry the writer's first name only (`beatTonight[].author`, the server's Gallery store, the ending).

Added after review round 1 (Dec 24 2026, rulings R1–R15 and E1; the engine/server implements exactly these):
- **Set, not toggle (R2).** `skip { on: true|false }` sets the value. If `on` is absent the
  server toggles (kept for a day for old clients; send `on`).
- **Merged caption (R3).** A player's caption that matches the real one (`store.norm`, NFKD, diacritics and punctuation dropped)
  is accepted and merged: the list shows it once; `captions[].mine` is true for that player (so they cannot bet on it); from
  `real` onward `captions[].alsoBy` = the pids of everyone who wrote it (else `[]`); chips on it pay as on the real caption and the
  player also gets `writer` points (+2 per other player's chip). A caption matching another *player's* is refused with
  "Someone already wrote that one. Try another." (no other hint).
- **Chips.** `captions[].chips[]` = `{ id, ownerId, placedBy, blind, stolen, fromId }`: `placedBy` is who placed it, `ownerId`
  who owns it now (the dealer after a steal; `fromId` = `placedBy` then).
- **Points (R4).** `captions[].points[].why` ∈ `blind` (+2) · `blind_fd` (+5, face-down real) · `late` (+1) · `writer` (+2 per
  chip) · `revenge` (+4). Revenge fires only when no chip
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
  what every screen shows: unique at the table. Two players sharing a first name become "Sam B" (a second word was given; its
  initial) or "Sam", "Sam 2", "Sam 3" (no second word); still-colliding ones get a number. The server's own lines and
  `finalists[].author` use `displayName`. Always render `displayName`.
- **Finish (R8).** `ending.standings[].finish` and `players[].finish` (1-based standing, ties share a place: 1, 1, 3) in the ending.
  The verdict line comes from the `won` pool for finish 1, the `last` pool for the lowest score at a table of 4+, the band
  otherwise; `provisional` still overrides for a player's first three games.
- **Gallery (E2).** Withdrawn Dec 29: the server used to send every framed caption it held to every phone. Entries a phone already
  has stay on it; `cc.gallery` is never trimmed.
- **`message` lines (R13)**, COPY.md wording: "The table skipped that one." · "One more to skip." · "Dana has joined, level with
  last place." · "Sam’s phone has gone quiet." (the moment `dealerAway` turns true; never about someone who left) · "The table moved on without Sam." ·
  "No chip to take this round." · "New cartoon. Everyone is in." · "Nobody wrote. New cartoon." · "Only one wrote. New cartoon." · "Too few captions. New cartoon." · "Sam has left the table." · "You’ve seen most
  of the deck. Some cartoons may return." (once a game, the first deal of a cartoon every phone here has seen) · "Nick takes Sam’s
  chip." · "Sam is hosting now.". The flip, the real caption and the votes have no line. One slot: a newer line replaces an older one.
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
