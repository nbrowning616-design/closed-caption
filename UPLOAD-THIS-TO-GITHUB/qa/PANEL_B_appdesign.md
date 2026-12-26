# Panel B — app design (typography, restraint, the small moments)

Reviewed: the live source at /home/claude/cc2 (app.js, howto.js, gallery.js, style.css, index.html, rules.html, icons, og image),
the e2e screens at 390×844 (regenerated 18:33 today) and 360×640 (18:05), qa/shots for How to play, BRIEF §1–§4, RULINGS R1–R3,
COPY.md. Seat taken: a guest at a table of six, phone in hand, who got a link in the group chat ten minutes ago.

First, what is already right, so nobody votes it away: the type system holds on every screen (one serif, small caps for
controls, italic for captions, tabular numbers); the reveal is a genuinely good page (print, "1 of 5", the caption large,
"Lee wrote it.", chips with names, "+8 Lee, writer"); the staged ghost rings and the "Place both" label; "Nick takes Sam's
chip." as an ink line under the list; the accent used for exactly one thing. The game looks like nothing else on a phone.
The weaknesses are at the edges: how it arrives (link, preview, first screen), how it leaves (share), and a few screens
that say the same thing twice.

---

### P1. Share a framed caption as a picture, not a link
Area: sharing
Change: In gallery.js `share()` and on the last ending screen (the Caption of the Night card, app.js `FramedCard`), add a
Share control that renders a 1080×1350 PNG on a canvas: paper background, the print with its hairline frame and 12 px
margin, the caption in Newsreader italic centered under it (max 28 em), the credit in small caps ("Dana · December 2026"),
and the wordmark small at the foot. Share it with `navigator.share({ files })` when `canShare` allows, otherwise offer the
image for download and copy the link. The current text share ("“caption” — Dana, in the Gallery." plus the home URL) stays
as the fallback only.
Why: The framed caption is the one artifact people want to send to the group chat the next morning, and today Share sends
a sentence and a URL to a home page with no picture. A paper-and-ink card with the drawing is the thing that makes a
friend ask "what is this?" and host their own table. Nothing in the ground rules is touched: it is the Gallery item,
flattened.
Cost: M
Risk to the spirit: none

### P2. Make the invite land as "Nick's table"
Area: onboarding
Change: server.js already serves index.html for `/g/:code` and rewrites `__CC_BUILD__`; also rewrite `__CC_ROOM__` with the
host's first name and the code when the room exists. index.html gets `og:url`, an absolute `og:image`, `twitter:card
summary_large_image`, and for `/g/CODE` the title "Nick's table · Closed Caption" and description "Room TLTT. Everyone sees
the same cartoon; everyone writes a fake caption. Three to eight phones." On the Join screen when the code came from the
address (`net.codeFromUrl()`), the heading reads "Nick's table", the code is shown as static text (big, not an editable
field), the name field is focused, and the note "The code is on the host's phone, four letters." is replaced by "Your first
name is all it needs."
Why: A guest with a link today sees a generic preview (no picture: the og image is a relative path, which iMessage, WhatsApp
and Slack do not resolve), then a form whose note tells them to go find a code they already have. First-run is the one
screen a guest cannot skip; it should greet them.
Cost: M
Risk to the spirit: none

### P3. Cut the tallied vote screen; go straight to the winner
Area: ending
Change: In `Ending` step 2 (Caption of the Night, several framed), when the vote closes the screen currently re-renders the
same list with counts and a muted "Dana." line, and the host taps Next to see the winner again, framed, on step 3. Remove
the closed state: when the vote closes, advance to step 3 automatically (engine: close → step 3), and carry the tally into
the winner card's by-line as "Dana · 3 of 4 votes" (shared: "Dana and Sam · 2 each"). Step 2 then exists only while the
vote is open.
Why: The climax of the night is shown twice, first at list size with the winner indistinguishable from the losers except a
thin accent frame and "Dana." in 16 px muted (360×640/50_ending_voted). Comic timing wants the cut: vote, beat, the
winner large. One fewer host tap in the ending as well.
Cost: S
Risk to the spirit: none

### P4. Put one drawing on the Home screen
Area: design
Change: Between the tagline and the buttons, one print at most 34vh tall (hairline frame, 12 px margin, no caption, no
title), drawn from a fixed set of six "cover" cards that deck.js excludes from play (tag `cover`), rotating by day. Tap
opens the zoom. At 360×640 the print drops to 26vh so Host/Join and the links still fit without scrolling; the wordmark
stays at 54 px on tall phones and 44 px on short ones.
Why: The product's strongest asset is the drawings and a newcomer never sees one before committing to Host or Join. A
magazine has a cover illustration; the current Home is the masthead alone. Excluding the six from the deck means no card
is spoiled and the real captions stay unseen.
Cost: M
Risk to the spirit: low — it is a still print on paper, the brand itself; the risk is only that a weak cover card sets the
tone, so the six should be chosen by hand.

### P5. Cut How to play from 17 steps to 9
Area: onboarding
Change: In howto.js merge steps: 1 (the deal, with the writing field visible), 2 (the Closed Caption, with "Nick reads them
aloud, then opens the betting" as the second sentence), 3 (two chips: tap, Double Down shown after the tap), 4 (place →
the drop, 10 s), 5 (the steal: "Nick takes Dana's chip. Off a fake she'd get one back."), 6 (the flip and last chips),
7 (the reveal of a fake, Bravo! and Framed on one page), 8 (the real caption and its three prices), 9 (scores; the deal
passes left; the dealer's four). Drop step 15 ("Your fake. Nobody fell for it. That happens."). Keep the tap-to-bet pause
and the ≥ 10 s betting holds; the dots row shows nine.
Why: Seventeen dots at the foot of the first screen (qa/shots/howto_390x844) reads as a course, and nobody at a table will
sit through two and a half minutes. Nine screens is one idea each and under ninety seconds, which is what a guest will
actually give it while the host collects the others.
Cost: S
Risk to the spirit: none

### P6. Cut the QR and link from the guest's lobby
Area: lobby
Change: In `Lobby()`, when `!hostMe`, render the room code large and a single "Invite" text control (share sheet, falling back
to copy), and drop the QR, the URL line and "Copy link". The seats move up; "Waiting for Nick to start." sits under the
settings with air around it. The host's lobby is unchanged.
Why: On the guest's phone (390x844/04_lobby_sam) the QR, URL and Copy link take the top 40% of the screen for a phone that
has already joined; what a guest wants to see is who is here and that the host hasn't started. One screen, one job.
Cost: S
Risk to the spirit: none

### P7. Give the fakes their full measure on the Scores list
Area: design
Change: In `Scores()` "This round", move the Bravo! control and count off the right-hand column onto the by-line, right-aligned
on the same baseline as "LEE WROTE IT" (the layout REVIEW5 L1 already uses for your own row), so every caption spans the
column's width. The row's tap target for Bravo! stays 44 px tall by padding the control vertically; the `li` grid becomes
one column.
Why: At 360×640 (30_scores_nick) three of four fakes wrap to three lines in a 60%-wide column beside an empty Bravo! slot,
and the list loses its fourth row to it; at 390×844 two of four wrap. The scores screen is the banter moment; the captions
should be read at a glance, not scanned.
Cost: S
Risk to the spirit: none

### P8. Show the caption while asking "Fix the spelling?"
Area: design
Change: In `Write()` when `S.typo` is set, keep the player's caption visible above the prompt in the caption style (italic,
muted) with each flagged word underlined in accent at hairline weight, and set the prompt beneath it as "Fix the spelling?
teh → the" with Keep it / Fix it. After sending (the `sent-caption` line), show the polished text the server accepted, not
the raw draft.
Why: The prompt (390x844/08_write_typo) replaces the field entirely, so the writer is asked about a word they can no longer
see in context. And the sent line shows "Nobody told him the pillow was taken" while every list shows it with the period
polish.js added: the writer should see their caption as the table will.
Cost: S
Risk to the spirit: none

### P9. Chips on their own line, always
Area: design
Change: In `CaptionRow`, when a row has dropped chips (`showChips` and `c.chips.length`), give `.cap-meta` `flex-basis:
100%` so the chip set always starts a new line under the caption, left-aligned under the first letter of the text, instead
of trailing a short caption on the same line.
Why: In the drop, steal and flip lists (360x640/17_drop_nick) chips sit under A and B but after C on the same line, so the
eye hunts for them in two places. One column of chips reads at a glance, which is what the steal needs when the dealer
has twenty seconds of table pressure.
Cost: S
Risk to the spirit: none

### P10. Set the winner's best fake under "Nick wins."
Area: ending
Change: On ending step 1, under "Nick wins." and "4 rounds.", set one italic caption line: the winner's fake that collected
the most other players' chips that night, with a small-caps credit "fooled four". The engine records per-round fooled
counts already (`fooled` in standings); it needs to keep the caption text with the best count per player in `history`.
Nothing else on the screen changes; the standings table follows.
Why: The winner screen is a name and a table in a sea of paper (360x640/44_ending_standings has a 160 px void above the
name). The game's whole conceit is that the best lie wins; the ending should quote it. It also gives the loser something to
groan at.
Cost: M
Risk to the spirit: none

### P11. One clock format: m:ss throughout the write timer
Area: design
Change: `fmtClock` returns "1:52" and "0:52" for the writing clock (and the strip's clock) instead of switching from "1:52"
to "52" when the minute hand crosses zero; the bets clock (30 s, 24 px in the tray) stays a bare number, as it never has a
minute. Under ten seconds the accent, as now.
Why: A number that changes shape mid-count is a jolt in a place where nothing else moves; "52" alone at the top right of
the Write screen (390x844/07_write) also reads as a score or a round for a first-time player.
Cost: S
Risk to the spirit: none

### P12. Let a stolen chip remember whose it was
Area: design
Change: In the lists after the steal (stolen, flip, late), a stolen chip is filled in the dealer's color (as now) with a 1 px
outer ring in its original owner's color, and its small-caps label reads "NICK · WAS SAM'S" when it stands alone, "NICK" when
it runs with the dealer's other chips. The reveal keeps "Sam's, now Nick's".
Why: Once the glide ends, row A reads "NICK · SAM · NICK" (360x640/20_stolen_sam): the story of the steal is lost on the
row and lives only in the line under the list, which is gone by the flip. The whole table talks about the steal for the
rest of the round; the chip should carry it.
Cost: S
Risk to the spirit: low — one more mark in the chip vocabulary; it must stay a hairline so the chip row does not get busy.

---

## Defects (fixed regardless of the vote)

1. index.html: `og:image` is `/og-image.png` (relative). Most link unfurlers need an absolute URL; add `og:url` and
   `twitter:card` while there.
2. public/og-image.png uses a straight apostrophe ("you're"); every screen uses the curly one.
3. gallery.js empty state reads "Nothing hangs here yet. A fake that beats the real one gets framed."; COPY.md says "Nothing
   framed yet. Beat the real caption and it hangs here." Pick one (COPY's is better) and align.
4. COPY.md's drop line "The chips are down." is never shown: during the 1.5 s drop the strip still reads "Nick deals".
5. The sent-caption line on Write shows the raw draft without polish.js's terminal punctuation (see P8).
6. The verdicts screen does not mark the reader's own row; Scores and standings do (`tr.you`, weight 500).
7. The icon ("CC" in a frame) is the closed-captioning / Creative Commons glyph. Not a vote item, but the mark will be
   mistaken on a home screen; a single italic "C" with a hairline frame, or the face-down bar under a small-caps "CC",
   would be ours.

## Verdict

It already beats Jackbox-style games where they are weakest: it is quiet. No announcer, no timer bars, no points raining
down; a drawing, a list of sentences in italic, chips with first names, and one dry line at the end. It respects the table
enough to let the dealer read aloud and the people do the comedy, and the reveal page is better typeset than most magazines.
The single change that matters most is P1: a framed caption that leaves the phone as a picture is how one table becomes
ten, and it is the only proposal here that works while nobody is playing.
