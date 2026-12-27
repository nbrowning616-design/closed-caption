# Panel D — indie "feel" review (D_indiefeel), Dec 26

Reviewed: BRIEF §1–§4, RULINGS R1–R3, COPY.md; a fresh `node qa/e2e.mjs 390x844` run (all green) and the 54 screens × 4
phones, plus 360×640 and the two eight-player sets; `public/app.js`, `engine.js`, `public/style.css`, `public/howto.js`,
`public/gallery.js`, `public/living.js`.

The short version: the system is right (paper, one serif, hairlines, one accent, names not roles) and the engine is honest.
What is missing is timing. Almost every beat lands all at once: the reveal shows the caption, the author, the chips and
the points in the same frame; the steal is one unguarded tap on a 14 px dot; the dealer taps a Next that does nothing but
show the same list with a different button. Below, ordered by impact. Two of the proposals cut, two more cut inside them.

---

### P1. Stage the reveal: caption, then author, then the chips
Area: gameplay
Change: On each reveal step (`RevealBlock`, app.js ~930) the slots are all rendered but land in three beats within the one
tap: the caption at 0 ms; "Sam wrote it." at +900 ms; the chips line, the points and the Bravo! control at +1,600 ms
(each a 200 ms opacity fade, reduced-motion: all at once). The dealer's Next is held until the last beat has landed
(extend the C12 hold from 500 ms to 1,800 ms on `reveal:*` only). Slot heights are already reserved (M1), so nothing moves.
Why: 24–29_reveal_*: the whole answer is on screen the instant the dealer taps, so the dealer reads the caption aloud
while everyone's eyes are already on the +8. The gap between "who wrote this?" and the name is the joke's timing; right
now there is none, and the framed line and the points compete with the caption for the first glance.
Cost: S
Risk to the spirit: none

### P2. Cut the dead Next after the steal: the button is the Flip
Area: gameplay
Change: `dealerStep` case `'stolen'` calls `flipIt` directly instead of `setPhase('flip')`; the Stolen screen's held
button (app.js `Stolen`, appears after the 2.5 s hold) reads "Flip the Closed Caption". The unflipped `flip` phase
remains only for the no-steal path (`afterDrop` → flip when nothing was stealable). Tests for the stolen → flip step
update accordingly.
Why: 20_stolen_nick and 21_flip_nick are the same list, same chips, same print; the only difference is the button label.
That is one dead dealer tap per round, 8–16 per game, right at the moment the table is leaning in for the turn-over.
Cost: S
Risk to the spirit: none

### P3. The steal is staged, then taken; the whole board is in view
Area: gameplay
Change: On the dealer's steal screen a tap on a chip stages it (the chip gets the dealer's ghost ring where it sits, the
line under the list reads "Take Sam's chip?"), and the primary button "Take Sam's chip" commits (`steal {chipId}`); a
tap on another chip restages; a tap on the staged chip clears it. Each stolen chip is its own target (today a run of
two of Sam's chips is one button that always takes `gr.chips[0]`). On this screen the print gives way whenever the list
would scroll (the C3 `full-list` rule applied to `steal` for the dealer only; "See the cartoon" in the strip).
Why: 18_steal_nick: the single most consequential tap of the round lands on a 14 px dot with no confirmation and no
undo, and in 05_steal8_nick the dealer must scroll to even see the chips on H. Staging is the language the bets already
use (tap stages, the button commits), so the dealer learns nothing new. Saying the name on the button is the table theatre.
Cost: M
Risk to the spirit: none

### P4. A framed caption shares as a page with its cartoon
Area: sharing
Change: A server route `/f/<token>` (token = short hash of cartoonId + caption, from the Gallery store) renders a static
page in the system: the print with the caption set under it, "Framed · Dana · December 2026", and one button "Host a
game"; `og:image` is the cartoon, `og:title` is the caption. `gallery.js share()` sends that URL instead of `joinLink('')`.
The same Share control appears under the framed card on ending screen 3 (one framed) and 4 (Caption of the Night),
`FramedCard` in app.js.
Why: Today the share text is the caption and the link is the home page; the recipient gets a sentence with no drawing,
which is nothing. 51_ending_done_nick is the best thing the night produced, on every phone, and it has no Share. Spread
happens here or not at all: a friend who gets the frame hosts a table.
Cost: M
Risk to the spirit: low (a public page per framed caption; it is a fake, never a real caption, and it looks like the Gallery)

### P5. Scores: cut the print, let the banter list breathe
Area: design
Change: On Scores (`Scores`, app.js ~985; `fitPlay` loose-figure logic) the print is dropped on every phone; the keepsake
line ("The real caption · …") stays at the top of the column. "This round" lists the fakes sorted by chips fooled
(desc), then Bravo count, and shows the chips that fell for each one as plain dots after the by-line ("Lee wrote it
● ● ●", no names, 10 px). With the print gone the list has room for four to six rows without a "1 more" cue; the
compact-standings rules for ≥ 6 seated stay.
Why: 30_scores_sam at 390×844: a 420 px print of the cartoon the table has now looked at on six consecutive screens, and
under it the one list that is the banter moment (R1) is cut to three rows with "1 more" at a table of four. The Scores
screen is about people, not the drawing; the fooled dots are what the table is arguing about ("who fell for Omar's?").
Cost: S
Risk to the spirit: low (one screen per round without the cartoon; the keepsake keeps the round's wit on the page)

### P6. Mark a stolen chip where it sits
Area: design
Change: A stolen chip renders filled in the dealer's color with a 1 px outer ring in its original owner's color
(`.chip.stolen`, `--from`), on every list from the glide onward (Stolen, Flip, Late, Reveal chips line, demo). The
glide (C2) ends in that state instead of a plain dealer chip. The reveal's "Sam's, now Nick's" wording stays.
Why: 20_stolen_nick: after the 1.2 s glide the row reads "● NICK ● SAM ● NICK" and the stolen chip is indistinguishable
from Nick's own blind chip. Anyone who looked away for the line loses the one fact the steal produced, and it matters
for the late chips (a stolen chip on the real one pays the dealer).
Cost: S
Risk to the spirit: none

### P7. Keep the held chip in view until the last chips
Area: design
Change: From "Placed, one in hand." through the drop, steal, stolen and flip screens, the strip's right slot (empty on
those screens today) shows the player's remaining chip(s) as filled 14 px chips in their color with "in hand" in small
caps. On the Late screen the hint reads "Last chip. It pays one." / "Last chips. One each." instead of "Last chip(s)."
Why: 16_bets_placed_dana → 21_flip_dana: the held chip exists only as four words in a waiting line, then vanishes for
four screens, then a tray appears asking her to spend it. Holding back is the only strategic decision in the betting
and the phone forgets it. The +1 is the fact the late bettor needs under a 20 s clock.
Cost: S
Risk to the spirit: none

### P8. The blind-bet clock grows with the list
Area: gameplay
Change: `BETS_MS` becomes 30 s for up to five captions, plus 5 s per caption beyond five, capped at 50 s (engine.js
`openBetting`); the +20 s and the end-early-when-all-placed rule stay; the How to play copy is unchanged.
Why: 03_bets8_sam: nine captions, two of them two lines, 30 s. At a full table every round will see someone tap +20 s
before reading C, which makes the extra time the default and the control noise. Thirty seconds is right for four or five.
Cost: S
Risk to the spirit: none

### P9. Cut How to play to seven beats
Area: onboarding
Change: `howto.js` steps go from 17 to 7: (1) the cartoon and "its real caption is hidden" + write, (2) the list with the
Closed Caption, (3) blind bets, waits for your tap, Double Down shown on the second tap, (4) the drop and the steal
(Nick takes Dana's chip; the glide), (5) the flip and Sam's last chip, (6) the reveal of A with chips and points, then
Bravo and Framed on the Closed Caption, (7) the real caption and the scores line. Each beat ≥ 8 s, the betting beat waits
for the tap; Back / Next and the left-third tap stay; total ≈ 70 s. The closing card stays.
Why: Seventeen auto-advancing steps at 6–11 s each is two and a half minutes on a phone at a table that wants to start.
Nobody at the table beyond the host watches it; the host needs the shape of a round, not every line of the scoring,
which the Rules page and the reveal's labelled points ("+2 blind", "+1 late") already teach in play.
Cost: M
Risk to the spirit: none

### P10. The drop is a riffle, not a blink
Area: design
Change: In the drop beat (`Drop`, `chip-in`), chips animate in with a 40 ms stagger in list order (row by row, then chip
by chip within a row), total under 500 ms, each still the 240 ms scale-in; the 1.5 s beat is unchanged. Reduced motion:
no stagger.
Why: 17_drop_*: twelve chips appear in the same frame and read as a page refresh, not as chips landing. A 40 ms stagger is
still "all at once" to the ear but gives the eye a direction to follow down the list, which is what the next screen (the
steal) needs it to have done.
Cost: S
Risk to the spirit: none

### P11. Fold Final standings into The verdicts
Area: ending
Change: Ending step 0 and step 1 become one screen: the masthead "The verdicts", then "Lee wins." (40 px, with "4
rounds."), then the verdict rows with the points and fooled count as a muted line under the name ("30 points · 12
fooled"), the rating and delta on the right as now, the dry line beneath. Winner's row first, then by finish. Steps 2
and 3 as today; the host taps through three screens, not four.
Why: 44_ending_standings: the table already saw these totals on the last Scores screen ("See the results" is the
button that brought them here); the standings page repeats them with a Next between the table and the only new thing
of the ending, the verdict lines. One fewer host tap at the moment people are reaching for coats.
Cost: S
Risk to the spirit: low (the winner line shares a screen with the wit; keep the 40 px name so it still lands first)

### P12. Hold "Next round" for the Bravo window
Area: gameplay
Change: On Scores the dealer's "Next round" / "See the results" button appears after a 4 s hold (the `appear` pattern the
Stolen screen already uses), not the 500 ms C12 hold. Nothing else changes; the window still closes on the tap.
Why: R1 made Scores the place "where most framing will happen", and the engine closes the Bravo window at Next round. A
dealer who taps on reflex (the button is where their thumb already is from "Scores") ends the banter moment before the
table has read the list. Four seconds is less than it takes to read three fakes aloud.
Cost: S
Risk to the spirit: low (a hold is a stall if it is not visible; the button fading in at 4 s is the cue to tap)

---

## Defects (fix regardless of the vote)

1. **The print re-fades on every re-render.** `adoptPrint` re-appends the existing `.print` into the new screen's box;
   the element still carries `.appear` (`animation: fade-in 240ms … both`), and a CSS animation restarts when its node
   is re-inserted. Every tap on the bets list, every state update, fades the cartoon from 0 to 1 again. Evidence:
   `qa/e2e/390x844/11_write_sent_dana.png` and `14_bets_staged_lee.png` are captured with the print at partial opacity
   while every other element is fully inked (min luminance in the print band 106 and 126 vs ≤ 85 on every other
   capture of that card). Fix: remove `appear` on `animationend` (once) or in `adoptPrint` before the append
   (`public/app.js` ~550, `public/living.js` 44).
2. **Steal screen, eight players: chips of the cut row peek above the "1 more below" cue** (`qa/e2e/390x844-8p/05_steal8_nick.png`):
   the 44 px stealable targets carry −10 px margins, so their rings rise above the row's top and show over the sticky cue.
   Clip the list (`overflow: clip` on `.caps.steal li` or a taller cue background).
3. **Reveal, non-dealer line reads "Nick is reading."** on every reveal step (`Reveal`, app.js ~981), which is the Read
   screen's line; COPY.md has no non-dealer reveal line. Use "Nick is revealing." (or "Waiting for Nick.").

---

## Verdict

1. What it already does better than Jackbox: it trusts the table. No host screen, no announcer, no score bars sliding
   around; the dealer reads aloud, the phone is a card in the hand, and the paper system makes the captions the only
   loud thing on the page. The forced steal and the hold-back are real decisions, not button-mashing.
2. The engine's honesty shows: labelled points, names not roles, one accent with one meaning, nothing that lies about
   what a tap does.
3. Where it sags: timing. The reveal, the steal and the drop all land in one frame, and the dealer taps a Next that
   changes nothing. A magazine knows where to put the page turn; this build has the pages and not yet the turns.
4. What makes it spread: the frame. Today a shared frame is a sentence with no drawing and the ending has no Share at all.
5. The single change that matters most: P1, stage the reveal. The caption, a beat, the name, a beat, the chips. That is
   the game's joke told in the game's own timing, and it costs almost nothing.
