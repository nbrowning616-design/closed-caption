# Closed Caption — game-design and humor review (independent, Dec 24 2026)

Reviewer brief: judge the build in `/home/claude/cc2` against BRIEF.md §2 (owner's rules, not up for redesign), for
rule fidelity, table experience, humor, copy, and the engine's open doubts. Findings only. Read: BRIEF.md,
PROTOCOL.md (Decisions), ENGINE_NOTES.md, COPY.md, engine.js, deck.js, public/app.js, public/howto.js,
public/style.css (tap targets), rating.js (line picking); walked all 47 steps of `qa/e2e/390x844/` (4 phones per
step); read 150 captions from `cards.json` against their drawings and ~130 verdict lines across every band.

Severity: **must** = ships wrong or teaches wrong; **should** = a table will feel it; **nice** = polish.

---

## 1. Rule fidelity (engine.js read, not the tests)

What is right, briefly: per-chip scoring (+2 blind, +5 blind on the face-down real, +1 late, writer +2 per chip,
consolation +1, revenge +4) is at `engine.js:400-422` and matches §2 exactly; the steal is forced with no skip
(`dealerStep` `steal` case fails with "Take a chip first." unless auto, `:475-479`), silently skipped when nobody
else bet (`afterDrop`, `:360-363`); face-down real is `rand < 0.15` per round, purely random (`:297`); Bravo is open
read → scores (`CAPTIONS_SHOWN`, `:30`), refused on your own and on the face-down slot before the flip (`:444-445`);
framing needs a majority of seated others and only after the fake is revealed (`:451-460`); the deal passes left,
lap ends when the seat index wraps (`:500-507`), so Once/Twice around is literally everyone once/twice even when
the host is not seat 0 (Play again after a host change); First to 20 ends at the end of the round (`:496`); ties go
points → fooled → shared (`:516-519`); late joiners enter at the lowest seated score and sit out the round
(`join`, `:148-154`). The deck honors flags, unseen-first, no repeated tag, easy → hard (`deck.js:68-98`).

Findings:

1. **must — "That one is taken" outs the real caption.** `engine.js:278-279` refuses a caption equal (normalized)
   to the real one with the same message used for a duplicate of another player's. The first writer to send cannot
   have collided with a player, so the refusal tells them it is the real caption; later writers get a strong hint.
   A clever table (the audience) will notice within a few nights. Change: accept the duplicate silently and drop it
   at `endWriting` (the player simply has no caption that round, or, better, is treated as having written the real
   one and paid as if they bet on it blind). Decisions (PROTOCOL.md:133) should be revised accordingly.

2. **should — Dealer's revenge pays on top of a stolen chip.** `scoreRound` counts "other player's chip on the real
   one" by `ownerId` (`:409`), and a stolen chip's owner is the dealer. So if exactly one other player found the real
   caption and the dealer steals that chip, the dealer collects the chip's +2/+5 *and* +4 revenge, and the victim gets
   nothing (consolation is for fakes only). That is a 6–9 point swing on one tap, every dealer round. §2 says revenge
   fires "when no *other* player's chip ends the round on the real caption" and that a stolen chip counts as the
   dealer's, so the code is a defensible reading; but the owner should rule on it explicitly (see §5). My ruling:
   revenge only when no chip *placed by* another player sits on the real one (`placedBy !== dealer`), one line change.

3. **should — Late chips: the client caps at one, the engine allows two.** A player who never placed blind chips
   (timed out, phone off for 12 s) has `chipsLeft` 2 in the late phase (`engine.js:322`), but `Late()` calls
   `BetUI(g, 1, …)` (`app.js:484`) and the tray says "Your last chip." They can place one of two and the copy is wrong.
   Change: pass `me().chipsLeft` as `max` and word the hint by count.

4. **should — The framed majority counts people who were not in the round.** `checkFramed` takes "others" as all
   seated players except the writer (`engine.js:453`), including a late joiner who is `sittingOut` and never saw the
   list. With 3 at the table and one just joined, framing needs 2 of 3 Bravos though only 2 people were playing.
   Change: use `active(game, p)` for the denominator.

5. **nice — Framing bar is low at small tables.** Majority of others = 2 of 3 at a four-seat table; the e2e night framed
   "The dog has the better side of the bed." on two taps (24_reveal_framed_*). That is the owner's rule; just note
   that at 3–4 players the Gallery will fill quickly. If he wants the frame to stay rare: majority *and* at least two
   Bravos that are not from the writer's neighbors is not a rule; a simpler lever is majority of others *with a minimum
   of 3 Bravos*, which only bites at 3–4 players.

6. **nice — `favoriteLost` can never fire.** `engine.js:523` passes `null` as `favoriteId` to `Rating.settle`, so the
   add-on line at `rating.js:162` is dead. Either compute the favorite from `ratingSnap` or delete the pool.

7. **nice — Server message lines in COPY.md are mostly never sent.** Of the 12 listed, the engine emits 3
   ("The table skipped that one.", the steal line, "Framed…"); "Nobody wrote. Another cartoon." differs from COPY's
   "No captions this round. New cartoon."; the joined / left / gone-quiet / moved-on / recycling lines do not exist.
   Decide which are wanted (see §2 item 20 for the one that matters) and reconcile COPY.md.

---

## 2. Table experience (the 390×844 walk, 4 phones)

Overall: the paper-and-ink screens are calm and legible; every phone knows whose turn it is in every phase I looked
at (the "Waiting for Nick." / "Nick is reading." / primary-button pattern holds). The beats are right: 1.5 s drop
reads as one event (16_drop), the 1.2 s glide plus 2.5 s hold is the right length for "Nick takes Sam's chip."
(18/19_stolen), the 2.4 s flip is a visible turn (21_flip_turning). The 30 s blind clock with +20 s is fine for 5–6
captions and tight at 8–9; the 20 s late clock is right. No dead stalls found that the dealer cannot clear.

Where a table of six will stumble:

8. **must — Points at the reveal are unexplained.** `app.js:533` renders `+N name` and drops `why`. Round one of the
   e2e (25_reveal_1) shows "+6 Dana  +1 Sam" with chips "LEE, NICK (TAKEN), SAM": nobody at a first table knows why
   Sam got one, why Dana got six, or (on the real caption) why the dealer got "+4" with no chip there. "(taken)" does
   not say from whom. The revenge line and the "taken from Sam" tag in COPY.md are not built. Change: render the
   `why` as a word after the name ("+6 Dana, writer", "+1 Sam, back", "+4 Nick, revenge", "+5 you, blind"), and
   "Nick, taken from Sam" on the chip. Scoring is the whole learning curve; this is where it is learned.

9. **must — The Bravo window closes when the dealer taps Next.** Bravo lives on the caption list (read/bets/drop/steal/
   flip/late) and on the single reveal card; the Scores screen has no list (`Scores()`, `app.js:543-554`). A fake
   revealed at step 3 of 5 can be Bravo'd only while that card is up, i.e. for as long as the dealer pauses. The laugh
   usually comes *after* "Lee wrote it." and people are looking at Lee, not their phone. The engine already allows Bravo
   (and framing) in `scores` (`CAPTIONS_SHOWN`). Change: on Scores, show the round's captions (writer, chips, Bravo!)
   under the table, so frames can still land before the next deal, as §2.7 says ("until the next deal").

10. **must — A late joiner gets a full Write / Bets UI that the server refuses.** `Write()` and `BetUI()` never check
    `me().sittingOut` (`app.js:310-354, 440-482`); the joiner sees the caption field, Send, chips and Place, and every
    tap answers "You are in from the next round." The COPY line "They've started without you. Take a seat; you join at
    the back of the scores." is not built. Change: when `me().sittingOut`, render the cartoon and the list read-only
    with one line: "You deal in from the next round." (and the COPY welcome line once on arrival).

11. **should — Staged chips look disabled.** `.chipset.staged .chip { opacity: 0.55 }` (`style.css:240`), and the hand
    chips go to 0.2 when spent. In 13_bets_staged_lee the chips sitting under A and B are the palest things on the
    screen; a new player reads "not placed." Chips on a caption should be full ink the moment they are staged; use the
    hand for the "not yet placed" state, and the Place button.

12. **should — The clock is a 15 px number in the corner.** `.strip .clock` (`style.css:157`). On Bets the 30 s clock is
    the one thing that will end the phase, and it is the smallest element on the screen (12_bets). Put the clock in the
    tray beside the hint ("Tap a caption to bet. · 24") or next to Place; keep the strip copy.

13. **should — Bravo! sits in the bet row.** On Bets the row is a tap target to stake a chip and the Bravo! button is
    12 px to its right (`CaptionRow`, `app.js:367, 418`; 12_bets). People betting at speed will applaud by accident,
    and the row itself has no affordance that it is tappable (the hint carries it). Change: hide Bravo during `bets`
    and `late` (it returns on drop/steal/flip/reveal/scores), and give tappable rows a hairline left rule or the letter in
    accent.

14. **should — One tap does three things in the bet list.** `tap()` (`app.js:455-463`): with chips in hand a tap stages;
    with both staged a tap on a staged caption lifts one; a tap elsewhere moves the last chip. A tap on the *same*
    caption adds when one is staged (Double Down) and removes when two are. Learnable in a round, but the second tap's
    meaning flips. Simpler rule: tap stages while you have chips; tap your own chip (the little circle under the caption)
    to lift it; the hand button lifts the last one. That is what §3 says ("tap your chip to take it back").

15. **should — The steal tap target is under 44 px.** `button.chipset.stealable { min-height: 36px }` (`style.css:244`)
    around a 14 px chip and 11 px name (17_steal_nick). The brief's bar is 44. Make the whole caption row the target
    when it holds exactly one stealable owner group, else 44 px chip buttons.

16. **should — The last "Next round" is a lie.** On the final round of Once/Twice around, and when someone has reached
    20, the dealer's button still says "Next round" (39_scores4_lee, round 4 of 4) and the next screen is Final standings.
    The view carries `lap`, `laps`, `round` and the scores, so the client can tell. Label it "Final standings"
    (or "The ending"). Also `const more = g.length === 'to20' ? null : null;` at `app.js:551` is dead code from this
    intention.

17. **should — Scores says nothing about what is next.** 29_scores: a table and a button. Add one muted line:
    "Sam deals next." and "Round 1 of 8" (the view has what is needed). It also fills a screen that is 70% empty.

18. **should — The real caption is revealed under a thumbnail.** 28_reveal_4: the payoff of the round (the cartoon with
    its real caption, the magazine moment the whole product is named for) shows the drawing at `tiny`. Make the
    figure `small` for the real-caption step only; the card already fits.

19. **should — A one-line input for a 100-character caption.** `<input class="field">` (`app.js:339`); 08_write_long
    shows the start of the sentence scrolled away. Writers reread their line before sending; they cannot here. Use a
    two-line `textarea` with the same rule underneath (fits at 360×640 if the figure gives 40 px).

20. **should — When the dealer vanishes, only the host is told.** 37_dealer_away: Nick gets "Move on without Dana";
    Sam sees "Dana is reading." for two minutes with no hint. Add the COPY line "Dana's phone has gone quiet." to every
    other phone the moment `dealerAway` is true, and "Dana deals next" logic already skips her (`engine.js:503`).

21. **should — Caption of the Night: the host can close the vote at once, and votes are public live.** `endingNext`
    (`engine.js:537`) has no gate and the client shows the host's Next immediately (42_ending_framed_nick); counts
    update live on every phone (43_ending_voted, "SAM · 3"), so the last voters follow the crowd. Change: show
    "Waiting for Sam and Dana to vote." and disable Next until all seated non-authors have voted (or 20 s), and show
    counts only after the host closes it. COPY.md already has these lines.

22. **should — Twelve-to-sixteen rounds by default.** Twice around at 6 phones is 12 rounds, at 8 it is 16. Timing one
    e2e round from the clocks and beats: write up to 120 s, read ~45 s, bets 30–50 s, drop/steal/hold/flip ~25 s,
    late 20 s, reveal 7–9 taps at ~12 s, scores ~10 s ≈ 6–7 minutes. That is a 75–110 minute night before anyone
    plays again. The rule allows it; the default should not assume it. Either default Length to "Once around" when
    the lobby has 6+ seats, or print the estimate under the Length row ("about 40 minutes").

23. **nice — The 12 s off-phone grace during writing is short at a real table.** `AWAY_WAIT_MS` (`engine.js:24`):
    a phone that locks while its owner thinks (iOS drops the socket after ~30 s in the background) is written out 12 s
    later. The table can see "Waiting for Sam." and nudge; 30 s would cost little.

24. **nice — Skip tally denominator.** "1 of 4 want to skip" uses `g.players.length` (`app.js:349`), which counts gone and
    sitting-out seats, while the threshold is `ceil(active/2)` and is never shown. Say "1 of 2 needed to skip."

25. **nice — `confirm()` for Remove.** `app.js:298` opens a native dialog on a page that otherwise never does. A second
    tap on the × ("Remove Sam?") is enough.

26. **nice — The skipped cartoon inks in again.** 31_write_skipped shows the 0.9 s wipe on the replacement. §2.1 says
    "No animation" for the skip; it is defensible to read that as "no skip transition", but the plain line plus a still
    would be quieter.

### The How to Play demo (`public/howto.js`)

27. **must — It teaches two rules wrong.** Step 3's line "The real one hides among the rest." (`howto.js:54`) says the
    face-down caption is never the real one; §2.2 says it is, ~15% of the time, and that is the whole reason a Blind
    Double Down exists (the next step's own line). Step 11's data pays Dana "+1 consolation" for a chip stolen off the
    *real* caption (`howto.js:30`); §2.5 pays consolation only when the stolen chip sat on a fake. Also `why: 'stolen'`
    is not a protocol value. Fix the two lines; the rest of the arithmetic checks out (Dana +4 for two chips on A,
    You +4 for the Double Down, Sam +2 for Nick's chip on the Closed Caption, framed at 3 of 3).

28. **must — "Tap to place a chip" advances the demo instead.** The wrap-level click handler (`howto.js:120-124`)
    moves to the next step on any tap that is not the cartoon, and step 5's line invites a tap on a caption
    (`howto.js:59`). The one thing the owner asked the demo to slow down for is the one thing a tap skips. Change:
    in steps 5–6 let taps on `.cap-tap` stage a chip (the real `BetUI` is already rendering), advance only on the
    Next control or the timer.

29. **should — The demo skips the parts people get wrong at a table.** No "Take a chip" screen (it cuts from the drop to
    "Nick takes Dana's chip"), no Place tap or "Placed. Waiting for…", no Last-chips screen with Pass/Place (it goes
    flip → reveal), no dealer's revenge, no Scores. COPY.md §(b) scripts these (beats 6, 8, 9, 12) and the file does not
    follow its own script (card 878 not 113, different captions, 12 beats that differ). Add: the steal choice, Place,
    Last chips with Pass, and one line on revenge. Pacing of 9–10 s per betting step is right; keep it.

30. **nice — No way back a step, and the dots are not tappable.** Twelve steps, auto-advancing; a missed beat means
    Skip and restart. Make the dots or a left-edge tap go back.

---

## 3. Humor

### Captions (150 read against the drawings)

The deck is strong. Roughly 120 of 150 are New Yorker-grade in the specific sense the brief asks for: the drawing is
the setup and the line is the turn, said by someone *in* the drawing, with nothing named twice (122 "We don't talk
about it. He's happy.", 155 "Describe the other one.", 207 "He's new.", 254 "After you.", 272 "We're taking some
time.", 341 "We have a doorbell.", 370 "Throw the small ones back. They're still forming.", 1085 "My grandson gets
his license in June.", 1134 "Mom, he says we need two witnesses for the swings."). The misses fall in three groups:
the caption restates the drawing (309), the caption explains the reversal the drawing already made (654), or the
line is a pun or a reference the drawing does not set up (849, 972). Two cards carry text in the drawing that does
the joke's work (128's banner is the setup, fine; 664's "PLEASE DO NOT FEED THE GRAD STUDENTS" *is* the joke, and
the caption is a second caption). The 15 weakest in the sample, with a better line each:

| id | current | problem | better |
|---|---|---|---|
| 192 The Pitch | And this is where we stop swimming in circles. | ignores the hook dangling over the desk | "Q3 is the hook. Try not to look at it." |
| 309 Upgrade | We upgraded. | restates the drawing (and the title) | "The bowl is for when he's being punished." |
| 547 Potluck | Bless this food, and whoever brought the chicken. | the dishes are identical casseroles; "chicken" has no referent | "Bless this food, all nineteen of it." |
| 562 Site Visit | Without a permit, it's coming out of your end of the field. | 14 words of clause for a one-beat joke | "Lovely work. Still needs a permit." |
| 654 Conditioning | He thinks he's the one running the study. | explains the reversal the drawing made | "Ring it again. He's close." |
| 849 Hardware | I'll see your wand and raise you a pacemaker. | forced pun; the fan of cards is not a poker hand to the eye | "Hip, two knees, a stent. Wand away." |
| 853 Speakeasy | Regular, and don't ask me how I know the password. | "regular" has no object; two ideas, neither lands | "Same as last night. We were never here." |
| 864 Final Rose | The dog got his rose in the first round. | clunky tense; the dog is clearly the winner already | "The dog went home with a rose in week one." |
| 972 Magnetic | Thirty years married. My tie points the other way now. | the sentence explains the sight gag | "Thirty years. Mine points at the buffet." |
| 1087 Raw Bar | The palm has better manners. | the palm is scenery; nobody in the drawing would say it | "Sir, the shells go on the ice." |
| 182 Assembly Required | It's not the same if you didn't suffer. | the elf, the only odd thing in the room, is unused | "The elf is optional. The suffering isn't." |
| 532 Reunion | You haven't changed a bit. | the first line anyone would write; identical twins is the whole setup | "Which one of us is you?" |
| 1089 Hidden Father | No teeth. No smile. No mother. | a history-of-photography footnote; most tables will not get the "hidden mother" | "Hold still. Dad's the furniture." |
| 844 Towel Art | He's much better at turndown service. | soft; "turndown" is the obvious word | "Day three. He's started leaving mints." |
| 1122 Hot Work | Technically, the permit is now the hot work. | trade jargon twice; one in ten tables knows "hot work" | "The paperwork caught first. It usually does." |

Also worth a pass: 212 "I don't make the rules, sir." (fine, could be "Even you, sir."), 261 (good, keep), 1010
(works once you see the smart speaker is counsel; "Objection. Also, here's the weather." is sharper).

### Verdict lines (~130 read across b0–b6, provisional, add-ons)

The house style holds: dry, picturable, affectionate at the bottom ("Brought napkins to the potluck. Valued. Not
fed."), backhanded at the top ("Plays with us as a form of outreach."). Two systemic problems before the line list:

31. **must — The verdict ignores tonight.** `rating.js:157` picks by band only. In the e2e all four players were
    provisional, so the night's winner (Dana, 24 points) got "Spring training. Everyone's batting .400 in their own
    head." and last place got "Three games, then we talk." — interchangeable. After three games everyone sits in b2
    for months (±12 a night), so the winner of the night will be told "A real contender for fourth." The owner asked for
    one dry line per player at the ending; a line that can be *wrong about what just happened* is not dry, it is random.
    Change: pick the pool by tonight's finish first (won / last / fooled most / found the real one most) and by band
    second, or add a `winner`/`last` pool used ahead of the band for those two seats. `upset` and `newTitle` already
    exist as add-ons; `favoriteLost` is dead (item 6).

32. **should — Motif fatigue.** "group chat" appears in 17 lines, "fantasy" league 6, "trivia" 6, "book club" 7,
    "Thanksgiving" 7, "wedding toast" 6, LinkedIn 4, Yelp 3. Over a season a regular table will hear the group chat
    joke every other game. Thin each motif to 3–4 and the fantasy-football lines (US, sports-bro register) to 2.

The 15 weakest, verbatim, with the key:

| key | line | why |
|---|---|---|
| b0 | Rudy, without the montage. | a 1993 film; opaque to half the room |
| b0 | You're the reason bowling alleys have bumpers. | stock insult, no picture of this game |
| b0 | Couldn't fool a houseplant. | generic |
| b0 | Critics agree: the costumes were lovely. | no costumes anywhere in the frame of reference |
| b0 | Unlucky. Also not good. But mostly unlucky. | mean without a picture; breaks the affection rule |
| b0 | The coach called a timeout just to give everyone a hug. | soft, long, no turn |
| b1 | Pronounced it "Mo-ett" with total conviction. | class sneer; nothing about captions or bets |
| b1 | Calls it an "aperitif." It was a light beer. | same |
| b1 | You've seen worse. You've been worse. | shapeless |
| b2 | Sends a normal number of texts. | not a verdict on anything |
| b2 | Above average in some states. | vague; "some states" is a cliché |
| b2 | Like a Costco hot dog: dependable, unchanged since 1985. | brand, US-only, and the hot dog is the joke, not the player |
| b3 | Starts every sentence with "As a competitor." | nobody says this; it does not land on first read |
| b6 | The GOAT. The rest of the table is the petting zoo. | slang with a shelf life |
| b6 | Genius. This explains why you're insufferable at trivia night. | "insufferable" is the one word the style guide forbids in spirit |

Also dated or brand-leaning: "On pace to become the friend who posts their Wordle score unprompted." (2022),
"Your Venmo memos have gotten noticeably funnier.", "Watches Jeopardy standing up." (fine, keep), "Like a Roomba…"
(fine, keep). "New player smell." (provisional) is thin.

---

## 4. Copy (COPY.md and app.js against the voice)

Voice check passes: no exclamation marks except Bravo!, no emoji, names not roles, short declaratives, American
spelling. The mismatches are between COPY.md and what the client actually says; either is acceptable, but one
document should be true:

| Where | COPY.md | app.js | note |
|---|---|---|---|
| Lobby hint | Three to play. | `2 of 3 needed. Up to 8.` (`:299`) | app.js is clearer; update COPY |
| Write placeholder | Your caption | `Write the caption.` (`:339`) | "Your caption" is less instructive; keep app.js |
| Steal heading | Take a chip. | `Take a chip` + `Tap any chip that isn't yours.` (`:494-496`) | the second line is the kind of "fun copy" the brief cuts; the heading is enough |
| Steal, others | Nick is choosing a chip to take. | `Nick is choosing a chip.` (`:498`) | app.js better |
| Flip, others | Nick is flipping the Closed Caption. | `Waiting for Nick.` (`:512`) | COPY better: it names the moment |
| Last chips heading | Last chips. | absent (`:484`) | add it; the phase change is otherwise only a clock |
| Drop line | The chips are down. | absent (`:488`) | fine absent; the drop speaks |
| Reveal, stolen tag | taken from Sam | `(taken)` (`:530`) | COPY better (item 8) |
| Reveal, revenge | Nobody found it. Nick takes four. | absent | add (item 8) |
| Ending 3 heading | Tonight's framed caption | `Framed tonight` (`:563`) | either |
| Ending 3 prompt | Pick one. Not your own. | `Two or more beat the real one. Vote for one that isn't yours.` (`:592`) | COPY is the voice; app.js explains |
| Ending 3 waiting | Waiting for Sam and Dana to vote. | absent | add (item 21) |
| Ending 4 waiting | Waiting for Nick to deal again. | `Waiting for Nick.` (`:619`) | either |
| Ending 4 note | — | `Play again keeps the table and the settings and deals a fresh deck.` (`:612`) | over-explains; "Play again: same table, fresh deck." or nothing |
| Join, host | — | `Open a room`, `Three to eight phones at one table. Friends on a call work too.` (`:183-184`) | good; add to COPY |
| Reveal, others | — | `Nick is reading.` (`:539`) | same line as the Read phase; acceptable, "Nick is revealing." is not better |
| Server line | No captions this round. New cartoon. | `Nobody wrote. Another cartoon.` (`engine.js:293`) | engine's is better |
| Rules page | "about one round in seven" | engine 15% ≈ one in seven | fine |

Two small voice slips in app.js: "Well played." under the winner's name (`:572`) is the only line that
congratulates (the brief's "no 'fun' copy"; the standings do the work), and the Ending 4 headline "Dana took it."
after Ending 1 already said "Dana wins." says the same thing twice in four screens.

---

## 5. The engine's open doubts and the Decisions, one line each

- Doubt 1 (clock restarts on a skip): agree; the table asked for a new cartoon, it should get a full clock.
- Doubt 2 (Once around with a late joiner adds a round): agree; "everyone has dealt once" is what players will
  expect, and a late joiner who never deals would feel like a spectator.
- Doubt 3 (no framing before the reveal): agree, and it is required by §2.7's "the real caption can never be framed";
  the Bravo count can still show live, the frame cannot.
- Doubt 4 (one-fake round goes ahead; nobody-wrote redeals): agree on both; add the COPY line for the redeal.
- Doubt 5 (skip a dealer whose phone is 2+ min off): agree; it keeps the table moving and the seat still deals next lap.
- Doubt 6 (`changed` by double serialization): engineering's call; harmless at this size.
- Decision "a caption equal to the real one is refused": **rule differently** — it leaks the real caption (item 1).
- Decision "revenge counts stolen chips as the dealer's": **rule differently** — revenge should test who *placed*
  the chip, or the steal becomes a 6–9 point tap (item 2).
- Decision "late joiners sit out, deal when reached": agree; build the sitting-out screen (item 10).
- Decision "Bravo refused on the face-down slot before the flip": agree.
- Decision "ending step 2 skipped when nothing framed": agree; and gate step 2's Next on the votes (item 21).
- Decision "names trimmed to 20": agree.

---

## Verdict

Would a table of clever adults have a great night with this build? Mostly yes, and for the right reasons: the deck is
genuinely funny at the New Yorker register the owner asked for, the screens are quiet and never leave anyone
guessing whose tap it is, and the beats (drop, glide, flip) land as comic timing rather than animation. The round
has a real arc: write, read aloud, bet blind, watch the dealer rob someone, flip, reveal one by one. What would
dull the night is not the rules but legibility and the ending: scoring arrives as bare numbers so the table
learns the game slower than it should; Bravo (and therefore the frame, the product's signature) is only available
while the dealer pauses; and the verdict screen, which should be the last laugh, hands out lines that have nothing
to do with what just happened. The three changes that matter most: (1) label every point at the reveal
("+1 Sam, back", "+4 Nick, revenge", "taken from Sam") and keep the round's captions with Bravo! on the Scores
screen so frames can still land; (2) pick verdict lines by tonight's finish before the rating band, so the winner is
never told they are a contender for fourth; (3) fix what the How to Play demo teaches (the face-down caption *can* be
the real one; no consolation for a chip stolen off the real one; a tap on a caption should stage a chip, not skip the
step) and stop the "That one is taken" refusal from outing the real caption. After those, the default game length
(items 22) and the staged-chip opacity (item 11) are the two things a first table will complain about out loud.
