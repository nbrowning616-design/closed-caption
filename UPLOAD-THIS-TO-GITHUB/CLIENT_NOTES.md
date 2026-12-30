# Client notes (Dec 2026)

The dated sections are a build log, oldest first. "The reveal, rebuilt (Dec 29)" and "One framed a night, and the sweep (Dec 29)"
near the end are how the game runs today; where an older section says otherwise (framing in the round, the Caption of the Night,
"Nick has the deck.", "placed" before Place is tapped), they win. The strings are COPY.md's.

## What exists (public/)
- `index.html` app shell. Cache-busting: every literal `__CC_BUILD__` is replaced by the server; `window.CC_BUILD` is set
  (the page keeps a server-injected value if one comes first); `style.css?v=`, `app.js?v=` and an **import map** that maps
  every module (`/net.js`, `/nav.js`, `/wake.js`, `/howto.js`, …) to their `?v=` URLs, so the plain
  relative imports inside the modules are versioned too (browsers without import maps still load the unversioned files
  under the server's `no-cache`). `#app` is not live; `#live` (visually hidden, `aria-live=polite`) carries the line of the moment.
- `style.css` the visual system (BRIEF §4). Layout root: `.figure` is elastic (`flex: 1 1 auto; min-height: 22%`), the
  `.action` column is rigid (`flex: 0 1 auto`), the caption list shrinks first and scrolls inside itself only beyond
  `56dvh` (`62dvh` when dense, ≥ 6 captions). A list that scrolls ends in a sticky, on-paper cue "2 more below" (never a fade)
  until it is scrolled to its end; the votes and the points lists the same. Write: the action box is at least `--write-box`
  (200 px, 212 at ≥ 800 tall) and grows with a third line of caption (the textarea autosizes 66 → 92 px, 18 px / 1.3; C1); on a
  square card `fitPlay` pins the figure to the print's height and the slack goes to a `::after` spacer under the skip control
  (REVIEW2_DESIGN 9). The screen fades only when the route/phase changes (`.enter`). Disabled primary = hairline + muted.
  Staged chips = ghost rings, filled once placed (own phone only). Stealable chips = 44 px buttons with an ink ring; the dealer's
  steal list (`.caps.steal`) spaces wrapped chip lines 22 px so the targets never overlap.
- **Measured layout (`fitPlay`, app.js)** — the decisions CSS cannot make, run after every render (and by the How to play):
  - Lists with ≥ 5 captions (≥ 4 in the demo): if the list would scroll beside the print, the list shows whole and
    the print takes what is left (`whole-list`); if that leaves under 170 px of print, or the whole list cannot fit, the figure
    goes (`full-list`), "See the cartoon" appears in the strip (opens the zoom) and, under 700 px with ≥ 7 captions (`many`),
    rows go compact (15 px italic, 40 px). Eight players at 360×640: nine rows, no scroll, no stamp (C3).
    The decision is made once per screen and kept (`S.listCls`, keyed room:round:phase + viewport + row count), so a tap, a tick
    or a state update re-renders into the same layout and the list never jumps under the finger (REVIEW3_DESIGN M2). The same
    sticky record holds the two round-4 measurements (REVIEW4_DESIGN S3, below): `rows` (the chip line reserved per caption)
    and `figH` (the figure's pinned height). Two flat
    rules skip the measuring: ≥ 7 rows under 700 px → `full-list` (S1: Read gets "See the cartoon" like Bets); in the how-to under
    700 px every list step but Read → `full-list` (Read keeps the print, no blink).
  - The honest cue (M1): a row counts as cut only when its *text* is cut (`rowBottom`: the credit / caption body, not the padding
    and rule), and the cue is due only if some text would be cut with no cue at all (the cue itself takes 24 px of the box).
  - The text screens (the real caption, the votes, the points) step their type down instead: `fitType`, Dec 29 section.
  - `settlePrint`: a print adopted from the previous screen carries its old size (figure basis ↔ print size feed back), so the
    print is zeroed and refitted before anything is measured.
- `app.js` state → screen. Strip (left slot: "Round N" / "Sam deals" / the waiting list on the bets / the 4 s message line /
  "Reconnecting…" once the socket has been down 2 s; right slot: the writing clock or "See the cartoon") · figure · action.
  One sentence per beat: the strip stays quiet when the body carries the line. Chips render in the server's order, runs of one
  owner share a name; a stolen chip changes color where it sits (C2). The points say who deals next (R10; `nextDealerId`,
  `lastRound` → "See the results"). Lobby: QR (`qrcode.js`, loaded on demand) of `/g/CODE?via=qr`, the link, Copy link / Invite
  (share), inline "Remove Sam / Keep" confirm, length estimate (R11) under the value column; one hairline between seats and
  settings. Home: "1,312 · Candidate" / "1,188 · provisional" (first three games) / "Rating 1,350" (settled, no title) — never a
  bare number (C9); the returning beat dims Host / Join, Leave stays live (C10). Ending: the vote while `voteOpen`
  (no button, no counts, "Waiting for Sam and Dana to vote." from `players[].voted`, C14); verdict
  rows "1,412 · Candidate +24" on one baseline; step 3 is a fixed, non-scrolling screen.
  Same-control taps are debounced 400 ms (`once(key)`); every dealer / host step button (`StepBtn`) is also disabled for 500 ms
  after a step change (`S.stepAt`, class `hold`: same look, tap refused) so a double tap never advances two steps (C12). A step
  button disabled for its own reason gets no hold, so `onTick` never re-enables it (REVIEW3_GAME 1). The flip line wraps in the strip beside "See the cartoon" instead of truncating (`full-list`, M4).
  The 250 ms tick runs only on screens with a clock, a timed control or a timed line (REVIEW2_ENG 12).
  `skip {on}`: set, not toggle. Names: `players[].displayName` everywhere (R15); `finalists[].author` and `framed.author` as sent.
  Caption length: code points (R6). `players[].sittingOut` → read-only screens with "You join in the next round."
- `net.js` socket, hello (`via: qr|link|code`), outbox (a refused cid is dropped; entries older than 15 s are not replayed and
  are reported as `dropped` — a caption, bet or pass that aged out shows "That didn’t go through. Try again." for 4 s, surviving
  the next state; S10), liveness (10 s heartbeat; no server message for 40 s = dead → `close` emitted and `reconnectNow()` at
  once — C13, proven in the e2e: a socket muted by the server's `/__test/mute` is replaced and reseated after 50 s),
  a 10 s connect watchdog (a handshake stuck in CONNECTING is dropped and retried with the backoff, REVIEW3_ENG N2),
  `visibilitychange` (hidden > 5 s → fresh socket),
  `pageshow` (bfcache) and `online` reconnects, `/ping` every 5 min while in a room, `store` with an in-memory fallback when
  localStorage throws, seals older than 6 h pruned on boot, Gallery merge from the server's `gallery` message (dedupe by
  cartoonId + `norm(caption)`), career applied once per `code|gameNo|verdicts`.
- `living.js` the cartoon print (§5, still since Dec 26): frame + 12 px margin + the plain image, fitted to the box at the
  image's aspect; `.print.appear` fades it in over 240 ms on a cartoon's first mount (the UI's ease; the reduced-motion block
  cancels it); nothing transforms the print or the image, ever. Video cards (for later) play once
  muted and hold the last frame; seen again they show the poster. The print dispatches a `fit` event whenever it is sized (Write's
  pin listens). `cartoon.living` may still arrive in the view; the client ignores it and never requests `/living/*`.
  `zoom.js`, `gallery.js`, `howto.js` (ten beats of the real screens; your caption B is yours from the first list; the betting beat
  waits for your taps; left third of the screen = back, Back/Next in the foot, Back disabled on step 1, demo controls in the
  disabled look). Clocks are durations (`timer`, `clock`) that start when the step mounts; the wrapper takes the step's classes,
  `--t`, `data-fit` and `data-phase`, so a takeover or a list in the lesson looks and fits like the real one.
- `rules.html`, `privacy.html` ("Hosting"), `manifest.json`. `dev/fixtures.js` (86 fixtures; `params` for draft/staged/error) +
  `dev/index.html` harness.

## Run
- Harness (no server): `node qa/shots.mjs [filter]` → `qa/shots/<fixture>_<w>x<h>.png` (86 fixtures × 4 viewports) and a failure
  table (overflow, overlapping interactive boxes, targets < 44 px, console errors, > 40 px of paper between a height-limited
  print and the list, column content cut at the bottom, and the list rules: a cut caption row must have the "n more below" cue
  with the right count, no cue with nothing hidden, no list scrolling beside a stamp-sized print, no print under 100 px; the
  Closed Caption first and in its color; the takeovers' colors and type). Or `npx serve public` and open
  `dev/index.html?fixture=bets_eight&w=360&h=640`.
- Real server + e2e: `node qa/e2e.mjs 360x640|375x667|390x844|430x932` (four phones, a whole game; ~3 min each, one minute of it
  the C13 dead-socket wait) and `node qa/e2e.mjs 360x640 --players 8` (eight phones, one round and the scores, → `qa/e2e/<WxH>-8p/`;
  a ninth phone refused, nine captions on every list with no hidden rows at 360/390, the stolen chip changing color in place,
  "Last chip.", then the reveal's five steps at eight seats). The server is started with `TEST_HOOKS=1`.
- Neither script has been run since the Dec 29 changes (no browser was at hand): they are written for the new
  screens, fields and strings and pass `node --check`. Run both, at every size, before trusting the layout.
- `node qa/bot.mjs <ws://host> CODE Name [Name…]` fills a table with bots; `NEW` for CODE has the first one host. No browser.

## What the e2e now covers beyond the first pass
(The ink-in / push / tilt checks of earlier rounds are gone with the motion, Dec 26; the e2e now checks the print is still.) The invite QR; cache-busted scripts, styles and module imports; two Sams told apart; a copy of another player's
caption refused with the new line; "n over." count; ghost staged chips; the 24 px tray clock; two held chips placed late (R5; the
blind clock runs out once, ≤ 30 s); "Dana’s phone has gone quiet."; the merged real caption (Sam writes the card's `correct` text
in round 4 → four captions, `alsoBy`, writer points per other chip); "See the results" on the last round; the vote open (Next
disabled, no counts) → closed; Done tapped (Lee leaves, Play again seats three); a fresh phone receives the server's Gallery on
hello.

## What the round-2 e2e covers beyond the first pass
"Reconnecting…" in the strip 2.6 s after the server is killed; Lee's socket muted 60 s by the test hook → reseated on a fresh
socket in 50 s (C13); "Placed, one in hand."; the eight-player run above.

## Round 3 (Dec 25)
Fixed: REVIEW3_GAME 1 (StepBtn), REVIEW3_DESIGN M1–M4, S1, S2 ("Take a chip."), REVIEW3_ENG N2, L1 (above); the nices
REVIEW3_DESIGN N1 (step 7 tray "Placed. Waiting for Dana."), REVIEW3_GAME 3 ("a Blind Double Down") and 4 (no pressed accent once
the vote is closed). The shots harness and
the e2e count a cut row by its text, as the app does.
Green Dec 25: `npm test` 96, `node qa/shots.mjs` 228 / no failures, e2e 360×640 and 390×844 at four and eight players.

## Round 4 (Dec 26)
- **S3, the page breathing on the first bet tap** — fixed structurally, Bets and Late only (`.caps.stage`):
  1. *A rings column on every row.* Your rings (ghost while staged, filled once placed) no longer go in the meta line. Every
     bettable row's grid has a third, fixed column at its right edge — 33 px, what two 14 px rings and their gap need, 41 px
     with the column gap — there from the screen's first render and vertically centred (`CaptionRow`, `.cap-stage`), so
     staging or lifting a chip changes no row's height, ever. The caption measure is 41 px narrower on these two screens
     only; Read, Drop, Steal and the rest are untouched. Tapping the rings lifts the chip, as before.
  2. *Pinned figure.* While the list takes taps (`button.cap-tap` enabled) the figure is pinned (`flex: 0 0 <figH>`) at the
     height the first render gave it (`S.listCls.figH`, measured after `settlePrint`), so nothing else (the tray's line, a
     late chip) can move the print either. Once the bet is placed the figure is free again and takes the Place button's room.
  3. *The print at 360×640.* The narrower measure wrapped two more rows there and left the five-row round-1 print at 140 px.
     On short phones (≤ 700 px) the two betting screens set their captions in the dense metric the six-caption list already
     uses (16 px / 1.3; seven or more rows keep the compact 15 px): the round-1 print is 209 px at 360×640 (344 → 350 px at
     390×844). Fixture `bets_five` (dev) is that list.
  Proof in `qa/e2e.mjs`: Sam's Double Down goes on a two-line caption (Lee's round-1 caption is two lines at every size); the
  print's, the tray's and every row's bounding box is read before, after the first and after the second tap and must be
  identical (±1 px); the two rings must sit in the column to the right of the text; the print must be ≥ 170 px unless the
  C3 nine-row rule applies. Logged as `S3: …`; green at 360×640 (print 209 px) and 390×844 (print 350 px), four and eight players.
- **Tilt depth on layered cards**: built in Round 4, removed Dec 26 on the owner's ruling (see the Dec 26 section below).
- **REVIEW4_ENG S1 on the phone**: in the ending (steps 0–2) a non-host phone with `g.dealerAway && g.moverId === S.you` shows
  "Move on without Nick" (secondary button, `move_on`; disabled at step 2 while the vote is open, like the host's Next). E2e:
  Nick's page is closed at step 1, Sam gets the button after DEALER_AWAY_MS, Dana still sees "Waiting for Nick.", Sam moves on,
  the vote opens, Nick comes back by automatic return and is host again (`ending_host_away`, `ending_moved_on` screens).
- **No votes**: the closed line at step 2 is "No votes. Both hang in the Gallery." (two framed) / "No votes. All three hang in
  the Gallery." (three or more; `noVotesLine`). The Gallery never depended on the vote: `cc.gallery` takes `ending.framed`
  whole at the ending (`net.js rememberFromView`) and the server's `gallery` message on hello; step 3 keeps "<winner> took it."
- **N4 (how-to steps 8–11 void at 360)** measured and left as is: with the flat rule lifted for drop/steal/stolen/flip the
  print would be 206 px on step 8 and 182 px on step 11, but only ~144 px on steps 9–10 (the 44 px steal targets and the
  "Nick is choosing a chip." line take the room), so the print would come and go 8 → 9 → 11 — the blink M2 removed. Either all
  of 5–12 or none, as the reviewer said; none for now.
- Green Dec 26: `npm test` 97, `node qa/shots.mjs` 240 / no failures, e2e 360×640 and 390×844 at four and eight players.

## Dec 26: motion removed
Owner's ruling on the tilt-depth demo: "No tilt and no movement. Too distracting." The cartoon is still. `public/living.js` is
now the plain print (image, fit, `fit` event, video-card support kept for later); the ink-in, the camera
choreography, the layered bg/subject planes, the tilt code, `requestMotion` / `motionAllowed` and the `cc.motion` key are gone,
with their calls in `app.js`. The only motion left is a 240 ms opacity fade on a cartoon's first mount (`.print.appear`), none
under reduced motion. The server still sends `cartoon.living` in the view (harmless, untouched); the client never requests
`/living/*` — the e2e logs every request and asserts none, and checks the print's transform is identity 1 s and 8 s after the
deal and after a re-render. `qa/film_tilt.mjs` deleted; `qa/film.mjs` left as is (it films whatever the client shows).

Same pass, REVIEW5_DESIGN: **M2** the vote line names the others only (`S.you` filtered before
`nameOf`), "Your vote closes it." when only you are left, no "Waiting for Nick." foot for non-hosts while the vote is open,
the clock right-aligned, 20 px, tabular (`.vote-line`); e2e checks all four. **L2** `text-wrap: balance` on the
vote-list captions and the framed card. L3–L5 not taken.

## Panel build (Dec 26) — client side
Built per qa/BALLOT.md and the variants in qa/PANEL_RESULT.md; the view fields are PROTOCOL.md "Panel build (Dec 26)".
- **B2** `Stolen`: the held button is "Flip the Closed Caption" and sends `next { from: "stolen" }`; the unflipped `Flip` screen
  remains for the no-steal path.
- **B6** `Steal` (dealer): every stealable chip is a 44 px `button.chip-tap` (no overlap: 44 px apart in a run); a tap stages
  it in `S.stealStage` (per room:round); the primary "Take Sam’s chip" sends `steal`; a second tap on the staged chip clears it, another
  chip restages. `fitPlay`: on the dealer's steal
  the list gets the screen (`full-list`, "See the cartoon") whenever it would scroll, at any row count. D16: `.caps.steal li
  { overflow: clip }`.
- **B11** lobby "Nick deals first." under the seats; dealer's Read gets "Read them aloud. Then open the betting." above the button.
  **B18** `.read-dealer`: captions 22 px / 1.3, letters 15 px, figure `max-height: 40dvh` (the C3 measured rules still decide a
  short phone's long list — at 360×640 six captions go `full-list`).
- **B14** `lengthEstimate` shows `estimateMin`; the ballot's formula stands in only when the view has none (fixtures).
  **B15(b)** host lobby: QR + link + "Send the link" (`navigator.share`, text "Join my table at Closed Caption:" + the /g/
  link) or "Copy link"; guest lobby: code, one "Invite" control, seats. **B16** `lastGameLine` from `lastGame`. **D4** the lobby
  is `height: 100dvh`; `.lobby-body` scrolls, `.lobby-foot` (Start / the waiting line) stays at the foot. **D13** "Three to
  play. Eight at most."
- **B22** `inHand(g)`: the strip's right slot shows the held chip(s) + IN HAND from Placed (bets, placed) through drop, steal
  and stolen (`.strip-right` holds it beside "See the cartoon"). Late hint "Last chip. It pays one." / "Last chips. One each."
- **B23** `.cap-meta.chips { flex-basis: 100% }` — dropped chips always start their own line.
- **B24** typo prompt keeps the caption in view (`.sent-caption.asking`, doubted words `.typo` underlined in accent) and the
  prompt beneath. **D9** `tidyDraft` (spaces, first capital, closing period, curly apostrophe, the chosen fixes) for the sent
  line; an `ack` that carries `text` for the caption's cid replaces it (the server does not send one today).
- **B25** `fmtClock(s, mss)`: the writing clock (`data-fmt="mss"`) is m:ss always; tray and vote clocks stay bare.
- **Ending (B33, B30a, B31, B32b, B27, B28, B35a, D10, D12)** `endingKind(g)` maps the server's four steps to three screens:
  steps 0–1 → "The verdicts" (winner line, `“best fake”` + "fooled four" from `standings[].best`; rows in standings order with
  "30 points · fooled 9 times · framed twice" under the name, rating · title|provisional ± delta, the line; own row `li.you`), step 2 → the framed step (one framed card, or
  the vote while `voteOpen`), else the last screen. `autoAdvance` (state handler): the host's phone (or the `moverId` phone
  with `move_on`) sends `next` by itself at step 1 and at step 2 once `voteOpen === false`, once per room:game:step, so the
  closed tally is never a screen; the fade keys on the kind. Last screen: "Caption of the Night" card with by-line "Dana · 3 of
  4 votes" (votes cast; no tally for a single frame), shared → "Dana and Sam · 2 each", none → "Nick took it." (+ the no-votes
  line); Share control on the by-line (`shareFramed`, `prewarmShare` on render); foot Play again / "Nick has the deck." + Done +
  "Share the night · The Gallery" (`nightText`: four lines, only fakes quoted).
- **B34(a)** Home rating line is a link to `/rules.html#rating`; "provisional" from `career.games < 3`. **B17** Home shows
  `coverCard()` from room.js (≤ 34vh, 26vh under 700 px, tap → zoom). **B12(b)** `Join` with `roomFromPage()`: heading "Nick’s
  table.", the code static (`#code` is a `<p data-code>`), the name focused, the note; a `no_room` refusal brings the field back.
- **D1** `adoptPrint` strips `.appear` before re-appending (and `animationend` removes it on the first screen). **D3** `.btn` no longer transitions background-color. **D8** the strip reads "The chips are down." during the
  drop. **B35(d)** "That didn’t take. Try again."
- **net.js** `mergeGallery` keeps `table` and `at` (and back-fills `table` on an entry seen before).

## Owner's night (Dec 26, after playing live) — six items
1. **Answers bigger.** `.cap-text` 20 px / 1.3 on every caption list (dense ≥ 6: 18 px; the two betting screens under 700 px
   use the dense 18 px too; the nine-row compact tier under 700 px 15 → 16 px); the dealer's Read 22 px; letters 15 px (14 in
   the compact tier).
   The C3 rules keep deciding: a list that would scroll beside a stamp takes the screen with "See the cartoon"; the
   whole-list print floor is 170 px now (was 110), so no stamp is ever kept. Costs: at 360×640 the four-player bets list
   takes the screen (the print was 209 px; the e2e S3 check accepts `full-list` + "See the cartoon" there); eight players at
   360×640 on Bets/Late scroll one to two rows with the honest cue (the nine rows fit at 15 px with the old 24 px strip; the
   instruction row below took that room).
2. The real caption, unmistakable: replaced by the Dec 29 full screen.
3. **Betting clarity.** The strip on Bets and Late has two rows (`.strip.two`): the usual row (Leave · "Sam deals" · the held
   chip / See the cartoon) and `p.instruct`, the state-driven instruction in ink at 21 px (20 at ≤ 375): "Place one or two
   chips." → "One chip placed. Add one, or tap Place." → "Both chips placed. Tap Place." / "Double Down. Tap Place." /
   "Blind Double Down. Tap Place." → "Placed. Waiting for Sam."; Late: "Last chip. Place it, or pass." / "Last chips. Place
   them, or pass." / "Last chip placed. Tap Place." / "Waiting for Sam and Dana." (`betInfo`, `betLine`). The tray keeps the
   two chips, the clock and +20 s; the hint is gone. The Place button: "Place" (disabled) / "Place one chip" / "Place two
   chips". No-shift: `reserveStrip` measures every line the phase can show (`betLines`, with the full waiting list) in a
   hidden copy of the strip once per room:round:phase:viewport (`S.stripH`) and sets the strip's min-height, so a tap never
   moves the print or the list (the S3 e2e proof still passes through both taps).
4. **Leave.** `LeaveCtl` at the top-left of every in-room screen: the strip's first row on play screens, the header on the
   lobby and the ending (the title steps aside while it asks). A tap shows "Leave the table? Leave · Stay" inline for 4 s
   (`S.leaveAsk`); Leave sends `leave`, clears the seat and goes Home (`leaveTable`). Not in the How to play. The 44 px box
   reaches up into the screen's top padding (margin-top −14, −10 under 680 px where the two-row strip's gap is 10) so it
   never covers the print or the instruction; shots assert no overlap with the label, headline, clock or in-hand. The
   dealer's steal headline moved to the instruction row too, and the in-hand word hides beside "See the cartoon" at ≤ 375.
   Gallery, How to play and Rules keep their way back (‹ Back / Back / the Rules page link), verified.
5. **The steal is a moment.** On `stolen` every phone shows `StealCard` in place of the list (the wording is plain since Dec 29).
6. (The owner's "no tilt" ruling is the Dec 26 motion section above.)

## Panel round 2 (Dec 27) — client side
Built per qa/BALLOT2.md and qa/PANEL2_RESULT.md; the view fields are PROTOCOL.md "Panel round 2 (Dec 27)".
- **The strip is two rows from Bets to the flip** (`TWO_ROW`: bets, late, drop, steal, flip, closed): the instruction row carries
  `betLine` (C12 "Which one is real? Place 1 or 2 chips.", C13(a) "Last chip. 1 point if it’s on the real one.", C15
  "Placed." / "Passed." / "No chips in hand."), the drop's "The chips are down.", the dealer's steal headline,
  "The dealer, Nick, takes one chip.", the unflipped flip's wait line and "Betting is closed. Which one is real?". `reserveStrip` reserves once per round (`S.stripH`, `stripLines`) over every line
  any of those phases can show, so the strip's height — and the drawing's top edge — holds from the bets to the closed board.
  C15: on Bets/Late the label slot is "Round 3" until placed, then `waitingShort` ("Waiting for Sam and Dana." · "…Sam and 3
  more."); never "Nick deals" there (12 px at ≤ 375 beside the chip and See the cartoon).
- **C33** `pinTop` (`TOP_PIN`: read, drop, steal, flip, closed): a width-bound print with ≥ 24 px of slack pins the figure to its height
  (`.pinned-top`: the column grows, the last button / line takes `margin-top: auto`), wired to the print's `fit` event like
  `pinWrite`. Height-bound prints are untouched; Bets/Late keep the S3 pin, which **C14** now holds through the placed state
  too (the "figure is free again" branch is gone), the tray keeps its 44 px row (spent chips as ghost rings, +20 s, the clock
  at the right end) and `.btn-slot` keeps the Place button's 48 px.
- **The steal.** Dealer (C4, C9, C10): every chip named (no run-sharing on that screen), two reserved rows under the list —
  `.steal-note` (empty → "Real: the points are yours. Fake: nothing." once staged) and `.steal-slot` ("Any chip but your own.
  On the real caption it pays you." → the one button "Take Sam’s chip"); no question, no disabled button. D12: the staged chip
  keeps the owner's fill inside a ring in the dealer's color (`--ring`).
  Stolen (C2 b, C3): `StealCard` leads the screen on every phone (`.screen.stolen-card`), left-aligned under a hairline, headline
  34 px / 1.05 (30 at ≤ 375), and holds until the dealer flips; the dealer's Flip appears under it at the view's `nextAt`
  (2.5 s).
- **Write / Read / lists.** C21 placeholder and label "Write a fake caption."; C22 `firstGame(g)` (the view's flag, else
  `cc.career`) → the note under Send in round 1; C23 the sent caption leads at 20 px ink (`.sent-caption.lead`), the waiting
  line beneath at 17 px; C12 "Nick reads them aloud."; C16 THE CLOSED CAPTION · YOURS on the label line (no meta tag).
- **Lobby / Home.** C24(b): a guest's header is How to play · Gallery (`.head-links`; the host keeps Gallery); `Howto()`
  passes `returnTo: S.view ? 'game' : 'home'`; the state handler never renders under the demo — in the lobby it leaves the
  phone there, from `write` on it calls `go('game')` so `stopHowto` runs (D9). C26 `settingsLine` for guests ("2 min · Twice
  around · Standard · About 40 minutes."). C27 no `p.link` under the host's QR. C35 `coverCard().kind === 'gallery'` →
  the caption under the print, the credit in small caps, tap → Gallery (`.print.cover.remembered`).
- **Ending.** C29(a): no frame → the winner's best fake (`standings[].best` with `cartoonId`) as a `FramedCard` with `kind:
  'best'` (ink frame, label "Nick took it." in ink, by-line "Nick · fooled four", Share through `shareBest` with the night's
  text); without a `cartoonId` the headline and a lone Share stand in. C30: one Share — on the card's by-line, `shareFramed(entry,
  { text: nightText })` (the shared night: the first card only); the foot's text row is The Gallery alone. C31(a): provisional
  rows read "1,212 +12"; one footnote "Ratings are provisional for the first three games."; the tally shows `fooledPeople`.
  D2 `fmtDelta` (U+2212). D3 the by-line's dot is a `.sep` span. D8 the vote is marked in ink with "Dana · your vote". D11
  the vote screen is fixed (`.ending.vote`, the body scrolls, Next at the foot), thumbnails 28 % at ≥ 3 entries. D14 Done
  goes through `leaveTable` (clears the returning beat and its timer).
- **Harness.** `dev/index.html` forwards `leave` and `gallery` params; `shots.mjs` exempts the 4 s Leave question from the
  "hidden print needs See the cartoon" rule.
- **Known, by the rules:** at 390×844 the four-player Late still goes `full-list` with ~165 px of paper above Pass/Place —
  the whole-list print would be 158 px, under the owner's 170 px floor (C34 to cut it failed; the three-line strip reserve
  that inflated the void is gone). C29 is proven by fixture only (the e2e's game always frames).
- Gates Dec 27: `npm test` 121 · `node qa/shots.mjs` 336 / no failures · e2e 360×640 and 390×844, four and eight players, green.

### Acceptance fixes (qa/PANEL2_ACCEPTANCE.md "Findings", Dec 27)
- **F1** The print under the steal card: `renderPlay` moves the figure into the column after the card; `fitCardPrint` measures
  the room the card and the dealer's Flip slot (in the DOM from the start, hidden 2.5 s) leave, and when it is ≥ 170 px
  (`LOOSE_MIN`) sets `--card-print` and `card-print` on the screen, else the figure stays hidden. Decided once per
  room:round:viewport (`S.cardFig`, kept only once fonts are loaded). Card first and pinned; nothing moves when the Flip appears
  (the e2e holds the card top and the print box across the 2.5 s). At 360×640 the four-player card still leaves room; hidden
  only when it would not.
- **F2** `.screen.full-list:not(.two-row) .strip .message` — the wrap rule is one-row phases only (`two-row` on the screen in
  TWO_ROW phases). In a two-row phase the 4 s line (server message or refusal) takes the instruction row
  (`.instruct.message`, same size, `data-hide-at`), and the instruction returns when it goes.
- **F3** Spent hand: `max - mineKeys.length` filled, the rest ghost (one chip placed of two: ● ◯).
- **F4** `narrowWait` after the full-list decision at ≤ 375: from two names the label reads "Waiting for 2." (`data-waiting`).
- **F5** Verdicts tally: `fooledTimes` — "22 points · fooled 9 times" (once / twice / nobody).
- **F10** `shots.mjs` clears `qa/shots/` before a full (unfiltered) run.

## The reveal, rebuilt (Dec 29, owner) — client side
The contract is PROTOCOL.md "The reveal, rebuilt (Dec 29…)"; the strings are COPY.md (c). `renderPlay` maps the phases to `Flip`,
`Closed`, `Real`, `Votes`, `Scores`.
- **Colors** (`style.css` `:root`): `--closed` red, `--night` + `--gold` for the real caption only. In a list the
  Closed Caption is the first row, `li.facedown.hidden` (solid red; "Hidden. Pays 5 a chip if it’s real." while betting) then `li.facedown.turned`
  (paper, a 2 px red outline, its text; Dec 30: green read as "this is the answer"). Chips on the red block sit on a paper pill.
- **Your own caption** is never faded. On the betting screens the word "yours" stands where a chip would go; a tap on it says so.
- **The takeovers** (`.screen.takeover.cc`, `.screen.takeover.real`): the whole phone, painted by `::before`
  (the Closed Caption: paper, with the red as `::after`, which lifts off it like a blind). `--t` on the screen is
  minus the time since `phaseAt` and every animation's delay is counted from it, so a re-render or a late phone picks the moment up
  where the others are. Closed Caption: red to 1.5 s, turned by 1.85 s, text at 1.9 s, "It may be real. It may be a fake." at 2.9 s;
  no strip instruction, no print. Real: "The real caption is" to 1.7 s, then at 2 s the label, the cartoon in a gold frame and the
  caption, who picked it, "It was the Closed Caption" (`.cc-tag`) when it was. Reduced motion shows the end state.
- **`DealerNext`**: the dealer's one button. With `nextAt` in the view it is in the DOM from the start (`.appear`, hidden, its room
  kept) and shows when the server will take the tap; without it, the plain 0.5 s `StepBtn` hold. The other phones read who they
  are waiting for (`waitLine`).
- **`Closed`**: the list with every chip, the two-row strip saying "Betting is closed. Which one is real?".
- **`Votes`** (`.votes-list`): the headline names who beat the real caption, "You" first; rows by votes, the real one first on a
  tie, so whatever is above the black-and-gold row beat it and is tagged "Beat the real one" (`li.beat`).
- **`Scores`**: `.hero` (the most points this round, shared if tied), `.points-list` (round, total, and why: `pointsWhy` from
  `captions[].points` and the chips), `.next-up` (who leads, who deals next).
- **`fitType`**: the real caption, the votes and the points carry `data-fit`, stepped 0 → 5 (the votes 0 → 6) until the column fits
  (and the cartoon on the real caption keeps 200 px); at the last step the votes' sub-line and the points' reasons go. The list
  scrolls, with its cue, only if that still overflows.
- **The steal card** is plain: whose chip, off which caption, where its points go.
- Fixtures: `flip_red`, `flip`, `flip_turned_dealer`, `flip_long`, `closed*`, `real*`, `votes*`, `scores*`, and the
  eight-player `closed_eight` / `real_eight` / `votes_eight` / `scores_eight`.

## One framed a night, and the sweep (Dec 29, owner's second ruling) — client side
The contract is PROTOCOL.md "One framed a night, and the sweep's rules" and "The connection".
- **Framing.** In a round only the tag: `captions[].beat`. `endingKind`: steps 0–1 the verdicts, step 2 while `voteOpen` the vote
  ("Which one gets framed?", `ending.finalists`, two or three, `.vote-list.two` / `.three`), else the last screen ("Framed
  tonight", `ending.framed` with `votes`, `cast`, `tied`, and a line that says why when it was not an outright win). Nobody has a
  button under the vote; `autoAdvance` moves past step 1 and past the closed vote. The Gallery takes `ending.framed` alone
  (`net.js rememberFromView`). The thick frame (`.framed-card:not(.best)`) is for that one caption and nothing else.
- **Words.** "Picked" until Place is tapped, "placed" after. The steal's strip lines name the job ("The dealer, Nick, takes one
  chip."). A phone whose caption did not make it reads so on Read (`missed`).
- **Nothing scrolls in play.** `tighten` sets a list that would still scroll tighter, five steps of `data-tight`, captions never
  under 15 px; remembered in `S.listCls` and never loosened within a step. `refit` measures again when the phone is turned.
- **Back** (`nav.js`): one history entry per layer (table, side screen, enlarged cartoon). Back closes the top one; at a table it
  asks "Leave the table?" and never leaves by itself. `render()` calls `nav.sync()`; nothing else calls `pushState`.
- **The zoom** closes at every change of step or screen (`closeZoom` in `render` and `leftRoute`); the lesson waits under it.
- **The screen stays on** from the deal to the last screen (`wake.js`, `keepAwake`), where the browser has the Wake Lock.
- **An update** (`net.js staleBuild`): a page older than the server's build reloads itself once per build and tab; the table, the
  unacked messages and the draft come along in `sessionStorage` (`cc.carry`).
- **Seats.** `cc.phone` is this phone's random join token, so a join whose reply was lost does not make a second player. One seat,
  one tab: the older tab shows "This game is open in another tab." with "Use this one" (`Elsewhere`, `net.takeOver`).
- **Said aloud once** (`data-say`): on the steal card, the turned Closed Caption and the real caption the live region speaks when
  the text shows, not before. `paintTheme` gives the phone's status bar the color of the full screen.
- Fixtures: `ending_vote_two`, `ending_vote_all_yours`, `ending_night_tied`, `ending_night_novotes` (86 in all).

## Not done, and why
- **B30(a) / B33 engine halves**: the server still has four ending steps and no close → next; the client covers it (above).
  If the engine folds the steps later, `endingKind` / `autoAdvance` are the two places to change.
- REVIEW2_DESIGN 18 (every chip set on the meta line at ≤ 5 captions / ≥ 800 px): not cheap — the inline-or-wrap rule is what keeps
  six-caption lists on one screen; left as is.
- REVIEW2_DESIGN 21 ("yours" in the letter column): not done on purpose — it would drop the letter from your own row, and the
  table talks in letters ("B is obviously Sam").
- The Write screen on a square card at 390×844 now carries its slack under the skip control (≈ 250 px of paper in the sent
  state), as REVIEW2_DESIGN 9 asked; the alternative was the same paper between the drawing and the field.

## Known gaps / for the server
- og-image.png (REVIEW_DESIGN 31) not redrawn. Pinch zoom still unverified on a real iPhone.
- Video cards wired, untested (no `.mp4` in the deck).

## Dec 29, evening: the betting screen
- `BetCall` covers the step for `CALL_MS`; the chips head for the hand at `CALL_ZOOM`, and from then on taps go to the captions.
  `S.callSeen` remembers a skipped one by room, game, round and step. `aimCall` measures where the chips land after each render.
- Taps: one chip, then two; with the hand empty a tap on your own chip takes one back and a tap elsewhere moves the older chip.
- `S.capHold`: after the big chips are tapped away, captions and the hand ignore taps for half a second (a double tap).
- Fixtures: `bets_call`, `bets_open`, `bets_split`, `late_call`.
