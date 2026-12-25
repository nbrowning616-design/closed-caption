# Client notes (Dec 24–25 2026; round 2 and round 3 fixes Dec 25)

## What exists (public/)
- `index.html` app shell. Cache-busting: every literal `__CC_BUILD__` is replaced by the server; `window.CC_BUILD` is set
  (the page keeps a server-injected value if one comes first); `style.css?v=`, `app.js?v=` and an **import map** that maps
  `/net.js`, `/living.js`, `/zoom.js`, `/gallery.js`, `/howto.js`, `/dev/fixtures.js` to their `?v=` URLs, so the plain
  relative imports inside the modules are versioned too (browsers without import maps still load the unversioned files
  under the server's `no-cache`). `#app` is not live; `#live` (visually hidden, `aria-live=polite`) carries the line of the moment.
- `style.css` the visual system (BRIEF §4). Layout root: `.figure` is elastic (`flex: 1 1 auto; min-height: 22%`), the
  `.action` column is rigid (`flex: 0 1 auto`), the caption list shrinks first and scrolls inside itself only beyond
  `56dvh` (`62dvh` when dense, ≥ 6 captions). A list that scrolls ends in a sticky, on-paper cue "2 more below" (never a fade)
  until it is scrolled to its end; "This round" on Scores the same ("4 more"). Write: the action box is at least `--write-box`
  (200 px, 212 at ≥ 800 tall) and grows with a third line of caption (the textarea autosizes 66 → 92 px, 18 px / 1.3; C1); on a
  square card `fitPlay` pins the figure to the print's height and the slack goes to a `::after` spacer under the skip control
  (REVIEW2_DESIGN 9). The screen fades only when the route/phase changes (`.enter`). Disabled primary = hairline + muted.
  Staged chips = ghost rings, filled once placed (own phone only). Stealable chips = 44 px buttons with an ink ring; the dealer's
  steal list (`.caps.steal`) spaces wrapped chip lines 22 px so the targets never overlap.
- **Measured layout (`fitPlay`, app.js)** — the decisions CSS cannot make, run after every render (and by the How to play):
  - Lists with ≥ 5 captions (≥ 4 in the demo): if the list would scroll beside a print under 200 px, the list shows whole and
    the print takes what is left (`whole-list`); if that leaves under 110 px of print, or the whole list cannot fit, the figure
    goes (`full-list`), "See the cartoon" appears in the strip (opens the zoom) and, under 700 px with ≥ 7 captions (`many`),
    rows go compact (15 px italic, 40 px). Eight players at 360×640: nine rows, no scroll, no stamp (C3).
    The decision is made once per screen and kept (`S.listCls`, keyed room:round:phase + viewport + row count), so a tap, a tick
    or a state update re-renders into the same layout and the list never jumps under the finger (REVIEW3_DESIGN M2). Two flat
    rules skip the measuring: ≥ 7 rows under 700 px → `full-list` (S1: Read gets "See the cartoon" like Bets); in the how-to under
    700 px every list step but Read → `full-list` (Read keeps the print, reveal steps keep it, no blink).
  - The honest cue (M1): a row counts as cut only when its *text* is cut (`rowBottom`: the credit / caption body, not the padding
    and rule), and the cue is due only if some text would be cut with no cue at all (the cue itself takes 24 px of the box).
    When the rows are short of the box by ≤ 24 px and the column has the room, the list is given that remainder instead
    (`rl.style.minHeight`), so four fakes at 360×640 show to the last credit with their closing rule and no cue.
  - Scores: the print shows only when ≥ 170 px tall (first the list is held at three rows to make room); it is the first thing
    to go, then the keepsake (only when the column truly cannot fit three rows of "This round" + the standings), then the list is
    given three rows and scrolls with the cue (C5, REVIEW2_GAME 1). ≥ 6 seated: compact standings; under 700 px no Round column,
    round points as "+3" after the name.
  - `settlePrint`: a print adopted from the previous screen carries its old size (figure basis ↔ print size feed back), so the
    print is zeroed and refitted before anything is measured.
- `app.js` state → screen. Strip (left slot: "Round N" / "Sam deals" / "Take a chip" for the dealer / the 4 s message line /
  "Reconnecting…" once the socket has been down 2 s; right slot: the writing clock or "See the cartoon") · figure · action.
  One sentence per beat (C7): the strip stays quiet when the body carries the line (revenge on the real caption's step, the
  quiet-dealer line while `waitLine` shows it); the flip's "The Closed Caption was the real one." is the message line on the
  late-chips screen (and on the reveal when there were no late chips) for 6 s. Chips render in the server's order, runs of one
  owner share a name; a stolen chip changes color where it sits (C2). Reveal: a fixed-height block under the print (progress,
  caption, "Sam wrote it." / "Sam wrote it. The Closed Caption." / the small-caps label THE REAL CAPTION in ink with "Sam wrote it
  too.", chips with names and "Lee’s, now Nick’s", points labelled by reason, framed line, Bravo! with the text-control
  underline); the print's frame is accent on a framed fake only and ink on the real caption (C6). Scores: keepsake (first in the
  column), the table, the "This round" list with writer, count and Bravo! (R1), "Sam deals next." (R10; `nextDealerId`,
  `lastRound` → "See the results"). Lobby: QR (`qrcode.js`, loaded on demand) of `/g/CODE?via=qr`, the link, Copy link / Invite
  (share), inline "Remove Sam / Keep" confirm, length estimate (R11) under the value column; one hairline between seats and
  settings. Home: "1,312 · Candidate" / "1,188 · provisional" (first three games) / "Rating 1,350" (settled, no title) — never a
  bare number (C9); the returning beat dims Host / Join, Leave stays live (C10). Ending: step 2 honours `voteOpen` (Next disabled,
  counts hidden, "Waiting for Sam and Dana to vote." from `players[].voted`, C14), the closed line is "Lee." / "Shared."; verdict
  rows "1,412 · Candidate +24" on one baseline; step 3 is a fixed, non-scrolling screen.
  Same-control taps are debounced 400 ms (`once(key)`); every dealer / host step button (`StepBtn`) is also disabled for 500 ms
  after a step change (`S.stepAt`, class `hold`: same look, tap refused) so a double tap never advances two steps (C12). A step
  button disabled for its own reason (the host's Next while the vote is open, R7) gets no hold, so `onTick` never re-enables it
  (REVIEW3_GAME 1). The flip line wraps in the strip beside "See the cartoon" instead of truncating (`full-list`, M4).
  The 250 ms tick runs only on screens with a clock, a timed control or a timed line (REVIEW2_ENG 12).
  `bravo {key, on}` / `skip {on}`: set, not toggle. Names: `players[].displayName` everywhere (R15); `framed[].author` as sent.
  Caption length: code points (R6). `players[].sittingOut` → read-only screens with "You deal in from the next round."
- `net.js` socket, hello (`via: qr|link|code`), outbox (a refused cid is dropped; entries older than 15 s are not replayed and
  are reported as `dropped` — a caption, bet or pass that aged out shows "That didn’t go through. Try again." for 4 s, surviving
  the next state; S10), liveness (10 s heartbeat; no server message for 40 s = dead → `close` emitted and `reconnectNow()` at
  once — C13, proven in the e2e: a socket muted by the server's `/__test/mute` is replaced and reseated after 50 s),
  a 10 s connect watchdog (a handshake stuck in CONNECTING is dropped and retried with the backoff, REVIEW3_ENG N2),
  `visibilitychange` (hidden > 5 s → fresh socket),
  `pageshow` (bfcache) and `online` reconnects, `/ping` every 5 min while in a room, `store` with an in-memory fallback when
  localStorage throws, seals older than 6 h pruned on boot, Gallery merge from the server's `gallery` message (dedupe by
  cartoonId + `norm(caption)`), career applied once per `code|gameNo|verdicts`.
- `living.js` the living cartoon (§5, retuned under RULINGS_R3 L1): ink-in 0–1.2 s (WAAPI on `mask-position`; the gradient's
  ink ends at 60 % and its feather at 66.7 % of a three-frame mask, travelling 100 % → 38 %, so the front draws across the page
  for the whole 1.2 s with a 20 % feather and no dead time); camera 1.2 → 7.0 s ease-in-out — plain cards `translate(0, 2%)
  scale(1.10)` (a 2 % drift toward the upper centre), masked cards subject `translate(0, −1.5%) scale(1.15)` with one breathe
  of ±0.4 % and background `scale(1.06)`, both about the subject centroid (cx, cy); held after 7 s (`heldTransform`, the same
  numbers the still mounts use). Nothing runs after 7 s (no rAF). The zoom shows the untransformed image.
  Proof: `node qa/film.mjs [ids]` records a 390×844 phone and writes `qa/film/card_<id>.webm` + `card_<id>_sheet.png` — the
  recorded frames at 0.4 / 1.0 / 2.5 / 5.0 / 7.5 s (timed by a film-only bar the script injects, 1 px = 10 ms) beside the
  untransformed image. Checked by eye Dec 25: masked 1090, 1132, 1007; plain 878, 1106, 1116. The print dispatches a `fit` event whenever it is sized (Write's pin listens). Asset names come from
  the view as sent (`cartoon.living.bg` / `.m` carry the hashed filenames from `living/index.json`; the client never builds them).
  `zoom.js`, `gallery.js`, `howto.js` (17 steps, every lesson line two lines at 360; your caption B is yours from the first list,
  revealed as "You wrote it." at 3 of 4, the real one at 4 of 4; the lists show whole; the first betting step waits for a tap on a
  caption, betting steps ≥ 10 s, left third of the screen = back, Back/Next in the foot, Back disabled on step 1, demo controls in
  the disabled look; the Scores step uses `fitPlay` like the real screen, so no void). Clocks are durations (`timer`, `clock`)
  that start when the step mounts (M3: 40 / 30 / 25 / 20 s on steps 5, 6, 7, 12 — never a dead "0", never the 10-s accent);
  the wrapper carries `data-phase` so `fitPlay` knows the step's phase.
- `rules.html` (Bravo: "on the reveal and on the scores", C11), `privacy.html` ("Hosting"), `manifest.json`. `dev/fixtures.js`
  (57 fixtures incl. `write_long`, `scores_four` and the eight-player set `read_eight` / `bets_eight` / `drop_eight` /
  `late_eight` / `scores_eight`; `params` for draft/staged/error) + `dev/index.html` harness.

## Run
- Harness (no server): `node qa/shots.mjs [filter]` → `qa/shots/<fixture>_<w>x<h>.png` (57 fixtures × 4 viewports) and a failure
  table (overflow, overlapping interactive boxes, targets < 44 px, console errors, > 40 px of paper between a height-limited
  print and the list, column content cut at the bottom, and the list rules: a cut caption row must have the "n more below" cue
  with the right count, no cue with nothing hidden, no list scrolling beside a stamp-sized print, no print under 100 px,
  "This round" ≥ 3 rows, no Round column at ≥ 6 seated under 700 px). Or `npx serve public` and open
  `dev/index.html?fixture=bets_eight&w=360&h=640`.
- Real server + e2e: `node qa/e2e.mjs 360x640|375x667|390x844|430x932` (four phones, a whole game; ~3 min each, one minute of it
  the C13 dead-socket wait) and `node qa/e2e.mjs 360x640 --players 8` (eight phones, one round and the scores, → `qa/e2e/<WxH>-8p/`;
  a ninth phone refused, nine captions on every list with no hidden rows at 360/390, the stolen chip changing color in place, the
  flip line on the late-chips screen, "Last chip.", eight fakes on the scores with compact standings). The server is started with
  `TEST_HOOKS=1`. Dec 25 (round 2): green at all four sizes and both eight-player sizes; `node qa/shots.mjs`: 228 shots, no
  failures; `npm test`: 95 pass.

## What the e2e now covers beyond the first pass
Paused WAAPI frames of the ink-in at 400/1200/2500/7000 ms with a pixel check (400 ms: top-left inked, bottom-right paper, ~53 %
covered; the subject at 2.5 s between 1.01 and 1.12, 1.15 at 7 s; the plain card held at 1.10 at 7.5 s); the invite QR; cache-busted scripts, styles and module imports; two Sams told apart; a copy of another player's
caption refused with the new line; "n over." count; ghost staged chips; the 24 px tray clock; no Bravo in lists; points labelled
by reason; Bravo on the reveal → framed; "Sam deals next."; the This-round list and framing from the scores screen; two held
chips placed late (R5; the blind clock runs out once, ≤ 30 s); "Dana’s phone has gone quiet."; the merged real caption (Sam
writes the card's `correct` text in round 4 → four captions, `alsoBy`, "Sam wrote it too.", writer points per other chip);
"See the results" on the last round; three frames; the vote open (Next disabled, no counts) → closed (counts, Next); Done tapped
(Lee leaves, Play again seats three); a fresh phone receives the server's Gallery on hello.

## What the round-2 e2e covers beyond the first pass
"Reconnecting…" in the strip 2.6 s after the server is killed; Lee's socket muted 60 s by the test hook → reseated on a fresh
socket in 50 s (C13); "Placed, one in hand."; the eight-player run above.

## Round 3 (Dec 25)
Fixed: REVIEW3_GAME 1 (StepBtn), REVIEW3_DESIGN M1–M4, S1, S2 ("Take a chip."), REVIEW3_ENG N2, L1 (above); the nices
REVIEW3_DESIGN N1 (step 7 tray "Placed. Waiting for Dana."), REVIEW3_GAME 3 ("a Blind Double Down") and 4 (no pressed accent once
the vote is closed). The e2e asserts the honest This-round cue at four players (empty with all four shown; at 360×640 Dana's
must be empty) and the new living timings; the shots harness and the e2e count a cut row by its text, as the app does.
Green Dec 25: `npm test` 96, `node qa/shots.mjs` 228 / no failures, e2e 360×640 and 390×844 at four and eight players.

## Not done, and why
- REVIEW2_DESIGN 18 (every chip set on the meta line at ≤ 5 captions / ≥ 800 px): not cheap — the inline-or-wrap rule is what keeps
  six-caption lists on one screen; left as is.
- REVIEW2_DESIGN 21 ("yours" in the letter column): not done on purpose — it would drop the letter from your own row, and the
  table talks in letters ("B is obviously Sam").
- The Write screen on a square card at 390×844 now carries its slack under the skip control (≈ 250 px of paper in the sent
  state), as REVIEW2_DESIGN 9 asked; the alternative was the same paper between the drawing and the field.

## Known gaps / for the server
- og-image.png (REVIEW_DESIGN 31) not redrawn. Living masks and pinch zoom still unverified on a real iPhone.
- Video cards wired, untested (no `.mp4` in the deck).
