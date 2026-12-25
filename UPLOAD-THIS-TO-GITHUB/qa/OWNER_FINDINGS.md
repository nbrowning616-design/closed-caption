# Findings from the owner's reviewer (round 1)

1. **The cartoon must fill the space it's given.** On tall phones (390×844, 430×932) the write, read, bets,
   steal, flip and late screens leave a large empty band between a small 26%-height thumbnail and the list.
   Fix at the root: the screen is a flex column; the list and the action row take the height they need (the
   list may cap at ~55% of the viewport and scroll inside itself beyond that); the cartoon print takes ALL the
   remaining height, `object-fit: contain`, centered. On the write screen the cartoon should be as large as the
   viewport minus the header, the field and the button. Verify with the e2e shots at all four sizes: no screen
   may show more than ~40 px of unused paper between the print and the list.
2. **Ink-in wipe not evidenced.** The 0.3 s frame of the living card shows the whole drawing. Prove the wipe
   with a deterministic test: pause the WAAPI animations (`document.getAnimations().forEach(a => a.pause())`)
   and set `currentTime` to 300 ms, 900 ms, 3000 ms, 5000 ms, screenshot each; the 300 ms frame must show
   roughly the top-left third of the drawing revealed with a soft edge. If the wipe isn't running (e.g. mask
   on the wrong element, or `mask-image` unsupported in the layered case), fix it.
3. **Server message line "Dana has joined. She starts level with last place."** — the server can't know
   pronouns. Use "Dana has joined, level with last place."
4. **Bravo! during the betting screen** adds visual noise next to the chip targets. Keep it available (the
   rule), but during `bets`/`late` render it as a smaller, lighter control (muted color), and never let it be
   mistaken for the bet target: the bet target is the caption row; Bravo! is a small trailing control with
   its own 44 px hit area.
5. **Gallery merge from the server (BRIEF §2)**: when a phone joins a room, the server includes in the first
   `state` (or a `gallery` message) the framed entries it holds (store.js), and the client merges them into
   `cc.gallery` (dedupe by cartoonId+normalized caption). Build it; it's small.
6. **"Done" on the ending** must be tapped in the e2e (it's currently untested).
7. **Trust proxy**: on Render the app sits behind a proxy; set `app.set('trust proxy', 1)` so the rate limits
   key on the real client IP (`x-forwarded-for` first hop), and use the same for the ws upgrade.
8. **Client `via` for joins tally**: send `via: 'link' | 'code' | 'qr'` in hello so stats.js counts them (QR
   links get `?via=qr` from the Invite screen).
9. **Howto**: must use the real renderers and the demo fixture must letter captions correctly (A, B, C + the
   Closed Caption unlettered). Check the demo's betting beats really hold ≥ 10 s each.
10. **Square images**: the print's inner paper margin makes square cards look boxed; fine, but make sure the
    hairline frame hugs the image's actual aspect (frame around the image, not around the flex area).
