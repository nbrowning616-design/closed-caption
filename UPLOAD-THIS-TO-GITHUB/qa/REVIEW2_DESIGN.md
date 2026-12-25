# Closed Caption — editorial design review, round 2

Independent, fresh pass against BRIEF.md §1, §3, §4, §5 and the binding rulings D1–D12 (qa/RULINGS_R1.md). No loyalty to the round-1 list; where a round-1 item is now right it is not mentioned.

Sources: a live run of `node qa/e2e.mjs 390x844` on Dec 25 (all green, 50 screens × 4 phones), every screen in `qa/e2e/390x844/` in order, the whole flow in `qa/e2e/360x640/`, samples at `430x932`; the real How to play driven with Playwright, every step screenshotted at 390×844 and 360×640 (not in the repo; the harness has no how-to shots); an eight-player table (nine captions) rendered through the fixture route at all four sizes for Read, Bets, Drop, Late and Scores (no fixture or e2e covers eight players, so this was done by hand); `style.css`, `app.js`, `howto.js`, `living.js`, `gallery.js`, `index.html`, `rules.html`, `privacy.html`; the paused ink-in frames.

What is right now and is not relitigated: the type system, the palette and the one accent, the wordmark, Home, Join, the lobby's QR and inline remove, the elastic figure (a portrait card on Read/Bets at 390×844 — `34_read2_sam`, `36_bets2_returned_dana` — is a magazine page and the best thing in the product), the list without a Bravo column, the ghost-ring staged chips, the 24 px betting clock, the hairline disabled button, the stealable rings, the reveal block that holds still between taps, the labelled points, the keepsake on Scores, the verdicts' curly apostrophes, the Gallery item, the rules and privacy prose, the ink-in (proved at 300 ms), the zoom. Severity: **must** blocks the New Yorker bar; **should** a careful reader sees; **nice** polish.

---

## A. Must

**1. must — A long caption is clipped in the field while you write it.**
Screens: Write, `09_write_long_dana` at 390×844 and 360×640; reproduced with a 90-character caption at 360.
What's wrong: `textarea.field { height: 66px; overflow: hidden }` is two lines. A caption of roughly 85+ characters at 360 px (95+ at 390) is three lines in 19 px italic, the textarea scrolls to the caret and the first line is cut in half under the rule — the writer cannot read the opening of their own sentence. The limit is 100, so this is a legal caption, not an edge.
Change: let the field be up to three lines and keep the Write box rigid around it: `textarea.field { height: auto; min-height: 66px; max-height: 92px }` with `rows="3"` computed from the draft (`el.style.height = el.scrollHeight + 'px'` on input, capped), font-size 18 px / line-height 1.3, and `--write-box: 226px` (238 px at ≥ 800 tall). The figure gives up 26 px; the drawing still does not move while writing (D1 kept). Alternatively `rows="3"` always and the box at 226 px.

**2. must — The stolen chip teleports instead of turning color where it sits.**
Screens: `19_stolen_glide_*`, `20_stolen_*` (all phones, all sizes). Brief §2.5: "The stolen chip turns the dealer's color where it sits (a 1.2 s glide)."
What's wrong: `CaptionRow` groups chips by owner (`groups.find((x) => x.owner === ch.ownerId)`), so the moment Nick takes Sam's chip the list goes from "● ● SAM · ● NICK" to "● ● NICK · ● SAM": the taken chip jumps from Sam's pair to the front of Nick's group and blends there. Sam watches his pair split and a chip move left; the one beat in the steal reads as a reorder, not a theft.
Change: group only *runs* of the same owner in the server's order (never re-sort), so a taken chip stays in place and the name after it changes: "● NICK ● SAM · ● NICK". Keep the glide on that chip. On the dealer's steal screen each run is a 44 px target as now.

**3. must — At 360×640 and 375×667 a full table hides captions with no sign that they exist.**
Screens: eight players, nine captions, Bets / Late / Read at 360×640 and 375×667 (rendered by hand; `qa/shots` and the e2e stop at four players).
What's wrong: the list is capped at 62dvh and scrolls inside itself; at 360×640 Bets shows A–F cleanly and G, H sit below the fold. The 18 px fade mask ends exactly on a hairline, so the cut looks like the end of the list. A bettor at a table of eight on the two most common Android sizes can place both chips without ever seeing two of the captions. Meanwhile the print above the list is 99 × 136 px — a stamp that serves no one. Brief §3: no scrolling during play at these sizes.
Change: at `(max-height: 700px)` with ≥ 7 captions, give the list the screen: hide the figure (`.screen.play.full-list .figure { display: none }`, the drawing was studied on Write and Read and is one tap away on the Reveal), set rows to 40 px / 15 px italic, and the nine rows (≈ 380 px) plus tray and button fit in 640 with no internal scroll. If the print must stay, then the fade has to be honest: a 48 px mask and a muted line under the list, "2 more below", until the list has been scrolled to the end.

**4. must — Scores: "This round" shows three of seven fakes on a small phone, and the cut looks final.**
Screens: eight players, Scores, 360×640 (list height 184 px of 450) and 375×667 (211 of 450); four players are fine.
What's wrong: R1 says the Scores list is "the banter moment and is where most framing will happen." At 360×640 the standings take 60 % of the screen, `.round-list` is left 184 px, has no fade mask (unlike `.caps`) and ends on a rule: four fakes and their Bravo! controls are invisible unless someone guesses the list scrolls.
Change: at ≥ 6 seated players compact the standings (`.table td { padding: 4px 0; font-size: 16px }`, 36 px rows) and give `.round-list` the same mask as `.caps` plus `min-height: 3 rows`; at `(max-height: 700px)` with ≥ 6 fakes, drop the "Round" column from the table (the total is the number people read) so the list gets another 40 px. If it still cannot show every fake, show "4 more" in small caps under the list until it is scrolled.

**5. must — How to play, last step: an empty band where the cartoon was, and "Someone wrote it".**
Screens: How to play step 16 of 16 (Scores), 390×844 and 360×640; `howto.js` step list, `app.js` `render()`.
What's wrong: (a) the Scores step's loose figure drops the print (under 120 px) but the `no-print` class that centres the column is added in `render()`, which the how-to never calls; the result is a 250 px void between the lesson and "The real caption", on the one screen that teaches scoring. (b) The demo's own caption B never gets an `authorId`, so the This-round list reads "SOMEONE WROTE IT" under the reader's own line, next to "DANA WROTE IT" and "SAM WROTE IT" — a placeholder leaking in the one place a newcomer is reading carefully. (c) The three reveal steps show "1 of 4", "2 of 4", then "3 of 4" as the last; B is never revealed, so the lesson's count never closes.
Change: in `startHowto.show()`, after mounting, apply the same test as `render()` (`if (loose && loose.clientHeight < 200) wrap.classList.add('no-print')`) or move that test into `renderPlay`. Give caption k3 `authorId: 'p_you'` from stage 4 on so the list reads "You wrote it". Either reveal B as a (skipped) step or set the real caption as "4 of 4" by marking k3 revealed in stage 6.

**6. must — How to play at 360×640 crops the betting list with only four captions and shows the drawing at 99 px.**
Screens: How to play steps 5–7 and 12 at 360×640 (`howto_360x640_04`: C is cut by the mask, the print is 99 × 136).
What's wrong: the lesson line is three lines at 360 (`.howto-idea` min-height 3.9 em plus a 3-line idea = ~95 px), the figure keeps `min-height: 22%`, and the four-row list is squeezed into 56dvh of what remains and scrolls. The screen that exists to teach the betting shows a stamp and hides caption C.
Change: `.howto .figure { min-height: 0 }` and `.howto .caps { max-height: none }` so the list always shows whole in the demo; cut every idea to two lines at 360 (≤ 70 characters: "Two chips. Bet on the caption you think is real. Tap one to place a chip." → "Two chips. Tap the caption you think is real."; "One caption is turned face-down: the Closed Caption. Usually a player's fake, sometimes the real one. The rest are lettered." → "One caption is face-down: the Closed Caption. Usually a fake, sometimes the real one."; same treatment for steps 13 and 16); `.howto-idea { min-height: 2.6em }`.

---

## B. Should

**7. should — Two meanings on one accent frame.**
Screens: `25_reveal_framed_*` and `29_reveal_4_*`, `41_reveal_merged_*`.
What's wrong: the print's frame turns accent both when a fake is framed and when the real caption is shown. §4 reserves the accent for the framed state (plus the timer's last 10 s). The real caption is not framed — the brief says it can never be — so the same red hairline says two opposite things one tap apart.
Change: real caption step: ink frame (`.print.real { border-color: var(--ink) }`) and keep "The real caption." in accent as the kicker; framed step: accent frame as now. One meaning per signal.

**8. should — "Dana's phone has gone quiet." twice on the same screen.**
Screens: `39_dealer_away_nick`, `39_dealer_away_sam`.
What's wrong: R12's message line sits in the strip and `waitLine()` prints the identical sentence under the list for the same four seconds. Two copies of one line is the opposite of the voice.
Change: when the strip holds that message, the line under the list stays "Dana is reading." (it becomes the quiet line when the strip message expires), or the strip shows nothing and only the line changes.

**9. should — Write: the drawing floats in the middle of the figure on square cards.**
Screens: `07_write_*`, `08`, `10`, `11` at 390×844 (125 px of paper above the print and 125 below); 430×932 worse.
What's wrong: with a square card the print is width-bound and `.figure { justify-content: center }` splits the leftover height around it; the field is 250 px from the drawing you are captioning. Portrait cards are fine. The `--write-box` fix stopped the jumping but the void from round 1's finding 5 is still there on every square card.
Change: on Write only, `.screen[data-phase="write"] .figure { justify-content: flex-start }` and let the action column follow the print rather than pin to the bottom when the figure has slack: `.screen[data-phase="write"] .action { margin-top: 0 }` with the figure `flex: 0 1 auto` and a spacer after the action (`.screen[data-phase="write"]::after { content: ""; flex: 1 }`). Paper collects under the skip control, where it reads as margin.

**10. should — Scores at 360×640 without the print: a 110 px void at the top and the lines pinned at the foot.**
Screens: `30_scores_*`, `38_scores2_*`, `42_scores4_*` at 360×640.
What's wrong: `.screen.no-print .action { justify-content: center }` with a shrinkable round-list leaves the band where the print would have been and stacks "Sam deals next." / "Waiting for Nick." against the bottom edge.
Change: when the print is dropped, keep the keepsake (the real caption in italic under its small-caps label — it is 50 px and it is the round's punchline; `@media (max-height: 700px) .figure .keepsake { display: none }` is what hides it) and top-align the column; or at least `justify-content: flex-start` so the standings sit under the strip and the slack goes to the list (finding 4).

**11. should — Double hairlines.**
Screens: Lobby (`04_lobby_*`): the seats' last rule and the Timer row's top rule, 18 px apart with nothing between. Scores (`30_scores_*`, all sizes): the table's last row rule and `.round-list { border-top }`, 24 px apart. How to play step 16 likewise.
Change: lobby: replace the 18 px spacer with `margin-top: 18px` on the settings section and drop `.seg:first-child { border-top }` when it follows the seats; scores: `.round-list { border-top: 0 }` (the "This round" label is separation enough).

**12. should — Lobby for guests: "CARTOONS" runs into "Standard".**
Screens: `05_lobby_set_lee`.
What's wrong: `.seg-name { flex: 0 0 64px }` is sized for "TIMER"; "CARTOONS" in 13 px small caps with 0.06 em tracking is ~70 px, so the static value starts with a 2 px gap while "1 min" and "Once around" have 12.
Change: `.seg-name { flex-basis: 84px }` (72 px at ≤ 375) and `.seg-static { padding-left: 4px }`; left-align the length estimate under the value column (`padding-left` = the name column) rather than right-aligning it alone.

**13. should — Caption of the Night, closed: the headline repeated as a sentence.**
Screens: `46_ending_voted_*`.
What's wrong: under the masthead "Caption of the Night" the note says "Caption of the Night: Lee." The winning item already carries the accent frame, the accent caption and "LEE · 3".
Change: the note reads "Lee's, by three votes." (tie: "Shared.", as now); or drop the note and let the frame speak.

**14. should — Home shows a bare number after a provisional game.**
Screens: `50_home_after_*`: "1,188" alone.
What's wrong: the brief's "1,312 · Candidate" relies on the title; for the first three games there is none, so the home screen shows an unexplained four-digit figure.
Change: `1,188 · Provisional` (the word verdicts.js already uses) until a title exists.

**15. should — The returning beat shows Host and Join as live options.**
Screens: `35_home_returning_dana`.
What's wrong: for 1.5 s a phone that is on its way back to its seat shows the full Home — Host a game, Join a game — plus "Back to room HKDK. Leave" as an afterthought at the foot. Two of the three actions on the screen would abandon the table.
Change: while `S.returning`, render the wordmark, "Back to room HKDK." in the tag line's place, and the small Leave; no buttons.

**16. should — Rules page teaches the old Bravo window.**
Screens: `rules.html`, "The reveal".
What's wrong: "From the reading until the next deal you can give any caption but your own a Bravo." R1 moved Bravo to the reveal step and the Scores list, and the app matches R1; the rules page does not.
Change: "At the reveal and on the scores you can give any fake but your own a Bravo."

**17. should — The lesson line touches the print when it runs to three lines.**
Screens: How to play steps 13 and 16 at 390×844 (`howto_390x844_13`): the third line sits 6 px above the frame.
Change: follows from finding 6 (two-line ideas); failing that, `.howto-idea { margin-bottom: 10px }`.

---

## C. Nice

**18. nice — Chips sit after short captions and under long ones, so the chip column wanders.**
Screens: `17_drop_*`, `23_late_*` (A and B wrap, C inline). It is the intended rule from round 1 and it saves height; the eye still notices that Lee's chip is on a different baseline from Sam's. If height allows (≤ 5 captions at ≥ 800 px), put every chip set on the meta line for consistency.

**19. nice — After Place, your own chips stay ghost rings until the drop.**
Screens: `16_bets_placed_dana`. Ghost means "staged" everywhere else; once placed the chip is committed. Filled for your own, secret to others, would confirm the bet landed.

**20. nice — "Last chips." for a player holding one chip.**
Screens: `23_late_dana`. "Last chip." when `max === 1`.

**21. nice — The "yours" tag still trails the caption inline.**
Screens: every list. "…of the bed. YOURS" reads as part of the line at a glance. Set it in the letter column in place of the letter (the letter is muted on your own row anyway).

**22. nice — Verdicts: name and rating off baseline.**
Screens: `44_ending_verdicts_*`. `.verdicts .row { align-items: baseline }` is defeated by the name span's `display: flex; align-items: center`; the rating sits 4 px low. Put the chip in its own 24 px flex item and let the name be text.

**23. nice — After sending, the writer's own caption disappears.**
Screens: `11_write_sent_dana`. "Sent. Waiting for Lee." could carry the caption beneath in 16 px italic muted; the writer often wants to reread it while waiting, and the fixed box has the room.

**24. nice — "Sent." line centred, the skip control left.**
Screens: `11_write_sent_dana`. Centre the skip control under the line on the sent state, or right-align it in the foot as on the writing state.

**25. nice — How to play: Back at step 1 is disabled but looks identical to Next.**
Screens: `howto_390x844_00`. `.btn-text[disabled] { color: var(--rule); text-decoration: none }`.

**26. nice — Vote items give no sign they are tappable.**
Screens: `45_ending_framed_*`. "Pick one. Not your own." carries it, but a hairline ring on the print on press (`:active`) and the own item's print at 60 % would help the first-timer.

---

## D. Checked and clean

- Copy voice: no exclamation marks except Bravo!, no emoji, names not roles, "face-down" and "the Closed Caption" throughout, "Someone" never surfaces in the real game (only the how-to, finding 5).
- One action per role per screen on every play screen at 390×844 and 360×640; the dealer's screens and the others' waits read correctly; "See the results" on the last round; "Sam deals next."
- Beats: the drop, the glide (apart from finding 2), the 2.5 s hold before Next, the flip, the 4 s message line; nothing loops after 5 s; reduced motion is static.
- Accessibility: one live region, no `aria-label` hiding caption text, the underline-field focus, tap targets ≥ 44 px, contrast as in round 1.
- Consistency: one button system, one list, one chip, one strip; the fade only on route/phase change.
- No console errors in the live run or in the how-to.

---

## Verdict

**NOT YET.** The play screens are now a magazine on a portrait card at 390×844 and the components are consistent, but six things still fail the bar: a legal caption clipped while you write it, the steal's one beat broken by chip regrouping, hidden captions and hidden fakes at a full table on 360×640 and 375×667, and a how-to whose last screen has a void and a "Someone". Fix those six (an afternoon; none is structural) and the shoulds in the same pass, and the next round should find nothing.
