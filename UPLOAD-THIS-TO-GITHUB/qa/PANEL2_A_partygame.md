# Panel 2 — A, party-game design (phones-as-controllers, pacing, table talk, learnability)

Reviewed: BRIEF §1–4, RULINGS_R1/R2, COPY.md, CLIENT_NOTES "Owner's night", qa/round1/PANEL_RESULT.md and BALLOT.md (nothing
below re-proposes B4, B5, B8, B13, B21 or B26); the e2e sets from today 22:09 in qa/e2e/390x844 (54 screens × 4 phones),
qa/e2e/360x640, qa/e2e/390x844-8p and 360x640-8p; public/app.js, engine.js, public/style.css, public/howto.js,
public/gallery.js. I played it as the sixth phone at a table on a Saturday night, a guest who arrived by link, and as a
first-time dealer.

The owner's five asks from his night are built and they work: the type is readable across the table, the real caption cannot
be mistaken, the betting tells you what to do, Leave is everywhere, and the steal has a card. What is still missing is the
one thing the card cannot supply: a reason for the victim to mind. That is proposal 1, and the next four are the rest of the
steal. Ordered by what the table would feel first.

### P1. Cut the +1 consolation for a stolen chip
Area: gameplay
Change: engine.js `scoreRound`: a chip stolen off a fake no longer pays its original owner `+1 returned` (the `returned` branch
goes; the writer's +2 for the chip stays; a stolen chip on the real caption still pays the dealer as built). `WHY.returned` /
`consolation` leave app.js; the reveal's points line and the Scores by-line lose nothing else; rules.html "The steal" and the
How to play's beat 4 note drop the consolation sentence; tests updated. BRIEF §2.5's consolation number is the only rule
touched, and it is a scoring number proposed with a reason from play, as the ground rules allow.
Why: In the round-1 e2e (360x640/31_scores_nick) the dealer stole Sam's chip off Dana's fake and the Scores read Nick 0, Sam +7
with "+1 returned" — the steal paid the victim. The face-down slot is a fake in ~85% of rounds and the dealer's steal lands on
a fake most of the time, so being robbed is usually a gift, which is exactly why the steal "delivers no real banter or
controversy": the table knows it is harmless. With the consolation gone a chip on a fake is worth zero whether it stays or
goes, a chip on the real one is a real loss, and the victim has to wait for the reveal to learn which — that wait is the
grudge. It also removes one points-reason from the reveal line.
Cost: S
Risk to the spirit: none

### P2. Let the table watch the dealer choose: "Nick is eyeing Sam's chip."
Area: gameplay
Change: On the dealer's steal screen, staging a chip (B6, `S.stealStage`) also sends `steal_eye {chipId}` (idempotent, no ack
needed; cleared by `steal` or by staging another). engine.js keeps `game.eye` during `steal` only and the view carries it to
every phone. Non-dealer phones draw the eyed chip as the dealer's ghost ring where it sits (the same ring the dealer sees in
20_steal_staged_nick) and put the line in the strip's instruction row, in ink at the betting size: "Nick is choosing a
chip." → "Nick is eyeing Sam's chip." (on Sam's phone: "Nick is eyeing your chip."). The muted foot line goes (C7: not twice).
Nothing is committed until the dealer's button, as now.
Why: 19_steal_sam: the other five phones show a frozen board and "Nick is choosing a chip." in 15 px muted at the very foot;
the one beat of the round where the table should be shouting "don't you dare" is silent. A visible threat before the deed
is what makes a steal a steal at a real table — the victim gets to protest, the dealer gets to enjoy it, and sometimes
changes their mind. This is the social sting the card alone cannot produce.
Cost: M
Risk to the spirit: none (a ghost ring and one sentence; no motion, no sound)

### P3. The steal card leads the screen; the print steps back
Area: design
Change: `StealCard` renders at the top of the action column with the figure under it, not under a full-height print: the
headline ("Nick took your chip.") at 28 px directly below the strip, then the caption it sat on, then the line; the print
takes what is left (it may drop to the 170 px floor; on 360×640 it goes and "See the cartoon" shows). The 4 s hold and
`data-hide-at` stay. The dealer's Flip button keeps its place at the foot.
Why: 21_stolen_card_sam at 390×844 and 360×640: the victim's phone shows the same monster-and-bed print for the sixth
consecutive screen, centred in 1,000 px of paper, and the sentence that is supposed to piss someone off sits at the bottom
edge in the thumb's shadow. The card is the moment; the print has had five screens.
Cost: S
Risk to the spirit: none

### P4. Say what the chip is worth, before and after
Area: copy
Change: Two strings. Dealer's steal screen, the body line before anything is staged (app.js `Steal`, now "Any chip but your
own."): "Any chip but your own. On the real caption it pays you." Victim's steal card: a second line between the caption and
the dry line, in ink, by the chip: "If that one is real, those two points are Nick's now." (face-down: "those five points";
late chip: "that point"). The dry rotating line stays third. COPY.md updated.
Why: A first-time dealer (12_read_nick → 19_steal_nick) is told to choose an enemy with no idea what the chip does for them;
a first-time victim is told "Let it go. Or don't." with no idea what was lost. The stakes are the controversy: the sentence
turns the flip and the real caption's reveal into "was it Sam's two points?" for the whole table.
Cost: S
Risk to the spirit: none

### P5. Steal lines that remember: "Again." and "Payback."
Area: copy
Change: engine.js `takeChip` appends `{round, dealerId, fromId}` to `game.steals` (per game; in the view). `stealLine` picks
by history before the rotating pool: the same dealer taking from the same victim twice tonight → victim "Nick took your chip.
Again." / table "Nick, again. Sam, again."; a victim taking from the dealer who robbed them earlier → table "Sam takes
Nick's chip. Payback." / victim "You had this coming."; a third time from the same victim → "Nick has a type." (moved from
the random pool to this slot). Otherwise the rotating lines as built. Six to eight new lines in the house voice, no
exclamation marks.
Why: The rotating lines are good but memoryless; a grudge is the one thing a table of six carries from round to round and the
copy should know it. "Again" and "Payback" are the lines people will say out loud anyway — the phone saying them first is
the Office trick of sneaking the joke in. Cheap because the history is three fields.
Cost: S
Risk to the spirit: none

### P6. The betting instruction names the goal
Area: copy
Change: `betLine`, nothing staged, blind bets: "Place one or two chips." → "Which one is real? Place one or two chips." (the
first sentence drops once a chip is staged, as the state lines take over). Late: "Last chip. Place it, or pass." stays.
`betLines` and COPY.md updated; the reserved strip height already allows two lines.
Why: 13_bets_sam: the built instruction tells a first-time guest what to do with the chips but not what they are for; at a
table the dealer answers "on the one you think is real" every first round. The owner asked that betting be plain; the goal
is the plain part.
Cost: S
Risk to the spirit: none

### P7. First game, first round: one line under the field
Area: onboarding
Change: On Write, when this phone has no games (`cc.career` absent or `games === 0`) and `g.round === 1`, one note in the hint
style under the Send button, above the skip control: "Make it sound like the real one. The table bets on it." Gone from
round 2 and for any phone with a game behind it. Not in the How to play.
Why: 07_write_dana: "Write the caption." and a field. A guest who arrived by link two minutes ago and skipped How to play (they
all do) writes a joke, not a plausible caption, and loses the only round that decides whether they ask to play again. The
whole game is in that sentence and nothing in play says it.
Cost: S
Risk to the spirit: none

### P8. The guest lobby teaches while it waits
Area: onboarding
Change: On a guest's lobby (`Lobby()` when `!hostMe`), for a phone with no games, three short lines in the note style under the
seats, above the settings: "Everyone sees the same cartoon. / Everyone writes a fake caption. / The real one hides among
them. Bet on it." Phones with a game behind them see the lobby as built. Falls away at Start.
Why: 04_lobby_sam: a guest waits two to five minutes on a screen whose only content is four names and three settings they
cannot touch — the one idle stretch of the night, spent on nothing, right before the one round that needs them to know the
idea. Three declaratives, no "how to", in the house voice.
Cost: S
Risk to the spirit: low (words on the lobby; keep it to three lines and first-game phones)

### P9. The reveal carries the letter
Area: design
Change: `RevealBlock`: the progress line reads "C · 4 of 5" (the caption's letter, a middle dot, the count) for lettered
captions and "The Closed Caption · 1 of 5" for the one that was face-down; the fake's "Nick wrote it. The Closed Caption."
sentence then drops its second half (C7: not twice). Same small-caps style, no new slot.
Why: The table talks in letters ("B is obviously Sam", the reason REVIEW2_DESIGN 21 was declined) and the betting and
steal screens are lettered, but at the reveal (27_reveal_1_nick) the letter is gone, so "who had C?" has to be worked out
from the chips line while the dealer is already reading the caption. One token restores the thread the whole round was
talking in.
Cost: S
Risk to the spirit: none

### P10. One-line instruction on Bets and Late; cut "Nick deals" there
Area: design
Change: On Bets and Late the strip's instruction row is one line by construction: the placed state reads "Placed." and the
waiting list moves to the strip's label slot in place of "Nick deals" ("Waiting for Sam and Dana." in the small caps the
label uses, truncating to "Waiting for Sam and 3 more." past two names). `betLines` then reserves one line (two at 360 for
"One chip placed. Add another, or tap Place." only), and `reserveStrip` shrinks accordingly.
Why: 360x640/13_bets_sam: an 80 px blank band sits between "Place one or two chips." and the chips because the strip reserves
room for "Placed. Waiting for Nick, Dana and Lee." on two lines (CLIENT_NOTES 3); on the small phone that band is the print.
"Nick deals" is noise during the bets (the dealer is irrelevant until the steal) and the names are the one thing worth that
slot once you have placed.
Cost: S
Risk to the spirit: none

### P11. Cut the printed URL under the host's QR
Area: lobby
Change: The host lobby's `p.link` ("closed-caption.onrender.com/g/RKXW") goes; the QR, the big code and "Send the link" /
"Copy link" stay. Nothing else moves.
Why: 04_lobby_nick: three ways to say the same address stacked in the top half of the screen. Nobody types a 35-character
URL across a table; a remote friend on a call is told the four letters and taps Join. One less line on the one screen that
still scrolls at five seats.
Cost: S
Risk to the spirit: none

### P12. "You deal next." on the next dealer's phone
Area: copy
Change: Scores (`Scores()`): the `deals-next` line reads "You deal next." on the phone of `nextDealerId(g)` (others keep "Sam
deals next."). The next deal's Read screen is unchanged (B11's hint already does the rest).
Why: 31_scores_sam: Sam is told in the third person, in muted 17 px, that a job is about to land on him; at a table of six
he is talking, and the first he knows is a button he has never seen. Second person on the one phone that needs it costs a
word.
Cost: S
Risk to the spirit: none

### P13. Nothing framed tonight: the winner's best fake closes the show
Area: ending
Change: On the final ending screen when `framed.length === 0` (today: "Nick took it." over a half-empty screen), show the
winner's best fake as a card: the print with an ink frame (not accent — it was not framed), the caption beneath, by-line
"Nick · fooled four" (from `ending.standings[].best`, B32(b), which the engine already sends), and Share (share.js renders
the same PNG with the credit "Nick · December 26 · with Sam, Dana and Lee. Closed Caption." — never "Framed at"). "Nick took
it." becomes the small-caps label over the card. Play again / Done / Share the night unchanged.
Why: At a table of six or more, framing needs a majority of five or seven, and many nights end with no frame — then the last
screen, the one that decides whether anyone shares anything, is a name and a blank. The night's best lie with its drawing is
what people photograph anyway; sharing it is how the next table starts. The Gallery stays framed-only.
Cost: M
Risk to the spirit: low (a non-framed fake leaves the phone with a print; the ink frame and the "fooled four" credit keep it
honest about what it is)

---

## Defects (fixed regardless)

1. 360×640, four captions, Bets (360x640/13_bets_sam): the print is dropped while ~240 px of paper sits empty between the
   list and Place; the whole-list measurement is made before the list's height settles, or against the reserved strip, and
   the result is cached (`S.listCls`), so the stamp decision is wrong for the whole phase. Same phase at 390×844 keeps a
   520 px print.
2. Verdict deltas use hyphen-minus ("provisional -4", 46_ending_verdicts_sam); the house numbers want U+2212 "−4" (and
   `nightText` / share strings the same).
3. Final screen by-line (51_ending_done_sam): the middle dot before SHARE sits below the baseline — the `::before` dot on
   `.framed-card .by.with-share .btn-text` inherits the control's −6 px margin.
4. Eight-player Scores (390x844-8p/10_scores8_nick): the "4 more" cue's paper band slices the fifth row's by-line through
   the glyphs ("MIA WROTE IT" cut horizontally); clip the list at the last whole by-line above the cue, or give the cue a
   band tall enough to cover a cut row.
5. Non-dealer Steal screen (19_steal_sam): the print sits ~45 px lower than on the neighbouring screens (18_drop_sam,
   22_stolen_sam) — the figure centres in its slack on this phase only; the print should hold its position so nothing jumps
   between the drop, the steal and the stolen beat.
6. Write placeholder: app.js says "Write the caption."; COPY.md's row says "Your caption". Keep the app's and fix COPY.md.

---

## Verdict

What it already does better than Jackbox-style party games: it trusts the table. No host screen, no announcer, no sound,
one dealer reading aloud from paper-coloured phones, and the joke is left to the players' sentences — the rising-order
reveal, the real caption set apart, the Bravo list on Scores and the framed print that leaves the phone give a table of
six more to argue about per round than anything with a timer bar and a laugh track, and it looks like something adults
would keep on their phone. The one change that matters most is P1 with P2 behind it: stop paying the victim and let the
table watch the dealer choose — the steal becomes a threat with a cost, and the rest of the night's talk follows from it.
