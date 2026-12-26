# Review 5 — engineering release gate (Dec 26, staff engineer, 15 min)

Scope: ENGINE_NOTES.md (round 4 block), CLIENT_NOTES.md "Round 4", PROTOCOL.md Decisions (last bullets). Verified with
evidence below; scratch in /home/claude/lab/ (mover_scratch.js, e2e_390.log, e2e_8.log). Nothing in the tree edited but this file.

## Runs
- `node --check` on every .js/.mjs outside node_modules: clean.
- `npm test`: 97 pass, 0 fail (6.9 s).
- `node qa/e2e.mjs 390x844`: All green, exit 0, 53 screens. Logged: tilt subject +5.99/5.99 px, background −3.00/−3.00 px at
  12°, clamped, level → hold; S3 two rings in the column, print 350 px, every row box still through both taps; restart,
  mute and reseat paths green.
- `node qa/e2e.mjs 390x844 --players 8`: All green, exit 0, 10 screens.
- Console errors: the e2e's final pass (`qa/e2e.mjs:1141-1144`) checks every phone's `pageerror` + console `error` and would
  fail the run; both runs passed it. No console errors.

## 1. deck.js richness cut — verified
- `deck.js:15` `MIN_DETAIL = 2`; `:47` `detail` coerced to 1..3 (default 2), `:48` `broken` boolean.
- `deck.js:57-58` `allowed()` filters `!c.broken && c.detail >= MIN_DETAIL` before the deck flags, so every deck and the
  `FORCE_CARD_IDS` path (`:77`, which goes through `allowed()`) exclude broken and detail-1 cards.
- `deck.js:99-101` richest-first: pool narrowed to `max(detail)` before the level-nearest filter (`:102-104`).
- Pool sizes after the cut: family 232 (79 detail-3), standard 425 (146), everything 516 (171). Tests cover it:
  `test/server.test.js:220-231`, `test/round2.test.js:92-94` (a whole game fits inside detail-3).
- Note (no action): richness ranks *after* unseen-first (`:86-91`) and tag adjacency (`:94-98`), which is the right order;
  the header comment at `deck.js:7-8` reads as if richness were first overall. Doc nuance only.

## 2. cards.json — verified
- 584 cards, `detail` on 584/584 (1: 68, 2: 345, 3: 171), ids unique, no `broken` flag set anywhere (the field is supported
  but unused today).
- Field-by-field diff against the Dec 25 copy (`/home/claude/closed-caption/UPLOAD-THIS-TO-GITHUB/cards.json`, 584 cards):
  **0 differences** outside the added `detail`; card order unchanged; key counts match.
- qa/CAPTIONS.md "new" lines: 186 checked, 182 match exactly; the 4 non-matches are expected — 189 is "(unchanged)" by the
  file's own notation (level hard → medium confirmed as `medium`), and 654 / 1087 / 1089 carry the later R9 replacements
  listed further down the same file (`qa/CAPTIONS.md:538-565`) and in `qa/REVIEW_GAME.md:217-225`.
- Spot check of grades vs `qa/richness.csv`: detail-1 scores 0.029–0.424 (median 0.216), detail-3 0.295–0.974 (median
  0.691). Three detail-1 cards score above 0.35 (261, 311, 441) and card 143 (detail 2, living) scores 0.009 — eye-review
  calls, consistent with the "csv + eye review" method; not findings.

## 3. engine.js host-away-in-ending (REVIEW4_ENG S1) — verified
- `engine.js:79` `endingWaitsOnHost` = ending steps 0–2; `:81` `waitedOnId` = host there, dealer in `DEALER_PHASES`
  (not after the flip), else null. `:82-87` `dealerAway` off `waitedOnId`; `:90-97` `moverId` falls to the first seated,
  connected, non-away seat when the host is the one away.
- `nextDeadline` `engine.js:750`: a `tick` at `disconnectedAt + DEALER_AWAY_MS` for the host while `endingWaitsOnHost`.
  Confirmed in test `test/engine.test.js:553` and in scratch.
- `moveOn` `engine.js:562-569`: requires `dealerAway` and `a.pid === moverId`; in the ending calls `endingNext` (`:655-663`),
  which at step 2 still fails with "The vote is still open." while `voteOpen`; the "moved on" line is only said on success
  (`:568`). `settle` `:727-729` says "<host>'s phone has gone quiet." off `waitedOnId`; `:731` closes the vote on its own
  clock / when all `voters()` (connected only, so the off host is not waited on, `:648-650`) are in.
- Scratch (`/home/claude/lab/mover_scratch.js`, 4 players, host off at ending step 0, +DEALER_AWAY_MS): mover = Sam; Sam's
  `settings` → "Only the host changes the settings." (`:273`), `remove` → "Only the host can do that." (`:262`, `by` is
  stamped by the server from the socket's pid, `server.js:497`), `play_again` → "Only the host starts a new game." (`:684`),
  `start` → "Only the host starts the game." (`:280`), `next` in the ending → "The host moves things along." (`:542`);
  hostId, seats and settings unchanged. move_on 0→1→2; at step 2 move_on refused while open; `nextDeadline` = the vote's
  45 s tick; after VOTE_MS the vote closed and move_on → step 3; step 3 waits on nobody.

## 4. public/living.js tilt — verified
- `stopTilt` `living.js:262-269`: clears the module ref, removes `deviceorientation` (window) and `visibilitychange`
  (document) listeners, `cancelAnimationFrame(t.raf)`, restores the held transforms only once the push has ended.
- No rAF left running: one frame at a time (`:252` guard, `:238` resets), `apply` bails when `tilt !== t` (`:239`), the
  `_camDone` continuation at `:258` only schedules when `tilt === t`. Nothing loops.
- `requestMotion` callers: `app.js:416` inside the Join/Host form `submit` (form `onsubmit`, the button, and Enter keydown at
  `app.js:710` — all user gestures, called synchronously before any await) and `app.js:653` inside the Start tap. No other
  call sites (`grep` of public/).
- try/catch: `requestPermission()` call wrapped (`:216`) with a rejection handler (`:217`); `localStorage` get/set wrapped
  (`:204-205`).
- Idempotent on re-render: the Write screen adopts the same print element (`app.js:514-516`), `startTilt` returns early for
  the same print (`:232`), so the baseline and filter survive renders. Hidden page stops it (`:254`); returning re-renders
  (`app.js:1182`) and restarts it. `unmountCartoon` stops it (`:191`).

## 5. Chip column vs reveal/scores — verified
- `stage: true` is passed to `CaptionList` only from the Bets/Late screens (`app.js:836`, `:844`, `:872`); Read (`:814`),
  Drop (`:885`), Steal (`:891`, `:894`), Stolen (`:899`), Flip (`:910`, `:913`), Reveal and Scores never pass it, so
  `.caps.stage` (`style.css:275-283`) is never on their lists and the `.cap-stage` span is never built (`app.js:757-760`).

## Findings
No Critical, High or Medium findings.

- **Low — engine.js:716-722 (`settle` host hand-off).** At ending step 3 (and in the lobby) a host whose phone is off is
  only replaced after `GONE_MS` (15 min), so the table cannot Play again for up to 15 min; measured in scratch (the
  remaining wait was ~12 min after the S1 path). Outside S1's stated scope (steps 0–2) and the table can open a new room.
  Fix if wanted later: in `settle`, also hand the host role to the first connected seat when
  `game.phase === 'ending' && game.step === 3 && offFor(host, now) >= DEALER_AWAY_MS`, and add the matching `tick` in
  `nextDeadline` next to `:750`. Not a ship blocker.
- **Low — public/living.js:216-217 (`requestMotion`).** A *rejected* `requestPermission()` (NotAllowedError when a call is
  ever made outside a gesture, or a transient failure) is persisted as `denied` forever. Today every caller is inside a
  gesture, so it is latent. Fix: persist only a resolved answer — `.then((r) => { const v = r === 'granted' ? 'granted' :
  'denied'; setMotion(v); return v; }, () => 'denied')` (no `setMotion` on rejection), so the next tap asks again.
- **Low — public/living.js:174 (`mountCartoon` fallback).** `window.addEventListener('resize', refit)` in the
  no-ResizeObserver branch is never removed in `unmountCartoon` (`:189-194`). Every target browser has ResizeObserver, so
  it is dead in practice. Fix: `print._onResize = refit` and `window.removeEventListener('resize', print._onResize)` in
  `unmountCartoon`.
- **Info — deck.js:7-8 comment.** Say "richest first among the unseen, non-adjacent-tag cards" to match `pick()`.

SHIP
