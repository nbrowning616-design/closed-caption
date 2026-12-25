# Closed Caption — the rebuild (December 2026)

This is the source of truth for the new Closed Caption. Read all of it before writing a line.

## 1. What it is

A party game played on phones at one table (or remotely with a call going). Everyone sees the same
wordless cartoon. Everyone writes a fake caption. The real caption is hidden among the fakes. People bet
chips on which caption is real. Writers score when others fall for their fake. The best fake of the night
gets framed and hangs in the Gallery — it beat the real one.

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
the deal passes to the left (seat order = join order) after every round.

**Lobby settings (host only, three rows of buttons, nothing else):**
- Timer: 1 min · 2 min (default) · 3 min · No timer
- Length: Once around · Twice around (default) · First to 20
- Cartoons: Family · Standard (default) · Everything
  - Family = cards with neither `adult` nor `spicy`. Standard = not `spicy`. Everything = all.

**A round**
1. **Write.** The cartoon on every phone, big, alive (see §5). Everyone, dealer included, writes one
   fake caption (≤ 100 characters). Captions are tidied by `polish.js` (capitals, punctuation, curly
   quotes, likely typos get one "Fix the spelling?" prompt) so style never gives the real one away.
   Timer per the lobby setting; when it ends, anyone who hasn't written is out of this round's writing
   (no caption). A small **Skip this cartoon** control: when ≥ 50% of seated players tap it, a new
   cartoon is dealt with one plain line ("The table skipped that one."). No animation.
2. **The Closed Caption.** The app turns one caption face-down: usually a random player's fake; the real
   one in ~15% of rounds (randomized so it can happen twice in a game and never in a predictable
   streak; never the first round of a player's first game? — no: keep it purely random, simplest).
   The rest, including the real one when it's not face-down, are shown face-up in random order,
   lettered A, B, C… The face-down slot is labelled "The Closed Caption".
3. **Read.** Dealer reads the captions aloud. Every phone shows the same list; only the dealer has the
   button: **Open the betting**.
4. **Blind bets.** Everyone, dealer included, has 2 chips. Place 1 or 2 chips now, on any caption but
   your own (your own is marked and not tappable). Both on one caption = **Double Down**; both on the
   face-down one = **Blind Double Down**. Bets are secret until the clock ends. Clock: 30 s, ends early
   when everyone has submitted, one tap **+20 s** available to anyone, once per round. Then all chips
   drop onto the list at once (a 1.5 s beat).
5. **The steal (forced).** The dealer must take one other player's chip. The dealer's phone: "Take a
   chip" over the list with every stealable chip tappable; no skip, no timer. Other phones: "Nick is
   choosing a chip to take." The stolen chip turns the dealer's color where it sits (a 1.2 s glide) with
   one line: "Nick takes Sam's chip." Hold 2.5 s, then the dealer taps Next. If there is no stealable
   chip (nobody else bet), skip the steal silently.
   - A stolen chip counts as the dealer's from now on.
   - If it was on a fake: its original owner gets +1 (consolation), the writer of that fake still gets
     the writer's +2 for it (the chip stays on the caption) — paid once, to the writer; the dealer
     scores nothing for it unless it's on the real one.
6. **The flip.** The dealer taps **Flip** and the face-down caption turns over on every phone. Then
   **last chips**: anyone with a chip left can place it now (same rules). Clock 20 s, ends early when
   everyone holding a chip has placed or passed. Chips placed now are "late".
7. **The reveal.** Dealer-paced: one tap per caption. Each fake: who wrote it, whose chips were on it,
   points. The real one last: "The real caption", whose chips were on it, points. **Bravo!** is on
   every caption but your own from the reading until the next deal; when a majority of the *other*
   players (everyone seated except the writer) has given a fake a Bravo, it is **framed**: it beat the
   real one. The framed moment is a line on the reveal ("Framed. It hangs in the Gallery.") — brief,
   never blocks the dealer. The real caption can never be framed.
8. **Scores.** Round points and totals. Dealer taps **Next round**. Deal passes left.

**Scoring (per chip; each chip scores on its own):**
- Blind chip on the real caption, face-up: +2. Blind chip on the face-down one when it's the real one: +5.
- Late chip (after the flip) on the real caption: +1.
- The writer of a fake: +2 for every other player's chip on it (blind or late; stolen chips still count).
- Dealer's revenge: +4 to the dealer when no *other* player's chip ends the round on the real caption.
- Steal: see 5. A stolen chip that sits on the real caption pays the dealer as if the dealer had placed
  it (its blind/late status and face-down bonus carry over).
- Nothing for chips on your own caption (impossible anyway: not tappable).

**Game end.** Once around / Twice around: after everyone has dealt once / twice. First to 20: the
first round that ends with someone at ≥ 20, after finishing the current trip around the table is NOT
required — the round ends, the game ends. Winner: most points; tie → most chips fooled; still tied →
shared. Late joiners join at the lowest current score.

**The ending (host taps through, 4 screens max):**
1. The winner and final standings.
2. The verdicts: each player's new rating (chess-style, `rating.js`) with one dry line (`verdicts.js`).
3. Tonight's framed captions (if any). If more than one: **Caption of the Night** — everyone votes (not
   for their own); the winner is shown framed with the cartoon.
4. **Play again** (same table, same settings, fresh deck) · **Done**.

**The Gallery.** From the home screen and the lobby. Every framed caption ever seen by this phone,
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
American spelling. The word is "face-down" / "the Closed Caption", never envelope or sealed.

**Home.** Wordmark. One line: "Think you're clever? Prove it." Buttons: Host a game · Join a game.
Small links: How to play · The Gallery · Rules. A tiny rating number if this phone has one
("1,312 · Candidate").

**Join.** Name (remembered), room code (4 letters, uppercase, big). Join.

**Lobby.** Room code, large, with Invite (share link/QR). The seats (names in join order; the host
marked). Host: three button rows (Timer / Length / Cartoons) and **Start** (enabled at 3+ players).
Others: "Waiting for Nick to start." Host can remove a player (long-press or small ×).

**Write.** Cartoon (alive). Timer, small. Text field, Send. After sending: "Sent. Waiting for Sam and
Dana" (first names, live). Skip-this-cartoon: a small text button; shows "2 of 5 want to skip".

**Read.** Cartoon, smaller. The caption list (A, B, C…, face-down slot). Dealer: **Open the betting**.
Others: "Nick is reading."

**Blind bets.** The list with tap targets; your two chips above the list in your color; tap a caption
to place; tap your chip to take it back; **Place** when ready (1 or 2 chips). Clock. +20 s. After
Place: "Placed. Waiting for…". At the drop: all chips appear beside the captions.

**Steal.** Dealer: "Take a chip" and the list with tappable chips. Others: "Nick is choosing a chip."
Result: the glide + line; dealer **Next**.

**Flip.** Dealer: **Flip the Closed Caption**. Everyone: the turn-over. Then **Last chips**: if you have
a chip left, place or **Pass**; else "Waiting for…".

**Reveal.** One caption at a time, dealer taps **Next**. Each step: the caption large, "Sam wrote it",
chips with names, points. Bravo! control on each (not your own). Framed line when it happens.

**Scores.** Table of names, round points, totals, sorted. Dealer: **Next round**. Others: wait.

**Ending.** As §2. **How to play.** A self-playing demo built from the real components, big cartoon,
one idea per screen, slow enough to digest the betting (the owner said the old one rushed the bets).
**Rules.** A plain page, the rules above, in magazine prose. **Privacy.** Keep the existing page's
substance, restyle.

**Dealer-away fallback (the only one).** If the dealer's socket has really been closed for 2 minutes
mid-round, the host's phone gets one button: "Move on without Sam" (the app makes the dealer's choices:
random steal, flip, taps through). Nothing else ever lets a non-dealer advance. The host stays host
while their phone is locked/backgrounded (15 min grace); a host who leaves passes it to the next seat.

## 4. Visual system

- **Paper** `#F7F4ED`, **ink** `#141414`, **rule** `#D8D2C4`, **muted** `#6E6A61`, **accent**
  `#A8321F` (one accent; used for the live timer's last 10 s, the framed state, the active tab — rarely).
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
  caps when revealed. The face-down slot: the letters replaced by a thin solid ink bar the width of a
  caption line ("The Closed Caption" in small caps above it).
- **Motion in the UI**: 180–240 ms ease-out for state changes; the drop/glide beats as specified;
  nothing bounces, nothing wiggles, nothing loops except the living cartoon (§5). `prefers-reduced-
  motion`: everything static.
- **Sound**: none. (Phones at a table with eight sound effects is noise.)
- **Copy voice**: short declaratives. Names, not "Player 2". "Waiting for Sam." "Nick is reading."
  "Framed." No exclamation marks except the Bravo! control itself. No emoji anywhere.

## 5. The living cartoon

Every cartoon plays a 5-second "living drawing" when it is dealt, then holds still:
1. **0–0.9 s, the ink-in.** The drawing appears as a soft diagonal wipe from top-left to bottom-right
   (a CSS mask with a 12% feathered edge), as if the page were being inked.
2. **0.9–5 s, the push-in.** The camera moves slowly in: scale 1.00 → 1.045, ease-in-out. Where a
   depth mask exists for the card (see pipeline), the subject layer scales 1.00 → 1.07 and the
   background 1.00 → 1.03, giving a few pixels of parallax; the subject also "breathes" (scale ±0.3%,
   one slow cycle). Transform-origin: the subject's centroid from the mask, else center.
3. **After 5 s, still.** Holds the final frame. Later screens (reading, betting) show the still.
Re-dealing/returning to the screen does not replay it. `prefers-reduced-motion`: show the still.

**Pipeline (tools/living.py):** for each card: `rembg` (u2net) → mask; accept only if coverage is
4–45% of the frame, at most 2 components after opening/closing at 1% of width, and the mask is not
touching 3+ frame edges; produce `public/living/card_<id>_bg.jpg` (OpenCV Telea inpaint of the subject
region at full res, quality 82) and `public/living/card_<id>_m.png` (mask, 1/4 res, grayscale, feathered
3 px). `living/index.json` lists accepted ids with centroid. Cards without a mask get the plain push-in.
Every accepted mask is reviewed by eye on contact sheets (overlay tint); any wrong one is removed
from the index. Wrong parallax is worse than none.

**Video cards (first-class, for later):** a card may carry `video: "card_<id>.mp4"` (2:3, ≤ 5 s,
muted, h264, ≤ 1.5 MB) with the still as poster. The client plays it once on deal and holds the last
frame (pause at end). The deck loader accepts it today; `tools/VIDEO_PIPELINE.md` documents how to
make them from the stills with an image-to-video model (prompts included).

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
real caption before the reveal, the face-down text before the flip). Plus `ack`, `error`, `seal`,
`kicked`. Phone → server: `hello {name, code?, seat?, create?, seen, career}`, `settings`, `start`,
`caption`, `skip`, `bet {chips:[captionKey,...]}`, `more_time`, `steal {chipId}`, `next` (dealer/host
advance; idempotent by phase+step), `pass`, `bravo {captionKey}`, `finale_vote`, `play_again`,
`remove {pid}`, `leave`, `restore {data}`. Every phone→server message carries `cid` (client id, unique);
the server answers `ack {cid}`; the phone resends unacked after reconnect; the server ignores a
repeated `cid`. Phase advances name the phase/step they advance from, so a double tap can't skip two.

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
