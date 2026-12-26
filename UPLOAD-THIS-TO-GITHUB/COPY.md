# Closed Caption — copy

All strings for the client and server. Voice: short declaratives, names not roles, American spelling, no exclamation marks except the Bravo! control, no emoji. The word is "face-down" / "the Closed Caption", never envelope or sealed.

---

## (a) Rules page — `rules.html`

The rules prose lives in **`public/rules.html`** and nowhere else (panel D14: one source). Edit it there; this file does
not carry a copy. Sections, in order: The table · Writing · The Closed Caption · Blind bets · The steal · The flip and the
last chips · The reveal · Scoring (the table) · The end · **The rating** (`#rating`; the Home rating line links to
`/rules.html#rating`, B34 a) · footer. The rating section states: starts at 1,200; each game scored as head-to-head
matches; the first three games provisional and move twice as fast; a short game moves it less; Candidate 1,400 · Master
1,600 · Senior Master 1,800 · Grandmaster 2,000 (`rating.js`).

---

## (b) How-to-play demo script — `howto.js`

Fixture: a table of four — Nick (oxblood, host and dealer), Sam (prussian), Dana (moss) and you (ochre). Demo card: **id 878,
"Played Off"**. Real caption: *Bear with me. The proof is only forty minutes.* (C). Lettered order: A Dana's fake, the Closed
Caption (Sam's fake), B yours, C the real one. Blind bets: Sam on A; you both on C (Double Down); Dana on C; Nick on the Closed
Caption. Nick steals Dana's chip off C (the real one: it pays Nick, nothing back to Dana). Sam's last chip goes late on A.
Scores: Dana +4 (writer, two chips on A), Sam +2 (writer, Nick's chip on the Closed Caption), you +4 (Double Down on C), Nick +2
(the stolen chip on C). Eight beats, about eighty seconds (panel B10 a). Every lesson line is two lines at 360 px (≤ 85 characters).

| # | Beat | Lesson line | What the demo shows |
|---|------|-------------|---------------------|
| 1 | The deal and the write | Everyone sees the same cartoon and writes a fake. The real caption is hidden. | Card 878, still, on the Write screen; your field holds B; timer at 2:00. |
| 2 | The Closed Caption | One is face-down: the Closed Caption. Nick reads aloud, then opens the betting. | The Read list: A, the face-down slot, B (yours), C. "Nick is reading." |
| 3 | Blind bets | Two chips. Tap the caption you think is real. → (after one tap) One more. Same caption: a Double Down. The Closed Caption: a Blind one. → (after two) Place when ready. Bets stay secret until the clock ends. | Waits for your taps (your own is not tappable); a ghost ring per tap; the lesson line carries the words (the demo strip has no instruction row); moves on 5 s after the second tap, 12 s after a lone one, 24 s untouched. |
| 4 | The drop and the steal | The chips drop. Then the dealer takes one from someone else: Nick takes Dana’s. | Every chip beside its caption; Dana's chip on C already oxblood; "Nick takes Dana’s chip." |
| 5 | The flip and the last chip | Then the Closed Caption turns over. A chip still in hand can go on now, for less. | Sam's fake face-up; the late clock (20 s); your hand is empty. |
| 6 | The reveal, Bravo, Framed | Each fake pays its writer +2 a chip. Bravo! a good one. Most agree? Framed. | 2 of 4: the Closed Caption, "Sam wrote it. The Closed Caption.", Nick's chip, +2 Sam, Framed, Bravo! pressed. |
| 7 | The real caption | The real caption comes last. Chips on it: +2 blind, +5 face-down, +1 late. | 4 of 4: THE REAL CAPTION, ink frame, +4 you, +2 Nick. |
| 8 | Scores | Scores, then the deal passes left. Nobody finds it? The dealer takes four. | The standings, the real caption as keepsake, This round with "You wrote it". |

Then: "That's it. Three to eight phones. The deal passes left after each round. Most points wins." · Host a game · Back.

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
| Home | rating | 1,312 · Candidate (first three games: 1,188 · provisional; settled without a title: Rating 1,350; never a bare number); links to `/rules.html#rating` |
| Home | returning | Back to room WXYZ. · Leave (Host and Join dimmed for the beat) |
| Lists | more below the fold | 2 more below (small caps, under the list, until it is scrolled to the end) |
| Scores | more fakes below | 4 more |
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
| Lobby | settings rows | Timer: 1 min · 2 min · 3 min · No timer / Length: Once around · Twice around · First to 20 / Cartoons: Family · Standard · Everything |
| Lobby | remove | Remove Sam |
| Write | field placeholder | Your caption |
| Write | send | Send |
| Write | sent, waiting | Sent. Waiting for Sam and Dana. |
| Write | sent, waiting (one) | Sent. Waiting for Dana. |
| Write | skip control | Skip this cartoon |
| Write | skip tally | 2 of 5 want to skip. |
| Write | timer out, no caption | Time. You sit this one out. |
| Write | spelling prompt | Fix the spelling? |
| Write | spelling buttons | Fix it · Leave it |
| Read | slot label | The Closed Caption |
| Read | others | Nick is reading. |
| Read | dealer hint (B11) | Read them aloud. Then open the betting. |
| Read | dealer button | Open the betting |
| Bets | strip instruction, nothing staged (Dec 26) | Place one or two chips. |
| Bets | strip, one staged | One chip placed. Add another, or tap Place. |
| Bets | strip, two staged on two captions | Both chips placed. Tap Place. |
| Bets | strip, two staged on one caption | Double Down. Tap Place. (the Closed Caption: Blind Double Down. Tap Place.) |
| Bets | strip, placed | Placed. Waiting for Sam and Dana. (the held chip shows beside it: ● in hand) |
| Bets | own caption mark | Yours |
| Bets | place button | Place (disabled, nothing staged) · Place one chip · Place two chips |
| Bets | more time | +20 s |
| Bets | drop line | The chips are down. |
| Every in-room screen | leave control (Dec 26) | Leave → Leave the table? Leave · Stay (4 s, inline) |
| Steal | dealer heading (Dec 26) | Take a chip. Choose your enemy. |
| Steal | dealer body (B35 c) | Any chip but your own. |
| Steal | staged (B6) | Take Sam’s chip? · button Take Sam’s chip |
| Steal | others | Nick is choosing a chip to take. |
| Steal | result, after the card | Nick takes Sam's chip. |
| Steal | the card, victim (Dec 26, 4 s, 28 px) | Nick took your chip. · the caption it sat on · one of: You were using that. · Nick will be hearing about this. · It was a good chip. · Nobody saw anything. · Consider it a loan. · Dealers. Honestly. · You get one back if it was a fake. · Remember this when you deal. · The chip knew too much. · Let it go. Or don’t. · Nick has a type. · There is no appeals process. |
| Steal | the card, the table | Nick took Sam’s chip. · the caption · one of: Sam had plans for that one. · A word with Nick, later. · The table notes it. · Sam is taking it well. Outwardly. · Somebody check on Sam. · The deal passes left. So does the grudge. · Nick chose Sam. Draw your own conclusions. · Sam will remember this. · Nobody is surprised. · That one had Sam’s name on it. Had. · Nick, with the confidence of a dealer. · Sam is counting to ten. |
| Steal | the card, dealer | You took Sam’s chip. · the caption · If that caption is the real one, the points are yours. |
| Steal | rotation | the line is picked by room code + game + round (`stealLine`), the same on every phone, a different one next round |
| Steal | next | Next |
| Flip | dealer button | Flip the Closed Caption |
| Flip | others | Nick is flipping the Closed Caption. |
| Last chips | strip instruction (Dec 26) | Last chip. Place it, or pass. (two in hand: Last chips. Place them, or pass.) · staged: Last chip placed. Tap Place. / One chip placed. Add another, or tap Place. / Both chips placed. Tap Place. · placed: Placed. Waiting for Sam. · no chips or passed: Waiting for Sam and Dana. |
| Bets–Flip | strip, chip held back (B22) | in hand |
| Last chips | pass | Pass |
| Last chips | waiting | Waiting for Sam. |
| Reveal | waiting (other phones, D2) | Nick is revealing. |
| Reveal | fake | Sam wrote it. |
| Reveal | real | THE REAL CAPTION (small-caps label, 15 px, ink; the caption 28 px, 26 at 360; the print’s frame goes ink, never accent; the dealer’s Next held 1.5 s) |
| Reveal | fake that was face-down | Nick wrote it. The Closed Caption. |
| Reveal | chips on it | Dana, Dana |
| Reveal | stolen chip tag | taken from Sam |
| Reveal | points | +4 |
| Reveal | bravo control | Bravo! |
| Reveal | framed line | Framed. It hangs in the Gallery. (a framed fake with no chips shows this line alone, never “Nobody fell for it.”, B35 f) |
| Reveal | the real one, when it was face-down (B1) | The real caption. The Closed Caption. |
| Reveal | others | Waiting for Nick. |
| Reveal | revenge line | Nobody found it. Nick takes four. |
| Reveal | next | Next |
| Scores | heading | Round 3 · Scores |
| Scores | dealer button | Next round |
| Scores | others | Waiting for Nick. |
| Scores | fooled count (B9 a) | Lee wrote it · fooled 3 (small caps; omitted at zero) |
| Scores | stolen chip on a fake (Dec 26) | Lee wrote it · fooled 3 · stolen from Sam (the last part in ink) |
| Scores | keepsake (Dec 26) | THE REAL CAPTION (ink, 15 px) over the caption at 22 px, a hairline above and below |
| Skip | line | The table skipped that one. |
| Ending 1 | winner | Dana wins. |
| Ending 1 | shared | Dana and Sam share it. |
| Ending 1 | standings heading | Final standings |
| Ending 2 | heading | The verdicts |
| Ending 2 | rating row | Nick — 1,312 · Candidate |
| Ending 2 | provisional tag | provisional |
| Ending 2 | new title | New title: Master |
| Ending 3 | heading, one | Tonight's framed caption |
| Ending 3 | heading, several | Caption of the Night |
| Ending 3 | vote prompt | Pick one. Not your own. |
| Ending 3 | vote waiting | Waiting for Sam and Dana to vote. |
| Ending 3 | result | Dana · 3 of 4 votes (the winner card’s by-line; shared: Dana and Sam · 2 each; B30 a) |
| Ending 4 | buttons | Play again · Done |
| Ending 4 | play again waiting | Nick has the deck. |
| Ending 4 | text row (B28) | Share the night · The Gallery |
| Ending 4 | Share the night, four lines | Closed Caption · December 26 / Nick 24 · Lee 22 · Sam 16 · Dana 8 / Caption of the Night: “…” — Dana / https://closed-caption.onrender.com/ (`share.js shareNight(text)`; fakes only) |
| Ending | Share under the framed card (B27) | Share (`share.js shareFramed(entry)`) |
| Gallery | heading | The Gallery |
| Gallery | empty | Nothing framed yet. Beat the real caption and it hangs here. |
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

### Server `message` lines (12)

| Moment | Line |
|--------|------|
| Table skipped a cartoon | The table skipped that one. |
| Skip vote short by one | One more to skip. |
| Player joined mid-game | Dana has joined. She starts level with last place. |
| Player joined mid-game (next round) | Dana deals in next round. |
| Dealer's phone away, 2 min | Sam's phone has gone quiet. |
| Host moved on without dealer | The table moved on without Sam. |
| Dealer's revenge fires | Nobody found it. Nick takes four. |
| Face-down was the real one | (no longer a message line, B1: the sentence is the reveal’s “who” line, The real caption. The Closed Caption.) |
| No stealable chip | Nothing to take. The deal moves on. |
| Nobody wrote in time | No captions this round. New cartoon. |
| Player left mid-game | Sam has left the table. |
| Deck recycling | You've seen most of the deck. Some cartoons may return. |
