# Panel round 2 — acceptance and engineering gate (Dec 27)

Chair's gate over the round-2 build (qa/PANEL2_RESULT.md, qa/BALLOT2.md, CLIENT_NOTES.md "Panel round 2", ENGINE_NOTES.md
"Panel round 2", PROTOCOL.md "Panel round 2 (Dec 27)"). Nothing in the product was edited; scratch in /home/claude/lab/acc/.

## Gates

| Gate | Result |
|---|---|
| `node --check` on every .js/.mjs outside node_modules | clean |
| `npm test` | 121 pass, 0 fail (incl. `test/panel2.test.js`, the C7 socket test) |
| `node qa/shots.mjs` | 332 shots, "No failures." (notes say 336; the folder also holds stale Dec 26 `ending_0..3_*` files the harness no longer writes — see F10) |
| `node qa/e2e.mjs 390x844` | 55 screens, All green, exit 0, no console/page errors logged |
| `node qa/e2e.mjs 360x640 --players 8` | 10 screens, All green, exit 0, no console/page errors logged |
| share.js `renderFramedPng(entry,'best')` in a real page | renders 1080×1350, no console errors; `creditLine` = "Dana · best fake of the night · December 27"; `shareLine` ends "Fooled four at Closed Caption." (never "Framed at") |
| rules.html | no "consolation" / "one back"; "The steal" and the Scoring footnote read the C1 rule ("If it sits on a fake, it was worth nothing anyway, and the writer of that fake is still paid for it.") |
| How to play steal beat | howto.js stage 2 idea: "Chips down. The dealer takes one: Nick takes Dana's. If C is real, it pays Nick." — matches C1, no consolation |

## The 33 passed items

Evidence: fixture shots in qa/shots/ (name_WxH) and e2e shots in qa/e2e/390x844/, qa/e2e/360x640-8p/; code in public/app.js unless said.

| Item | Verdict | Evidence / how it differs |
|---|---|---|
| C1 cut the consolation | Built as voted | engine.js:523 (writer paid, no `returned`); `WHY` has no `returned` (app.js:1314); rules.html rewritten; tests re-pinned; the stolen card's pool has no consolation line |
| C2(b) card leads, figure dropped | Built as voted | `stolen_*_390x844`, `22_stolen_card_*`: hairline, left-aligned, 34 px headline (30 at 360), caption 22 px italic, dry line 19 px; no print on any role. See F1 (spirit) |
| C3 card holds until the flip | Built as voted | `STEAL_MS` only gates the Flip (app.js:1235); `stolen_after_390x844` / `stolen_dealer_after` show the card still up with Flip under it; no `data-hide-at` on the card; e2e asserts "still there at 6 s" |
| C4(a+b) dealer stakes | Built as voted | `steal_dealer_390x844`: "Any chip but your own. On the real caption it pays you." (wraps with "you." orphan at 390 — cosmetic); `steal_staged_390x844`: "Real: the points are yours. Fake: nothing." |
| C5(a) victim's stakes line | Built as voted | `stolen_victim_*`: "If that one is real, those two points are Sam's now."; table card has no stakes line (variant a); dealer keeps its fixed line |
| C6 letter in the headline | Built as voted | "Sam took your chip off C." / "You took Dana's chip off C." (`stolen_*`); e2e covers "off the Closed Caption" |
| C7 the dealer's eye | Built as voted | `steal_other` "Sam is choosing a chip." in the strip (muted foot line gone); `steal_eyed` ring on Dana's chip + "Sam is eyeing Dana's chip."; `steal_eyed_victim` "…your chip."; engine `steal_eye`, test 121 |
| C8 Again / Payback | Built as voted | `STEAL_MEMORY` (app.js:1242–1254): payback → type → again → marked; `stolen_again_390x844` "Again. Sam has a favorite."; `stolen_payback` "Payback. Dana started this."; engine `game.steals` |
| C9 cut the question and the disabled button | Built as voted | `steal_dealer`: only the muted line in the slot; `steal_staged`: stakes line + "TAKE DANA'S CHIP", no "Take Dana's chip?" |
| C10 every chip named | Built as voted | `steal_dealer_390x844` row "THE CLOSED CAPTION": "◯ LEE ◯ LEE"; e2e 19_steal_nick "SAM SAM NICK" |
| C11(a)+(b) who found it, who took it | Built differently (wording) | Reveal real step: "Found by you, Dana and Mia. / Dana's chip, taken by Sam." and "+2 Sam, Dana's chip" (`reveal_real_390x844`); revenge "Nobody found it. Sam takes four."; Scores by-line "FOUND BY YOU, DANA AND MIA · DANA'S CHIP, TAKEN BY SAM" / "NOBODY FOUND IT. LEE TAKES FOUR". Ballot wording was "Dana found it." / "Sam found it. Nick took the chip."; the built form reads fine. See F6 (dealer's own phone) |
| C12 "Which one is real?" / "reads them aloud" | Built as voted | `bets_390x844` two-line instruction; e2e 12_read_* "Nick reads them aloud." (CLIENT_NOTES; e2e green) |
| C13(a) last chip pays one | Built as voted | `late_chip` "Last chip. It pays one. Place it, or pass."; `late_two` "Last chips. One each. Place them, or pass." |
| C14 nothing moves on Place | Built as voted, one slip | e2e 13_bets_dana → 17_bets_placed_dana: print and list hold; tray keeps its row, clock right; `.btn-slot` keeps 48 px. But the spent hand draws `max` ghost rings even when one chip is still in hand — F3 |
| C15 one-line instruction, waiting list in the label slot | Built as voted, one slip at 360 | "Placed." / "Passed." + "WAITING FOR DANA AND MIA." (`bets_placed_390x844`, `late_nochip`); "Round 3" not "Nick deals" during bets. At 360 the label truncates to "WAITING FOR DANA …" — F4 |
| C16 "THE CLOSED CAPTION · YOURS" on one line | Built as voted | e2e 20_steal_eyed_sam, 8p 02_read8 |
| C17(a) letter on the reveal | Built as voted | "A · 1 OF 6", "THE CLOSED CAPTION · 2 OF 6" (`reveal_fake*`) |
| C18 real kicker on top, no "5 of 5" | Built as voted | `reveal_real_*`: THE REAL CAPTION above the 28 px caption, no counter; who-line keeps only "Lee wrote it too." / "The Closed Caption." |
| C19 "You fell for it." | Built as voted | `reveal_fell_*`: "Dana wrote it. You fell for it."; real step "Found by you, …" stands in for "You found it." (reads fine) |
| C20 Bravo! is a button | Built as voted | hairline button ≤ 14 em, pressed "BRAVO! · 1" in accent outline (`reveal_fake_390x844`, `reveal_framed_360x640`); wait line above it on non-dealer phones; dealer keeps Next |
| C21 "Write a fake caption." | Built as voted | app.js:939 placeholder; label matches (CLIENT_NOTES); e2e green |
| C22 first-game note | Built as voted | `write_first_*`: "Make it sound like the real one. The table bets on it." under Send, above Skip; engine `firstGame` |
| C23 caption leads after Send | Built as voted | e2e 11_write_sent_dana: caption 20 px ink, then "Sent. Waiting for Lee.", then Skip. (Fixture `write_after` carries no `sentDraft`, so the fixture shot shows no caption — fixture gap, not product.) Note the caption lives only in `S.sentDraft`: a reload mid-write loses it (minor) |
| C24(b) How to play · Gallery in the guest lobby | Built as voted | `lobby_guest_390x844` header "HOW TO PLAY · GALLERY"; host keeps Gallery; `go('game')` routing per D9; e2e covers demo-from-lobby surviving a state |
| C26 guest settings sentence | Built as voted | `lobby_guest`: "2 min · Twice around · Standard · About 30 minutes." |
| C27 no URL under the QR | Built as voted | `lobby_host_390x844`: QR, code, Copy link only |
| C28(a) "You deal next." | Built as voted | `scores_four_360x640` and e2e 32_scores_sam: "You deal next." in ink |
| C29(a) best fake closes the show | Built as voted (credit differs) | `ending_night_none_*`: ink frame, small-caps label "DANA TOOK IT." in ink, "Dana · fooled four · SHARE", The Gallery. PNG: ink 3 px frame, credit "Dana · best fake of the night · December 27" — the ballot said "Nick · December 26 · with Sam, Dana and Lee"; built form is honest and clearer about what the card is. Fixture-only (e2e always frames), as CLIENT_NOTES says |
| C30 one Share | Built as voted | `ending_night_*`, e2e 52_ending_done: one Share on the by-line, foot text row "THE GALLERY" alone; D3 dot sits on the baseline |
| C31(a) provisional once | Built as voted | `ending_verdicts_*`: "1,312 +6", "1,412 · Candidate +24", footnote "Ratings are provisional for the first three games." |
| C32 fooled counts people | Built as voted per fake; per-player tally is a sum over rounds | Per fake "FOOLED 1/2/3" ≤ table − 1 (`scores_*`). Verdicts: e2e 47_ending_verdicts "22 points · 9 fooled" at a four-seat table — the exact shape the ballot's Why complained of ("10 fooled" at four seats). ENGINE_NOTES doubt 13 acknowledges it. F5 |
| C33 drawing at the top, slack to the foot | Built as voted | `pinTop` (app.js:203, `TOP_PIN` read/drop/steal/flip); e2e 18_drop → 19_steal → 23_stolen hold the print's top edge |
| C35 Home remembers the Gallery | Built as voted | `home_gallery_*`, e2e 55_home_after_*: newest framed cartoon, caption, "DANA · DECEMBER 27", tap → Gallery |

Failed by vote and correctly absent: C25 (guest lobby prose), C34 (170 px floor). The 390×844 four-player Late therefore still shows ~200 px of paper above Pass/Place (e2e 25_late_dana) — by the owner's rule, not a defect.

## The 14 defects

| Defect | Verdict | Evidence |
|---|---|---|
| D1 print hidden with a blank band | Fixed where the rule allows | 360 four-player bets fills the list (e2e 360 series green; `bets_360x640`); 390 Late is the C34 case (158 px < 170 floor), left by rule |
| D2 U+2212 | Fixed | `ending_verdicts_*` "−4", "−11", "−15"; `fmtDelta` |
| D3 by-line dot | Fixed | `.sep` span (style.css:615); `ending_night_*` dot on the baseline |
| D4 eight-player Scores slicing a row | Fixed | 8p 10_scores8_*: "5 MORE" cue under a whole row; `clipToRows` |
| D5 print moves around the steal | Fixed | C33 pin; e2e 18→19→23 same top edge; the card drops the figure (C2 b) so no push |
| D6 placeholder vs COPY.md | Fixed | C21 string shipped; COPY.md corrected (CLIENT_NOTES) |
| D7 double hairline on Stolen | Fixed | e2e 23_stolen_nick: one rule between figure and list |
| D8 vote marked in accent | Fixed | `ending_vote_open_*`: "DANA · YOUR VOTE" in ink, no accent |
| D9 state during How to play without `go()` | Fixed | CLIENT_NOTES; e2e "demo from the lobby, stays through a state, returns to the lobby" green |
| D10 "yours" on the writer's steal card | Fixed | 8p 06_stolen8_nick: "He said the proof would be short." with YOURS under it; e2e asserts |
| D11 vote screen Next below the fold | Fixed | `ending_vote_open_390x844` / 360: Next pinned at the foot, body scrolls |
| D12 staged chip as an empty ring | Fixed | `steal_staged_390x844`: Dana's green fill inside the dealer's oxblood ring |
| D13 "fooled 4" fallback | Moot (C32 passed) | by-line counts people; "· n chips" only against an old server |
| D14 grey Home after Done | Fixed | e2e 55_home_after_dana at full ink; Done → `leaveTable` |

## Findings (severity · precise fix)

F1 — **Spirit: the stolen card is a near-empty page for as long as the dealer likes.** Medium. With C2(b) (figure dropped) and
C3 (card holds until the flip) every phone at 390×844 shows four short lines in the top third and ~550 px of bare paper
(`stolen_390x844`, e2e 22_stolen_card_*), for 2.5 s minimum and typically 10–30 s while the dealer enjoys it. The card
itself reads as a moment, not a wall of text — the headline lands, the stakes line is the right sentence, the dry lines
have the voice. But the screen under it is worse than the list it replaced, and the drawing (the one thing the owner said
must never be a stamp) is gone on every phone for the longest beat of the round. This is what the panel voted, so it is
not a build defect; it is the chair's note for round 3. Fix (one CSS/one branch, keeps the vote's left-aligned card): on
`.screen.stolen-card`, when the column has ≥ 170 px of slack under the card (true on every tested phone except 360×640
with a two-line headline), show the figure under the card at that height instead of `display: none`; the card stays
first and pinned, nothing moves when Flip appears because the figure shrinks to make room (`fitPlay` already measures
reserved buttons). At 360×640 keep the figure hidden as built.

F2 — **A server line wraps into the instruction row at 360 (text collision).** Medium. 8p 04_drop8_nick: "Theo has left
the table." in the strip's label slot wraps to a second line that lands on "The chips are down.". Root cause: style.css:217
`.screen.full-list .strip .message { white-space: normal; overflow: visible }` (REVIEW3_DESIGN M4, written for a one-row
strip) now sits above the two-row strip (`TWO_ROW`: bets/late/drop/steal/flip) whose instruction row is directly beneath.
Fix: scope the wrap to one-row phases — `.screen.full-list:not(.two-row) .strip .message { white-space: normal; … }` — and
in two-row phases show the 4 s message in the instruction row (which already reserves two lines) in place of the
instruction, restoring the instruction when `data-hide-at` passes. Same mechanism fixes F7.

F3 — **Spent hand shows two ghost rings when one chip is still in hand.** Low–Medium. e2e 17_bets_placed_dana and
`bets_placed_360x640`: one chip placed on C, header reads "● IN HAND", tray reads "◯ ◯". app.js:1161 draws
`Array.from({ length: max }, () => Chip(S.you, 'ghost'))` in the done state regardless of `mineKeys.length`. Fix:
`Array.from({ length: max }, (_, i) => Chip(S.you, i < max - mineKeys.length ? '' : 'ghost'))` (held chip filled, spent
chip ghost), matching the staged-state rule two lines below.

F4 — **C15 waiting list truncates at 360.** Low. `bets_placed_360x640`: "WAITING FOR DANA …" beside the in-hand chip and
See the cartoon, even with two names. Fix: in `waitingShort`, at `innerWidth <= 375` and `full-list`, use the count form
from one name ("Waiting for 2.") or drop the names to "Waiting for Dana, Mia." without "and"; or let `.strip-row > .sc.strip-label`
take two lines there (the row already reserves two).

F5 — **Verdicts tally still shows a number the table cannot believe.** Medium (the ballot's own test for C32). e2e
47_ending_verdicts: "22 points · 9 fooled" at four seats after four rounds. Per fake the count is people (correct); per
player it is the sum of people over rounds (ENGINE_NOTES doubt 13). The word "fooled" beside a bare number at a
four-seat table reads as people again. Fix without an engine change: the verdicts row reads "22 points · fooled 9 times"
(events, honest) or "22 points · fooled 3 of 3" (distinct people this game — would need `standings[].fooledDistinct`
from the engine, one Set per player at `endGame`). The Scores by-line and the best-fake "fooled four" are per fake and
correct.

F6 — **Revenge line on the dealer's own phone is third person next to "+4 you".** Low. `reveal_revenge_390x844` (dealer's
phone, SCORES button): "Nobody found it. Sam takes four." over "+4 you, revenge". app.js:1331 always uses
`dealerName()`. Fix: `isDealer() ? 'Nobody found it. You take four.' : …`; mirror it in the Scores keepsake by-line
("NOBODY FOUND IT. YOU TAKE FOUR").

F7 — **"The Closed Caption was the real …" truncates in the strip.** Low–Medium. `reveal_real_fd_390x844` and 360: the
37-character `FD_REAL_LINE` (app.js:584, 594) is nowrap/ellipsis at 390 and 360 beside Leave. The body of the same step
already says "The Closed Caption." under the real caption (C18 who-line), so the strip line is the "not twice" case.
Fix: drop the strip line on the reveal (delete app.js:592–595) or, if the strip must say it, shorten to "It was the
Closed Caption." (26 chars, fits at 360 with Leave).

F8 — **Fixture `scores_four` carries a `foundBy` pid that is not seated → "FOUND BY YOU, NICK AND SOMEONE".** Low, harness
only (`scores_four_360x640`). fixtures.js:453 filters captions from `scoresCaptions()` whose real caption keeps
`foundBy: ['p_nick','p_dana','p_mia']` while Mia is not in `players`. Fix the fixture (`foundBy: ['p_nick','p_dana']`).
Product note: `nameOf` falls back to "Someone" for a pruned seat; mid-round names hold (S8 prunes at the deal), so this
should not reach a table.

F9 — **Best-fake PNG credit drops the table.** Low, a difference from the ballot, not a defect. `creditLine(entry,'best')`
= "Dana · best fake of the night · December 27"; the framed PNG keeps "· with Nick, Sam, Lee and Mia". The ballot's text
kept the table on the best card. Either is honest; if the owner wants the names on the picture: `"${who} · ${dateLine}
· with ${listNames(table)}"` with "best fake of the night" as the small-caps kicker line above the caption.

F10 — **qa/shots/ keeps stale shots.** Low, harness. `shots.mjs` does not clear its folder; `ending_0..3_*` from Dec 26
(e.g. `ending_3_none_390x844.png`, showing a last screen with no Share and no Gallery link) sit beside today's 332 and
will mislead the next reviewer. Fix: `fs.rmSync(out, { recursive: true, force: true })` before `mkdirSync`, as e2e.mjs does.

F11 — **Verdicts at 360×640 with five seats scrolls; Next below the fold for the host.** Low, pre-existing
(`ending_verdicts_360x640`). Not a round-2 regression; same remedy as D11 (fixed foot, body scrolls) if wanted.

Cosmetic, no action needed: "you." orphan on the dealer's steal line at 390 (C4 a); 8p Scores at 360 "STOLEN FROM MIA"
wraps under BRAVO! (10_scores8_omar).

## Spirit check

- Steal, dealer's side: the screen is now a board with names on every chip and one line — right. Staging reads as a
  threat on the other phones ("Nick is eyeing your chip." in ink, the ghost ring on the chip) — this is the beat the owner
  asked for, and it works before anything is committed.
- The card: the headline with the letter, the caption, the stakes sentence, the dry line — four lines, 34 px lead, left
  set. It is a moment. "Again. Sam has a favorite." / "Payback. Dana started this." / "There is no appeals process." are in
  the voice, no exclamation marks. F1 is about the paper under it, not the card.
- Reveal: THE REAL CAPTION on top is unmistakable now; "You fell for it." is the first second-person line in the game and
  it is in the right place; Bravo! as a button is findable without being louder than Next.
- Nothing cluttered; no screen got busier except the dealer's steal screen (named chips), which is the point. Nothing
  off voice. Worse than before: only F1 (the empty page under the card) and the known 390 Late band.

## Verdict

Gates all green; 33 of 33 passed items are present, 31 as voted and 2 built differently in wording (C11, C29 credit) in
ways that keep the intent; 13 of 14 defects fixed and the 14th moot. Four things should be fixed before the wall:
F2 (text collision at 360), F3 (two ghost rings with a chip in hand), F5 (the "9 fooled" tally is the complaint C32 was
voted to end), F7 (a truncated sentence on the reveal). Each is a few lines in app.js/style.css; none touches the engine.
F1 goes to the owner as a question, not a fix.

NOT YET
