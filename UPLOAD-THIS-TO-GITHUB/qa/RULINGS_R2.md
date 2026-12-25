# Owner's rulings after review round 2 (binding)

Fix every must in qa/REVIEW2_DESIGN.md, qa/REVIEW2_GAME.md, qa/REVIEW2_ENG.md, and every should unless listed here
under "Not doing". Specific rulings:

Client
C1. Write field: autosizing textarea up to 3 lines (no clipped first line); the box grows, the print shrinks.
C2. Steal: the stolen chip stays exactly where it sits in the row and changes color there (no regrouping by owner;
    render chips in server order, period, on every screen).
C3. Eight players (7–9 captions) on short phones (≤ 700 px tall): on Read/Bets/Late the figure is hidden (the
    print is one tap away via a small "See the cartoon" text control that opens the zoom overlay) and rows go
    compact so the whole list fits without scrolling; if it still cannot fit, an honest "2 more below" cue in
    small caps at the list's foot instead of a fade. Scores with ≥ 6 players: compact standings (no Round column
    under 700 px; round points shown as "+3" after the name instead), "This round" shows at least 3 rows with a
    "4 more" cue and internal scroll. Add an eight-player fixture set and an eight-player e2e run (one round, 360×640
    and 390×844) so this never regresses.
C4. How to play: no void on the last step; the reader's own caption is revealed as "You wrote it."; the reveal count
    is right; at 360×640 lesson lines are two lines max and the betting list isn't cropped; the Back control reads as
    disabled when it is.
C5. Scores at 3–4 players on short phones: no blank band above the standings; keepsake (real caption) stays unless
    the screen truly can't fit it; the column starts at the top.
C6. One accent, one meaning: the accent frame marks FRAMED only. The real caption's reveal step is marked by the
    small-caps label "THE REAL CAPTION" and an ink (not accent) frame.
C7. Strip line vs body line: never show the same sentence twice; when a message line duplicates the body, drop the
    strip. The flip's "The Closed Caption was the real one." must survive the beat: show it on the late-chips screen
    (and reveal) as the message line for 6 s.
C8. Bravo! control: hairline underline like every other text control; on Scores it sits apart from the credit.
C9. Home rating: show "1,188" only with its title, or "1,188 · provisional" during the first three games.
C10. Returning beat: while "Back to room WXYZ" shows, Host/Join are not live (dimmed), Leave is.
C11. rules.html and COPY.md: Bravo! "on the reveal and on the scores" (R1 wording).
C12. Reveal double-tap (ENG 4): the dealer's Next is disabled for 500 ms after every step change (all dealer Next
    buttons, ending too).
C13. net.js: a socket the phone itself declares dead reconnects immediately (ENG 1); add the e2e step ENG 1 asks for
    (mute one phone's server sends 60 s → reseated within 70 s; the server may expose a test hook env to do it).
C14. Verdict "voted" waiting line: the server sends `players[].voted` during the vote; the client names who's left.
C15. The rest of REVIEW2_DESIGN shoulds and nices that are cheap (double hairlines, guest lobby seg-name width,
    square-card print placement on Write, "Caption of the Night:" line not repeating the masthead — use "Lee." with
    the small-caps label "CAPTION OF THE NIGHT" above the card instead).

Server / engine / content
S1. addressOf order: true-client-ip → cf-connecting-ip → FIRST x-forwarded-for → socket; log the header used at boot
    and for the first 20 connections; fix the test that pins the old order; `trust proxy` consistent.
S2. Seal diet (ENG 3): strip `players[].seen` and `career.seenLines` from the seal, cids kept 200, skip + warn when a
    seal would exceed MAX_PAYLOAD − 1 KB; test that an 8-player, 500-cid, 1,500-line seal fits.
S3. `players[].voted` in the ending-2 view while the vote is open.
S4. Verdicts: apply REVIEW2_GAME 7–8 (unchecked-count lines rewritten, duplicates and sports stock cut, ride-home
    motif ≤ 2). Captions: apply REVIEW2_GAME 9 (#860, #868, #992). Log in qa/CAPTIONS.md.
S5. Tests: Bravo accepted on Scores / refused after Next round / refused on an unrevealed caption; deck tag adjacency
    and level drift; First-to-20 ends in the round someone crosses 20.
S6. Every remaining REVIEW2_ENG should.

Not doing
- Anything that changes the rules in BRIEF §2 as amended by RULINGS_R1.

Addenda from REVIEW2_ENG shoulds (binding too)
S7. Failed-hello sockets: close them (the timer must not be cleared before validation).
S8. `game.players` growth: a player who left and is gone is removed from the array at the next round boundary
    (keep their score row in `history` only if needed for the ending); cap the array at 8 seated + 8 departed.
S9. Living/image asset immutability: `tools/living.py` output filenames carry a short content hash
    (`card_143_bg.<hash8>.jpg`) recorded in index.json, so regenerated assets never collide with cached ones;
    `/images` stay immutable (they never change in place; a redrawn card gets a new filename, as before).
S10. Client: a quiet "Reconnecting…" line in the header strip while the socket is down > 2 s; dropped outbox
    entries (> 15 s) produce one line "That didn't go through." when they held a caption or a bet.
S11. Docs: fix stale counts/notes (E2E_REPORT, ENGINE_NOTES APP_URL, CLIENT_NOTES).
