# Panel A — party-game design (phones-as-controllers, pacing, table talk)

Reviewed: BRIEF §1–4, RULINGS_R1/R2/R3, COPY.md; the e2e runs in qa/e2e/390x844 (54 screens × 4 phones), 360x640,
390x844-8p; public/app.js, engine.js, public/style.css, public/howto.js, public/gallery.js, server.js routes. I judged it as
a table of six on a Saturday night and as a dealer who has never seen it.

Proposals are ordered by what the table would feel first.

### P1. Keep the flip silent; say "the Closed Caption was real" at the reveal
Area: gameplay
Change: engine.js `flipIt` stops emitting "The Closed Caption was the real one." at the flip; app.js drops the FLIP_LINE
special case in `momentLine`. The sentence moves to the reveal of the real caption: the "who" line reads "The real caption.
The Closed Caption." (the mirror of the fake's "Nick wrote it. The Closed Caption."). COPY.md's server line moves from the
flip to the reveal. Nothing else changes; the flip still turns the text over on every phone.
Why: Shots 23_late_* show the line on the late-chips screen, so in ~15% of rounds the last chips go on a known winner for a
free +1, and in the other 85% its absence proves the flipped caption is a fake, so the late chip is steered away from it.
Either way the one decision the last-chips phase exists for is made for the table. R2 C7 asked the line to "survive the
beat", which it should, at the step where the real caption is named, not before it.
Cost: S
Risk to the spirit: none

### P2. Reveal in rising order: fewest chips first, most-fooled fake last, then the real one
Area: gameplay
Change: engine.js `startReveal` sorts the fakes by chips on them ascending (ties keep list order) before appending the real
caption. The dealer's taps then run: fakes nobody bet on, the fakes that caught one or two, the fake that caught the table,
the real one. "n of N" and everything else stay as built.
Why: Today the reveal runs in list order (24–29_reveal_*), so the big fake ("+8 Lee, writer", four chips) can land on tap 1
and the next three taps are air. A reveal is a countdown; putting the most-fooled fake directly before the real caption
gives the dealer a natural "and the one that fooled four of you… was Lee's" every round, with no new UI.
Cost: S
Risk to the spirit: none

### P3. Show the fakes nobody bet on together, on one step
Area: gameplay
Change: When two or more fakes have no chips, the reveal's first step shows them as a short list (caption in the caption
style, "Dana wrote it" under each, a Bravo! on each that isn't yours) under one line, "Nobody fell for these." Fakes with
chips keep a step each; the real caption keeps its own. Progress reads over steps, not captions. Engine: `revealOrder`
entries may be a group of keys; `revealNext` reveals the group at once; Bravo and framing are unchanged per caption.
Why: With eight phones the dealer taps nine times through the same print (390x844-8p: "1 of 9" … "9 of 9"), and at a good
table three or four of those are "Nobody fell for it." Dead taps are where a phone game loses the room. The writer still
gets named and still gets Bravo; only the empty beats are cut.
Cost: M
Risk to the spirit: low (BRIEF §2.7 says one tap per caption; this keeps a tap per caption that mattered)

### P4. One tap after the steal: "Flip the Closed Caption" replaces "Next"
Area: gameplay
Change: In the `stolen` phase the dealer's button, after the 2.5 s hold, reads "Flip the Closed Caption" and does both
(engine: `stolen` → `flipIt` directly; the unflipped `flip` phase remains only for the no-steal path). Shots 20_stolen_nick
and 21_flip_nick are the same screen with two different buttons; they become one.
Why: Two dealer taps with nothing between them is a stall per round, and "no stalls, always clear whether to tap or wait"
is in the brief. Saves one tap × rounds for the one player whose phone the whole table is waiting on.
Cost: S
Risk to the spirit: none

### P5. Tell the dealer the job in one line
Area: onboarding
Change: Two lines, both in the existing small hint style. Lobby, under the seats: "Nick deals first." Read screen, dealer's
phone only, where the Steal screen already says "Tap a chip that isn't yours.": "Read them aloud. Then open the betting."
Nothing on the other phones changes.
Why: The reading aloud is the engine of the table (it is the shared screen this game doesn't have) and nothing in play
says to do it; 12_read_nick is a list and a button. A first-time dealer taps Open the betting in four seconds and the
table reads silently off their phones. The rule is learnable in one round only if the dealer is told once.
Cost: S
Risk to the spirit: none

### P6. Default to Once around at six or more phones, and tell the truth about the length
Area: lobby
Change: When the sixth seat fills, the Length row's default moves to Once around (the host can still pick Twice or First
to 20; a host who has already touched the row is left alone). The estimate under the row uses rounds × (timer + 1.5 min +
20 s × players) instead of rounds × (timer + 2.5 min), so the reading, nine-tap reveal and scores of a big table are in it.
Why: Twice around at eight phones is sixteen rounds; at the 2 min timer that is 70–100 minutes, and the lobby says
"About 72 minutes" at best. A party game's good night is 25–40 minutes and a second game asked for, not a first game
abandoned at round eleven. The formula in R11 is right for four phones and short by a third for eight.
Cost: S
Risk to the spirit: none

### P7. Give every framed caption a page of its own, and share that
Area: sharing
Change: server.js serves `/f/<id>` for an entry in the server's Gallery store: the print with the caption set under it like
a magazine caption, "Dana · December 2026 · Framed at a table of six", one button, Host a game, and the small links. OG tags
per page: title = the caption, image = a server-rendered PNG of the print with the caption under it (paper, Newsreader).
Gallery Share (gallery.js) and the ending's framed card share this URL instead of `location.origin/`. Real captions are
never on these pages (the store holds only framed fakes).
Why: Today "Share" sends the home page with the caption as text (gallery.js `share`), so the one artifact people want to
post, the framed fake, arrives as a link to a wordmark. Framed captions in a group chat are how a table becomes three
tables; the preview card has to be the cartoon with the line under it.
Cost: L
Risk to the spirit: low (it is the magazine page the Gallery already promises; no counters, no "likes")

### P8. Share from the ending, not only from the Gallery
Area: ending
Change: Under the framed card on ending step 3 (Caption of the Night / the one framed caption) and under each card on
step 2, a text control "Share" in the Gallery's style, calling the same `share()`; falls back to "Link copied". Play
again / Done stay where they are and stay in view at 360×640.
Why: 51_ending_done_* is the peak of the night, the framed print on every phone, and the only exits are Play again and
Done. The moment people want to send it is this one, not later from a menu.
Cost: S
Risk to the spirit: none

### P9. Lobby invite: "Send the link" with the phone's share sheet
Area: lobby
Change: Under the QR, "Copy link" becomes "Send the link" where `navigator.share` exists (text: "Join my table at Closed
Caption: <link>"), and stays "Copy link" where it doesn't. The QR and the printed URL remain.
Why: Most seats at a real table are filled by a text, not by scanning a phone across the table. Copy, switch apps, paste,
send is four steps on a phone; the share sheet is one. 04_lobby_* has the room; this is the one control on it worth a
second look.
Cost: S
Risk to the spirit: none

### P10. Three dry lines of the night under the final standings
Area: ending
Change: Ending step 0 (44_ending_standings_*: "Lee wins. 4 rounds." and a blank half-screen) gets a small block labelled
"Tonight" in small caps under the table: up to three declaratives chosen from the game's own data, in this priority and
only when true: "Nobody found the real caption in 2 of 4 rounds." / "Lee's fakes took 12 chips." / "Sam hit a Blind Double
Down in round 3." / "Two fakes were framed." Numbers from `history` and the chips; no adjectives, no superlatives, no icons.
Why: The winner line is the start of the table talk, and the data to feed it is already computed (fooled, revenge, blind_fd).
Three facts give the loser a line to argue with and the winner a line to repeat; a half-empty screen gives nobody anything.
Cost: M
Risk to the spirit: low (keep it to facts; the moment a line editorialises it is a badge)

### P11. Cut How to play to eight beats, under 75 seconds
Area: onboarding
Change: howto.js goes from 17 steps to 8: the deal · write · the Closed Caption · bets (wait for the tap; Double Down shown on
the same step once two rings are staged) · the drop and the steal on one step · the flip and the last chip on one · the reveal
with Bravo! and Framed on one · scores. The closing line and Host a game stay. Each step's auto-advance stays ≥ 8 s on the
betting beats (D9).
Why: Seventeen steps is 2 min 40 s of demo; at a table nobody watches past the fourth, and the rules here are learnable in
one dealt round (P5 does the rest). A shorter demo gets finished, which is the only way a demo teaches.
Cost: M
Risk to the spirit: none

### P12. Order "This round" on the Scores screen by chips fooled
Area: design
Change: Scores (30_scores_*) lists the round's fakes in list order; sort them by chips on them descending, framed first
within a tie. Nothing else moves.
Why: The Scores list is where Bravo and the banter happen (R1), and the fake that caught the table is what the banter is
about; at eight phones it can sit under the "4 more" cue.
Cost: S
Risk to the spirit: none

## Defects (fix regardless of the vote)

1. The print re-fades on every re-render during a round. `.print.appear` (style.css:214, `both` fill) is added on the first
   mount and never removed; `adoptPrint` re-appends the node on each render, which restarts the animation, so a staging tap
   makes the cartoon blink to ~40% and back. Visible in 14_bets_staged_lee, 15_bets_double_sam, 37_late_two_lee. Remove
   `appear` on `animationend` (or add it only in `mountCartoon`'s first attach and strip it before adopting).
2. Reveal, non-dealer phones: the wait line is "Nick is reading." (app.js `Reveal`), the Read phase's sentence. Nobody is
   reading at the reveal; "Waiting for Nick." (COPY.md has no Reveal/others line; add one).
3. Buttons pass through a grey slab when they switch between enabled and disabled: `.btn` transitions background-color
   while `[disabled]` sets it transparent, so for ~200 ms the ink fades through grey with muted text on it (caught in
   02_host_nick "Open a room"). Transition only box-shadow and color across the disabled change.
4. Lobby at five or more seats (06_lobby_two_sams_nick, 390×844): Start is below the fold. Setup screens may scroll, but
   the host's one button should not need a scroll; pin it to the foot or tighten the QR block.

## Verdict

1. What it already does better than Jackbox-style games: it trusts the table. No shared screen, no announcer, no timer
   panic; the dealer's voice, a forced steal that is pure table politics, and a reveal paced by a person. The frame and the
   Gallery give a party game the thing it never has, a keepsake worth more than the score.
2. The paper-and-one-serif system is genuinely finished; nothing on these 54 screens looks like an app.
3. Where it sags: the dealer's dead taps (two after the steal, nine at eight phones) and a flip that tells the table what
   it was about to find out for itself.
4. What makes it spread: a framed caption that travels as the cartoon with the line under it, not as a link to a wordmark.
5. The single change that matters most: P1. The last-chips phase is the one moment every phone decides at once with full
   information, and today the app answers it for them.
