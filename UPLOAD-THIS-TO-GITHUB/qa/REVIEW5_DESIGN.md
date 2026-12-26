# REVIEW5_DESIGN — release gate, Round 4 (Dec 26)

Reviewer: editorial art director / party-game player. Scope: CLIENT_NOTES "Round 4", BRIEF §4–§5, `node qa/shots.mjs`
(240 / no failures), `node qa/e2e.mjs 360x640` (53 screens, all green; S3 logged: print 209 px, rows still through both
taps; tilt +5.99/−3.00 at 12°, clamped, level → hold). Looked at every 360×640 play screen, the 390×844 bets / steal /
reveal / scores / ending screens, `bets_five` at all four sizes, the 8-player bets screens, and `public/living.js`
`startTilt` / `stopTilt` / `requestMotion`.

## What Round 4 got right (no action)

- **S3 is fixed, structurally.** The rings column reads as part of the row grid from the first render; ghost rings sit
  vertically centred on one- and two-line captions at every size; staged → placed changes nothing but the fill. Compared
  13 → 14 → 15 → 16 at 360 and 390: print, tray and every rule hold still. The 41 px narrower measure is invisible on
  one-line captions and costs one extra wrap on the longest round-1 caption only. `bets_five` at 360 gives a 209 px print,
  small but a real print (not a stamp); at 375/390/430 the print is clearly the star. Eight players at 360 take the
  full-list with "See the cartoon" (C3), as before; at 390 the print survives above eight rows.
- Dense metric on short phones is the right trade; 16 px italic Newsreader at 1.3 is still comfortable at arm's length.
- "Move on without Nick" as a secondary button is correct weight; Dana's "Waiting for Nick." beside it is right.
- "No votes. Both hang in the Gallery." is good copy. The final Closed Caption screen (accent small-caps label, hairline
  accent frame, caption, name, Play again / Done) is the best screen in the app.
- Tilt depth: ±6 / ∓3 px at 12° is restrained, exactly the "few pixels of parallax" the brief wants; `transform` only,
  composed in front of the held push; stopped on route/phase change (`render`), on hidden, on unmount; reduced-motion off;
  iOS permission asked once from a real tap with no UI of its own. Taste is right.

## Findings

### M1 — Reveal: the print changes height on every Next (Medium)
At 390×844 the print's top sits at ≈142 px on "1 of 5", ≈157 on "2 of 5", ≈173 on "3 of 5" and "4 of 5" (square card);
at 360×640 the same ~15–30 px breathing step to step (1 of 5 with two-line caption + chips + points + Framed line vs
2 of 5 with one line). `.reveal` has `min-height` and per-slot min-heights, but steps render different slot sets, so the
fuller steps overflow the min and the figure absorbs it. This is the same class of fault S3 just removed from Bets — the
hero moving under a tap — and Reveal is tapped more often than Bets.
**Fix (structural, no measuring):** render every slot on every step — `.progress`, `.big`, `.who`, `.chips-line`,
`.pts`, the framed line, `.foot` — empty when unused, each keeping its `min-height`; and give the framed line its own
reserved slot (`min-height: 20px`) rather than inserting it. With the slot sum fixed (≈ 16+52+22+20+20+20+44 + gaps
≈ 240 at 390, ≈ 220 at 360) set `.reveal { min-height: <that sum> }` per breakpoint. If a step still exceeds it, pin
the figure the S3 way (`S.listCls.figH` keyed `code:round:reveal`) for the whole reveal sequence. Proof: add to e2e the
print's bounding box across reveal steps 0 → n, ±1 px, both sizes.

### M2 — Ending step 2, vote line: you are told to wait for yourself, and two "Waiting" lines stack (Medium, copy)
`app.js` ≈1053: `pending` includes `S.you`, so Lee's and Dana's screens read "Waiting for Nick, Sam, Dana and Lee to
vote. 43" and directly beneath it the foot adds "Waiting for Nick." Two waiting lines, one of them waiting for the reader.
The clock is a bare "43" run into the sentence with no unit and none of the tray's number treatment.
**Fix:** `const others = pending.filter((id) => id !== S.you)` before `nameOf`; line = others.length ?
`Waiting for ${listNames(others)} to vote.` : (me not voted ? `Your vote closes it.` : `Waiting for the table to vote.`);
while `voteOpen` at step 2, non-hosts get no foot line (the vote line already says what the table waits on; the host's
disabled Next is the equivalent). Set the clock the way the placed-bets line does ("Placed, one in hand. Waiting for
Nick.   49"): the line as `display:flex; justify-content:space-between`, the `.num` right-aligned, tabular, 20 px.

### L1 — Scores: a lone count on your own row (Low)
`app.js` ≈980: on "This round", your own caption shows `.bravo.plain` with just the number ("2") where other rows show
"BRAVO! 2". A bare numeral in the Bravo column reads as a typo (43_scores4_nick, 390).
**Fix:** render the word too, muted and not underlined: `h('span', {class:'bravo plain'}, h('span',{class:'w'},'Bravo!'),
h('span',{class:'n num'}, c.bravos))` with `.bravo.plain .w { color: var(--muted); text-decoration: none }`; nothing when
`c.bravos` is 0 (as now).

### L2 — Reveal "merged" caption: orphaned last word (Low, typography)
42_reveal_merged at 390: "The ficus is responding much better than I / am." The big italic caption is the only line on
the screen and it ends on a one-word line.
**Fix:** `.reveal .big { text-wrap: balance; }` (Safari 17.5+/Chrome 114+; harmless elsewhere). Also apply to `.vote-list
.caption` and the final `FramedCard` caption.

### L3 — Caption of the Night vote list at 360×640 scrolls past its own control (Low)
Three framed tiles at ≈165 px each put the third tile half under the fold and the clock line and Next / Move-on button
off-screen (48_ending_framed_*, 360). Scrolling is acceptable for a vote, but the countdown is out of sight while it runs.
**Fix (if cheap):** under 700 px set each tile as a row — poster 64×(96 max) at the left, caption + by at the right —
so three fit above the control; otherwise leave it and accept the scroll. No change to taller phones.

### L4 — Tilt: gimbal flip near vertical, and a baseline that never relaxes (Low, `public/living.js`)
1. `gamma` flips sign as the phone passes vertical (`beta` ≈ ±90°). A player holding the phone upright at the table and
   rocking it gets `gamma` jumping +85 → −85, i.e. the subject slewing the full 12 px across ~100 ms (α 0.15 at 60 Hz).
   Not a jitter in the normal ±45° hold, but a visible jump when it happens.
   **Fix:** in `t.on`, ignore the sample when `Math.abs(e.beta) > 75` (keep the last filtered value), or rate-limit the
   filtered target to ≤ 0.6 px per sample. Two lines.
2. The baseline is the first sample after the deal and never moves. A player who settles into a new grip 20° off the
   baseline sits pinned at the clamp for the rest of the Write screen; the card stops responding one way.
   **Fix:** let the baseline drift slowly toward the reading, `t.base.x += 0.01 * (e.gamma - t.base.x)` (τ ≈ 1.7 s at
   60 Hz, 4 s at 25 Hz), so a held tilt relaxes back to centre and small motion around any grip still reads.
3. α per event makes the filter rate-dependent (Android fires 16–200 Hz). Harmless at these amplitudes; a time-based
   α (`1 - exp(-dt/120ms)`) would make it identical everywhere. Optional.
`stopTilt` on hidden, route change and unmount is correct, and `visibilitychange` → `render` restarts it. No layout is
touched. No complaint about amplitude.

### L5 — Late screen headline weight differs between phones (Low, check)
23_late_nick (360) sets "The Closed Caption was the real one." in ink; 37_late_two_lee (360) sets the same line in
muted. If that is deliberate (fresh turn vs. second look) fine; if not, one class.

### Regressions
None found. Read, Drop, Steal, Stolen, Flip, Late, Scores, Write, Lobby, Home all match Round 3; the measure change is
confined to Bets and Late as stated; 8-player screens unchanged apart from the column.

## Verdict
M1 and M2 are both one-sitting fixes and both are on screens every table sees every round (M1) or every game (M2); M1 is
the same fault the client just paid to remove from Bets. Ship after M1 and M2 (L1, L2, L4.1 are cheap enough to take in
the same pass).

NOT YET
