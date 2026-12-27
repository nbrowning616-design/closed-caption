# Panel build — engineering release gate (Dec 26 2026)

Scope: PROTOCOL.md "Panel build (Dec 26)", ENGINE_NOTES.md "Panel build", CLIENT_NOTES.md "Panel build". Nothing outside
`qa/PANEL_ENG_GATE.md` was edited; scratch in `/home/claude/lab/`.

## Results

| Check | Result |
|---|---|
| `node --check` on every `.js` / `.mjs` (outside node_modules) | clean |
| `npm test` | 109 pass, 0 fail (6.7 s) |
| `node qa/shots.mjs` | 268 shots, no failures |
| `node qa/e2e.mjs 375x667` | All green, 52 screens, no console errors (incl. server restart + 50 s reseat) |
| `node qa/e2e.mjs 390x844 --players 8` | All green, 10 screens, no console errors |
| curl `/`, `/index.html` | absolute `og:image` / `og:url` from `X-Forwarded-Proto` + `X-Forwarded-Host`; `twitter:card=summary_large_image`; page's own title/description; `window.CC_ROOM = null`; one of each og:url / twitter:card |
| curl `/g/BMSK` (live room, host "Nick") | `og:title` "Nick’s table · Closed Caption", room description, absolute image/url, `CC_ROOM = {"code":"BMSK","host":"Nick"}`, twitter:* mirror og:* |
| curl `/g/ZZZZ` (no room) | "Closed Caption · Room ZZZZ", `CC_ROOM = null` |
| curl `/g/bmsk` (lower case) | normalised to BMSK |
| raw `__CC_ROOM__` / `__CC_BUILD__` / `__BUILD__` in served HTML | none, on every page above |
| Cache headers | `/`, `/g/*`, `*.html|js|css|json` → `no-cache`; `images/ living/ fonts/ icons/` → `public, max-age=31536000, immutable`; `og-image.png` → `public, max-age=86400`. Unchanged. |
| Hostile host name `</script><img src=x onerror=…>"&<>'` (room JARR) | attribute: `&lt;/script&gt;&lt;img…`; script: `"host":"\u003c/script>\u003cimg"`; page boots clean in Chromium |
| Hostile `X-Forwarded-Host: evil.com"><script>…` / `Host: a"b<c>d e` / `X-Forwarded-Proto: javascript` | host stripped to `[A-Za-z0-9.:\-\[\]]`, proto falls back to http; attribute intact |

## Review

**server.js `pageFor` / `originOf` (lines 98–139).** `escAttr` covers `& " < >` and every attribute is double-quoted; `jsonForScript`
escapes `<` to `\u003c` plus U+2028/2029, so `</script>` and `<!--` cannot appear inside the inline script; the `__CC_ROOM__`
substitution uses `split/join` (no `$`-pattern expansion). Host header is whitelisted to host characters. `cleanCode` limits the
code to `[A-Z]{1,4}`. The one hole is finding 1 below.

**share.js.** Image source is `/images/<file>` (same path form as `living.js`), same origin; `crossOrigin="anonymous"` is harmless
there. No cross-origin draw, so `toBlob` cannot throw a taint SecurityError. No network calls beyond `/fonts/*` and `/images/*`
(own origin); `navigator.share` only from the tap. The 1080×1350 canvas is a local; not attached to the DOM, released by GC after
`toBlob` (see finding 3 for an optional nudge). `images` Map holds at most the entries prewarmed/shared this session (one per
night). `wrap()` handles a single over-long word; caption capped at 5 lines.

**room.js.** `CC_ROOM.host` is only ever passed through `h()` text nodes (app.js:30 "never sets innerHTML"); code validated
`^[A-Z]{4}$`; `cc.cover` counter guarded against NaN/garbage.

**engine.js.**
- Reveal order: `revealOrder` is computed once in `startReveal` from `game.chips` (chips ascending, ties by list index) and stored
  on the game; the seal carries the whole game (`sealPlain` empties only `seen`/`seenLines`), so a restore mid-reveal walks the
  same order. `step` = `captions.indexOf(c)` as the protocol says.
- `betsMs` on restore: `server.js freshClocks` resets `clockEnd = now + betsMsFor(captions.length)` in `bets`; the view's
  `betsMs` is the same function of the same list, so bar and clock agree. After `more_time` the clock exceeds `betsMs` by 20 s —
  the client does not read `betsMs` today (grep: unused in app.js), so nothing to clamp yet; note for the tray author.
- Stolen → flip: `dealerStep('stolen')` refuses `next` inside `HOLD_STOLEN_MS` unless `auto` (`move_on`, line 603); after the
  flip a second `next {from:"stolen"}` is dropped by the `from !== cur` guard, and `next {from:"flip"}` with `flipped` is a no-op.
  Restore in `stolen` does not refresh `phaseAt`, so the dealer's first tap after a restore is accepted at once; the client holds
  its own 2.5 s, so fine.
- `best[]`: reset at `start` (295) and `play_again` (735); guarded `(game.best || {})` for seals that predate the field; `>=`
  gives ties to the later round; a 0-chip fake only recorded when nothing better exists. Matches the protocol.
- `estimateMin`: `max(3, seated)` players, `laps × n` or 6 for `to20`, timer in minutes (2 when off), `n/3` min per player,
  nearest 5, floor 5. Matches the ballot formula. `defaultLength` only flips `twice → once` when untouched and reverts only
  what it set (`lengthAuto`); a host `settings {length}` and `createGame({settings:{length}})` set `lengthChosen`.
- `wasFaceDown` / `fooled` are view-derived; `fooled` is 0 on the real caption (R3 merged chips excluded, as noted in doubt 8).

**net.js `mergeGallery`.** `table` filtered to non-empty strings, ≤ 8; `at` numeric or `serverNow()`; an earlier entry gains
`table`/`at` when they arrive. `store.js` keeps `table` (≤ 8 × 40 chars) and `at`; the `gallery` message sends both.

## Findings

1. **Medium — server.js:120 and :128 — `$`-patterns in the host's name expand inside `String.replace`.** The og:title and
   twitter:title rewrites pass the escaped title as a *string* replacement, so `$'`, `` $` `` and `$&` in the host's display name
   are interpreted by `replace`. Reproduced: a host whose first word is `a$'b` (room RBMQ) serves a 10 472-byte page instead of
   3 511: the og:title attribute swallows a copy of the rest of the document, the page carries 4× `window.CC_BUILD`, 4× the
   module scripts and 3× the `CC_ROOM` script. `escAttr` does not touch `$`. Not an XSS (the pasted text is the page's own
   markup; the name's `<>"&` are still escaped) and Chromium still boots the app (16 scripts, nine import-map warnings, no
   errors), but the unfurl title is garbage and every phone opening that invite loads a tripled page. Anyone who can create a
   room can do it to their own link only. The `__CC_ROOM__` path (`split/join`) and the origin rewrites (host whitelisted) are
   not affected.
   Fix (one line each): use function replacers so nothing is interpreted —
   `html.replace(/<meta property="og:title" content="[^"]*">/, () => \`<meta property="og:title" content="${escAttr(title)}">\`)`
   and the same on line 128; harmless to do on 121/129 too. Add `$'` to the hostile-name assertion in
   `test/server.test.js` B12(b)/D5 (`assert.equal((h2.match(/window\.CC_BUILD/g)||[]).length, 1)`).

2. **Low — server.js:103 — `X-Forwarded-Host` is trusted unconditionally.** A direct request (or a proxy that forwards the
   client's header) can set `og:url` / `og:image` to any host. Responses are `no-cache` and the value only reaches the sender,
   so no cache poisoning here; Render sets the header itself. Note for any deployment behind a proxy that passes client
   `X-Forwarded-Host` through: prefer `Host` there or pin an `ORIGIN` env. No change needed for this release.

3. **Info — public/share.js:177 — canvas not explicitly released.** After `toBlob` resolves, `canvas.width = canvas.height = 0`
   would return the ~5.8 MB backing store to iOS Safari immediately instead of at the next GC. Optional; one share per night.

4. **Info — the `betsMs` view field is unused by the client** (CLIENT_NOTES says a tray "can draw the bar"); when it is used,
   clamp `(clockEnd − now) / betsMs` to 1 because `more_time` extends the clock past `betsMs`.

5. **Info — `node` prints `MODULE_TYPELESS_PACKAGE_JSON` for `public/dev/fixtures.js` in shots/e2e.** Cosmetic; `"type"` in
   package.json would change how `server.js` (CommonJS) loads, so leave it.

## Verdict

Everything on the checklist is green and the build matches the protocol. One real defect in the new OG code (finding 1): a
one-line, zero-risk fix with a test to pin it; re-run `npm test` and the `/g/<code>` curl, then ship.

NOT YET
