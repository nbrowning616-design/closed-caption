# Closed Caption — the rebuild (December 2026)

This is the source of truth for the new Closed Caption. Read all of it before writing a line.

## 1. What it is

A party game played on phones at one table (or remotely with a call going). Everyone sees the same
wordless cartoon. Everyone writes a fake caption. The real caption is hidden among the fakes. People bet
chips on which caption is real. Writers score when others fall for their fake. A fake that gets more votes than
the real caption beat it. At the end of the night the three best of those come back, the table picks one, and it
is framed and hangs in the Gallery.

The owner's brief, verbatim: *"A New Yorker or New York Times quality app. Simple, clean, clever, fun.
Honor the spirit of the original."* And: *"too gimmicky, childish"* about the old build. Everything
below serves those two sentences. When in doubt, cut.

**Who it's for.** Clever people who like a little intellectual challenge, wit and friendly competition;
banter and teasing expected. Tongue in cheek, never on the nose. Humor like The Office: it sneaks the
joke in, never forces it. "Sneaky clever", like the perfect caption. Not for everyone, and that's fine.

**The feel.** A magazine, not an app. Paper, ink, a serif. Quiet confidence. One thing to do on every
screen. Comic timing: a beat for things to land, no stalls, always clear whether to tap or wait. No
confetti, no mascots, no sound gags, no badges, no "fun" copy. The wit lives in the captions, the
verdict lines and the restraint.

## 2. The rules (final)

Players: 3 to 8 phones. No solo play, no practice mode, no house players — ever (owner's rule, Dec 24 2026). One is the **host** (made the room). Each round one player is the **dealer**;
the deal passes to the left (seat order = join order) after every round; the host deals first.

**Lobby settings (host only, three rows of buttons, nothing else):**
- Timer: 1 min · 2 min (default) · 3 min · No timer
- Length: Once around · Twice around (default) · First to 20
- Cartoons: Family · Standard (default) · Everything
  - Family = cards with neither `adult` nor `spicy`. Standard = not `spicy`. Everything = all.

**A round**
1. **Write.** The cartoon on every phone, big and still (see §5). Everyone, dealer included, writes one
   fake caption (≤ 100 characters). Captions are tidied by `polish.js` (capitals, punctuation, curly
   quotes, likely typos get one "Fix the spelling?" prompt) so style never gives the real one away.
   Timer per the lobby setting; when it ends, anyone who hasn't written is out of this round's writing
   (no caption). A small **Skip this cartoon** control: when ≥ 50% of the players in the round tap it, a new
   cartoon is dealt with one plain line ("The table skipped that one."). No animation.
2. **The Closed Caption.** The app hides one caption: usually a random player's fake; the real
   one in ~15% of rounds (purely random, so it can happen twice in a game and never in a predictable
   streak). It heads the list on every phone, all round, as a red block labelled "The Closed Caption".
   The rest, including the real one when it's not hidden, are shown in random order, lettered A, B, C…
3. **Read.** Dealer reads the lettered captions aloud. Every phone shows the same list; only the dealer has the
   button: **Open the betting**.
4. **Blind bets.** Everyone, dealer included, has 2 chips. Place 1 or 2 chips now, on any caption but
   your own (your own is marked and not tappable). Both on one caption = **Double Down**; both on the
   Closed Caption = **Blind Double Down**. Bets are secret until the clock ends. Clock: 30 s, ends early
   when everyone has submitted (+5 s for each caption past five, 50 s at most), one tap **+20 s** available to anyone, once per round. Then all chips
   drop onto the list at once (a 1.5 s beat).
5. **The steal (forced).** The dealer must take one other player's chip. The dealer's phone: "You deal,
   so you take one chip." over the list with every stealable chip tappable; no skip, no timer. Other
   phones: "The dealer, Nick, takes one chip." Then every phone says it once, plainly: "Nick took Sam's
   chip.", the caption it was on, and "If that is the real one, its points go to Nick." No banter. The
   dealer's button opens after 2.5 s and is the flip itself. If there is no stealable chip (nobody else
   bet), the steal is skipped and the dealer flips from the list.
   - A stolen chip counts as the dealer's from now on. On a fake it is worth nothing to anyone but the
     writer, who still gets the +2 for it. It is still the vote of whoever placed it.
6. **The flip.** The dealer taps **Flip the Closed Caption** and it fills every phone: red for a beat and
   a half, then the red lifts off and leaves its text on paper, with "It may be real. It may be a fake." It stays until
   the dealer moves on, and not before 5 s. Then **last bets**: anyone with a chip left can place it now
   (same rules), with the Closed Caption outlined in red in the list. Clock 20 s, ends early when
   everyone holding a chip has placed; there is no Pass (owner, Dec 30), and a chip nobody placed sits the round out. Chips placed now are "late". Nobody holding a chip: no
   last bets.
7. **Betting is closed.** The whole board on every phone, every chip showing: "Betting is closed. Which one
   is real?" The dealer taps **Reveal the real caption**.
8. **The real caption.** Alone, full screen, black and gold, under its cartoon: "The real caption is" for
   two seconds, then the answer and who picked it. Not before 6 s does the dealer's button open. It
   comes before the fakes, so it is never given away by elimination.
9. **Who wrote what.** Every caption, its writer and who voted for it, most votes first, the real one among
   them in its black and gold. A **vote** is a person: the players who placed a chip on it, one chip or two,
   blind or late. A fake with more votes than the real caption **beat the real one**, and the screen says so:
   nothing to tap, no minimum, no limit a round. A tie is not enough. Nothing is framed until the end.
10. **The points.** Who got the most this round, then everyone's round points with the reasons, and the
   totals. Dealer taps **Next round**. Deal passes left.

Every step of the reveal waits for the dealer's tap; the holds only stop it being rushed.

**Scoring (per chip; each chip scores on its own):**
- Blind chip on the real caption: +2; when the real one is the Closed Caption: +5.
- Late chip (after the flip) on the real caption: +1.
- The writer of a fake: +2 for every other player's chip on it (blind or late; stolen chips still count).
- Dealer's revenge: +4 to the dealer when no *other* player's chip ends the round on the real caption.
- Steal: see 5. A stolen chip that sits on the real caption pays the dealer as if the dealer had placed
  it (its blind/late status and the Closed Caption's price carry over).
- Nothing for chips on your own caption (impossible anyway: not tappable).

**Game end.** Once around / Twice around: after everyone has dealt once / twice, whoever hosts. A phone off for 2
minutes is passed over and deals later in the same trip. First to 20: the
first round that ends with someone at ≥ 20, after finishing the current trip around the table is NOT
required — the round ends, the game ends. Winner: most points; tie → most chips fooled; still tied →
shared. Late joiners join at the lowest current score.

**The ending (host taps through, 4 screens max):**
1. The winner and final standings.
2. The verdicts: each player's new rating (chess-style, `rating.js`) with one dry line (`verdicts.js`).
3. The vote (owner, Dec 29). The top three fakes that beat the real caption tonight, by how far (then votes, chips,
   the later round), and everyone taps one favorite, not their own. The counts stay hidden; it closes when everyone
   has voted, or after 45 s. With only one there is no vote, and with none nothing is framed: this screen is skipped.
4. The one that is **framed**, with its cartoon. A tie goes to the one that beat the real caption by more. It alone
   hangs in the Gallery. **Play again** (same table, same settings, fresh deck) · **Done**.

**The Gallery.** From the home screen and the lobby. Every night's framed caption ever seen by this phone,
newest first: the cartoon with the caption set under it like a magazine caption, the writer's first
name and the month. Tap to view full-screen; **Share** (Web Share API → falls back to copy link). Stored
on the phone (localStorage) and merged with the server's store when the room has one. Never any
"real" captions in the Gallery.

**Deck rules.** Deal only cartoons this table's phones haven't seen (each phone keeps `seenIds`);
recycle only when necessary. Order roughly easy → medium → hard across a game. Never two of the same
`tags` in a row. Honor deck flags. Never show a real caption anywhere outside the reveal/Gallery.

## 3. Screens

Every screen fits the phone with **no scrolling during play** at 360×640, 375×667, 390×844, 430×932
(setup screens and the Gallery may scroll). One primary action or a plain "Waiting for Nick". Few words.
American spelling. The word is "the Closed Caption", "hidden" and then "turned over", never envelope or sealed.

**Home.** Wordmark. One line: "Think you're clever? Prove it." Buttons: Host a game · Join a game.
Small links: How to play · The Gallery · Rules. A tiny rating number if this phone has one
("1,312 · Candidate").

**Join.** Name (remembered), room code (4 letters, uppercase, big). Join.

**Lobby.** Room code, large, with Invite (share link/QR). The seats (names in join order; the host
marked). Host: three button rows (Timer / Length / Cartoons) and **Start** (enabled at 3+ players).
Others: "Waiting for Nick to start." Host can remove a player (long-press or small ×).

**Write.** Cartoon (still). Timer, small. Text field, Send. After sending: "Sent. Waiting for Sam and
Dana" (first names, live). Skip-this-cartoon: a small text button; shows "2 of 5 want to skip".

**Read.** Cartoon, smaller. The caption list: the Closed Caption first, red, "Hidden for now"; then A, B, C…
Dealer: **Open the betting**. Others: "Nick reads them aloud."

**Blind bets.** The list with tap targets; your two chips above the list in your color; tap a caption
to place; tap your chip to take it back; **Place** when ready (1 or 2 chips). Clock. +20 s. After
Place: "Placed." and "Waiting for…". At the drop: all chips appear beside the captions.

**Steal.** Dealer: "You deal, so you take one chip." and the list with tappable chips. Others: "The dealer,
Nick, takes one chip." Result: whose chip, off which caption, where its points go; dealer **Flip the
Closed Caption**.

**The Closed Caption.** Full screen, red, then its text on paper as big as the phone allows. Dealer: **Start the
last bets** (**Back to the captions** when nobody holds a chip). Others: "Nick starts the last bets."

**Last bets.** The list, the Closed Caption now open, outlined in red. If you have a chip left, place it; else "Waiting for…".

**Betting closed.** "Betting is closed. Which one is real?" over the whole board. Dealer: **Reveal the real caption**.

**The real caption.** Full screen, black and gold, the caption under its cartoon. "Dana and Lee picked it." /
"Nobody picked it." Dealer: **See who wrote what**.

**The votes.** "Dana’s fake beat the real caption." or "No fake beat the real caption.", then the list, most votes
first: the count, the caption, who wrote it, who picked it. A fake that beat the real one is tagged; the real one has
its black and gold. Dealer: **See the points**.

**The points.** "Most points this round", the name and the number, big. Then every player's round points, why, and
total, most this round first. Who leads, who deals next. Dealer: **Next round** (**See the results** on the last). Others: wait.

**Ending.** As §2. **How to play.** A self-playing demo built from the real components, big cartoon,
one idea per screen, slow enough to digest the betting (the owner said the old one rushed the bets).
**Rules.** A plain page, the rules above, in magazine prose. **Privacy.** Keep the existing page's
substance, restyle.

**Dealer-away fallback (the only one).** If the dealer's socket has really been closed for 2 minutes
mid-round, the host's phone gets one button: "Move on without Sam" (the app makes the dealer's choices:
random steal, flip, taps through), with the same holds. Nothing else ever lets a non-dealer advance. The host stays host
while their phone is locked/backgrounded (15 min grace; 60 s in the lobby and on the last screen, where only the host has
a button); a host who leaves passes it to the next seat.

## 4. Visual system

- **Paper** `#F7F4ED`, **ink** `#141414`, **rule** `#D8D2C4`, **muted** `#6E6A61`, **accent**
  `#A8321F` (one accent; used for the live timer's last 10 s, a framed caption at the ending and in the
  Gallery, the active tab — rarely).
- **The reveal's colors**, each with one meaning. **Red** `#B3201B`: the Closed Caption, solid while it is
  hidden, an outline once it is open. No green: players read it as "this is the answer", and it is usually a fake (Dec 30). **Black and gold** `#141414` / `#F0C24B`: the real caption and nothing else.
- Dark mode: none. Paper is the brand.
- **Type**: Newsreader (Google Fonts, `opsz` axis) for everything, with the system serif stack as
  fallback (`"Newsreader", "Iowan Old Style", "Palatino Linotype", Georgia, serif`). Wordmark:
  Newsreader 600, opsz 72, tight tracking. Captions: italic 400, 17–19 px, centered, max 28 em. UI
  labels/buttons: 500, 13 px, small caps via `font-variant-caps: all-small-caps`, letter-spacing 0.06em.
  Numbers tabular. No second typeface.
- **Player ink colors** (chips, names), in seat order: oxblood `#7A1E1E`, prussian `#1F3A5F`, moss
  `#3F5A36`, ochre `#9A6B1E`, plum `#5A2E5A`, slate `#3B4A54`, rust `#A24A1F`, teal `#1F5F5A`.
- **Layout**: a single column, 20 px gutters, generous whitespace; hairline rules (1 px `rule`) to
  separate, never boxes-in-boxes; no drop shadows; corners 2 px (not pills, not cards). Buttons: solid
  ink with paper text for the primary; hairline outline for secondary; 48 px tall; one primary per
  screen.
- **The cartoon**: the full image, `object-fit: contain`, on paper, with a hairline frame and 12 px
  paper margin inside it, like a print. Tap → full-screen zoom (pinch allowed).
- **Captions in lists**: letter in small caps, then the caption in italic serif; a chip is a 14 px
  filled circle in the player's color beside the caption, with the player's first name in 11 px small
  caps when revealed. The Closed Caption: no letter, a solid block at the head of the list, red with
  white type while hidden, a red outline on paper once open.
- **Motion in the UI**: 180–240 ms ease-out for state changes; the drop, the red lifting off (350 ms)
  and the real caption's fade-in as specified; nothing bounces, nothing wiggles, nothing loops; the cartoon is still (§5). `prefers-reduced-
  motion`: everything static.
- **Sound**: none. (Phones at a table with eight sound effects is noise.)
- **Copy voice**: short declaratives. Names, not "Player 2". "Waiting for Sam." "Nick is reading."
  "Framed." No exclamation marks. No emoji anywhere. The steal and the reveal state facts; no banter.

## 5. The cartoon (still)

Owner's ruling, Dec 26: no tilt and no movement — "too distracting". The cartoon is a still print that simply appears
(a 240 ms opacity fade on its first mount, none under `prefers-reduced-motion`); no ink-in, no push, no parallax, no breathe, no tilt.
Video cards remain supported for later: a card may carry `video: "card_<id>.mp4"` with the still as poster; the client plays it once on deal, muted, and holds the last frame.

## 6. Architecture

- Node ≥ 18, Express 5 + `ws`. **No build step, no framework, no bundler.** Vanilla ES2020 modules
  in the browser. Total client JS ≤ 120 KB unminified (excluding verdicts data and the QR library).
- Server files: `server.js` (HTTP + WebSocket + rooms + timers + restore), `engine.js` (pure game
  state machine: `apply(game, action) → game`, no sockets, no timers; timers call actions), `deck.js`
  (cards + meta + choosing), reused as-is: `polish.js`, `rating.js`, `store.js`, `stats.js`,
  `words.txt`, `card_meta.json`, `public/verdicts.js` (curated), `public/qrcode.js`.
- Client files: `public/index.html`, `public/app.js` (state → render; screens as functions returning
  DOM), `public/net.js` (socket, seat key, outbox/acks, heartbeat, seal/restore), `public/living.js`,
  `public/style.css`, `public/howto.js`, `public/gallery.js`, `public/rules.html`, `public/privacy.html`,
  `public/manifest.json`, icons, og image (restyled).
- Keep: `/healthz`, `/status` (`{phones, rooms, gamesInProgress}`), the GitHub keep-awake workflow,
  `render.yaml`, `RESTORE_KEY`, `DATA_DIR`, `STATS_KEY` behavior, `safe_push.sh`.

**Protocol.** Server → phone: `{type:'state', you:<pid>, game:<view>}` full view on every change (the
view strips other players' secrets: captions' authors before the reveal, bets before the drop, the
which caption is real before `real`, the hidden text before the flip). Plus `ack`, `error`, `seal`,
`kicked`. Phone → server: `hello {name, code?, seat?, create?, seen, career}`, `settings`, `start`,
`caption`, `skip`, `bet {chips:[captionKey,...]}`, `more_time`, `steal {chipId}`, `next {from}` (dealer/host
advance; idempotent by phase+step; refused before the view's `nextAt`), `finale_vote`, `move_on`, `play_again`,
`remove {pid}`, `leave`, `restore {data}`. Every phone→server message carries `cid` (client id, unique);
the server answers `ack {cid}`; the phone resends unacked after reconnect; the server ignores a
repeated `cid`. Phases: `lobby write read bets drop steal stolen flip late closed real votes scores ending`. Phase advances name the phase/step they advance from, so a double tap can't skip two.

**Robustness (port from the old server.js, same guarantees):** seat key per phone per room
(localStorage); reconnect returns to the seat; a phone is "gone" only after 15 min disconnected (or
leave); each phone holds a sealed (HMAC) copy of the room, refreshed on each step; after a server
restart the first phone back restores it; heartbeat ping every 25 s; `maxPayload` 32 KB; a room is
dropped 60 min after its last activity with no phones.

## 7. Quality bar

- Engine: `node --test` suite simulating full games (3 and 8 players, each length, each deck, skip votes,
  late joiners, dealer away, steal edge cases, face-down real, ties). Scoring asserted by hand-computed
  cases from §2.
- Client: Playwright e2e — 4 phones play two full rounds and the ending, at each of the four viewports;
  screenshots of every screen saved to `qa/shots/` for review; no vertical overflow during play
  (assert `scrollHeight <= clientHeight`); no element overlaps another interactive element.
- Review: three independent reviewers (editorial design, game design, engineering) go through the
  shots and the code against this brief; the build ships only when a full round finds nothing.
- Lighthouse-style basics: `<meta viewport>`, tap targets ≥ 44 px, contrast AA on paper, no console
  errors, works on iOS Safari 16+ and Android Chrome.
