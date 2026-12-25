# Closed Caption — editorial design review

Independent review against BRIEF.md §1, §3, §4, §5. Sources: the e2e screenshots at 390×844 and 360×640 (whole flow), 375×667 and 430×932 (sampled), the fixture shots in `qa/shots/`, and the client files (`style.css`, `index.html`, `app.js`, `howto.js`, `gallery.js`, `rules.html`, `privacy.html`, `manifest.json`, `og-image.png`). Findings only. Severity: **must** (blocks the New Yorker bar), **should** (visible to a careful reader), **nice** (polish).

What is already right, so it is not relitigated below: the palette, the one serif, true small caps, tabular figures, hairline rules, 2 px corners, the wordmark, the Home and Join screens, the Gallery item (print, italic caption, "Framed · Dana · December 2026"), the verdict lines, the rules and privacy prose, the ink-in and push-in, the drop and glide as stills show them. The bones are a magazine. The problems are almost all layout and one component.

---

## A. Layout and the cartoon

**1. must — The cartoon is not the star on any play screen after Write; there is an empty band in the middle of every one of them.**
Screens: Read, Bets, Drop, Steal, Stolen, Flip, Late, Reveal. All four viewports; worst at 430×932 and 390×844.
What's wrong: `.figure.small` is a fixed 38 % and `.figure.tiny` a fixed 26 % (32 % / 20 % under 680 px), while `.action` is `flex: 1 1 auto; justify-content: flex-end`. The list is pinned to the bottom, the print is pinned to the top, and whatever is left over sits between them as a void: ~130 px on Read and ~150–190 px on Bets/Steal/Flip at 390×844; ~190 px at 430×932 (`bets_430x932`). Meanwhile the drawing is a 190 px thumbnail at 390 and a ~95 px postage stamp at 360×640 (`bets_360x640`, `12_bets_nick`). The brief says everything serves the cartoon; here the cartoon serves the gutter.
Change: make the figure elastic and the action column rigid. `.figure { flex: 1 1 auto; min-height: 22% }`, drop the fixed heights for `.small`/`.tiny` (keep `.hidden`), `.action { flex: 0 1 auto }` with `.caps { flex: 0 1 auto; max-height: 56% }` (62 % on `dense`). The print then grows to whatever the list does not need, the void disappears, and on a four-caption round the drawing is roughly twice its present size. Keep `.action` bottom-anchored so buttons stay under the thumb.

**2. must — The reveal is set like a status message, not a magazine caption.**
Screens: Reveal (all steps), all viewports (`23_reveal_0_*`, `24_reveal_framed_*`, `28_reveal_4_*`, `reveal_framed_430x932`).
What's wrong: the moment the whole round builds to (the caption under the drawing) shows the drawing at 26 % and the caption floating in the middle of a 400 px void, vertically centred by `.reveal { justify-content: center }`, with "1 of 5", the author line, chips and points stacked below. The real caption at step 5 looks identical to a fake; nothing marks the punchline. The block also shifts up and down between taps (step 1 at y≈400, step 2 at y≈420, step 3 at y≈450 at 390×844) because its height varies and it is centred.
Change: figure `flex: 1` (as in 1), then the reveal block directly under the print, top-aligned with `padding-top: 16px`, no vertical centring: progress (12 px small caps, muted) · caption (italic 20 px, 28 em, centred) · "Sam wrote it." (16 px) · chips line · points · framed line · Bravo. Fix the block's `min-height` to the tallest step (≈ 190 px) so the caption's baseline does not move between taps. For the real caption: set "The real caption" as the kicker *above* the caption, and give the print frame the accent rule for that step; this is the one place the accent earns its keep.

**3. must — Scores and Final standings are a four-row table and a 450 px hole.**
Screens: Scores (`29_scores_*`, `36_scores2_*`, `39_scores4_*`, `scores_430x932`), Ending step 1 (`40_ending_standings_*`). All viewports.
What's wrong: the figure is `hidden`, the table sits at the top and the button at the bottom; at 390×844 roughly 55 % of the screen is empty paper. "Nick deals" in the strip is stale on this screen (Nick has dealt; Sam is next).
Change: Scores: bring the print back at the top (`figure` flex 1) with the real caption set under it in italic 17 px as a finished magazine panel — the round's keepsake — then the table. Strip text: "Round 1" (or "Nick dealt"). Final standings: centre the winner block + table in the body (`justify-content: center`) or add the first verdict line under the winner's name; either way the hole goes.

**4. must — Write: the drawing moves while you are writing.**
Screens: Write states (`06` → `07` → `08` → `10` at 390×844; also fixture `write_before`/`write_after`).
What's wrong: the figure's height depends on how tall the action column happens to be (typo prompt: cartoon top y≈130; plain field: y≈105; sent: y≈135). The cartoon jumps 25–35 px when the typo prompt appears, when the error line appears, and when you send. On the one screen where the player is studying the drawing, it must not move.
Change: give the Write action column a fixed height per viewport (`.screen[data-phase="write"] .action { flex: 0 0 196px }` at ≥ 800 px, `164px` below) and let the figure take the rest; render the typo/error/sent lines inside that fixed box. Same for the message line ("The table skipped that one.") which currently pushes the field down.

**5. should — Write: void between the drawing and the field.**
Screens: Write at 390×844 and 430×932 (`06_write_*`, `10_write_sent_*`).
What's wrong: square cartoons are width-limited (350 px), so the figure cannot grow; the field is bottom-pinned and 200 px of paper sits between them. After sending, "Sent. Waiting for Lee." is stranded at the bottom with nothing above it for 250 px.
Change: in Write only, put the field directly under the print with a 24 px gap and pin only Send and the skip control to the bottom; or (simpler) `.action { justify-content: flex-start; gap: 16px }` on Write and pin nothing. "Sent." then sits 24 px under the print where the eye already is.

**6. should — The ending's last screen (Play again · Done) pushes the primary button below the fold at 360×640 and 375×667.**
Screens: `44_ending_done_nick` (360×640); `ending_3_375x667` is fine only because it has no framed card.
What's wrong: `.framed-card .print img { max-height: 42vh }` plus the headline, note and two 48 px buttons overflow a 640 px screen; the host has to scroll to find Play again on the one setup-ish screen that should not need it.
Change: `max-height: 34vh` under 700 px; cut the explanatory note (see 24).

**7. should — "Take a chip" and the stolen line move the list; the list bottom-anchoring makes every content change ripple upward.**
Screens: Steal → Stolen (`17_steal_nick` → `19_stolen_nick`), Flip → Late (`20_flip_*` → `22_late_*`).
What's wrong: because the list is bottom-pinned, adding a headline above or a chip row inside shifts every caption's position between phases. The eye loses "B" between taps.
Change: follows from 1: a top-aligned, content-height list under an elastic figure keeps the letters where they were; put the 24 px headline ("Take a chip") in the strip's left slot instead of above the list (the strip already says "Nick deals" on the dealer's own phone, where it is redundant).

**8. nice — Empty `Line('')` placeholders leave a 24 px + 12 px band under the list on Drop and after the flip.**
Screens: `16_drop_*`, `21_flip_turning_*`. Change: don't append the line; reserve the space with `.action { padding-bottom }` if the layout needs it.

---

## B. The caption list

**9. must — The Bravo! control on every row of the list is the single biggest cost to the page.**
Screens: Read, Bets, Drop, Stolen, Flip, Late, all viewports; compare the dealer's Steal screen (`17_steal_nick`), which has no Bravo column and reads like a magazine.
What's wrong: a 44 × 44 px button with a 13 px small-caps "BRAVO!" sits at the right of every caption (except yours and the face-down slot). It costs the measure ~80 px: at 390 the caption column is ~230 px (≈ 27 characters), at 360 ~210 px, so nearly every caption wraps to two lines ("Same time tomorrow. No peeking." wraps at 360). It repeats the one permitted exclamation mark four to seven times down the page. It competes with the real tap target on Bets ("tap the caption, not the word beside it"). It shows live bravo counts during blind betting (`late_chip_*`: "BRAVO! 1", "BRAVO! 2" in accent), a tell about which captions are fakes. And it is the direct cause of the list not fitting at 360×640 and 375×667 (finding 10). In the brief Bravo is a control available from the reading on; it does not have to be a labelled button in the list.
Change: remove the Bravo column from the list. Keep Bravo where it already lives well — the Reveal block (one caption at a time, centred, with count) — and, if it must be reachable earlier, make it a long-press or a swipe on the row with a one-line confirmation ("Bravo for B."), no visible control. Hide counts until the reveal. The list then reads: letter, caption, chips. Measure becomes ~300 px at 390 and ~270 px at 360; most captions set on one line; the list fits on every viewport with eight players.

**10. must — The list scrolls (and is cropped) at 360×640 and 375×667 with five or six captions.**
Screens: `22_late_nick` (360), `late_chip_360x640`, `late_chip_375x667`, `read_other_360x640`.
What's wrong: the brief says no scrolling during play; here D is cut by the fade mask and E is off-screen on the Late screen with only six captions and a chip row under each. With eight players this will be a scrolling list on the two most common Android sizes.
Change: finding 9 recovers ~24 px per wrapped row; finding 1 recovers the void; together that is ~190 px at 360×640. Also: `.caps.dense` should trigger at ≥ 6 captions (not 7), and chips should sit inline after a short caption when it fits (`cap-meta` on the same line if the text is < 60 % of the measure), dropping to a second line only when needed.

**11. should — Stealable chips give no sign that they are tappable, and their target is 36 px tall.**
Screens: dealer Steal (`17_steal_nick`, `steal_dealer_*`).
What's wrong: on the dealer's phone the chips look exactly as they do on everyone else's; the only hint is a 14 px muted note at the bottom. `button.chipset.stealable { min-height: 36px }` is under the brief's 44 px.
Change: `min-height: 44px`; show the stealable chipsets with a hairline ring (`box-shadow: 0 0 0 1px var(--ink)` 3 px outside the chip) and the name in ink rather than muted; non-stealable (your own) stay as they are. Move "Tap any chip that isn't yours." to the strip or drop it.

**12. should — Staged chips at 55 % opacity read as smudges; spent hand chips at 20 % vanish.**
Screens: `13_bets_staged_lee`, `14_bets_double_sam`, `bets_*` fixtures.
What's wrong: ochre at 0.55 over paper is #C4A97B (2.0:1); oxblood at 0.2 is 1.4:1. "Where did my chip go" is the question these answer, and they do not.
Change: staged = the `ghost` ring style already in the CSS (1 px ring in the player's colour, no fill) at full opacity; spent hand chip = same ghost ring. Placed/dropped = filled. Three honest states, no transparency.

**13. should — Chip names at 11 px small caps are at the floor of legibility at 360×640.**
Screens: any screen with chips at 360 (`16_drop_nick`, `22_late_nick`).
Change: `.chipset .who { font-size: 12px; letter-spacing: 0.05em }`; chip 14 px is fine.

**14. should — The face-down bar is heavier than every other rule on the page.**
Screens: every list. What's wrong: a 3 px solid ink bar competes with the primary button for weight and makes the face-down slot the loudest row. Change: `height: 2px`, and `max-width` the caption measure (not 26 em, which exceeds the column at 360) so it aligns with the text column's right edge.

**15. nice — `+20 s` in all-small-caps renders as "+20 S".**
Screens: Bets tray. Change: set the control in regular 14 px ("+20 sec" or "20 more seconds") or keep the glyphs out of small caps with `font-variant-caps: normal`.

**16. nice — "yours" tag follows the caption inline in 12 px muted small caps with two literal spaces.**
Screens: lists. It can read as part of the caption ("…short. YOURS"). Change: move it to the `cap-meta` row (where chips go) or set it in the letter column in place of the letter.

---

## C. Components and consistency

**17. must — The whole screen fades in on every re-render.**
Screens: all; caught mid-fade in `02_host_nick`, `07_write_typo_nick` (Fix it button grey), `13_bets_staged_lee` (Place both grey), `47_home_after_*`.
What's wrong: `.screen { animation: fade-in 180ms }` and `render()` replaces the `.screen` element on every state message, every tap and (on Join) every keystroke. At a table of six, every phone blinks to 0 opacity — cartoon included — each time anyone places a chip. It also makes the disabled/enabled state of buttons unreadable for 180 ms after each change.
Change: fade only on route or phase change (`data-phase` differs) by toggling a class on the new element; otherwise mount without animation. Never re-render on keystroke (update the one field in place as Write already does).

**18. should — The disabled primary is a grey slab.**
Screens: Join (`03_join_sam`), Write (`06_write_*`), Bets (`12_bets_*`), Stolen (Next during the 2.5 s hold), Late (Place).
What's wrong: `opacity: 0.35` on ink makes #A8A6A1 with paper text at 2.2:1 — a heavy mid-grey block, the darkest thing on the page after the drawing, saying nothing. On Stolen it looks like a broken button for 2.5 s.
Change: disabled primary = `background: transparent; box-shadow: inset 0 0 0 1px var(--rule); color: var(--muted); opacity: 1`. On Stolen, don't render Next until `phaseAt + 2500`; fade it in over 200 ms (the line "Nick takes Sam's chip." holds the beat on its own).

**19. should — Focus style boxes the underline fields.**
Screens: Host/Join name field (`02_host_nick`), Write field (`08_write_long_dana`).
What's wrong: `:focus-visible { outline: 2px solid ink; outline-offset: 3px }` draws a rectangle around a field whose only chrome is a 1 px bottom rule — a box-in-a-box, and the field is focused by default on Host. Change: `.field:focus-visible { outline: none; border-bottom-width: 2px; padding-bottom: 9px }`.

**20. should — Segmented lobby rows break at 360 px.**
Screens: `04_lobby_nick` (360×640): "TWICE / AROUND" wraps to two lines, the row grows, the other two options sit off-centre.
Change: `.seg-opts button { white-space: nowrap }`; at ≤ 375 px `font-size: 12px; letter-spacing: 0.02em` and `.seg-name { flex-basis: 56px }`; or shorten the labels to "Once", "Twice", "To 20" (the row is already headed "Length").

**21. should — Removing a player uses the browser's native `confirm()`.**
Screens: Lobby host (code `app.js` 298). The one system dialog in the product, in the system font, over the paper. Change: tap × → the row's right slot becomes two text buttons "Remove Sam" / "Keep" for 4 s; no dialog.

**22. should — Invite has no QR and is the smallest thing on the lobby.**
Screens: Lobby (`04_lobby_nick`). The brief says "Invite (share link/QR)"; `qrcode.js` is shipped but never imported. Invite is a 14 px muted text button under a 50 px code. At a table the QR is the quietest invite there is. Change: a 120 px QR under the code on the host's phone (ink on paper, no quiet-zone box), "Invite" as a secondary button when `navigator.share` exists.

**23. should — The dealer-away fallback contradicts itself.**
Screens: `37_dealer_away_nick`: "Dana is reading." directly above "Move on without Dana".
Change: when `dealerAway`, replace the waiting line with "Dana's phone has gone quiet." on every phone; the host additionally gets the button.

**24. should — Copy nits against the brief's voice.**
- "YOU (TAKEN)" / "NICK (TAKEN)" in the reveal chips line (`26_reveal_2_dana`) reads as if your chip was taken from you. Say "Nick, from Sam" (or "from Sam" under the name).
- "+4 you" on the real caption with no reason (`28_reveal_4_nick`) — the dealer's revenge is the one score a reader cannot work out; append "dealer's revenge" in muted.
- "-6. A hundred characters at most." (`08_write_long_dana`) — a negative count with a full stop is a bug report, not a line. "Six over." is enough. (`maxlength=100` should make it unreachable anyway.)
- "Play again keeps the table and the settings and deals a fresh deck." (`44_ending_done_*`) — explanatory UI copy; cut it.
- "Placed." stranded alone on the left of the tray with "Waiting for Nick." centred below (`15_bets_placed_dana`): one line, "Placed. Waiting for Nick."
- Scores strip "Nick deals" is past tense by then (see 3).
- Skip control shows "1 of 4 want to skip" but not whether *you* are the one (`30_write_skipvote_dana`); `aria-pressed` has no visual. Underline in ink when pressed, or "You and 1 other want to skip."

**25. should — Straight apostrophes throughout the verdict lines.**
Screens: The verdicts (`41_ending_verdicts_*`): "Everyone's", "hasn't", "isn't" in italic serif with typewriter quotes, on the one screen that is pure typography. `verdicts.js` contains 108 `'` and no `’`. Change: curl them at the source (and run `polish.js`'s quote pass over the file once).

**26. nice — Accent used for the framed state only as a line of small caps.**
Screens: `24_reveal_framed_*`. The brief reserves the accent for the framed state; the print itself never changes. Change: on the framed reveal step and the Caption of the Night card, `.print { border-color: var(--accent) }` — a red hairline frame is the whole idea of "framed", and it costs nothing.

**27. nice — Caption of the Night vote: two prints of different heights, one 36 % wide.**
Screens: `42_ending_framed_nick`. The portrait print is twice the height of the square one; the list looks uneven. Change: fix the print box at 36 % × 36 % with `object-fit: contain`, or set both at `max-height: 22vh`.

---

## D. Accessibility and semantics

**28. should — `aria-live="polite"` on `#app` announces the entire screen on every render.** (`index.html`.) With finding 17's render frequency a screen-reader user hears the whole page each time anyone places a chip. Change: a single visually-hidden live region for the one-line messages (`.message`, `.line`), nothing else live.

**29. should — `aria-label="Caption A"` on `button.cap-tap` replaces the caption text for assistive tech.** (`app.js` 367.) The reader hears "Caption A", never the caption. Change: drop the label; the button's content (letter + text) is the accessible name.

**30. nice — Contrast is sound; one edge.** Ink 16.8:1, muted 4.9:1 (passes AA for 13 px small caps at weight 500, barely; do not go lighter), accent 6.1:1, ochre chip 4.25:1 on paper. The disabled primary (2.2:1) and staged chips (2.0:1) are covered in 18 and 12. Tap targets are ≥ 44 px except the stealable chipset (36 px, finding 11).

---

## E. Pages, meta and the how-to

**31. nice — og-image.png.** Straight apostrophe in "you're" (the app uses "you’re"); the strapline is letter-spaced capitals, not small caps, with uneven spacing ("A CAPTION"); and the image for a cartoon game has no drawing. Change: wordmark + one framed cartoon at the right, strapline in true small caps 0.06 em, curly apostrophe.

**32. nice — How to play (from `howto.js`; no screenshots exist in `qa/`).** The idea line sits above the figure at 19 px centred, which puts the lesson above the drawing — right for a lesson. Two things: there is no way back a step (tap anywhere only advances; a reader who misses a bet step at 10 s cannot return), and the demo's Send/Place buttons look live but do nothing except advance. Change: tap left third = back, right two-thirds = forward; render demo buttons in the disabled-secondary style from 18 so nothing pretends to be tappable.

**33. nice — `.btn` declares `font-size` twice (15 px then 17 px).** Harmless, but the system should have one value; 17 px small caps is right.

**34. nice — Rules and privacy pages.** Typographically the best two screens in the product. One tonal slip: "The fine print, in large print" is a wink the rest of the product would not make; "Hosting" is enough. The scoring `dl` at 16 px is a point smaller than the prose for no reason; 17.5 px.

---

## Verdict

Not yet — but it is close in a way the old build never was. The type system, the palette, the rules page, the Gallery and the verdict screen would pass in a magazine today; the play screens would not, because the layout treats the cartoon as a thumbnail and the gutter as the hero. Three changes matter most, in order: (1) make the figure elastic and the action column rigid so the drawing fills every play screen and the mid-screen void disappears (findings 1–3, which also fix the reveal and the scores); (2) take the Bravo! button out of the caption list so captions set on one line at a proper measure and the list fits at 360×640 with eight players (9–10); (3) stop the whole screen fading on every state message (17), then fix the disabled button and the staged chips (18, 12) so every state on the page is an honest ink-on-paper state rather than a transparency. Do those and the remaining items are an afternoon of polish on something that already has the right instincts.
