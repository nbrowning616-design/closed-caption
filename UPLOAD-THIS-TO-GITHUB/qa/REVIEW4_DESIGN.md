# Closed Caption — editorial design review, round 4 (release gate)

Independent verification of REVIEW3_DESIGN M1–M4, S1, S2 and RULINGS_R3 L1 (the living cartoon), plus a regression sweep. Nothing edited but this file.

Sources, all run by me against the current build (app.js 03:29, living.js 03:44, style.css 02:46, howto.js 02:51 Dec 25): `node qa/shots.mjs` (228 shots, no failures); `node qa/e2e.mjs 360x640` (51 screens, all green — the first attempt died at 03:45 on connection-refused when the main session killed a server; the re-run was clean); `node qa/e2e.mjs 360x640 --players 8` (10 screens, all green); every play screen in `qa/e2e/360x640/` and `qa/e2e/360x640-8p/`, samples of `qa/e2e/390x844/` and `390x844-8p/` (03:46–03:49 builds); the six sheets in `qa/film/`, with `card_878` re-recorded by me at 03:52 against the 03:44 living.js (identical result to the 03:02 sheet); the real How to play driven with Playwright at 360×640, all 17 steps by Next, with the print, list top, list scroll, clock and tray measured per step, the betting step tapped twice, and steps 7 and 12 left 8 s to read their clocks; the late screen driven at 360 and 390 with the flip line injected (the e2e's eight-player run happened to flip a fake, so `07_late8_*` carries no message this time).

---

## A. Verification

| # | Item | Status | Evidence |
|---|---|---|---|
| M1 | Scores "1 MORE" with every fake on screen (4 players, 360) | **Fixed** | `360x640/30_scores_dana`, `_lee`, `_sam`, `38_scores2_dana`, `43_scores4_dana`: four fakes to their last credit, closing rule, no cue. The dealer's `30_scores_nick` (Next round button takes the room) shows three whole and a cut fourth with "1 MORE" — the cue is now honest, it appears only when text is actually cut. |
| M2 | How-to betting list jumps under the finger; print blinks between steps | **Fixed** | Step 5 at 360: row A top 166 px before the tap, 166 after the first, 166 after the second (Double Down staged, tray "Double Down.", Place both). Print across the lesson: steps 1–2 full, 3–4 141×199 (Read, kept), 5–12 hidden with SEE THE CARTOON, 13–16 145–160 px, 17 none — no blink. No console errors. |
| M3 | How-to clocks dead at "0" | **Fixed** | Clocks start at mount: step 5 "40", 6 "30", 7 "25" → "17" after 8 s, 12 "20" → "12" after 8 s. Never in the last-10-s accent at the lesson's own pace. Step 7 tray now "Placed. Waiting for Dana." on one line (N1 also closed). |
| M4 | Flip line cut to "The Closed Caption was th…" at a full table on 360 | **Fixed** | Injected message on `late_eight` at 360 and 390 and `late_chip` at 360: the strip grows to two lines (48 px), `scrollWidth = clientWidth`, text whole beside SEE THE CARTOON; `.screen.full-list .strip .message { white-space: normal }` is in style.css:187. At 390 the e2e's own run shows it whole (`390x844/23_late_dana`). |
| S1 | Read at 360 with nine captions keeps a 78×100 stamp | **Fixed** | `360x640-8p/02_read8_*`: no stamp, nine rows, SEE THE CARTOON, "Nick is reading." at the foot; Bets, Drop, Steal, Stolen, Late the same — the figure no longer vanishes between phases. |
| S2 | "Take a chip" without its full stop | **Fixed** | `360x640/18_steal_nick`, `360x640-8p/05_steal8_nick`: "Take a chip." (app.js:473). |
| L1 | Living cartoon: visible ink-in and push | **Fixed** | Six sheets checked by eye — masked 1090, 1132, 1007; plain 878, 1106, 1116. 0.4 s: the diagonal wipe is a third of the way across with a soft feathered edge, plainly "drawing" the page. 1.0 s: inked. 2.5 → 7.5 s: clearly tighter on every card (1090: the cat and fridge grow, the girl in the doorway stays; 1132: the woman behind the menu grows, the left sconce slides out; 1007: the three at the door fill the frame, the lantern half-crops — nothing that matters lost; 878: the lecturer and the whiteboard grow, the audience row stays whole; 1106 and 1116: a quiet 10 % push with the 2 % upward drift, no heads cropped). The e2e's paused frames at 400 / 1200 / 2500 / 7000 ms agree (`living_paused_*`), the hold is subject 1.15 / background 1.06 and a re-render does not restart it (`living_end`, `living_after-rerender` identical); zoom.js opens a fresh `img` from the src, so the overlay is untransformed. The 03:44 living.js matches the 03:02 sheets (878 re-recorded: same frames). |

Also confirmed in passing: every 360×640 four-player play screen whole with one action per role (Write, typo, long, taken, sent; Read; Bets, staged, double, placed; Drop; Steal dealer/other; Stolen glide and settled; Flip and turning; Late one chip/two/none; Reveal 1–5 of 5 incl. FRAMED; Scores all roles; skip vote, skipped, reloaded; dealer away; reconnecting; merged reveal; Ending standings, verdicts, Caption of the Night pick/voted/done; Lobby again, Gallery, Home after with "1,212 · provisional"). Eight players at 360 and 390: Read, Bets, Drop, Steal (44 px rings, list ends above the foot line), Stolen, Late, Reveal 1 and 9 of 9, Scores with compact rows and honest "5 MORE" / "4 MORE". The skipped-cartoon Write screen catches the new card mid-wipe (`32_write_skipped_dana`) — the ink-in runs on every new card, not just round 1.

---

## B. New findings

No must-level defects.

**S3. should — The first tap on a long caption still breathes the page (real game, 360 and 390).**
Screens: `360x640/13_bets_sam` → `15_bets_double_sam`; `qa/shots/bets_360x640` → `bets_staged_360x640` (same at 390). The full-list / whole-list *class* is now sticky per screen (M2), but the stamp's size is still flex: when the staged rings on a two-line caption wrap to their own line, the list grows, the stamp shrinks (212 → 192 px at 360; 232 → 215 at 390) and every row above the tapped one rises 19–26 px. The tapped row grows downward by the chip line, so it stays under the finger and the second tap of a Double Down still lands on it — that is why this is not M2 come back — but the picture and the tray visibly jump on a tap. Fix (app.js `fitPlay`): on the first render for a key, after the class decision, pin the print — `pr.style.height = pr.getBoundingClientRect().height + 'px'` stored with the class in the sticky map — and let the list absorb the extra line; at 360 with five rows that needs the first-render measurement to reserve one chip line (one `.chips` row height, ~30 px) when any caption is two lines, so the stamp starts a touch smaller and never moves. Short captions (`14_bets_staged_lee`) append the ring inline and are already still.

**N3. nice — How-to step 6 lesson line is three lines at 360.**
`howto_360_06`: "Both on one caption: a Double Down. On the Closed Caption: a Blind Double Down." wraps to three lines (idea box ~80 px), so the list sits 23 px lower on step 6 than on 5 and 7. Round 3 had every lesson line at two or fewer. "Both on one caption: a Double Down. On the Closed Caption: a Blind one." holds two.

**N4. nice — How-to steps 8–11 at 360 leave ~250 px of paper under C.**
The flat rule (list step ⇒ print hidden) is what was asked for and it ends the blink; on the four steps with no tray and no action it leaves the bottom half of the page empty. Acceptable; a 110 px stamp would fit there if the rule were ever revisited, but it should be revisited for all of 5–12 at once or not at all.

---

## C. Verdict

**SHIP.** Every round-3 must and should is closed on the current build, L1 reads as a drawing that draws itself and a camera that moves on all six cards, both e2e sizes and the fixture sweep are green, and nothing regressed on the screens I looked at. S3 is the one thing I would still fix, in the next pass, not this one.
