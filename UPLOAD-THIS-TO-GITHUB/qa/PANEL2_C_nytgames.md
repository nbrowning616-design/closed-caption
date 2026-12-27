# Panel 2 — C (games-studio product lead: loyalty, sharing, voice, what a player takes away)

Reviewed Dec 26 evening against the live build: qa/e2e/390x844 (54 screens × 4 phones, today's set), qa/e2e/360x640,
qa/e2e/390x844-8p, qa/shots/howto_*, public/app.js, engine.js, share.js, howto.js, COPY.md, CLIENT_NOTES.md "Owner's night",
qa/round1/PANEL_RESULT.md and BALLOT.md (nothing below re-proposes B4, B5, B8, B13, B21, B26 or the failed variants).

The round-1 build landed well: the share picture, the Gallery credit with the table, the invite as "Nick's table", the one-screen
verdicts, Scores with the fakes ranked. The owner's night items are visible and right in spirit. What is left is mostly the
first five minutes of a guest who arrived by link, three places where the voice says the fact but not the stake, and the ending
on a night when nothing was framed, which is most first nights at a table of three or four.

---

### P1. Put How to play in the guest's lobby
Area: onboarding
Change: In `Lobby()` (app.js ~726) the header's right link reads `How to play · Gallery` on every phone (`Gallery` alone
today, app.js:764). How to play runs as now (the 8-beat demo). While the room is in the lobby, a `state` message must not pull
the phone out of it: extend the `S.route !== 'gallery'` exemption at app.js:1476 to `'howto'` when `m.game.phase === 'lobby'`;
when the phase becomes `write`, call `stopHowto()` and route to the game (today `S.route = 'game'` is set without `go()`, so the
demo's timers would keep running underneath). Not on the Home for this proposal; the Home already has it.
Why: A guest who taps the link lands on Join → "Nick's table." → the lobby (03_join, 04_lobby) and never passes the Home, so
the only teaching in the product is unreachable at the one moment they have nothing to do but wait ("Waiting for Nick to
start." over a half-empty screen). The owner played with first-timers; the first round is where the rules are explained across
the table today.
Cost: S
Risk to the spirit: none

### P2. The betting instruction leads with the question
Area: copy
Change: `betInfo` / `betLine` (app.js ~997): the nothing-staged line on Bets becomes "Which one is real? Place one or two
chips." (21 px, as now). The staged lines stay as built ("One chip placed. Add another, or tap Place." etc.). On the dealer's
Read screen the hint stays; on the other phones "Nick is reading." becomes "Nick reads them aloud." COPY.md rows updated.
Why: 13_bets (all four phones): "Place one or two chips." says the mechanic and not the object. The owner asked for a plain
betting instruction; a first-timer still has to be told across the table what the chip is for. One clause fixes it on the
screen where the game is actually decided, and "reads them aloud" tells the guest to look up from the phone.
Cost: S
Risk to the spirit: none

### P3. The steal card names the letter and the stakes
Area: gameplay
Change: `StealCard` (app.js:1131): the big line carries the letter — "Nick took Sam's chip off A." / "Nick took your chip off
A." / "You took Sam's chip off A." (the Closed Caption: "off the Closed Caption"). Under the caption, on the victim's and
the table's cards, one plain stakes line in place of nothing: "If A is real, the points are Nick's. If not, Sam gets one
back." The dealer's card keeps its line. The dry line stays beneath; the four lines fit the card at 360×640 (the card already
reserves the block). Scores' "stolen from Sam" stays.
Why: 21_stolen_card: the victim's card says the chip is gone and "Let it go. Or don't." but not what was at stake, and the
caption shown is Dana's own fake on Dana's phone with nothing to say so; the table talks in letters ("he took it off A").
The steal stings only when the table understands it is the dealer's bet on Sam being right — that is the argument the owner
wants, and the engine already makes it true (consolation +1 on a fake; the dealer paid only if it is the real one).
Cost: S
Risk to the spirit: none

### P4. On the fooled player's phone: "You fell for it."
Area: copy
Change: `RevealBlock` (app.js:1176): on a fake's step, when one of the reader's own chips sits on it, the who-line gains a
second sentence on that phone only: "Nick wrote it. You fell for it." (two of yours: "You fell for it twice."; a late chip:
"You fell for it late."). Other phones unchanged. On the real caption's step, when the reader's chip is on it: "The real caption.
You found it." Nothing when nothing of yours is there.
Why: 28_reveal_2: Dana bet on Nick's fake and her phone shows a ringed "YOU" chip at 11 px among the chips line; the one
moment the game is about her is a label. The reveal is a group screen read on eight private phones; one second-person clause
makes each phone the player's own moment and is the line people say out loud.
Cost: S
Risk to the spirit: none (declaratives, no exclamation, no adjective)

### P5. Give every reveal step its letter; the counter stays with the dealer
Area: design
Change: `RevealBlock`'s `progress` line (app.js:1190) becomes the caption's letter in small caps — "B" (the fake that was
face-down: "The Closed Caption"; the real one: "The real caption", see P10). The "3 of 5" counter is kept on the dealer's phone
only, appended after the letter ("B · 3 of 5"); on every other phone it is cut. Scores' "This round" rows also carry the letter
before the caption at 15 px small caps, as the lists do.
Why: 25–30_reveal_*: the list the table bet on had letters; the reveal drops them and the table has to match captions by text
("which one was B?"). The counter is the dealer's pacing cue and noise to everyone else — four phones out of five read "3 OF 5"
above the joke.
Cost: S
Risk to the spirit: none

### P6. A night with nothing framed still leaves a picture
Area: ending
Change: `Ending()` final step, the `else` branch at app.js:1408 (`winners.length === 0`): under "Nick took it." show the
winner's best fake with its print — `FramedCard` with an ink (not accent) frame, label in small caps "FOOLED THE MOST", the
caption, by-line "Nick · fooled three", and the Share control. Data is already there: `ending.standings[].best` carries
`{ caption, fooled, cartoonId }` (engine.js:529, :675). share.js `shareLine`/`renderFramedPng` take a `kind` so the credit reads
"Fooled three at Closed Caption." instead of "Framed at". With two or more framed captions nothing changes; the Gallery stays
framed-only.
Why: At a table of three or four, framing needs every other player's Bravo and most first nights end with none; the last screen
is then a headline and two buttons (code path 1408–1411) and nothing to send to the group chat. The picture with the fake that
beat the table is the night's artifact whether or not it was framed; it is how one table becomes two.
Cost: M
Risk to the spirit: low (a second kind of card; keep the ink frame so the accent still means framed only)

### P7. The Home cover remembers the Gallery
Area: design
Change: `Home()` (app.js:446): when this phone's Gallery has an entry, the cover print is the newest framed caption's cartoon
with its caption set under it in the caption style and the credit line in small caps ("Dana · December 26"), instead of a
rotating cover card; tap opens the Gallery. With an empty Gallery the six cover cards rotate as now. Same height budget
(34vh / 26vh), caption two lines max.
Why: 54_home_after: the morning after, the Home is the same as the first visit plus "1,212 · provisional" — the night left
nothing visible. A magazine's cover is its best picture; the best picture this phone has is the one its table framed, and it is
the thing a player shows the next person.
Cost: S
Risk to the spirit: low (one caption on the Home; it is a framed fake, never a real caption)

### P8. "Fooled" counts people, not chips
Area: copy
Change: Everywhere "fooled" is shown — Scores by-line "fooled 3" (app.js:1256, engine view :851), the verdicts tally "9 fooled"
(:1367), the winner's best fake "fooled four" (:1358, engine :528–530) — the number is the count of distinct other players whose
chips (blind, late or stolen-from) ended on the fake. The engine keeps a per-player `fooledPeople` beside `fooled` (chips) and
the tie-breaks (engine :660, :666) stay on chips. Share text uses the people count.
Why: 31_scores: "DANA WROTE IT · FOOLED 4" at a table of four where Dana cannot fool herself; 46_ending_verdicts: "fooled four"
under the winner's line, "10 fooled" for a player at a four-seat table. The first thing a sharp table does with a number that
cannot be true is stop trusting the scoring.
Cost: S
Risk to the spirit: none

### P9. Cut the settings rows from the guest's lobby
Area: lobby
Change: In `Lobby()` when `!hostMe`, the three Timer / Length / Cartoons label rows and the estimate line are replaced by one
muted sentence under the seats: "2 min · Twice around · Standard · About 40 minutes." (live, as the host changes them). Seats,
"Nick deals first." and "Waiting for Nick to start." keep their places; P1's link sits in the header.
Why: 04_lobby, phones 1, 2 and 4: a guest sees four labelled rows in the host's layout and reads them as controls that do not
respond. The guest's lobby has one job, who is here, and after P1 one thing to do.
Cost: S
Risk to the spirit: none

### P10. The real caption is announced before it is read
Area: design
Change: `RevealBlock` on `c.real`: the small-caps "THE REAL CAPTION" label (15 px, ink) moves to the top slot, where P5 puts
the letter, and the who-line under the caption carries only what is new ("Sam wrote it too." / "The Closed Caption."). The
ink frame, the 28 px caption and the 1.5 s hold stay. Scores' keepsake already has the label on top; this matches it.
Why: 30_reveal_4: the order is "5 OF 5 / the caption / THE REAL CAPTION", so the table reads a 28 px italic that looks like the
four fakes before it and learns it was the real one a line later. The owner asked for the real one to be unmistakable; the
label is the signal and it arrives last.
Cost: S
Risk to the spirit: none

### P11. The steal card at eye level: cut the print for the four seconds
Area: design
Change: While `StealCard` shows (the 4 s `STEAL_MS`), the figure is dropped (as the C3 `full-list` rule does for long lists,
"See the cartoon" in the strip) and the card sits in the top half of the screen: the big line at 28 px, the caption, the stakes
line (P3), the dry line. When the list returns the print returns with it, at its usual size, with no jump of the strip.
Why: 21_stolen_card, 38_stolen_card2: the moment the owner asked for is a text block at the foot of the screen under a 450 px
print the table has looked at for five screens; on 360×640 it is four lines at the bottom edge. The card is the one time in a
round the drawing is not the point.
Cost: S
Risk to the spirit: none

### P12. The last chip says what it pays
Area: copy
Change: Late instruction (`betInfo`): "Last chip. It pays one. Place it, or pass." / "Last chips. One each. Place them, or pass."
The staged and waiting lines stay. COPY.md and the How to play's beat 5 line already say "for less"; this says how much.
Why: 24_late: the only strategic decision in the betting (hold a chip or not) is made on the Bets screen by a guest who does not
know the late price, and the Late screen still does not say it. B22 asked for this wording and the Dec 26 instruction row
replaced it with "Place it, or pass."
Cost: S
Risk to the spirit: none

### P13. One line under the verdicts on a provisional table
Area: ending
Change: On the verdicts screen, when any row is `provisional`, one muted line under the list: "Ratings start at 1,200 and
settle after three games." Nothing when no row is provisional. rules.html#rating stays the full account (B34 a).
Why: 46_ending_verdicts: four first-timers see "1,212 · provisional +12" through "1,188 · provisional −12" and a dry line
each; the table's first question is what the number is, and the answer is a Home link they have not seen yet. One sentence,
only on the nights that need it.
Cost: S
Risk to the spirit: none

### P14. The Write field asks for a fake
Area: copy
Change: Write textarea placeholder (app.js:870) "Write the caption." → "Write a fake caption." The sr-only label matches.
COPY.md's row ("Your caption") is corrected to the shipped string.
Why: 07_write: "Write the caption." reads as "guess the caption" to a guest who has not been told the game; the one word the
whole game turns on is missing from the only instruction on the screen.
Cost: S
Risk to the spirit: none

---

## Defects (fixed regardless)

D1. COPY.md says the Write placeholder is "Your caption"; app.js:870 ships "Write the caption." One of them is wrong (P14 picks
    a third; either way the doc and the code must agree).
D2. If a phone is on the How to play route when a `state` message arrives, app.js:1476 sets `S.route = 'game'` without
    `go()`, so `stopHowto()` never runs and the demo's timers keep firing under the game. Unreachable from the lobby today
    (no link), reachable from Home while a room is being restored. Fix: route through `go('game')`.
D3. Late screen, four players, 390×844 (24_late_dana, 24_late_nick): the print is hidden behind "See the cartoon" while
    ~200 px of paper sits empty between the list and Pass / Place; the same on 360×640 Bets (13_bets_dana, ~120 px). The
    whole-list floor (170 px) is deciding against a stamp that looks like it would fit at 390×844; worth a measurement.
D4. StealCard on the writer's phone (21_stolen_card, Dana): the caption the chip sat on is Dana's own fake and is shown with no
    "yours" mark, unlike every list. Add the small-caps "yours" under it (P3 adds the letter either way).
D5. Scores by-line "fooled 4" counts chips while the standings' "fooled" tie-break also counts chips and the word implies
    people (P8); if P8 fails the vote, the by-line should at least read "4 chips".

---

## Verdict

What it already does better than Jackbox: it trusts the table. No screen is the shared screen; the dealer reads aloud, the
phones stay small and quiet, and the wit is in what people wrote, not in what the app says about it. The drawings are good
enough to frame, the scoring makes lying pay, and the thing that leaves the phone is a picture with a caption and a credit,
not a scoreboard. The voice holds: "Nobody trusts you yet." is a line a newspaper game would be proud of.

The single change that matters most: P1 with P2 — a guest who arrived by link must be able to learn the game in the lobby and
then be told, on the betting screen, that the chips are a guess at the real one. Everything after that the table teaches itself.
