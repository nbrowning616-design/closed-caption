# Owner's rulings after review round 3 (binding)

Fix every must in qa/REVIEW3_DESIGN.md (M1–M4), qa/REVIEW3_GAME.md (1; also should 2), qa/REVIEW3_ENG.md (N1; also N2, N3),
and the shoulds S1/S2 of REVIEW3_DESIGN.

L1. The living cartoon is not legible enough (the owner watched a recording and saw "no movement"). Retune
    public/living.js so the motion reads on a phone without becoming a gimmick:
    - Ink-in 0–1.2 s: the diagonal wipe with a 20% feathered edge (visibly "drawing" across the page).
    - Camera 1.2 s → 7.0 s, ease-in-out: non-masked cards push 1.00 → 1.10 with a slight drift of 2% toward the
      upper centre; masked cards: subject 1.00 → 1.15 with translateY(−1.5%) and a breathe of ±0.4% once, background
      1.00 → 1.06, transform-origin at the subject centroid (cx, cy) so the subject stays framed.
    - Hold after 7 s. Later screens show the held frame. The zoom overlay shows the untransformed image.
    - Prove it: `qa/film.mjs` (exists) records a phone; pull frames at 0.4, 1.0, 2.5, 5.0, 7.5 s and check by eye
      that the wipe and the push are plainly visible (the 7.5 s frame must be clearly tighter than the 2.5 s frame,
      and nothing important cropped on three masked and three non-masked cards: 1090, 1106, 1132, 878, 1007, 1116).
      Save those frame sheets to qa/film/ and list the cards you checked.
    - The e2e's paused-frame checks must be updated to the new timings and stay green.
