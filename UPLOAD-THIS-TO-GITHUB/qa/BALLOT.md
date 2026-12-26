# Closed Caption — panel ballot (Dec 26)

Compiled from PANEL_A_partygame.md, PANEL_B_appdesign.md, PANEL_C_nytgames.md, PANEL_D_indiefeel.md against the ground
rules in PANEL_BRIEF.md and the owner's rulings in RULINGS_R1/R2/R3. Four voters; an item is built with 3 of 4 votes.
Where an item carries lettered variants, vote the item and name the variant; the variant with the most names among the
item's yes-votes is built (ties → the cheaper one). Items are ordered by area, then by impact within the area.

35 items. Excluded proposals are listed at the bottom with the reason. Defects follow; they are fixed regardless.

---

## Gameplay

### B1. Keep the flip silent; name the Closed Caption as real at the reveal
Proposed by: A (P1)
Area: gameplay
Change: engine.js `flipIt` stops emitting "The Closed Caption was the real one." at the flip; app.js drops the FLIP_LINE
special case in `momentLine`. The sentence moves to the reveal of the real caption, whose "who" line reads "The real
caption. The Closed Caption." (mirror of "Nick wrote it. The Closed Caption."). COPY.md's server line moves from the flip
to the reveal. The flip still turns the text over on every phone. Note: this reverses R2 C7's "survive the beat" placement
(a reviewer-originated ruling); it is on the ballot by the owner's leave.
Why: With the line on the late-chips screen (23_late_*) the last chip is either a free +1 on a known winner (~15% of rounds)
or steered away from a proven fake (the rest); the one decision the phase exists for is made for the table.
Cost: S
Risk to the spirit: none

### B2. One tap after the steal: the button is the Flip
Proposed by: A (P4), D (P2)
Area: gameplay
Change: `dealerStep` case `'stolen'` calls `flipIt` directly instead of `setPhase('flip')`; the Stolen screen's held button
(after the 2.5 s hold) reads "Flip the Closed Caption". The unflipped `flip` phase remains only for the no-steal path
(`afterDrop` → flip when nothing was stealable). Tests for stolen → flip update.
Why: 20_stolen_nick and 21_flip_nick are the same list, chips and print with a different button: one dead dealer tap per
round, 8–16 a game, on the phone the whole table waits for.
Cost: S
Risk to the spirit: none

### B3. Reveal in rising order: fewest chips first, most-fooled fake last, then the real one
Proposed by: A (P2)
Area: gameplay
Change: engine.js `startReveal` sorts the fakes by chips on them ascending (ties keep list order) before appending the real
caption. "n of N" and everything else stay as built.
Why: Today the reveal runs in list order (24–29_reveal_*), so the four-chip fake can land on tap 1 and the next three taps
are air; a reveal is a countdown and the biggest fake belongs directly before the real one.
Cost: S
Risk to the spirit: none

### B4. Show the fakes nobody bet on together, on one reveal step
Proposed by: A (P3)
Area: gameplay
Change: When two or more fakes have no chips, the reveal's first step shows them as a short list (caption style, "Dana
wrote it" under each, a Bravo! on each that isn't yours) under one line, "Nobody fell for these." Fakes with chips keep a
step each; the real caption keeps its own; progress counts steps, not captions. Engine: `revealOrder` entries may be a
group of keys; `revealNext` reveals the group at once; Bravo and framing unchanged per caption.
Why: At eight phones the dealer taps nine times through the same print (390x844-8p "1 of 9" … "9 of 9") and three or four
of those are "Nobody fell for it."; dead taps lose the room.
Cost: M
Risk to the spirit: medium (BRIEF §2.7 says one tap per caption; this keeps a tap per caption that mattered — voters should
weigh whether a grouped step dilutes the writer's moment)

### B5. Stage the reveal within one tap: caption, then author, then the chips
Proposed by: D (P1)
Area: gameplay
Change: On each reveal step (`RevealBlock`, app.js ~930) all slots are rendered but land in three beats: caption at 0 ms;
"Sam wrote it." at +900 ms; chips line, points and Bravo! at +1,600 ms (200 ms opacity fades; reduced-motion: all at once).
The dealer's Next is held until the last beat lands (C12 hold 500 → 1,800 ms on `reveal:*` only). Slot heights are already
reserved (M1), so nothing moves.
Why: Today the whole answer is on screen the instant the dealer taps, so the table's eyes are on the +8 while the caption
is being read; the gap between "who wrote this?" and the name is the joke's timing.
Cost: S
Risk to the spirit: low (text fades, not cartoon motion; still, the owner has just ruled against movement as distracting —
voters should weigh a 1.6 s staged landing against "no stalls")

### B6. The steal is staged, then taken; the whole board in view
Proposed by: D (P3)
Area: gameplay
Change: On the dealer's steal screen a tap on a chip stages it (dealer's ghost ring where it sits; line under the list
"Take Sam's chip?") and the primary button "Take Sam's chip" commits (`steal {chipId}`); another chip restages; tapping the
staged chip clears it. Each stolen chip is its own target (today a run of two of Sam's chips is one button that always
takes `gr.chips[0]`). On this screen the print gives way whenever the list would scroll (C3 `full-list` rule applied to
`steal`, dealer only; "See the cartoon" in the strip).
Why: 18_steal_nick: the round's most consequential tap lands on a 14 px dot with no confirmation or undo, and in
05_steal8_nick the dealer must scroll to see the chips on H; staging is the language the bets already use.
Cost: M
Risk to the spirit: none

### B7. The blind-bet clock grows with the list
Proposed by: D (P8)
Area: gameplay
Change: `BETS_MS` becomes 30 s for up to five captions, plus 5 s per caption beyond five, capped at 50 s (engine.js
`openBetting`); the +20 s control and end-early-when-all-placed stay; How to play copy unchanged.
Why: 03_bets8_sam: nine captions, two of them two lines, 30 s; at a full table someone taps +20 s every round before
reading C, which makes the extension the default and the control noise.
Cost: S
Risk to the spirit: none (a timer, not the betting rule R1 keeps)

### B8. Hold "Next round" on Scores for the Bravo window
Proposed by: D (P12)
Area: gameplay
Change: On Scores the dealer's "Next round" / "See the results" button appears after a 4 s hold (the `appear` pattern the
Stolen screen uses), not the 500 ms C12 hold. The Bravo window still closes on the tap.
Why: R1 made Scores the place where most framing happens and the engine closes the window at Next round; a dealer tapping
on reflex ends the banter before the table has read the list.
Cost: S
Risk to the spirit: low (a hold is a stall if invisible; the button fading in at 4 s is the cue)

### B9. Scores "This round": sort by chips fooled and say how many
Proposed by: A (P12), C (P4), D (P5, the list part)
Area: gameplay
Change: `Scores()` lists the round's fakes by chips fooled descending (ties: framed first, then Bravo count) instead of
list order. The fooled count is shown on each row, by variant: (a) in the by-line as small caps, "Lee wrote it · fooled 3",
omitted when zero (C); (b) as plain 10 px dots after the by-line, "Lee wrote it ● ● ●", no names (D); (c) sort only, no
count (A). Eight-player compact rows keep it.
Why: 30_scores: Lee is +10 and the list beside the standings does not say why; the fake that caught the table is what the
banter is about and at eight phones it can sit under the "4 more" cue.
Cost: S
Risk to the spirit: none

## Onboarding

### B10. Cut How to play from 17 steps
Proposed by: A (P11), B (P5), C (P14), D (P9)
Area: onboarding
Change: `howto.js steps()` is cut, by variant: (a) 7–9 beats, ≈ 70–90 s — the deal/write · the Closed Caption (with "Nick
reads them aloud, then opens the betting") · blind bets (waits for the tap; Double Down shown on the second tap) · the drop
and the steal · the flip and the last chip · the reveal with Bravo! and Framed · the real caption and its prices · scores
(A 8 / B 9 / D 7; the builder picks the count that fits C4's two-line lesson limit at 360 px); (b) 14 steps — merge 4 into
3, 7 into 6, cut 15 "Your fake. Nobody fell for it." (C). In both, betting beats keep ≥ 10 s (D9), tap-to-bet pause,
Back/Next, and the closing card with Host a game.
Why: Seventeen dots at the foot of the first screen (qa/shots/howto_390x844) read as a course and the demo runs ~2 min 40 s;
nobody at a table watches past the fourth, and a demo teaches only if it gets finished.
Cost: M (a) / S (b)
Risk to the spirit: none

### B11. Tell the dealer the job in one line
Proposed by: A (P5)
Area: onboarding
Change: Two lines in the existing small hint style. Lobby, under the seats: "Nick deals first." Read screen, dealer's phone
only: "Read them aloud. Then open the betting." Other phones unchanged.
Why: Reading aloud is the shared screen this game doesn't have and nothing in play says to do it; 12_read_nick is a list
and a button, so a first-time dealer taps Open the betting in four seconds.
Cost: S
Risk to the spirit: none

### B12. The invite lands as "Nick's table"
Proposed by: B (P2), C (P11)
Area: onboarding
Change: server.js `/g/:code` renders index.html with per-request OG tags: title "Nick's table · Closed Caption" (or
"Closed Caption · Room TLTT"), description "Room TLTT. Everyone sees the same cartoon; everyone writes a fake caption.
Three to eight phones." (host's first name from the room; generic when the room is gone), `og:url`, absolute `og:image`,
`twitter:card summary_large_image` (the root page's relative `og:image` is a defect, fixed anyway). Variant (b) also
rewrites `__CC_ROOM__` so the Join screen, when the code came from the address (`net.codeFromUrl()`), reads "Nick's table"
as the heading, shows the code as static text, focuses the name field, and replaces "The code is on the host's phone, four
letters." with "Your first name is all it needs." Variants: (a) OG preview only (C); (b) OG preview + Join greeting (B).
Why: The invite is shared into iMessage/WhatsApp, which render the preview; today it is the generic card and the Join form
tells a guest to go find a code they already have.
Cost: S (a) / M (b)
Risk to the spirit: none

### B13. One door in: cut "Rules" from the Home links
Proposed by: C (P9)
Area: onboarding
Change: Home links become `How to play · The Gallery`. The rules page is reached from the end of How to play ("That's it."
gets a text link "The rules in full") and from the lobby header beside Gallery. `/rules.html` stays at its URL.
Why: Two doors with near-identical names to the same knowledge; a first-time guest has 90 seconds and one tap and should
not be given the choice.
Cost: S
Risk to the spirit: none

## Lobby

### B14. Default to Once around at six or more phones; tell the truth about the length
Proposed by: A (P6)
Area: lobby
Change: When the sixth seat fills, the Length row's default moves to Once around (host can still pick Twice or First to
20; a host who has already touched the row is left alone). The estimate under the row uses rounds × (timer + 1.5 min +
20 s × players) instead of R11's rounds × (timer + 2.5 min). Note: amends the R11 formula, not a rule of play.
Why: Twice around at eight phones is sixteen rounds, 70–100 minutes at the 2 min timer, and the lobby says "About 72
minutes" at best; a party game's good night is 25–40 minutes and a second game asked for.
Cost: S
Risk to the spirit: none

### B15. Invite through the phone's share sheet
Proposed by: A (P9), B (P6)
Area: lobby
Change: Host lobby: under the QR, "Copy link" becomes "Send the link" where `navigator.share` exists (text "Join my table at
Closed Caption: <link>"), "Copy link" otherwise; QR and printed URL remain. Variant (b) additionally changes the guest's
lobby (`Lobby()` when `!hostMe`): room code large, a single "Invite" text control (share sheet, copy fallback), and the QR,
URL line and Copy link dropped; seats move up and "Waiting for Nick to start." gets air. Variants: (a) host control only
(A); (b) host control + guest lobby cut (B). D6 (QR + link + Copy) is kept on the host's phone in both.
Why: Most seats are filled by a text, not a scan across the table, and copy/switch/paste/send is four steps; on the guest's
phone (04_lobby_sam) the QR, URL and Copy link take the top 40% of a screen whose only job is who is here.
Cost: S
Risk to the spirit: none

### B16. The lobby after Play again remembers the game just played
Proposed by: C (P12)
Area: lobby
Change: In `Lobby()` when `g.gameNo > 1` (or `g.lastResult` from `play_again`), one muted line under the seats: "Last game:
Nick won. Dana took Caption of the Night." (second sentence only when there was one). Gone once Start is tapped.
Why: 52_lobby_again is indistinguishable from a first lobby and the second game is where rematches live.
Cost: S
Risk to the spirit: none

## Design

### B17. Put one drawing on the Home screen
Proposed by: B (P4)
Area: design
Change: Between the tagline and the buttons, one still print at most 34vh tall (hairline frame, 12 px margin, no caption,
no title), drawn from a fixed hand-picked set of six "cover" cards that deck.js excludes from play (tag `cover`), rotating
by day; tap opens the zoom. At 360×640 the print drops to 26vh so Host/Join and the links fit without scrolling; the
wordmark stays 54 px on tall phones, 44 px on short ones.
Why: The drawings are the product's strongest asset and a newcomer never sees one before Host or Join; a magazine has a
cover illustration.
Cost: M
Risk to the spirit: low (a still print on paper; the only risk is a weak cover card setting the tone)

### B18. Reading size for the dealer on Read
Proposed by: C (P10)
Area: design
Change: On the Read screen, dealer's phone only (`Read()` when `isDealer()`): captions at 20 px / line-height 1.3, letters
14 px, the print capped to 40% of the figure's height so the list takes the room; reverts at "Open the betting." Other
phones unchanged.
Why: 12_read_nick: the dealer performs the round from a 17 px italic list under a 700 px print; only the reader needs it big.
Cost: S
Risk to the spirit: none

### B19. Scores: cut the print, let the banter list breathe
Proposed by: D (P5, the layout part)
Area: design
Change: On Scores (`Scores`, app.js ~985; `fitPlay` loose-figure logic) the print is dropped on every phone; the keepsake
line ("The real caption · …") stays at the top of the column (C5). With the print gone "This round" has room for four to
six rows without a "1 more" cue; the compact-standings rules for ≥ 6 seated stay.
Why: 30_scores_sam at 390×844: a 420 px print the table has looked at on six consecutive screens, and under it the banter
list (R1) cut to three rows with "1 more" at a table of four.
Cost: S
Risk to the spirit: low (one screen per round without the cartoon; the keepsake keeps the round's wit on the page)

### B20. Give the fakes their full measure on the Scores list
Proposed by: B (P7)
Area: design
Change: In `Scores()` "This round", move the Bravo! control and count off the right-hand column onto the by-line,
right-aligned on the baseline of "LEE WROTE IT" (the layout REVIEW5 L1 already uses for your own row), so every caption
spans the column; the `li` grid becomes one column; the Bravo! tap target stays 44 px by vertical padding.
Why: At 360×640 (30_scores_nick) three of four fakes wrap to three lines in a 60%-wide column beside an empty Bravo! slot
and the list loses its fourth row.
Cost: S
Risk to the spirit: none

### B21. Let a stolen chip remember whose it was
Proposed by: B (P12), D (P6)
Area: design
Change: A stolen chip renders filled in the dealer's color with a 1 px outer ring in its original owner's color
(`.chip.stolen`, `--from`) on every list from the glide onward (Stolen, Flip, Late, Reveal chips line, demo); the C2 glide
ends in that state. Its small-caps label reads "NICK · WAS SAM'S" when it stands alone, "NICK" when it runs with the
dealer's other chips (B's label; D leaves labels as built — builder's call, hairline only). The reveal's "Sam's, now
Nick's" wording stays.
Why: After the 1.2 s glide row A reads "● NICK ● SAM ● NICK" (20_stolen_*) and the story of the steal lives only in the
line under the list, which is gone by the flip; the fact matters for the late chips.
Cost: S
Risk to the spirit: low (one more mark in the chip vocabulary; it must stay a hairline)

### B22. Keep the held chip in view until the last chips
Proposed by: D (P7)
Area: design
Change: From "Placed, one in hand." through the drop, steal, stolen and flip screens, the strip's right slot (empty there
today) shows the player's remaining chip(s) as filled 14 px chips in their color with "in hand" in small caps. On the Late
screen the hint reads "Last chip. It pays one." / "Last chips. One each." instead of "Last chip(s)."
Why: 16_bets_placed_dana → 21_flip_dana: the held chip is four words in a waiting line, vanishes for four screens, then a
tray asks her to spend it; holding back is the betting's only strategic decision and the +1 is the fact she needs.
Cost: S
Risk to the spirit: none

### B23. Chips on their own line, always
Proposed by: B (P9)
Area: design
Change: In `CaptionRow`, when a row has dropped chips (`showChips` and `c.chips.length`), give `.cap-meta` `flex-basis:
100%` so the chip set always starts a new line under the caption, left-aligned under the first letter, instead of trailing
a short caption on the same line.
Why: In the drop, steal and flip lists (360x640/17_drop_nick) chips sit under A and B but after C on the same line, so the
eye hunts in two places under twenty seconds of table pressure.
Cost: S
Risk to the spirit: none

### B24. Show the caption while asking "Fix the spelling?"
Proposed by: B (P8)
Area: design
Change: In `Write()` when `S.typo` is set, keep the player's caption visible above the prompt in the caption style (italic,
muted) with each flagged word underlined in accent at hairline weight, and set the prompt beneath as "Fix the spelling?
teh → the" with Keep it / Fix it. (The sent-line polish mismatch is a defect, fixed anyway.)
Why: The prompt (390x844/08_write_typo) replaces the field entirely, so the writer is asked about a word they can no longer
see in context.
Cost: S
Risk to the spirit: none

### B25. One clock format: m:ss throughout the write timer
Proposed by: B (P11)
Area: design
Change: `fmtClock` returns "1:52" and "0:52" for the writing clock (and the strip's clock) instead of switching to "52"
when the minute hand crosses zero; the bets clock (30 s, 24 px in the tray) stays a bare number. Under ten seconds the
accent, as now.
Why: A number that changes shape mid-count is a jolt where nothing else moves, and "52" alone at the top right of the Write
screen (07_write) reads as a score or a round.
Cost: S
Risk to the spirit: none

### B26. The drop is a riffle, not a blink
Proposed by: D (P10)
Area: design
Change: In the drop beat (`Drop`, `chip-in`), chips animate in with a 40 ms stagger in list order (row by row, then chip by
chip within a row), total under 500 ms, each still the 240 ms scale-in; the 1.5 s beat is unchanged. Reduced motion: no
stagger.
Why: 17_drop_*: twelve chips appear in the same frame and read as a page refresh, not as chips landing; a stagger gives the
eye the direction the steal screen needs it to have.
Cost: S
Risk to the spirit: medium (it is chip motion inside an existing beat, not cartoon motion, but the owner has just ruled
movement "too distracting" and R1 says no animations beyond the beats — voters should weigh it on that basis)

## Sharing

### B27. Share a framed caption with its drawing, from the Gallery and the ending
Proposed by: A (P7, P8), B (P1), C (P1), D (P4)
Area: sharing
Change: `gallery.js share()` and a new Share text control under the framed card on the ending (`FramedCard`: the one-framed
step and the Caption of the Night step; Play again / Done stay in view at 360×640) share the framed fake with its cartoon
instead of the home URL. Variants: (a) a rendered 1080×1350 PNG on a canvas — paper, the print with hairline frame, the
caption in Newsreader italic beneath (max 28 em), credit "Dana · December 2026" in small caps, wordmark small at the foot —
passed through `navigator.share({files})` when `canShare` allows, else offered for download with the link copied (B, C);
(b) a server page `/f/<token>` for an entry in the server's Gallery store — the print with the caption set under it like a
magazine caption, the credit, one button Host a game, the small links — with per-page OG tags (title = the caption, image =
the cartoon or a server-rendered PNG of the print with the caption under it), shared as the URL (A, D); (c) both: the page
is the link and the PNG is attached where files can be shared. In every variant real captions are never on a shared page
(the store holds only framed fakes), and today's text share stays as the last fallback.
Why: Today Share sends a sentence and a URL to a home page with no picture (gallery.js:12), and the ending — the framed print
on every phone — has no Share at all; a framed fake with the drawing in a group chat is how one table becomes three.
Cost: M (a) / L (b) / L (c)
Risk to the spirit: low (it is the Gallery item flattened or paged; no counters, no likes)

### B28. "Share the night" and a Gallery link on the last screen
Proposed by: C (P3)
Area: sharing
Change: The final ending step gets a text control row under the buttons: `Share the night · The Gallery`. Share the night
produces four lines of plain text through Web Share / clipboard, house voice, no emoji: `Closed Caption · December 26` /
`Nick 24 · Lee 22 · Sam 16 · Dana 8` / `Caption of the Night: “…” — Dana` / the home link. Only fakes are ever quoted. The
Gallery link opens the Gallery, which the ending's "It hangs in the Gallery." currently cannot reach.
Why: The night ends with Play again / Done and nothing to carry out; the pasteable text is the group-chat ritual and the
rematch prompt.
Cost: S
Risk to the spirit: low (text in the house voice; keep it to four lines)

### B29. Credit the table in the Gallery, not just the month
Proposed by: C (P5)
Area: sharing
Change: `checkFramed` (engine.js:533) adds `table: [first names of seated players except the writer]` and `at` to the
Gallery entry; `gallery.js` renders the credit as "Dana · December 26 · with Nick, Sam and Lee" (date, not month;
`listNames`). Older entries keep the month form. Share text (B27/B28) uses the same credit.
Why: The Gallery is the only thing that persists between nights and today the night it came from is gone; "with Nick, Sam
and Lee" is what makes it a scrapbook of tables.
Cost: S
Risk to the spirit: low (more words on the credit line; first names only)

## Ending

### B30. Caption of the Night: cut the losers' tally
Proposed by: B (P3), C (P8)
Area: ending
Change: Variants: (a) remove the closed state of the vote screen entirely — when the vote closes, advance to the winner
step automatically (engine: close → next step) and carry the tally into the winner card's by-line as "Dana · 3 of 4 votes"
(shared: "Dana and Sam · 2 each"); the vote screen exists only while the vote is open (B); (b) keep the closed state but
show the count on the winner(s) only ("DANA · 3"), the others read "YOURS" / "NICK" with no number; ties show both counts
(C). R7 (counts hidden until the vote closes; ties shared) holds in both.
Why: 50_ending_voted prints "NICK · 0" under a caption the table framed an hour ago, and the climax is shown twice — first at
list size with the winner marked only by a thin accent frame and "Dana." in 16 px muted.
Cost: S
Risk to the spirit: none

### B31. One framed caption is the Caption of the Night
Proposed by: C (P2)
Area: ending
Change: engine.js `settleFinale` (~676): when `framedTonight.length === 1`, set `nightWinners` to that entry with no vote.
The framed step shows "Framed tonight" with the card as now; the final step shows it framed under the small-caps "CAPTION
OF THE NIGHT" label as after a vote. With zero framed, the final step stays "Nick took it."
Why: With exactly one framed caption — the commonest outcome at a table of four — the final screen shows only "Nick took
it." (D8 asks for the night winner framed; the omission itself is also listed under Defects).
Cost: S
Risk to the spirit: none

### B32. Give the "Lee wins." screen something to argue with
Proposed by: A (P10), B (P10)
Area: ending
Change: The standings step (44_ending_standings_*: "Lee wins. 4 rounds." and a blank half-screen) gets, by variant: (a) a
small block labelled "Tonight" in small caps under the table, up to three declaratives chosen from the game's own data in
fixed priority and only when true — "Nobody found the real caption in 2 of 4 rounds." / "Lee's fakes took 12 chips." / "Sam
hit a Blind Double Down in round 3." / "Two fakes were framed." — from `history` and the chips, no adjectives, no
superlatives (A); (b) one italic caption line under "Lee wins." / "4 rounds.": the winner's fake that collected the most
other players' chips that night, with a small-caps credit "fooled four" (the engine must keep the caption text with the
best count per player in `history`) (B); (c) both. Conflicts with B33 if that passes (the builder places the block on the
merged screen).
Why: The winner line starts the table talk and the data is already computed (fooled, revenge, blind_fd); a half-empty
screen gives nobody anything, and the game's conceit is that the best lie wins.
Cost: M
Risk to the spirit: low (facts only; the moment a line editorialises it is a badge)

### B33. Fold Final standings into The verdicts
Proposed by: D (P11)
Area: ending
Change: Ending steps 0 and 1 become one screen: masthead "The verdicts", then "Lee wins." (40 px, with "4 rounds."), then
the verdict rows with points and fooled as a muted line under the name ("30 points · 12 fooled"), rating and delta on the
right as now, the dry line beneath. Winner first, then by finish; the host taps through three ending screens, not four.
Why: The table saw these totals on the last Scores screen ("See the results" brought them here) and the standings page
repeats them with a Next between the table and the only new thing, the verdict lines.
Cost: S
Risk to the spirit: low (the winner line shares a screen with the wit; keep the 40 px name so it lands first)

### B34. Explain the rating where it is shown; put a record behind it
Proposed by: C (P6, P7)
Area: ending
Change: Variants: (a) rules.html gains the section COPY.md (a) already wrote, "The rating" (starts at 1,200; head-to-head;
first three games provisional and move twice as fast; Candidate 1,400 · Master 1,600 · Senior Master 1,800 · Grandmaster
2,000), between "The end" and the footer, and the Home rating line links to `/rules.html#rating` (C P7); (b) in addition,
`net.js rememberFromView` extends `cc.career` with `wins`, `fooled`, `framed`, `best`, and the Home rating line opens a
sheet in the prose style, four rows, tabular numbers — `Games 7 · Won 2` / `Chips fooled 31` / `Framed 3` / `Best 1,412 ·
Candidate` — with the one-line rating rules (C P6). No badges, no streaks.
Why: Home shows "1,312 · Candidate" and nothing in the product says what Candidate is or when Master comes; the rating
moves ±12 a game and a new player's first takeaway is a number that went down.
Cost: S (a) / M (b)
Risk to the spirit: low (behind a tap; numbers only, house type)

## Copy

### B35. Copy pass: four strings off the house voice
Proposed by: C (P13 a, c, d, f)
Area: copy
Change: (a) Ending, last step, non-host: "Waiting for Nick to deal again." → "Nick has the deck."; (c) Steal, dealer: the body
line "Tap a chip that isn't yours." under "Take a chip." → "Any chip but your own." (C7's spirit: not the instruction
twice); (d) generic error "Something went wrong." → "That didn't take. Try again."; (f) Reveal, a framed fake with no chips
(25_reveal_framed): keep "Framed. It hangs in the Gallery." and drop "Nobody fell for it." on that step. (C P13 b and e are
COPY.md mismatches and sit under Defects.)
Why: Each is a place where the voice slips into software or steps on its own joke.
Cost: S
Risk to the spirit: none

---

## Excluded, with reason

Nothing proposed contradicts the Dec 26 ground rules outright (no reviewer proposed cartoon motion, sound, emoji, mascots,
solo play or caption rewrites). Three things were kept off the ballot or moved:

- **B Defect 7 — redesign the app icon** ("CC" in a frame reads as closed-captioning / Creative Commons). Its author marked
  it "not a vote item"; it is a brand mark pick for the owner, not a buildable panel change. Noted for the owner.
- **C P13 (b) and (e)** — lobby under-three hint and the empty-Gallery line are COPY.md mismatches, not proposals; moved to
  Defects (D7, D13). **B P8's sent-line half** (raw draft shown without polish) likewise moved to Defects (D9).
- **A P8 (Share from the ending)** is not excluded but folded into B27: all four share proposals include the ending Share
  control, so it is not a separate vote.

Flagged, on the ballot but touching an owner ruling (voters should know): B1 moves the flip line that R2 C7 placed (a
reviewer-originated ruling, allowed by the owner); B5 extends the C12 hold on reveal steps; B14 replaces the R11 estimate
formula; B4 groups reveal taps that BRIEF §2.7 gives one per caption; B5 and B26 add interface motion (not cartoon motion)
after the owner's "no movement" ruling — both are marked with that risk.

---

## Defects (fixed regardless, no vote)

D1. The print re-fades on every re-render: `.print.appear` (style.css:214, `both` fill) is never removed and `adoptPrint`
    re-appends the node, restarting the animation on every staging tap (14_bets_staged_lee, 15_bets_double_sam,
    11_write_sent_dana, 37_late_two_lee). Remove `appear` on `animationend` or strip it in `adoptPrint` before the append
    (public/app.js ~550, public/living.js 44). — A1, D1
D2. Reveal, non-dealer phones: wait line reads "Nick is reading." (app.js `Reveal` ~981), the Read phase's sentence. Use
    "Waiting for Nick." (or "Nick is revealing."); add the line to COPY.md. — A2, D3
D3. Buttons pass through a grey slab when switching enabled/disabled: `.btn` transitions background-color while `[disabled]`
    sets it transparent (02_host_nick "Open a room"). Transition only box-shadow and color across the disabled change
    (style.css). — A3
D4. Lobby at five or more seats, 390×844 (06_lobby_two_sams_nick): Start is below the fold. Pin it to the foot or tighten
    the QR block (app.js `Lobby`). — A4
D5. index.html `og:image` is the relative `/og-image.png`; unfurlers need an absolute URL. Add `og:url` and `twitter:card`
    while there (server.js / index.html). — B1, C3
D6. public/og-image.png has a straight apostrophe in "you're"; every screen uses the curly one. — B2, C3
D7. gallery.js:21 empty state ("Nothing hangs here yet. A fake that beats the real one gets framed.") differs from COPY.md
    ("Nothing framed yet. Beat the real caption and it hangs here."). Use COPY's. — B3, C1, C P13e
D8. COPY.md's drop line "The chips are down." is never shown: during the 1.5 s drop the strip still reads "Nick deals"
    (app.js `Drop`). — B4
D9. The sent-caption line on Write shows the raw draft without polish.js's terminal punctuation; show the text the server
    accepted (app.js `Write`). — B5, B P8
D10. The verdicts screen does not mark the reader's own row; Scores and standings do (`tr.you`, weight 500) (app.js
    `Ending` step 1). — B6
D11. Gallery credit renders "Framed · Dana · December 2026"; COPY.md says "Dana · December 2026". Align (gallery.js). — C2
D12. COPY.md lists a "provisional" tag for the verdict rows; engine.js ending view (`verdicts.map`, ~817) does not pass
     `provisional`, so no phone shows it (45_ending_verdicts). — C4
D13. Lobby under-3 hint in app.js (`${n} of 3 needed. Up to 8.`) does not match COPY.md ("Three to play."); C proposes
     "Three to play. Eight at most." — C5, C P13b
D14. rules.html is a different text from COPY.md (a), which was written as the rules-page prose, and lacks the rating
     section; pick one file as source (rules.html, COPY.md). (B34 (a) adds the rating section; the drift is fixed anyway.) — C6
D15. With exactly one framed caption, `Ending`'s final step falls to the "Nick took it." branch and the framed card is never
     on the final screen, against D8. Minimal fix: show the single framed card there; whether it becomes Caption of the
     Night without a vote is B31 (engine.js `settleFinale` ~676, app.js `Ending`). — C7
D16. Steal screen, eight players (390x844-8p/05_steal8_nick): the 44 px stealable targets carry −10 px margins, so the cut
     row's rings rise above the sticky "1 more below" cue. Clip the list (`overflow: clip` on `.caps.steal li`, style.css)
     or give the cue a taller background. — D2
