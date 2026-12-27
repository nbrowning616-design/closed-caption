# Panel B, round 2 — app design (typography, restraint, the small moments)

Reviewed: the live source at /home/claude/cc2 (app.js, style.css, howto.js, gallery.js, rules.html), CLIENT_NOTES.md "Panel build"
and "Owner's night", COPY.md, RULINGS R1–R2, the round-1 ballot and result; the e2e screens at 390×844 and 360×640 regenerated
today 22:09 (read, not re-run), the eight-player set at 390×844, qa/shots/howto_390x844. Seat taken: a guest at a table of six
who got the link ten minutes ago, and the dealer in round three.

What round 1 and the owner's night got right, so nobody votes it away: the invite now lands as "Nick's table." with the name
field focused (03_join_sam); the guest lobby is one job (04_lobby_sam); the betting instruction in ink at 21 px with the
Place label that counts the chips (13–16_bets); the reveal at 26/28 px with THE REAL CAPTION in ink and the dealer's hold;
the Scores page is now a real banter page (keepsake, standings, fakes by chips fooled, "stolen from Sam"); the verdicts
screen with the winner's best fake quoted; the Gallery credit "with Nick, Sam and Dana". The type system still holds on every
screen. What is left is composition — where the words sit on the page at the moments that matter — and a few places where
the page now says the same thing twice.

---

### P1. The steal card is the page, and it stays until the flip
Area: design
Change: `StealCard` (app.js ~1131) replaces the figure as well as the list: on every phone the print is hidden for the card
(`.screen.stolen-card .figure { display: none }`), and the card is set from the top of the column, not the foot: headline
34 px / 1.05 (30 at ≤ 375), the caption it sat on at 22 px italic, the dry line at 19 px, left-aligned, hairline above the
block, nothing else on the page but the strip. The card no longer hides itself at 4 s (`data-hide-at` goes): it holds on
every phone until the dealer's Flip, which still appears at 4 s (`STEAL_MS` keeps the hold on the button only). The list with
the recolored chip comes back at the flip, where it is needed for the last chips.
Why: 21_stolen_card_sam at 390×844: the victim's "Nick took your chip." is set at y≈735 of 844, under 300 px of print and two
bands of paper; the eye lands on the drawing it has looked at for six screens and reaches the insult last. Then the card is
gone in four seconds — before Sam has looked up from his phone. A moment built to "piss someone off" has to be the first
thing seen and has to stay long enough to be argued with.
Cost: S
Risk to the spirit: none (words on paper; the drawing returns at the flip)

### P2. How to play, in the lobby, where the waiting guest is
Area: onboarding
Change: In `Lobby()` the header's right-hand control becomes "How to play" (opens the demo; its Back returns to the lobby,
which `Gallery()` already does with `S.view ? 'game' : 'home'`) on every phone, host and guest. "Gallery" leaves the lobby
header; it stays on Home and on the last ending screen. Nothing is added below: no second line, no hint.
Why: The one idle stretch of a guest's first five minutes is the lobby (04_lobby_sam: "Waiting for Nick to start." and
nothing to do), and the lobby offers the Gallery — which is empty on a first phone — and no way to the 80-second demo
without leaving the room. The demo was cut to eight beats for exactly this person.
Cost: S
Risk to the spirit: none

### P3. The drawing sits at the top; the slack falls to the foot
Area: design
Change: Generalize `pinWrite` (app.js 170) to every play phase whose print is width-bound: when the fitted print is narrower
than the figure's box by ≤ 2 px and the figure has ≥ 24 px of slack, pin the figure to the print's height and let the
column's remaining paper collect under the action (the primary button or the waiting line keeps `margin-top: auto`, so it
stays at the foot as on Scores). The betting screens keep their S3 pin as built (it already fixes the figure); Reveal
keeps its block. Where the print is height-bound nothing changes.
Why: 18_drop_nick at 390×844: ~100 px of paper above the print and ~120 px below it before the list begins; 19_steal and
22_stolen then start the list 100 px higher, so the board jumps between consecutive screens of the same round. One rule —
the drawing's top edge does not move within a round, the list follows it — gives Drop, Steal, Stolen and Flip one geometry.
Cost: S
Risk to the spirit: none

### P4. The real caption gets a kicker; cut "5 of 5"
Area: design
Change: On the real caption's reveal step (`RevealBlock` with `.real`), the progress slot carries THE REAL CAPTION (15 px
small caps, ink) above the 28 px caption, and the label below the caption goes. The "who" line keeps its one job ("Sam wrote
it too." / "The Closed Caption." when it was face-down; otherwise empty). Fakes keep "2 of 5" as now. The Scores keepsake
already sets the label above the caption; this makes the reveal and the keepsake the same object in the same arrangement.
Why: 30_reveal_4_dana: the table reads the caption first and learns it was real a line later; "5 of 5" tells them nothing the
step itself does not (the real one is always last, by rule). A magazine puts the kicker over the headline, not under it.
Cost: S
Risk to the spirit: none

### P5. One Share on the last screen
Area: sharing
Change: On the final ending screen (`Ending`, `kind === 'final'`) the by-line's "Share" and the foot's "Share the night"
become one control, "Share", on the by-line: it shares the framed PNG with the night's four lines as the `text`
(`navigator.share({ files, text })`; where files cannot be shared, the text goes through `share` and the PNG is offered for
download; the clipboard fallback copies the text). The foot's text row becomes "The Gallery" alone, centered. With no
Caption of the Night ("Nick took it."), the one Share control sits under the headline and shares the text.
Why: 51_ending_done_nick has two Share controls 480 px apart that send different things, and nobody at the table knows which
is which. One picture with the night under it is the group-chat message anyway.
Cost: S
Risk to the spirit: none

### P6. Cut the steal's duplicate line and the disabled button
Area: copy
Change: Dealer's Steal screen (`Steal`, app.js 1092): before a chip is staged, show only the muted line "Any chip but your
own." in the button's reserved height (a 48 px slot, so nothing moves); no disabled "Take the chip". Once a chip is staged,
the line goes and the primary "Take Sam's chip" appears in the slot. "Take Sam's chip?" is cut.
Why: 20_steal_staged_nick: "Take Sam's chip?" sits directly over a button reading TAKE SAM'S CHIP — the same sentence twice
(C7). 19_steal_nick: three instructions for one tap (the headline, the body line, a disabled button) on the screen that should
be the dealer looking at the board.
Cost: S
Risk to the spirit: none

### P7. After Send, the caption leads
Area: design
Change: `Write()` sent state (app.js ~852): the player's caption first, in the list's caption style (italic, 20 px, ink,
centered, max 28 em, no clamp), then "Sent. Waiting for Nick, Dana and Lee." in the muted 17 px line beneath it, then
Skip this cartoon. The typo prompt's `.asking` layout is unchanged.
Why: 07_write_sam: the status line is bigger and darker than the caption, which is set muted at 16 px as if it were a
footnote. It is the one thing the player made this round, and it is what they will hear read aloud in a minute; they should
see it as the table will.
Cost: S
Risk to the spirit: none

### P8. The betting clock keeps its place
Area: design
Change: `.tray` (style.css 369–375): the clock is right-aligned always (`margin-left: auto`, not `margin-right: auto`), with
"+20 s" to its left (gap 16 px) and the hand on the left; when the hand empties after Place the clock does not move, and on
the Late screen the lone chip and the clock sit at the two ends of the same 44 px row. Tray min-height stays 44 px.
Why: 13_bets_sam → 17_bets_placed_dana: "30" sits beside the chips, then after Place a bare "49" is left at the margin where
the chips were, reading as a score. A number that moves when nothing else on the page may (S3) is the one jolt left on the
betting screens.
Cost: S
Risk to the spirit: none

### P9. Say "provisional" once
Area: ending
Change: On The verdicts (`Ending`, `kind === 'verdicts'`), rows read "1,212 +12" for a provisional rating; one muted
footnote under the list, in the note style, "Ratings are provisional for the first three games.", shown whenever any row is
provisional. A settled rating keeps "1,412 · Candidate +24". The Home line (C9) is unchanged.
Why: 46_ending_verdicts_sam: "· provisional" four times in 20 px grey down the right edge of the page whose job is the
four dry lines; at a table of new players it is the most repeated word on the screen.
Cost: S
Risk to the spirit: none

### P10. Name every chip on the dealer's steal screen
Area: design
Change: In `CaptionRow` when `stealable` is set, each `button.chip-tap` carries its owner's first name (11 px small caps) —
no run-sharing of a name on this screen only. Elsewhere runs keep one name as built (C2).
Why: 19_steal_nick row A reads "● LEE  ◯  ◯ SAM  ● NICK": the 44 px ring targets break the run, so the first of Sam's two
chips is an unlabeled target on the screen where the dealer is choosing a person.
Cost: S
Risk to the spirit: none

### P11. "The Closed Caption · Yours" on one line
Area: design
Change: When the reader's own caption is the face-down one, the face-down row's label reads THE CLOSED CAPTION · YOURS on
the label line above the ink bar (the "· yours" in muted), instead of a separate YOURS line under the bar.
Why: 13_bets_sam: YOURS sits alone under the bar at the left margin and reads as a fifth, empty row; at a glance Sam's phone
seems to have one more caption than the table.
Cost: S
Risk to the spirit: none

---

## Defects (fixed regardless)

D1. Late screen, four players, 390×844 (24_late_dana / _nick / _lee / _sam): `full-list` with "See the cartoon" and ≈196 px
    of paper between the list's last rule (y≈585) and the Pass/Place row (y≈781). By the product's own rule (`LOOSE_MIN`
    170) the print should have been kept at `whole-list`; the measured decision (`fitPlay` 307–320) is being made against a
    taller list or a taller reserved strip than the one rendered, then kept for the phase (M2). Not present at 360×640,
    where the full list is right.
D2. Stolen screen (22_stolen_nick, 390×844): a double hairline between the figure and the list (the figure's bottom rule
    and the list's top rule, ~2 px apart) — the C15 "double hairlines" case on this phase.
D3. Caption of the Night vote: the pressed card is marked in accent (`.vote-list button[aria-pressed="true"]` caption and
    frame, style.css 578–579) — C6 reserves the accent for FRAMED. Mark the vote in ink (ink frame, ink caption) or with a
    small-caps "YOUR VOTE" by-line.
D4. Eight-player Scores at 390×844 (10_scores8_nick): the fifth fake's by-line "MIA WROTE IT" is visibly cut in half above
    the "4 more" cue; the honest-cue rule counts a row as cut by its text, but the clip should land on the rule, not through
    the small caps (clip the list at the last whole row's rule and let the cue take the remainder).

---

## Verdict

Better than Jackbox-style party games: there is no shared screen and no announcer, so the table looks at each other; the
dealer reads aloud and the room does the comedy. Paper, one serif and a still drawing make the phone feel like a program,
not a console. The reveal is paced by a person, not a progress bar, and the real caption lands as the last line of a joke.
The steal gives every round a villain and the Scores page gives the villain a name and a count. Nothing beeps, nothing
bounces, and the Gallery means a good lie outlives the night.
The single change that matters most: P1 — the steal card as the whole page, held until the flip. The owner asked for the one
moment that makes someone at the table protest; it is built, and it is whispered at the bottom of a drawing for four seconds.
