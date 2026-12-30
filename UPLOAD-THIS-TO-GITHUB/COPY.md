# Closed Caption — copy

All strings for the client and server. Voice: short declaratives, names not roles, American spelling, no exclamation marks, no emoji. The word is "the Closed Caption", "hidden", then "turned over"; never envelope or sealed. The steal and the reveal say what happened and nothing more: no banter. A chip is "picked" until Place is tapped, then "placed". A fake with more votes than
the real caption "beat the real one"; "framed" is only the one the table chooses at the end of the night.

Every string here is in the code word for word (names and numbers are examples). Last checked against it Dec 29.

---

## (a) Rules page — `rules.html`

The rules prose lives in **`public/rules.html`** and nowhere else (panel D14: one source). Edit it there; this file does
not carry a copy. Sections, in order: The table · Writing · The Closed Caption · Blind bets · The steal · The Closed
Caption turns over · The real caption · Who wrote what · The points · Scoring (the table) · The end · **The rating** (`#rating`;
the Home rating line links to `/rules.html#rating`, B34 a) · footer. The rating section states: starts at 1,200; each game scored as head-to-head
matches; the first three games provisional and move twice as fast; a short game moves it less; each fake that beats the real caption
adds four, up to twelve a game; Candidate 1,400 · Master
1,600 · Senior Master 1,800 · Grandmaster 2,000 (`rating.js`).

---

## (b) How-to-play demo script — `howto.js`

Fixture: a table of four — Nick (oxblood, host and dealer), Sam (prussian), Dana (moss) and you (ochre). Demo card: **id 878,
"Played Off"**; the "real" caption in the demo (C) is made up, never the card's own. The list: the Closed Caption (Sam's fake), A
Dana's fake, B yours, C the real one. Blind bets: Dana and Sam on B; you both on C (Double Down); Nick on the Closed Caption. Nick
steals Dana's chip off B. Nick's last chip goes late on B. Votes: B three (Nick, Sam, Dana), C one (you), the Closed Caption one
(Nick), so B beats the real one. Points: you +10 (four for C, six for three chips on B), Sam +2, Nick and Dana 0. Nine beats and
an end card. The strip reads How to play.

| # | Beat | Lesson line | What the demo shows |
|---|------|-------------|---------------------|
| 1 | The deal and the write | Everyone sees the same cartoon and writes a fake. The real one gets mixed in. | Card 878, still, on the Write screen; your field holds B; timer at 2:00. |
| 2 | The Closed Caption | One is hidden, in red: the Closed Caption. It’s usually a fake. Nick, the dealer, reads the rest aloud. | The Read list: the red block, A, B (yours), C. |
| 3 | Blind bets | Two chips. Tap the caption you think is real, not your own. → (one down) Tap it again to bet both, or bet one and keep one for later. → (two down) Tap Bet. Bets stay secret until the betting closes. | Waits for your taps (your own is not tappable); a chip per tap. Bet moves on; else 5 s after the second tap, 12 s after a lone one, 24 s untouched. |
| 4 | The steal | Say you put both on C. The dealer, Nick, now steals one chip: Dana’s. | The steal card: "Nick took Dana’s chip.", the caption it was on, where its points go. |
| 5 | The turn | The Closed Caption opens. It could still be real or fake. | The full-screen Closed Caption, red, then on paper with Sam's fake. |
| 6 | The last bets | Kept a chip? Bet it now. It stays hidden until everyone is done, and pays 1 point. | The red-outlined block at the head of the list; the late clock (20 s); your hand is empty. |
| 7 | The real caption | Then the real caption, in black and gold. An early chip on it pays 2, a late one 1. | C, full screen under its cartoon. "You picked it." |
| 8 | Who wrote what | Your fake got more votes than the real one, so it beat it. One vote per person. | "Your fake beat the real caption.", B tagged at three votes, C in black and gold at one. |
| 9 | The points | Two points for every chip on your fake. The dealer gets 4 if nobody else picks the real one. | "Most points this round", You, +10; the table with the reasons. |
| – | The end card | That’s it. | Three to eight phones. Most points wins. At the end, the three best fakes come back. The table votes, and one gets framed. · Host a game · Back (from a room: Back to the table alone). |

Pacing: every step has ‹ Back / Next › in the foot (Back disabled on step 1, Done on the last); tapping the left third goes back,
the rest goes on; the demo also plays itself, and waits while the cartoon is enlarged.

---

## (c) UI strings

| Where | Key | String |
|-------|-----|--------|
| Home | tagline | Think you’re clever? Prove it. |
| Home | buttons | Host a game · Join a game |
| Home | links | How to play · The Gallery · Rules |
| Home | cover (B17) | One still print, no caption, no title, from six detail-1 cards out of every deck: **113, 174, 243, 272, 361, 404** (`room.js coverCard()`, rotating per visit); tap opens the zoom |
| Home | cover, Gallery not empty (C35) | The newest framed caption's cartoon with its caption under it and the credit in small caps (Dana · December 26); tap opens the Gallery |
| Home | rating | 1,312 · Candidate (first three games: 1,188 · provisional; settled without a title: Rating 1,350; never a bare number); links to `/rules.html#rating` |
| Home | returning | Back to room WXYZ. · Leave (Host and Join dimmed for the beat) |
| Zoom | the enlarged cartoon | Close (also the margin, the phone's Back, and any change of step) |
| Other tab | the seat moved to another tab | This game is open in another tab. · Use this one |
| Host | heading · fields · button · note | Host a game · Your name (First name) · Open a room (Opening the room) · Three to eight phones at one table. Friends on a call work too. |
| Join | heading · fields · button · note | Join a game · Your name · Room code (ABCD) · Join (Joining) · The code is on the host’s phone, four letters. |
| Join | arrived by link (B12 b) | heading **Nick’s table.** (host unknown: **Room TLTT.**); the code as static text, not a field; the name field focused; note Your first name is all it needs. (`room.js roomFromPage()`) |
| Lobby | invite | Invite |
| Lobby | host share control (B15) | Send the link (where the share sheet exists; else Copy the link) · after a copy: Link copied. · the share sheet will not open (Dec 30): Text the link · Copy the link · the copy is refused too: the link itself under them |
| Lobby | the invite, as sent | Join my table at Closed Caption: https://…/g/WXYZ |
| Lobby | start | Start |
| Lobby | start disabled hint | Three to play. Eight at most. |
| Lobby | who deals (B11) | Nick deals first. |
| Lobby | after Play again (B16) | Last game: Nick won. Dana’s caption was framed. (tied: Last game: Nick and Sam shared it. · nothing framed: the first sentence alone) |
| Lobby | waiting (others) | Waiting for Nick to start. |
| Lobby | settings rows (host) | Timer: 1 min · 2 min · 3 min · None / Length: Once around · Twice around · First to 20 / Cartoons: Family · Standard · Everything / About 40 minutes. / the picked deck's line: Good with kids at the table. · Grown-up jokes, but nothing racy. · Racy and darker jokes. Not for kids. |
| Lobby | settings line (guest, C26) | 2 min · Twice around · Standard · About 40 minutes. (no timer: No timer) |
| Lobby | header links (C24 b) | guest: How to play · Gallery (How to play returns to the lobby) · host: Gallery |
| Lobby | host invite (C27) | the QR, the big code, Send the link / Copy the link — no printed URL unless the copy is refused |
| Lobby | seat tags | you · host · away |
| The points | host, a phone off 30 s | Sam’s phone is off. Remove → Remove Sam · Keep (4 s) · then: Sam is out of the game. |
| Lobby | remove | × → Remove Sam · Keep (4 s) |
| Every in-room screen | leave control, and the phone's Back at a table | Leave → Leave the table? Leave · Stay (4 s, inline) |
| Any round screen | joined mid-round | You join in the next round. |
| Write | field placeholder (C21) | Write a fake caption. |
| Write | first game, first round, under Send (C22) | Make it sound like the real one. The table bets on it. |
| Write | send | Send |
| Write | count | the number left from 20 down · 3 over. |
| Write | clock, none or stopped | No timer · Paused |
| Write | sent (C23) | the caption first, 20 px ink; then Sent. Waiting for Sam and Dana. |
| Write | skip control | Skip this cartoon (with votes in: Skip this cartoon · 1 of 2) |
| Write | spelling | Fix the spelling? teh → the · Keep it · Fix it |
| Lists | the Closed Caption, at the head of every list | The Closed Caption (yours: The Closed Caption · yours) over Hidden for now, on red (while you bet, and it is not yours: Hidden. Pays 5 a chip if it’s real.); once turned over, The Closed Caption · real or fake? over its text, on paper with a red outline |
| Lists | own caption (full ink, never faded; while betting the word stands where a chip would go) | yours · tapped while betting: That one is yours. Bet on another. |
| Lists | more below the fold | 2 more below (small caps, under the list, until it is scrolled to the end) |
| Play | the print gave way to the list | See the cartoon |
| Read | others (C12) | Nick reads them aloud. |
| Read | the writing ended without yours (dealer too) | The writing ended without your caption. You can still bet. |
| Read | dealer hint (B11) · button | Read them aloud. Then open the betting. · Open the betting |
| Bets / Last bets | the big chips, full screen for 3 s, then they shrink into the hand; a tap goes straight on (owner, Dec 29) | You have 2 chips · Bet 1 or 2 on the real caption. · The real one pays 2 points a chip, or 5 if it’s the Closed Caption. (yours is the hidden one: The real one pays 2 points a chip.) — One chip left · Win 1 point if you pick the real one. — Two chips left · Win 1 point for each on the real one. |
| Bets | strip instruction, no chip down (C12) | Tap the one you think is real. |
| Bets | one chip down | 1 chip on C. Tap it again for 2. · on the hidden one: 5 points if it’s real. Tap again for 10. |
| Bets | two chips, on two captions | 1 on A, 1 on C. Tap one to undo. · 1 on the hidden one, 1 on C. |
| Bets | two chips, on one caption | Double Down. 4 points if it’s real. · on the hidden one: Double Down. 10 points if it’s real. |
| Bets / Late | after | Bet placed. (last bets: Bet placed. Hidden until all are done.) · No chips in hand. |
| Bets / Late | strip label slot (C15) | Round 3 until you have placed; then Waiting for Sam and Dana. / Waiting for Sam and 3 more. At ≤ 375 with the list on the screen, from two names: Waiting for 2. (F4) |
| Bets | button · beside the hand | Bet 1 or 2 chips (disabled, no chip down) · Bet 1 chip · Bet 2 chips · Undo (once a chip is down) |
| Bets | more time | +20 s |
| Bets–Stolen | strip, chip held back (B22) | in hand |
| Drop | strip instruction | The chips are down. |
| Steal | dealer, strip | You deal, so you take one chip. |
| Steal | dealer, nothing staged (C4 a, C9) | Any chip but your own. On the real caption it pays you. (muted, in the button's slot; no button) |
| Steal | dealer, staged (C4 b, C9) | Real: the points are yours. Fake: nothing. (muted) · button Take Sam’s chip (no question) |
| Steal | dealer's list (C10) | every chip carries its owner's name |
| Steal | others, strip | The dealer, Nick, takes one chip. |
| Stolen | the card, 34 px, every phone | Nick took your chip. / Nick took Sam’s chip. / You took Sam’s chip. |
| Stolen | the card, where the chip was | It was on · the caption (or The Closed Caption, on red) |
| Stolen | the card, the stakes | If that is the real one, its points go to Nick. (the dealer's phone: go to you.) |
| Stolen / Flip | dealer button (after 2.5 s on the card) | Flip the Closed Caption |
| Flip | no chip to take, strip | dealer: No chip to take. Flip the Closed Caption. · others: Nick is flipping the Closed Caption. |
| The Closed Caption, turned (full screen) | label · on the red | The Closed Caption · Turning over |
| The Closed Caption, turned | the note, on paper | It may be real. It may be a fake. |
| The Closed Caption, turned | dealer button (after 5 s) | Start the last bets (nobody holds a chip: Back to the captions) |
| The Closed Caption, turned | others | Nick starts the last bets. / Nick goes back to the captions. |
| Last bets | strip instruction (C13 a, C15) | Tap the one you think is real. · 1 chip on C. Tap it to undo. (two in hand: 1 chip on C. Tap it again for 2. · 2 chips on C.) · 1 chip on the Closed Caption. |
| Last bets | no Pass (owner, Dec 30) | A chip on no caption when the time is up sits the round out; nothing is said about it |
| Betting closed | strip instruction | Betting is closed. The real one is next. |
| Betting closed | dealer button · others | Reveal the real caption · Nick reveals the real caption. |
| The real caption (full screen) | label · the first two seconds | The real caption · The real caption is |
| The real caption | who picked it | Dana and Lee picked it. / You and Lee picked it. / Nobody picked it. |
| The real caption | a stolen chip on it | Nick stole Sam’s chip, and its points. (You stole … / … stole your chip …) |
| The real caption | it was hidden | It was the Closed Caption |
| The real caption | players wrote it too | Sam wrote the same caption, word for word. (You and Sam wrote …) |
| The real caption | dealer button (after 6 s) · others | See who wrote what · Nick shows who wrote what. |
| Who wrote what | headline, beaten | Dana’s fake beat the real caption. / Your fake beat the real caption. / Fakes by you and Sam beat the real caption. |
| Who wrote what | line under it, beaten | More votes than the real one. The best three come back at the end. |
| Who wrote what | headline and line, not beaten | No fake beat the real caption. · A fake needs more votes than the real one. |
| Who wrote what | a row | 3 votes (1 vote) · tags The real caption / Beat the real one / Closed Caption · the caption · Sam wrote it (You wrote it) · Picked by, then the names, each with a dot for every chip they put there |
| Who wrote what | dealer button · others | See the points · Nick shows the points. |
| The points | headline | Most points this round · the name or names · +6 (tied: +6 each) / This round · Nobody scored |
| The points | columns | Round · Total |
| The points | the reasons | +4 picked the real one · +2 with Sam’s stolen chip (your stolen chip) · +6 for 3 chips on their fake (for 1 chip on your fake) · +4 nobody else picked the real one · +4 wrote the same caption as the real one |
| The points | the foot | Dana leads the game with 24. Sam deals next. (You lead … / Dana and Sam lead … / You deal next.) |
| The points | dealer button · others | Next round (the last round: See the results) · Waiting for Nick. |
| Verdicts | heading | The verdicts |
| Verdicts | winner | Dana wins. (tied: Dana and Sam share it.) · 10 rounds. · “their best fake” · fooled four |
| Verdicts | rating row | Nick · 1,412 · Candidate +24 |
| Verdicts | provisional (C31 a) | the row reads 1,212 +12 (no tag); one footnote: Ratings are provisional for the first three games. · deltas use the minus sign −4 (D2) |
| Verdicts | tally (C32, F5) | 30 points · fooled others 9 times · beat the real one twice (fooled: people, summed over rounds; once / twice / fooled nobody; the last part omitted at zero) |
| Verdicts | host button · others | Next · Waiting for Nick. |
| The vote | heading | Which one gets framed? |
| The vote | lead | These are the night’s best two. / These are the night’s best three. · then Tap your favorite, not your own. (one of two yours: One is yours, so your vote can only go to the other. · every one yours: They are all yours, so the others pick.) |
| The vote | a row | the cartoon, the caption, Dana (your own: yours) · your pick: Dana · your vote, in ink (D8) |
| The vote | waiting | Waiting for you, Sam and Dana to vote. / Waiting for Sam and Dana to vote. / Everyone else has voted. Tap your favorite. / Waiting for the table to vote. (no button on any phone: it closes by itself) |
| Last screen | heading | Framed tonight (nothing framed: Closed Caption) |
| Last screen | the winner's by-line | Dana · 3 of 4 votes · Share (no vote cast: Dana · Share) |
| Last screen | why it was this one | The only fake anyone picked tonight. / Nobody voted, so the tie-break picked this one. / The vote was tied. This one won the tie-break. (an outright winner: no line) · nothing framed: Nobody picked a fake tonight, so nothing is framed. |
| Last screen | who won the game | Nick won the game. / Nick and Sam shared the win. |
| Last screen | nothing framed (C29 a) | Nick won the game. · No fake beat the real caption tonight, so nothing is framed. · the winner's best fake in an ink frame: Nick · fooled four · Share (`share.js shareBest`; never "Framed") |
| Last screen | buttons | Play again (host) / Waiting for Nick to play again. · Done · The Gallery |
| Last screen | the text beside the picture (C30) | Closed Caption · December 26 / Nick 24 · Lee 22 · Sam 16 · Dana 8 / Framed tonight: “…” — Dana / https://closed-caption.onrender.com/ (no third line when nothing was framed; fakes only) |
| Last screen | after Share, no sheet | Link copied · Saved (the best fake, or the text alone: Copied) |
| Gallery | heading · way back | The Gallery · ‹ Back |
| Gallery | empty | Nothing framed yet. The best fake of each game hangs here. |
| Gallery | caption credit | Dana · December 26 · with Nick, Sam and Lee (from `entry.table` + `entry.at`; older entries without a table: Dana · December 2026) — `share.js creditLine(entry)` |
| Gallery | share · after, no sheet | Share · Link copied. / Saved. |
| Share | the line beside a Gallery picture | “The trophy is for the equation.” — Dana · December 26 · with Nick, Sam and Lee. Framed at Closed Caption. https://closed-caption.onrender.com/ |
| Host | the phone waited on is away | Move on without Sam |
| Any | the dealer's phone is off, or the dealer left | Sam’s phone has gone quiet. / Sam has left the table. |
| Error | generic (B35 d) | That didn’t take. Try again. |
| Net | reconnecting (strip, after 2 s down) | Reconnecting… |
| Net | a caption or bet older than 15 s not replayed | That didn’t go through. Try again. |
| Net | kicked | The host removed you from the table. |
| Net | the room of this phone's seat is gone | Room WXYZ has closed. |
| Net | the seat was refused | The table didn’t let this phone back in. |

### Server `message` lines (shown for four seconds)

| Moment | Line |
|--------|------|
| Table skipped a cartoon | The table skipped that one. |
| Skip vote short by one | One more to skip. |
| Player joined mid-game | Dana joined in last place. |
| Dealer's (or, in the ending, host's) phone away, 30 s | Sam’s phone has gone quiet. |
| Moved on without the dealer or host | The table moved on without Sam. |
| New host | Sam is hosting now. |
| The steal (not shown: the card says it) | Nick takes Sam’s chip. |
| No stealable chip | No chip to take this round. |
| Nobody wrote in time | Nobody wrote. New cartoon. |
| Only one person wrote | Only one wrote. New cartoon. (two wrote, one of them the real caption word for word: Too few captions. New cartoon.) |
| Nobody at the table was in the round | New cartoon. Everyone is in. |
| Player left mid-game | Sam has left the table. |
| Deck recycling | Some cartoons may repeat from here. |

### Refusals a player can meet

| Moment | Line |
|--------|------|
| Unknown code | That room doesn’t exist. |
| Full table | That table is full. |
| No name | Enter your name. |
| Too many rooms, too many wrong codes | That’s a lot of rooms from one place. Try again in an hour. · Too many wrong codes. Take a breath and try again in a few minutes. |
| Another player's caption again | Someone already wrote that one. Try another. |
| A tap inside a hold | Not yet. |
