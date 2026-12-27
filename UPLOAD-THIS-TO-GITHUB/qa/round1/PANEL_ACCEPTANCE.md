# Panel acceptance — Closed Caption panel build (Dec 26)

Chair's review, ≤ 25 min. Read: qa/PANEL_RESULT.md, qa/BALLOT.md, CLIENT_NOTES.md "Panel build", ENGINE_NOTES.md "Panel
build", PROTOCOL.md "Panel build (Dec 26)". Ran: `npm test` (109 pass), `node qa/e2e.mjs 390x844` (52 screens, all green),
`node qa/e2e.mjs 360x640 --players 8` (10 screens, all green). Walked every e2e screen plus the fixture shots named below, and
rendered one share PNG through `public/share.js renderFramedPng()` in Playwright (1080×1350).

Screens: `qa/e2e/390x844/*`, `qa/e2e/360x640-8p/*`, fixtures `qa/shots/*`. Lines are file:line in the tree as reviewed.

## Passed items (29)

| Item | Verdict | Evidence |
|---|---|---|
| B1 Silent flip; real caption named at the reveal | Built as voted | engine.js:477 (`flipIt` silent), :850 `wasFaceDown`; app.js:1104 area / RevealBlock; shots/reveal_real_fd_390x844: strip "The Closed Caption was the real one.", who line THE REAL CAPTION "The Closed Caption." |
| B2 One tap after the steal | Built as voted | engine.js:589 (`stolen` → flip, "Not yet." inside 2.5 s); app.js:1025 "Flip the Closed Caption" (2.5 s `appear`); 21_stolen_nick → 22_flip_turning_* with no unflipped screen |
| B3 Reveal in rising order | Built as voted | engine.js:490 sort by chips asc, ties by index; 24–29_reveal_*: 0, 0, 2, 3 chips, real last |
| B6 Steal staged, then taken | Built as voted | app.js:1012–1013; 18_steal_nick ("Any chip but your own.", disabled "Take the chip"), 19_steal_staged_nick (dealer's ghost ring, "Take Sam's chip?" / TAKE SAM'S CHIP); 05_steal8_nick full-list + "See the cartoon" |
| B7 Blind-bet clock grows | Built as voted | engine.js:25 `betsMsFor`, :406; 360x640-8p/03_bets8_sam shows 50 at nine captions |
| B9(a) Scores sorted by fooled, count in by-line | Built as voted | engine.js:160 test, view `fooled`; app.js:1131 "· fooled 3"; 30_scores_nick (3, 2, framed, 0 order; count omitted at zero) |
| B10(a) How to play cut | Built as voted | howto.js:59–85: 8 beats (A 8 / B 9 / D 7 → 8 fits); ≈ 98 s by the `ms` sum (ballot said 70–90 s; the 24 s betting beat is tappable and ends on the tap, so the watched length is in range); shots/howto_390x844: 8 dots |
| B11 Dealer's job in one line | Built as voted | app.js:723 "Nick deals first."; :922 "Read them aloud. Then open the betting."; 04_lobby_nick, 12_read_nick |
| B12(b) Invite lands as "Nick's table" | Built as voted | server.js:108–132 `pageFor`; index.html:18–22, :38; room.js:32–43; test server.test.js:510; 03_join_sam ("Nick's table.", static code, "Your first name is all it needs.") |
| B14 Once around at six; honest estimate | Built as voted | engine.js:312–325 (`defaultLength`, `estimateMin` = ballot formula, nearest 5); shots/lobby_six_390x844 (Once around selected); 04_lobby_nick "About 40 minutes." (8 × (2 + 1.5 + 1.33) = 38.7) |
| B15(b) Share-sheet invite; guest lobby cut | Built as voted | app.js:683, :704–714; 04_lobby_nick (host: QR + link + Copy link — headless has no `navigator.share`, so the fallback shows), 04_lobby_sam (code, INVITE, seats, "Waiting for Nick to start.") |
| B16 Lobby remembers the last game | Built as voted | engine.js:727, view :825; app.js:664; 50_lobby_again_nick "Last game: Sam won. Nick took Caption of the Night." |
| B17 One drawing on Home | Built differently | room.js:12–20, :46–56; 01_home_nick, 52_home_after_dana. Differences: rotates per visit (localStorage counter), not by day; no `cover` tag in deck.js — the six are detail-1 cards, which deck.js:15 `MIN_DETAIL = 2` already keeps out of every deck, so the exclusion holds. Both acceptable. |
| B18 Reading size for the dealer | Built as voted | style.css:299–301 (`.read-dealer`: 20 px / 1.3, figure 40dvh); 12_read_nick vs 12_read_sam |
| B19 Scores without the print | Built as voted | style.css:205–210 (`.no-print`); 30_scores_*, 38_scores2_*, 43_scores4_*: keepsake at top, no figure, four rows without a cue at a table of four |
| B20 Fakes get the full measure | Built as voted | app.js:1131 by-line with Bravo! on its right; style.css:233 one-column `.round-list`; 30_scores_nick, scores8 crop (Bravo! on the by-line's baseline) |
| B22 Held chip in view | Built as voted | app.js:968 "Last chip. It pays one." / "Last chips. One each."; 16_bets_placed_dana, 17_drop_nick, 18_steal_nick, 21_stolen_*, 22_flip_turning_* (● IN HAND in the strip), 23_late_dana |
| B23 Chips on their own line | Built as voted | style.css:283 `.cap-meta.chips { flex-basis: 100% }`; 17_drop_nick, 360x640-8p/04_drop8_nick |
| B24 Caption shown while asking "Fix the spelling?" | Built as voted | 08_write_typo_nick: "He said teh proof would be short" with teh underlined in accent, "Fix the spelling? teh → the", Keep it / Fix it |
| B25 m:ss throughout | Built as voted | 07_write_* "0:52", 11_write_sent_dana "0:51"; bets tray stays bare (13_bets_sam "30") |
| B27(a) Share the framed caption as a PNG | Built as voted | share.js:124 `renderFramedPng`, :199 `shareFramed`; gallery.js:24; app.js:1198 `ShareBtn` on the ending by-line; 49_ending_done_nick ("Nick · 3 of 4 votes · SHARE"), 51_gallery_dana (SHARE under the credit). Rendered PNG: paper, hairline-framed print, Newsreader italic caption, small-caps credit "Dana · December 26 · with Nick, Sam and Lee", short rule, wordmark at the foot. Looks right; nothing to change. |
| B28 "Share the night · The Gallery" | Built as voted | app.js:1176–1186 `nightText` (four lines, only fakes quoted), :1299–1301; 49_ending_done_* foot row |
| B29 Credit the table | Built as voted | engine.js:713, store keeps `table`; share.js:34 `creditLine`; 51_gallery_dana "LEE · DECEMBER 26 · WITH NICK, SAM AND DANA" |
| B30(a) Cut the losers' tally | Built differently | Engine still has four steps and no close → next; the client maps them (app.js:1157 `endingKind`: step 2 with the vote closed renders as the final screen on every phone at once) and the host's phone syncs the server (`autoAdvance`, :1163). The tally is never a screen (e2e proves it with a MutationObserver); by-line "Nick · 3 of 4 votes" (49_ending_done_nick), "Sam and Dana · 2 each" (shots/ending_night_shared_390x844). Equivalent to the vote; robust even if the host's phone is slow, because the rendering does not wait on the server step. Acceptable. |
| B31 One framed caption is the Caption of the Night | Built as voted | engine.js:679, :712 `resolveNight`; test panel.test.js:216; shots/ending_framed_one_* |
| B32(b) Winner's best fake under "Lee wins." | Built as voted | engine.js:529–530, :675 `standings[].best`; app.js:1228; 44_ending_verdicts_nick: “The committee has <b>spoken</b>” / FOOLED THREE (the markup is the e2e's own test caption, not a product defect). CLIENT_NOTES "Not done" entry for B32(b) is stale: the engine does send it and the screen shows it. |
| B33 Fold standings into The verdicts | Built differently | Client-side fold (app.js:1157): steps 0–1 are one screen "The verdicts" with "Sam wins." 40 px, "4 rounds.", rows "29 points · 9 fooled" under the name, rating · title ± delta, the line (44_ending_verdicts_*). The server keeps step 1; the host's phone sends `next` for it (`autoAdvance`). The host taps through three screens, as asked. Acceptable. |
| B34(a) Rating explained at /rules.html#rating | Built as voted | rules.html:60–61 "The rating" section; app.js:429 Home rating is a link; 52_home_after_dana "1,200 · provisional" |
| B35 Copy pass (a, c, d, f) | Built as voted | (a) app.js:1296 "Nick has the deck." — 49_ending_done_dana; (c) :1012 "Any chip but your own." — 18_steal_nick; (d) :1351 "That didn’t take. Try again."; (f) :1070 framed fake keeps its framed line alone — 25_reveal_framed_dana |

## Failed items (6) — confirmed not built

B4 (no grouped reveal step: 360x640-8p 08/09 show "1 of 9" … "9 of 9"), B5 (no staged landing; RevealBlock renders all slots at
once), B8 (Scores Next keeps the 500 ms hold), B13 (Home still reads How to play · The Gallery · Rules — 01_home_nick), B21 (no
`.chip.stolen` / `--from` in style.css or app.js; 21_stolen_nick row D reads ● NICK ● SAM), B26 (no stagger in `chip-in`).

## Defects (16)

| Defect | Verdict | Evidence |
|---|---|---|
| D1 Print re-fades on re-render | Fixed | app.js:571 (`animationend` removes `appear`), :602 (`adoptPrint` strips it before the append) |
| D2 "Nick is reading." on reveal | Fixed | app.js:1104 "Nick is revealing."; 25–29_reveal_* non-dealer phones; COPY.md:104 |
| D3 Grey slab on enable/disable | Fixed | style.css:84 `.btn` has no background-color transition |
| D4 Start below the fold at five seats | Fixed | 06_lobby_two_sams_nick, 360x640-8p/01_lobby8_nick: Start pinned, body scrolls (`.lobby-body` / `.lobby-foot`) |
| D5 Relative og:image | Fixed | index.html:18–22 absolute; server.js:122–126 rewrites per request; test server.test.js:510 |
| D6 Straight apostrophe in og-image | Fixed | public/og-image.png: "Think you’re clever? Prove it." curly |
| D7 Gallery empty state | Fixed | gallery.js:18 "Nothing framed yet. Beat the real caption and it hangs here." |
| D8 "The chips are down." never shown | Fixed | app.js:541; 17_drop_* strip |
| D9 Sent line without polish | Fixed | 11_write_sent_dana "Nobody told him the pillow was taken." (closing period); CLIENT_NOTES `tidyDraft` |
| D10 Verdicts own row unmarked | Fixed | app.js:1236–1238 `li.you`; style.css:507 |
| D11 Gallery credit "Framed ·" | Fixed | share.js:34 `creditLine`; 51_gallery_dana |
| D12 `provisional` not in the view | Fixed | engine.js:676, :869; app.js:1241; 44_ending_verdicts_* "1,212 · provisional +12" |
| D13 Under-three hint | Fixed | app.js:725 "Three to play. Eight at most."; COPY.md:64 |
| D14 rules.html vs COPY.md drift | Fixed | COPY.md:7–12 declares rules.html the one source and describes it; rules.html carries the rating section |
| D15 One framed caption missing from the final screen | Fixed | superseded by B31; shots/ending_framed_one_* and `endingKind` step 2 → framed card |
| D16 Steal rings rise over the "1 more below" cue | Fixed | style.css:340 `.caps.steal li { overflow: clip }`; 360x640-8p/05_steal8_nick crop: the cut row clips clean under the cue |

## Spirit — simple, clean, clever; New Yorker quiet

Overall the build is quieter than the Dec 25 one, not noisier: the Scores page lost a print nobody needed, the ending lost a
screen, the lobby on a guest's phone is what it should be (code, Invite, who is here), and the share PNG is the best single
artefact in the product. Copy stays in voice everywhere I read it. Nothing added reads as a badge or a counter. Findings:

1. **Low — Scores at 390×844, table of four: ~200 px of empty paper between the list and "Sam deals next."** (30_scores_nick,
   38_scores2_dana.) B19 traded the print for air; at four rows the list ends mid-screen and the foot is pinned. It is quiet
   rather than wrong, and at six to eight phones the room is used. Fix if wanted: on `.no-print[data-phase="scores"]`, let the
   foot follow the list (`margin-top: 24px` instead of `auto`) when the list has no `more-cue`; leave the pin when it scrolls.
   Not a blocker.
2. **Low — Steal screen (dealer), before staging: three texts for one action.** Strip "Take a chip.", body "Any chip but your
   own.", and a disabled ghost "TAKE THE CHIP" (18_steal_nick). The disabled button holds the layout so the commit button does
   not jump in, which is the right call; but a disabled primary on the quietest screen is still a grey slab. Fix if wanted:
   render the slot as an empty 48 px spacer until a chip is staged (same height, no border). Not a blocker.
3. **Low — B17 cover set is six detail-1 cards.** The owner's richness note (deck.js:6) says sparse drawings test badly in play;
   as a still cover the two I saw (lamp post, Atlas) sit well on the page and are the right weight for a masthead. Rotation is
   per visit, not per day; two phones at a table may show different covers, which is fine. Leave it; worth the owner's eye on
   all six once (`room.js` COVERS).
4. **Note — CLIENT_NOTES.md "Not done" is stale on B32(b)**: the engine sends `standings[].best` and the line renders
   (44_ending_verdicts_*). Doc only; fix the note when next touched.
5. **Note — the e2e's markup caption ("The committee has <b>spoken</b>") lands as the winner's best fake on The verdicts.**
   Test data, not product; escaping is correct (shown as text).

No screen got worse. No copy off voice found. Nothing on the ballot was built in a way that contradicts the owner's Dec 26
ground rules (no motion added; B5/B26 correctly not built).

SHIP
