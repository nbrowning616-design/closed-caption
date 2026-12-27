# Panel round 2 — vote result (Dec 26/27), majority = 3 of 4

Passed (33): C1 (owner said yes: cut the +1 consolation) C2(b) C3 C4(a+b: both lines, the staged line reads
"Real: the points are yours. Fake: nothing.") C5(a) C6 C7 C8 C9 C10 C11 C12 C13(a) C14 C15 C16 C17(a) C18 C19 C20 C21 C22 C23
C24(b) C26 C27 C28(a) C29(a) C30 C31(a) C32 C33 C35
Failed (2): C25, C34 — not built.
Defects in BALLOT2.md are fixed regardless.
Conflicts (compiler's notes): C9 vs C4(b) → C9 cuts the question and the disabled button; the stakes line stands alone in
the slot (as the ballot says). C15 vs C28(b) → C28 is (a). C17 vs C18 → both: letter as a small-caps kicker, "THE REAL
CAPTION" kicker on top of the real step, no "5 of 5". C30 vs C29 → one Share on the last screen, covering the best fake too.

Ownership: ENGINE (engine.js, server.js, store.js, test/*, PROTOCOL.md, ENGINE_NOTES.md, rules.html's rule text if a rule
changed) · CLIENT (public/app.js, style.css, net.js, dev/*, qa/shots.mjs, qa/e2e.mjs, CLIENT_NOTES.md, COPY.md) · SURFACE
(public/howto.js, gallery.js, share.js, room.js, index.html, rules.html, privacy.html).
