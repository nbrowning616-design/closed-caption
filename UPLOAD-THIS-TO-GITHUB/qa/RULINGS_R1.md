# Owner's rulings after review round 1 (binding; they amend BRIEF.md where they differ)

Read with: qa/OWNER_FINDINGS.md, qa/REVIEW_DESIGN.md, qa/REVIEW_GAME.md, qa/REVIEW_ENG.md.
Default: every must/blocker in the three reviews gets fixed; shoulds get fixed unless listed under "Not doing";
nices at the fixer's discretion if cheap. Where a review and a ruling below differ, the ruling wins.

## Rules and engine
R1. **Bravo! lives in two places only:** (a) on the reveal step, for the caption being shown (one control under the
    caption), and (b) on the Scores screen, where this round's fakes are listed (caption, writer, bravo count, the
    control) — that list is the banter moment and is where most framing will happen. No Bravo! in the reading,
    betting, steal, flip or late lists. Counts are visible only from the reveal onward. The window closes when the
    dealer taps Next round. Framing (majority of the other *seated, not sitting-out* players) can happen on either
    screen; when it does, the framed line appears on every phone where that caption is visible.
R2. **Bravo and Skip are set, not toggled:** messages carry `on: true|false`; the engine sets the value.
R3. **A player's caption that matches the real caption** (same `store.norm`) is accepted and merged: that round the
    caption appears once; at the reveal it is shown as "The real caption. Sam wrote it too." Chips on it pay as on the
    real caption; Sam also earns the writer's +2 per other player's chip on it. A caption matching another *player's*
    caption is refused with "Someone already wrote that one. Try another." (same wording, no other hint).
R4. **Dealer's revenge** fires only when no other player's chip *placed by that player* ends the round on the real
    caption — a stolen chip still counts for its original placer for this test. (Stealing the only correct chip pays
    the dealer the chip's points, not the revenge.)
R5. **Late chips:** a player may hold two chips and place both after the flip (engine already allows; UI must).
R6. **Caption length:** 100 characters checked on the raw text; polish's added terminal punctuation never counts.
R7. **Caption of the Night:** the host's Next is disabled until everyone has voted or 45 s have passed; counts are
    hidden until the vote closes; ties → both shown, "Shared."
R8. **Verdict lines by finish first:** new pools in verdicts.js — `won` (the night's winner; ≥ 45 lines) and `last`
    (last place at a table of 4+; ≥ 45 lines) — written to the same bar (dry, affectionate, specific); the winner and
    the last-place player draw from those, everyone else from their band; `provisional` still overrides for a player's
    first three games. The engine passes finish positions to rating.settle. Also: apply REVIEW_GAME's 15 verdict cuts
    and thin the repeated motifs (group chat / fantasy league / book club to ≤ 4 lines each across the file); curly
    apostrophes throughout.
R9. **Captions:** apply REVIEW_GAME's 15 replacements (or better) in cards.json; log in qa/CAPTIONS.md.
R10. **Who deals next** is stated on the Scores screen ("Sam deals next."); on the last round the dealer's button
     reads "See the results."
R11. **Game length estimate** shown under the Length row in the host lobby from the table size and timer
     ("about 35 minutes"); recompute as people join. Formula: rounds × (timer + 2.5 min).
R12. **Dealer away:** every phone sees "Sam's phone has gone quiet." as a message line; the host also gets the button.
R13. **Server message lines:** emit the COPY.md lines that have a moment (skipped, one more to skip, joined mid-game as
     "Dana has joined, level with last place." — no pronouns —, dealer quiet, moved on, revenge, face-down was real,
     nothing to take, nobody wrote, player left, deck recycling).
R14. **Writing clock when nobody is connected:** pause rather than redeal; AWAY_WAIT for the writing phase = 25 s.
R15. **Same first names:** disambiguate in the first token ("Sam B." if a second initial was given, else "Sam 2") and
     keep it everywhere a name shows.

## Client and design
D1. OWNER_FINDINGS 1 (the cartoon fills the space; no empty bands) and REVIEW_DESIGN 1–3 are the top of the list: figure
    flexes, action row takes only what it needs, list capped and internally scrollable only beyond ~56% height; no
    whole-screen fade on every render (animate on phase/route change only); Bravo out of the lists per R1.
D2. Reveal screen: a big print on top (the cartoon is the star), caption beneath in the caption style, "Sam wrote it."
    / "The real caption." / "The real caption. Sam wrote it too.", the chips with first names and, for stolen chips,
    "Lee's, now Nick's", then the points labeled by reason ("+2 blind", "+5 blind, face-down", "+1 late", "+2 writer",
    "+1 returned", "+4 revenge"); fixed block height so nothing jumps between taps; Bravo! control under it (not own).
D3. Scores screen: standings on top (round / total), then "This round" list of the fakes with writer, bravo count and
    Bravo! (R1), framed line inline, "Sam deals next." and the dealer's button.
D4. Disabled primary: hairline outline + muted text, never a grey slab. Staged chips: ghost ring, not 55% opacity.
    Stealable chips: 44 px targets with a visible affordance (hairline ring on hover/press and a one-line instruction).
D5. Betting: the clock is prominent (24 px tabular, accent in the last 10 s) next to the chips; the caption row is
    the bet target; nothing else in the row during bets.
D6. Invite: show the QR (qrcode.js is shipped) with the link and a Copy; links are `/g/CODE?via=qr|link`.
D7. Lobby: segments must not wrap at 360 px (shorten labels or let the row wrap as two lines by design); remove-player
    via a small × with an inline "Remove Sam?" confirm (no native confirm()).
D8. Ending: Play again / Done always in view at 360×640; the night winner shown framed with its print.
D9. How to play: fix the two wrong teachings (the real caption is usually face-up among the fakes; the face-down slot is
    "usually a player's, sometimes the real one"; no consolation for a chip stolen off the real one), fix the tap
    conflict on "Tap to place a chip" (the demo waits for a tap on a row), betting beats ≥ 10 s, a Back step, letters
    A, B, C + the Closed Caption unlettered, and it must use the real renderers.
D10. Copy per REVIEW_GAME's reconciliation table; "Well played." and "Play again keeps the table…" go; no "(taken)".
D11. Accessibility: aria-live only on a status region, not #app; no aria-label that hides caption text; focus ring
     that fits the underline fields.
D12. Living cartoon: prove the ink-in wipe with paused WAAPI frames at 300/900/3000/5000 ms (OWNER_FINDINGS 2); fix
     if it isn't visibly wiping; animations must end after 5 s (no rAF loops).

## Engineering
E1. REVIEW_ENG musts 1–4 and everything under "State machine, timers, restore", "Abuse, limits, memory", "Input,
    unicode, XSS", "HTTP, caching, deploy" at must level; cache-busting (`?v=<build>` on scripts/styles and module
    imports, `no-cache` for html/js/css, `immutable` for fonts/images/living), `trust proxy`, idle-room drop on
    lastPhoneAt, remember() refused cids, outbox aging and error removal, visibility/pageshow/online reconnect, 40 s
    silence = dead.
E2. Gallery merge from the server on hello (OWNER_FINDINGS 5), `via` in hello (OWNER_FINDINGS 8), Done tapped in e2e.

## Not doing
- Changing the betting rule (two chips, 1–2 now, hold for later) or the steal rule — they stay.
- Sound, dark mode, animations beyond the beats.
