# Closed Caption — game design and humor review, round 2

Reviewer: independent (party-game design, dry-humor editing). Fresh pass against BRIEF.md §1–§2 as amended by
qa/RULINGS_R1.md, PROTOCOL.md Decisions (incl. "Added after review round 1"), ENGINE_NOTES.md and COPY.md.
Read in full: engine.js, deck.js, rating.js, public/app.js, public/howto.js, test/rulings.test.js, test/engine.test.js;
public/rules.html and public/style.css where the rules or the table experience depend on them.
Ran: `node qa/e2e.mjs 375x667` (50 screens, all green, ~2 min) and walked qa/e2e/375x667/ in order; stepped the How to
play demo by hand at 375×667 (17 steps, no console errors, no overflow); `node --test test/` 81/81.
Humor sample: 100 cards from ids 700–999 (30, every fourth) and 1000+ (all 70), each read against its image;
100+ verdict lines across `won`, `last`, `provisional`, `b0`, `b3`, `b6` (all of each pool read).

## Rule fidelity — what I verified and found correct

Every scoring path in `engine.js scoreRound` (462–485) matches BRIEF §2 as amended: blind +2 / face-down +5 / late +1
on the real caption, paid to the chip's *owner* (so a stolen chip pays the dealer with its blind/face-down status carried,
line 472); writer +2 per chip on a fake, stolen or not (478); +1 `returned` to the original placer of a chip stolen off a
fake (479); revenge +4 only when no chip *placed by* another player ends on the real one (464, 471, 484 — R4, and
"stealing the only correct chip pays the chip, not the revenge" falls out of it). The merged real caption (R3) pays the
merging writer +2 per other player's chip (474) and is `mine` for them (368, 776); the refusal wording for a match with
another player's caption is exact and the real one never outs itself (325–327). Bravo window is reveal+scores only, for a
revealed fake, never your own, set-not-toggle (503–514); framing = majority of the other *active* players, on either
screen, framed line as the message (517–526). Steal pool excludes the dealer's own chips (433); no stealable chip → flip
with the line (420–423). Late chips: two allowed after the flip (R5, 382); late clock ends early (410–412). Game end:
laps by `nextSeat` with gone/away-2-min seats skipped (564–573); First to 20 ends at the first round that ends with ≥ 20
(590); ties → fooled → shared (600–605); `finish` shares places (612–615); late joiners at the lowest score, sitting out
the current round (154–160, 62). `rating.settle` picks `won` for finish 1, `last` for the lowest score at 4+, `provisional`
for the first three games (160–162) — R8. Views leak nothing early (773–784). The How to play demo's numbers are right
(Dana +4 for two chips incl. a late one; Nick's stolen chip on the real pays +2 and nothing back to Dana; no revenge because
your chips sit on the real one; scores 4/4/2/2).

I found nothing at must level in the rules. There is one must in the table experience.

## Findings

### 1. MUST — Scores screen at 360×640 and 375×667: a blank band where the print and the real caption should be
Evidence: `qa/e2e/375x667/30_scores_dana.png` (and `_nick`, `_sam`, `_lee`), `qa/e2e/360x640/30_scores_dana.png`;
reproduced with the `scores_three` fixture: at 375×667 the figure is `display:none`, the keepsake ("The real caption …")
is gone, and the action column is centred, leaving ~100 px of empty paper above the table and ~90 px below; with four
players (the e2e) the top gap is ~150 CSS px. Cause: `public/app.js:115–117` adds `no-print` when the print box would be
under 200 px, and `public/style.css:192–193` then hides the whole `.figure` — keepsake included — and centres `.action`.
At 390×844 the same screen is right (print + "The real caption · Same time tomorrow. No peeking." + table + list).
Why must: this is OWNER_FINDINGS 1 / D1 ("the cartoon fills the space; no empty bands") on the screen the table looks at
longest (the banter moment, D3), at two of the four shipping sizes, for the two most common table sizes (3 and 4). It also
removes the one thing people want to re-read while they banter: the real caption.
Change: (a) never hide the keepsake — move it out of `.figure` (render it as the first child of `.action` on scores, or
keep `.figure` visible with only `.box` hidden); (b) lower the drop threshold to ~110 px — a small print beside the
real caption is a magazine spot illustration, not a stamp, and beats blank paper; (c) under `.no-print`, `.action`
should `justify-content: flex-start` with the list absorbing the rest, so any slack falls at the bottom under the button,
never above the standings. Re-shoot 30_scores at 360×640 and 375×667 for 3 and 4 players.

### 2. SHOULD — Rules page still teaches the pre-R1 Bravo window
Evidence: `public/rules.html:41` "From the reading until the next deal you can give any caption but your own a Bravo."
COPY.md §(a) "The frame" says the same. R1 moved Bravo to the reveal step and the Scores screen; the app does exactly
that (`app.js:700, 728`). A player who reads the rules will look for Bravo during the reading and not find it.
Change: "Once a fake is revealed, and until the next deal, you can give it a Bravo — on the reveal and on the scores."
Update COPY.md §(a) to match.

### 3. SHOULD — Caption of the Night: "Waiting for Sam and Dana to vote." can never show
Evidence: `app.js:781` filters `p.voted === false`, but the view has no `players[].voted` (`engine.js:758–766`), so the
line is always "Waiting for the table to vote." COPY.md has the named line. Names are what make the host say "Lee, vote."
Change: add `voted: game.phase === 'ending' && game.finaleVotes[p.id] !== undefined` to the player view (secret-safe:
it says who has voted, not for what) and keep the client as is; or compute `pending` from `voters()` server-side as
`ending.waitingOn: [pid]`.

### 4. SHOULD — The strip line duplicates the body line at three moments
Evidence: `qa/e2e/375x667/29_reveal_4_nick.png` — "Nobody found it. Nick takes four." in the strip and "Nobody found it."
in the block directly beneath (`app.js:695` vs the message from `engine.js:492`); `39_dealer_away_nick.png` — "Dana's phone
has gone quiet." twice (strip message `engine.js:708` + `waitLine` `app.js:184`); the flip line "The Closed Caption was the
real one." lives only in the 2.4 s turn-over beat (set at `engine.js:445` with `at == phaseAt`, stale once `late` begins,
`app.js:265`), so it vanishes as the text becomes readable. Comic timing wants one line per beat, landing when it can be read.
Change: in `momentLine`, suppress the strip when the body already carries the same sentence (revenge on the real
caption's step; dealer-quiet when `waitLine` is rendering it); for the flip, keep the message through `late` (allow
`msg.at >= g.phaseAt - BEAT_FLIP_MS - 50` for that line) so it reads for its four seconds.

### 5. SHOULD — Bravo! is the only text control without the text-control affordance
Evidence: `25_reveal_framed_lee.png`, `30_scores_dana.png`: "BRAVO!" is muted small caps identical to "SAM WROTE IT" next
to it. Every other text control (Skip this cartoon, +20 s, Copy link, Leave) carries the hairline underline from
`style.css:100–104`; `.bravo` (`style.css:297–305`) does not. On the Scores screen, where R1 expects most framing to
happen, a first-night player cannot tell the control from the credit. The target is 44 px (good); it just doesn't look
tappable.
Change: give `.bravo` the same `text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--rule)`
and ink the underline when pressed; nothing else.

### 6. SHOULD — How to play: your own caption is never revealed, and reads "Someone wrote it" on the scores
Evidence: stepping the demo at 375×667, step 16 (scores): the third fake shows "SOMEONE WROTE IT". `howto.js:35` sets
`authorId` on A, the Closed Caption and the real one, never on B (`l[2]`, yours), so `nameOf(null)` falls to "Someone".
The reveal also jumps from "2 of 4" to the real caption at "3 of 4" and never shows B ("You wrote it. Nobody fell for it.").
Change: at stage ≥ 6 set `l[2]` to `{ authorId: YOU, revealed: true, real: false }`; optionally add a 7 s step between the
Bravo step and the real caption showing B revealed — "Your fake. Nobody fell for it. That happens." — so the progress
reads 3 of 4 then 4 of 4 and the demo tells the whole truth about a round.

### 7. SHOULD — Verdict lines that assert a count the game did not check
Evidence: `public/verdicts.js:56` "lost to you twice tonight", `:79` "Twice.", `:86` "fooled you four times", `:95` "took
your chip twice", `:107` "picked the real caption once", `:191` "got your vote every time", `:41` "Nobody saw the real
caption". These are specific claims in a game whose whole voice is specificity; when the number is wrong (often), the line
reads as a bug, not a joke. `:191` is also a rules error: chips on the real caption *score*, so "the real caption got your
vote every time" cannot describe a b0 night.
Change (same bar, same length):
- :56 → "The real caption lost to you tonight. It has filed a complaint."
- :79 → "The caption everyone fell for was yours. Again. Showing off."
- :86 → "Last. The real caption fooled you more than once. It was well written."
- :95 → "Last. The dealer took your chip. Take it personally."
- :107 → "Last. You found the real caption at least once. Nobody can take that away. The dealer tried."
- :191 → "Backed the fakes all night. Loyal to the wrong people."
- :41 → "Few saw the real caption. Several saw yours."

### 8. SHOULD — Verdict cuts (voice, duplicates, borrowed jokes)
- `verdicts.js:196` (b0) "Finished last by a margin visible from the kitchen." duplicates `:48` (won) "Took the night by a
  margin visible from the kitchen." — the winner and the last-place player can get both on one screen.
  → "Finished last by enough that the math was checked, out of kindness."
- `:351` (provisional) "Rating loading. Please hold. Your call is important to us." reuses the joke of card #716's real
  caption ("Your call is important to us. Your appendix, less so."); a player can see both in one night.
  → "Rating pending. The committee is still eating."
- `:139` (b0) "Mathematically eliminated during the national anthem." — sports-page stock.
  → "Eliminated before the second cartoon. Somebody checked the math. Twice."
- `:611` (b6) "Undefeated. Already calling the ’72 Dolphins." and `:624` "…the Washington Generals." — two American
  sports references in one pool that a New Yorker/Times reader abroad, or under forty, will not get.
  → "Undefeated. Has started saying ‘dynasty’ near children." / "A one-player dynasty. The rest of the table is scenery."
- Motif density: "ride home / drive home" appears 6 times across pools (won :3, :7; last :35; b3 :5 …) — thin to ≤ 3,
  as R8 did for group chat / fantasy league / book club (those are at 4/2/4: fine). "Wedding" 7, "crossword" 5, "dog" 5:
  acceptable, but no more of them.
No exclamation marks, no straight apostrophes anywhere in the file (checked all 709 lines) — R8's curly-quote pass held.

### 9. SHOULD — Caption cuts (from the 100-card sample; the rest are strong)
- #860 "Dawn Patrol" (`cards.json:3738`) "It's always five o'clock at Gate 12." — the one borrowed phrase in the sample
  ("it's five o'clock somewhere"). The drawing (a nun with a beer, a baby in a stroller, 7 a.m. on the clock, planes
  outside) deserves its own line. → "Nobody at this bar is in this time zone."
- #868 "Blackout" (`cards.json:3967`) "I'll see your streaming service and raise you a cable box." — explains the
  joke (buffering wheel on the TV, father holding a fan of playing cards). → "Your grandfather called this the test pattern."
- #992 "Undersea" "Have you tried unplugging it and plugging it back in?" — the one tech-support cliché; the drawing
  (a shark chewing the cable, a diver with a clipboard) can carry something drier. → "Ticket closed. Root cause: shark."
Everything else in the sample lands and reads at phone size; the 1000+ run in particular (Dibs, Discharge, Observer,
Regular, Pre-Existing, Reference Mass, Hot Work, Mayfly, Liars' Table) is the best writing in the deck. Nothing in the
sample is on the nose, nothing has an exclamation mark, no duplicates across the 584 cards.

### 10. NICE — Reveal does not say which caption was the Closed Caption
Evidence: `28_reveal_3_sam.png`: "He said the proof would be short. Nick wrote it." — it was the face-down one, and the
table's whole bet was about it. Change: for `c.faceDown` fakes, "Nick wrote it. The Closed Caption."; for the real one
the existing flip line covers it.

### 11. NICE — Ending step 3 heading echoes itself
Evidence: `46_ending_voted_nick.png`: header "Caption of the Night" and the line "Caption of the Night: Sam." Change the
closed-vote line to "Sam’s. Three votes." / "Shared." and keep the header.

### 12. NICE — Verdict row title has no separator
`app.js:772` renders "1,612 Master +12"; COPY says "1,312 · Candidate". Change to `` ` · ${v.title} ` ``.

### 13. NICE — Held-back chip has no reminder after Place
`16_bets_placed_dana.png`: after placing one chip the tray collapses to "Placed. Waiting for Nick." with no sign of the
chip still in hand; the Last chips screen rescues it, but "Placed, one in hand. Waiting for Nick." costs nothing.

### 14. NICE — Tests: rulings with no assertion
`test/rulings.test.js` R1 tests cover Bravo during the reveal (206–236) but nothing asserts (a) a Bravo *on the Scores
screen* is accepted and can frame, (b) a Bravo after Next round is refused ("Nothing to applaud yet."), (c) a Bravo on
a not-yet-revealed caption during the reveal is refused. `deck.js` "never two of the same tag in a row" and easy→hard drift
have no test at all. First to 20 asserts only that someone has ≥ 20 at the end, not that the game ended at the *first*
such round. The code does all of these (`engine.js:505–510`, `deck.js:86–96`, `engine.js:590`); the suite just would not
notice a regression.

## Table experience, summarised

Every role knows whether to tap or wait at every step: dealer buttons are the one primary; everyone else gets a named line
(reading, choosing a chip, flipping, waiting). The betting teaches itself in one round: hand of two chips, tap a row, the
hint moves "Tap a caption to bet." → "One more, or place." → "Double Down." → "Place both", ghost rings on the row, your
own row marked "yours". The drop, the glide and the flip each land as one beat. No dead moments; the only rushed one is
the flip line (finding 4). The demo is honest to the rules after D9 (face-down "usually a player's, sometimes the real
one"; the stolen-off-the-real chip pays the dealer with nothing back), paced at ≥ 10 s on every betting beat, waits for a
real tap, and uses the real renderers — with the one hole in finding 6. The copy voice holds throughout: short
declaratives, names, no exclamation marks outside Bravo!, "face-down" and "the Closed Caption" everywhere.

## Verdict

NOT YET. The rules are implemented faithfully to BRIEF §2 as amended by the R1 rulings, the humor clears the bar, and the
table always knows what to do — but the Scores screen, the banter moment the rulings put so much on, ships with a blank
third of the screen and no real caption at two of the four required sizes for three- and four-player tables (finding 1).
Fix that one layout rule (and ideally 2–6, each under an hour), re-shoot 30_scores at 360×640 and 375×667, and this ships.
