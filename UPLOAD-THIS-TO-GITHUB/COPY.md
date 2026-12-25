# Closed Caption — copy

All strings for the client and server. Voice: short declaratives, names not roles, American spelling, no exclamation marks except the Bravo! control, no emoji. The word is "face-down" / "the Closed Caption", never envelope or sealed.

---

## (a) Rules page — `rules.html`

### How it works

Everyone sees the same wordless cartoon and writes a fake caption for it. The real caption is slipped in among the fakes, and the table bets chips on which one is real. You score by finding it, and by writing a fake your friends bet on. A fake that beats the real one is framed and hangs in the Gallery. Three to eight phones play; whoever made the room is the host, and the deal passes to the left each round in the order people joined.

### A round

Everyone, dealer included, writes one fake of up to a hundred characters; the app tidies capitals and punctuation so style gives nothing away. Miss the timer and you sit out the writing. If a cartoon leaves the table cold, tap Skip; when half the seats agree, a new one is dealt.

One caption is turned face-down: usually a player's fake, about one round in seven the real one. The rest are lettered and shown face-up in random order. The face-down slot is the Closed Caption.

The dealer reads the captions aloud and opens the betting. Everyone has two chips to place on any caption but their own. Both on one caption is a Double Down; both on the face-down one, a Blind Double Down. Bets stay secret until the thirty-second clock ends (anyone may add twenty seconds, once a round), then every chip drops at once.

The dealer must now take one other player's chip; it becomes the dealer's, wherever it sits. If nobody else bet, the round moves on. The dealer flips the Closed Caption, anyone with a chip left may place it now, and the reveal follows, one caption at a time: who wrote it, whose chips landed on it, the points. The real caption comes last.

### Scoring

Each chip scores on its own. A blind chip on the real caption pays two, or five if the real caption was face-down. A late chip on it pays one. The writer of a fake earns two for every other player's chip on it, stolen or not. A stolen chip that sat on a fake returns one point to its owner; one that sits on the real caption pays the dealer as if the dealer had placed it. If no other player's chip ends the round on the real caption, the dealer collects four: the dealer's revenge.

### The frame

Once a fake is revealed, and until the next deal, you can give it a Bravo — on the reveal and on the scores. Never your own. When a majority of the other players has given a fake a Bravo, it is framed: it beat the real one. The real caption never is. Framed captions hang in the Gallery with the writer's first name and the month; if more than one is framed in a night, the table votes for the Caption of the Night.

### The rating

A chess-style rating, starting at 1,200. Each game is scored as head-to-head matches, and your number moves by how your finish compared with what your rating predicted. Your first three games are provisional and move it twice as fast; a short game moves it less. Titles on the way up: Candidate at 1,400, Master at 1,600, Senior Master at 1,800, Grandmaster at 2,000. Every game ends with your new number and one line of verdict.

### Settings

The host sets three things. Timer: one, two or three minutes, or none; two is the default. Length: once around the table, twice around, or first to twenty points. Cartoons: Family, Standard or Everything; Standard is the default. Most points wins; a tie goes to whoever fooled the most chips, then it is shared. Latecomers may join mid-game and start level with last place.

---

## (b) How-to-play demo script — `howto.js`

Fixture: a table of four — Nick (oxblood, host and dealer), Sam (prussian), Dana (moss) and you (ochre). Demo card: **id 878,
"Played Off"**. Real caption: *Bear with me. The proof is only forty minutes.* (C). Lettered order: A Dana's fake, the Closed
Caption (Sam's fake), B yours, C the real one. Blind bets: Sam on A; you both on C (Double Down); Dana on C; Nick on the Closed
Caption. Nick steals Dana's chip off C (the real one: it pays Nick, nothing back to Dana). Sam's last chip goes late on A.
Scores: Dana +4 (writer, two chips on A), Sam +2 (writer, Nick's chip on the Closed Caption), you +4 (Double Down on C), Nick +2
(the stolen chip on C). Every lesson line is two lines at 360 px (≤ 85 characters).

| # | Beat | Lesson line | What the demo shows |
|---|------|-------------|---------------------|
| 1 | The deal | Everyone sees the same cartoon. Its real caption is hidden. | Card 878 inks in and pushes in on the Write screen. Timer at 2:00. |
| 2 | Write | Everyone writes a fake. Make it sound like the real one. | Your field holds B. |
| 3 | The Closed Caption | One caption is face-down: the Closed Caption. Usually a fake, sometimes the real one. | The list: A, the face-down slot, B (yours), C. |
| 4 | Read | Nick, the dealer, reads them aloud. Then he opens the betting. | "Nick is reading." |
| 5 | Blind bets, one | Two chips. Tap the caption you think is real. | Waits for your tap on a caption (your own is not tappable). |
| 6 | Blind bets, two | Both on one caption: a Double Down. Both on the Closed Caption: Blind. | Two ghost rings on C; "Double Down." |
| 7 | Place | Place when ready. Bets stay secret until the clock ends. | "Placed. Waiting for Sam and Dana." |
| 8 | The drop | Then every chip drops at once. | Every chip beside its caption. |
| 9 | The steal | The dealer must take one chip from someone else. It is his now. | "Nick is choosing a chip." |
| 10 | Stolen | Nick takes Dana's chip off C. Off a fake, Dana would get one back. | The chip turns oxblood where it sits; "Nick takes Dana's chip." |
| 11 | The flip | The Closed Caption is turned over. | Sam's fake turns over. |
| 12 | Last chips | Sam has a chip left. He can place it now, for less, or pass. | The late clock; your hand is empty. |
| 13 | The reveal | The reveal. A fake pays its writer +2 for every chip that fell for it. | 1 of 4: A, "Dana wrote it.", Sam's two chips, +4 Dana, writer. |
| 14 | Bravo | Bravo! a fake you admire. Most agree? Framed: it beat the real one. | 2 of 4: the Closed Caption, "Sam wrote it. The Closed Caption.", Framed, Bravo! pressed. |
| 15 | Your fake | Your fake. Nobody fell for it. That happens. | 3 of 4: B, "You wrote it.", Nobody fell for it. |
| 16 | The real caption | The real caption comes last. Chips on it: +2 blind, +5 face-down, +1 late. | 4 of 4: THE REAL CAPTION, ink frame, +4 you, +2 Nick. |
| 17 | Scores | Scores, then the deal passes left. Nobody finds it? The dealer takes four. | The standings, the real caption as keepsake, This round with "You wrote it". |

Then: "That's it. Three to eight phones. The deal passes left after each round. Most points wins." · Host a game · Back.

Pacing: the first betting step waits for a real tap; every betting beat holds ≥ 10 s; every step has Back / Next in the foot
(Back reads disabled on step 1); tapping the left third goes back, the rest goes on; the demo also plays itself.

---

## (c) UI strings

| Where | Key | String |
|-------|-----|--------|
| Home | tagline | Think you're clever? Prove it. |
| Home | buttons | Host a game · Join a game |
| Home | links | How to play · The Gallery · Rules |
| Home | rating | 1,312 · Candidate (first three games: 1,188 · provisional; settled without a title: Rating 1,350; never a bare number) |
| Home | returning | Back to room WXYZ. · Leave (Host and Join dimmed for the beat) |
| Lists | more below the fold | 2 more below (small caps, under the list, until it is scrolled to the end) |
| Scores | more fakes below | 4 more |
| Play | see the hidden print (eight players, short phone) | See the cartoon |
| Join | fields | Your first name · Room code |
| Join | button | Join |
| Lobby | invite | Invite |
| Lobby | start | Start |
| Lobby | start disabled hint | Three to play. |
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
| Read | dealer button | Open the betting |
| Bets | heading | Place your chips. |
| Bets | own caption mark | Yours |
| Bets | place button | Place |
| Bets | double down note | Double Down |
| Bets | blind double down note | Blind Double Down |
| Bets | more time | +20 s |
| Bets | placed, waiting | Placed. Waiting for Sam and Dana. |
| Bets | placed with one chip held | Placed, one in hand. Waiting for Sam and Dana. |
| Bets | drop line | The chips are down. |
| Steal | dealer heading | Take a chip. |
| Steal | others | Nick is choosing a chip to take. |
| Steal | result | Nick takes Sam's chip. |
| Steal | next | Next |
| Flip | dealer button | Flip the Closed Caption |
| Flip | others | Nick is flipping the Closed Caption. |
| Last chips | heading | Last chips. (one chip in hand: Last chip.) |
| Last chips | pass | Pass |
| Last chips | waiting | Waiting for Sam. |
| Reveal | fake | Sam wrote it. |
| Reveal | real | THE REAL CAPTION (small-caps label, ink; the print’s frame goes ink, never accent) |
| Reveal | fake that was face-down | Nick wrote it. The Closed Caption. |
| Reveal | chips on it | Dana, Dana |
| Reveal | stolen chip tag | taken from Sam |
| Reveal | points | +4 |
| Reveal | bravo control | Bravo! |
| Reveal | framed line | Framed. It hangs in the Gallery. |
| Reveal | revenge line | Nobody found it. Nick takes four. |
| Reveal | next | Next |
| Scores | heading | Round 3 · Scores |
| Scores | dealer button | Next round |
| Scores | others | Waiting for Nick. |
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
| Ending 3 | result | Dana. (under the masthead “Caption of the Night”; a tie: Shared.) |
| Ending 4 | buttons | Play again · Done |
| Ending 4 | play again waiting | Waiting for Nick to deal again. |
| Gallery | heading | The Gallery |
| Gallery | empty | Nothing framed yet. Beat the real caption and it hangs here. |
| Gallery | caption credit | Dana · December 2026 |
| Gallery | share | Share |
| Gallery | copied | Link copied. |
| Host | dealer away | Move on without Sam |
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
| Face-down was the real one | The Closed Caption was the real one. |
| No stealable chip | Nothing to take. The deal moves on. |
| Nobody wrote in time | No captions this round. New cartoon. |
| Player left mid-game | Sam has left the table. |
| Deck recycling | You've seen most of the deck. Some cartoons may return. |
