# Closed Caption — copy

All strings for the client and server. Voice: short declaratives, names not roles, American spelling, no exclamation marks, no emoji (the Bravo! control is gone since Dec 27: the word is "Frame it"). The word is "face-down" / "the Closed Caption", never envelope or sealed.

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
| 4 | The drop and the steal | Chips down. The dealer takes one: Nick takes Dana’s. If C is real, it pays Nick. | The steal card leads the screen (C2 b) and holds for the beat (C3): "Nick took Dana’s chip off C.", the caption, the dry line. |
| 5 | The flip and the last chip | Then the Closed Caption turns over. A chip still in hand can go on now, for less. | Sam's fake face-up; the late clock (20 s); your hand is empty. |
| 6 | The reveal | Each fake pays its writer +2 a chip. Fool more people than the real one did? It beat the real one. | 2 of 4: the Closed Caption, "Sam wrote it. The Closed Caption.", Nick's chip, +2 Sam. |
| 7 | The real caption | The real caption comes last. Chips on it: +2 blind, +5 face-down, +1 late. | 4 of 4: THE REAL CAPTION, ink frame, +4 you, +2 Nick. |
| 8 | The Frame moment (Dec 27) | Then: Frame one? Tap the fake that deserved to be real. A majority hangs it in the Gallery. | "Frame one?", the explainer, the four fakes as rows (yours muted), your frame on Sam's (YOUR FRAME · 3), Sam's row FRAMED., the 20 s clock in the strip. |
| 9 | Scores | Scores, then the deal passes left. Nobody finds it? The dealer takes four. | The standings, the real caption as keepsake, This round with "You wrote it" and "Framed.". |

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
| Home | cover, Gallery not empty (C35) | The newest framed caption's cartoon with its caption under it and the credit in small caps (Dana · December 26); tap opens the Gallery |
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
| Read | slot label | The Closed Caption |
| Read | others (C12) | Nick reads them aloud. |
| Read | dealer hint (B11) | Read them aloud. Then open the betting. |
| Read | dealer button | Open the betting |
| Bets | strip instruction, nothing staged (C12) | Which one is real? Place one or two chips. |
| Bets / Late | strip label slot (C15) | Round 3 until you have placed; then Waiting for Sam and Dana. / Waiting for Sam and 3 more. (never "Nick deals" there). At ≤ 375 with the list on the screen (full-list), from two names: Waiting for 2. (F4) |
| Bets | strip, one staged | One chip placed. Add another, or tap Place. |
| Bets | strip, two staged on two captions | Both chips placed. Tap Place. |
| Bets | strip, two staged on one caption | Double Down. Tap Place. (the Closed Caption: Blind Double Down. Tap Place.) |
| Bets | strip, placed (C15) | Placed. (one line; the waiting list is in the label slot; the held chip beside it: ● in hand) · passed: Passed. · no chips: No chips in hand. |
| Bets | own caption mark | Yours (your own face-down one: THE CLOSED CAPTION · YOURS on the label line, C16) |
| Bets | place button | Place (disabled, nothing staged) · Place one chip · Place two chips |
| Bets | more time | +20 s |
| Bets | drop line (the instruction row) | The chips are down. |
| Every in-room screen | leave control (Dec 26) | Leave → Leave the table? Leave · Stay (4 s, inline) |
| Steal | dealer heading (Dec 26) | Take a chip. Choose your enemy. |
| Steal | dealer, nothing staged (C4 a, C9) | Any chip but your own. On the real caption it pays you. (muted, in the button's slot; no button) |
| Steal | dealer, staged (C4 b, C9) | Real: the points are yours. Fake: nothing. (muted) · button Take Sam’s chip (no question) |
| Steal | dealer's list (C10) | every chip carries its owner's name |
| Steal | others (C7) | Nick is choosing a chip. → Nick is eyeing Sam’s chip. (Sam's phone: Nick is eyeing your chip.) in the instruction row; the eyed chip ringed in the dealer's color |
| Steal | the card (C2 b, C3) | leads the screen on every phone, the print stepped back, until the dealer flips; the dealer's Flip the Closed Caption under it after 2.5 s |
| Steal | the card, victim (34 px) | Nick took your chip off A. (off the Closed Caption) · the caption it sat on (yours, on the writer's phone) · If that one is real, those two points are Nick’s now. (those five points / that point is) · one of: You were using that. · Nick will be hearing about this. · It was a good chip. · Nobody saw anything. · Consider it a loan. · Dealers. Honestly. · It is not coming back. · Remember this when you deal. · The chip knew too much. · Let it go. Or don’t. · Breathe. · There is no appeals process. |
| Steal | the card, the table | Nick took Sam’s chip off A. · the caption · one of: Sam had plans for that one. · A word with Nick, later. · The table notes it. · Sam is taking it well. Outwardly. · Somebody check on Sam. · The deal passes left. So does the grudge. · Nick chose Sam. Draw your own conclusions. · Sam will remember this. · Nobody is surprised. · That one had Sam’s name on it. Had. · Nick, with the confidence of a dealer. · Sam is counting to ten. |
| Steal | the card, dealer | You took Sam’s chip off A. · the caption · If that caption is the real one, the points are yours. |
| Steal | lines with memory (C8, from `steals`, before the pool) | victim once robbed this dealer: You had this coming. / Payback. Sam started this. · same dealer, same victim, third time: Nick has a type. It is you. / Nick has a type. · same dealer, second time: Again. Nick has a favorite. / Nick, again. Sam, again. · robbed before by anyone: Again. The table has found its mark. / Sam, again. Different dealer, same idea. |
| Steal | rotation | the line is picked by room code + game + round (`stealLine`), the same on every phone, a different one next round |
| Flip | dealer button | Flip the Closed Caption |
| Flip | others | Nick is flipping the Closed Caption. |
| Last chips | strip instruction (C13 a, C15) | Last chip. It pays one. Place it, or pass. (two in hand: Last chips. One each. Place them, or pass.) · staged: Last chip placed. Tap Place. / One chip placed. Add another, or tap Place. / Both chips placed. Tap Place. · placed: Placed. · passed: Passed. · no chips: No chips in hand. (the waiting list in the label slot) |
| Bets–Flip | strip, chip held back (B22) | in hand |
| Last chips | pass | Pass |
| Last chips | waiting | Waiting for Sam. |
| Reveal | waiting (other phones, D2) | Nick is revealing. |
| Reveal | kicker (C17 a) | C · 4 of 5 (the face-down one: The Closed Caption · 2 of 5) |
| Reveal | fake | Sam wrote it. (C19, on the phone whose chip sits on it: Sam wrote it. You fell for it. / You fell for it twice. / You fell for it late.) |
| Reveal | real (C18) | THE REAL CAPTION as the kicker on top (15 px, ink; no counter — it is always last); the caption 28 px, 26 at 360; the print’s frame goes ink, never accent; the dealer’s Next held 1.5 s; the who line keeps only what is new: The Closed Caption. / Sam wrote it too. |
| Reveal | real, who found it (C11) | Found by Dana and Lee. / You found it. / Found by you and Lee. / Nobody found it. Nick takes four. (on the dealer's own phone: Nobody found it. You take four. — F6; the Scores keepsake by-line mirrors it) — then Sam’s chip, taken by Nick. (Your chip, taken by Nick.) |
| Reveal | chips on a fake | Dana, Dana |
| Reveal | points | +4 · a stolen chip on the real one: +2 Nick, Sam’s chip |
| Reveal | beat the real one (Dec 27) | BEAT THE REAL ONE. — small caps, ink, its own line above the framed line; automatic: the fake drew chips from more distinct players than the real caption did (strictly more; ties do not count) |
| Reveal | frame control | none since Dec 27 — the Frame moment follows the real caption |
| Reveal | framed line | Framed. It hangs in the Gallery. (a framed fake with no chips shows this line alone, never “Nobody fell for it.”, B35 f) |
| Reveal | the real one, when it was face-down (B1) | The real caption. The Closed Caption. |
| Reveal | others | Waiting for Nick. |
| Reveal | revenge line | Nobody found it. Nick takes four. / dealer's phone: Nobody found it. You take four. (F6) |
| Reveal | next | Next |
| Scores | heading | Round 3 · Scores |
| Scores | dealer button | Next round |
| Scores | others | Waiting for Nick. |
| Scores | fooled count (B9 a, C32) | Lee wrote it · fooled 3 (people, small caps; omitted at zero; an old server without the count: · 3 chips) |
| Scores | beat the real one (Dec 27) | Lee wrote it · fooled 3 · Beat the real one. (ink) Framed. (accent) — no frame control on the Scores |
| Frame moment | headline / subline | Frame one? / If a fake beat the real caption, frame it. A majority hangs it in the Gallery. (sitting out: You deal in from the next round.) |
| Frame moment | row by-line | Sam wrote it · Beat the real one. · Framed. (your own: You wrote it, muted, not a button) |
| Frame moment | your pick (right of the by-line) | Your frame · 2 (the count alone on the other rows: 2) |
| Frame moment | framed on the spot | Framed. It hangs in the Gallery. (accent, under the headline, every phone) / the writer's phone, in ink: Your caption is framed. |
| Frame moment | foot | None (secondary) · after your tap: Waiting for Sam and Dana. · the strip's right slot carries the 20 s clock |
| Frame moment | refusals (server) | Nothing to frame now. · You are in from the next round. · Not your own. · Nothing to applaud yet. (the real caption, an unrevealed one) |
| Verdicts | tally (Dec 27) | 22 points · fooled 9 times · beat the real one twice (once / 3 times; omitted at zero) |
| Scores | stolen chip on a fake (Dec 26) | Lee wrote it · fooled 3 · stolen from Sam (the last part in ink) |
| Scores | keepsake (Dec 26, C11 b) | THE REAL CAPTION (ink, 15 px) over the caption at 22 px, a hairline above and below; by-line FOUND BY DANA AND LEE · SAM’S CHIP, TAKEN BY NICK / NOBODY FOUND IT · NICK TAKES FOUR |
| Scores | who deals next (C28 a) | Sam deals next. (on Sam's phone, in ink: You deal next.) |
| Skip | line | The table skipped that one. |
| Ending 1 | winner | Dana wins. |
| Ending 1 | shared | Dana and Sam share it. |
| Ending 1 | standings heading | Final standings |
| Ending 2 | heading | The verdicts |
| Ending 2 | rating row | Nick — 1,312 · Candidate |
| Ending 2 | provisional (C31 a) | the row reads 1,212 +12 (no tag); one footnote: Ratings are provisional for the first three games. · deltas use the minus sign −4 (D2) |
| Ending 2 | fooled tally (C32, F5) | 30 points · fooled 9 times (people, summed over rounds — events, so never read as seats; fooled once / fooled twice / fooled nobody) |
| Ending 2 | new title | New title: Master |
| Ending 3 | heading, one | Tonight's framed caption |
| Ending 3 | heading, several | Caption of the Night |
| Ending 3 | vote prompt | Pick one. Not your own. (your pick: Dana · your vote, in ink, D8) |
| Ending 3 | vote waiting | Waiting for Sam and Dana to vote. |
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
| Face-down was the real one | (no longer a message line, B1; F7: the strip says nothing on the real step either — the sentence is the reveal’s “who” line only, The real caption. The Closed Caption.) |
| No stealable chip | Nothing to take. The deal moves on. |
| Nobody wrote in time | No captions this round. New cartoon. |
| Player left mid-game | Sam has left the table. |
| Deck recycling | You've seen most of the deck. Some cartoons may return. |
