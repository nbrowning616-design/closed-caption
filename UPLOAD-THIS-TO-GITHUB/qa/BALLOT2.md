# Closed Caption — panel ballot, round 2 (Dec 26, evening)

Compiled from PANEL2_A_partygame.md, PANEL2_B_appdesign.md, PANEL2_C_nytgames.md, PANEL2_D_indiefeel.md against the ground
rules in PANEL_BRIEF.md, the owner's rulings in RULINGS_R1/R2/R3 and the "Owner's night" build (CLIENT_NOTES.md). Four voters;
an item is built with 3 of 4 votes. Where an item carries lettered variants, vote the item and name the variant; the variant
with the most names among the item's yes-votes is built (ties → the cheaper one). Items are ordered by area, then by impact
within the area. Items marked **⚠ changes an owner-set rule** stay on the ballot, but a pass is not a build: it goes to the
owner as a question and is built only on his yes.

35 items. Nothing proposed re-proposes a round-1 failure (B4, B5, B8, B13, B21, B26). Excluded or moved proposals are listed
at the bottom with the reason. Defects follow; they are fixed regardless.

---

## The steal

### C1. Cut the +1 consolation for a chip stolen off a fake — ⚠ changes an owner-set rule
Proposed by: A (P1)
Area: gameplay
Change: engine.js `scoreRound`: a chip stolen off a fake no longer pays its original owner `+1 returned` (the `returned` branch
goes; the writer's +2 for that chip stays; a stolen chip on the real caption still pays the dealer as built). `WHY.returned` /
`consolation` leave app.js; rules.html "The steal" and How to play beat 4 drop the consolation sentence; COPY.md and tests
updated. If this passes, the stakes wording in C4 and C5 loses its "gets one back" half.
Why: In the round-1 e2e (360x640/31_scores_nick) the dealer stole Sam's chip off Dana's fake and Scores read Sam +7 with
"+1 returned" — the steal paid the victim. The face-down slot is a fake in most rounds, so being robbed is usually a gift,
which is why the steal "delivers no real controversy". With the consolation gone a chip on a fake is worth zero whether it
stays or goes, a chip on the real one is a real loss, and the victim waits for the reveal to learn which; the wait is the grudge.
Cost: S
Risk to the spirit: none — but **the +1 consolation is the owner's own rule (BRIEF §2.5, October) and RULINGS_R1 "Not doing"
lists the steal rule as staying.** The brief allows a scoring number to be proposed with a reason from play, so it is on the
ballot; a 3-of-4 pass means "ask the owner", not "build".

### C2. The steal card leads the screen; the print steps back
Proposed by: A (P3), B (P1, the layout half), C (P11), D (P2)
Area: design
Change: `StealCard` (app.js ~1131) is set from the top of the column on every phone, not under a full-height print, and the
figure is pinned so the print does not move when the card lands or leaves. Variants: (a) card first (headline 28 px, the
caption it sat on, the line), the print under it at whatever is left — the 170 px floor or gone with "See the cartoon" at
360×640 (A); (b) the figure is dropped for the card on every phone (`.screen.stolen-card .figure { display: none }`), the card
left-aligned with a hairline above: headline 34 px / 1.05 (30 at ≤ 375), caption 22 px italic, dry line 19 px; the print returns
with the list (B, C); (c) as (b) on the victim's phone only, with the headline at 40 px and, under the caption, the stolen
chip drawn as a 24 px disc in the dealer's color beside the victim's small-caps name struck through ("~~SAM~~ NICK"); table and
dealer cards stay as built but with the figure pinned (D). The dealer's Flip keeps its place and its hold.
Why: 21_stolen_card_sam at 390×844: "Nick took your chip." is set at y≈735 of 844 under 300 px of the print the table has
looked at for six screens; on 360×640 it is four lines at the bottom edge. Measured, the print drops from y 85 to y 212 when
the card arrives and jumps back when the list returns (21 vs 22_stolen_sam). The card is the moment the owner asked for; it
is whispered at the foot of a drawing.
Cost: S (a, b) / M (c)
Risk to the spirit: none (words on paper; the drawing returns at the flip; (c)'s strike-through is typographic)

### C3. The steal card holds until the flip
Proposed by: B (P1, the duration half)
Area: gameplay
Change: `StealCard` drops `data-hide-at`: the card stays on every phone until the dealer taps Flip (the Flip still appears after
the 4 s `STEAL_MS` hold; `STEAL_MS` keeps the hold on the button only). The list with the recolored chip comes back at the flip,
where it is needed for the last chips. Independent of C2 (works with the card wherever it sits).
Why: The card is gone in four seconds — before the victim has looked up from the phone. A moment built to piss someone off has
to stay long enough to be argued with; the dealer, not a timer, ends it.
Cost: S
Risk to the spirit: none

### C4. The dealer's steal screen says what the chip is worth
Proposed by: A (P4, the dealer half), D (P7)
Area: copy
Change: Variants: (a) the unstaged body line (app.js `Steal`, now "Any chip but your own.") becomes "Any chip but your own. On
the real caption it pays you." (A); (b) the staged state: under "Take Sam's chip?" a second muted line "Real: the points are
yours. Fake: Sam gets one back." — the button stays "Take Sam's chip" (D; if C9 passes and cuts the question, the muted stakes
line stands alone in the slot). COPY.md updated. If C1 passes, (b) reads "Real: the points are yours. Fake: nothing."
Why: 19_steal_nick → 20_steal_staged_nick: a first-time dealer is told to choose an enemy with no idea what the chip does for
them; the rule (dealer paid only if the chip sits on the real one) is the whole reason to pick one chip over another, and
today it is first met at the reveal.
Cost: S
Risk to the spirit: none

### C5. The steal card says the stakes
Proposed by: A (P4, the victim half), C (P3, the stakes half)
Area: copy
Change: On the victim's and the table's cards, one plain stakes line in ink between the caption and the dry line (the card
already reserves the block; four lines fit at 360×640). Variants: (a) victim only, by the chip: "If that one is real, those
two points are Nick's now." (face-down: "those five points"; late chip: "that point") (A); (b) victim and table: "If A is real,
the points are Nick's. If not, Sam gets one back." (C; needs the letter from C6 or reads "If that one is real…"; the second
sentence goes if C1 passes). The dealer's card keeps its fixed line. COPY.md updated.
Why: 21_stolen_card: the victim is told "Let it go. Or don't." with no idea what was lost; the steal stings only when the table
understands it is the dealer's bet that Sam was right, and the sentence turns the flip and the real caption's reveal into "was
it Sam's two points?" for the whole table.
Cost: S
Risk to the spirit: none

### C6. The steal card names the letter
Proposed by: C (P3, the letter half)
Area: copy
Change: `StealCard` headline carries the caption's letter: "Nick took Sam's chip off A." / "Nick took your chip off A." / "You
took Sam's chip off A."; the face-down one: "off the Closed Caption". `STEAL_VICTIM` / `STEAL_TABLE` lines unchanged.
Why: The table talks in letters ("he took it off A"); the card shows the caption's text and makes the table match it to the
list from memory while the dealer is already reaching for Flip.
Cost: S
Risk to the spirit: none

### C7. Let the table watch the dealer choose: "Nick is eyeing Sam's chip."
Proposed by: A (P2)
Area: gameplay
Change: Staging a chip on the dealer's steal screen (`S.stealStage`) also sends `steal_eye {chipId}` (idempotent, cleared by
`steal` or by staging another). engine.js keeps `game.eye` during `steal` only and the view carries it to every phone.
Non-dealer phones draw the eyed chip with the dealer's ghost ring where it sits and set the strip's instruction row, in ink at
the betting size: "Nick is choosing a chip." → "Nick is eyeing Sam's chip." (Sam's phone: "Nick is eyeing your chip."). The
muted foot line goes (C7 of R2: not twice). Nothing is committed until the dealer's button.
Why: 19_steal_sam: five phones show a frozen board and "Nick is choosing a chip." in 15 px muted at the foot; the one beat where
the table should be shouting "don't you dare" is silent. A visible threat before the deed is what makes a steal a steal; the
victim protests, the dealer enjoys it, sometimes changes their mind.
Cost: M
Risk to the spirit: none (a ghost ring and one sentence; no motion)

### C8. Steal lines that remember: "Again." and "Payback."
Proposed by: A (P5)
Area: copy
Change: engine.js `takeChip` appends `{round, dealerId, fromId}` to `game.steals` (per game, in the view). `stealLine` picks by
history before the rotating pool: same dealer, same victim twice tonight → victim "Nick took your chip. Again." / table "Nick,
again. Sam, again."; a victim taking from the dealer who robbed them → table "Sam takes Nick's chip. Payback." / victim "You
had this coming."; a third time → "Nick has a type." (moved from the random pool). Six to eight lines in the house voice, no
exclamation marks; otherwise the rotating lines as built.
Why: The rotating lines are memoryless; a grudge is the one thing a table of six carries from round to round. "Again" and
"Payback" are what people will say out loud anyway — the phone saying them first is the Office trick.
Cost: S
Risk to the spirit: none

### C9. Cut the steal's duplicate line and the disabled button
Proposed by: B (P6)
Area: copy
Change: Dealer's Steal screen (`Steal`, app.js ~1092): before a chip is staged, only the muted "Any chip but your own." in the
button's reserved 48 px slot — no disabled "Take the chip". Once staged, the line goes and the primary "Take Sam's chip"
appears in the slot; "Take Sam's chip?" is cut. (With C4(b): the muted stakes line takes the slot above the button.)
Why: 20_steal_staged_nick: "Take Sam's chip?" sits directly over a button reading TAKE SAM'S CHIP; 19_steal_nick: three
instructions for one tap (headline, body line, disabled button) on the screen that should be the dealer looking at the board.
Cost: S
Risk to the spirit: none

### C10. Name every chip on the dealer's steal screen
Proposed by: B (P10)
Area: design
Change: In `CaptionRow` when `stealable` is set, each `button.chip-tap` carries its owner's first name (11 px small caps) — no
run-sharing of a name on this screen only. Elsewhere runs keep one name as built (C2 of R2).
Why: 19_steal_nick row A reads "● LEE ◯ ◯ SAM ● NICK": the 44 px ring targets break the run, so the first of Sam's two chips is
an unlabeled target on the screen where the dealer is choosing a person.
Cost: S
Risk to the spirit: none

### C11. Say who found the real caption, and who took it from them
Proposed by: D (P1)
Area: gameplay
Change: (a) Reveal, the real caption's step (`RevealBlock`): a line in ink replaces the muted "Nobody found it." slot on every
outcome — "Dana found it." / "Dana and Lee found it." / "Nobody found it. Nick takes four." / with a stolen chip on it: "Sam
found it. Nick took the chip.", and the points line reads "+2 Nick, Sam's chip" instead of "+2 Nick, blind". (b) Scores
keepsake: the same as a small-caps by-line under the real caption ("DANA FOUND IT" / "SAM FOUND IT · NICK TOOK THE CHIP" /
"NOBODY FOUND IT · NICK TAKES FOUR"). Engine already carries `stolen`, `fromId`, `points[].why`.
Why: 29_reveal_3 and 31_scores: "STOLEN FROM SAM" appears on the fake Dana wrote — where the steal paid Sam +1 — and is absent
from the real caption, the only place a steal costs anyone anything. 31_scores also never says who found the real caption,
the first thing the table asks.
Cost: S
Risk to the spirit: none

## Betting

### C12. The betting instruction names the goal
Proposed by: A (P6), C (P2)
Area: copy
Change: `betLine` / `betInfo` (app.js ~997), nothing staged, blind bets: "Place one or two chips." → "Which one is real? Place
one or two chips." (the question drops once a chip is staged; the state lines take over as built; the reserved strip already
allows two lines). Also from C: on the Read screen, non-dealer phones, "Nick is reading." → "Nick reads them aloud." `betLines`
and COPY.md updated.
Why: 13_bets (all four phones): the built instruction says the mechanic and not the object; at a table the dealer answers "on
the one you think is real" every first round. The owner asked for a plain betting instruction; the goal is the plain part,
and "reads them aloud" tells the guest to look up from the phone.
Cost: S
Risk to the spirit: none

### C13. The last chip says what it pays
Proposed by: C (P12), D (P8)
Area: copy
Change: Late instruction (`betInfo` / `betLine`), by variant: (a) "Last chip. It pays one. Place it, or pass." / "Last chips.
One each. Place them, or pass." (C; B22's wording); (b) "Last chip. One point now. Place it, or pass." / "Last chips. One point
each now. Place them, or pass." (D). Staged and waiting lines stay. COPY.md updated.
Why: 24_late: the held chip was worth +2 a minute ago and +1 now; nothing on the screen says so. B22 asked for the number and the
Dec 26 instruction row replaced it with "Place it, or pass."
Cost: S
Risk to the spirit: none

### C14. Nothing moves on Place: figure pinned, tray row constant, clock in one place
Proposed by: B (P8), D (P5)
Area: design
Change: `fitPlay` (app.js ~328) loses the "figure is free again" branch: the figure stays pinned at `mem.figH` through the whole
bets/late phase, placed or not. `.tray` (style.css 369–375) keeps its 44 px row after Place — the two chips drawn as ghost rings
(spent), the clock right-aligned always (`margin-left: auto`), "+20 s" to its left (gap 16 px), the hand on the left; on Late
the lone chip and the clock sit at the two ends of the same row. "Placed. Waiting for Nick." in the strip is the only change.
Why: 13_bets_dana → 17_bets_placed_dana: the print grows 235 → 297 px and the list drops 62 px in the frame after the tap that
commits the bet, and a bare "49" is left at the margin where the chips were, reading as a score. The no-shift rule the strip
obeys should cover the whole screen.
Cost: S
Risk to the spirit: none

### C15. One-line instruction on Bets and Late; cut "Nick deals" there
Proposed by: A (P10)
Area: design
Change: On Bets and Late the strip's instruction row is one line by construction: the placed state reads "Placed." and the
waiting list moves to the strip's label slot in place of "Nick deals" ("Waiting for Sam and Dana." in the label's small caps,
"Waiting for Sam and 3 more." past two names). `betLines` reserves one line (two at 360 for "One chip placed. Add another, or
tap Place." only) and `reserveStrip` shrinks accordingly. Conflicts with C29(b) on these two screens (the label slot); if both
pass, the waiting list wins there.
Why: 360x640/13_bets_sam: an 80 px blank band between "Place one or two chips." and the chips because the strip reserves room
for "Placed. Waiting for Nick, Dana and Lee." on two lines; on the small phone that band is the print. The dealer is
irrelevant during the bets, and the names are the one thing worth that slot once you have placed.
Cost: S
Risk to the spirit: none

### C16. "The Closed Caption · Yours" on one line
Proposed by: B (P11)
Area: design
Change: When the reader's own caption is the face-down one, the face-down row's label reads THE CLOSED CAPTION · YOURS on the
label line above the ink bar ("· yours" in muted) instead of a separate YOURS line under the bar.
Why: 13_bets_sam: YOURS sits alone under the bar at the left margin and reads as a fifth, empty row; Sam's phone seems to
have one more caption than the table.
Cost: S
Risk to the spirit: none

## Reveal

### C17. The reveal carries the letter
Proposed by: A (P9), C (P5)
Area: design
Change: `RevealBlock`'s progress line (app.js ~1190) carries the caption's letter in small caps; the face-down one reads "The
Closed Caption" and the fake's "Nick wrote it. The Closed Caption." sentence drops its second half (not twice). Variants: (a)
"C · 4 of 5" on every phone (A); (b) the letter alone on non-dealer phones, "B · 3 of 5" on the dealer's only, and Scores'
"This round" rows carry the letter before the caption at 15 px small caps (C). The real caption's slot is C18's.
Why: 25–30_reveal_*: the list the table bet on had letters; the reveal drops them and "who had C?" has to be worked out from the
chips line while the dealer is already reading. The counter is the dealer's pacing cue and noise to everyone else.
Cost: S
Risk to the spirit: none

### C18. The real caption gets its kicker on top; cut "5 of 5"
Proposed by: B (P4), C (P10)
Area: design
Change: On the real caption's step (`RevealBlock` with `.real`) the small-caps THE REAL CAPTION (15 px, ink) moves to the
progress slot above the 28 px caption; the label below the caption and "5 of 5" go. The who-line under the caption keeps only
what is new ("Sam wrote it too." / "The Closed Caption."). Ink frame, type and the 1.5 s hold stay. Matches the Scores
keepsake, which already sets the label above the caption.
Why: 30_reveal_4: the order is "5 OF 5 / the caption / THE REAL CAPTION", so the table reads a 28 px italic that looks like the
four fakes before it and learns it was real a line later. The owner asked for the real one to be unmistakable; the signal
arrives last. The real one is always last by rule, so the counter says nothing.
Cost: S
Risk to the spirit: none

### C19. On the fooled player's phone: "You fell for it."
Proposed by: C (P4)
Area: copy
Change: `RevealBlock` (app.js ~1176): on a fake's step, when one of the reader's own chips sits on it, the who-line gains a second
sentence on that phone only: "Nick wrote it. You fell for it." (two: "You fell for it twice."; a late chip: "You fell for it
late."). On the real caption's step with the reader's chip on it: "The real caption. You found it." (with C11, the two lines
are set together: "Dana found it." on the table, "You found it." on Dana's). Nothing when nothing of yours is there.
Why: 28_reveal_2: Dana bet on Nick's fake and her phone shows a ringed "YOU" chip at 11 px in the chips line; the one moment the
game is about her is a label. One second-person clause makes each phone the player's own moment.
Cost: S
Risk to the spirit: none (declaratives, no exclamation)

### C20. Bravo! is a button on the reveal
Proposed by: D (P3)
Area: design
Change: On the reveal step `Bravo(c)` renders as a hairline-outline secondary button (48 px tall, max-width 14 em, centered,
small caps "Bravo!") in the block's `.foot` slot, not 13 px underlined text; pressed: accent outline with the count inside
("Bravo! · 2"). Non-dealer phones: the button sits where "Nick is revealing." is and the wait line moves above it in the
reserved slot. The dealer keeps Next as the only solid button. Scores keeps the text control.
Why: 25–29_reveal_*: for five taps of the dealer's the only thing a guest can do is Bravo!, and it is the smallest text on the
screen, floating in 180 px of paper. Framing needs a majority of the table to find it inside the dealer's rhythm; at a first
table nobody does, and the Gallery stays empty.
Cost: S
Risk to the spirit: none (one secondary button; the primary stays the dealer's)

## Write

### C21. The Write field asks for a fake
Proposed by: C (P14), D (P10)
Area: copy
Change: Write textarea placeholder (app.js ~870) "Write the caption." → "Write a fake caption."; the sr-only label matches;
COPY.md's row ("Your caption") is corrected to the shipped string.
Why: 07_write: "Write the caption." reads as "guess the right one" to a guest who has not been told the game; the one word the
whole game turns on is missing from the only instruction on the screen.
Cost: S
Risk to the spirit: none

### C22. First game, first round: one line under the field
Proposed by: A (P7)
Area: onboarding
Change: On Write, when this phone has no games (`cc.career` absent or `games === 0`) and `g.round === 1`, one note in the hint
style under Send, above the skip control: "Make it sound like the real one. The table bets on it." Gone from round 2 and for
any phone with a game behind it. Not in the How to play.
Why: 07_write_dana: a guest who arrived by link two minutes ago and skipped the demo writes a joke, not a plausible caption,
and loses the only round that decides whether they ask to play again. The whole game is in that sentence.
Cost: S
Risk to the spirit: none

### C23. After Send, the caption leads
Proposed by: B (P7)
Area: design
Change: `Write()` sent state (app.js ~852): the player's caption first, in the list's caption style (italic, 20 px, ink,
centered, max 28 em, no clamp), then "Sent. Waiting for Nick, Dana and Lee." in the muted 17 px line, then Skip this cartoon.
The typo prompt's `.asking` layout is unchanged.
Why: 07_write_sam: the status line is bigger and darker than the caption, which is set muted at 16 px as a footnote. It is the
one thing the player made this round and what they will hear read aloud; they should see it as the table will.
Cost: S
Risk to the spirit: none

## Onboarding and lobby

### C24. How to play from the lobby
Proposed by: B (P2), C (P1), D (P4, the link half)
Area: onboarding
Change: The lobby header (`Lobby()`, app.js ~726, ~764) gets How to play on every phone; its Back and end card return to the
lobby (`Head` back = 'game', as the Gallery does; the end card's "Host a game" reads "Back to the table" from a room). While
the room is in the lobby a `state` message must not pull the phone out of the demo: extend the `S.route !== 'gallery'`
exemption (app.js ~1476) to `'howto'` while `phase === 'lobby'`; when the phase becomes `write`, `stopHowto()` and route to the
game through `go('game')` (the missing `go()` is also Defect 9). Variants: (a) How to play replaces Gallery in the lobby header;
Gallery stays on Home and the last ending screen (B); (b) `How to play · Gallery` (C, D).
Why: A guest who taps the link lands on Join → "Nick's table." → the lobby and never passes the Home, so the 80-second demo
built for exactly this person is unreachable at the one moment they have nothing to do but wait (04_lobby_sam).
Cost: S
Risk to the spirit: none

### C25. The guest lobby teaches while it waits
Proposed by: A (P8), D (P4, the prose half)
Area: onboarding
Change: On a guest's lobby (`Lobby()` when `!hostMe`), under the seats, a short block for new phones, gone at Start. Variants:
(a) three lines in the note style, first-game phones only: "Everyone sees the same cartoon. / Everyone writes a fake caption. /
The real one hides among them. Bet on it." (A); (b) four sentences in the prose style while `career.games < 3`: "Everyone sees
the same cartoon and writes a fake caption. Nick reads them all; the real one is hidden among them. Bet on the real one.
Writers score when you fall for theirs." (D). Phones past the threshold see the lobby as built.
Why: 04_lobby_sam / _dana: a guest waits two to five minutes on a screen whose bottom 40% is paper, right before the one round
that needs them to know the idea.
Cost: S
Risk to the spirit: low (words on the lobby; keep it to the block and to new phones)

### C26. Cut the settings rows from the guest's lobby
Proposed by: C (P9)
Area: lobby
Change: In `Lobby()` when `!hostMe`, the three Timer / Length / Cartoons rows and the estimate line become one muted sentence
under the seats: "2 min · Twice around · Standard · About 40 minutes." (live as the host changes them). Seats, "Nick deals
first." and "Waiting for Nick to start." keep their places.
Why: 04_lobby, phones 1, 2 and 4: a guest sees four labelled rows in the host's layout and reads them as controls that do not
respond. The guest's lobby has one job, who is here.
Cost: S
Risk to the spirit: none

### C27. Cut the printed URL under the host's QR
Proposed by: A (P11)
Area: lobby
Change: The host lobby's `p.link` ("closed-caption.onrender.com/g/RKXW") goes; the QR, the big code and "Send the link" / "Copy
link" stay. Nothing else moves.
Why: 04_lobby_nick: three ways to say the same address stacked in the top half of the screen; nobody types a 35-character URL
across a table, and it is one less line on the one screen that still scrolls at five seats.
Cost: S
Risk to the spirit: none

### C28. "You deal next." on the next dealer's phone
Proposed by: A (P12), D (P9)
Area: copy
Change: Variants: (a) Scores (`Scores()`, `deals-next`) reads "You deal next." on the phone of `nextDealerId(g)`, in ink; others
keep "Sam deals next." (A); (b) in addition, the strip label `${dealerName()} deals` reads "You deal" when `isDealer()` and the
lobby's "Nick deals first." reads "You deal first." on Nick's (D). (b) yields to C15 on Bets and Late if both pass.
Why: 31_scores_sam: Sam is told in the third person, in muted 17 px, that a job is about to land on him; 13_bets_nick: Nick's
own phone says NICK DEALS. The second person is the cue to get ready to read aloud.
Cost: S
Risk to the spirit: none

## Ending and sharing

### C29. Nothing framed tonight: the winner's best fake closes the show
Proposed by: A (P13), C (P6)
Area: ending
Change: `Ending()` final step, the `winners.length === 0` branch (app.js ~1408, today "Nick took it." over a half-empty screen):
show the winner's best fake as a `FramedCard` with an ink (not accent) frame, the print, the caption, by-line "Nick · fooled
four" (from `ending.standings[].best`, which the engine already sends: engine.js ~529, ~675), and the Share control. share.js
`shareLine` / `renderFramedPng` take a `kind` so the credit reads "Nick · December 26 · with Sam, Dana and Lee" / "Fooled four
at Closed Caption.", never "Framed at". Label, by variant: (a) "Nick took it." becomes the small-caps label over the card (A);
(b) "Nick took it." stays the headline and the card's label is FOOLED THE MOST (C). With one or more framed, nothing changes;
the Gallery stays framed-only. Play again / Done unchanged.
Why: At a table of three or four framing needs every other player's Bravo, and at six or more a majority of five; most first
nights end with no frame, and the last screen — the one that decides whether anyone shares anything — is a name and a blank.
The night's best lie with its drawing is what people photograph anyway.
Cost: M
Risk to the spirit: low (a second kind of card; the ink frame and the "fooled four" credit keep it honest about what it is)

### C30. One Share on the last screen
Proposed by: B (P5)
Area: sharing
Change: On the final ending screen (`Ending`, `kind === 'final'`) the by-line's "Share" and the foot's "Share the night" become
one control, "Share", on the by-line: `navigator.share({ files, text })` with the framed PNG and the night's four lines as the
text; where files cannot be shared the text goes through `share` and the PNG is offered for download; the clipboard fallback
copies the text. The foot's text row becomes "The Gallery" alone, centered. With no Caption of the Night the one Share sits
under the headline and shares the text (or C29's card, if that passes).
Why: 51_ending_done_nick has two Share controls 480 px apart that send different things, and nobody at the table knows which
is which. One picture with the night under it is the group-chat message anyway.
Cost: S
Risk to the spirit: none

### C31. Say "provisional" once
Proposed by: B (P9), C (P13)
Area: ending
Change: On The verdicts (`Ending`, `kind === 'verdicts'`), one muted footnote under the list, in the note style, shown whenever
any row is provisional. Variants: (a) the rows drop "· provisional" ("1,212 +12"; a settled rating keeps "1,412 · Candidate
+24") and the footnote reads "Ratings are provisional for the first three games." (B); (b) the rows stay as built and the
footnote reads "Ratings start at 1,200 and settle after three games." (C). Home line and rules.html#rating unchanged.
Why: 46_ending_verdicts_sam: "· provisional" four times in 20 px grey down the right edge of the page whose job is the four dry
lines; the table's first question is what the number is, and the answer is a Home link they have not seen yet.
Cost: S
Risk to the spirit: none

### C32. "Fooled" counts people, not chips
Proposed by: C (P8)
Area: copy
Change: Everywhere "fooled" is shown — Scores by-line "fooled 3" (app.js ~1256, engine view ~851), the verdicts tally "9 fooled"
(~1367), the winner's best fake "fooled four" (~1358, engine ~528–530) and the share text — the number is the count of distinct
other players whose chips (blind, late or stolen-from) ended on the fake. The engine keeps a per-player `fooledPeople` beside
`fooled` (chips); tie-breaks (engine ~660, ~666) stay on chips, so no scoring changes. If this fails, the by-line reads "4 chips"
(Defect 13).
Why: 31_scores: "DANA WROTE IT · FOOLED 4" at a table of four where Dana cannot fool herself; 46_ending_verdicts: "10 fooled" for a
player at a four-seat table. The first thing a sharp table does with a number that cannot be true is stop trusting the scoring.
Cost: S
Risk to the spirit: none

## Design and layout

### C33. The drawing sits at the top; the slack falls to the foot
Proposed by: B (P3)
Area: design
Change: Generalize `pinWrite` (app.js ~170) to every play phase whose print is width-bound: when the fitted print is within 2 px
of the figure's width and the figure has ≥ 24 px of slack, pin the figure to the print's height and let the column's remaining
paper collect under the action (the primary button or the waiting line keeps `margin-top: auto`, as on Scores). Betting screens
keep their S3 pin; Reveal keeps its block; height-bound prints are untouched.
Why: 18_drop_nick at 390×844: ~100 px of paper above the print and ~120 px below it before the list; 19_steal and 22_stolen then
start the list 100 px higher, so the board jumps between consecutive screens of the same round. One rule — the drawing's top
edge does not move within a round — gives Drop, Steal, Stolen and Flip one geometry.
Cost: S
Risk to the spirit: none

### C34. Cut the 170 px print floor: hide the cartoon only when the list would scroll
Proposed by: D (P6)
Area: design
Change: In `fitPlay` (the `whole-list` branch, app.js ~313) drop the `h2 < LOOSE_MIN` test: when the whole list fits with the
print at any height ≥ 90 px, keep `whole-list` and let the print take what is left; `full-list` + "See the cartoon" only when
the list would still scroll with no print at all. Scores (`.loose`, C5 of R2) keeps its own rule. Note: the 170 px floor was set
in the Owner's night build ("no stamp is ever kept") as the means to "answers bigger"; this changes the means, not the owner's
ask — the type sizes are untouched.
Why: 360x640/13_bets_dana: four captions, print hidden, ~230 px of empty paper between the list and Place; 390x844/24_late_dana:
~210 px empty above Pass/Place; 390x844-8p/02_read8_nick and 06_stolen8_nick: ~200 px under the list. "No stamp" was right
against a 110 px thumbnail beside a scrolling list; it is the wrong outcome when the alternative is a blank band and a text
link to the thing the game is about. (Defect 1 covers the mis-measurement either way.)
Cost: S
Risk to the spirit: none

### C35. The Home cover remembers the Gallery
Proposed by: C (P7)
Area: design
Change: `Home()` (app.js ~446): when this phone's Gallery has an entry, the cover print is the newest framed caption's cartoon
with its caption set under it in the caption style and the credit in small caps ("Dana · December 26"), instead of a rotating
cover card; tap opens the Gallery. With an empty Gallery the six cover cards rotate as now. Same height budget (34vh / 26vh),
caption two lines max.
Why: 54_home_after: the morning after, the Home is the same as the first visit plus "1,212 · provisional" — the night left
nothing visible. The best picture this phone has is the one its table framed, and it is what a player shows the next person.
Cost: S
Risk to the spirit: low (one caption on the Home; it is a framed fake, never a real caption)

---

## Excluded, with reason

Nothing proposed contradicts the Dec 26 ground rules (no motion, sound, emoji, mascots, solo play or caption rewrites), and
nothing re-proposes a round-1 failure. Two things were moved rather than voted:

- **C D5 (the "4 chips" fallback)** is not a proposal but the fallback if C32 fails; it sits under Defects (13), conditional.
- **D P2's figure pin and A Defect 5 / D Defect 1 (the print jumps when the steal card lands)** are folded into C2's "figure is
  pinned" clause and listed as Defect 5 so the jump is fixed whichever way C2 goes.

Flagged, on the ballot but touching an owner's rule or build (voters should know):
- **C1** cuts the +1 consolation — the owner's own scoring rule (BRIEF §2.5, October; RULINGS_R1 "the steal rule stays"). On the
  ballot by the brief's "scoring numbers may be proposed with a reason from play"; a pass goes to the owner as a question.
- **C34** removes the 170 px print floor that the Owner's night build set as its way of making the answers bigger (type sizes
  stay); it changes a build decision, not a ruling.
- **C4 / C5 / C11** word the stakes on the rule as it stands; if C1 passes, the "gets one back" halves go.
- Conflicts the builder resolves if both pass: C9 with C4(b) (the stakes line takes the slot, the question goes); C15 with C28(b)
  (the waiting list wins the label slot on Bets and Late); C17 with C18 (the real caption's slot is C18's); C30 with C29 (one
  Share, on the card).

---

## Defects (fixed regardless, no vote)

D1. Print hidden with a blank band: 390×844 four-player Late (24_late_*, ~200 px empty above Pass/Place) and 360×640 four-player
    Bets (13_bets_*, ~230 px empty above Place) show "See the cartoon" where the whole-list print would fit by the product's
    own rule; `fitPlay` (app.js ~307–320) measures against a taller list or a taller reserved strip (`reserveStrip`) than the one
    rendered and caches the result (`S.listCls`) for the phase. Re-measure after the list settles. — A1, B D1, C D3, D2
D2. Verdict deltas use hyphen-minus ("provisional -4", 46_ending_verdicts_sam); the house numbers want U+2212 "−4" in the rows,
    `nightText` and the share strings. — A2
D3. Final screen by-line (51_ending_done_sam): the middle dot before SHARE sits below the baseline — the `::before` dot on
    `.framed-card .by.with-share .btn-text` inherits the control's −6 px margin (style.css). — A3
D4. Eight-player Scores at 390×844 (390x844-8p/10_scores8_nick): the "4 more" cue's paper band slices the fifth row's by-line
    through the glyphs ("MIA WROTE IT"); clip the list at the last whole row's rule and let the cue take the remainder (app.js
    `Scores` honest-cue, style.css). — A4, B D4
D5. The print moves around the steal: the non-dealer Steal screen (19_steal_sam) sits ~45 px lower than Drop and Stolen, and the
    steal card pushes the print from y 85 to y 212 and back (21_stolen_card_sam vs 22_stolen_sam, every role). Pin the figure
    through drop → steal → stolen → flip (`Stolen`, `.steal-card` is `flex: 0 1 auto` and re-centers; app.js `fitPlay`). — A5, D1
D6. Write placeholder: app.js (~870) ships "Write the caption."; COPY.md's row says "Your caption". Align them (C21, if it
    passes, picks the string). — A6, C D1, D5
D7. Stolen screen (22_stolen_nick, 390×844): a double hairline between the figure and the list (the figure's bottom rule and the
    list's top rule ~2 px apart) — the C15-of-R2 case on this phase (style.css). — B D2
D8. Caption of the Night vote: the pressed card is marked in accent (`.vote-list button[aria-pressed="true"]`, style.css ~578–579);
    the accent is reserved for FRAMED. Mark the vote in ink, or with a small-caps "YOUR VOTE" by-line. — B D3
D9. A `state` message while a phone is on the How to play route sets `S.route = 'game'` without `go()` (app.js ~1476), so
    `stopHowto()` never runs and the demo's timers keep firing under the game. Route through `go('game')`. — C D2 (C24 relies on it)
D10. StealCard on the writer's phone (21_stolen_card_dana): the caption the chip sat on is Dana's own fake, shown with no "yours"
    mark unlike every list. Add the small-caps "yours" under it (app.js `StealCard`). — C D4
D11. Caption of the Night vote, host's phone, three framed, 390×844 (49_ending_framed_nick): Next is below the fold; the mover's
    "Move on without Nick" (48_ending_moved_on_sam) is cut at the bottom edge. Pin the ending foot or shrink the vote thumbnails
    at three or more entries (app.js `Ending`, style.css `.vote-list`). — D3
D12. Staged steal (20_steal_staged_nick): the staged chip renders as an empty oxblood ring — Sam's chip vanishes under the
    dealer's finger while the label still says SAM. Stage as Sam's filled chip inside the dealer's ring (app.js `CaptionRow`
    stealable, style.css `.chip`). — D4
D13. Scores by-line "fooled 4" counts chips while the word implies people; if C32 fails, the by-line reads "4 chips" (app.js
    ~1256). — C D5
D14. 54_home_after_dana: the Home rendered with the wordmark and Host button in grey (the `returning` dim or a route fade caught
    mid-way) while the other three phones are at full ink. Verify Done clears `S.returning` and the fade before the render
    (app.js `Home`, `leaveTable` / Done path). — D6
