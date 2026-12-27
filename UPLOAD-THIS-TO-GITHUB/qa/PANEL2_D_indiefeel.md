# Panel D, round 2 — indie "feel" review (D_indiefeel), Dec 26 evening

Reviewed: BRIEF §1–§4, RULINGS R1/R2, COPY.md, qa/round1/PANEL_RESULT.md and BALLOT.md (so nothing below re-proposes B4, B5,
B8, B13, B21, B26), CLIENT_NOTES "Owner's night"; today's qa/e2e/390x844 set (142 screens, 22:09 today, read in order, not
re-run), 390x844-8p, 360x640 and 360x640-8p; public/app.js (renderPlay, fitPlay, Steal/StealCard/Stolen, RevealBlock,
Scores, Ending, Home, Lobby, Write), engine.js (steal, scoreRound, revealNext, checkFramed, timers), style.css, howto.js.

The short version. Round 1 fixed the structure: the steal is staged, the stolen-to-flip dead tap is gone, the reveal runs
in rising order, Scores lost its print, the first screen has a drawing. The owner's night fixed the type. What is left is
the second layer of feel: things that move when they should hold (the print grows the instant you tap Place; the print
drops 125 px when the steal card lands and climbs back when it leaves), things that are small when they are the only
thing to do (Bravo! is 13 px text in a 44 px slot in the middle of empty paper), the cartoon hiding while 200 px of paper
sits empty, and the one sentence the steal still does not say: who it actually hurt. Ten proposals, two of them cuts.

---

### P1. Say who found the real caption, and who took it from them
Area: gameplay
Change: Two homes for one fact. (a) Reveal, the real caption's step: under THE REAL CAPTION, a line in ink replaces the
muted "Nobody found it." slot on every outcome: "Dana found it." / "Dana and Lee found it." / "Nobody found it. Nick takes
four." / and when a stolen chip sits on it: "Sam found it. Nick took the chip." — the points line then reads "+2 Nick,
Sam's chip" instead of "+2 Nick, blind". (b) Scores keepsake: the same sentence as a small-caps by-line under the real
caption ("DANA FOUND IT" / "SAM FOUND IT · NICK TOOK THE CHIP" / "NOBODY FOUND IT · NICK TAKES FOUR"). `RevealBlock`,
`renderPlay` keepsake; engine already carries `stolen`, `fromId`, `points[].why`.
Why: 29_reveal_3 and 31_scores: the by-line "STOLEN FROM SAM" appears on the fake Dana wrote — where the steal *paid Sam
+1* — and is absent from the real caption, the only place a steal costs anyone anything (engine `scoreRound`: a stolen chip
on a fake returns one; on the real one the victim gets nothing). The sting the owner asked for exists in the rules and is
unnamed on the screen; 31_scores also never says who found the real caption, which is the first thing the table asks.
Cost: S
Risk to the spirit: none

### P2. The victim's phone looks like the victim's phone
Area: design
Change: `StealCard` role `victim` only: the print gives way for the 4 s (the figure collapses as it does for a full list),
the headline goes 40 px ("Nick took your chip."), the caption it sat on at 24 px, and under it the chip itself: a 24 px disc
in the *dealer's* color with the victim's small-caps name struck through beside it ("SAM" → shown as ~~SAM~~ NICK), then
the dry line. Table and dealer cards stay as built. On every role the figure is pinned for the card's 4 s so the print does
not move when the card lands or leaves (today's `.steal-card` sits in a column that re-centers the print).
Why: 21_stolen_card_sam vs 21_stolen_card_dana: the victim's screen is the table's screen with one pronoun changed, and the
print takes two-thirds of both; measured, the print drops from y 85 to y 212 when the card arrives and jumps back when the
list returns (21 vs 22_stolen_sam) — the moment meant to land as a jab lands as a layout hiccup. A phone that looks
different in Sam's hand is what makes the table turn to Sam.
Cost: M
Risk to the spirit: low (one screen, one role, 4 s; no motion beyond the existing fade; the strike-through is typographic)

### P3. Bravo! is a button on the reveal
Area: design
Change: On the reveal step `Bravo(c)` renders as a hairline-outline secondary button (48 px tall, max-width 14 em, centered,
small caps "Bravo!") in the block's `.foot` slot, not 13 px underlined text; pressed: accent outline and the count inside
("Bravo! · 2"). Non-dealer phones: the button sits where "Nick is revealing." is, the wait line moves above it in the
reserved slot. The dealer's phone keeps Next as the only solid button. Scores keeps the text control (it is a list).
Why: 25–29_reveal_*: for five taps of the dealer's the only thing a guest can do is Bravo!, and it is the smallest text on
the screen, floating in 180 px of paper between the points and the wait line (25_reveal_0_dana). Framing needs a majority
of the table to find and press it inside the dealer's rhythm; at a first table nobody does, and the Gallery stays empty.
Cost: S
Risk to the spirit: none (one secondary button; the primary stays the dealer's)

### P4. Teach in the lobby wait
Area: onboarding
Change: Guest lobby (`Lobby()` when `!hostMe`), in the empty lower half under the settings: a block in the prose style,
three sentences, shown while this phone's `career.games < 3` — "Everyone sees the same cartoon and writes a fake caption.
Nick reads them all; the real one is hidden among them. Bet on the real one. Writers score when you fall for theirs." —
and under it the text control "How to play" (the lobby header gets it beside Gallery for every phone). From a room the
demo's Back and its end card return to the lobby (`Head` back = 'game', as the Gallery already does) and the end card's
"Host a game" reads "Back to the table".
Why: 04_lobby_dana: a first-time guest spends two to five minutes on a screen whose bottom 40% is paper and whose only link
is the Gallery ("Nothing framed yet."); the How to play — the thing built for exactly this guest — is unreachable from the
room, and the next thing they see is a cartoon, a clock and "Write the caption." (07_write_dana).
Cost: S
Risk to the spirit: low (prose in the house voice, gone after three games)

### P5. Cut the jump on Place: nothing moves until the phase does
Area: design
Change: Remove the "figure is free again" branch in `fitPlay` (the S3 comment, app.js ~328): the figure stays pinned at
`mem.figH` through the whole bets/late phase, placed or not. The tray keeps its row after Place — the two chips drawn as
ghost rings (spent), the clock, no +20 s — so the row's height is constant; "Placed. Waiting for Nick." in the strip is
the only change. Same on Late.
Why: Measured on 13_bets_dana → 17_bets_placed_dana: the print grows 235 → 297 px and the list drops 62 px in the frame
after the tap. The one tap that commits a bet is the one where the eye wants to check the chip is where it was put, and
the list moves out from under it. The no-shift rule the strip already obeys should cover the whole screen.
Cost: S
Risk to the spirit: none

### P6. Cut the 170 px print floor: hide the cartoon only when the list would scroll
Area: design
Change: In `fitPlay` (the `whole-list` branch, app.js ~313) drop the `h2 < LOOSE_MIN` test: when the whole list fits with
the print at any height ≥ 90 px, keep `whole-list` and let the print take what is left; `full-list` + "See the cartoon"
only when the list would still scroll with no print at all. Scores (`.loose`, C5) keeps its own rule.
Why: 360x640/13_bets_dana: four captions, the print hidden, ~230 px of empty paper between the list and Place.
390x844/24_late_dana: ~210 px empty above Pass/Place, no cartoon. 390x844-8p/02_read8_nick and 06_stolen8_nick: ~200 px
empty under the list. "No stamp" was the right instinct against a 110 px thumbnail beside a scrolling list; it is the
wrong outcome when the alternative is a blank band and a text link to the thing the game is about.
Cost: S
Risk to the spirit: none

### P7. The staged steal names the stakes
Area: copy
Change: Dealer's steal screen, staged state (`Steal()`, the `Line` under the list): "Take Sam's chip?" becomes two short
lines — "Take Sam's chip?" and, in muted, "Real: the points are yours. Fake: Sam gets one back." The button stays "Take
Sam's chip". Unstaged stays "Any chip but your own."
Why: 20_steal_staged_nick: the dealer is choosing an enemy with no idea what the choice does; the rule (engine
`scoreRound`: +2/+5 to the dealer if the chip sits on the real one, +1 back to the victim if not) is the whole reason to
pick one chip over another, and today it is first met on the reveal.
Cost: S
Risk to the spirit: none

### P8. The last chip says what it is worth
Area: copy
Change: Late strip instruction (`betLine`): "Last chip. Place it, or pass." → "Last chip. One point now. Place it, or
pass." and "Last chips. One point each now. Place them, or pass." Staged and placed lines unchanged.
Why: 24_late_dana: the held chip was worth +2 a minute ago and is worth +1 now; nothing on the screen says so, and B22's
"It pays one." was lost in the Dec 26 rewrite. The decision the phase exists for needs its one number.
Cost: S
Risk to the spirit: none

### P9. "You deal" on the dealer's own phone
Area: copy
Change: Strip label `${dealerName()} deals` → "You deal" when `isDealer()`; Scores "Sam deals next." → "You deal next." in
ink on Sam's phone (`Scores()`, `deals-next`); Lobby "Nick deals first." → "You deal first." on Nick's.
Why: 19_steal_nick, 13_bets_nick: Nick's own phone says NICK DEALS; 31_scores_sam says "Sam deals next." to Sam. Names-not-
roles is the house rule, but the second person is the cue to get ready to read aloud, and the one place the rule costs
something.
Cost: S
Risk to the spirit: none

### P10. "Write a fake caption."
Area: copy
Change: Write field placeholder `Write the caption.` → `Write a fake caption.` (app.js `Write`, textarea placeholder;
COPY.md's "Your caption" is updated to match).
Why: 07_write_dana is a first-time guest's first instruction; "the caption" reads as "the right one", and the game is the
opposite. One word.
Cost: S
Risk to the spirit: none

---

## Defects (fixed regardless)

1. Steal card: the print moves when the card lands and again when the list returns (390x844: 21_stolen_card_sam print at
   y 212–535 vs 22_stolen_sam at y 85–408; same on every role). The figure should be pinned for the 4 s (`Stolen`, `.steal-card`
   is `flex: 0 1 auto` and the box re-centers). P2 covers it if it passes.
2. Late, chip in hand, four players, 390x844 (24_late_dana): print hidden, ~210 px of paper empty above Pass/Place. Likely
   `reserveStrip`'s two-line reservation pushing the measured print under the floor; P6 removes the floor, but the
   measurement should be checked either way.
3. Caption of the Night vote, host's phone, three framed, 390x844 (49_ending_framed_nick): Next sits below the fold; the
   mover's "Move on without Nick" in 48_ending_moved_on_sam is cut at the bottom edge. Pin the ending foot or shrink the vote
   thumbnails at three or more entries.
4. Staged steal (20_steal_staged_nick): the staged chip renders as an empty oxblood ring — Sam's chip vanishes under the
   dealer's finger while the label still says SAM. Stage as Sam's filled chip inside the dealer's ring.
5. Write placeholder differs from COPY.md ("Write the caption." vs "Your caption"); P10 picks a third; whichever wins,
   align the two.
6. 54_home_after_dana: the Home rendered with the wordmark and Host button in grey (the `returning` dim or a fade caught
   mid-way) while the other three phones are at full ink. Verify Done clears `S.returning` and the route fade before the
   render.

## Verdict

1. Better than Jackbox: there is no screen at the front of the room and no voice-over — the dealer is the host, reading aloud
   from a 22 px list, so the game is the people at the table, not the app; the paper, the one serif and the silence make a
   phone feel like a magazine someone passed you.
2. Better: the reveal is dealer-paced and in rising order, so the biggest lie lands right before the truth; the stolen chip
   and the dealer's revenge give every round a villain without a single "fun" line of copy.
3. Better: the frame. A fake that beats the real caption hangs in a Gallery with the table's first names on it — a keepsake
   nobody else's party game produces, and the share is the picture, not a link.
4. Where it still sags: the steal's cost is never said aloud, Bravo! is too small to be found at speed, and the layout moves
   at the two moments a hand is on it.
5. The single change that matters most: P1 — name who found the real caption and who took it from them, on the reveal and
   under the keepsake. It is one sentence, it costs nothing, and it is the line the table will repeat on the ride home.
