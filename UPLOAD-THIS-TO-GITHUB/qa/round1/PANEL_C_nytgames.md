# Panel C — product lead, newspaper games (Wordle / Connections school)

Read: BRIEF §1–4, RULINGS_R1–R3, COPY.md, app.js, engine.js (ending, framing, rating), gallery.js, howto.js, rules.html,
style.css. Walked the 54 screens × 4 phones at 390×844 (fresh run, 18:33–18:37) and 360×640, all 17 How-to-play steps,
the rules page and the empty Gallery in Playwright.

My lens: a daily-ritual game earns loyalty with (1) an artifact people carry out of the game and paste into a chat,
(2) a record that rewards without flattering, (3) one door in, and (4) a voice that never breaks. Closed Caption has
the bones of all four. Where it falls short is almost entirely *after the last round*: the night produces the best
artifact in party gaming (a framed fake under a real cartoon) and then hands the player a text link to the home page.

---

### P1. Share a framed caption as a picture, not a link
Area: sharing
Change: In the Gallery (`gallery.js share()`) and on the ending's framed card (`FramedCard`), Share builds a PNG on a
canvas — paper background, the print with its hairline frame, the caption in italic Newsreader beneath, the credit line
"Dana · December 2026" in small caps, the wordmark small at the foot — and passes it through `navigator.share({files})`
with the text “Nobody told him the pillow was taken.” — Dana, framed in Closed Caption` and the home link. Where
`canShare({files})` is false, fall back to today's text + link. The image is the cartoon as served (same origin, no
taint); fonts are already loaded.
Why: Today the share is a sentence and a URL (`gallery.js:12`); the recipient sees no cartoon, so there is nothing to
be curious about. Wordle spread because the artifact was self-contained and legible in a group chat. This game's
artifact is better than a grid of squares; it just never leaves the phone.
Cost: M
Risk to the spirit: none — it is the Gallery entry, rendered exactly as it looks in the app.

### P2. One framed caption is the Caption of the Night
Area: ending
Change: `engine.js` `settleFinale` (line ~676): when `framedTonight.length === 1`, set `nightWinners` to that entry
(no vote). Step 3 then shows "Framed tonight" with the card as now; step 4 shows it framed under the small-caps
"CAPTION OF THE NIGHT" label, as it does when a vote was held. With zero framed, step 4 stays "Nick took it."
Why: With exactly one framed caption the last screen of the night (`Ending` step 3, `winners.length === 0` branch)
shows only "Nick took it." — the one thing the table made together is not on the final screen, though D8 asks for
"the night winner shown framed with its print." One framed fake is the commonest outcome at a table of four.
Cost: S
Risk to the spirit: none

### P3. "Share the night" on the last screen
Area: sharing
Change: Ending step 4 gets a text control row under the buttons: `Share the night · The Gallery`. Share the night
produces plain text through Web Share / clipboard, in the house voice, no emoji:
`Closed Caption · December 26` / `Nick 24 · Lee 22 · Sam 16 · Dana 8` / `Caption of the Night: “Nobody told him the
pillow was taken.” — Dana` / `closed-caption.onrender.com`. Only fakes are ever quoted; the real caption never. The
Gallery link opens the Gallery (it is reachable from Home and the lobby but not from the ending that just said
"It hangs in the Gallery.").
Why: The night ends with Play again / Done and nothing to carry out. The pasteable text is the group-chat ritual
(Wordle's "3/6" line); it is also the rematch prompt the verdict lines keep joking about.
Cost: S
Risk to the spirit: low — it is text in the house voice; the risk is only if it grows ornaments. Keep it to four lines.

### P4. Show how many chips each fake fooled on the Scores list
Area: gameplay
Change: On the Scores screen's "This round" list (`Scores()` in app.js, the `.by` line), the credit reads
"Lee wrote it · fooled 3" (count of other players' chips on it; omitted when zero). Small caps, muted, same line as the
writer. Eight-player compact rows keep it (it is four characters).
Why: 30_scores: Lee is +10 and the list beside the standings does not say why. The round list is, by R1, "the banter
moment"; the number that fuels the banter is on the previous screen, one caption at a time. Fooled is already the
tiebreaker and a column in the final standings, so the word is established.
Cost: S
Risk to the spirit: none

### P5. Credit the table in the Gallery, not just the month
Area: sharing
Change: `checkFramed` (engine.js:533) adds `table: [first names of seated players except the writer]` and `at` to the
Gallery entry; `gallery.js` renders the credit as "Dana · December 26 · with Nick, Sam and Lee" (date, not month;
`listNames`). Older entries without `table` keep the month form. Share text (P1/P3) uses the same credit.
Why: The Gallery is the only thing that persists between nights, and today it is a list of captions by first name and
month — the night it came from is gone. "With Nick, Sam and Lee" is what makes it a scrapbook of tables, which is what
brings a table back: someone scrolls past it and texts the others.
Cost: S
Risk to the spirit: low — more words on the credit line; first names only, which the Gallery already shows.

### P6. Put a record behind the rating line
Area: ending
Change: `net.js rememberFromView` extends `cc.career` with `wins`, `fooled` (sum of `standings[you].fooled`), `framed`
(count of `ending.framed` by you), `best` (highest rating). On Home, the rating line becomes a text control; tapping it
opens a sheet in the prose style, four rows, tabular numbers: `Games 7 · Won 2` / `Chips fooled 31` / `Framed 3` /
`Best 1,412 · Candidate`, and one line of the rating rules (P7's text). Nothing on Home itself changes.
Why: The rating is the only persistent reward and it moves ±12 a game; a new player's first takeaway is "1,196 ·
provisional" — a number that went down. A quiet record (Wordle's stats sheet, not a trophy case) rewards the writer
whose fakes get framed but who never wins on points. No badges, no streaks: counts and a best.
Cost: M
Risk to the spirit: low — stays behind a tap; numbers only, in the house type.

### P7. Explain the rating where it is shown
Area: copy
Change: `rules.html` gains the section COPY.md (a) already wrote, "The rating" (starts at 1,200; head-to-head matches;
first three games provisional and move twice as fast; Candidate 1,400 · Master 1,600 · Senior Master 1,800 ·
Grandmaster 2,000), between "The end" and the house-rules footer. The Home rating line links to `/rules.html#rating`
(or to P6's sheet if P6 passes).
Why: The Home shows "1,312 · Candidate" and no screen in the product says what Candidate is or when Master comes;
rules.html says only "chess-style, with one dry line." A title you cannot look up cannot be wanted.
Cost: S
Risk to the spirit: none

### P8. Cut the losers' vote counts in Caption of the Night
Area: ending
Change: Ending step 2 after the vote closes (`Ending`, `closed && f.votes != null`): show the count on the winner(s)
only ("DANA · 3"); the others read "YOURS" / "NICK" with no number. Ties still show both counts.
Why: 50_ending_voted: "NICK · 0" printed under Nick's framed caption, on every phone, as the night's last word on it.
A magazine prints the winner, not the tally of the runners-up. The caption was framed by the table an hour ago; the
zero undoes that.
Cost: S
Risk to the spirit: none — it removes a cruelty the voice would never commit in words.

### P9. One door in: cut "Rules" from the Home links
Area: onboarding
Change: Home links become `How to play · The Gallery`. The rules page is reached from the end of How to play ("That's
it." screen gets a text link "The rules in full") and from the lobby header (replace nothing; add the link beside
Gallery for guests, who are waiting anyway). `/rules.html` stays as is for the URL.
Why: Two doors with near-identical names to the same knowledge is the one thing newspaper games learned to stop doing;
"How to play" is the door, the rules are the appendix. A first-time guest at a table has 90 seconds and one tap; the
choice between How to play and Rules is a choice they should not be given.
Cost: S
Risk to the spirit: none

### P10. Reading size for the dealer on Read
Area: design
Change: On the Read screen, the dealer's phone only (`Read()` when `isDealer()`): captions at 20 px / line-height 1.3,
letters 14 px, the print capped to 40% of the figure's height so the list takes the room; other phones unchanged.
Reverts to the normal list at "Open the betting."
Why: 12_read_nick: the dealer reads aloud from a 17 px italic list under a 700 px print. The reading is the
performance of the round (the brief: "Reading the captions in a voice is encouraged") and the dealer is squinting at
it. Everyone else has the same list on their own phone; only the reader needs it big.
Cost: S
Risk to the spirit: none

### P11. The invite link previews as this table
Area: sharing
Change: `server.js` `/g/:code` renders index with per-request OG tags: `og:title` "Closed Caption · Room TLTT",
`og:description` "Nick's table. Three to eight phones." (host's first name from the room; generic when the room is
gone), and an absolute `og:image` URL built from the request host. Also fix the root page's relative `og:image`.
Why: The invite is what spreads the game to new hosts, and it is text-shared into iMessage / WhatsApp, which render the
preview; today it is the generic card (and some scrapers drop a relative `og:image` entirely). A preview that says
whose table it is gets tapped.
Cost: S
Risk to the spirit: none

### P12. The lobby after Play again remembers the game just played
Area: lobby
Change: In `Lobby()` when `g.gameNo > 1` (or `g.lastResult` from the engine's `play_again`), one muted line under the
seats: "Last game: Nick won. Dana took Caption of the Night." (second sentence only when there was one). Gone once
Start is tapped.
Why: 52_lobby_again is indistinguishable from a first lobby; the night's second game is where rematches live and the
lobby says nothing about what it is a rematch of. One line, in the voice the verdicts already use.
Cost: S
Risk to the spirit: none

### P13. Copy pass: six strings off the house voice
Area: copy
Change: (a) Ending 4, non-host: "Waiting for Nick to deal again." → "Nick has the deck." (the last screen of the night
should not read as a hold). (b) Lobby under three: "1 of 3 needed. Up to 8." → "Three to play. Eight at most." (COPY
says "Three to play."; "needed" is app-speak). (c) Steal, dealer: the body line "Tap a chip that isn't yours." under
the headline "Take a chip." says the instruction twice (C7's spirit) → "Any chip but your own." (d) Generic error
"Something went wrong." → "That didn't take. Try again." (e) Gallery empty: pick one — COPY's "Nothing framed yet. Beat
the real caption and it hangs here." (the better line) — and make `gallery.js` match. (f) Reveal, a framed fake with
no chips (25_reveal_framed): keep "Framed. It hangs in the Gallery." but drop "Nobody fell for it." on that step —
the two lines together make the frame sound like a consolation.
Why: Each is a place where the voice slips into software or steps on its own joke; six is the whole list I found,
which says a lot for the copy.
Cost: S
Risk to the spirit: none

### P14. Cut three steps from How to play
Area: onboarding
Change: `howto.js steps()`: merge step 4 into 3 ("One is face-down: the Closed Caption. Nick reads them aloud, then
opens the betting."), merge 7 into 6 ("Both on one: a Double Down. Place when ready; bets stay secret until the
clock ends."), and cut 15 ("Your fake. Nobody fell for it.") — the reveal of B stays in the sequence count but is not
its own lesson. 17 → 14 steps; the betting beats keep their ≥ 10 s (D9).
Why: Seventeen dots at the foot of the first screen (howto_01) is a syllabus; at ~9 s a step the demo runs two and a
half minutes while a table waits. The three cut steps restate the step before them. Wordle teaches in one card; this
game needs more than one, not seventeen.
Cost: S
Risk to the spirit: low — only if a merged lesson line runs past two lines at 360 px (C4); the three above fit.

---

## Defects (fix regardless of the vote)

1. `gallery.js:21` empty-Gallery line ("Nothing hangs here yet. A fake that beats the real one gets framed.") differs
   from COPY.md ("Nothing framed yet. Beat the real caption and it hangs here."). One of them is wrong.
2. Gallery credit renders "Framed · Dana · December 2026"; COPY.md says "Dana · December 2026". Align one way.
3. `public/og-image.png` has a straight apostrophe in "you're"; every other instance in the product is curly. The
   `og:image` in index.html is a relative path; several scrapers require absolute.
4. COPY.md lists a "provisional" tag for Ending 2 rows; `engine.js` ending view (`verdicts.map`, ~line 817) does not
   pass `provisional`, so no phone ever shows it (45_ending_verdicts: four provisional players, no tag).
5. Lobby under-3 hint in app.js (`${n} of 3 needed. Up to 8.`) does not match COPY.md ("Three to play.").
6. `rules.html` is a different text from COPY.md (a) (which was written as the rules-page prose) and lacks the rating
   section; two canonical rule texts will drift. Pick one file as source.
7. With one framed caption, `Ending` step 3 falls to the "Nick took it." branch and the framed card is never shown on
   the final screen (see P2; the D8 ruling asks for the night winner framed).

## Verdict

What it already does better than Jackbox-style party games: it trusts the table. The dealer paces the reveal, so the
comic timing is a person's, not a timer's; names and ink colors instead of avatars; a still print on paper instead of
a screen shouting; the frame and the Gallery turn a good fake into something kept rather than a point total that
evaporates; and a rating that follows the phone makes a sixth night mean more than the first. Nothing in the loop
begs for attention, which is why the captions get it.

The single change that matters most: P1. The game manufactures, every night, the best shareable object in the genre
— a framed fake under a real cartoon, credited to a friend — and then shares a sentence and a link. Make the picture
the thing that leaves the phone, and the group chat does the marketing a party game cannot do for itself.
