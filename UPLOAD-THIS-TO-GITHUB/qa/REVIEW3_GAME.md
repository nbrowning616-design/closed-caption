# Closed Caption — game design and humor review, round 3 (release gate)

Reviewer: independent (party-game design, dry-humor editing). Scope: verify REVIEW2_GAME's must and shoulds 2–9 against
RULINGS_R2 (C4, C5, C7, C8, C11, C14, S4); hunt for new must-level defects only.
Read: public/app.js, public/howto.js, public/rules.html, public/verdicts.js, engine.js (endWriting → endGame, bravo,
endingNext), cards.json. Ran: `node qa/e2e.mjs 375x667` myself (51 screens; **1 assertion failed**, see finding 1),
`node --test test/` 95/95, and stepped the How to play demo by hand at 375×667 (18 steps, no console errors, no overflow
on any step). Spot-checked 40 verdict lines (won 48 / last 47 / provisional 61: all read; lint for length ≤ 90, straight
apostrophes, exclamation marks, duplicates, motif counts) and 30 captions from ids 400–699 (every sixth card, each read
against its image on contact sheets).

## Verification of REVIEW2_GAME findings

| # | Finding | Status | Evidence |
|---|---------|--------|----------|
| 1 (must) | Scores blank band at 360×640 / 375×667; keepsake lost | **Fixed** | `qa/e2e/375x667/30_scores_dana.png`, `_nick`, `38_scores2_nick`, `43_scores4_nick`: "THE REAL CAPTION · Same time tomorrow. No peeking." at the top of the column, standings directly under, "This round" list, "Sam deals next.", button/wait line; slack falls under the button. Code: keepsake is a child of `.action` (`app.js:462–466`), `.no-print .action { justify-content: flex-start }` (`style.css:198`), drop threshold 170 px (`app.js:158,181`), keepsake removed only when the column is truly squeezed (`app.js:213`). |
| 2 | rules.html teaches the pre-R1 Bravo window | **Fixed** | `rules.html:41` and `COPY.md:29`: "Once a fake is revealed, and until the next deal, you can give it a Bravo — on the reveal and on the scores." |
| 3 | "Waiting for Sam and Dana to vote." could never show | **Fixed** | `engine.js:779` sends `players[].voted` while the vote is open; `app.js:966–967, 981` names who is left. e2e asserts "to vote." on the screen. |
| 4 | Strip line duplicates the body; flip line lost in the beat | **Fixed** | `29_reveal_4_nick.png`: strip "NICK DEALS", body "Nobody found it. / +4 you, revenge" — once. `39_dealer_away_sam.png`: strip "Dana's phone has gone quiet.", body "Dana is reading." — once (`app.js:309–314`). `23_late_sam.png`: "The Closed Caption was the real one." is the strip line on the late-chips screen (`app.js:398–410`, 6 s). |
| 5 | Bravo! had no text-control affordance | **Fixed** | `style.css:320` hairline underline on `.bravo .w`; on Scores it sits in its own column apart from "NICK WROTE IT" (`30_scores_dana.png`). |
| 6 | Demo never reveals your own caption; "Someone wrote it" | **Fixed** | `howto.js:21–39`: B carries `authorId: YOU` from the first list; stage 6 reveals it. Stepped: step 15 "Your fake. Nobody fell for it. That happens." shows "3 OF 4 … You wrote it. Nobody fell for it."; step 17 scores list reads "YOU WROTE IT". Last step is "That's it." with Host a game / Back — no void. |
| 7 | Verdict lines asserting unchecked counts | **Fixed** | All seven rewrites present verbatim (won 9, 24, 47; last 4, 13, 25; b0 line now "Backed the fakes all night. Loyal to the wrong people."). |
| 8 | Verdict cuts (duplicates, borrowed jokes, sports stock, motifs) | **Fixed** | "margin visible from the kitchen" now only in `won`; "Rating pending. The committee is still eating." (provisional 20); no '72 Dolphins / Washington Generals / national anthem. Lint: ride home 2, drive home 0, wedding 7, crossword 5, dog 5, group chat 4 — all within the rulings; no line over 90 chars, no straight apostrophes, no exclamation marks, no duplicate lines across pools. |
| 9 | Caption cuts #860, #868, #992 | **Fixed** | `cards.json`: #860 "Nobody at this bar is in this time zone." · #868 "Your grandfather called this the test pattern." · #992 "Ticket closed. Root cause: shark." |
| 10–13 (nice) | Closed Caption named on reveal; ending step-3 echo; verdict separator; held-back chip | Fixed | `app.js:866` " The Closed Caption."; `app.js:969–970` "Nick." under the masthead (`47_ending_voted_nick.png`); `app.js:956` " · Master "; `16_bets_placed_dana.png` "Placed, one in hand. Waiting for Nick." |
| 14 (nice) | Missing tests | Fixed | 95 tests (was 81); S5 cases present and green. |

## New findings

### 1. MUST — The host's Next comes alive 500 ms into an open Caption of the Night vote (regression from C12)
Evidence: my e2e run fails `the host’s Next is disabled while the vote is open` (`qa/e2e.mjs:971`), the one red
assertion in 51 screens. Cause: `app.js:73–75` `StepBtn` merges `holdAttrs(g)` into the attributes *even when the caller
passed `disabled: true`*. `holdAttrs` adds `data-enable-at = stepAt + 500`, and `onTick` (`app.js:263–265`) then does
`el.disabled = false` on that element — it cannot tell a C12 hold from an R7 "the vote is open" disable. From 0.5 s after
the step opens until the first vote arrives (a state update re-renders the button without `data-enable-at`), the host sees
a live primary **Next**. Tapping it gets the server's refusal "The vote is still open." as an error line. That is R7
broken on the phone the room looks to ("is it my turn to tap?") at the one moment the rulings said the host must wait,
and it sits exactly where the ending's rhythm is weakest: a 45 s window with nothing to do but vote.
Fix (two lines): in `StepBtn`, do not apply the hold when the button is disabled for its own reason —
`const hold = attrs.disabled ? {} : holdAttrs(g); return Primary(label, onclick, Object.assign({}, attrs, hold, attrs.disabled ? { disabled: true } : {}));`
— then rerun `node qa/e2e.mjs 375x667` (and one other size) and confirm 0 failures. Optionally make `onTick` only
enable elements that still carry the `hold` class, so no future caller trips the same wire.

### 2. SHOULD — Two verdict lines that misstate how the game works
- `last` 38: "Finished last and wrote the one fake the winner stole. Partial credit." Nobody steals a fake; the dealer
  steals a *chip*. A new player will ask what stealing a fake means. → "Finished last and wrote the one fake the
  winner fell for. Partial credit."
- `won` 10: "Won, and read your own fakes aloud twice. We heard." Only the dealer reads, so a winner reads their own
  fake at most once a night per deal, and never "twice" at a table of 4+ with Once around. Same unchecked-count flavour
  REVIEW2 §7 cut. → "Won, and laughed at your own fake before it was read. We heard."

### 3. NICE — Demo lesson line truncates the term it is teaching
`howto.js` step 6: "Both on one caption: a Double Down. Both on the Closed Caption: Blind." The term is "Blind Double
Down" (BRIEF §2.4, rules.html). → "Both on one caption: a Double Down. On the Closed Caption: a Blind Double Down."
(fits two lines at 360 px).

### 4. NICE — The vote screen uses the accent for two meanings once the vote closes
`47_ending_voted_nick.png`: the winner's print is accent-framed *and* the caption I voted for is set in accent
(`aria-pressed`), so two different items glow. C6 says one accent, one meaning. → once `closed`, drop the pressed
styling and let the frame alone mark the winner.

## Rule fidelity, re-checked where round 2 changed code
S8 `pruneGone` runs after the next dealer is chosen and recomputes `dealerSeat` (`engine.js:598–610`): laps and the deal
order survive a departure. `scoreRound` (465–488) is unchanged and still matches BRIEF §2 as amended (R3 merged writer,
R4 revenge by *placer*, stolen chip pays the dealer with status carried, +1 returned only off a fake). Bravo window
(506–517) and framing majority over active players minus the writer (520–529) hold; the Scores list hides the control
on your own fake and shows the count only (`app.js:910`). The demo's arithmetic is right (Dana +4 for two chips incl.
the late one; Nick's stolen chip on the real one +2 with nothing back to Dana; no revenge; 4/4/2/2).

## Humor sample
Captions 400–699 (30 read against their images: 400, 409, 418, 426, 433, 439, 445, 450, 455, 460, 465, 470, 475, 480,
485, 490, 495, 502, 507, 513, 518, 525, 531, 538, 548, 553, 558, 563, 695, 698): every one fits its drawing, none
explains the joke, none borrows a phrase, no exclamation marks. Best of the sample: #418 "I'll just finish this and go."
(the man standing in the pint), #439 "There's a chapter for this. Nobody's ever needed it." (the coin on its edge),
#495 "Perfect. Same for me.", #507 "It's not destiny. It's rust." Nothing would embarrass the game.
Verdicts: the three pools read in the house voice; the one line I would not want a winner to see is `won` 10 (finding 2).

## Verdict
NOT YET — one two-line regression: the host's Next re-enables itself half a second into the Caption of the Night vote
(R7), caught by the project's own e2e, which currently fails; fix `StepBtn`, rerun the e2e green, and this ships.
