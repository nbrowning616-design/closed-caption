# The panel (Dec 26) — four game-app developers review and improve Closed Caption

You are one of four independent reviewers. Each of you writes a proposal list; then all four vote; only proposals
with at least 3 of 4 votes are built. You are judging the live product at closed-caption.onrender.com, whose source is
/home/claude/cc2.

## Ground rules (not up for vote — the owner's)
- The spirit: a New Yorker / NYT-quality party game. Simple, clean, clever, fun. Tongue in cheek, never on the nose;
  humor like The Office — it sneaks the joke in. Not for everyone, and that's fine.
- Still drawings: no cartoon motion of any kind (ruled Dec 26). No sound. No emoji. No cartoon mascots, badges,
  confetti, gore or gags. Paper, ink, one serif, one accent.
- No solo play, no practice mode, no house players. 3–8 phones at a table (or remote with a call).
- The core loop stays: write a fake → dealer reads → blind chips → forced steal → flip → last chips → reveal →
  scores; Bravo!/framing/Gallery; chess-style rating with one dry line; Caption of the Night. Scoring numbers may be
  proposed for change only with a reason grounded in play.
- Caption text is never shown to the owner (he plays). Captions are already edited; don't propose rewrites.

## How to review
1. Read BRIEF.md (§1–§4), qa/RULINGS_R1.md, qa/RULINGS_R2.md (how the rules have been refined), COPY.md.
2. Play it: run `node qa/e2e.mjs 390x844` (Playwright; starts the server; ~4 min) and walk the 54 screens × 4 phones
   in qa/e2e/390x844/ with the Read tool in order; also qa/e2e/360x640/ for the small phone, and the How to play
   (drive it with Playwright or read public/howto.js). Read public/app.js for what each role can do when, engine.js for
   the rules as built, public/style.css for the system, public/rules.html, the Gallery (public/gallery.js), the Home.
3. Think as a player at a table of six on a Saturday night: where is the delight, where does it sag, what would make
   people ask to play again, what would make it spread (friends hosting their own tables), what would a design-award
   jury praise or ding.

## Your output: `/home/claude/cc2/qa/PANEL_<yourname>.md`
A numbered list of 8–15 proposals, each ATOMIC and VOTEABLE, in this exact shape:

```
### P<n>. <imperative title, ≤ 10 words>
Area: design | gameplay | copy | onboarding | sharing | ending | lobby | performance | other
Change: <2–5 sentences: exactly what changes, where (screen/file), and how it looks/behaves>
Why: <1–3 sentences: the player problem or opportunity; evidence from a screen or rule>
Cost: S | M | L
Risk to the spirit: none | low | medium (say why)
```
Order by impact. Include at least two proposals that cut something rather than add. Don't propose anything the ground
rules exclude. No defect-hunting for its own sake: a bug you find goes in a short "Defects" list at the end (those are
fixed regardless of the vote). End with a 5-line verdict: what this game already does better than Jackbox-style party
games, and the single change that matters most.

## Round 2 (Dec 26, evening)
Round 1's 29 adopted changes are live (see qa/round1/). The owner then played with two table-mates and asked for: bigger
caption type, the real caption unmistakable, a plain betting instruction, Leave on every screen, and a steal that
"should piss someone off" — all built (CLIENT_NOTES.md "Owner's night"). Round 2 reviews the game as it is now. Don't
re-propose round-1 items that failed the vote (qa/round1/PANEL_RESULT.md). Look hardest at: the first five minutes of a
first-time guest (link → joined → first round), the betting and steal moments as now built, the reveal and Scores as
the banter moments, the ending and what leaves the phone, and anything that has become cluttered. Same output shape;
write `/home/claude/cc2/qa/PANEL2_<yourname>.md`. Also run `node qa/e2e.mjs 390x844` yourself only if the screenshot
set in qa/e2e/390x844 is older than today; otherwise read it.
