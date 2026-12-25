# E2E report — Closed Caption integration pass (Dec 24 2026)

`node qa/e2e.mjs [WxH]` starts the real server (`node server.js`, `RESTORE_KEY=test`, `DEALER_AWAY_MS=8000`,
`FORCE_CARD_IDS=143,113`) on a free port, opens four phone contexts (Nick host, Sam, Dana, Lee; `isMobile`, touch,
dpr 2) and plays a whole game. Screenshots of every screen for every phone go to `qa/e2e/<WxH>/<nn>_<phase>_<name>.png`
(47 screens × 4 phones per size, plus the living/plain cartoon frames at 0.3 s, 1 s, 3 s, 5.5 s).

## What is tested

Setup: Home → Host (name) → room code; Sam, Dana, Lee open `/g/<CODE>` and land on Join with the code filled; seats in
join order; a fifth phone joins as `<b>Max</b> &amp;` (shown as text, no markup in the DOM) and leaves; host sets
Length = Once around and Timer = 1 min; the guests see the settings as static text; Start.

Round 1 (Nick deals, living card 143): the living cartoon is read at 0.3/1/3/5.5 s (mask on during the ink-in, gone
after; subject layer moves between 1 s and 3 s; at 5.5 s nothing runs and the hold is subject 1.07 / background 1.03);
a re-render (Sam's caption arriving) does not restart it. Nick's typo gets "Fix the spelling?" → Fix it. Dana: the field
stops at 100 (maxlength); with maxlength removed (a paste) the count turns red and Send is disabled; an exact copy of Sam's
caption is refused with "That one is taken. Try another." and the field is still there (no stuck "Sent."). Letters run
A, B, C… across the face-up captions, the face-down slot has no letter and no text, no author/real/chips in the view.
Bets: a non-dealer's `state` JSON during the bets holds no chip objects, no `ownerId`, no author, no real flag, no
face-down text, exactly one `mine`. Lee's own caption is not a tap target (a dispatched click stages nothing); Lee places
one chip, taps +20 s (clock +20 000 ms, the button disappears everywhere), places a second; Sam Double Downs ("Double
Down." hint, both chips on one key); Dana places one and holds one; Nick one. The drop; the steal ("Take a chip" / "Nick
is choosing a chip."); Nick takes Sam's chip; on all four phones the chip sits in Nick's color (computed background) and
the line "Nick takes Sam’s chip." is shown; Next holds for the 2.5 s beat. Flip; the turn-over; late chips: Nick passes,
Sam (no chips) has no Pass, Dana places. Reveal tapped through by the dealer; two of the three other players tap Bravo on
the first fake → `framed` on all phones and "Framed." shown. Scores → Next round.

Round 2 (Sam deals, plain card 113): the plain push-in at 0.3/1/3/5.5 s (camera 1 → 1.045, still at 5.5 s). Sam and
Dana tap Skip (2 of 4): a new cartoon and "The table skipped that one." Lee writes, reloads mid-round and is back in the
same seat with the same state (pid, `wrote`, cartoon, seat key unchanged, "Sent."). Dana closes her page during the
betting; 5 s later a fresh load at `/` (no code) shows "Back to room WXYZ." with a small Leave, then her betting screen.
Everyone places two chips → the flip goes straight to the reveal (no late chips).

Round 3 (Dana deals): a caption with `<b>` markup is shown as text in the list and on the reveal. Dana's page is closed
at the reading; after `DEALER_AWAY_MS` the host sees "Move on without Dana" (Sam does not); it opens the betting; Dana
returns via `/g/<CODE>` and deals on. At the scores the server is killed and started again on the same port: all four
phones restore the room from their sealed copies (same seats and scores, Nick still host, new boot id in the seal).

Round 4 (Lee deals): a second caption framed, by a different writer.

Ending: standings (4 rows, a winner); verdicts — each phone's `cc.career` has the new rating with `games: 1`, titles are
null (first game, provisional) and the row reads "1,212 +12" with no invented title; a reload during the ending does not
apply the verdict again; step 2 shows both framed captions as small prints (~36% wide) with the caption beneath, the
whole item is the vote target, own one disabled; four votes; step 3 shows the Caption of the Night framed; every phone's
Gallery holds the two frames; Play again → lobby with 4 seats and the same settings; the Gallery page; everyone leaves
(`cc.room` cleared).

At every screen: screenshot per phone; on play screens no vertical overflow and no interactive element off-screen; on
all screens no overlapping interactive elements and no target under 44 px (same checks as `qa/shots.mjs`); no console
errors on any phone (WebSocket errors while the server is down for the restart are the only ones allowed).

## Bugs found and fixed

Server / engine
- A reopened tab's first messages were silently dropped: `net.js` numbered cids from sessionStorage, which starts at 0 in
  a new tab, so the server's per-seat cid dedupe treated them as repeats (Dana's caption after coming back never arrived).
  cids are now `c_<random run>_<n>`.
- A housekeeping `tick` that changed nothing returned from `act()` before `schedule()`, dropping the room's next timer
  (e.g. a phone going off during the writing could leave the clock never ending). `act()` always reschedules now.
- The dealer-away moment was never broadcast: `dealerAway` was derived at view time, so the tick at 120 s produced no
  "change". `settle()` now keeps `game.dealerAwayNow` on the game. (Engine test added.)
- `nextDeadline` could return an overdue `tick` forever (a spin once `act` rescheduled unconditionally); ticks are now
  future-only, overdue clocks/beats still fire at once (restore). (Engine test added.)
- Rate limits added: 20 rooms per address per hour, 60 wrong-code hellos per address per 10 min, polite errors.
  (Server test added.)
- Names: 20 characters, control/zero-width characters stripped, whitespace collapsed (`E.cleanName`, used by the server);
  captions have control characters stripped before polishing. (Tests added.)
- Framed captions carry the writer's first name only (store, ending, Gallery). (Engine test added.)
- `DEALER_AWAY_MS` and `FORCE_CARD_IDS` env vars (tests only); `gameNo` added to the view.

Client
- `/g/<CODE>` did not work: `index.html` loaded `style.css`/`app.js` relatively (404 under `/g/`), and the code was read
  only from `?code=`. Absolute asset paths, `codeFromUrl()` (path or query), `joinLink()` now makes `/g/<CODE>` links.
- Automatic return to a held seat (fresh load, no code) with a short "Back to room WXYZ." beat and a Leave; a code in
  the address wins over the remembered room.
- A server refusal left an optimistic "Sent." / "Placed." on screen with no message: play screens now show the error
  line for 4 s and roll the view back to the server's copy.
- Over 100 characters was only stopped by `maxlength` (a paste could get past it): the count turns red and Send is off.
- Letters skipped one where the face-down slot sat — in the fixtures and the How-to data (the engine letters
  continuously and sends `null` for the slot); fixed at the source of the fakes.
- Ending step 2: each framed caption is a small print (36% wide) with the caption set beneath, as the Gallery does; the
  whole item is the vote target. Step 3 now shows the Caption of the Night framed (it was resolved but never shown).
- Verdict row: the title only when the server sends one (no doubled spaces); fixture titles set to real ones.
- Bravo was offered on the face-down slot before the flip (the engine refuses it); hidden until flipped.
- The flipped face-down caption did not say "yours" when it was yours; it does.
- A `message` from an earlier step (e.g. "Framed." from the reveal) was still shown on the next screen within its 4 s,
  and the framed line was shown twice on the reveal; both suppressed.
- `h()` had an `html` attribute (unused); removed, so names and captions can only ever be text nodes.
- Privacy page rewritten: no cookie sentence (the server sets none); what stays on the phone (name, seen cartoons,
  rating, framed captions, the sealed copy) and what the server keeps (framed captions with first names; anonymous
  counts); absolute links so the pages work from `/g/`.
- The test's transient "Leave" in the play strip overlapped the print at 360×640 and 375×667; replaced by the home-screen
  return beat, which touches no play layout.

## Final run

- `npm test`: 95 tests pass (55 after the integration pass, 81 after review round 1, 95 after review round 2: +14 for
  S1/S2/S3/S5/S7/S8, ENG 14 and the mute hook).
- `node qa/shots.mjs`: 140 shots, no failures.
- `node qa/e2e.mjs` at 360×640, 375×667, 390×844, 430×932: all green (47 screens each, 4 phones).
- Living cartoon frames (card 143, `qa/e2e/<WxH>/living_*.png`) reviewed by eye: the ink-in wipe is a soft diagonal at
  0.3 s, gone by 1 s with no seam; the subject layer sits on the background with no misalignment at 1 s; the push-in with
  parallax is visible at 3 s and 5.5 s; the 5.5 s frame equals the frame after a re-render. Plain card 113: plain push-in,
  still at 5.5 s.

## Remaining doubts

- The e2e shortens the dealer-away wait to 8 s (`DEALER_AWAY_MS`); the 120 s default is covered by the engine tests only.
- The rate limit keys on `x-forwarded-for`'s first entry (Render's proxy); without a trusted proxy that header is
  spoofable. The WebSocket handshake does not go through Express's `trust proxy`.
- "Done" at the ending shares `leaveRoom()` with the lobby's Leave; the e2e taps Play again first and then has everyone
  Leave from the lobby, so Done itself is not tapped (its handler is the same code).
- `Stats.joined(msg.via)`: the client never sends `via`, so the "how people joined" tally cannot distinguish link/QR/code.
- The Gallery is local to each phone; BRIEF §2 says it is "merged with the server's store when the room has one" — not
  built (pre-existing client gap, noted in CLIENT_NOTES.md). The privacy page describes what is actually done.
- Names: PROTOCOL.md said 16 characters; the reviewer asked for 20, so 20 it is (PROTOCOL updated).
- Living masks: only card 143 was inspected frame by frame here; the other 234 accepted masks rely on the pipeline's
  contact-sheet review (BRIEF §5).
- Layout, not changed: on the bets/steal/flip screens the cartoon is a fixed 26% tall and the list is pinned to the
  bottom, which leaves a large empty band on tall phones (430×932). That is the client engineer's deliberate choice so the
  list and the button never move; it reads a little empty and may be worth a look by the design reviewer.
- The e2e's cartoon timing reads are taken from Node after the `.print` appears; on a loaded machine the 0.3 s read can
  land late, in which case the ink-in check is skipped for that run (it says so in the log) rather than failing falsely.
