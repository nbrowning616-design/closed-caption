# Closed Caption — editorial design review, round 3 (release gate)

Independent pass against REVIEW2_DESIGN musts 1–6 as ruled in RULINGS_R2 (C1–C15), then a hunt for anything new.

Sources (all current builds, style.css 02:08 / app.js 02:11 Dec 25): a fresh `node qa/e2e.mjs 360x640` (51 screens, all green) and `node qa/e2e.mjs 360x640 --players 8` (all green); every screen in `qa/e2e/360x640/`, `qa/e2e/360x640-8p/`, `qa/e2e/390x844/`, `qa/e2e/390x844-8p/`, samples of `qa/e2e/375x667/` and `qa/e2e/430x932/`; the real How to play driven with Playwright at 360×640 and 390×844 — all 17 steps stepped by Next with box measurements per step (idea, print, list scrollHeight/clientHeight, action, foot), the betting step tapped, and a second run left to play itself for 100 s to read its clocks (shots in /tmp/howto_r3, not in the repo). app.js `fitPlay`/`fitLists` and howto.js read because of what the screens showed.

---

## A. Round-2 musts — verification

| # | Round-2 must | Status | Evidence |
|---|---|---|---|
| 1 | Long caption clipped in the Write field | **Fixed** | `390x844/09_write_long_dana`, `360x640/09_write_long_dana`: the 106-character draft shows as three whole lines above the rule; the box grew, the print shrank; "6 over." in accent at the foot. Nothing is cut. |
| 2 | Stolen chip regrouped instead of turning in place | **Fixed** | `390x844/18_steal_sam` → `19_stolen_glide_sam` → `20_stolen_sam`: A reads "LEE · SAM SAM · NICK" before and "LEE · NICK · SAM · NICK" after — the first Sam chip changed colour where it sat, the pair split in place, no reorder. Same at 360 and in the eight-player run (`06_stolen8_*`). |
| 3 | Eight players on short phones: captions hidden behind a fade | **Fixed** | `360x640-8p/03_bets8_dana`, `07_late8_dana`: nine rows A–H plus the Closed Caption all on screen, compact rows, no internal scroll (measured: list scrollHeight = clientHeight), figure gone, "SEE THE CARTOON" in the strip, Place at the foot. Read at 360 still shows a stamp instead of hiding the figure — see S1 below (should, not a regression of the must). |
| 4 | Scores at a full table: three of seven fakes, cut looks final | **Fixed** | `360x640-8p/10_scores8_dana`: eight compact standings rows with "+16 / +8…" after the name and no Round column; "This round" shows three fakes with Bravo! and an honest "5 MORE" cue; `390x844-8p/10_scores8_dana` shows five and "3 MORE". |
| 5 | How-to last step: void, "Someone wrote it", count never closes | **Fixed** | Step 17 at 390 and 360: column starts under the lesson line (keepsake, table, This round, "Sam deals next."), no band; the third This-round row reads "YOU WROTE IT"; reveal steps read 1 of 4 … 4 of 4 (`howto_360x640_15`: "4 OF 4", real caption in an ink frame, label THE REAL CAPTION). |
| 6 | How-to at 360 crops the betting list, 99 px print | **Fixed** | Measured every step at 360×640: `.caps` scrollHeight equals clientHeight on all 17 steps (nothing cropped); every lesson line is two lines or fewer (idea box 47–57 px); Back reads disabled on step 1 (`disabled`, muted). The print's behaviour on these steps has a new problem of its own — M2. |

Also confirmed in passing: C6 (accent frame on FRAMED only; real caption step ink-framed with the small-caps label), C7 (one "Dana's phone has gone quiet." — strip only, body says "Dana is reading."), C9 ("1,204 · provisional" on Home), C10 (returning beat: Host/Join hairline and muted, Leave live), C15 (lobby guest "CARTOONS  Standard" aligned, "Caption of the Night" card with "Nick." under the masthead, Write top-aligned on square cards). No console errors in the how-to at either size.

---

## B. New findings

**M1. must — Scores says "1 MORE" when every fake is already on screen.**
Screen: `360x640/30_scores_dana` (four players, the common case). Four fakes, four rows readable to the last credit "YOU WROTE IT", and under them the cue "1 MORE". The last row's bottom padding and rule sit a few pixels below the fold, so `fitLists.update()` counts the row as "below". The cue the owner asked for as the honest replacement for the fade is now telling a lie on the most common table size, and the list ends without its closing rule. (375×667 and 390×844 show all four with no cue.)
Fix, in `fitLists` (app.js): count a row as below the fold only when its *text* is cut — `li.querySelector('.cap-text, .credit')` bottom (or `li` bottom minus its padding-bottom) `> box.bottom − cueH + 1` — and, in `fitPlay`, when `rl.scrollHeight − rl.clientHeight` is less than one row's padding (≤ 24 px), give the list that remainder (`rl.style.minHeight = rl.scrollHeight + 'px'`) instead of a cue. Add the four-player 360×640 Scores to the e2e assertion that already checks the cue text at eight players: with N fakes all visible, `.more-cue` must be empty.

**M2. must — How-to betting step: the list jumps 120 px under the player's finger after the first tap; the figure blinks off and on between steps.**
Screens: `howto_360x640_04` (step 5 before the tap: figure hidden, "SEE THE CARTOON", list at y = 165, 250 px of paper between C and Place) and `howto_360x640_04b` (after tapping A: an 84 × 114 px stamp appears, the list drops to y ≈ 300, the paper is gone). Across the lesson at 360 the print is shown on steps 3–4, hidden on 5–6, back as a 108 px stamp on 7, 146 px on 8, hidden on 12, back on 13. The one interactive step of the lesson teaches Double Down ("tap it again"); after the first tap the row has moved a whole row-height, so the second tap lands on the Closed Caption.
Cause: `fitPlay` decides full-list / whole-list / stamp by measurement on every render; the re-render on tap (`show(true)` with the old print handed back in) measures differently and lands one branch over (the `h2 < 110` line). The same path runs on every tap in the real game; at four players 360 it happens to be stable (`13_bets` → `14_bets_staged` → `16_bets_placed` match), at eight it is unexercised.
Fix: make the decision sticky per screen — key it by `S.stagedKey` (room:round:phase) and store the chosen class (`full-list` / `whole-list` / none) the first time; later renders of the same key reuse it and skip the measurement. In the how-to, apply C3's rule flatly: at ≤ 700 px any play step with a `.caps` list of ≥ 4 rows is `full-list` (figure hidden, See the cartoon shown); steps without a list keep the print. That also ends the blink: Read steps 3–4 with the print, every list step 5–12 without, reveal 13–16 with.

**M3. must — The how-to's clocks run out: from step 7 on the lesson shows a dead "0".**
Verified by letting the lesson play itself: at step 7 the tray reads "Placed. Waiting for Sam and Dana.  0  +20 s" under the line "Place when ready. Bets stay secret until the clock ends."; at step 12 ("Sam has a chip left. He can place it now…") the clock is "0" again. `steps()` fixes `t = Date.now()` once at `startHowto`; `clockEnd: t + 19000` is reached about 45 s later. At the lesson's own pace every newcomer sees a clock that has already ended on the two steps that are about the clock. (Stepping fast with Next shows "5" in accent instead — also wrong, the last-10-seconds red is the game's alarm.)
Fix (howto.js): give each step a `clock` / `timer` *duration* and set `st.v.clockEnd = Date.now() + st.clock` (likewise `timerEnd`) inside `show()` at the moment the step mounts. Durations: step 5 40 s, 6 30 s, 7 19 s → make it 25 s so it never crosses the 10-s accent; step 12 20 s.

**M4. must — At a full table on 360 the flip's message is cut to "The Closed Caption was th…".**
Screen: `360x640-8p/07_late8_dana` (and the same strip on the reveal while the 6-s message shows). C7 made this line "survive the beat" by putting it in the strip for 6 s; in `full-list` the strip also carries "SEE THE CARTOON", and `.strip .message { white-space: nowrap; text-overflow: ellipsis }` truncates the one sentence that explains why the chips just moved. At four players (`360x640/23_late_dana`, `375x667/23_late_dana`) the line is whole because there is no See control.
Fix (style.css): `.screen.full-list .strip .message { white-space: normal; overflow: visible; text-overflow: clip }` — the strip grows one line (24 px) for six seconds; the eight-row list at 360 has ~90 px of slack under H, measured. Alternatively hide `.see` while a `.message` is in the strip (`.strip:has(.message) .see { display: none }`) and let it return when the message expires; the wrap is the quieter of the two.

**S1. should — Read at 360×640 with nine captions keeps a 78 × 100 px stamp; Bets then hides it.**
Screen: `360x640-8p/02_read8_dana` versus `03_bets8_dana`. C3 says the figure is hidden on Read/Bets/Late at ≤ 700 px with 7–9 captions. Read passes the `h2 < 110` test by a few pixels and keeps a stamp no one can read, then the figure vanishes on the next phase. Make `rowsN >= 7 && innerHeight <= 700` go straight to `full-list` without measuring (the same sticky rule as M2); the Read screen gets "SEE THE CARTOON" like the others.

**S2. should — Strip headline "Take a chip" without its full stop.**
Screen: `360x640/18_steal_nick`, `390x844/18_steal_nick`. COPY.md row "Steal · dealer heading" is "Take a chip." Every other sentence in the product closes with a period; this is the only headline-size line and it is the one that doesn't. One character in app.js.

**N1. nice — How-to step 7 tray wraps.**
`howto_360x640_06`: "Placed. Waiting for Sam and Dana." takes two lines beside the clock at 360. "Placed. Waiting for two." or "Placed." would hold one line; the real game's version ("Placed, one in hand. Waiting for Nick.") is a single name and fits.

**N2. nice — Write on a square card at 390/430 shows ~300 px of paper under Skip until the keyboard rises.**
`390x844/07_write_dana`. This is C15 as ruled (top-aligned column) and it is right once the keyboard is up; if the field is not auto-focused on arrival, consider focusing it so the empty state is never seen.

---

## C. Checked and clean

- Every play screen at 360×640 (four players): no scroll, one action per role, Place / Place both / Pass–Place / Bravo! / Done where they belong; the dealer's Take a chip list has 44 px rings; the glide and the flip hold still.
- Eight players at 390×844 and 360×640: Read, Bets, Drop, Steal, Stolen, Late, Reveal 1 and 9 of 9, Scores — all whole, chips in server order, names legible at 13 px small caps, the full-table reveal "9 OF 9 · Nobody found it. · +4 Nick, revenge" reads as a sentence.
- Ending at all sizes: Final standings, verdicts (name, rating, delta on one line), Caption of the Night pick / voted / done, Home after with "· provisional".
- Lobby host and guest at 430: QR, code, inline remove, settings and the length estimate aligned.
- Voice: no exclamation marks except Bravo!, no emoji, the XSS fixture caption renders as plain text.

---

## Verdict

**NOT YET.** The six round-2 musts are closed and the product is a magazine on every real-game screen I looked at, but four small things are wrong in ways a newcomer will hit on the first night: a Scores cue that lies at four players on 360 (M1), a how-to whose betting list jumps under the finger and whose clocks sit at 0 (M2, M3), and the flip's one explanatory line truncated at a full table on 360 (M4) — all together an hour or two, none structural; fix them, re-run the two e2e sizes plus the how-to at 360, and the next look should be the last.
