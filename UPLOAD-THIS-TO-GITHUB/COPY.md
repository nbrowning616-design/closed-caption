# Closed Caption — copy

All strings for the client and server. Voice: short declaratives, names not roles, American spelling, no exclamation marks, no emoji. The word is "the Closed Caption", "hidden", then "turned over"; never envelope or sealed. The steal and the reveal say what happened and nothing more: no banter.

---

## (a) Rules page — `rules.html`

The rules prose lives in **`public/rules.html`** and nowhere else (panel D14: one source). Edit it there; this file does
not carry a copy. Sections, in order: The table · Writing · The Closed Caption · Blind bets · The steal · The Closed
Caption turns over · The real caption · Who wrote what · The points · Scoring (the table) · The end · **The rating** (`#rating`;
the Home rating line links to `/rules.html#rating`, B34 a) · footer. The rating section states: starts at 1,200; each game scored as head-to-head
matches; the first three games provisional and move twice as fast; a short game moves it less; Candidate 1,400 · Master
1,600 · Senior Master 1,800 · Grandmaster 2,000 (`rating.js`).

---

## (b) How-to-play demo script — `howto.js`

Fixture: a table of four — Nick (oxblood, host and dealer), Sam (prussian), Dana (moss) and you (ochre). Demo card: **id 878,
"Played Off"**; the "real" caption in the demo (C) is made up, never the card's own. The list: the Closed Caption (Sam's fake), A
Dana's fake, B yours, C the real one. Blind bets: Dana and Sam on B; you both on C (Double Down); Nick on the Closed Caption. Nick
steals Dana's chip off B. Nick's last chip goes late on B. Votes: B three (Nick, Sam, Dana), C one (you), the Closed Caption one
(Nick), so B is framed. Points: you +10 (four for C, six for three chips on B), Sam +2, Nick and Dana 0. Ten beats. Every lesson
line is two lines at 360 px (≤ 85 characters).

| # | Beat | Lesson line | What the demo shows |
|---|------|-------------|---------------------|
| 1 | The deal and the write | Everyone sees the same cartoon and writes a fake. The real caption is hidden. | Card 878, still, on the Write screen; your field holds B; timer at 2:00. |
| 2 | The Closed Caption | One is hidden, in red: the Closed Caption. Nick, the dealer, reads the rest aloud. | The Read list: the red block, A, B (yours), C. "Nick reads them aloud." |
| 3 | Blind bets | Two chips. Tap the caption you think is real. → (after one tap) One more. Same caption: a Double Down. The Closed Caption: a Blind one. → (after two) Place when ready. Bets stay secret until the clock ends. | Waits for your taps (your own is not tappable); a ghost ring per tap; the lesson line carries the words (the demo strip has no instruction row); moves on 5 s after the second tap, 12 s after a lone one, 24 s untouched. |
| 4 | The steal | Chips down. The dealer steals one: Nick takes Dana’s. | The steal card: "Nick took Dana’s chip.", the caption it was on, where its points go. |
| 5 | The turn | The Closed Caption turns from red to green. Green means turned over, not real. | The full-screen Closed Caption, red then green with Sam's fake. |
| 6 | The last bets | Kept a chip? Bet it now. It pays less, because you know more. | The green block at the head of the list; the late clock (20 s); your hand is empty. |
| 7 | The real caption | Then the real caption, in black and gold. Chips on it score. | C, full screen under its cartoon. "You picked it." |
| 8 | Who wrote what | More votes than the real one? That fake is framed, and comes back at the end. | "You beat the real caption.", B framed at three votes, C in black and gold at one. |
| 9 | The points | Two points for every chip on your fake. Then the deal passes left. | "Most points this round", You, +10; the table with the reasons. |
| 10 | The end | That’s it. | Three to eight phones. Most points wins. At the end, the fakes that beat the real caption come back, and the table picks the best. · Host a game (from a room: Back to the table) · Back. |

Pacing: the betting beat waits for real taps and holds ≥ 10 s; every step has Back / Next in the foot (Back reads disabled on
step 1); tapping the left third goes back, the rest goes on; the demo also plays itself.

---

## (c) UI strings

| Where | Key | String |
|-------|-----|--------|
| Home | tagline | Think you're clever? Prove it. |
| Home | buttons | Host a game · Join a game |
| Home | links | How to play · The Gallery · Rules |
| Home | cover (B17) | One still print, no caption, no title, from six detail-1 cards out of every deck: **113, 174, 243, 272, 361, 404** (`room.js coverCard()`, rotating per visit); tap opens the zoom |
| Home | cover, Gallery not empty (C35) | The newest framed caption's cartoon with its caption under it and the credit in small caps (Dana · December 26); tap opens the Gallery |
| Home | rating | 1,312 · Candidate (first three games: 1,188 · provisional; settled without a title: Rating 1,350; never a bare number); links to `/rules.html#rating` |
| Home | returning | Back to room WXYZ. · Leave (Host and Join dimmed for the beat) |
| Lists | more below the fold | 2 more below (small caps, under the list, until it is scrolled to the end) |
| Play | see the hidden print (eight players, short phone) | See the cartoon |
| Join | fields | Your first name · Room code |
| Join | arrived by link (B12 b) | heading **Nick’s table.** (host unknown: **Room TLTT.**); the code as static text, not a field; the name field focused; note **Your first name is all it needs.** (`room.js roomFromPage()`) |
| Join | button | Join |
| Lobby | invite | Invite |
| Lobby | host share control (B15) | Send the link (where the share sheet exists; else Copy link) |
| Lobby | start | Start |
| Lobby | start disabled hint | Three to play. Eight at most. |
| Lobby | who deals (B11) | Nick deals first. |
| Lobby | after Play again (B16) | Last game: Nick won. Dana took Caption of the Night. |
| Lobby | waiting (others) | Waiting for Nick to start. |
| Lobby | settings rows (host) | Timer: 1 min · 2 min · 3 min · No timer / Length: Once around · Twice around · First to 20 / Cartoons: Family · Standard · Everything |
| Lobby | settings line (guest, C26) | 2 min · Twice around · Standard · About 40 minutes. |
| Lobby | header links (guest, C24 b) | How to play · Gallery (How to play returns to the lobby; its end card reads Back to the table) |
| Lobby | host invite (C27) | the QR, the big code, Send the link / Copy link — no printed URL |
| Lobby | remove | Remove Sam |
| Write | field placeholder (C21) | Write a fake caption. |
| Write | first game, first round, under Send (C22) | Make it sound like the real one. The table bets on it. |
| Write | send | Send |
| Write | sent (C23) | the caption first, 20 px ink; then Sent. Waiting for Sam and Dana. |
| Write | sent, waiting (one) | Sent. Waiting for Dana. |
| Write | skip control | Skip this cartoon |
| Write | skip tally | 2 of 5 want to skip. |
| Write | timer out, no caption | Time. You sit this one out. |
| Write | spelling prompt | Fix the spelling? |
| Write | spelling buttons | Fix it · Leave it |
| Lists | the Closed Caption, at the head of every list | The Closed Caption (yours: The Closed Caption · yours) over Hidden for now, on red; once turned over, The Closed Caption · real or fake? over its text, on green |
| Read | others (C12) | Nick reads them aloud. |
| Read | dealer hint (B11) | Read them aloud. Then open the betting. |
| Read | dealer button | Open the betting |
| Bets | strip instruction, nothing staged (C12) | Which one is real? Place 1 or 2 chips. |
| Bets / Late | strip label slot (C15) | Round 3 until you have placed; then Waiting for Sam and Dana. / Waiting for Sam and 3 more. (never "Nick deals" there). At ≤ 375 with the list on the screen (full-list), from two names: Waiting for 2. (F4) |
| Bets | strip, one staged | One chip placed. Add one, or tap Place. |
| Bets | strip, two staged on two captions | Both chips placed. Tap Place. |
| Bets | strip, two staged on one caption | Double Down. Tap Place. (the Closed Caption: Blind Double Down. Tap Place.) |
| Bets | strip, placed (C15) | Placed. (one line; the waiting list is in the label slot; the held chip beside it: ● in hand) · passed: Passed. · no chips: No chips in hand. |
| Bets | own caption mark | yours (your own Closed Caption: The Closed Caption · yours on the label line, C16) |
| Bets | place button | Place (disabled, nothing staged) · Place one chip · Place two chips |
| Bets | more time | +20 s |
| Bets | drop line (the instruction row) | The chips are down. |
| Every in-room screen | leave control (Dec 26) | Leave → Leave the table? Leave · Stay (4 s, inline) |
| Steal | dealer heading | You deal, so you take one chip. |
| Steal | dealer, nothing staged (C4 a, C9) | Any chip but your own. On the real caption it pays you. (muted, in the button's slot; no button) |
| Steal | dealer, staged (C4 b, C9) | Real: the points are yours. Fake: nothing. (muted) · button Take Sam’s chip (no question) |
| Steal | dealer's list (C10) | every chip carries its owner's name |
| Steal | others | The dealer, Nick, takes one chip. |
| Stolen | the card, 34 px, every phone | Nick took your chip. / Nick took Sam’s chip. / You took Sam’s chip. |
| Stolen | the card, where the chip was | It was on · the caption (or The Closed Caption, on red) |
| Stolen | the card, the stakes | If that is the real one, its points go to Nick. (the dealer's phone: go to you.) |
| Stolen / Flip | dealer button (after 2.5 s on the card) | Flip the Closed Caption |
| Flip | others (only when there was no chip to take) | Nick is flipping the Closed Caption. |
| The Closed Caption, turned (full screen) | label · on the red | The Closed Caption · Turning over |
| The Closed Caption, turned | the note, on the green | It may be real. It may be a fake. |
| The Closed Caption, turned | dealer button (after 5 s) | Start the last bets (nobody holds a chip: Back to the captions) |
| The Closed Caption, turned | others | Nick starts the last bets. / Nick goes back to the captions. |
| Last bets | strip instruction (C13 a, C15) | Last chip. 1 point if it’s on the real one. (two in hand: Last chips. 1 point each on the real one.) · staged: Last chip placed. Tap Place. / One chip placed. Add one, or tap Place. / Both chips placed. Tap Place. · placed: Placed. · passed: Passed. · no chips: No chips in hand. (the waiting list in the label slot) |
| Bets–Stolen | strip, chip held back (B22) | in hand |
| Last bets | pass | Pass |
| Last bets | waiting | Waiting for Sam. |
| Betting closed | strip instruction | Betting is closed. Which one is real? |
| Betting closed | dealer button · others | Reveal the real caption · Nick reveals the real caption. |
| The real caption (full screen) | label | The real caption |
| The real caption | the first two seconds | The real caption is |
| The real caption | who picked it | Dana and Lee picked it. / You and Lee picked it. / Nobody picked it. |
| The real caption | a stolen chip on it | Nick stole Sam’s chip, and its points. (You stole … / … stole your chip …) |
| The real caption | it was hidden | It was the Closed Caption |
| The real caption | a player wrote it too | Sam wrote the same caption, word for word. |
| The real caption | dealer button (after 6 s) · others | See who wrote what · Nick shows who wrote what. |
| Who wrote what | headline, framed | Dana’s fake beat the real caption. / Your fake beat the real caption. / Fakes by you and Sam beat the real caption. |
| Who wrote what | line under it, framed | It got more votes, so it is framed. / They got more votes, so they are framed. |
| Who wrote what | headline and line, none framed | No fake beat the real caption. · A fake needs more votes than the real one. |
| Who wrote what | a row | 3 votes (1 vote) · tags The real caption / Framed / Closed Caption · the caption · Sam wrote it (You wrote it) · Picked by, then the names, each with a dot for every chip they put there |
| Who wrote what | dealer button · others | See the points · Nick shows the points. |
| The points | headline | Most points this round · the name or names · +6 (tied: +6 each) / This round · Nobody scored |
| The points | columns | Round · Total |
| The points | the reasons | +4 picked the real one · +2 with Sam’s stolen chip (your stolen chip) · +6 for 3 chips on their fake (for 1 chip on your fake) · +4 nobody else picked the real one · +4 wrote the real one too |
| The points | the foot | Dana leads the game with 24. Sam deals next. (You lead … / Dana and Sam lead … / You deal next.) |
| The points | dealer button · others | Next round (the last round: See the results) · Waiting for Nick. |
| Skip | line | The table skipped that one. |
| Ending 1 | winner | Dana wins. |
| Ending 1 | shared | Dana and Sam share it. |
| Ending 2 | heading | The verdicts |
| Ending 2 | rating row | Nick · 1,412 · Candidate +24 |
| Ending 2 | provisional (C31 a) | the row reads 1,212 +12 (no tag); one footnote: Ratings are provisional for the first three games. · deltas use the minus sign −4 (D2) |
| Ending 2 | tally (C32, F5) | 30 points · fooled 9 times · framed twice (fooled: people, summed over rounds, so never read as seats; once / twice / fooled nobody; framed omitted at zero) |
| Ending 3 | heading, one | Framed tonight |
| Ending 3 | heading, several | Caption of the Night |
| Ending 3 | vote prompt | These fakes beat the real caption tonight. Vote for the best, not your own. (more than six framed: 9 fakes beat the real caption tonight. Here are the 6 that won by the most. Vote for the best, not your own.) · your pick: Dana · your vote, in ink (D8) |
| Ending 3 | vote waiting | Waiting for Sam and Dana to vote. / Your vote closes it. |
| Ending 4 | no votes cast | No votes. Both hang in the Gallery. / No votes. All three hang in the Gallery. |
| Ending 3 | result | Dana · 3 of 4 votes (the winner card’s by-line; shared: Dana and Sam · 2 each; B30 a) |
| Ending 4 | buttons | Play again · Done |
| Ending 4 | play again waiting | Nick has the deck. |
| Ending 4 | text row (C30) | The Gallery |
| Ending 4 | one Share (C30) | Share, on the card's by-line: the PNG with the night's four lines as its text — Closed Caption · December 26 / Nick 24 · Lee 22 · Sam 16 · Dana 8 / Caption of the Night: “…” — Dana / https://closed-caption.onrender.com/ (`share.js shareFramed(entry, { text })`; fakes only) |
| Ending 4 | nothing framed (C29 a) | NICK TOOK IT. (small caps, ink) over the winner's best fake in an ink frame — the print, the caption, Nick · fooled four · Share (`share.js shareBest`; never "Framed") |
| Gallery | heading | The Gallery |
| Gallery | empty | Nothing framed yet. Frame a fake and it hangs here. |
| Gallery | caption credit | Dana · December 26 · with Nick, Sam and Lee (from `entry.table` + `entry.at`; older entries without a table: Dana · December 2026) — `share.js creditLine(entry)` |
| Gallery | share | Share |
| Gallery | copied (no share sheet, no download) | Link copied. |
| Gallery | saved (no share sheet; the PNG downloaded) | Saved. |
| Share | the line beside the picture | “The trophy is for the equation.” — Dana · December 26 · with Nick, Sam and Lee. Framed at Closed Caption. https://closed-caption.onrender.com/ |
| Host | dealer away | Move on without Sam |
| Error | generic (B35 d) | That didn’t take. Try again. |
| Error | room not found | No room by that code. Check it with the host. |
| Error | room full | That table is full. Eight phones is the limit. |
| Join | game in progress (welcome) | They've started without you. Take a seat; you join at the back of the scores. |
| Error | name taken | Someone here is already Nick. Try a last initial. |
| Net | disconnected | Connection lost. Trying again. |
| Net | reconnecting (strip, after 2 s down) | Reconnecting… |
| Net | a caption or bet older than 15 s not replayed | That didn’t go through. Try again. |
| Net | reconnected | Back. |
| Net | kicked | The host removed you from the table. |
| Net | room closed | That table has gone home. |

### Server `message` lines

| Moment | Line |
|--------|------|
| Table skipped a cartoon | The table skipped that one. |
| Skip vote short by one | One more to skip. |
| Player joined mid-game | Dana has joined, level with last place. |
| Dealer's (or, in the ending, host's) phone away, 2 min | Sam’s phone has gone quiet. |
| Host moved on without dealer | The table moved on without Sam. |
| Host left | Sam is hosting now. |
| The steal (not shown: the card says it) | Nick takes Sam’s chip. |
| No stealable chip | Nothing to take. The deal moves on. |
| Nobody wrote in time | No captions this round. New cartoon. |
| Player left mid-game | Sam has left the table. |
| Deck recycling | You’ve seen most of the deck. Some cartoons may return. |
| The dealer's tap inside a hold (refusal) | Not yet. |
